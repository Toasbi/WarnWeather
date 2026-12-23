#include "rain_radar_layer.h"
#include "c/appendix/persist.h"
#include "c/appendix/config.h"
#include "c/appendix/rain_tier.h"
#include "c/appendix/radar_axis.h"
#include "c/appendix/palette.h"
#include "c/appendix/hatch.h"
#include "c/appendix/memory_log.h"
#include "c/appendix/slot_geometry.h"
#include "c/appendix/display_width.h"
#include "c/appendix/chart.h"
#include "c/appendix/theme.h"
#include "c/appendix/chart_stripe.h"
#include "c/appendix/radar_sky.h"
#include "c/appendix/radar_limit.h"
#include "c/appendix/status_metrics.h"
#include "paint_scratch.h"

// Layout constants. The axis area sits above the bar plot. Hour labels
// share a single vertical strip with the tick row: at hour-aligned slot
// positions the tick is suppressed and the hour digit is drawn centred
// on that column instead.
//
// The strip grows with the label tier. chart.c seats the hour label's box against the
// PLOT top (`outer.origin.y - top_raise`), not against the strip, so the taller emery
// tier lifts the box by exactly its content-height step (14 -> 18 px) — out of the strip
// and into whatever sits above the radar, which in the compact views is a status row.
// Adding the same step back keeps the label's clearance identical at both tiers, at the
// cost of 4 px of plot height on emery's large tier. config_large_graph_font() is
// constant false off emery, so every other platform folds this to the plain 12.
#define RADAR_AXIS_H_BASE       12
#define RADAR_AXIS_H_LARGE_STEP 4

static inline int radar_axis_h(void) {
    return RADAR_AXIS_H_BASE + (config_large_graph_font() ? RADAR_AXIS_H_LARGE_STEP : 0);
}
// RADAR_SLOT_SECONDS comes from radar_axis.h (shared with the axis maths).
// Grace after a grid fetch boundary before the watch synthesizes an advance,
// giving PKJS time to deliver the real frame. 55s (not 60) so the gate clears
// strictly before the next minute tick, which then reliably redraws.
#define RADAR_ADVANCE_BUFFER_SECONDS 55

// Slot grid bar dimensions, bucketed by display width.
// pitch = tick_w + 2*pad + bar_w
//   144-bucket: 1 + 2 + 3 = 6 → 24*6 + 1 = 145 px (overflows 144 by 1 → 1 px clip)
//   200-bucket: 1 + 2 + 5 = 8 → 24*8 + 1 = 193 px (fits emery's 196)
#if defined(DISPLAY_WIDTH_200)
    #define RADAR_BAR_W 5
    #define RADAR_PAD   1
#elif defined(DISPLAY_WIDTH_144)
    #define RADAR_BAR_W 3
    #define RADAR_PAD   1
#endif

// Hatch line spacing for the 1km background bars: same base + height scaling as the
// forecast night hatch (see hatch.h), but NOT the same stride at a given band height —
// the radar's axis is 12px at the TOP (16 on emery's large label tier — radar_axis_h())
// versus the forecast's 10px at the bottom (plus emery's 10px bottom pad), so the radar
// plot is shorter than the forecast plot in the same band and scales marginally more
// gently off the shared baseline. That is accepted: they are different plots, and the gap
// is under one stride step (band 65 → forecast 8, radar 7).
#define RADAR_HATCH_SPACING(plot_h) \
    hatch_stride_scaled(theme_is_bw() ? 7 : 6, HATCH_BASE_PLOT_H, (plot_h))

// Hatch fill colour for the 1km nearby-rain shape. Matches the
// night-region hatch (DarkGray on colour, theme_fg() on B&W) so the fill
// reads as low-emphasis context; tier intensity is conveyed by the
// outline + the exact bars on top. theme_furniture() flattens the gray to
// black in the light theme (a midtone gray reads too close to white).
#define RADAR_AREA_HATCH_COLOR theme_pick(theme_furniture(GColorDarkGray), theme_fg())

// Chart config: no-border frame; top tick row sits in the axis strip
// above the bar plot. Small ticks every 5-min slot, big ticks on
// wall-clock quarter-hours. Outer for the radar is the bar plot rect —
// top ticks extend upward from there into the axis strip.
#define RADAR_TICK_COLOR theme_pick(theme_furniture(GColorLightGray), theme_fg())

static const ChartDef RADAR_DEF = {
    .num_slots = RADAR_NUM_SLOTS,
    .tick_w    = 1,
    .bar_pad   = RADAR_PAD,
    .bar_w     = RADAR_BAR_W,
    // no borders, no insets — the radar plot fills its outer rect
};

#if defined(PBL_ROUND)
// round: RADAR_DEF with its bars as wide as `w` columns leave them, the 24 slots and the closing
// tick: 5 px in 193 columns, as on emery, 7 px in 241.
static ChartDef radar_round_def(int w) {
    ChartDef d = RADAR_DEF;
    const int bar_w = (w - d.tick_w) / RADAR_NUM_SLOTS - d.tick_w - 2 * d.bar_pad;
    d.bar_w = (int8_t)(bar_w < 1 ? 1 : bar_w);
    return d;
}
#endif

// RADAR_TICK_COLOR is a runtime call (theme_pick/theme_furniture), so this can't
// be a static initializer — build it fresh on every redraw instead.
static TickSide radar_tick_style(void) {
    GColor c = RADAR_TICK_COLOR;
    return (TickSide){ .length = 2, .color = c, .big_length = 5, .big_color = c };
}

static Layer *s_radar_layer;

// Top-axis slots: small tick every 5-min slot, big on wall-clock
// quarter-hours; slots whose start lands on a whole hour inside the
// window carry the hour digit instead of a tick. The schedule lives in
// radar_axis.c (host-tested); only digit formatting happens here.
static void radar_fill_axis_slots(ChartAxisSlot *slots, time_t radar_start) {
    for (int i = 0; i < RADAR_NUM_SLOTS; ++i) {
        slots[i].label[0] = '\0';
        switch (radar_axis_slot_mark(radar_start, i)) {
            case RADAR_AXIS_TICK_BIG:   slots[i].tick = TICK_BIG;   continue;
            case RADAR_AXIS_TICK_SMALL: slots[i].tick = TICK_SMALL; continue;
            case RADAR_AXIS_HOUR_LABEL: break;
        }
        slots[i].tick = TICK_NONE;                   // digit replaces the tick
        const time_t t = radar_start + (time_t)i * RADAR_SLOT_SECONDS;
        struct tm *lt = localtime(&t);
        snprintf(slots[i].label, sizeof(slots[i].label), "%d",
                 config_axis_hour(lt->tm_hour));
    }
}

static inline int slot_height_px(uint8_t tenths, int16_t bar_plot_h) {
    return rain_tier_proportional_height((int) tenths, bar_plot_h);
}

// Per-slot outline colour: tier of the exact (foreground) bar at that
// slot — the border at column k matches the colour of the topmost slab
// of the exact bar in column k. Falls back to the area tier when the
// slot has no exact bar so the border still has a colour.
// B&W audit note: palette_radar_color() now returns a bar-FILL colour
// (theme_bg()) in bw themes, not an outline colour — but that's moot here.
// This result only reaches the screen via nearby_border_h_line/v_line below,
// which unconditionally override the stroke colour to theme_fg() whenever
// theme_is_bw() (both on B&W hardware and a color build's bw/bw-light theme),
// ignoring whatever this function returned. So in bw themes this call is dead
// for rendering purposes; only the effectively-color (!theme_is_bw()) path
// actually paints with it, where palette_radar_color()'s tier colours are
// exactly right for an outline. Left as the raw stop rather than a redundant
// theme_fg() guard here.
static GColor border_color_for_slot(uint8_t exact_t, uint8_t area_t) {
    int tier = rain_tier_of_tenths(exact_t);
    if (tier == 0) {
        tier = rain_tier_of_tenths(area_t);
    }
    return palette_radar_color(tier);
}

// Draw a dotted horizontal/vertical line segment for the nearby border on
// B&W devices (hardware or the color-build Black & White theme); fall back
// to a solid line on effectively-color devices.
static void nearby_border_h_line(GContext *ctx, int16_t x0, int16_t x1, int16_t y) {
#ifdef PBL_COLOR
    if (!theme_is_bw()) {
        graphics_draw_line(ctx, GPoint(x0, y), GPoint(x1, y));
        return;
    }
#endif
    graphics_context_set_stroke_color(ctx, theme_fg());
    if (x0 > x1) { int16_t t = x0; x0 = x1; x1 = t; }
    for (int16_t x = x0; x <= x1; x += 2) {
        graphics_draw_pixel(ctx, GPoint(x, y));
    }
}

static void nearby_border_v_line(GContext *ctx, int16_t x, int16_t y0, int16_t y1) {
#ifdef PBL_COLOR
    if (!theme_is_bw()) {
        graphics_draw_line(ctx, GPoint(x, y0), GPoint(x, y1));
        return;
    }
#endif
    graphics_context_set_stroke_color(ctx, theme_fg());
    if (y0 > y1) { int16_t t = y0; y0 = y1; y1 = t; }
    for (int16_t y = y0; y <= y1; y += 2) {
        graphics_draw_pixel(ctx, GPoint(x, y));
    }
}

// Pass 1: 1km background bars. Per slot with area > 0, hatch-fill a
// full-slot-width rect in the muted RADAR_AREA_HATCH_COLOR; tier
// intensity is conveyed by the outline + the exact bars on top.
// Contiguous runs of nonzero slots get a 1-px outline tracing the
// perimeter — the run's free edge plus the left/right verticals out from
// the zero row — with each segment coloured by its slot's exact tier.
// Heights are px out from the layer's zero row (chart_flip.h), so the
// pass stands on the plot's bottom or hangs from its top with the exact
// bars drawn over it: Y(h) is the row h px out.
static void draw_radar_area_bars(GContext *ctx, GRect bar_plot_rect,
                                  SlotGeometry slots,
                                  const uint8_t *area_tenths,
                                  const uint8_t *exact_tenths,
                                  int zero, int dir) {
    if (bar_plot_rect.size.w <= 0 || bar_plot_rect.size.h <= 0) {
        return;
    }
#define Y(h) ((int16_t)chart_flip_y(zero, dir, (h)))
    const int16_t plot_x      = bar_plot_rect.origin.x;
    const int16_t bar_h       = bar_plot_rect.size.h;

    graphics_context_set_stroke_width(ctx, 1);

    // Hoisted out of the slot loop: one division per redraw, not one per bar. Every slot
    // in the plot shares a stride so the hatch reads as one texture across the band.
    const int hatch_spacing = RADAR_HATCH_SPACING(bar_h);

    int i = 0;
    while (i < slots.num_slots) {
        // Skip zero-area runs.
        if (area_tenths[i] == 0) { ++i; continue; }

        int run_start = i;
        int run_end = i;
        while (run_end < slots.num_slots && area_tenths[run_end] != 0) {
            ++run_end;
        }

        // Hatch-fill each slot in the run.
        for (int s = run_start; s < run_end; ++s) {
            const int slot_h = slot_height_px(area_tenths[s], bar_h);
            if (slot_h <= 0) { continue; }
            const int16_t x_a = slot_geometry_tick_x(slots, s,     plot_x);
            const int16_t x_b = slot_geometry_tick_x(slots, s + 1, plot_x);
            const int16_t slot_w = x_b - x_a;
            const GRect r = GRect(x_a, chart_flip_span_y(zero, dir, 0, slot_h), slot_w, slot_h);
            hatch_fill_rect(ctx, r, RADAR_AREA_HATCH_COLOR, hatch_spacing);
        }

        // Left vertical outline at the run's left edge.
        {
            const int h0 = slot_height_px(area_tenths[run_start], bar_h);
            const int16_t lx = slot_geometry_tick_x(slots, run_start, plot_x);
            graphics_context_set_stroke_color(ctx, border_color_for_slot(exact_tenths[run_start], area_tenths[run_start]));
            nearby_border_v_line(ctx, lx, Y(1), Y(h0));
        }

        // Visible free edge across the run (its top, standing).
        for (int s = run_start; s < run_end; ++s) {
            const int h_s = slot_height_px(area_tenths[s], bar_h);
            if (h_s <= 0) { continue; }
            const int16_t x_a = slot_geometry_tick_x(slots, s,     plot_x);
            const int16_t x_b = slot_geometry_tick_x(slots, s + 1, plot_x);
            graphics_context_set_stroke_color(ctx, border_color_for_slot(exact_tenths[s], area_tenths[s]));
            nearby_border_h_line(ctx, x_a, x_b - 1, Y(h_s));
        }

        // Internal vertical steps where adjacent slot heights differ.
        for (int s = run_start; s + 1 < run_end; ++s) {
            const int h_a = slot_height_px(area_tenths[s],     bar_h);
            const int h_b = slot_height_px(area_tenths[s + 1], bar_h);
            if (h_a == h_b) { continue; }
            const int16_t bx = slot_geometry_tick_x(slots, s + 1, plot_x);
            const int min_h = (h_a > h_b) ? h_b : h_a;
            const int max_h = (h_a > h_b) ? h_a : h_b;
            graphics_context_set_stroke_color(ctx, border_color_for_slot(exact_tenths[s + 1], area_tenths[s + 1]));
            nearby_border_v_line(ctx, bx, Y(min_h), Y(max_h));
        }

        // Right vertical outline at the run's right edge.
        {
            const int h_last = slot_height_px(area_tenths[run_end - 1], bar_h);
            const int16_t rx = slot_geometry_tick_x(slots, run_end, plot_x) - 1;
            graphics_context_set_stroke_color(ctx, border_color_for_slot(exact_tenths[run_end - 1], area_tenths[run_end - 1]));
            nearby_border_v_line(ctx, rx, Y(1), Y(h_last));
        }

        i = run_end;
    }
#undef Y
}

#if defined(WW_RAIN_RADAR)
// The sky rows' colours: fixed per polarity (they are not user-pickable).
// Cloud matches the forecast's cloud-cover built-in, sun is yellow, and the
// lightning bolt is yellow/orange over a background halo. B&W: the stripes
// dither in theme_fg() (chart_stripe_fill_cell ignores the colour there) and
// the bolt is theme_fg().
#define RADAR_SKY_CLOUD_COLOR theme_pick(theme_is_light() ? GColorLiberty : GColorBabyBlueEyes, theme_fg())
#define RADAR_SKY_SUN_COLOR   theme_pick(theme_is_light() ? GColorChromeYellow : GColorYellow, theme_fg())
#define RADAR_SKY_BOLT_COLOR  theme_pick(theme_is_light() ? GColorOrange : GColorYellow, theme_fg())

// Stripe height for the sky rows: 4 px on a roomy plot, 3 px on a short one (the
// 144 px radar top band's ~33 px plot, or a body under a 3-row calendar and both
// status rows, down to ~19 px), where the bars must keep most of it.
static inline int radar_sky_stripe_h(int plot_h) {
    return plot_h >= 40 ? 4 : 3;
}

// The sky band under the axis: cloud row, 1 px gap, sun row, then a 1 px gap
// before the bars. Zero when there is no sky to draw.
static inline int radar_sky_band_h(bool shown, int plot_h) {
    return shown ? 2 * radar_sky_stripe_h(plot_h) + 2 : 0;
}

// Draw the sky rows into `band` (x from the radar's slot grid, placed by time
// against the persisted radar start), then the lightning bolts over them. Only
// called while radar_sky_in_window holds, which is what lets the first and last
// cells stretch over a leading or trailing gap (radar_sky_cell_span).
static void draw_radar_sky(GContext *ctx, GRect band, int plot_h, const uint8_t *sky,
                           int sky_n, time_t radar_start, int anchor, int pitch) {
    const int h = radar_sky_stripe_h(plot_h);
    const int x_min = anchor;
    const int x_max = anchor + RADAR_NUM_SLOTS * pitch;
    const int32_t start = radar_sky_start(sky);
    for (int k = 0; k < sky_n; ++k) {
        const int32_t t0 = start + k * RADAR_SKY_SLOT_SECONDS;
        const int xa = radar_sky_x(t0, (int32_t)radar_start, anchor, pitch, RADAR_SLOT_SECONDS);
        const int xb = radar_sky_x(t0 + RADAR_SKY_SLOT_SECONDS, (int32_t)radar_start, anchor,
                                   pitch, RADAR_SLOT_SECONDS);
        int x0, x1;
        if (!radar_sky_cell_span(xa, xb, k, sky_n, x_min, x_max, &x0, &x1)) { continue; }
        chart_stripe_fill_cell(ctx, GRect(x0, band.origin.y, x1 - x0, h),
                               RADAR_SKY_CLOUD_COLOR,
                               chart_stripe_level(radar_sky_cloud(sky, k), 0, 250));
        chart_stripe_fill_cell(ctx, GRect(x0, band.origin.y + h + 1, x1 - x0, h),
                               RADAR_SKY_SUN_COLOR,
                               chart_stripe_level(radar_sky_sun(sky, k), 0, 250));
    }
    // Bolts over both rows, centred on the visible part of their 15-min slot
    // (radar_sky_bolt_x, so an edge slot's bolt stays on screen) and vertically
    // on the two rows: a 1 px background halo first, so the bolt reads over a
    // sunny or cloudy row alike, then the glyph. Every cell is clipped to the
    // band and the slot grid: on the 3 px stripes the glyph fills the rows
    // exactly, and an unclipped halo would notch the axis tick row just above
    // the band.
    const int rows_h = 2 * h + 1;
    const int by = band.origin.y + (rows_h - RADAR_BOLT_H) / 2;
    const int y_min = band.origin.y;
    const int y_max = band.origin.y + band.size.h;
    for (int k = 0; k < sky_n; ++k) {
        if (!radar_sky_lightning(sky, k)) { continue; }
        const int32_t t0 = start + k * RADAR_SKY_SLOT_SECONDS;
        const int xa = radar_sky_x(t0, (int32_t)radar_start, anchor, pitch, RADAR_SLOT_SECONDS);
        const int xb = radar_sky_x(t0 + RADAR_SKY_SLOT_SECONDS, (int32_t)radar_start, anchor,
                                   pitch, RADAR_SLOT_SECONDS);
        int bx;
        if (!radar_sky_bolt_x(xa, xb, x_min, x_max, &bx)) { continue; }
        for (int pass = 0; pass < 2; ++pass) {
            const int grow = pass == 0 ? 1 : 0;   // halo: a 3x3 cell per inked px
            graphics_context_set_fill_color(ctx, pass == 0 ? theme_bg() : RADAR_SKY_BOLT_COLOR);
            for (int y = 0; y < RADAR_BOLT_H; ++y) {
                for (int x = 0; x < RADAR_BOLT_W; ++x) {
                    if (!radar_bolt_on(x, y)) { continue; }
                    int cx = bx + x - grow, cw = 1 + 2 * grow;
                    int cy = by + y - grow, ch = 1 + 2 * grow;
                    if (radar_sky_clip_span(&cx, &cw, x_min, x_max)
                            && radar_sky_clip_span(&cy, &ch, y_min, y_max)) {
                        graphics_fill_rect(ctx, GRect(cx, cy, cw, ch), 0, GCornerNone);
                    }
                }
            }
        }
    }
}
#endif

static void radar_update_proc(Layer *layer, GContext *ctx) {
    MEMORY_LOG_HEAP("radar_update:enter");
    GRect bounds = layer_get_bounds(layer);

    // Zero-init: missing persist keys (fresh install) leave the buffers untouched.
    uint8_t exact_tenths[RADAR_NUM_SLOTS] = {0};
    uint8_t area_tenths[RADAR_NUM_SLOTS] = {0};
    persist_get_rain_radar_trend(exact_tenths, RADAR_NUM_SLOTS);
    persist_get_rain_radar_trend_area(area_tenths, RADAR_NUM_SLOTS);

    const int axis_h = radar_axis_h();
#if defined(PBL_ROUND)
    // round: the slots' whole columns, in the middle of the ones the circle leaves the layer.
    const ChartDef round_def = radar_round_def(bounds.size.w);
    const ChartDef *const def = &round_def;
    const int grid_w = RADAR_NUM_SLOTS * chart_def_pitch(def) + def->tick_w;
    const GRect axis_outer = GRect(bounds.origin.x + (bounds.size.w - grid_w) / 2,
                                   bounds.origin.y + axis_h,
                                   grid_w,
                                   bounds.size.h - axis_h);
#else
    const ChartDef *const def = &RADAR_DEF;
    const GRect axis_outer = GRect(bounds.origin.x,
                                   bounds.origin.y + axis_h,
                                   bounds.size.w,
                                   bounds.size.h - axis_h);
#endif
    // Read once: the axis, the sky rows and the empty state all key off it.
    const time_t radar_start = persist_get_rain_radar_start();
    // The sky rows (radar_sky.h) take a band straight under the axis; the bars
    // keep the rest of the plot. Only while a sky slot overlaps the received
    // radar window: no sky, a cleared radar (start 0) or a sky the window has
    // slid past = no band, the plain radar (outer == axis_outer).
#if defined(WW_RAIN_RADAR)
    uint8_t *const sky = g_paint_scratch.radar.sky;
    const int sky_n = radar_sky_count(sky, persist_get_radar_sky(sky,
                                                                 sizeof(g_paint_scratch.radar.sky)));
    const int sky_band = radar_sky_band_h(
        radar_sky_in_window(sky, sky_n, (int32_t)radar_start,
                            RADAR_NUM_SLOTS * RADAR_SLOT_SECONDS),
        axis_outer.size.h);
#else
    const int sky_band = 0;
#endif

    // The shared paint scratch (paint_scratch.h), not stack: aplite's small app stack
    // overflows otherwise (PC=0/LR=0). Both are recomputed before each use (exact_pm
    // only on a redraw with rain), as is the sky blob above.
    int16_t *const exact_pm = g_paint_scratch.radar.exact_pm;
    ChartAxisSlot *const axis_slots = g_paint_scratch.radar.axis_slots;
    radar_fill_axis_slots(axis_slots, radar_start);

    // The axis hangs off the top of the whole plot (above the sky band); the
    // bars fill `outer`, below the band. Same slot grid either way. Each chart's
    // layers are built into the one scratch layer and drawn at once.
    ChartLayer *const l = &g_paint_scratch.radar.layer;
    ChartRender cr;
    chart_begin(&cr, ctx, def, axis_outer);
    *l = (ChartLayer){ CHART_LAYER_AXIS, .axis = {
        .side = GRAPH_SIDE_TOP, .style = radar_tick_style(), .slots = axis_slots } };
    chart_layer(&cr, l);
#if defined(WW_RAIN_RADAR)
    if (sky_band > 0) {
        draw_radar_sky(ctx, GRect(axis_outer.origin.x, axis_outer.origin.y,
                                  axis_outer.size.w, sky_band),
                       axis_outer.size.h, sky, sky_n, radar_start,
                       axis_outer.origin.x, chart_def_pitch(def));
    }
#endif
    bool any_rain = false;
    for (int i = 0; i < RADAR_NUM_SLOTS; i++) {
        if (exact_tenths[i] > 0 || area_tenths[i] > 0) { any_rain = true; break; }
    }
    // The plot under the sky band (all of it without one): the bars draw in it, and
    // the empty-state text below centres in it, whatever the bars hang from.
    const GRect outer = GRect(axis_outer.origin.x, axis_outer.origin.y + sky_band,
                              axis_outer.size.w, axis_outer.size.h - sky_band);
    // Bars only when a slot has rain (an all-dry window would draw none), and then no
    // empty-state line. Everything they use is set up in this block, so its stack slots
    // are shared with the empty-state buffers.
    if (any_rain) {
        rain_tier_fill_permille(exact_tenths, exact_pm, RADAR_NUM_SLOTS);
        // The radar palette goes straight into the bars layer. "Bars from: Top" rides it
        // (palette.h palette_from_top), so a flip repaints this chart. Hanging bars
        // anchor on the row above their rect: the sky band's trailing gap row, or
        // without sky rows one free row kept under the tick row (`gap`), so a hanging
        // bar never meets the ticks and the nearby-area outline in a tick column never
        // continues a tick.
        int num_stops;
        const ChartColorStop *const stops = palette_radar_stops(&num_stops);
        const bool bars_top = palette_from_top(stops);
        const int gap = !sky_band && bars_top;
        chart_begin(&cr, ctx, def,
                    GRect(outer.origin.x, outer.origin.y + gap, outer.size.w, outer.size.h - gap));
        // Both passes hang together: the nearby-area bars from the zero row and direction
        // their layer would have (CHART_FLIP_ZERO / CHART_FLIP_DIR), the exact bars over
        // them through chart_render_bars.
        draw_radar_area_bars(ctx, cr.geo.content, cr.geo.slots, area_tenths, exact_tenths,
                             CHART_FLIP_ZERO(&cr, bars_top), CHART_FLIP_DIR(bars_top));
        *l = (ChartLayer){ CHART_LAYER_BARS, .from_top = bars_top, .bars = {
            .values = exact_pm, .stops = stops, .lo = 0, .hi = 1000,
            .count = RADAR_NUM_SLOTS, .num_stops = (uint8_t) num_stops } };
        chart_layer(&cr, l);
        MEMORY_LOG_HEAP("radar_update:exit");
        return;
    }

    // Empty-state text: a RECEIVED radar window (start > 0 — never the blank
    // fresh-install state) whose slots are all dry would otherwise render as a bare
    // axis over nothing. Say so instead, centred in the plot under the axis. The
    // wording deliberately claims only what ~90 minutes of radar can know. While
    // the phone's notice is up (radar_limit.h: the source refuses us over a request
    // limit, or the place is outside its coverage) the line says that instead: the
    // window it keeps is unverified, so "no rain" would be made up. Where the kept
    // window still shows rain, the bars win and no line is drawn. A notice with no
    // window (start 0: a fresh install, right after a clear, or out of coverage,
    // which rides with the clear) still shows, over the zeroed slots under an axis
    // without hour digits (radar_axis_slot_mark): the view resolves the radar in for
    // it (radar_has_view, main_window_radar_has_data).
    char notice[RADAR_NOTICE_BUF_BYTES];
    const bool limited = persist_get_radar_notice(notice, sizeof(notice)) > 0;
    if (radar_has_view(radar_start > 0, limited)) {
#ifdef PBL_PLATFORM_EMERY
        // emery: the taller plot swallows 18px text — step up a font tier.
        GFont font = fonts_get_system_font(FONT_KEY_GOTHIC_24);
        int text_h = 24;
#else
        GFont font = fonts_get_system_font(FONT_KEY_GOTHIC_18);
        int text_h = 18;
#endif
        // Under the sky band, bars shorter than one line of that font take the
        // next tier down (on the 144 px watches a quick-view peek, or a body under
        // a 3-row calendar and both status rows: ~11 px): the smaller line fits
        // there with a margin and room for descenders.
        if (sky_band > 0 && outer.size.h < text_h) {
#ifdef PBL_PLATFORM_EMERY
            // emery: one tier down from its step-up is the 18 px default.
            font = fonts_get_system_font(FONT_KEY_GOTHIC_18);
            text_h = 18;
#else
            font = fonts_get_system_font(FONT_KEY_GOTHIC_14);
            text_h = 14;
#endif
        }
        // The notice beats any no-rain text. Otherwise a configured text
        // (CLAY_NORAIN_TEXT, Radar settings) replaces the built-in line; an empty
        // one (the user cleared the message) draws no line at all; a slot never
        // set (-1) keeps the built-in default (radar_empty_text).
        char custom[NORAIN_TEXT_BUF_BYTES];
        const int custom_len = persist_get_norain_text(custom, sizeof(custom));
        const char *text = radar_empty_text(limited ? notice : NULL, custom_len, custom);
        if (text) {
            // A custom text can run to 24 UTF-8 bytes — wider than a 144 px plot at
            // this font — so the box grows to TWO lines when the plot affords them
            // (the dense/none radar bands; the compact top band's plot is exactly
            // one 18 px line tall, so it keeps the old single-line box).
            // TrailingEllipsis word-wraps inside the box and ellipsizes only the
            // last visible line: short text renders exactly as before, a long one
            // wraps, an overlong second line still ellipsizes. The box centres on
            // the MEASURED height so one line keeps its old seat; -text_h/4
            // optically lifts over Gothic's blank top padding, clamped so a full
            // two-line block never rises into the axis strip.
            int content_h = text_h;
            if (outer.size.h >= 2 * text_h) {
                content_h = graphics_text_layout_get_content_size(text, font,
                    GRect(0, 0, outer.size.w, 2 * text_h + 4),
                    GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter).h;
                if (content_h < text_h)     { content_h = text_h; }
                if (content_h > 2 * text_h) { content_h = 2 * text_h; }
            }
            int text_y = outer.origin.y + (outer.size.h - content_h) / 2 - text_h / 4;
            if (content_h > text_h && text_y < outer.origin.y) {
                text_y = outer.origin.y;   // keep a wrapped block below the axis strip
            }
            // Under the sky band only the line's blank top rows may rise above the
            // bars: its first ink row stays on or below outer's first row. Those rows
            // are status_ink_top(text_h) — 5 / 7 / 10 at Gothic 14 / 18 / 24, MEASURED
            // on this line's caps and ascenders too, not just digits (-text_h/4 above
            // is the looser optical lift).
            if (sky_band > 0 && text_y < outer.origin.y - status_ink_top(text_h)) {
                text_y = outer.origin.y - status_ink_top(text_h);
            }
            graphics_context_set_text_color(ctx, theme_fg());
            graphics_draw_text(ctx, text, font,
                GRect(outer.origin.x, text_y, outer.size.w, content_h + 4),
                GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
        }
    }

    MEMORY_LOG_HEAP("radar_update:exit");
}

void rain_radar_layer_create(Layer *parent, GRect frame) {
    s_radar_layer = layer_create(frame);
    layer_set_update_proc(s_radar_layer, radar_update_proc);
    layer_set_hidden(s_radar_layer, true);  // starts hidden; visibility owned by main_window apply_top_view()
    layer_add_child(parent, s_radar_layer);
    MEMORY_LOG_HEAP("after_rain_radar_layer_create");
}

void rain_radar_layer_refresh(void) {
    layer_mark_dirty(s_radar_layer);
}

bool rain_radar_layer_tick(time_t now) {
    const time_t start = persist_get_rain_radar_start();
    if (start <= 0) {
        return false;  // no radar window to advance
    }
    if (!connection_service_peek_pebble_app_connection()) {
        return false;  // Bluetooth down: freeze the last real window
    }

    int interval_min = (config_get() && config_get()->fetch_interval_min > 0)
                     ? config_get()->fetch_interval_min : 30;
    const time_t interval_sec = (time_t)interval_min * 60;

    // PKJS fetches on an aligned grid (index.js shouldFetch): the boundary that
    // should have delivered the current frame is floor(now/interval)*interval.
    // If the persisted window already starts there the real fetch landed, and
    // between grid boundaries no fetch was due — so we hold. The watch stands in
    // for a fetch PKJS *skipped* (deduped): a skip means PKJS validated the
    // freshly-revealed tail slots are dry, so zero-padding them is correct.
    // CAVEAT: a TRANSIENT radar failure (PKJS radar callback null — 5xx, no
    // mobile data) also leaves the radar keys out, and we cannot tell it from a
    // skip, so the padded tail is unverified until the next real window.
    // Permanent failures (no key/endpoint, rejected key) don't reach here: PKJS
    // sends the empty-array clear instead, whose start 0 returns early above. A
    // request limit (429) does: PKJS sends the limit notice, which keeps this
    // window rolling, and the empty state then says "Radar limit reached"
    // rather than claiming no rain (radar_update_proc).
    const time_t grid = (now / interval_sec) * interval_sec;
    if (start >= grid) {
        return false;  // current grid fetch already applied; no boundary to cover
    }
    // Grace past the boundary for PKJS to deliver before we stand in. Anchored to
    // the grid (not arrival time), so the cadence never drifts or compounds.
    if (now < grid + RADAR_ADVANCE_BUFFER_SECONDS) {
        return false;
    }

    // grid and start are both interval-grid (hence 5-min) aligned, so this is a
    // whole slot count: interval/5 slots per skipped fetch.
    int count = (int)((grid - start) / RADAR_SLOT_SECONDS);
    if (count <= 0) {
        return false;  // start not slot-aligned (corrupt persist) — don't shear
    }
    if (count > RADAR_NUM_SLOTS) {
        count = RADAR_NUM_SLOTS;  // window fully rolled to empty
    }

    uint8_t exact[RADAR_NUM_SLOTS] = {0};
    uint8_t area[RADAR_NUM_SLOTS] = {0};
    persist_get_rain_radar_trend(exact, RADAR_NUM_SLOTS);
    persist_get_rain_radar_trend_area(area, RADAR_NUM_SLOTS);

    // Shift the window `count` slots forward in place: slot i takes slot i + count, which
    // lies ahead of every slot written so far, and the revealed tail reads dry.
    for (int i = 0; i < RADAR_NUM_SLOTS; i += 1) {
        const bool kept = i + count < RADAR_NUM_SLOTS;
        exact[i] = kept ? exact[i + count] : 0;
        area[i] = kept ? area[i + count] : 0;
    }

    persist_set_rain_radar_trend(exact, RADAR_NUM_SLOTS);
    persist_set_rain_radar_trend_area(area, RADAR_NUM_SLOTS);
    persist_set_rain_radar_start(grid);
    rain_radar_layer_refresh();
    return true;
}

void rain_radar_layer_destroy(void) {
    layer_destroy(s_radar_layer);
}

Layer *rain_radar_layer_get_root(void) {
    return s_radar_layer;
}
