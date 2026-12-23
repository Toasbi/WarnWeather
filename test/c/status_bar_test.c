// Host test for src/c/layers/status_bar.c — the single owner of the band status
// rows. Replaces the separate weather_status_layer / health_status_layer tests,
// which pinned the same lifecycle twice and (because the radar copy had no test at
// all) missed the missing-accessor bug that collapse fixes.
//
// Built FOUR times by scripts/test-c.sh:
//   - evolving:  -DPBL_HEALTH -DWW_RAIN_RADAR -DWW_ON_DEMAND => STATUS_BAR_COUNT == 3,
//                plus the minute tick (status_bar_tick)
//   - emery:     the same, with -DPBL_PLATFORM_EMERY and the countdowns and the After a
//                flick it has            => STATUS_BAR_COUNT == 6, and what a flick
//                reaches (status_bar_flick_shown)
//   - round:     emery's, with -DPBL_ROUND: a bar in a narrow band takes the smaller type
//   - aplite:    none of the three               => STATUS_BAR_COUNT == 1, no tick
// The second build is what pins the compact-enum contract: it is the only place a
// stray unguarded STATUS_BAR_RADAR / STATUS_BAR_HEALTH becomes a compile error,
// because the shared CFLAGS force -DPBL_HEALTH for every other host test.

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "c/windows/layout.h"
#include "c/appendix/status_line.h"
#include "c/layers/status_row.h"
#include "c/layers/status_bar.h"

struct GContext { int unused; };
struct Layer {
    GRect frame;
    LayerUpdateProc update_proc;
    bool hidden;
};
struct StatusRow { uint8_t line_id; };

// A band's width: the 144 px screen's, and on the round watch one wide enough for the view's own type
// (narrow_bars_take_the_smaller_type has the narrow ones).
#if defined(PBL_ROUND)
#define BAND_W 228
#else
#define BAND_W 144
#endif

static int s_failures;
static int s_sequence;

// Per-line-id records, so the assertions stay meaningful whatever
// STATUS_BAR_COUNT is in this build.
static int s_layer_create_seq[STATUS_LINE_COUNT];
static int s_add_seq[STATUS_LINE_COUNT];
static int s_row_create_seq[STATUS_LINE_COUNT];
static int s_apply_seq[STATUS_LINE_COUNT];
static int s_refresh_seq[STATUS_LINE_COUNT];
static int s_row_destroy_seq[STATUS_LINE_COUNT];
static int s_layer_destroy_seq[STATUS_LINE_COUNT];
static int s_apply_count[STATUS_LINE_COUNT];
static int s_refresh_count[STATUS_LINE_COUNT];
static int s_dirty_count[STATUS_LINE_COUNT];
static int s_draw_count[STATUS_LINE_COUNT];
static GRect s_last_bounds[STATUS_LINE_COUNT];
static uint8_t s_last_tier[STATUS_LINE_COUNT];
static bool s_last_full_date[STATUS_LINE_COUNT];

// Layer* -> line id, so the layer stubs can attribute a call. A bar's Layer is
// created and parented BEFORE its StatusRow exists, so those two sequence numbers
// are captured live into the pending slots and transferred when the row arrives —
// otherwise the ordering assertions would be testing the stub, not the module.
static Layer *s_layer_of[STATUS_LINE_COUNT];
static Layer *s_pending_layer;
static int s_pending_create_seq;
static int s_pending_add_seq;

static bool s_refresh_changed;
// Each line's health readings (services/health_summary.h HEALTH_SUMMARY_* bits). The
// aplite build, without health, reads none of them.
static uint8_t s_live_health[STATUS_LINE_COUNT] __attribute__((unused));

static void expect_int(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

static int line_of_layer(const Layer *layer) {
    for (int i = 0; i < STATUS_LINE_COUNT; i++) {
        if (s_layer_of[i] == layer) { return i; }
    }
    return -1;
}

// --- SDK stubs ---------------------------------------------------------------

Layer *layer_create(GRect frame) {
    Layer *layer = malloc(sizeof(*layer));
    layer->frame = frame;
    layer->update_proc = NULL;
    layer->hidden = false;
    s_pending_layer = layer;
    s_pending_create_seq = ++s_sequence;
    return layer;
}

void layer_set_update_proc(Layer *layer, LayerUpdateProc update_proc) {
    layer->update_proc = update_proc;
}

void layer_add_child(Layer *parent, Layer *child) {
    (void) parent;
    s_pending_layer = child;
    s_pending_add_seq = ++s_sequence;
}

GRect layer_get_bounds(const Layer *layer) {
    return GRect(0, 0, layer->frame.size.w, layer->frame.size.h);
}

void layer_mark_dirty(Layer *layer) {
    int id = line_of_layer(layer);
    if (id >= 0) { s_dirty_count[id]++; }
}

void layer_destroy(Layer *layer) {
    int id = line_of_layer(layer);
    if (id >= 0) { s_layer_destroy_seq[id] = ++s_sequence; s_layer_of[id] = NULL; }
    free(layer);
}

void layer_set_frame(Layer *layer, GRect frame) {
    // The real SDK marks a layer dirty when its frame actually changes; a bar whose
    // band moves relies on exactly that for its repaint, so the stub reproduces it.
    if (frame.origin.x != layer->frame.origin.x || frame.origin.y != layer->frame.origin.y
            || frame.size.w != layer->frame.size.w || frame.size.h != layer->frame.size.h) {
        int id = line_of_layer(layer);
        if (id >= 0) { s_dirty_count[id]++; }
    }
    layer->frame = frame;
}

GRect layer_get_frame(const Layer *layer) { return layer->frame; }
bool grect_equal(const GRect *const a, const GRect *const b) {
    return a->origin.x == b->origin.x && a->origin.y == b->origin.y
        && a->size.w == b->size.w && a->size.h == b->size.h;
}

void layer_set_hidden(Layer *layer, bool hidden) { layer->hidden = hidden; }
bool layer_get_hidden(const Layer *layer) { return layer->hidden; }

// --- StatusRow stubs ---------------------------------------------------------

StatusRow *status_row_create(uint8_t line_id) {
    StatusRow *row = malloc(sizeof(*row));
    row->line_id = line_id;
    // Bind the pending layer to this line and transfer the sequence numbers that
    // were captured when it was actually created and parented.
    s_layer_of[line_id] = s_pending_layer;
    s_layer_create_seq[line_id] = s_pending_create_seq;
    s_add_seq[line_id] = s_pending_add_seq;
    s_row_create_seq[line_id] = ++s_sequence;
    return row;
}

void status_row_destroy(StatusRow *row) {
    if (!row) { return; }
    s_row_destroy_seq[row->line_id] = ++s_sequence;
    free(row);
}

void status_row_apply(StatusRow *row, GRect bounds, uint8_t tier, bool full_date) {
    const uint8_t line_id = row->line_id;
    s_last_bounds[line_id] = bounds;
    s_last_tier[line_id] = tier;
    s_last_full_date[line_id] = full_date;
    s_apply_count[line_id]++;
    s_apply_seq[line_id] = ++s_sequence;
}

bool status_row_refresh(StatusRow *row) {
    if (!row) { return false; }
    s_refresh_count[row->line_id]++;
    s_refresh_seq[row->line_id] = ++s_sequence;
    return s_refresh_changed;
}

void status_row_draw(StatusRow *row, GContext *ctx) {
    if (row && ctx) { s_draw_count[row->line_id]++; }
}

#if defined(PBL_HEALTH)
uint8_t status_row_live_health(const StatusRow *row) {
    return row ? s_live_health[row->line_id] : 0;
}
#endif

#if defined(WW_ON_DEMAND)
static bool s_ticks[STATUS_LINE_COUNT];

bool status_row_ticks(const StatusRow *row) {
    return row && s_ticks[row->line_id];
}
#endif

#if defined(WW_COUNTDOWNS)
bool status_row_counts_seconds(const StatusRow *row) {
    (void) row;
    return false;
}
#endif

#if defined(WW_ALERT_FLICK)
// Each line's big alerts (status_row_flick_shown), as its last refresh found them.
static uint32_t s_flick[STATUS_LINE_COUNT];

uint32_t status_row_flick_shown(const StatusRow *row) {
    return row ? s_flick[row->line_id] : 0;
}
#endif

// --- helpers -----------------------------------------------------------------

static ViewSpec spec_of(uint8_t rows, uint8_t upper, uint8_t lower, uint8_t tier) {
    ViewSpec s;
    memset(&s, 0, sizeof(s));
    s.calendar_rows = rows;
    s.top = (rows > 0) ? TOP_BAND_CALENDAR : TOP_BAND_EMPTY;
    s.body = BODY_FORECAST;
    s.status_upper = upper;
    s.status_lower = lower;
    s.status_tier = tier;
    return s;
}

static MainLayout layout_of(GRect upper, GRect lower) {
    MainLayout L;
    memset(&L, 0, sizeof(L));
    L.status = upper;
    L.status_lower = lower;
    return L;
}

static void reset_records(void) {
    memset(s_apply_count, 0, sizeof(s_apply_count));
    memset(s_refresh_count, 0, sizeof(s_refresh_count));
    memset(s_dirty_count, 0, sizeof(s_dirty_count));
}

// --- tests -------------------------------------------------------------------

// The forecast bar exists on every platform, so lifecycle is pinned on it.
static void create_wires_every_bar_in_order(void) {
    Layer parent = {0};
    GContext ctx = {0};
    s_refresh_changed = true;

    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);

    const int fc = STATUS_LINE_FORECAST;
    expect_int("create.layer_before_add", s_layer_create_seq[fc] < s_add_seq[fc], 1);
    expect_int("create.add_before_row", s_add_seq[fc] < s_row_create_seq[fc], 1);
    expect_int("create.row_before_apply", s_row_create_seq[fc] < s_apply_seq[fc], 1);
    expect_int("create.apply_before_refresh", s_apply_seq[fc] < s_refresh_seq[fc], 1);
    // One seat only: create_all leans on refresh_row, whose first act is apply_row.
    expect_int("create.apply_count", s_apply_count[fc], 1);
    expect_int("create.refresh_count", s_refresh_count[fc], 1);
    expect_int("create.dirty", s_dirty_count[fc], 1);
    expect_int("create.tier", s_last_tier[fc], LAYOUT_TIER_COMPACT);
    // calendar_rows 2 => a calendar is shown => the date slot is NOT the full date.
    expect_int("create.full_date", s_last_full_date[fc], 0);
    // The forecast is the UPPER source here, so it takes L.status.
    expect_int("create.band.y", s_last_bounds[fc].origin.y, 0);
    expect_int("create.band.h", s_last_bounds[fc].size.h, 20);

    Layer *root = s_layer_of[fc];
    expect_int("create.has_layer", root != NULL, 1);
    root->update_proc(root, &ctx);
    expect_int("draw.delegated", s_draw_count[fc], 1);

    status_bar_destroy_all();
    expect_int("destroy.row_before_layer",
               s_row_destroy_seq[fc] < s_layer_destroy_seq[fc], 1);
}

// A source in the LOWER slot must be framed to L.status_lower, and a source in
// neither slot must be hidden. This is the rule the six duplicated ternaries in
// main_window.c used to express one bar at a time.
static void apply_view_assigns_bands_and_visibility(void) {
    Layer parent = {0};
    s_refresh_changed = false;

    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);

    const int fc = STATUS_LINE_FORECAST;

    // Swap the forecast into the LOWER slot: same content, different band.
    ViewSpec swapped = spec_of(2, STATUS_SRC_NONE, STATUS_SRC_FORECAST, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&swapped, &L);
    expect_int("swap.forecast_takes_lower", s_layer_of[fc]->frame.origin.y, 90);
    expect_int("swap.forecast_visible", s_layer_of[fc]->hidden, 0);

    // A view with no forecast source at all hides the bar but still frames it.
    ViewSpec none = spec_of(2, STATUS_SRC_NONE, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&none, &L);
    expect_int("nosrc.forecast_hidden", s_layer_of[fc]->hidden, 1);
    expect_int("nosrc.still_framed", s_layer_of[fc]->frame.size.w, BAND_W);

    status_bar_destroy_all();
}

static void tier_and_full_date_are_change_gated(void) {
    Layer parent = {0};
    s_refresh_changed = true;

    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);

    const int fc = STATUS_LINE_FORECAST;
    reset_records();

    // Same spec => no re-apply, no refresh, no repaint.
    status_bar_apply_view(&spec, &L);
    expect_int("same_spec.no_apply", s_apply_count[fc], 0);
    expect_int("same_spec.no_refresh", s_refresh_count[fc], 0);
    expect_int("same_spec.no_dirty", s_dirty_count[fc], 0);

    // Changed tier => applies and refreshes.
    ViewSpec full = spec_of(3, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_FULL);
    reset_records();
    status_bar_apply_view(&full, &L);
    expect_int("new_tier.applied", s_last_tier[fc], LAYOUT_TIER_FULL);
    expect_int("new_tier.refreshed", s_refresh_count[fc] >= 1, 1);
    expect_int("new_tier.dirty", s_dirty_count[fc] >= 1, 1);

    // Changed tier with UNCHANGED content => applies + refreshes but must not
    // repaint (the forecast bar has no geometry tracking; the SDK's own
    // layer_set_frame dirty covers a real band move).
    s_refresh_changed = false;
    reset_records();
    ViewSpec compact = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&compact, &L);
    expect_int("tier_change_same_content.applied", s_last_tier[fc], LAYOUT_TIER_COMPACT);
    expect_int("tier_change_same_content.refreshed", s_refresh_count[fc] >= 1, 1);
    expect_int("tier_change_same_content.no_dirty", s_dirty_count[fc], 0);

    // No calendar => the date slot renders the full date.
    ViewSpec nocal = spec_of(0, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_NONE);
    status_bar_apply_view(&nocal, &L);
    expect_int("nocal.full_date", s_last_full_date[fc], 1);
#if defined(WW_VIEW_CYCLE)
    // Colour watches: a radar top carries 3 calendar rows (it compiles at the full
    // tier) but draws no calendar — the full date, not the month.
    ViewSpec cal3 = spec_of(3, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_FULL);
    status_bar_apply_view(&cal3, &L);
    expect_int("cal3.month", s_last_full_date[fc], 0);
    ViewSpec radar_top = cal3;
    radar_top.top = TOP_BAND_RADAR;
    status_bar_apply_view(&radar_top, &L);
    expect_int("radar_top.full_date", s_last_full_date[fc], 1);
#endif

    status_bar_destroy_all();
}

#if defined(PBL_HEALTH)
// Visible = not hidden: the bars a view shows are the ones status_bar_apply_view left
// unhidden, so each case applies its view first.
static void live_health_gate(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_live_health, 0, sizeof(s_live_health));

    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);
    status_bar_apply_view(&spec, &L);

    expect_int("health.none_initially", status_bar_visible_live_health(), 0);

    // A live health slot on the FORECAST bar must be seen. Before the collapse the
    // radar bar had no accessor at all, so the same slot there went unnoticed —
    // this gate now covers every bar by construction.
    s_live_health[STATUS_LINE_FORECAST] = 1;
    expect_int("health.forecast_seen", status_bar_visible_live_health(), 1);

    reset_records();
    status_bar_refresh_live_health();
    expect_int("health.forecast_refreshed", s_refresh_count[STATUS_LINE_FORECAST] >= 1, 1);

    // The same live slot on a bar the view on screen hides must gate nothing: the
    // minute handler asks about the view on screen, not about configured lines,
    // and a hidden bar is re-resolved by the refresh_all that unhides it.
    ViewSpec hidden = spec_of(2, STATUS_SRC_NONE, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&hidden, &L);
    expect_int("health.hidden_not_seen", status_bar_visible_live_health(), 0);
    reset_records();
    status_bar_refresh_live_health();
    expect_int("health.hidden_not_refreshed", s_refresh_count[STATUS_LINE_FORECAST], 0);

    status_bar_apply_view(&spec, &L);
    s_live_health[STATUS_LINE_FORECAST] = 0;
    reset_records();
    status_bar_refresh_live_health();
    expect_int("health.no_slot_no_refresh", s_refresh_count[STATUS_LINE_FORECAST], 0);

    status_bar_destroy_all();
    memset(s_live_health, 0, sizeof(s_live_health));
    expect_int("destroy.live_health_false", status_bar_visible_live_health(), 0);
}
#endif

#if defined(WW_ON_DEMAND)
// The minute tick (and a radar rescan) must reach ANY visible bar that ticks
// (status_row_ticks: On demand items, a Plugin value's countdown) — Quiet time, the rain
// alert and a countdown are re-derived only by a refresh — and nothing else: a bar that
// does not tick, or one the view on screen hides, spends no persist reads. Visible is
// what status_bar_apply_view last wrote.
static void tick_refreshes_visible_ticking_bars(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_ticks, 0, sizeof(s_ticks));
    memset(s_live_health, 0, sizeof(s_live_health));

    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);
    status_bar_apply_view(&spec, &L);
    const int fc = STATUS_LINE_FORECAST;

    reset_records();
    status_bar_tick();
    expect_int("on_demand.no_slot_no_refresh", s_refresh_count[fc], 0);

    s_ticks[fc] = true;
    reset_records();
    status_bar_tick();
    expect_int("on_demand.visible_refreshed", s_refresh_count[fc], 1);
    expect_int("on_demand.visible_dirtied", s_dirty_count[fc], 1);

    // An unchanged signature refreshes but does not repaint.
    s_refresh_changed = false;
    reset_records();
    status_bar_tick();
    expect_int("on_demand.quiet_minute_refreshed", s_refresh_count[fc], 1);
    expect_int("on_demand.quiet_minute_no_dirty", s_dirty_count[fc], 0);
    s_refresh_changed = true;

    ViewSpec hidden = spec_of(2, STATUS_SRC_NONE, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&hidden, &L);
    reset_records();
    status_bar_tick();
    expect_int("on_demand.hidden_not_refreshed", s_refresh_count[fc], 0);

    // The next view that shows the bar again brings it back into the tick.
    status_bar_apply_view(&spec, &L);
    reset_records();
    status_bar_tick();
    expect_int("on_demand.shown_again_refreshed", s_refresh_count[fc], 1);

#if defined(PBL_HEALTH)
    // Independent of the live-health gate in both directions.
    expect_int("on_demand.not_live_health", status_bar_visible_live_health(), 0);
#endif

    status_bar_destroy_all();
    memset(s_ticks, 0, sizeof(s_ticks));
}

// A battery or Bluetooth change (status_bar_system_changed) reaches every visible bar, so a
// battery in the Forecast bar follows the charge and the link as the corner does, with or
// without On demand items. The minute tick still refreshes only the bars with items, and
// neither path refreshes a hidden bar.
static void system_change_refreshes_every_visible_bar(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_ticks, 0, sizeof(s_ticks));
    memset(s_live_health, 0, sizeof(s_live_health));

    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);
    status_bar_apply_view(&spec, &L);
    const int fc = STATUS_LINE_FORECAST;

    reset_records();
    status_bar_system_changed();
    expect_int("system.no_items_refreshed", s_refresh_count[fc], 1);
    expect_int("system.no_items_dirtied", s_dirty_count[fc], 1);

    reset_records();
    status_bar_tick();
    expect_int("system.no_items_not_on_tick", s_refresh_count[fc], 0);

    ViewSpec hidden = spec_of(2, STATUS_SRC_NONE, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&hidden, &L);
    reset_records();
    status_bar_system_changed();
    expect_int("system.hidden_not_refreshed", s_refresh_count[fc], 0);

    status_bar_destroy_all();
}
#endif

#if defined(WW_RAIN_RADAR)
// The radar bar is the one that had no test before — and the one carrying the bug.
static void radar_bar_is_a_first_class_bar(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_live_health, 0, sizeof(s_live_health));

    ViewSpec spec = spec_of(2, STATUS_SRC_RADAR, STATUS_SRC_FORECAST, LAYOUT_TIER_FULL);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);

    const int rd = STATUS_LINE_RADAR;
    const int fc = STATUS_LINE_FORECAST;
    expect_int("radar.created", s_layer_of[rd] != NULL, 1);
    expect_int("radar.line", s_last_tier[rd], LAYOUT_TIER_FULL);
    // radar is UPPER, forecast is LOWER: they must land on different bands.
    expect_int("dense.radar_upper", s_last_bounds[rd].size.h, 20);
    expect_int("dense.forecast_lower", s_last_bounds[fc].size.h, 16);
    expect_int("dense.both_visible",
               s_layer_of[rd]->hidden == false && s_layer_of[fc]->hidden == false, 1);

    // THE BUG THIS COLLAPSE FIXES: a live health slot on the RADAR line must put
    // the radar bar into the health-refresh set. The old radar owner had no
    // uses-live-health accessor, so it never refreshed on a health update and a
    // Steps slot there froze for an unbounded time.
#if defined(PBL_HEALTH)
    status_bar_apply_view(&spec, &L);
    s_live_health[rd] = 1;
    expect_int("radar.live_health_seen", status_bar_visible_live_health(), 1);
    reset_records();
    status_bar_refresh_live_health();
    expect_int("radar.live_health_refreshed", s_refresh_count[rd] >= 1, 1);
    // The readings add up over the visible bars, each its own: the summary reads exactly
    // these (steps on the radar bar, sleep on the forecast bar here).
    s_live_health[fc] = 4;
    expect_int("radar.readings_or", status_bar_visible_live_health(), 1 | 4);
    ViewSpec radar_only = spec_of(2, STATUS_SRC_RADAR, STATUS_SRC_NONE, LAYOUT_TIER_FULL);
    status_bar_apply_view(&radar_only, &L);
    expect_int("radar.hidden_bar_reads_none", status_bar_visible_live_health(), 1);
#endif

    status_bar_destroy_all();
    memset(s_live_health, 0, sizeof(s_live_health));
}
#endif

#if defined(PBL_HEALTH)
// The Health bar sits in its band like every other bar: 3.0.0 dropped the 2 px it used to
// give up in the dual-row compact view. A band that moves still repaints through the SDK's
// own frame-change dirty (emulated by the stub's layer_set_frame), and the row's bounds are
// exactly layer_get_bounds().
static void health_bar_sits_in_its_band(void) {
    Layer parent = {0};
    s_refresh_changed = true;

    ViewSpec full = spec_of(3, STATUS_SRC_HEALTH, STATUS_SRC_NONE, LAYOUT_TIER_FULL);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &full, &L);

    const int hl = STATUS_LINE_HEALTH;
    expect_int("health.fullmode.y", s_layer_of[hl]->frame.origin.y, 4);
    expect_int("health.fullmode.h", s_last_bounds[hl].size.h, 20);

    // Dual-row compact at the full tier, where the old drop applied: the Health bar keeps
    // its band, so the switch neither moves nor repaints it.
    s_refresh_changed = false;
    reset_records();
    ViewSpec dense = spec_of(2, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST, LAYOUT_TIER_FULL);
    status_bar_apply_view(&dense, &L);
    expect_int("health.dense.frame_y", s_layer_of[hl]->frame.origin.y, 4);
    expect_int("health.dense.frame_h", s_layer_of[hl]->frame.size.h, 20);
    expect_int("health.dense.bounds_h", s_last_bounds[hl].size.h, 20);
    expect_int("health.dense.no_dirty", s_dirty_count[hl], 0);
    expect_int("health.dense.no_apply", s_apply_count[hl], 0);

    // Swapped into the lower band, it takes the frame the Forecast bar had there.
    const GRect forecast_lower = s_layer_of[STATUS_LINE_FORECAST]->frame;
    ViewSpec lower = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH, LAYOUT_TIER_FULL);
    status_bar_apply_view(&lower, &L);
    expect_int("health.lower.frame_y", s_layer_of[hl]->frame.origin.y, forecast_lower.origin.y);
    expect_int("health.lower.frame_h", s_layer_of[hl]->frame.size.h, forecast_lower.size.h);
    expect_int("health.lower.band_y", forecast_lower.origin.y, 90);

    // A band that really moves re-seats the row and repaints it through the frame change.
    status_bar_apply_view(&dense, &L);
    reset_records();
    MainLayout moved = layout_of(GRect(0, 6, BAND_W, 18), GRect(0, 90, BAND_W, 16));
    status_bar_apply_view(&dense, &moved);
    expect_int("health.moved.frame_y", s_layer_of[hl]->frame.origin.y, 6);
    expect_int("health.moved.bounds_h", s_last_bounds[hl].size.h, 18);
    expect_int("health.moved.dirties", s_dirty_count[hl] >= 1, 1);

    // Re-applying the same view must not repaint, or even re-seat, again.
    reset_records();
    status_bar_apply_view(&dense, &moved);
    expect_int("health.same_view.no_dirty", s_dirty_count[hl], 0);
    expect_int("health.same_view.no_apply", s_apply_count[hl], 0);

    status_bar_destroy_all();
}

// The health-source bar follows every bar's rule: its line is health by default but
// may be configured to anything, so it refreshes on a health change only while it
// shows and its line holds a live-health slot. Hidden it must not spend the persist
// reads — the refresh_all that unhides it re-resolves it then.
static void health_bar_refreshes_like_every_bar(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_live_health, 0, sizeof(s_live_health));

    ViewSpec spec = spec_of(2, STATUS_SRC_HEALTH, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);
    status_bar_apply_view(&spec, &L);

    const int hl = STATUS_LINE_HEALTH;
    reset_records();
    status_bar_refresh_live_health();
    expect_int("health_bar.no_health_slot_not_refreshed", s_refresh_count[hl], 0);

    s_live_health[hl] = 1;
    reset_records();
    status_bar_refresh_live_health();
    expect_int("health_bar.visible_refreshed", s_refresh_count[hl] >= 1, 1);

    ViewSpec off = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&off, &L);
    reset_records();
    status_bar_refresh_live_health();
    expect_int("health_bar.hidden_not_refreshed", s_refresh_count[hl], 0);

    status_bar_destroy_all();
    memset(s_live_health, 0, sizeof(s_live_health));
}
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: bars 4 to 6 are bars like the three: each its own layer and line, framed to the
// band its source takes, hidden on a view that names none of it, drawn through its own
// trampoline, in the live-health and On demand sets by the same rules.
static void extra_bars_are_bars_too(void) {
    Layer parent = {0};
    GContext ctx = {0};
    s_refresh_changed = true;
    memset(s_live_health, 0, sizeof(s_live_health));
    memset(s_draw_count, 0, sizeof(s_draw_count));

    // Bar 4 above, bar 6 below, a dual at the full tier.
    ViewSpec spec = spec_of(2, STATUS_SRC_BAR4, STATUS_SRC_BAR6, LAYOUT_TIER_FULL);
    MainLayout L = layout_of(GRect(0, 4, 200, 24), GRect(0, 120, 200, 24));
    status_bar_create_all(&parent, &spec, &L);
    const int b4 = STATUS_LINE_BAR4, b5 = STATUS_LINE_BAR5, b6 = STATUS_LINE_BAR6;
    expect_int("extra.created", s_layer_of[b4] && s_layer_of[b5] && s_layer_of[b6], 1);
    status_bar_apply_view(&spec, &L);
    expect_int("extra.bar4_upper", s_layer_of[b4]->frame.origin.y, 4);
    expect_int("extra.bar6_lower", s_layer_of[b6]->frame.origin.y, 120);
    expect_int("extra.bar6_height", s_layer_of[b6]->frame.size.h, 24);
    expect_int("extra.bar4_bar6_visible", !s_layer_of[b4]->hidden && !s_layer_of[b6]->hidden, 1);
    expect_int("extra.bar5_hidden", s_layer_of[b5]->hidden, 1);
    expect_int("extra.first_three_hidden", s_layer_of[STATUS_LINE_FORECAST]->hidden
               && s_layer_of[STATUS_LINE_RADAR]->hidden && s_layer_of[STATUS_LINE_HEALTH]->hidden, 1);
    // Each draws its own row.
    s_layer_of[b5]->update_proc(s_layer_of[b5], &ctx);
    expect_int("extra.bar5_draws_its_row", s_draw_count[b5] == 1 && s_draw_count[b4] == 0
               && s_draw_count[b6] == 0, 1);
    // Live health on bar 6: seen while shown, refreshed; on bar 5 (hidden) not seen.
    s_live_health[b5] = 1;
    expect_int("extra.hidden_live_health_unseen", status_bar_visible_live_health(), 0);
    s_live_health[b6] = 1;
    expect_int("extra.live_health_seen", status_bar_visible_live_health(), 1);
    reset_records();
    status_bar_refresh_live_health();
    expect_int("extra.live_health_refreshed", s_refresh_count[b6] >= 1 && s_refresh_count[b5] == 0, 1);
    // On demand: a shown bar with items refreshes on the tick, a hidden one does not.
    s_ticks[b4] = true;
    s_ticks[b5] = true;
    reset_records();
    status_bar_tick();
    expect_int("extra.on_demand_tick", s_refresh_count[b4] == 1 && s_refresh_count[b5] == 0, 1);
    memset(s_ticks, 0, sizeof(s_ticks));
    // Bar 5 takes the lower band when a view puts it there.
    ViewSpec five = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_BAR5, LAYOUT_TIER_FULL);
    status_bar_apply_view(&five, &L);
    expect_int("extra.bar5_lower", s_layer_of[b5]->frame.origin.y == 120 && !s_layer_of[b5]->hidden, 1);
    expect_int("extra.bar4_hidden_again", s_layer_of[b4]->hidden && s_layer_of[b6]->hidden, 1);

    status_bar_destroy_all();
    memset(s_live_health, 0, sizeof(s_live_health));
}
#endif

#if defined(WW_VIEW_CYCLE)
// A bar no configured view shows is never read (status_bar_set_in_use): create_all, the
// reframe and every refresh pass it by, so its row stays empty; it is read again the moment
// a view shows it, with the facts its band got meanwhile.
static void unused_bars_are_never_read(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_live_health, 0, sizeof(s_live_health));
    reset_records();

    const int fc = STATUS_LINE_FORECAST;
    status_bar_set_in_use((uint8_t) (1u << STATUS_SRC_FORECAST));
    ViewSpec spec = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(0, 4, BAND_W, 20), GRect(0, 90, BAND_W, 16));
    status_bar_create_all(&parent, &spec, &L);
    expect_int("unused.forecast_read", s_refresh_count[fc], 1);
#if defined(WW_RAIN_RADAR)
    const int rd = STATUS_LINE_RADAR;
    expect_int("unused.radar_not_seated", s_apply_count[rd], 0);
    expect_int("unused.radar_not_read", s_refresh_count[rd], 0);
#endif
#if defined(PBL_HEALTH)
    const int hl = STATUS_LINE_HEALTH;
    expect_int("unused.health_not_read", s_apply_count[hl] + s_refresh_count[hl], 0);
#endif
#if defined(PBL_PLATFORM_EMERY)
    expect_int("unused.extra_not_read", s_refresh_count[STATUS_LINE_BAR4] + s_refresh_count[STATUS_LINE_BAR5]
               + s_refresh_count[STATUS_LINE_BAR6], 0);
#endif

    // The weather / settings checkpoint reads the bar in use alone.
    reset_records();
    status_bar_refresh_all();
    expect_int("unused.refresh_all_forecast", s_refresh_count[fc], 1);
#if defined(PBL_HEALTH)
    expect_int("unused.refresh_all_skips_health", s_refresh_count[hl], 0);

    // A full-tier view: the reframe reads the bar in use and passes the Health bar by.
    reset_records();
    ViewSpec full = spec_of(3, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_FULL);
    status_bar_apply_view(&full, &L);
    expect_int("unused.reframe_reads_forecast", s_refresh_count[fc], 1);
    expect_int("unused.reframe_skips_health", s_refresh_count[hl], 0);

    // A view now shows the Health bar: it is seated and read at once (the window's
    // live-health check for the incoming view reads its slots next), at the tier its band
    // got while it was out of use; the bar already in use is not read again.
    reset_records();
    status_bar_set_in_use((uint8_t) ((1u << STATUS_SRC_FORECAST) | (1u << STATUS_SRC_HEALTH)));
    expect_int("joined.health_seated", s_apply_count[hl], 1);
    expect_int("joined.health_read", s_refresh_count[hl], 1);
    expect_int("joined.health_tier", s_last_tier[hl], LAYOUT_TIER_FULL);
    expect_int("joined.forecast_not_reread", s_refresh_count[fc], 0);
    reset_records();
    status_bar_refresh_all();
    expect_int("joined.health_in_refresh_all", s_refresh_count[hl], 1);

    // No view shows the Forecast bar any more: nothing reads it.
    status_bar_set_in_use((uint8_t) (1u << STATUS_SRC_HEALTH));
    reset_records();
    status_bar_refresh_all();
    expect_int("left.forecast_not_read", s_refresh_count[fc], 0);
    expect_int("left.health_read", s_refresh_count[hl], 1);
#endif

    // destroy_all puts every bar back in use for the next window.
    status_bar_destroy_all();
    reset_records();
    status_bar_create_all(&parent, &spec, &L);
    expect_int("destroy.forecast_in_use_again", s_refresh_count[fc], 1);
#if defined(PBL_HEALTH)
    expect_int("destroy.health_in_use_again", s_refresh_count[hl], 1);
#endif
    status_bar_destroy_all();
}
#endif

#if defined(WW_ALERT_FLICK)
// emery: a flick reaches the big alerts the VISIBLE bars show (status_row_flick_shown), the
// countdowns' bits and the rain alert's together; a bar the view on screen hides adds none.
static void flick_reaches_the_visible_bars(void) {
    Layer parent = {0};
    s_refresh_changed = true;
    memset(s_flick, 0, sizeof(s_flick));
    ViewSpec spec = spec_of(2, STATUS_SRC_BAR4, STATUS_SRC_BAR6, LAYOUT_TIER_FULL);
    MainLayout L = layout_of(GRect(0, 4, 200, 24), GRect(0, 120, 200, 24));
    status_bar_create_all(&parent, &spec, &L);
    status_bar_apply_view(&spec, &L);
    expect_int("flick.none", (int) status_bar_flick_shown(), 0);
    s_flick[STATUS_LINE_BAR4] = 1u << 2;
    s_flick[STATUS_LINE_BAR6] = STATUS_ROW_FLICK_RAIN | (1u << 5);
    s_flick[STATUS_LINE_BAR5] = 1u << 7;                           // hidden on this view
    s_flick[STATUS_LINE_FORECAST] = STATUS_ROW_FLICK_RAIN_SHRINKS;   // and this bar too
    expect_int("flick.visible_bars",
               status_bar_flick_shown() == ((1u << 2) | (1u << 5) | STATUS_ROW_FLICK_RAIN), 1);
    // The next view shows the other two.
    ViewSpec five = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_BAR5, LAYOUT_TIER_FULL);
    status_bar_apply_view(&five, &L);
    expect_int("flick.next_view",
               status_bar_flick_shown() == ((1u << 7) | STATUS_ROW_FLICK_RAIN_SHRINKS), 1);
    status_bar_destroy_all();
    memset(s_flick, 0, sizeof(s_flick));
}
#endif

#if defined(PBL_ROUND)
// round: the circle leaves a bar near the screen's top or bottom a narrow band, which takes the
// smaller type (GOTHIC_18, LAYOUT_TIER_FULL's) whatever the view's; a bar that only trades one band
// for the other is seated again in its new one's type.
static void narrow_bars_take_the_smaller_type(void) {
    Layer parent = {0};
    s_refresh_changed = true;

    const int fc = STATUS_LINE_FORECAST;
    ViewSpec upper = spec_of(2, STATUS_SRC_FORECAST, STATUS_SRC_NONE, LAYOUT_TIER_COMPACT);
    ViewSpec lower = spec_of(2, STATUS_SRC_NONE, STATUS_SRC_FORECAST, LAYOUT_TIER_COMPACT);
    MainLayout L = layout_of(GRect(9, 85, 242, 21), GRect(44, 209, 172, 21));
    status_bar_create_all(&parent, &upper, &L);
    expect_int("round.wide", s_last_tier[fc], LAYOUT_TIER_COMPACT);

    reset_records();
    status_bar_apply_view(&lower, &L);
    expect_int("round.narrow", s_last_tier[fc], LAYOUT_TIER_FULL);
    expect_int("round.narrow_refreshed", s_refresh_count[fc], 1);
    expect_int("round.narrow_dirty", s_dirty_count[fc] >= 1, 1);

    status_bar_apply_view(&upper, &L);
    expect_int("round.wide_again", s_last_tier[fc], LAYOUT_TIER_COMPACT);

    // The last width of the smaller type, and the first of the view's.
    MainLayout edge = layout_of(GRect(32, 60, LAYOUT_ROW_LARGE_W, 21),
                                GRect(33, 60, LAYOUT_ROW_LARGE_W - 1, 21));
    status_bar_apply_view(&upper, &edge);
    expect_int("round.first_wide", s_last_tier[fc], LAYOUT_TIER_COMPACT);
    status_bar_apply_view(&lower, &edge);
    expect_int("round.last_narrow", s_last_tier[fc], LAYOUT_TIER_FULL);

    status_bar_destroy_all();
}
#endif

// The compact enum is the whole aplite story: without radar and health there is
// exactly ONE bar, and every loop in status_bar.c folds to today's single-row code.
static void bar_count_matches_platform(void) {
#if defined(PBL_PLATFORM_EMERY)
    expect_int("bar_count.emery", STATUS_BAR_COUNT, 6);
#elif defined(WW_RAIN_RADAR) && defined(PBL_HEALTH)
    expect_int("bar_count.evolving", STATUS_BAR_COUNT, 3);
#elif !defined(WW_RAIN_RADAR) && !defined(PBL_HEALTH)
    expect_int("bar_count.aplite", STATUS_BAR_COUNT, 1);
#endif
}

int main(void) {
    bar_count_matches_platform();
    create_wires_every_bar_in_order();
    apply_view_assigns_bands_and_visibility();
    tier_and_full_date_are_change_gated();
#if defined(PBL_HEALTH)
    live_health_gate();
#endif
#if defined(WW_ON_DEMAND)
    tick_refreshes_visible_ticking_bars();
    system_change_refreshes_every_visible_bar();
#endif
#if defined(WW_RAIN_RADAR)
    radar_bar_is_a_first_class_bar();
#endif
#if defined(PBL_HEALTH)
    health_bar_sits_in_its_band();
    health_bar_refreshes_like_every_bar();
#endif
#if defined(PBL_PLATFORM_EMERY)
    extra_bars_are_bars_too();
#endif
#if defined(WW_VIEW_CYCLE)
    unused_bars_are_never_read();
#endif
#if defined(WW_ALERT_FLICK)
    flick_reaches_the_visible_bars();
#endif
#if defined(PBL_ROUND)
    narrow_bars_take_the_smaller_type();
#endif
    if (s_failures) {
        printf("%d status_bar failure(s)\n", s_failures);
        return 1;
    }
    printf("status_bar OK\n");
    return 0;
}
