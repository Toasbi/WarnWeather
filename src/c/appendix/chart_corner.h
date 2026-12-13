#pragma once
// Every line's rounded corners, the forecast's and the Health graph's heart rate (WW_LINE_CURVE:
// Pebble 2, Pebble 2 Duo and Pebble Time 2; wscript) — pure, SDK-free, so the host suite pins them
// (test/c/chart_corner_test.c; the chart_runs.h / chart_flip.h pattern), and the settings page's
// pictures draw the same corners (src/pkjs/forecast-graphs/domain/chart-curve.js, held to this
// header by scripts/check-chart-corner-lockstep.js over test/c/chart_corner_dump.c). chart.c draws
// every curved line, the area under it and that area's night re-shade with them, column by column
// (chart_curve_y_for_x), so a line rides the very rows its fill fills.
//
// THE CORNERS. One rule for every line: straight pieces from vertex to vertex, and at each vertex a
// rounded corner, as a button rounds its own. CHART_CORNER_R px before the vertex the line leaves
// the piece it is on, and CHART_CORNER_R px after it, it joins the next, along a quadratic Bezier
// with the vertex as its control point:
//     B(t) = V - (1 - t)^2 a0 + t^2 a1,   t from 0 to 1,
// a0 the arm back along the piece before (from the corner's start to V), a1 the arm on along the
// piece after (from V to the corner's end). Both arms are r long: CHART_CORNER_R, or half the
// shorter piece where that is less, so the two corners of a short piece meet at its middle at
// most. Where the line runs on straight, a0 and a1 point one way and the corner is straight too.
//
// INSIDE THE POINT. B(t) never leaves the triangle of its ends and V: a corner never runs past a
// peak or a trough, nor below a zero row; it cuts inside them, and eats a little into a plateau. A
// peak whose arms rise p rows and fall q drops pq / (p + q) rows: half the arm's rise where both
// match, at most r / 2 (a spike), nothing where one side is flat. A peak a whole piece flat keeps
// its row between its two corners.
//
// THE NEIGHBOURS. Every vertex of a layer takes its corner from the vertices beside it, as the
// area under a line reads its samples: a JOIN line's zero, and a floating line's missing reading
// on the zero row too, so a line rides the fill under it to its last reading. A run's breaks only
// stop the stroke (chart_runs.h). A sentinel (CHART_ABSENT: the HR line's hour without a reading,
// or off its scale) is no vertex, and has no fill under it: the end of a run beside one takes no
// corner there. A layer's first and last vertices take none, but where a layer
// is drawn in two parts (emery: a days graph's past and present temperature, forecast_layer.c)
// each takes its end's corner from the sample past it (CHART_CURVE_BEFORE / CHART_CURVE_AFTER), so
// the two parts meet on one corner.
//
// THE NUMBERS. A piece's length is an integer square root, in 1/16 px; the arms along x in
// 1/CHART_CORNER_XQ px, the rows and t in 1/CHART_CORNER_Q. A column's t comes from its x by the
// corner's x(t), a quadratic too, solved in the form that never divides by the arms' difference;
// its row from t. Each division truncates; the caller rounds to the nearest row.
#include <stdint.h>

#define CHART_CORNER_Q 256       // rows, and t: 1/256
#define CHART_CORNER_XQ 4096     // the arms along x: 1/4096 px
// The corners' size: px back along each piece from the vertex (a compile-time constant).
#ifndef CHART_CORNER_R
#define CHART_CORNER_R 3
#endif
// A column outside every corner (chart_corner_yq): its row is the straight piece's.
#define CHART_CORNER_NONE INT32_MIN

// A LINE layer's curve byte (chart.h ChartLineLayer.curve): 0 draws straight segments.
#define CHART_CURVE_ON     1   // rounded corners at the vertices
#define CHART_CURVE_BEFORE 2   // values[-1] is the sample before the first vertex (emery)
#define CHART_CURVE_AFTER  4   // values[count] is the sample after the last vertex (emery)
// No sample past a line's end: the vertex there takes no corner.
#define CHART_CURVE_NO_END INT16_MIN

/** The integer square root of n, rounded down. */
static inline uint32_t chart_corner_isqrt(uint32_t n) {
    uint32_t root = 0;
    for (uint32_t bit = 1u << 30; bit != 0; bit >>= 2) {
        if (n >= root + bit) {
            n -= root + bit;
            root = (root >> 1) + bit;
        } else {
            root >>= 1;
        }
    }
    return root;
}

/** The length of a piece dx by dy px, in 1/16 px (exact to the 1/16 below; |dx|, |dy| < 2896). */
static inline int32_t chart_corner_len16(int32_t dx, int32_t dy) {
    return (int32_t)chart_corner_isqrt((uint32_t)(dx * dx + dy * dy) << 8);
}

/**
 * The corner at a vertex between a piece that reaches it rising dy0 rows and a piece that leaves
 * it rising dy1, both `dx` px wide (every chart's slots are one pitch: chart.h chart_slot_tick_x):
 * column u px from the vertex, its row from the vertex's, in 1/CHART_CORNER_Q rows;
 * CHART_CORNER_NONE where the column lies outside the corner, so the straight piece holds it.
 */
static inline int32_t chart_corner_yq(int dx, int dy0, int dy1, int u) {
    const int32_t l0 = chart_corner_len16(dx, dy0), l1 = chart_corner_len16(dx, dy1);
    // The arms' length, 1/16 px: CHART_CORNER_R, or half the shorter piece. Then each arm's share
    // of its piece, in 1/65536.
    int32_t r = l0 < l1 ? l0 : l1;
    if (r > 32 * CHART_CORNER_R) { r = 32 * CHART_CORNER_R; }
    r >>= 1;
    const int32_t f0 = r * 65536 / l0, f1 = r * 65536 / l1;
    // The arms along x, 1/CHART_CORNER_XQ px: a steep piece's arm spans a sliver of a column,
    // which a coarser unit would cut by a good part, and t's root would carry that into the rows.
    const int32_t ax0 = dx * f0 >> 4, ax1 = dx * f1 >> 4;
    const int32_t x = u * CHART_CORNER_XQ;
    if (x < -ax0 || x > ax1) {
        return CHART_CORNER_NONE;
    }
    // x(t) = -(1 - t)^2 ax0 + t^2 ax1 = x, solved for t:
    //     t = (ax0 + x) / (ax0 + sqrt(ax0^2 + (ax1 - ax0)(ax0 + x))),
    // 0 at the corner's start and 1 at its end; the root's argument is never below ax0^2 or ax1^2.
    const int32_t w = ax0 + x;
    const int32_t t = w * CHART_CORNER_Q
        / (ax0 + (int32_t)chart_corner_isqrt((uint32_t)(ax0 * ax0 + (ax1 - ax0) * w)));
    // The arms' rows, 1/CHART_CORNER_Q, and B(t)'s, -(1 - t)^2 ay0 + t^2 ay1, in Horner's form:
    // ((ay1 - ay0) t + 2 ay0) t - ay0. Arithmetic shifts, as GCC shifts a negative int.
    const int32_t ay0 = dy0 * f0 >> 8, ay1 = dy1 * f1 >> 8;
    return ((((ay1 - ay0) * t + 2 * CHART_CORNER_Q * ay0) * t) >> 16) - ay0;
}
_Static_assert(CHART_CORNER_Q == 1 << 8 && CHART_CORNER_XQ == 1 << 12,
               "chart_corner_yq takes the arms from shares in 1/65536");
// The root's argument, ax0^2 + (ax1 - ax0)(ax0 + x), stays under 2^31 up to 6 px arms.
_Static_assert(CHART_CORNER_R >= 1 && CHART_CORNER_R <= 6, "a corner's size is 1 to 6 px");
