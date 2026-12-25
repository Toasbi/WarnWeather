#include "main_window.h"
#include "layout.h"
#include "c/layers/time_layer.h"
#include "c/layers/forecast_layer.h"
#include "c/layers/status_bar.h"
#include "c/layers/calendar_layer.h"
#include "c/layers/rain_radar_layer.h"
#include "c/layers/top_status_layer.h"
#include "c/layers/loading_layer.h"
#include "c/layers/layer_util.h"
#include "c/layers/health_graph_layer.h"
#include "c/layers/paint_scratch.h"
#include "c/services/health.h"
#include "c/services/health_cache.h"
#include "c/services/health_summary.h"
#include "c/services/quick_view.h"
#include "c/appendix/app_message.h"
#include "c/appendix/persist.h"
#include "c/appendix/config.h"
#include "c/layers/clock_ink.h"
#include "c/appendix/memory_log.h"
#include "c/appendix/paint.h"
#include "c/appendix/status_line.h"
#include "c/appendix/theme.h"
#include "c/appendix/bottom_view.h"
#include "c/appendix/night_light.h"
#include "countdown_clock.h"
#include "flick_alerts.h"
#include "c/appendix/radar_limit.h"
#include "c/appendix/alert_flick.h"
#include "c/appendix/rain_countdown.h"
#include "c/services/watch_services.h"
#if defined(PBL_PLATFORM_EMERY)
#include "c/appendix/daily_summary.h"          // emery: Daily summary's place and look
#include "c/layers/daily_summary_layer.h"      // emery: and its layer
#endif

static Window *s_main_window;

// Cycle cursor. A wrist-flick accepted by view_flick_accept (layout.h) advances to the
// next enabled + available view and wraps back. Survives a relaunch (e.g. Pebble's Quiet Time forces a full app
// process relaunch on real hardware) within config_get()->view_reset_min minutes, or
// MAX_STALE_TIME_SEC when auto-return is disabled — see persist_get_view_cursor()
// in main_window_load(). Beyond that window it boots to the DEFAULT view (index 0).
static uint8_t s_view_index;
#if defined(WW_VIEW_CYCLE)
// The cycle definition (32-bit view words — see config_view_words) the cursor was last
// validated against, so main_window_apply_top_view can tell a real settings change (cycle
// redefined → return to default) from a same-cycle re-apply (radar/health availability →
// keep the cursor). Whole words, so a change confined to the tier/top/custom bits (8-15)
// or to the custom-layout ext word alone (a size or Position) is still detected.
static uint32_t s_applied_view_word[3];
// Epoch of the last view-switching flick (or relaunch-restore to a non-default view),
// seeding the auto-return-to-default timer. 0 = on the default view / no timer running.
static time_t s_flick_epoch;
#if !defined(WW_ALERT_FLICK)
// Wrist-flick gate state (rules: layout.h view_flick_accept). RAM only, zeroed at launch:
// a relaunch starts with no flick pending. emery: the big alerts' router keeps it
// (flick_alerts.c).
static ViewFlickGate s_flick_gate;
#endif
// Whether tap_handler is subscribed: only while the cycle can move (tap_follow_cycle), and on
// emery while a big alert on screen answers a flick too (flick_alerts_answer).
static bool s_tap_subscribed;
#endif

// Radar data present? — the ONE availability predicate the ViewSpec resolves
// against. Non-static (declared in main_window.h) so app_message.c's
// availability-flip bracket calls this very definition and can never drift from
// it. Constant-false on aplite (radar is compiled out).
bool main_window_radar_has_data(void) {
#if defined(WW_RAIN_RADAR)
    // A stored window, or the radar notice alone (radar_limit.h radar_has_view):
    // a source that refused us before any window arrived, or cannot see the place,
    // keeps its radar view, which says why it is empty. The notice flipping with no
    // window re-applies the top view through app_message.c's bracket.
    return radar_has_view(persist_get_rain_radar_start() > 0, persist_has_radar_notice());
#else
    // aplite: radar is compiled out, so it never has data — the view cycle
    // resolves every radar slot away (view_spec_resolve/view_slot_available).
    return false;
#endif
}

// Can this platform + config render health right now? Hard false on no-health platforms
// (aplite compiles the health service out entirely).
static bool health_renderable(void) {
#if defined(PBL_HEALTH)
    return config_get()->health_mode != HEALTH_OFF && health_available();
#else
    return false;
#endif
}

#if defined(PBL_HEALTH)
// Does a configured view carry the health graph? health_graph_renderable's config half.
static bool graph_in_cycle(void) {
    for (int i = 0; i < 3; i++) {
        // Through layout_visibility (layout.c's recommended pattern), not a body test:
        // a custom layout can seat the health graph in the TOP band too, and a graph
        // there must repaint and report its left-axis width like a body graph.
        ViewSpec s = view_spec_unpack(config_get()->view_spec2[i]);
#if defined(WW_VIEW_CYCLE)
        view_spec_apply_ext(&s, config_get()->view_ext[i]);
#endif
        if (layout_visibility(&s).health_graph) { return true; }
    }
    return false;
}

// Can the health GRAPH itself render — is a view carrying the graph body in the
// configured cycle at all, on top of health being renderable? Mode != OFF is NOT
// the graph's own gate: HEALTH_STATUS and HEALTH_SLOT keep health_renderable()
// true (rows still resolve live health slots) while the phone compiles them to
// cycles with no BODY_HEALTH_GRAPH view (view-cycle.js). Every
// health_graph_layer_refresh() call site gates on THIS, so an unreachable graph
// never computes, and the health cache, the graph's data, is kept only while it
// holds (health_cache_keep).
static bool health_graph_renderable(void) {
    return health_renderable() && graph_in_cycle();
}
#endif

#if defined(WW_VIEW_CYCLE)
// The configured cycle as full 32-bit view words: the 16-bit packed spec in the low half,
// the custom-layout ext word in the high half (layout.h "view WORD"). One place builds
// them, so every cursor helper sees the ext word the renderer sees.
static void config_view_words(uint32_t out[3]) {
    const Config *c = config_get();
    for (int i = 0; i < 3; i++) {
        out[i] = (uint32_t) c->view_spec2[i] | ((uint32_t) c->view_ext[i] << 16);
    }
}

// The status sources the configured views show, as status_bar_set_in_use's mask: the only
// bars the watch reads. Read off the views as configured: neither a data fold (layout.h
// view_spec_resolve) nor a Quick View peek (layout_peek_spec) touches a status row, so no
// view the watch draws shows a bar outside the mask.
static uint8_t config_bar_sources(void) {
    uint32_t words[3];
    config_view_words(words);
    return (uint8_t) (view_word_sources(words[0]) | view_word_sources(words[1])
                      | view_word_sources(words[2]));
}

// Decode configured slot `slot` to a ViewSpec — its packed value, then its ext word — and
// apply runtime availability downgrades (radar data present? health renderable?). The SDK
// queries happen HERE; layout.c stays pure.
static ViewSpec unpack_slot_spec(uint8_t slot) {
    ViewSpec spec = view_spec_unpack(config_get()->view_spec2[slot]);
    view_spec_apply_ext(&spec, config_get()->view_ext[slot]);
#if defined(PBL_PLATFORM_EMERY)
    // emery: Daily summary's place and look on this screen (CLAY_DAILY_SUMMARY, daily_summary.h
    // THE SETTING), fixed on the configured view before the folds below drop a band, at the
    // height the settings page counted: its days, Weather icons, Weekdays, Bold values and Stack
    // high and low.
    const uint32_t daily = config_get()->daily_summary;
    view_spec_place_daily(&spec, daily_wire_place(daily, slot), daily_wire_look(daily, slot));
#endif
    return view_spec_resolve(spec, main_window_radar_has_data(), health_renderable());
}
#else
// Decode a configured 16-bit slot value to a ViewSpec, then apply runtime availability
// downgrades (radar data present? health renderable?). The SDK queries happen HERE;
// layout.c stays pure.
static ViewSpec unpack_slot_spec(uint16_t value) {
    ViewSpec spec = view_spec_unpack(value);
    return view_spec_resolve(spec, main_window_radar_has_data(), health_renderable());
}
#endif

// The ViewSpec for the view currently on screen.
static ViewSpec current_view_spec(void) {
#if defined(WW_VIEW_CYCLE)
    // Belt for the phone-side guard: the DEFAULT view always keeps its clock, whatever
    // the wire says. The compiler never emits clock_off on slot 0 and the editor offers
    // no ✕ there, but a watch that shows no time is a product-breaking failure worth a
    // compare. Its top strip is the user's call (the Default view may drop it, like a
    // flick view). unpack/resolve stay slot-blind (no signature carries an index), so
    // the one call site that knows s_view_index is where the rule lives.
    ViewSpec spec = unpack_slot_spec(s_view_index);
    if (s_view_index == 0) {
        spec.clock_off = 0;
    }
    return spec;
#else
    // aplite keeps the bare tail call — the local-copy shape above costs it image bytes.
    return unpack_slot_spec(config_get()->view_spec2[s_view_index]);
#endif
}

#if defined(WW_VIEW_CYCLE)
// Next flick target after `from`. Resolves availability from the SDK here (radar data
// present? health renderable?) and defers the pure wrap logic to layout.c.
static uint8_t next_view_index(uint8_t from) {
    uint32_t words[3];
    config_view_words(words);
    return view_cursor_next(from, words, main_window_radar_has_data(), health_renderable());
}
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: Daily summary's band (docs/adr/0015) as the layout L of `spec` seats it, bold with its
// screen's Bold values (`bold`), meeting the view's forecast graph as `join` says, beside a graph
// of `graph_days` days (0 for an hourly one or none it joins: it stands in its own columns). While
// it shows, the days graph right over or right under it keeps its ticks alone under its zero row
// where `ticks` says so (daily_summary_ticks_only).
static void daily_summary_seat(const ViewSpec *spec, const MainLayout *L, bool bold, bool ticks,
                               uint8_t join, int graph_days, int w) {
    const bool shown = spec->daily != 0 && L->daily.size.h > 0;
    daily_summary_layer_place(GRect(0, L->daily.origin.y, w, L->daily.size.h), shown,
                              spec->daily_look, bold, join, graph_days);
    forecast_layer_set_weekdays(!(shown && ticks));
}
#endif

// Reframe every band and set layer visibility + status tiers for the active view.
// Geometry can change on a flick (a view may be a different tier), so this recomputes
// the layout each time rather than only toggling visibility. Layers are reframed, never
// destroyed/recreated. Text re-measurement is the caller's main_window_refresh().
// Returns whether the strip spells its date out.
#if !defined(PBL_PLATFORM_APLITE)
__attribute__((noinline))   // render_active_view reads the rows once its locals left the stack
#endif
static bool place_view(void) {
    paint_all();   // the bands move, come and go
    Layer *root_layer = window_get_root_layer(s_main_window);
    GRect bounds = layer_get_bounds(root_layer);
    ViewSpec spec = current_view_spec();
#if defined(PBL_PLATFORM_EMERY)
    // emery: the view's graph style first (the view word's ext bits 9-10; graph_style.h): Daily
    // summary right over or under a days graph takes its columns. Then the look the summary's days
    // fit in, which is its band's height in the layout (docs/adr/0015), its screen's Bold values
    // read first: the fitted look keeps none. Whether the days graph it joins keeps its ticks alone
    // reads the screen's look and the fitted one: the screen's Weekdays off drop the graph's
    // weekdays, the fit's own drop of the band's leaves them (daily_summary_ticks_only).
    forecast_layer_set_style(view_ext_graph_style(config_get()->view_ext[s_view_index]));
    const uint8_t daily_join = layout_daily_join(&spec);
    const int graph_days = daily_join != DAILY_JOIN_NONE ? forecast_layer_days() : 0;
    const bool daily_bold = daily_summary_bold(spec.daily_look);
    bool daily_ticks = false;
    if (spec.daily) {
        const DailyLook set = spec.daily_look;
        spec.daily_look = daily_summary_layer_fit(set, graph_days, bounds.size.w);
        daily_ticks = daily_summary_ticks_only(set, spec.daily_look, daily_join, graph_days);
    }
#endif
    // The two font-derived numbers the pure layout cannot measure for itself. The clock ink is
    // resolved on every render, so a font change in settings re-seats the clock with no extra
    // invalidation path (render_active_view runs before main_window_refresh re-measures text).
    LayoutMetrics metrics = LAYOUT_METRICS_NOW();
#if defined(WW_QUICK_VIEW)
    // Peek is derived LIVE from the unobstructed bounds every render (never a cached flag),
    // so it stays correct across settings/timeline/relaunch — any path that lands here
    // re-checks reality. While a Timeline Quick View overlay covers the lower screen, render
    // the active view minus its calendar (date strip, clock, status row and a small body,
    // fit into the clear area) via layout_compute_peek. Reuses the ViewSpec->visibility
    // pipeline: dropping the top/calendar makes layout_visibility hide the calendar while
    // the body + status stay on, unless layout_compute_peek drops a body too squeezed for the
    // clock above it to fit.
    GRect unobstructed = quick_view_unobstructed_bounds(root_layer);
    bool peek = unobstructed.size.h < bounds.size.h;
    if (peek) {
        // No calendar, full-tier rows, and a custom flick's clock/strip back on
        // (layout_compute_peek never reads those flags, but the visibility toggles below
        // do) — one helper in layout.h, shared with the host tests.
        layout_peek_spec(&spec);
    }
    // Built straight into L (an initialiser, not an assignment), so the layout is not copied.
    MainLayout L = peek ? layout_compute_peek(unobstructed, &spec, metrics)
                        : layout_compute_spec(bounds, &spec, metrics);
#else
    MainLayout L = layout_compute_spec(bounds, &spec, metrics);
#endif
#if defined(PBL_PLATFORM_EMERY)
    // emery: beside a forecast graph the 17 px icons would leave too few lines, Daily summary
    // takes the 15 px ones (daily_summary_plot_look), and the stack is laid out again with them.
    if (L.daily.size.h > 0 && daily_join != DAILY_JOIN_NONE) {
        const DailyLook look = daily_summary_plot_look(
            spec.daily_look, layout_forecast_frame(&spec, &L).size.h, daily_ticks);
        if (look != spec.daily_look) {
            spec.daily_look = look;
            L = layout_compute_spec(bounds, &spec, metrics);
        }
    }
#endif
    // Tier push: per-view layout facts flow one way, view spec -> window -> owner ->
    // layer/row state. Layers never read tier facts from config (see CONTEXT.md
    // "Tier push"). Sits after the peek fork above, so the pushed facts track
    // quick-view peek too.
    calendar_layer_set_rows(spec.calendar_rows);
#if defined(PBL_PLATFORM_APLITE)
    top_status_layer_set_full_date(layout_full_date(&spec));
#endif
#if defined(PBL_HEALTH) && defined(WW_VIEW_CYCLE)
    // "Full mode" = the health graph sits in a short fixed band (a tighter HR/sleep
    // gap): under a 3-row top area, as a top-band graph that does not fill, or as a
    // sized body. The first term asks the top area's SHAPE (layout_top_three_rows),
    // not the calendar's rows: a 2-row radar top compiles at the full tier. Presets
    // only ever hit the first term with a calendar top, where both agree.
    health_graph_layer_set_full_mode(layout_top_three_rows(&spec)
        || (spec.top == TOP_BAND_GRAPH && spec.top_kind == TOP_GRAPH_HEALTH
            && spec.top_size != BAND_SIZE_FILL)
        || (spec.body == BODY_HEALTH_GRAPH && spec.body_size != BAND_SIZE_DEFAULT));
#elif defined(PBL_HEALTH)
    health_graph_layer_set_full_mode(spec.calendar_rows == 3);
#endif
    layer_set_frame(time_layer_get_root(), L.time);
    layer_set_frame(calendar_layer_get_root(), L.top);
#if defined(WW_RAIN_RADAR)
    layer_set_frame(rain_radar_layer_get_root(), L.radar);
#endif
    // Tier, full-date, full-mode, band frame and visibility for every band row, in
    // one call — the bars own the fan-out now (see layers/status_bar.h).
    status_bar_apply_view(&spec, &L);
#if defined(WW_VIEW_CYCLE)
    // Each graph layer frames to ITS seat: the top band when a custom layout put it
    // there, else the body. (aplite keeps the plain body frames below — the helper
    // call measured +16 B of image there.)
#if defined(PBL_PLATFORM_EMERY)
    // emery: the forecast layer sits in a clip of its own (forecast_layer.c), framed with it,
    // and draws the view's graph style (set above); Daily summary takes its own band.
    forecast_layer_set_frame(layout_forecast_frame(&spec, &L));
    daily_summary_seat(&spec, &L, daily_bold, daily_ticks, daily_join, graph_days, bounds.size.w);
#else
    layer_set_frame(forecast_layer_get_root(), layout_forecast_frame(&spec, &L));
#endif
#if defined(PBL_HEALTH)
    layer_set_frame(health_graph_layer_get_root(), layout_health_frame(&spec, &L));
#endif
#else
    layer_set_frame(forecast_layer_get_root(), L.bottom);
#if defined(PBL_HEALTH)
    layer_set_frame(health_graph_layer_get_root(), L.bottom);
#endif
#endif
    layer_set_frame(loading_layer_get_root(), L.loading);

    LayerVisibility v = layout_visibility(&spec);
    layer_set_hidden(calendar_layer_get_root(), !v.calendar);
#if defined(WW_RAIN_RADAR)
    layer_set_hidden(rain_radar_layer_get_root(), !v.radar);
#endif
    layer_set_hidden(forecast_layer_get_root(), !v.forecast);
#if defined(PBL_HEALTH)
    layer_set_hidden(health_graph_layer_get_root(), !v.health_graph);
#endif
#if defined(WW_VIEW_CYCLE)
    // Custom per-view omissions (any view may drop its top bar, flick views also the
    // clock; slot 0's clock is belted above, peek forces both back on). Hidden, never destroyed — ticks/refreshes on a hidden layer only
    // set text and frames. Deliberately not routed through LayerVisibility: a field
    // there would oblige the aplite twin's layout_visibility to populate a flag aplite
    // can never raise.
    //
    // The strip must be REFRAMED here too, not just toggled: it is created once at
    // window load from the BOOT view's L.top_status, which is 0-height for a stripless
    // view — a boot onto a Default view without its top bar, or a relaunch-restore
    // onto a stripless flick, would otherwise bake that 0-height frame for the whole
    // session (un-hiding a 0-height layer
    // paints nothing; found by review). An identical-rect write on every preset path.
    layer_set_frame(top_status_layer_get_root(), L.top_status);
    layer_set_hidden(time_layer_get_root(), spec.clock_off != 0);
    layer_set_hidden(top_status_layer_get_root(), spec.strip_off != 0);
#endif
    return layout_full_date(&spec);
}

static void render_active_view(void) {
#if defined(PBL_PLATFORM_APLITE)
    place_view();
#else
    top_status_layer_set_full_date(place_view());
    status_bar_refresh_moved();
#endif
}

#if defined(WW_QUICK_VIEW)
// A Timeline Quick View overlay appeared or retracted: re-render for the new obstruction
// state, then refresh so the clock/status/forecast text re-measures for its (peek vs
// normal) frame — the same render+refresh pairing a flick uses. quick_view on_change cb.
static void quick_view_on_change(void) {
    render_active_view();
    main_window_refresh();
}
#endif

#if defined(PBL_HEALTH)
// See main_window.h. Every row refresh ends here: the load, main_window_refresh() (a
// settings apply, a flick, a Quick View peek, the auto-return), a status send and the
// minute tick, whose sync is the minute's first and so reads everything shown. The
// readings are those of the visible bars, and the strip's while it shows. What shows
// is read off the layers' hidden flags, which render_active_view set from the view on
// screen: no view is recomputed here, so no persist read either.
void main_window_sync_health(void) {
    if (!health_renderable()) { return; }
    const uint8_t strip = layer_get_hidden(top_status_layer_get_root())
                              ? 0 : top_status_layer_live_health();
    if (health_summary_sync(status_bar_visible_live_health() | strip, time(NULL))) {
        status_bar_refresh_live_health();
        if (strip) { top_status_layer_refresh(); }
    }
}

// See main_window.h. Called once from app_message.c's config_dirty block, and kept OUT
// of main_window_refresh() on purpose: that refresh is also the flick, quick-view-peek
// and auto-return path. The flick warms and repaints the graph itself, and only when the
// incoming view actually shows it (health_warm_for_incoming_view); peek and
// auto-return do not touch the graph at all. Folding this in would put an unconditional
// 24-bucket health compute plus its label measurements on all three — most visibly on
// every wrist flick. No visibility gate on purpose: the compute re-measures the graph's
// left-axis labels (its own strip, bottom_view.h), and a settings apply that changed the
// label font must refresh that even while the health view is hidden; the repaint half costs
// nothing then (paint_mark). health_graph_renderable() gates it: an unreachable graph (health
// off, no sensors, or no graph view in the configured cycle) has nothing to compute, and
// current_view_spec() resolves the graph away in exactly those cases, so this can never
// skip a visible graph's repaint.
//
// Also the health_cache repaint hook, which fires for the loading frame, a rollover's
// paint-first, and a sliced build's completion. The cache is kept only while the graph is
// reachable, but a build already under way finishes after a settings apply took the graph
// away: the same gate keeps that graph from computing.
void main_window_refresh_health_graph(void) {
    if (health_graph_renderable()) { health_graph_layer_refresh(); }
}
#endif

#if defined(PBL_HEALTH) && defined(WW_VIEW_CYCLE)
// A view transition (flick, auto-return, a config/availability re-apply) can bring the
// health graph on screen while the minute tick's 15-minute re-read skipped it (that read
// runs only while the graph shows), so re-read the in-progress hour before the render:
// the graph's first paint is current. The rows' readings follow the render's refresh
// (main_window_sync_health).
static void health_warm_for_incoming_view(void) {
    ViewSpec ns = current_view_spec();
    if (layout_visibility(&ns).health_graph) {
        health_cache_refresh_current_hour();
        health_graph_layer_refresh();
    }
}
#endif

// Put the current view on screen after the cursor or the configured views changed (a
// flick, the auto-return, a settings or availability re-apply): the graph's transition
// heal above, then the reframe and a refresh of everything shown.
static void show_view(void) {
#if defined(PBL_HEALTH) && defined(WW_VIEW_CYCLE)
    health_warm_for_incoming_view();
#endif
    render_active_view();
    main_window_refresh();
}

#if defined(WW_VIEW_CYCLE)
static void tap_handler(AccelAxisType axis, int32_t direction) {
    // view_flick_accept (layout.h) debounces one flick's per-axis echoes and, with Double
    // flick on, passes only a pair's second flick; on emery the big alerts' router calls it
    // (flick_alerts_route, below). A rejected flick changes nothing here: no view, no
    // auto-return restart, no health warm.
    time_t now_s;
    uint16_t now_ms_part = time_ms(&now_s, NULL);
#if defined(WW_ALERT_FLICK)
    // emery: the big alerts on screen answer the flick first (flick_alerts_route), which leaves
    // the view to it only where it switches. A shrink or a dismissal moves no view, restarts no
    // auto-return and warms no health.
    if (flick_alerts_route((uint32_t) now_s * 1000u + now_ms_part) != FLICK_SWITCH) { return; }
#else
    if (!view_flick_accept(&s_flick_gate, (uint32_t) now_s * 1000u + now_ms_part,
                           config_get()->view_double_flick)) {
        return;
    }
#endif

    uint8_t next = next_view_index(s_view_index);
    if (next == s_view_index) { return; }   // nothing else enabled/available (pair consumed)
    s_view_index = next;
    s_flick_epoch = now_s;                   // restart the auto-return timer (time_ms's
                                             // seconds are time(NULL)'s UTC epoch)
    show_view();
}

// Take tap events only while a flick can move the cursor (layout.h view_cycle_flickable),
// so a face with one view is not woken by every wrist flick. The cycle changes only with a
// settings apply, and each one calls this, as the load does; the unload passes NULL. On emery
// the big alerts on screen count too, so every change of the bars calls it as well
// (main_window_bars_changed, main_window_flick_follow).
static void tap_follow_cycle(const uint32_t *words) {
#if defined(WW_ALERT_FLICK)
    // emery: and while a flick does something to a big alert on screen (flick_alerts_answer), even
    // on a face of one screen: it shrinks one, or dismisses one while Double flick to dismiss is on.
    // The cycle first, so a face whose cursor moves reads no big alert.
    const bool want = words && (view_cycle_flickable(words) || flick_alerts_answer());
#else
    const bool want = words && view_cycle_flickable(words);
#endif
    if (want == s_tap_subscribed) { return; }
    s_tap_subscribed = want;
    if (want) {
        accel_tap_service_subscribe(tap_handler);
    } else {
        accel_tap_service_unsubscribe();
    }
}
#endif

#if defined(WW_COLOR_BACKLIGHT) || defined(WW_COUNTDOWNS)
// The app's focus, did_focus only (night_light.c night_light_focus says why), for each part
// that follows it: the night light, which hands the LED to a notification, and the countdowns'
// clock, which stops while the watchface is covered.
static void focus_handler(bool in_focus) {
#if defined(WW_COLOR_BACKLIGHT)
    night_light_focus(in_focus);
#endif
#if defined(WW_COUNTDOWNS)
    countdown_clock_focus(in_focus);
#endif
}
#endif

static void main_window_load(Window *window) {
    Layer *window_layer = window_get_root_layer(window);
    GRect bounds = layer_get_bounds(window_layer);
    main_window_apply_theme();
    paint_start(window_layer);
#if defined(PBL_HEALTH)
    // Before any health read: the hourly reads borrow the paint scratch for their
    // minute records (paint_scratch.h), instead of 720 B of their own.
    health_set_minute_scratch(g_paint_scratch.health_minutes);
#endif

#if defined(WW_VIEW_CYCLE)
    // Restore the view cursor across a relaunch, gated on the same window the
    // user's own auto-return setting already allows a non-default view to live
    // (or MAX_STALE_TIME_SEC when auto-return is off). Must run before
    // current_view_spec() below, which reads s_view_index indirectly.
    time_t unload_epoch = persist_get_watchface_unload_epoch();
    time_t restore_window = (config_get()->view_reset_min > 0)
                                 ? (time_t) config_get()->view_reset_min * 60
                                 : (time_t) MAX_STALE_TIME_SEC;
    if (unload_epoch > 0 && time(NULL) - unload_epoch <= restore_window) {
        uint8_t restored = (uint8_t) persist_get_view_cursor();
        uint32_t words[3];
        config_view_words(words);
        if (restored < 3
                && view_slot_available(words[restored],
                                       main_window_radar_has_data(), health_renderable())) {
            s_view_index = restored;
            s_flick_epoch = time(NULL);   // restored a non-default view → run its full window
        }
        // else: corrupt flash, or the slot no longer resolves to anything (e.g. a
        // future config migration redefined/disabled it) — stay on the default view.
    }
#endif

    ViewSpec spec = current_view_spec();
    MainLayout L = layout_compute_spec(bounds, &spec, LAYOUT_METRICS_NOW());

    forecast_layer_create(window_layer, L.bottom);
#if defined(PBL_PLATFORM_EMERY)
    // emery: Daily summary, framed on its band by every render (render_active_view).
    daily_summary_layer_create(window_layer);
#endif
#if defined(PBL_HEALTH)
    health_graph_layer_create(window_layer, L.bottom);
#endif
    // Every band status row, each already seeded with the boot view's tier and date
    // density and framed to the band its source occupies. POSITION IS LOAD-BEARING:
    // the bands overlap (on the 144px watches at compact tier the calendar spans
    // [15,45) and the upper status band [29,46)) and both sides paint opaque fills,
    // so the bars must be added AFTER the body graphs and BEFORE the calendar, clock,
    // radar and strip; a part takes those it overlaps along when it draws (paint.h), in this
    // order. See layers/status_bar.h. A bar no configured view shows is never
    // read.
#if defined(WW_VIEW_CYCLE)
    status_bar_set_in_use(config_bar_sources());
#endif
    status_bar_create_all(window_layer, &spec, &L);
    time_layer_create(window_layer, L.time);
    calendar_layer_create(window_layer, L.top);
#if defined(WW_RAIN_RADAR)
    rain_radar_layer_create(window_layer, L.radar);
#endif
    // Boot tier push: the strip resolves its slots inside create(), and the date
    // slot needs the BOOT view's density — not the Clay hint. Also fixes the stale
    // date after a relaunch-restore onto a none-tier view.
    top_status_layer_set_full_date(layout_full_date(&spec));
    top_status_layer_create(window_layer, L.top_status); // +1 height already in L.top_status
    loading_layer_create(window_layer, L.loading);
    loading_layer_refresh();
    app_message_send_startup_state(loading_layer_data_is_fresh());
#if defined(WW_VIEW_CYCLE)
    // Seed the applied-cycle snapshot with the boot config so the first same-cycle
    // re-apply (e.g. an incoming radar update) doesn't read it as a settings change
    // and reset a cursor the user has since flicked (or we just restored above).
    config_view_words(s_applied_view_word);
#endif
    render_active_view();
#if defined(PBL_HEALTH)
    // Repaint the health graph when the cache shows its loading frame, a rollover's
    // paint-first or a finished deferred build (see main_window_refresh_health_graph
    // above). The rows' live-health readings come from the health summary instead
    // (main_window_sync_health), which this cache never changes.
    health_cache_set_repaint(main_window_refresh_health_graph);
    // Warm the cache at boot when a view can show the graph — restoring a fresh-enough
    // snapshot if we have one, so the graph doesn't reshow "Loading health data"
    // for a relaunch that changed little; otherwise a full build, as before.
    health_cache_keep(health_graph_renderable());
    // The readings the boot view's rows show, which their create-time refreshes have
    // resolved: the first paint shows them, not the summary's unread "0"/"--".
    main_window_sync_health();
#endif
#if defined(WW_VIEW_CYCLE)
    tap_follow_cycle(s_applied_view_word);   // the boot cycle, seeded above
#endif
#if defined(WW_QUICK_VIEW)
    // Switch to the peek view (and back) whenever a Timeline Quick View overlay appears or
    // retracts. See quick_view_on_change / render_active_view.
    quick_view_subscribe(quick_view_on_change);
#endif
#if defined(WW_COLOR_BACKLIGHT)
    // Take over the backlight LED: subscribe to app focus and tint immediately if the
    // clock is already inside the user's night window. A wrist-raise at 03:00 is what
    // launches the face, and the light is on for exactly that raise — waiting for the
    // first minute boundary would show white for the one look that mattered. Only emery
    // has a colour backlight, so this is compiled out everywhere else (night_light.h).
    night_light_init();
#endif
#if defined(WW_COLOR_BACKLIGHT) || defined(WW_COUNTDOWNS)
    // The app has one set of focus handlers (the SDK keeps the last subscription), so the parts
    // that follow focus share this one (focus_handler).
    app_focus_service_subscribe_handlers((AppFocusHandlers) { .did_focus = focus_handler });
#endif
#if defined(WW_COUNTDOWNS)
    // A countdown in seconds at launch counts from the first second, not the first minute tick,
    // and a big alert at launch takes flicks from the first (emery).
    main_window_bars_changed();
#endif
    MEMORY_LOG_HEAP("after_window_load");
}

static void main_window_unload(Window *window) {
#if defined(WW_VIEW_CYCLE)
    tap_follow_cycle(NULL);
#endif
#if defined(WW_QUICK_VIEW)
    quick_view_unsubscribe();
#endif
#if defined(WW_COLOR_BACKLIGHT) || defined(WW_COUNTDOWNS)
    app_focus_service_unsubscribe();
#endif
#if defined(WW_COLOR_BACKLIGHT)
    // Hand the LED back before anything else is torn down. Safe this late in the lifecycle:
    // it reads no config (already unloaded by now — see the note below) and touches no
    // layer, only the LED.
    night_light_deinit();
#endif
#if defined(WW_COUNTDOWNS)
    countdown_clock_stop();   // before the bars it ticks go
#endif
#if defined(WW_ALERT_FLICK)
    // emery: what a flick left of the big alerts, as far as the rain alert's spell moved it.
    persist_set_alert_flick(alert_flick_live());
#endif
    // Snapshot session state for a possible relaunch (see main_window_load's
    // restore logic above). config is already unloaded by this point
    // (config_get() returns NULL) — watchface.c's deinit() calls config_unload()
    // before main_window_destroy() — so nothing below may call it.
#if defined(WW_VIEW_CYCLE)
    persist_set_view_cursor(s_view_index);
    persist_set_watchface_unload_epoch(time(NULL));
#endif
#if defined(PBL_HEALTH)
    health_cache_persist_save();   // only while kept: no config here to ask
#endif
    MEMORY_LOG_HEAP("before_window_unload");
    paint_stop();
    time_layer_destroy();
    status_bar_destroy_all();
    forecast_layer_destroy();
#if defined(PBL_PLATFORM_EMERY)
    daily_summary_layer_destroy();   // emery
#endif
#if defined(PBL_HEALTH)
    health_graph_layer_destroy();
#endif
    calendar_layer_destroy();
#if defined(WW_RAIN_RADAR)
    rain_radar_layer_destroy();
#endif
    top_status_layer_destroy();
    loading_layer_destroy();
    MEMORY_LOG_HEAP("after_window_unload");
}

static void minute_handler(struct tm *tick_time, TimeUnits units_changed) {
    // Every part follows its own data; what one reads off the clock as it draws (a days graph's
    // past steps, a date in a band bar) moves with the hour or the day.
    if (units_changed & (HOUR_UNIT | DAY_UNIT)) { paint_all(); }
#if defined(WW_ALERT_FLICK)
    // emery: what a flick left of the rain alert follows its spell before the bars read it.
    rain_countdown_follow(watch_services_now());
#endif
    time_layer_tick();
#if defined(WW_COLOR_BACKLIGHT)
    // Cross the night window's edges on the minute the clock crosses them. Silent on
    // the ~1438 ticks a day the answer does not move (night_light_refresh tracks what
    // it last applied and issues no SDK call otherwise), so the steady-state cost is a
    // 5-byte persist read and two integer compares. Deliberately NOT gated on
    // units_changed: the boundaries are whole hours, but a settings save that MOVED
    // them can land between ticks, and this cadence is what heals that.
    night_light_refresh();
#endif
    /* tm_hour==0 missed day changes from emulator time jumps (same clock, new date). */
    if (units_changed & DAY_UNIT) {
        calendar_layer_refresh();
        top_status_layer_refresh();
#if defined(PBL_PLATFORM_EMERY)
        main_window_daily_changed();   // emery: yesterday drops out of Daily summary
#endif
    }
    top_status_layer_tick();
#if defined(WW_ON_DEMAND)
    // The strip's tick re-derives its own On demand items and countdowns; a band bar
    // with them needs the same per-minute pass, or its rain countdown, Quiet time and
    // Plugin value countdown would stand still.
    status_bar_tick();
#endif
    loading_layer_refresh();
#if defined(PBL_HEALTH)
    // Keep the cache warm while a view can show the health graph, its one reader
    // (rollover-warm then; the 15-min current-hour re-read only while the graph is on
    // screen), and repaint the graph from it. The render path stays HealthService-free.
    // Asked here too, not only on a settings apply: health_available() latches its first
    // yes on whichever check asks first. On screen = not hidden: render_active_view set
    // the flag from the view on screen, a Quick View peek's included.
    const bool graph_shown = !layer_get_hidden(health_graph_layer_get_root());
    health_cache_keep(health_graph_renderable());
    health_cache_tick(graph_shown);
    if (graph_shown) { health_graph_layer_refresh(); }
    // The rows' readings: the minute's first sync reads every one the visible rows show
    // (only VISIBLE rows: the hidden Health bar's default line is all health slots).
    main_window_sync_health();
#endif
#if defined(WW_VIEW_CYCLE)
    // Auto-return to the default view once view_reset_min minutes of real time have
    // elapsed since the flick — elapsed seconds, not minute-tick edges, so a flick late
    // in a wall-clock minute still gets its full window before snapping back.
    if (s_view_index != 0
            && view_auto_return_due(time(NULL), s_flick_epoch, config_get()->view_reset_min)) {
        s_flick_epoch = 0;
        s_view_index = 0;
        show_view();
    }
#endif
#if !defined(WW_FIXTURE_NOW_YEAR) && defined(WW_RAIN_RADAR)
    // Live builds only: advance the radar window when a fetch boundary passes.
    // Fixtures are frozen snapshots anchored to the fixture clock — their window
    // must never self-advance. time(NULL) is the real wall clock even in fixture
    // builds (watch_services_now() freezes it for display but mktime/TZ/DST make
    // it unsafe to compare against the JS-derived radar start), so the advance
    // logic would roll the whole window to empty and re-anchor to real time.
    // (aplite has no radar — WW_RAIN_RADAR undefined — so this drops out.)
    if (rain_radar_layer_tick(time(NULL))) {
        // Window advanced — re-evaluate the top view, mirroring the arrival path.
        main_window_apply_top_view();
    }
#endif
#if defined(WW_COUNTDOWNS)
    // Last, once the bars above are this minute's: a countdown that starts, ends or counts in
    // seconds before the next tick wakes the watch then.
    main_window_bars_changed();
#endif
}

/*----------------------------
-------- EXTERNAL ------------
----------------------------*/

void main_window_create() {
    s_main_window = window_create();

    window_set_window_handlers(s_main_window, (WindowHandlers) {
        .load = main_window_load,
        .unload = main_window_unload
    });

    tick_timer_service_subscribe(MINUTE_UNIT | DAY_UNIT, minute_handler);

    window_stack_push(s_main_window, true);
    time_layer_refresh();
}

void main_window_apply_top_view() {
#if defined(PBL_HEALTH)
    // A settings change that brings the graph into the cycle (health on, or a graph
    // view added) warms the cache immediately, and one that takes it away stops it; the
    // rows' readings follow the refresh below (main_window_sync_health).
    health_cache_keep(health_graph_renderable());
#endif
    // Re-apply the current view after radar availability or config changed. A radar/health
    // view whose data or capability vanished degrades in place via view_spec_resolve. But a
    // settings change that redefines the cycle makes the cursor's old slot mean a different
    // view — return to the default then, so the cursor never strands on a stale slot (the
    // "default view never shows after changing settings" bug). A same-cycle re-apply (radar
    // availability flip) leaves the cursor where the user put it.
#if defined(WW_VIEW_CYCLE)
    uint32_t words[3];
    config_view_words(words);
    s_view_index = view_cursor_after_config(s_view_index, s_applied_view_word, words);
    memcpy(s_applied_view_word, words, sizeof(s_applied_view_word));
    tap_follow_cycle(words);
    // Only the bars the new views show are read from here on: one that joins is read now,
    // before the live-health check below looks at its slots; one that left is read no
    // more, not even by the reframe.
    status_bar_set_in_use(config_bar_sources());
#endif
    // After the cursor re-resolution above: the heal reads the view it lands on.
    show_view();
}

void main_window_apply_theme(void) {
    window_set_background_color(s_main_window, theme_bg());
}

void main_window_refresh() {
#if defined(WW_COLOR_BACKLIGHT)
    // Not a window surface, but this is the face's one "the user may have just changed
    // something" checkpoint — app_message.c's config block reaches it through
    // main_window_apply_top_view() — and a tint picked while sitting inside one's own
    // night window has to appear on save, not up to a minute later. Affordable on the
    // flick/peek paths for the same reason loading_layer_refresh() below is: unless the
    // state actually moved it short-circuits to a 5-byte persist read and two compares,
    // with no SDK call at all.
    // A Clay save that changes ONLY the night-light tuple leaves config_dirty false and
    // never reaches here; app_message.c's night_light_dirty block calls
    // night_light_refresh() directly for that case, so neither path waits for a tick.
    night_light_refresh();
#endif
    time_layer_refresh();
#if defined(PBL_PLATFORM_EMERY)
    daily_summary_layer_refresh();   // emery: its font and colours follow the settings
#endif
    // Every band row, on the same weather-data / settings / flick checkpoint. A
    // compact-top-view toggle changes the band's font and slot geometry, so each row
    // re-measures here rather than waiting for the next minute tick.
    status_bar_refresh_all();
    forecast_layer_refresh();
    calendar_layer_refresh();
    top_status_layer_refresh();
    // The loading/notice overlay too: it is a whole-window surface like the rest,
    // and keeping it out of this set is what made each new repaint path forget it
    // (a config-only theme flip left it on the old polarity, most recently). Cheap
    // and idempotent — a repaint mark plus one or two persist reads — so the flick/peek
    // paths can afford it; on aplite (no flick — WW_VIEW_CYCLE is compiled out)
    // this runs on the settings/fetch checkpoints only.
    loading_layer_refresh();
#if defined(PBL_HEALTH)
    // The rows above can newly show a health reading (a settings change, a flick, the
    // strip a Quick View peek brings back): read it now, not at the next tick.
    main_window_sync_health();
#endif
#if defined(WW_COUNTDOWNS)
    // A flick or a peek can bring a countdown in seconds on screen, or take it off, and a big
    // alert (emery).
    main_window_bars_changed();
#endif
}

#if defined(WW_COUNTDOWNS)
void main_window_bars_changed(void) {
    countdown_clock_arm();
#if defined(WW_ALERT_FLICK)
    // emery: what a flick left follows the bars, and the tap service the big alerts on screen.
    flick_alerts_flush();
    tap_follow_cycle(s_applied_view_word);
#endif
}
#endif

#if defined(PBL_PLATFORM_EMERY)
void main_window_daily_changed(void) {
    // emery: the look follows the days' texts and is the band's height, so a view that shows
    // the summary lays out again.
    if (current_view_spec().daily != 0) { render_active_view(); }
    daily_summary_layer_refresh();
}
#endif

#if defined(WW_ALERT_FLICK)
void main_window_flick_follow(void) {
    tap_follow_cycle(s_applied_view_word);
}
#endif

void main_window_destroy() {
    tick_timer_service_unsubscribe();
    window_destroy(s_main_window);
}
