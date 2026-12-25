#pragma once
// The forecast plot's vertical layout, the temperature-axis lines' margins and the hi/lo
// labels that name their extremes, beside the graph or (emery's left-axis options, THE NUMBERS
// ON THE GRAPH at the end) on it: pure, SDK-free, so the host suite can pin every rule
// (test/c/temp_axis_pad_test.c; the chart_flip.h pattern). forecast_layer.c is the one
// caller, and only off aplite: aplite is the frozen fork, it has no stripes, its insets are
// constants and its labels sit where they always did. The settings preview mirrors the rules
// (preview-axis.js, preview-forecast.js, draw-from.js forecastAnchors), pinned by
// test/page/forecast-graphs/config-temp-axis-pad.test.js.
//
// WHAT TAKES PART (owner, 2026-10-02). Only a series with at least one value above 0 in the
// window the graph draws takes part in the layout: the hours whose column starts on screen
// (temp_axis_drawn_entries; the phone sends 24, at most 19 fit on basalt and 23 on emery,
// whose 12 h and long spans fill the width and clip the rest; the scale and the labels cover
// the hours on screen there, forecast_layer.c fit_entries, forecast_span.h). On emery, but at
// the 24 h grid's 8 px, the hours whose bar starts on screen (forecast_span.h
// forecast_span_laid_out): an hour cut at its tick column shows nothing that could stand on an
// edge. One
// with nothing above 0 there draws nothing (a stripe's empty cell, a bar of 0, a metric line's
// wire byte 0: all draw nothing), and the plot lays out as if it were not there: a stripe
// gives up its band (no band, no gap; the plot grows into it) and a line, its marks, its fill
// or the rain bars anchor no edge. The moment one hour on screen has a value above 0 it counts
// again.
//
// THE MARGINS (owner, 2026-10-02). The temperature curve keeps a margin between its own
// highest and lowest point and each edge of the plot's content rows [T, B): the rows between
// the top stripe band (its gap included) and the bottom one (which hangs under the zero line),
// the whole graph above the hour axis without stripes. An edge that something stands on or
// hangs from is ANCHORED: the rain bars (Bars from: Bottom or Top), or an amount metric's
// line, marks or Main-metric fill (Draw from; standing = the bottom, hanging = the top). On an
// anchored edge the margin is at least an eighth of B - T, and from 64 rows on the larger
// (B - T)^2 / TEMP_AXIS_PAD_SQ_DIV, so a tall graph keeps light bars clear of the temperature
// line and only heavy ones reach into it, and the taller the graph, the larger its share; a
// plot under 64 rows keeps its 7 px inset, which an eighth of it does not exceed. An edge
// nothing is anchored on keeps the inset exactly, the top under a top stripe band too: the
// curve keeps the same 7 px under the band's 2 px gap as over the bottom edge (owner,
// 2026-10-02: "it needs to be more, minimum how it is at the bottom.. it's too cramped
// otherwise"; until then the top dropped its inset under a band). The bars' scale and the
// metric lines' mapping (inset 0) do not change. On emery, a graph whose grid lines print their
// numbers can take wider margins where none prints on the curve's own fit (temp_grid.h THE ONE
// NUMBER, temp_grid_margins); every other graph keeps these.
//
// THE SCALE (owner, 2026-10-04: "always fit all lines"). The lines sharing the curve's inset
// (feels-like and dew point: every series whose phone-sent inset_y is not 0) share its scale
// too. The phone sends the three on one joint band, the lowest and highest value of all three
// as bytes 0..250 (forecast-series.js), and the watch fits ALL of them to the margins: the
// lowest and highest byte of the temperature and of every present line with an inset (its
// byte 0, a missing reading, left out), over every hour sent (the window the hi/lo labels
// name), land on the margin rows, and every value of the three lies on the same straight line
// through them, so a degree is the same height on all three. A feels-like peak above the
// day's temperature takes the top margin row and the temperature curve sits below it; a dew
// point trough below the day's low takes the bottom one. No line ever reaches past a margin,
// so none is held at the plot's edge (temp_axis_rows keeps its hold as a safety net only).
// Lines inside the temperature's own range leave the fit exactly the temperature's. Until
// then (owner, 2026-10-02: "feels like and dew may do that") only the temperature was fitted
// and the lines ran on into its margins, held flat along the plot's edge past them.
#include <stdbool.h>
#include <stdint.h>

#include "c/appendix/status_metrics.h"

// The curve: an anchored edge's margin is the plot height squared over this, so its share of
// the plot is plot_h / TEMP_AXIS_PAD_SQ_DIV and grows with the graph: an eighth at 64 rows, a
// quarter at 128 (basalt's no-calendar view, 77 rows: 11 px; emery's, 91 rows: 16 px). The
// flat eighth that came before is its floor, so the curve only ever adds room: below
// TEMP_AXIS_PAD_SQ_DIV / 8 = 64 rows, where the curve's share is smaller, the margin is the
// eighth, as before (never more than the 7 px inset there, so the calendar views keep their
// 7, under a top stripe band too). The owner's first pick was a flat quarter, then "much
// less" made it a flat eighth; "with more space in larger graphs, the padding to top and
// bottom can be larger than the 1/8" (2026-10-02) made it this curve over that eighth. The
// one knob he tunes: a larger divisor, smaller margins in the tall graphs (the curve then
// passes the eighth further up); the eighth floor stays. The two margins would meet at
// TEMP_AXIS_PAD_SQ_DIV / 2 = 256 rows (half the plot each), past emery's 228-row screen.
#define TEMP_AXIS_PAD_SQ_DIV 512

// The anchored edges, as a mask: one bit per edge something is drawn from.
// TEMP_AXIS_ANCHOR(from_top) is the bit of the edge a bool from_top names: BOTTOM + 1 is
// TOP. Arithmetic, not `from_top ? TOP : BOTTOM`, which costs forecast_update_proc 4 B.
#define TEMP_AXIS_ANCHOR_BOTTOM 0x01
#define TEMP_AXIS_ANCHOR_TOP    0x02
#define TEMP_AXIS_ANCHOR(from_top) (TEMP_AXIS_ANCHOR_BOTTOM + (int)(bool)(from_top))

// The stripe bands' geometry, derived from the plot height rather than the platform: a stripe
// is about a twelfth of the graph above the hour axis, 3..6 px, so it keeps its proportion in
// every band height. Stripes sharing an edge stack with FORECAST_STRIPE_GAP between them; the
// top band keeps FORECAST_TOP_BAND_GAP clear rows under its last stripe, the bottom band one
// row over the hour axis (the axis row itself, which keeps the ticks).
#define FORECAST_STRIPE_H(plot_h) \
    ((plot_h) / 12 < 3 ? 3 : ((plot_h) / 12 > 6 ? 6 : (plot_h) / 12))
#define FORECAST_STRIPE_GAP 1
#define FORECAST_TOP_BAND_GAP 2
#define FORECAST_BOTTOM_BAND_GAP 1

// The rows one edge's band takes for `stripes` stripes drawing something: none without one.
static inline int forecast_stripe_band(int stripes, int stripe_h, int gap) {
    return stripes ? stripes * stripe_h + (stripes - 1) * FORECAST_STRIPE_GAP + gap : 0;
}

// The drawn window: how many of the n entries the graph draws. Entry i's column starts
// i * pitch px into the `visible_w` px right of the label strip, so it counts while that is
// on screen, a partly visible cell too; the hours past the screen's edge never do. (A line's
// slope towards the first hidden hour shows on at most pitch - 1 columns; that hour does not
// count.) visible_w > 0, pitch > 0: unsigned division, no sign fix-up.
static inline int temp_axis_drawn_entries(int n, int visible_w, int pitch) {
    const int shown = (int)((unsigned)(visible_w + pitch - 1) / (unsigned)pitch);
    return shown < n ? shown : n;
}

// The one scan: whether any of a series' values[0..n) (the drawn window,
// temp_axis_drawn_entries) is above 0.
static inline bool temp_axis_any_above_zero(const int16_t *values, int n) {
    while (n-- > 0) {
        if (*values++ > 0) { return true; }
    }
    return false;
}

// The plot's edges for one redraw: the stripes taking a band on each edge, and the anchored
// edges (TEMP_AXIS_ANCHOR_* bits). Start from all zero.
typedef struct {
    int top_stripes, bottom_stripes, anchors;
} TempAxisEdges;

// One configured series' part in the edges, off one scan of its drawn window: a stripe takes
// a band on its edge, a line, marks, fill or the rain bars anchor the edge they are drawn from
// (`from_top`) unless the line floats (pressure, feels-like, dew point: no zero to stand on).
// A series with nothing above 0 takes no part. Returns false only for such a stripe: it is not
// drawn, so the caller drops it and the rest of its edge's stripes close up.
static inline bool temp_axis_edges_add(TempAxisEdges *e, const int16_t *values, int n,
                                       bool stripe, bool floating, bool from_top) {
    if (!temp_axis_any_above_zero(values, n)) { return !stripe; }
    if (stripe) {
        if (from_top) { ++e->top_stripes; } else { ++e->bottom_stripes; }
    } else if (!floating) {
        e->anchors |= TEMP_AXIS_ANCHOR(from_top);
    }
    return true;
}

// The stripe bands of a graph whose hour axis is on row `axis_y`. The plot takes the rows
// between them: its first row is `top_band`, its zero line `stripe_band` rows over the hour axis.
//
// Bottom stripes live BELOW the plot's zero line, in a band of their own between it and the hour
// axis, so bars, fills and lines can never paint over them. The first hangs flush under the zero
// line, further ones stack below it with a 1 px gap between stripes, and the old axis row stays
// free for the ticks. The plot's baseline lifts by the band.
//
// Top stripes get a band of their own ABOVE the plot, as bottom stripes get one below it: stacked
// from the top edge with a 1 px gap between them, and a 2 px gap under the last so even a full
// rain bar never touches them. The plot starts below the band, so no fill, bar or line maps into
// it, and every line maps its values as if the graph began there: a UV 11 or a full rain bar ends
// just under the stripes, the temperature axis's highest value (the air's or a feels-like peak's)
// its margin below them.
typedef struct {
    int stripe_h, top_band, stripe_band;
} ForecastBands;

static inline ForecastBands forecast_stripe_bands(TempAxisEdges e, int axis_y) {
    const int stripe_h = FORECAST_STRIPE_H(axis_y);
    return (ForecastBands){
        .stripe_h    = stripe_h,
        .top_band    = forecast_stripe_band(e.top_stripes, stripe_h, FORECAST_TOP_BAND_GAP),
        .stripe_band = forecast_stripe_band(e.bottom_stripes, stripe_h,
                                            FORECAST_BOTTOM_BAND_GAP) };
}

// The temperature curve's margin at one edge: `today` (its inset), or, on an anchored edge,
// the share of the plot's content height `plot_h` (0 .. the screen's height) where that is
// more: an eighth of it, or from the knee on (64 rows) its square over
// TEMP_AXIS_PAD_SQ_DIV, which is then at least the eighth. One multiply
// does both: plot_h * MAX(plot_h, knee) / TEMP_AXIS_PAD_SQ_DIV is plot_h / 8 below the knee
// and the square from it on (integer floors alike). So an anchored margin is never less than
// the flat eighth's, whatever `today` and `plot_h`. The product is taken in 32 bits: emery's
// tallest plots pass 181 rows, whose square no longer fits an int16; unsigned, so the
// power-of-two divisor is a shift with no sign fix-up.
static inline int temp_axis_margin(int today, bool anchored, int plot_h) {
    const unsigned rows = (unsigned)plot_h;
    const unsigned knee = TEMP_AXIS_PAD_SQ_DIV / 8;   // where the curve passes the eighth
    const int share = (int)(rows * (rows > knee ? rows : knee) / TEMP_AXIS_PAD_SQ_DIV);
    return (anchored && share > today) ? share : today;
}

// Both margins, for a curve inset by `inset` in a plot `plot_h` content rows tall, with the
// edges `anchors`. The same rule on both edges, whatever stripe band the plot sits under.
typedef struct { int16_t top, bottom; } TempMargin;
static inline TempMargin temp_axis_margins(int inset, int plot_h, int anchors) {
    return (TempMargin){
        .top    = (int16_t)temp_axis_margin(inset, anchors & TEMP_AXIS_ANCHOR_TOP, plot_h),
        .bottom = (int16_t)temp_axis_margin(inset, anchors & TEMP_AXIS_ANCHOR_BOTTOM, plot_h) };
}

// The rows the curve keeps between its margins at least, where they give up rows on emery's
// short graphs (SHORT GRAPHS, below) and where the grid lines' numbers' margins apply (temp_grid.h
// THE ONE NUMBER). Outside the emery guard: temp_grid.h compiles on every platform.
#define TEMP_AXIS_CURVE_MIN 6

// Whether the margins m leave the curve TEMP_AXIS_CURVE_MIN rows of a plot `plot_h` content rows
// tall.
static inline bool temp_axis_curve_keeps_rows(TempMargin m, int plot_h) {
    return plot_h - m.top - m.bottom >= TEMP_AXIS_CURVE_MIN;
}

#if defined(PBL_PLATFORM_EMERY)
// emery: SHORT GRAPHS (the owner, 12 Dec, on a stacked Daily summary the screen editor found too
// tall: "The forecast can't just get smaller?"; docs/adr/0015, its 2026-12-12 amendment). A
// forecast graph that fills its screen shrinks to 2 rows, 40 px (layout.c, view-cycle.js): 20
// rows over its hour axis, whose curve keeps its 7 px margins and TEMP_AXIS_CURVE_MIN rows between
// them. What has no room there gives way, and nothing else moves:
//   - A stripe band takes its rows whatever the graph's height, so under one a plot can be
//     shorter than both margins and the curve: the margins give up rows (temp_axis_margins_short)
//     until the curve has TEMP_AXIS_CURVE_MIN rows, or the whole plot, so it never turns over.
//   - On axis, the lo label is left out where its ink would touch the hi label's
//     (temp_labels_lo_shown): the hi label keeps its place on row 7.
//   - On graph, no number shows on a plot too short for its ink (temp_labels_area_fits).
//   - The grid lines and their numbers show what fits (temp_grid.h THE ONE NUMBER, whose margins
//     leave the curve these rows too), the night shading keeps its stride (hatch.h), the hour
//     labels and weekdays their rows.
// No graph of 3 rows (60 px) or more meets the first or the third: its shortest plot, four
// stripes, leaves the curve 9 rows and a number 21. The second only where the two labels touch.

// emery: the margins m of a plot `plot_h` content rows tall, giving up rows where the plot is
// shorter than both and TEMP_AXIS_CURVE_MIN (SHORT GRAPHS): the rows left to them shared as they
// share theirs, equal ones alike, the odd row the bottom's; 0 both where the plot has no more.
static inline TempMargin temp_axis_margins_short(TempMargin m, int plot_h) {
    const int sum = m.top + m.bottom;
    if (temp_axis_curve_keeps_rows(m, plot_h) || sum <= 0) { return m; }
    const int keep = plot_h - TEMP_AXIS_CURVE_MIN, both = keep > 0 ? keep : 0;
    const int top = (int)((unsigned)(both * m.top) / (unsigned)sum);
    return (TempMargin){ .top = (int16_t)top, .bottom = (int16_t)(both - top) };
}
#endif

// The lowest and highest of values[0..n) (n >= 1): the one scan the labels take over the
// curve's rows (and temp_axis_fit over the temperature's bytes alone).
typedef struct { int lo, hi; } TempAxisRange;
static inline TempAxisRange temp_axis_range(const int16_t *values, int n) {
    TempAxisRange r = { values[0], values[0] };
    while (--n > 0) {
        const int v = *++values;
        if (v < r.lo) { r.lo = v; }
        if (v > r.hi) { r.hi = v; }
    }
    return r;
}

// The range no byte has widened yet, for the wire's bytes (0..255, never below 0): the first
// byte widened in becomes both ends. Cheaper than seeding with a first byte: 4 B of the fit.
#define TEMP_AXIS_RANGE_NONE { 255, 0 }

// *r widened to cover values[0..n) too: the joint range the fit takes (THE SCALE), from
// TEMP_AXIS_RANGE_NONE through the temperature's bytes and every present line's with an
// inset. `gaps` as temp_axis_rows': a floating line's byte 0 is a missing reading and widens
// nothing. The bytes are never below 0, so `v >= gaps` is "a reading" (any byte without
// gaps, 1.. with them) in one compare where `!gaps || v > 0` takes two (16 B of the fit).
static inline void temp_axis_range_widen(TempAxisRange *r, const int16_t *values, int n,
                                         bool gaps) {
    for (; n > 0; --n, ++values) {
        const int v = *values;
        if (v >= (int)gaps) {
            if (v < r->lo) { r->lo = v; }
            if (v > r->hi) { r->hi = v; }
        }
    }
}

#if defined(PBL_PLATFORM_EMERY)
// emery: byte b of a temperature-axis line read back to whole degrees, on the straight line
// through the global extremes g (every hour sent) and the phone's TEMP_MIN / TEMP_MAX (lo,
// hi), rounded half up; the ends exact. The 12 h and long grids name the hours on screen
// with it (forecast_numbers.h forecast_numbers_relabel). The phone encodes b = round((t -
// Jlo) * 250 / S) on the joint band S (forecast-series.js tempTrendToBytes), so the read is
// exact for the air alone at any span up to 250 and for a joint band up to about 127 degrees,
// +-1 beyond (test/c/temp_axis_pad_test.c). b lies in [g.lo, g.hi], so no sign fix-up.
static inline int temp_axis_byte_temp(int b, TempAxisRange g, int lo, int hi) {
    if (b >= g.hi) { return hi; }
    if (b <= g.lo) { return lo; }
    const int span = g.hi - g.lo;
    return lo + (int)((unsigned)(2 * (b - g.lo) * (hi - lo) + span) / (unsigned)(2 * span));
}
#endif

// The fit for one redraw (THE SCALE): the joint range's lowest byte `r.lo` lands on the bottom
// margin's row, its highest `r.hi` on the top margin's, and every byte lies on the straight
// line through the two: row = off + byte * d / span, inside the plot's content rows
// [1, rows]. Rows count out from the plot's zero row as chart_flip.h counts (1 = the content
// row next to it, `plot_h` = the far one). d is the rows from the lowest to the highest
// (plot_h less both margins); off puts the lowest byte on m.bottom. Exact at both ends
// whatever the remainders: (lo + span) * d / span is lo * d / span + d. A flat range gives no
// span, and the whole byte range stands in (0 .. full_scale, the wire's 250): the joint band
// on the margin rows, which keeps a flat curve on its byte (125: mid-plot, as the phone sends
// a flat band).
typedef struct { int off, d, span, rows; } TempAxisFit;
static inline TempAxisFit temp_axis_fit_range(TempAxisRange r, TempMargin m, int plot_h,
                                              int full_scale) {
    if (r.hi == r.lo) { r.lo = 0; r.hi = full_scale; }
    const int d = plot_h - m.top - m.bottom;
    return (TempAxisFit){ .off = m.bottom - r.lo * d / (r.hi - r.lo), .d = d,
                          .span = r.hi - r.lo, .rows = plot_h };
}

// The fit off the temperature's bytes temps[0..n) (n >= 1) alone: the joint range with no
// line widening it, the fit the lines inside the temperature's range leave unchanged.
static inline TempAxisFit temp_axis_fit(const int16_t *temps, int n, TempMargin m, int plot_h,
                                        int full_scale) {
    return temp_axis_fit_range(temp_axis_range(temps, n), m, plot_h, full_scale);
}

// A whole series in place, values[0..n): each byte becomes its row on the fit, which the
// chart then maps 1:1 (lo 0, hi the plot's rows, no insets). Both products stay far inside an
// int (250 * emery's 228 rows). Every byte of a series the fit's range covers lands between
// the margin rows; the hold to the content rows [1, rows] (rows >= 1) is a safety net for one
// it does not, two plain ifs (8 B of the fit under the nested ternary). `gaps`: the series'
// byte 0 is a missing reading (a floating line: feels-like, dew point) and stays 0, which the
// chart draws as nothing; the temperature's byte 0 is data (the one compare as
// temp_axis_range_widen's).
static inline void temp_axis_rows(int16_t *values, int n, TempAxisFit f, bool gaps) {
    for (; n > 0; --n, ++values) {
        if (*values >= (int)gaps) {
            int h = f.off + *values * f.d / f.span;
            if (h < 1) { h = 1; }
            if (h > f.rows) { h = f.rows; }
            *values = (int16_t)h;
        }
    }
}

// COLOR BY TEMPERATURE (GitHub issue #167). The rows over the plot's zero row under which the
// temperature is below `limit` °F: where the curve changes color (chart.h ChartLineSteps), at
// TEMP_AXIS_FREEZING_F and TEMP_AXIS_HOT_F. `air` are the bytes of the curve's lowest and
// highest temperature, `lo` and `hi` °F, and `f` its fit, so the row is the one a value of exactly
// `limit` lands on: the 0° and 30° grid lines' (temp_grid.h THE SCALE). Held to 0 (nothing of the
// curve is lower) and TEMP_AXIS_ALL_UNDER (all of it is, whatever the plot's height): emery's fit
// covers only the hours on screen, whose rows can all lie on one side of it.
#define TEMP_AXIS_FREEZING_F 32
#define TEMP_AXIS_HOT_F      86
#define TEMP_AXIS_ALL_UNDER  255
static inline int temp_axis_under_h(TempAxisFit f, TempAxisRange air, int lo, int hi, int limit) {
    if (lo >= limit) { return 0; }
    if (hi < limit) { return TEMP_AXIS_ALL_UNDER; }
    const int degrees = hi - lo;   // at least 1: lo < limit <= hi
    const int h = f.off + (air.lo * degrees + (limit - lo) * (air.hi - air.lo))
                          * f.d / (degrees * f.span);
    if (h < 0) { return 0; }
    return h < TEMP_AXIS_ALL_UNDER ? h : TEMP_AXIS_ALL_UNDER;
}

// THE LABELS (owner, 2026-10-02). The hi/lo temperature labels left of the graph line up with
// the temperature curve's highest and lowest rows when there is space: each label's INK (its
// digit cap, status_metrics.h) is centred on its row. Each label only ever moves inward from
// today's place (the hi label down, the lo label up), so it stays inside the strip; and the
// two keep at least TEMP_LABEL_MIN_INK_GAP blank rows between their ink. When they cannot
// (a small graph, a crowded strip, a flat temperature curve) both keep today's place. On an
// edge that is not anchored and has no stripe band, the curve reaches today's inset row
// there, which lies outward of today's label ink centre (rows 7 against 9, basalt; 7 against
// 14, emery), so that label stays put while the temperature's own extreme lands on the margin
// row (THE SCALE). The curve stops short of that row only where a feels-like peak or a dew
// point trough beyond the temperature takes it (the label follows the curve in once the
// curve passes its ink centre) or where the temperature is flat (both labels keep today's
// place, above). Under a top stripe band the curve's top is its inset row below the band's
// foot, while the hi label stays fixed to the top of the graph: on basalt that row lies below
// the label's ink centre under any band (one stripe in the default view: 6 + 7 = 13 against
// 9), so the label follows the curve down even with nothing anchored; on emery one stripe's
// row in the calendar views does not (13 and 14 against 14), the no-calendar view's (15) and
// two stripes' do.
//
// Today's minimum: the smallest gap the labels leave in any preset's view, emery's 68 px band
// (fullCal, compactDense) at GOTHIC_24 (forecast_layer.c draw_left_axis). basalt's tightest,
// the 51 px fullCal band, leaves 13 at GOTHIC_18; the default compactCal views leave 27
// (basalt) and 25 (emery, GOTHIC_24).
#define TEMP_LABEL_MIN_INK_GAP 11

// In: *hi_y / *lo_y are today's box tops, h the boxes' content height (both labels are
// measured in the one label font), curve_top / curve_bottom the curve's highest and lowest
// rows. Out: the aligned box tops, or today's unchanged.
static inline void temp_labels_align(int *hi_y, int *lo_y, int h,
                                     int curve_top, int curve_bottom) {
    const int cap = status_cap_h(h);
    // Box top to the ink's centre row: the cap seats on the box bottom (status_metrics.h),
    // so its rows are h - cap .. h - 1, centred on h - (cap + 1) / 2 (the lower of the two
    // middle rows for an even cap). cap > 0: unsigned halving, no sign fix-up.
    const int centre = h - (int)((unsigned)(cap + 1) / 2);
    int hi = curve_top - centre;
    int lo = curve_bottom - centre;
    if (hi < *hi_y) { hi = *hi_y; }   // never above today's hi label
    if (lo > *lo_y) { lo = *lo_y; }   // never below today's lo label
    // The blank rows between the hi label's last ink row and the lo label's first are
    // lo - hi - cap: both caps are `cap` rows, seated alike.
    if (lo - hi - cap >= TEMP_LABEL_MIN_INK_GAP) {
        *hi_y = hi;
        *lo_y = lo;
    }
}

// The same, against the curve as its layer draws it: rows[0..n) (n >= 1) are the
// temperature's values after temp_axis_rows, rows out from the plot's zero row, screen row
// `zero_y`, so its highest and lowest screen rows are zero_y less its largest and smallest.
static inline void temp_labels_align_to_curve(int *hi_y, int *lo_y, int h,
                                              const int16_t *rows, int n, int zero_y) {
    const TempAxisRange r = temp_axis_range(rows, n);
    temp_labels_align(hi_y, lo_y, h, zero_y - r.hi, zero_y - r.lo);
}

#if defined(PBL_PLATFORM_EMERY)
// emery: whether the lo label is drawn, its box top lo_y under the hi label's hi_y (both h rows
// tall, as aligned): while a clear row stands between their ink (SHORT GRAPHS). Else it is left
// out, as the lo number On graph is where the two cannot part (temp_labels_part).
#define TEMP_LABEL_AXIS_GAP 1
static inline bool temp_labels_lo_shown(int hi_y, int lo_y, int h) {
    return lo_y - hi_y - status_cap_h(h) >= TEMP_LABEL_AXIS_GAP;
}
#endif

// THE NUMBERS ON THE GRAPH (owner, 2026-10-09; emery only: config.h GRAPH_OPT_*). The
// left axis's options can take the hi/lo numbers off the label strip: "On graph" puts the hi
// number under the point it names and the lo number over its point, "Off" draws none, and
// either way the left axis goes: no strip, no axis line, and the plot starts at the screen's
// left edge (forecast_layer.c plot_place).
// The point is the temperature curve's highest and lowest vertex or, with "High and low from all
// lines" (GRAPH_OPT_SCALE_NUMS), the highest and lowest of every line on the
// temperature's scale (THE SCALE: the feels-like and dew point lines too), over every hour
// sent, as the numbers' values are. A number's ink is centred on its point's columns, held
// inside the plot, and keeps clear of its point's line (owner, 2026-10-10: "not touching the
// line"): the hi number's ink starts TEMP_LABEL_POINT_GAP rows under the lowest row that line
// takes over the number's columns and its ring's, the lo number's ends that far over the
// highest. Its rows are held inside the plot's content rows, so it never reaches a stripe
// band, the zero line or the hour labels; where they end first, it touches the line ("if not
// they can touch the line"). Two numbers that would touch stack: the lo number under the hi
// one, else the hi one lifted over it, else the lo number is left out. The curve's margins and
// scale do not change (the owner's tight margins, above): the numbers' 1 px outline in the
// background colour, which On graph always draws (no option: the owner's "implied by the axis
// number settings"), keeps them readable where they cover another line. The settings preview
// mirrors these rules (preview-axis.js numberCentred / numberClear / numbersPart).

// The extremes' rows and hours: a row strictly above `hi` or strictly below `lo` replaces it,
// so the series widened first (the temperature) and its earliest hour win a tie.
typedef struct { int hi, hi_i, lo, lo_i; } TempAxisExtremes;
#define TEMP_AXIS_EXTREMES_NONE { -1, 0, 0x7FFF, 0 }

// One series' rows (after temp_axis_rows) widen *e. `gaps` as temp_axis_rows': a floating
// line's 0 is a missing reading, no point. Returns the ends this series took: bit 0 the hi
// end, bit 1 the lo end.
static inline int temp_axis_extremes_widen(TempAxisExtremes *e, const int16_t *rows, int n,
                                           bool gaps) {
    int took = 0;
    for (int i = 0; i < n; ++i) {
        const int v = rows[i];
        if (v < (int)gaps) { continue; }
        if (v > e->hi) { e->hi = v; e->hi_i = i; took |= 1; }
        if (v < e->lo) { e->lo = v; e->lo_i = i; took |= 2; }
    }
    return took;
}

// Rows from a line's ink to its number's ink (the outline takes the one next to the number,
// one stays clear), and rows between two numbers' ink (an outline row each and one clear row).
#define TEMP_LABEL_POINT_GAP 2
#define TEMP_LABEL_PART_GAP 3

// Where a number's ink may go, inclusive screen columns and rows: the plot's left edge to the
// screen's right edge, between the stripe bands, shrunk by the outline on every side.
typedef struct { int left, right, top, bottom; } TempLabelArea;

// A number's box: its top-left. Its ink starts at column x, and its cap sits on the box's
// bottom rows (status_metrics.h): rows y + h - cap .. y + h - 1 for a box h rows tall.
typedef struct { int x, y; } TempLabelBox;

// Whether a number h rows tall (its box) has the rows of its ink in the area: else none shows
// (SHORT GRAPHS), where temp_label_clear_y would hold it over the area's top.
static inline bool temp_labels_area_fits(TempLabelArea a, int h) {
    return a.bottom - a.top + 1 >= status_cap_h(h);
}

// One column of a straight stretch of line widens [*top, *bot]: the stretch starts on row ya
// and falls dy rows over dx columns (dx > 0); column dc of it lies between the two whole rows
// round ya + dy * dc / dx, which a drawn line rounds to one of.
static inline void temp_line_rows_at(int ya, int dy, int dx, int dc, int *top, int *bot) {
    const int num = dy * dc;
    int lo = ya + num / dx, hi = lo;
    if (num % dx) {
        if (num > 0) { hi += 1; } else { lo -= 1; }
    }
    if (lo < *top) { *top = lo; }
    if (hi > *bot) { *bot = hi; }
}

// The rows the stretch of line from (xa, ya) to (xb, yb) (xa < xb, its centre) takes over the
// columns it shares with [l, r] widen [*top, *bot]; none shared, none. Straight, so its
// highest and lowest rows over those columns lie on their first and last.
static inline void temp_line_rows(int xa, int ya, int xb, int yb, int l, int r,
                                  int *top, int *bot) {
    const int c0 = (xa > l) ? xa : l, c1 = (xb < r) ? xb : r;
    if (c0 > c1) { return; }
    temp_line_rows_at(ya, yb - ya, xb - xa, c0 - xa, top, bot);
    temp_line_rows_at(ya, yb - ya, xb - xa, c1 - xa, top, bot);
}

// A number `w` columns wide centred on its point's ink columns x0..x1, held inside the area's
// columns: its ink's first column.
static inline int temp_label_centred_x(int x0, int x1, int w, TempLabelArea a) {
    int x = x0 + (x1 - x0 + 1 - w) / 2;
    if (x + w - 1 > a.right) { x = a.right - w + 1; }
    if (x < a.left) { x = a.left; }
    return x;
}

// A number in a box `h` rows tall (the label font's content height) under its line (`under`,
// the hi number) or over it (the lo one): `reach` is the line's lowest (under) or highest
// (over) ink row over the number's columns and its ring's. Its ink starts
// TEMP_LABEL_POINT_GAP rows clear of it, held inside the area's rows, where it may then
// touch the line (the owner's "only if there is space"). The box's top row.
static inline int temp_label_clear_y(int reach, bool under, int h, TempLabelArea a) {
    const int cap = status_cap_h(h);
    int y = under ? reach + 1 + TEMP_LABEL_POINT_GAP - (h - cap)   // ink top under the line
                  : reach - 1 - TEMP_LABEL_POINT_GAP - (h - 1);    // ink bottom over it
    if (y + h - cap < a.top) { y = a.top - (h - cap); }
    if (y + h - 1 > a.bottom) { y = a.bottom - (h - 1); }
    return y;
}

// The two numbers apart (both `h` rows tall): untouched when their ink, grown by
// TEMP_LABEL_PART_GAP, does not meet; else the lo number right under the hi one; else (no rows
// left under it) the lo number held on the area's last rows and the hi one right over it.
// Returns false when even that does not fit: the lo number is then not drawn, and the hi
// number keeps the place temp_label_clear_y gave it, inside the area (the lift is only taken
// when the lifted ink still starts on the area's first row or below).
static inline bool temp_labels_part(TempLabelBox *hi, int w_hi, TempLabelBox *lo, int w_lo,
                                    int h, TempLabelArea a) {
    const int cap = status_cap_h(h);
    if (lo->x > hi->x + w_hi - 1 + TEMP_LABEL_PART_GAP
        || hi->x > lo->x + w_lo - 1 + TEMP_LABEL_PART_GAP
        || lo->y > hi->y + cap - 1 + TEMP_LABEL_PART_GAP
        || hi->y > lo->y + cap - 1 + TEMP_LABEL_PART_GAP) {
        return true;
    }
    lo->y = hi->y + cap + TEMP_LABEL_PART_GAP;          // the lo ink right under the hi ink
    if (lo->y + h - 1 <= a.bottom) { return true; }
    lo->y = a.bottom - (h - 1);                          // held on the last rows...
    const int lifted = lo->y - cap - TEMP_LABEL_PART_GAP;   // ...the hi ink right over it
    if (lifted + h - cap < a.top) { return false; }      // no room: the hi number stays put
    hi->y = lifted;
    return true;
}

