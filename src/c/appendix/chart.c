#include "chart.h"
#include "bottom_view.h"
#include "config.h"
#include "hatch.h"
#include "theme.h"
#include "chart_stripe.h"

// Each graph builds its layers in one of these in the paint scratch: the from_top byte
// sits in the padding after the 1-byte type, so a layer must not grow past 28 B. 28 B of
// the watch's 4-byte pointers: the host suite builds this file with 8-byte ones
// (test/c/chart_raster_test.c).
#if UINTPTR_MAX == UINT32_MAX
_Static_assert(sizeof(ChartLayer) <= 28, "ChartLayer grew: narrow the new field (chart.h)");
#endif

// A plain rect from its numbers. Out of line where the curves are (WW_LINE_CURVE): a GRect built
// at each of the calls costs those watches' image about 150 bytes more.
#if defined(WW_LINE_CURVE)
static __attribute__((noinline)) void chart_fill(GContext *ctx, int x, int y, int w, int h) {
    graphics_fill_rect(ctx, GRect(x, y, w, h), 0, GCornerNone);
}
#else
#define chart_fill(ctx, x, y, w, h) graphics_fill_rect(ctx, GRect(x, y, w, h), 0, GCornerNone)
#endif

static void graph_frame_draw(GContext *ctx, ChartFrameLayer f, GRect outer) {
    if (f.left == 0 && f.bottom == 0) { return; }
    graphics_context_set_fill_color(ctx, f.color);
    if (f.left > 0) {
        chart_fill(ctx, outer.origin.x, outer.origin.y, f.left, outer.size.h);
    }
    if (f.bottom > 0) {
        chart_fill(ctx, outer.origin.x, outer.origin.y + outer.size.h - f.bottom, outer.size.w,
                   f.bottom);
    }
}

// --- Engine v2 --------------------------------------------------------

static ChartGeometry chart_geometry(const ChartDef *def, GRect outer) {
    return (ChartGeometry){
        .anchor_x = outer.origin.x,
        .content  = GRect(outer.origin.x + def->inset_left,
                          outer.origin.y + def->inset_top,
                          outer.size.w - def->inset_left - def->inset_right,
                          outer.size.h - def->inset_top  - def->inset_bottom),
        .slots    = slot_geometry(def->num_slots, def->tick_w,
                                  def->bar_pad, def->bar_w),
    };
}

static inline int chart_clamp_count(const ChartRender *r, int count) {
    if (count > r->def->num_slots) return r->def->num_slots;
    return count;
}

// Label placement constants — per-side/per-platform font-whitespace and
// optical-centering geometry, in one place (the engine label convention).
// emery derives its label boxes from the font tier inside chart_axis_label() below;
// these constants are the 144 px arm only.
#ifdef PBL_PLATFORM_EMERY
    // emery: wide pitch — the centered digit already sits on its column, no pull-back.
    #define CHART_LABEL_NUDGE_X     0
#else
    #define CHART_LABEL_BOTTOM_DY  (-4)  // GOTHIC_14 top-whitespace pull-up
    #define CHART_LABEL_BOTTOM_H   10
    #define CHART_LABEL_NUDGE_X    (-3)  // narrow pitch: a centered GOTHIC_14 digit reads ~3px
                                         // right of its tick column — pull the box back so the
                                         // digit sits on the column. Permanent (the stage-2
                                         // "center on column" experiment misaligned on-device).
    #define CHART_LABEL_TOP_RAISE  15
    #define CHART_LABEL_TOP_H      14
#endif

// Axis-label typography, resolved fresh on every axis render. On emery the "Larger
// graph fonts" setting steps the hour digits up one tier (GOTHIC_14 -> 18) at runtime
// from a settings apply with no relaunch, and config_get() is only valid after
// config_load() -- so this must never be hoisted into a file-scope static or computed
// once at init. On every other platform it constant-folds to today's values.
typedef struct {
    GFont font;
    int   bottom_dy;
    int   bottom_h;
    int   top_raise;
    int   top_h;
} ChartAxisLabel;

#ifdef PBL_PLATFORM_EMERY
// emery: the hour labels' font, GOTHIC_14, or GOTHIC_18 with Larger graph fonts: the tier
// chart_axis_label's box geometry below is derived for. Fresh on every call: the setting flips
// without a relaunch.
static GFont chart_axis_font(void) {
    return fonts_get_system_font(config_large_graph_font() ? FONT_KEY_GOTHIC_18
                                                           : FONT_KEY_GOTHIC_14);
}
#endif

static ChartAxisLabel chart_axis_label(void) {
#ifdef PBL_PLATFORM_EMERY
    // emery: the only platform offering the toggle (screens-schema.js gates the row on
    // platform == 'emery') and the only one whose strips fit GOTHIC_18. The whole box
    // derives from the tier's content height (== the Gothic nominal size,
    // layers/layer_util.h) via the measured ink model (appendix/status_metrics.h): ink
    // occupies the box's BOTTOM cap-height rows, status_ink_top(content_h) ..
    // content_h - 1. Two band-edge constraints then pin every field at ANY tier, with
    // no per-tier tuning:
    //   - bottom: the box bottom seats on the hour strip's last drawable row, axis_y +
    //     AXIS_H + PAD - 1 (forecast/health pad their layer by BOTTOM_VIEW_BOTTOM_PAD),
    //     so both tiers share one ink floor and a taller tier grows upward. The ink
    //     onset that falls out, bottom_dy + status_ink_top = 18 - content_h/2, clears
    //     the 6 px TICK_BIG emery draws under labeled slots (forecast_grid.c) at both
    //     tiers (rows 11 / 9 below the axis).
    //   - top: raise = content_h + 1 lands the last ink row 2 rows above the plot,
    //     leaving exactly one blank row -- the tick row -- to the band bottom whatever
    //     the band height (the radar's axis strip cancels out of the solve).
    //     That cancellation is exactly why the radar DOES need a strip bump for the
    //     taller tier: the box is seated against the PLOT top, so a taller tier grows
    //     upward out of a fixed-height strip and into whatever sits above the radar.
    //     rain_radar_layer.c's radar_axis_h() adds the tier's content-height step back.
    //     Do not "simplify" that away as redundant -- it is what keeps the hour labels
    //     off the status row in the compact views.
    const bool large     = config_large_graph_font();
    const int  content_h = large ? 18 : 14;
    return (ChartAxisLabel){
        .font      = chart_axis_font(),
        .bottom_dy = (BOTTOM_VIEW_AXIS_H + BOTTOM_VIEW_BOTTOM_PAD) - content_h,
        .bottom_h  = content_h,
        .top_raise = content_h + 1,
        .top_h     = content_h,
    };
#else
    return (ChartAxisLabel){
        .font      = fonts_get_system_font(FONT_KEY_GOTHIC_14),
        .bottom_dy = CHART_LABEL_BOTTOM_DY,
        .bottom_h  = CHART_LABEL_BOTTOM_H,
        .top_raise = CHART_LABEL_TOP_RAISE,
        .top_h     = CHART_LABEL_TOP_H,
    };
#endif
}

static void chart_draw_tick(const ChartRender *r, GraphSide side,
                            int len, GColor color, int x) {
    if (len <= 0) return;
    graphics_context_set_stroke_color(r->ctx, color);
    graphics_context_set_stroke_width(r->ctx, 1);
    if (side == GRAPH_SIDE_BOTTOM) {
        const int y0 = r->outer.origin.y + r->outer.size.h - 1;
        graphics_draw_line(r->ctx, GPoint(x, y0), GPoint(x, y0 + len));
    } else {  // GRAPH_SIDE_TOP
        const int y0 = r->outer.origin.y - 1;
        graphics_draw_line(r->ctx, GPoint(x, y0), GPoint(x, y0 - len));
    }
}

static void chart_draw_axis_label(const ChartRender *r, GraphSide side,
                                  const char *text, const ChartAxisLabel *lbl, int x) {
    GRect box;
    if (side == GRAPH_SIDE_BOTTOM) {
        const int axis_y = r->outer.origin.y + r->outer.size.h - 1;
        box = GRect(x - 20 + CHART_LABEL_NUDGE_X,
                    axis_y + lbl->bottom_dy, 40, lbl->bottom_h);
    } else {
        box = GRect(x - 20, r->outer.origin.y - lbl->top_raise,
                    40, lbl->top_h);
    }
    graphics_draw_text(r->ctx, text, lbl->font, box,
                       GTextOverflowModeWordWrap, GTextAlignmentCenter, NULL);
}

static void chart_render_axis(const ChartRender *r, const ChartAxisLayer *a) {
    graphics_context_set_text_color(r->ctx, theme_fg());
    const ChartAxisLabel lbl = chart_axis_label();   // per draw call -- the emery
                                                     // toggle flips without a relaunch
    for (int i = 0; i < r->def->num_slots; ++i) {
        const ChartAxisSlot *s = &a->slots[i];
        const int base = chart_slot_tick_x(&r->geo, i);
        if (s->tick != TICK_NONE) {
            const bool big = (s->tick == TICK_BIG);
            chart_draw_tick(r, a->side,
                            big ? a->style.big_length : a->style.length,
                            big ? a->style.big_color  : a->style.color,
                            base);
        }
        if (s->label[0] != '\0') {
            chart_draw_axis_label(r, a->side, s->label, &lbl, base);
        }
    }
}

static int chart_scale_h(int v, int lo, int hi, int plot_h) {
    const int range = hi - lo;
    if (range <= 0) return 0;
    return (int)(((int32_t)(v - lo) * plot_h) / range);
}

// Bar-separation halo: a 1px ring of theme_bg() outside a bar's left/right/free-end edges,
// painted before the segment fills so the colored segments keep their full width/height on
// top. Not expanded past the anchored end — the x-axis baseline sits there standing
// (painting over it would notch the axis), and hanging it would reach above the plot's top.
// Every theme draws it, colour-dark too: a pixel of the background between the bar and
// whatever it stands over (the forecast's fill, night shading and grid lines, the radar's
// rain nearby, the health graph's sleep stripe and step lines).
static void chart_bar_halo(const ChartRender *r, int bar_x, int w, int bar_h, int zero, int dir) {
    graphics_context_set_fill_color(r->ctx, theme_bg());
    chart_fill(r->ctx, bar_x - 1, chart_flip_span_y(zero, dir, 0, bar_h + 1), w + 2, bar_h + 1);
}

// Bars in height space (chart_flip.h): a bar h px tall covers rows 1..h out from the
// layer's zero row, standing on the plot's bottom or hanging from its top. Standing,
// every rect below is the one the "baseline minus height" code drew.
static void chart_render_bars(const ChartRender *r, const ChartBarsLayer *b) {
    const int  plot_h      = r->geo.content.size.h;
    const int  zero        = CHART_ZERO(r);
    const int  dir         = CHART_DIR(r);
    const int  w           = r->def->bar_w;   // every bar: every pitch is whole px
    const int  count       = chart_clamp_count(r, b->count);
    if (plot_h <= 0 || b->num_stops < 1) return;
    // Every theme draws the halo (chart_bar_halo), and every theme but colour-dark the bar
    // outline over the bar; only the interior differs (multicolor/solid palette in the color
    // themes, theme_bg() fill in the B&W ones). Colour-dark keeps the look the user tuned
    // before theming existed: no outline. On B&W builds theme_is_bw() is constant-true, so
    // `dark` folds to false and the outline always draws.
    const bool dark = !theme_is_bw() && !theme_is_light();

    for (int i = 0; i < count; ++i) {
        const int v = b->values[i];
        if (v <= b->lo) continue;
        int bar_h = chart_scale_h(v, b->lo, b->hi, plot_h);
        if (bar_h < 1) bar_h = 1;
        const int bar_x   = chart_slot_bar_x(&r->geo, i);

        chart_bar_halo(r, bar_x, w, bar_h, zero, dir);

        // One rect per tier segment, h0..h1 px out, clamped to the bar: a stop under
        // lo (the palette's Top flag is a negative stop 0) starts on the zero row.
        for (int k = 0; k < b->num_stops; ++k) {
            int h0 = chart_scale_h(b->stops[k].from, b->lo, b->hi, plot_h);
            int h1 = (k + 1 < b->num_stops)
                ? chart_scale_h(b->stops[k + 1].from, b->lo, b->hi, plot_h)
                : bar_h;
            if (h1 > bar_h) h1 = bar_h;     // clamp at value
            if (h0 < 0)     h0 = 0;
            if (h1 <= h0) continue;
            graphics_context_set_fill_color(r->ctx, b->stops[k].color);
            chart_fill(r->ctx, bar_x, chart_flip_span_y(zero, dir, h0, h1), w, h1 - h0);
        }

        if (!dark) {
            // theme_fg() silhouette around the bar interior — the shared bar look in
            // every theme but colour-dark (all three call sites: rain bars, radar bars,
            // health step bars). Draw only the free-end + side walls and leave the
            // anchored end open — standing, the x-axis baseline already closes the bar,
            // so a bottom edge would double the axis line; hanging, the open end is the
            // radar's existing look. Composes with the halo (chart_bar_halo): fg outline
            // on the bar's outer pixels, bg ring outside it; only the interior differs
            // per theme (multicolor/solid palette on color, theme_bg() fill on B&W).
            const int x0     = bar_x;
            const int x1     = bar_x + w - 1;
            const int y_free = chart_flip_y(zero, dir, bar_h);   // the bar's last row out
            const int y_base = chart_flip_y(zero, dir, 1);       // its row next to the zero row
            graphics_context_set_stroke_color(r->ctx, theme_fg());
            graphics_context_set_stroke_width(r->ctx, 1);
            graphics_draw_line(r->ctx, GPoint(x0, y_free), GPoint(x1, y_free));  // free end
#if defined(PBL_PLATFORM_EMERY)
            // emery: a bar under 3 px (the long forecast's 2 px) has no interior between
            // its walls; colour themes keep the cap only so the tier colours show, a bw
            // theme keeps the walls (they ARE the bar). Health (6 px), radar (5 px) and the
            // 12 / 24 h forecast bars are 5 px or wider and unaffected.
            if (w >= 3 || theme_is_bw())
#endif
            {
                graphics_draw_line(r->ctx, GPoint(x0, y_free), GPoint(x0, y_base));  // left wall
                graphics_draw_line(r->ctx, GPoint(x1, y_free), GPoint(x1, y_base));  // right wall
            }
        }
    }
}

// The one value→y mapping every LINE-layer renderer shares — the polyline
// vertices, the square dots and the x marks all seat a value the same way:
// lo lands inset_zero px out from the layer's zero row (standing: plot_bottom -
// inset_bottom), hi lands inner_h further out, and a zero range puts the mark
// mid-band (the flat-series arm). Hanging, a value under one pixel is held on the
// plot's first row (chart_flip_vertex_y, §11.1). AREA and BARS keep their own
// zero-range semantics — do not funnel them through here.
static int chart_value_y(int16_t v, int lo, int range, int inner_h,
                         int zero, int dir, int inset_zero) {
    int h = inner_h / 2;                               // flat series on zero range
    if (range > 0) {
        h = (int)(((int32_t)(v - lo) * inner_h) / range);
    }
    return CHART_VERTEX_Y(zero, dir, h + inset_zero, true);
}

// A SOLID line's row for sample v (chart_value_y: the layer's range over inner_h px, out from its
// zero row in direction dir), the caller's loop-invariant reads passed in. A sample at or below
// the floor lands where lo does: the zero row a JOIN line comes down to next to a reading
// (chart_next_run), held on the plot's first row when it hangs, like any vertex. Any other one is
// never drawn; the clamp only keeps the CHART_ABSENT sentinel's arithmetic in range.
static inline __attribute__((always_inline)) int chart_line_row(const ChartLineLayer *l,
                                                                 int16_t v, int range,
                                                                 int inner_h, int zero, int dir) {
    return chart_value_y(v < l->lo ? (int16_t)l->lo : v, l->lo, range, inner_h, zero, dir,
                         l->inset_bottom);
}

// Draw a metric as one little mark per slot, column-aligned to the rain bars:
// filled square caps (the dots style), or — on capable platforms — little x
// marks. The width follows the line's width setting (the caller sets it to the
// rain-bar width). A value of 0 lands on the zero row (standing: the x-axis
// baseline) and is skipped (a mark there reads as data where there is none), and a
// dot that would spill past an edge of the plot is slid back inside it at full
// height (not clipped), so a 100% value keeps its whole mark — the same clamps
// either way, so a hanging line's floor mark slides down to the plot's first rows
// and a full one up off the axis. An x is slid the same way, and its arms may touch
// the axis row, as a near-zero standing x always has. aplite compile-time folds the
// x arms out (WW_LINE_STYLE): its mark lines are frozen dots (series_style_pick).
//
// An x needs a center pixel to read as an x, so its box is width|1 (odd): 5x5
// over the 4 px bar columns (1 px into the right gap, still 1 px clear of the
// next tick at pitch 7), and exactly the 5 px column on emery. Two 1 px
// diagonals — stroke width 1 is already odd, so no SDK round-down (snooze.c).
// emery's 12 h and long forecasts size the box to their bars (forecast_span.h): 7..11 px
// at 12 h, 3x3 at the long span's 3 px pitch, where neighbouring boxes touch.
static void chart_draw_bar_marks(const ChartRender *r, const ChartLineLayer *l) {
    const int   count       = chart_clamp_count(r, l->count);
    const GRect c           = r->geo.content;
    const int   plot_top    = c.origin.y;
    const int   plot_bottom = c.origin.y + c.size.h;   // the axis row: the slide clamps' floor
    const int   inner_h     = c.size.h - l->inset_top - l->inset_bottom;
    const int   range       = l->hi - l->lo;
    const int   w           = l->width;
#if defined(WW_LINE_STYLE)
    const bool  is_x        = l->style == CHART_LINE_X;
    const int   half        = w / 2;                   // x arm reach; box = 2*half + 1
#else
    const bool  is_x        = false;                   // every x arm below folds out
    const int   half        = 0;
#endif
    // Dot height is hardcoded (not derived from width), and keyed on how loud
    // the mark's COLOR is — the watch is metric-agnostic, it only ever receives
    // a color.
    //
    // ACHROMATIC (the theme foreground, or either gray) reads heavier than a hue at
    // the same size, so it takes the short 2px cap: gust over colored bars, gust over
    // white bars, and the feels-like shadow line all land here. HUED (uv magenta,
    // wind yellow, pressure orange) needs the taller 4px cap to register.
    //
    // 4 not 3: the top edge is cy - dot_h/2, and 2/2 and 3/2 both round to 1 — so a
    // 3px cap would share the short cap's top and grow only 1px downward, reading as
    // the same height. 4/2 = 2 raises the top a pixel too, so the taller cap shows.
    //
    // B&W is a fixed 3px, and the color arm is compiled out rather than merely
    // constant-folded: theme_pick/theme_is_bw exist so that no color GColor8 constant
    // is referenced in a B&W image at all (theme.h).
#ifdef PBL_COLOR
    const bool  achromatic  = gcolor_equal(l->color, theme_fg())
                              || gcolor_equal(l->color, GColorLightGray)
                              || gcolor_equal(l->color, GColorDarkGray);
    const int   dot_h       = theme_is_bw() ? 3 : (achromatic ? 2 : 4);
#else
    const int   dot_h       = 3;
#endif
    if (is_x) {
        graphics_context_set_stroke_color(r->ctx, l->color);
        graphics_context_set_stroke_width(r->ctx, 1);
    } else {
        graphics_context_set_fill_color(r->ctx, l->color);
    }
    for (int i = 0; i < count; ++i) {
        if (l->values[i] <= l->lo) continue;           // value 0 → on the zero row, skip
        const int cy0 = chart_value_y(l->values[i], l->lo, range, inner_h,
                                      CHART_ZERO(r), CHART_DIR(r), l->inset_bottom);
        const int x   = chart_slot_bar_x(&r->geo, i);  // exact bar column
        if (is_x) {
            // Keep the whole x: slide it back inside the plot instead of
            // clipping an arm (the dots' rule below).
            int cy = cy0;
            if (cy - half < plot_top)    { cy = plot_top + half; }
            if (cy + half > plot_bottom) { cy = plot_bottom - half; }
            const int cx = x + half;
            if (theme_is_bw()) {
                // Same bg backing as the dots: 1 px larger on every side, so the x
                // survives over the checkerboard area fill / an fg bar segment and
                // is a no-op everywhere else.
                graphics_context_set_fill_color(r->ctx, theme_bg());
#if defined(PBL_PLATFORM_EMERY)
                // emery: where the pitch leaves no free column between two x boxes (the
                // long forecast: a 3 px box at a 3 px pitch) the backing keeps to the
                // box's own columns, or each x would erase its left neighbour's arm. At
                // pitch 8 or wider it is the 1 px border above.
                const int mx = (r->geo.slots.pitch > 2 * half + 2) ? 1 : 0;
                chart_fill(r->ctx, cx - half - mx, cy - half - 1, 2 * half + 1 + 2 * mx,
                           2 * half + 3);
#else
                chart_fill(r->ctx, cx - half - 1, cy - half - 1, 2 * half + 3, 2 * half + 3);
#endif
            }
            graphics_draw_line(r->ctx, GPoint(cx - half, cy - half), GPoint(cx + half, cy + half));
            graphics_draw_line(r->ctx, GPoint(cx - half, cy + half), GPoint(cx + half, cy - half));
            continue;
        }
        int top = cy0 - dot_h / 2;
        int bot = top + dot_h;
        // Keep the mark its full height: when it would spill past an axis, slide it
        // back inside the plot instead of clipping it. A 100% value lands cy on
        // plot_top, which would otherwise shear off the dot's top half. dot_h is a
        // few px, always far shorter than the plot, so a translate always fits.
        if (top < plot_top)    { bot += plot_top - top; top = plot_top; }       // slide down off the top
        if (bot > plot_bottom) { top -= bot - plot_bottom; bot = plot_bottom; } // slide up off the x-axis
        if (bot > top) {
            if (theme_is_bw()) {
                // B&W: an fg-colored dot vanishes over an fg-territory surface behind it
                // (the checkerboard area fill from chart_render_area, or an fg bar
                // segment). A theme_bg() backing 1px larger on every side fixes that —
                // and needs no overlap detection, because it's neutral everywhere it
                // isn't needed: a bg backing over an already-bg surface (a rain bar,
                // empty background) is a no-op, so this reads as "black behind the dot
                // on the area fill, unchanged over the bars" for free.
                graphics_context_set_fill_color(r->ctx, theme_bg());
                chart_fill(r->ctx, x - 1, top - 1, w + 2, bot - top + 2);
                graphics_context_set_fill_color(r->ctx, l->color);
            }
            chart_fill(r->ctx, x, top, w, bot - top);
        }
    }
}

#if defined(WW_LINE_CURVE)
// A curve, as chart_corner_row takes it (chart_corner.h).
typedef struct {
    const GPoint *pts;
    int count, tail, before, after;
} ChartCurve;

// The curve's row at absolute pixel x (chart_corner.h THE WALK), one copy for its callers: a curved
// line's columns, and a contour's (the area's fill, its night re-shade and its bw-theme dither), so
// the line over the area rides the area's very rows.
__attribute__((noinline)) static int16_t chart_curve_row(const ChartCurve *c, int16_t x) {
    return chart_corner_row(c->pts, c->count, c->tail, c->before, c->after, x);
}
#endif

#if defined(PBL_COLOR)
// One piece of a line, p[0] to p[1], in the line's color or the one its steps give it (chart.h
// ChartLineSteps; no piece runs under a row at 0). A piece that crosses a step's row draws as its
// two halves, which meet on it; a step into the color the piece has anyway cuts nothing, so a line
// in one color keeps its strokes whole. Out of line: inside chart_layer it costs basalt's image
// about 50 bytes more.
static __attribute__((noinline)) void chart_line_piece(const ChartRender *r,
                                                       const ChartLineLayer *l,
                                                       const GPoint *p) {
    GColor color = l->color;
    for (int i = 0; i < 2; ++i) {
        const GColor under = l->steps.under[i];
        if (under.argb == color.argb) { continue; }
        const int row = r->geo.content.origin.y + r->geo.content.size.h - l->steps.under_h[i];
        const int a_under = p[0].y - row, b_under = p[1].y - row;
        if (a_under * b_under < 0) {
            const int x = p[0].x + (p[1].x - p[0].x) * a_under / (a_under - b_under);
            const GPoint half[] = { p[0], GPoint(x, row), p[1] };
            chart_line_piece(r, l, half);
            chart_line_piece(r, l, half + 1);
            return;
        }
        if (a_under + b_under > 0) { color = under; }
    }
    graphics_context_set_stroke_color(r->ctx, color);
    graphics_draw_line(r->ctx, p[0], p[1]);
}
#else
#define chart_line_piece(r, l, p) graphics_draw_line((r)->ctx, (p)[0], (p)[1])
#endif

#if defined(WW_LINE_CURVE)
#if defined(PBL_COLOR)
// emery: the color a line's steps give a level piece in row y (chart_line_piece's rule).
static GColor chart_line_row_color(const ChartRender *r, const ChartLineLayer *l, int y) {
    GColor color = l->color;
    for (int i = 0; i < 2; ++i) {
        if (y > r->geo.content.origin.y + r->geo.content.size.h - l->steps.under_h[i]) {
            color = l->steps.under[i];
        }
    }
    return color;
}
#endif

// THE STROKE of a curve: pixel for pixel what the firmware's line inks from each column to the next
// (test/c/chart_raster_test.c test_curve_strokes). For a piece one column long that line spends
// thousands of instructions on its round ends, a third to a half of a graph's redraw in all, so it
// draws only the pieces that need it. The others, level or a step of one row, are inked by RUNS,
// the columns the curve stays in one row: a 1 px line's run is that row; a wider one's (the
// firmware draws 2 px as 3) has a row on either side too, and its middle one reaches a column
// further at both ends. Two runs of a 3 px line with a step up between them:
//
//     . . . 2 # # # # .      #  the runs
//     . # # # # # # # #      2  a pixel the step inks beside each: in full on black and white,
//     # # # # # # # # .         where the run's rect keeps its corners at a step; on emery two
//     . # # # 2 . . . .         thirds of it over what is there, as the firmware antialiases
//
// Left to the firmware: a steeper piece, a step with no run before it, one at the layer's left or
// top edge (where the firmware's own is another shape), a step into another of the line's colors, a
// line wider than 3 px, and on black and white a color that is neither, which a fill dithers.
static __attribute__((noinline)) void chart_draw_curve(const ChartRender *r,
                                                       const ChartLineLayer *l,
                                                       const ChartCurve *c) {
    GContext *const ctx = r->ctx;
    const int side = l->width > 1 ? 1 : 0;   // the rows on either side of the curve's own
#if defined(PBL_COLOR)
    // emery: the pixels a step blends, from the column before it on.
    GBitmap *const blend = gbitmap_create_blank(GSize(3, 4), GBitmapFormat8Bit);
    const bool runs = l->width <= 3 && blend;
#else
    const bool runs = l->width <= 3 && ((l->color.argb + 1) & 0x3E) == 0;   // black or white
    graphics_context_set_fill_color(ctx, l->color);
#endif
    const int last = c->pts[c->count - 1].x;
    int x = c->pts[0].x, y = chart_curve_row(c, x), next;
    int from = x;      // the run's first column
    int joined = 0;    // 1: a step joins it to the run before
    for (;; ++x, y = next) {
        next = chart_curve_row(c, x + 1);
        const int rise = next - y;
        const bool inked = x > from || joined;
        int joins = 0;    // 1: a step joins it to the next
        if (runs && x < last && x > 0 && y > 1 && rise >= -1 && rise <= 1) {
            if (rise == 0) { continue; }
            joins = inked;
        }
#if defined(PBL_COLOR)
        const GColor color = chart_line_row_color(r, l, y);
        if (chart_line_row_color(r, l, next).argb != color.argb) { joins = 0; }
#endif
        // The run ends in this column.
        if (inked) {
#if defined(PBL_COLOR)
            graphics_context_set_fill_color(ctx, color);
            chart_fill(ctx, from - side, y, x - from + 1 + 2 * side, 1);
            if (side) { chart_fill(ctx, from, y - 1, x - from + 1, 3); }
#else
            graphics_fill_rect(ctx, GRect(from - side, y - side, x - from + 1 + 2 * side,
                                          1 + 2 * side), side,
                               (GCornersLeft & (joined - 1)) | (GCornersRight & (joins - 1)));
#endif
        }
        if (x == last) { break; }
        if (!joins) {
            const GPoint piece[] = { GPoint(x, y), GPoint(x + 1, next) };
            chart_line_piece(r, l, piece);
        }
#if defined(PBL_COLOR)
        else if (side) {
            // emery: a step down's  . . 2  and a step up's  . 2 .  three bytes a row, the first in
            //                       . . .                   2 . .  a word's lowest. The run's own
            //                       2 . .                   # . .  pixel stays what it is.
            //                       . 2 .                   . . 2
            const uint32_t two = (color.argb & 0x3F) | 0x80;
            const bool up = rise < 0;
            uint32_t *const px = (uint32_t *) gbitmap_get_data(blend);
            px[0] = px[1] = px[2] = two << 16;
            if (up) {
                px[0] = two << 24 | two << 8;
                px[2] = two << 24;
            }
            graphics_context_set_compositing_mode(ctx, GCompOpSet);
            graphics_draw_bitmap_in_rect(ctx, blend, GRect(x - 1, y - 1 - up, 3, 4));
            graphics_context_set_compositing_mode(ctx, GCompOpAssign);
        }
#endif
        from = x + 1;
        joined = joins;
    }
#if defined(PBL_COLOR)
    gbitmap_destroy(blend);
#endif
}
#endif

static void chart_render_line(const ChartRender *r, const ChartLineLayer *l) {
    const int count = chart_clamp_count(r, l->count);
    if (count < 2) return;

    if (l->style != CHART_LINE_SOLID) {   // dots or x: bar-aligned marks, not a polyline
        chart_draw_bar_marks(r, l);
        return;
    }

    const int16_t *vals = l->values;
    GPoint *pts = l->points;
    const GRect c          = r->geo.content;
    // The value range spans inner_h, seated between the two margins: value==lo
    // lands at plot_bottom - inset_bottom, value==hi at plot_top + inset_top.
    // A larger inset_bottom lifts the baseline clear of a bottom band (e.g. the
    // health sleep stripe) without lowering the top. Hanging, the same values
    // mirror over the plot (chart_value_y).
    const int  inner_h     = c.size.h - l->inset_top - l->inset_bottom;
    const int  zero        = CHART_ZERO(r);
    const int  range       = l->hi - l->lo;
    for (int i = 0; i < count; ++i) {
        pts[i] = GPoint(chart_slot_tick_x(&r->geo, i),
                        chart_line_row(l, vals[i], range, inner_h, zero, CHART_DIR(r)));
    }

#if !defined(PBL_COLOR)
    graphics_context_set_stroke_color(r->ctx, l->color);   // else each piece's (chart_line_piece)
#endif
    graphics_context_set_stroke_width(r->ctx, l->width);
#if defined(WW_LINE_CURVE)
    // The rows of the samples past the layer's ends that give a curve's first and last vertices
    // their corners (CHART_CURVE_BEFORE / CHART_CURVE_AFTER), by the vertices' own mapping: none
    // but on emery.
    int before = CHART_CURVE_NO_END, after = CHART_CURVE_NO_END;
#endif
#if defined(PBL_PLATFORM_EMERY) && defined(WW_LINE_CURVE)
    // emery: a days graph's temperature drawn in two parts, its past and its present. Each end
    // takes its corner from the sample past it (values[-1] before, values[count] after) where the
    // line's kind has a vertex there, as past a run's end below: a JOIN line's zero, on the zero
    // row, but no absent sample of any other line. One pass per end, so the row's arithmetic is
    // built once.
    for (int e = 0; e < 2; ++e) {
        const int k = e ? count : -1;
        if ((l->ends & (e ? CHART_CURVE_AFTER : CHART_CURVE_BEFORE))
                && (l->zero_absent == CHART_ZERO_JOIN
                    || !chart_sample_absent(vals[k], l->lo, l->zero_absent))) {
            const int row = chart_line_row(l, vals[k], range, inner_h, zero, CHART_DIR(r));
            if (e) { after = row; } else { before = row; }
        }
    }
#endif

    // Break the polyline across absent buckets: each run of drawn points is its own
    // open path (chart_next_run, chart_runs.h — host-pinned by
    // test/c/chart_absent_test.c). On a JOIN line a run takes the zero next to each
    // end of its readings, so the line comes down to the zero row there.
    int i = 0;
    while (i < count) {
        int start;
        const int run = chart_next_run(vals, count, l->lo, l->zero_absent, i, &start);
        if (run == 0) { break; }
        i = start + run;
        if (run >= 2) {
#if defined(WW_LINE_CURVE)
            // Column by column along the curve (chart_curve_row) through the run's own
            // vertices, every point a whole pixel: the stroke passes through the very rows the
            // area under it fills, from the run's first column (on its first vertex's corner,
            // where it has one). Past each end of the run the vertex beside it gives that end its
            // corner (chart_corner.h THE NEIGHBOURS), where the line's kind has one: a JOIN run
            // breaks only at a zero after a zero, a vertex on the zero row; any other run only at
            // an absent sample (the HR line's hour without a reading, a floating line's byte 0),
            // no vertex, so that end joins straight.
            const bool join = l->zero_absent == CHART_ZERO_JOIN;
            const int end = start + run;
            const int b_row = start == 0 ? before : join ? pts[start - 1].y : CHART_CURVE_NO_END;
            const int e_row = end == count ? after : join ? pts[end].y : CHART_CURVE_NO_END;
            const ChartCurve curve = { &pts[start], run, 0, b_row, e_row };
            chart_draw_curve(r, l, &curve);
#else
            // Straight from vertex to vertex, a segment a call, as gpath_draw_outline_open
            // strokes an open path: on aplite its transient transformed-points buffer OOMs
            // the ~2.7 KB boot heap (gpath.c "Unable to allocate memory for GPath call"),
            // and on basalt a segment can change color inside (chart_line_piece).
            for (int k = start; k + 1 < start + run; ++k) {
                chart_line_piece(r, l, &pts[k]);
            }
#endif
        } else if (run == 1) {
            // A lone reading between two gaps can't form a line; mark it with a
            // small filled square so the value isn't silently dropped. (A JOIN line
            // never gets here: its lone reading is a peak down to the zeros beside it.)
            const int w = l->width < 1 ? 1 : l->width;
            graphics_context_set_fill_color(r->ctx, l->color);
            chart_fill(r->ctx, pts[start].x - w / 2, pts[start].y - w / 2, w, w);
        }
    }
}

#if defined(WW_LINE_CURVE)
// A contour's row at absolute pixel x where the watch rounds corners: the curve's
// (chart_curve_row), its last `tail` points joined straight (the area's closing vertex), which
// chart_contour_columns takes there only. Every other watch's preprocessed chart.c is the
// straight one's, as the store build has it.
#define CHART_CONTOUR_Y(pts, count, tail, x) chart_curve_row(&curve, x)
#define CHART_TAIL_PARAM , int tail
#define CHART_TAIL_ARG(n) , (n)
#elif defined(PBL_COLOR) || defined(PBL_PLATFORM_APLITE)
// Linear-interpolate the contour's top y at absolute pixel x. Its callers: the area's
// night re-shade and its bw-theme dither (colour builds), aplite's column fill.
static int16_t chart_contour_y_for_x(const GPoint *pts, int count, int16_t x) {
    if (x <= pts[0].x) {
        return pts[0].y;
    }
    for (int i = 0; i < count - 1; ++i) {
        const int16_t x0 = pts[i].x;
        const int16_t y0 = pts[i].y;
        const int16_t x1 = pts[i + 1].x;
        const int16_t y1 = pts[i + 1].y;
        if (x > x1) {
            continue;
        }
        if (x1 == x0) {
            return y0 < y1 ? y0 : y1;
        }
        return y0 + (int16_t)(((int32_t)(y1 - y0) * (x - x0)) / (x1 - x0));
    }
    return pts[count - 1].y;
}
#define CHART_CONTOUR_Y(pts, count, tail, x) chart_contour_y_for_x(pts, count, x)
#define CHART_TAIL_PARAM
#define CHART_TAIL_ARG(n)
#endif

#if defined(PBL_COLOR) || defined(WW_LINE_CURVE)
// The columns between the zero row and a contour, x from x0 up to x1 (excluded), each at most
// max_h rows: filled in `base`, then hatched in `ink` at `stride` (0: the base alone;
// hatch_fill returns at once). The bare emitter leaves the fill colour alone, so it is set
// once. The night re-shade's underlay and the B&W themes' area dither (colour builds), and a
// curved area's fill (WW_LINE_CURVE: the contour's last `tail` points straight).
static void chart_contour_columns(const ChartRender *r, const GPoint *pts, int count CHART_TAIL_PARAM,
                                  int16_t x0, int16_t x1, int max_h, GColor base, GColor ink,
                                  int stride) {
    const int zero = CHART_ZERO(r);
    const int dir  = CHART_DIR(r);
#if defined(WW_LINE_CURVE)
    const ChartCurve curve = { pts, count, tail, CHART_CURVE_NO_END, CHART_CURVE_NO_END };
#endif
    graphics_context_set_fill_color(r->ctx, base);
    for (int16_t x = x0; x < x1; ++x) {
        int h = chart_flip_h(zero, dir, CHART_CONTOUR_Y(pts, count, tail, x));
        if (h > max_h) h = max_h;   // never past the plot's far edge
        if (h <= 0) continue;       // a zero stretch: nothing
        const GRect col = GRect(x, chart_flip_span_y(zero, dir, 0, h), 1, h);
        graphics_fill_rect(r->ctx, col, 0, GCornerNone);
        hatch_fill_rect_raw(r->ctx, col, ink, stride);
    }
}
#endif

static void chart_render_hatch(const ChartRender *r, const ChartHatchLayer *hl) {
    if (!hl->bands || hl->num_bands == 0) {
        return;
    }
    GContext *ctx = r->ctx;
    const GRect   c                   = r->geo.content;
    const int16_t y_top               = c.origin.y;
    // Full-height hatch bands, or the filled area's underlay under a contour.
    for (int i = 0; i < hl->num_bands; ++i) {
        const int16_t x0 = hl->bands[i].x0;
        const int16_t x1 = hl->bands[i].x1;
        if (x1 <= x0) {
            continue;
        }
#if defined(PBL_COLOR)
        if (hl->contour != NULL) {
            // The re-shade of the filled area, one column at a time: the underlay over
            // the rows between the zero row and the contour (standing: contour..axis;
            // hanging: plot top..contour), then the hatch over it when the layer has a
            // spacing. Colour builds only: B&W has no underlay.
            chart_contour_columns(r, hl->contour, hl->contour_count
                                  CHART_TAIL_ARG(hl->contour_tail), x0, x1, c.size.h,
                                  hl->underlay_color, hl->hatch_color, hl->spacing);
            continue;
        }
#endif
#if defined(WW_LINE_STYLE)
        // The rows above the content first, as bare dots (no-op when extend_top
        // is 0). The phase is absolute (x + y), so they run on seamlessly into
        // the content's hatch below. No B&W backing: nothing lies under these
        // rows yet, and the backing run under the last row would reach one row
        // into the content, over a fill the layers before this one drew there.
        hatch_fill_rect_raw(ctx, GRect(x0, y_top - hl->extend_top, x1 - x0, hl->extend_top),
                            hl->hatch_color, hl->spacing);
#endif
        hatch_fill_rect(ctx, GRect(x0, y_top, x1 - x0, c.size.h),
                        hl->hatch_color, hl->spacing);
    }
}

static void chart_render_area(const ChartRender *r, const ChartAreaLayer *a) {
    const int count = chart_clamp_count(r, a->count);
    if (count < 1) return;

    GPoint *pts = a->points;
    const GRect c          = r->geo.content;
    const int  zero        = CHART_ZERO(r);
    const int  dir         = CHART_DIR(r);
    // The contour shares an uninset CHART_LAYER_LINE's mapping (value==lo lands on
    // the zero row, value==hi on the plot's far row) so the Main line over the fill
    // rides it exactly; the fill itself drops to its zero row below — standing,
    // the axis closes it.
    // Hanging, the contour mirrors over the plot and a value above zero is held on
    // the plot's first row like a line vertex (chart_flip_vertex_y), so the Main
    // line over the fill, which computes its vertices by the same mapping, rides this
    // contour exactly; a zero stretch stays on the zero row and fills nothing (the
    // line's zero vertex is held on the first row, off the gap under a top stripe band).
    const int  inner_h     = c.size.h;
    const int  range       = a->hi - a->lo;
    const int  range_safe  = range > 0 ? range : 1;
    for (int i = 0; i < count; ++i) {
        const int h = (int)(((int32_t)(a->values[i] - a->lo) * inner_h) / range_safe);
        pts[i] = GPoint(chart_slot_tick_x(&r->geo, i),
                        CHART_VERTEX_Y(zero, dir, h, a->values[i] > a->lo));
    }

#ifdef PBL_COLOR
    // The phone sends a flat GColorLightGray fill_color for bw themes (see
    // forecast-series.js FILL_COLORS' bw entries); real B&W hardware dithers that
    // in silicon, but color hardware just paints it flat gray. Reproduce the
    // dithered look by hand instead: a true 50% fg/bg checkerboard confined to the
    // same contour a solid fill would use — a plain bg base per column
    // (graphics_fill_rect, no GPath) plus an UNBACKED stride-2 fg dot pass
    // (hatch_fill_rect_raw, not hatch_fill_rect — a per-dot backing square would
    // paint over half of every other checker cell instead of completing the
    // pattern). Same per-column contour walk the aplite branch below already
    // does, so this is the same cost class of work, not an extra pass. Gated to
    // color hardware only: on real B&W builds theme_is_bw() is constant-true with
    // no PBL_COLOR, so this whole arm compiles out and the plain fill below runs,
    // which real hardware then dithers itself.
    if (theme_is_bw()) {
        const int16_t x_lo = pts[0].x;
        const int16_t x_hi = pts[count - 1].x;
        // Every column from the first vertex to the last, as tall as the contour makes it.
        chart_contour_columns(r, pts, count CHART_TAIL_ARG(0), x_lo, x_hi + 1, INT16_MAX,
                              theme_bg(), theme_fg(), 2);
        return;
    }
#endif

#if !defined(WW_LINE_CURVE)   // a curved area's columns set it themselves
    graphics_context_set_fill_color(r->ctx, a->fill_color);
#endif
#ifdef PBL_PLATFORM_APLITE
    const int plot_bottom = c.origin.y + c.size.h;   // aplite has no Top: its zero row
    // aplite: fill the area under the contour with 1 px columns rather than a GPath.
    // gpath_draw_filled allocates a transient buffer that OOMs on aplite's ~2.7 KB
    // heap (gpath.c "Unable to allocate memory for GPath call"); graphics_fill_rect
    // is allocation-free and still dithers the fill colour, so the shade is identical.
    const int16_t x_lo = pts[0].x;
    const int16_t x_hi = pts[count - 1].x;
    for (int16_t x = x_lo; x <= x_hi; ++x) {
        const int16_t y = chart_contour_y_for_x(pts, count, x);
        if (y < plot_bottom) {
            chart_fill(r->ctx, x, y, 1, plot_bottom - y);
        }
    }
#else
    // Close the path on the zero row: under the axis standing; hanging, the row above
    // the plot (clipped, or the lower gap row under a top stripe band).
    pts[count]     = GPoint(chart_slot_tick_x(&r->geo, r->def->num_slots), zero);
    pts[count + 1] = GPoint(r->geo.anchor_x, zero);

#if defined(WW_LINE_CURVE)
    // The curve's columns (the line over the fill rides them: chart_render_line), then straight
    // down to the closing vertex, as the path would close it. Columns, not a GPath: a path
    // through the vertices would turn their corners sharp.
    chart_contour_columns(r, pts, count + 1, 1, pts[0].x, pts[count].x + 1, c.size.h,
                          a->fill_color, a->fill_color, 0);
#else
    GPath path = { .num_points = (uint32_t)(count + 2), .points = pts };
    gpath_draw_filled(r->ctx, &path);
#endif
#endif
}

#if defined(WW_LINE_STYLE) || defined(WW_RAIN_RADAR)
// One stripe cell shaded for its level (chart_stripe.h). Colour: an opaque
// background->colour tint with full-colour vertical lines that tighten with the
// level. B&W: a theme_bg() cell dithered with theme_fg() — on real B&W builds
// theme_is_bw() is constant-true, so the colour arm compiles out. Shared by the
// forecast's stripe line style and the radar's sky rows.
//
// A cell that draws (level > 0) paints its whole rect first — the tint, which is the
// background itself at level 1, or the B&W background — so it covers whatever lay
// under it: the forecast's night shading, which runs up through the top stripe band,
// shows only in the empty (level 0) cells and never through a sparse cell's gaps.
void chart_stripe_fill_cell(GContext *ctx, GRect cell, GColor color, int level) {
    if (level <= 0 || cell.size.w <= 0 || cell.size.h <= 0) return;
    if (theme_is_bw()) {
        graphics_context_set_fill_color(ctx, theme_bg());
        graphics_fill_rect(ctx, cell, 0, GCornerNone);
        graphics_context_set_stroke_color(ctx, theme_fg());
        for (int py = cell.origin.y; py < cell.origin.y + cell.size.h; ++py) {
            for (int px = cell.origin.x; px < cell.origin.x + cell.size.w; ++px) {
                if (chart_stripe_dither_on(level, px, py)) {
                    graphics_draw_pixel(ctx, GPoint(px, py));
                }
            }
        }
        return;
    }
#if defined(PBL_COLOR)
    graphics_context_set_fill_color(ctx, (GColor){ .argb =
        chart_stripe_blend(theme_bg().argb, color.argb, chart_stripe_tint_level(level)) });
    graphics_fill_rect(ctx, cell, 0, GCornerNone);
    if (level < CHART_STRIPE_LEVELS) {
        graphics_context_set_fill_color(ctx, color);
        for (int px = cell.origin.x; px < cell.origin.x + cell.size.w; ++px) {
            if (chart_stripe_line_on(level, px)) {
                chart_fill(ctx, px, cell.origin.y, 1, cell.size.h);
            }
        }
    }
#else
    (void)color;
#endif
}
#endif

#if defined(WW_LINE_STYLE)
// One cell per slot, a full pitch wide (tick to tick, so the band reads as one
// continuous strip under the bar columns), shaded by the value's level
// (chart_stripe_fill_cell).
static void chart_render_stripe(const ChartRender *r, const ChartStripeLayer *s) {
    const int   count = chart_clamp_count(r, s->count);
    const GRect c     = r->geo.content;
    const int   pitch = r->geo.slots.pitch;
    const int   y     = c.origin.y + s->y_offset;
    if (s->height <= 0) return;

    for (int i = 0; i < count; ++i) {
        chart_stripe_fill_cell(r->ctx,
            GRect(chart_slot_tick_x(&r->geo, i), y, pitch, s->height),
            s->color, chart_stripe_level(s->values[i], s->lo, s->hi));
    }
}
#endif

void chart_begin(ChartRender *r, GContext *ctx, const ChartDef *def, GRect outer) {
    // zero and dir are chart_layer's, set before each layer reads them.
    r->ctx   = ctx;
    r->def   = def;
    r->outer = outer;
    r->geo   = chart_geometry(def, outer);
}

void chart_layer(ChartRender *r, const ChartLayer *l) {
#if defined(WW_LINE_STYLE)
    // This layer's zero row and direction (chart_flip.h): standing on the content's
    // bottom, or hanging from its top. FRAME, AXIS and STRIPE ignore both.
    r->zero = CHART_FLIP_ZERO(r, l->from_top);
    r->dir  = CHART_FLIP_DIR(l->from_top);
#endif
    switch (l->type) {
        case CHART_LAYER_FRAME:
            graph_frame_draw(r->ctx, l->frame, r->outer);
            break;
        case CHART_LAYER_AXIS:
            chart_render_axis(r, &l->axis);
            break;
        case CHART_LAYER_BARS:
            chart_render_bars(r, &l->bars);
            break;
        case CHART_LAYER_LINE:
            chart_render_line(r, &l->line);
            break;
        case CHART_LAYER_AREA:
            chart_render_area(r, &l->area);
            break;
        case CHART_LAYER_HATCH:
            chart_render_hatch(r, &l->hatch);
            break;
        case CHART_LAYER_STRIPE:
#if defined(WW_LINE_STYLE)
            chart_render_stripe(r, &l->stripe);
#endif
            break;
    }
}
