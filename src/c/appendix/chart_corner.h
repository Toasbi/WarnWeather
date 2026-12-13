#pragma once
// Every line's rounded corners, the forecast's and the Health graph's heart rate (WW_LINE_CURVE:
// Pebble 2, Pebble 2 Duo and Pebble Time 2; wscript), and THE WALK that draws them column by
// column (chart_corner_row): chart.c draws every line, the area under it and that area's night
// re-shade by it, so a line rides the very rows its fill fills. Pure: it calls nothing of the SDK
// and reads only its GPoint, which the host suite takes from test/c/stub/pebble.h, so the host
// suite pins it (test/c/chart_corner_test.c, and through chart.c test/c/chart_raster_test.c). The
// settings page's pictures draw the same corners (src/pkjs/forecast-graphs/domain/chart-curve.js
// path), held to the walk's rows by scripts/check-chart-corner-lockstep.js over
// test/c/chart_corner_dump.c.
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
// area under a line reads its samples: a JOIN line's zero on the zero row too, so a line rides the
// fill under it down to its zeros. A missing reading (any other line's absent sample, chart_runs.h
// chart_sample_absent: the CHART_ABSENT sentinel, the HR line's hour without a reading or off its
// scale, and a floating line's byte 0) is no vertex, and no fill runs under it. So the line's kind
// answers at the end of a run (chart_runs.h chart_next_run, chart.c): a JOIN run breaks only at a
// zero after a zero, which gives that end its corner, the break only stopping the stroke; any
// other run only at a missing reading, so that end takes none. A layer's first and last vertices
// take none, but where a layer is drawn in two parts (emery: a days graph's past and present
// temperature, forecast_layer.c) each takes its end's corner from the sample past it
// (CHART_CURVE_BEFORE / CHART_CURVE_AFTER), so the two parts meet on one corner; beside a missing
// reading, none, as at a run's end.
//
// THE NUMBERS. A piece's length is an integer square root, in 1/16 px; the arms along x in
// 1/CHART_CORNER_XQ px, the rows and t in 1/CHART_CORNER_Q. A column's t comes from its x by the
// corner's x(t), a quadratic too, solved in the form that never divides by the arms' difference;
// its row from t. Each division truncates; the walk rounds to the nearest row.
//
// THE WALK. A column's row: the piece that holds it, the nearer of that piece's two vertices, and
// that vertex's corner where the column lies on it, else the straight piece; then the nearest row.
#include <stdint.h>
#include <pebble.h>   // GPoint, the vertices the walk reads: on the host, test/c/stub/pebble.h's

#define CHART_CORNER_Q 256       // rows, and t: 1/256
#define CHART_CORNER_XQ 4096     // the arms along x: 1/4096 px
// The corners' size: px back along each piece from the vertex (a compile-time constant).
#ifndef CHART_CORNER_R
#define CHART_CORNER_R 3
#endif
// A column outside every corner (chart_corner_yq): its row is the straight piece's.
#define CHART_CORNER_NONE INT32_MIN

// emery: a LINE layer's ends byte (chart.h ChartLineLayer.ends), the samples past its ends it
// reads; without either its end vertices take no corner.
#define CHART_CURVE_BEFORE 1   // values[-1] is the sample before the first vertex
#define CHART_CURVE_AFTER  2   // values[count] is the sample after the last vertex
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

/**
 * THE WALK: the row the curve through pts[0 .. count) draws at column x, rounded to the nearest
 * row. A vertex takes its corner from the vertices beside it (THE NEIGHBOURS): the first from the
 * row `before` a pitch ahead of it, the last of pts[0 .. count - tail) from the row `after` past
 * it (either CHART_CURVE_NO_END: none), and the `tail` points after that one, which close an area
 * (its closing vertex), join straight. A column outside the vertices takes the nearer end's row.
 */
static inline int16_t chart_corner_row(const GPoint *pts, int count, int tail, int before,
                                       int after, int16_t x) {
    if (count < 2 || x < pts[0].x) {
        return pts[0].y;
    }
    if (x > pts[count - 1].x) {
        return pts[count - 1].y;
    }
    int i = 0;
    while (x > pts[i + 1].x) {   // the piece holding x: pts[i].x < x <= pts[i + 1].x
        ++i;
    }
    // Its nearer vertex's corner: a corner reaches half way along a piece at most. A vertex's
    // pieces are one pitch wide, as this one (chart.h chart_slot_tick_x), where it takes a corner.
    const int dx = pts[i + 1].x - pts[i].x;
    const int k = 2 * x <= pts[i].x + pts[i + 1].x ? i : i + 1;
    const int vy = pts[k].y, u = x - pts[k].x;
    const int y_prev = k > 0 ? pts[k - 1].y : before;
    const int y_next = k + 1 < count - tail ? pts[k + 1].y : after;
    int32_t yq = CHART_CORNER_NONE;
    if (y_prev != CHART_CURVE_NO_END && y_next != CHART_CURVE_NO_END) {
        yq = chart_corner_yq(dx, vy - y_prev, y_next - vy, u);
    }
    if (yq == CHART_CORNER_NONE) {   // the straight piece, from that vertex
        yq = (int32_t)(pts[i + 1].y - pts[i].y) * CHART_CORNER_Q * u / dx;
    }
    // Rounded to the nearest row: an arithmetic shift, as GCC shifts a negative int.
    return (int16_t)((vy * CHART_CORNER_Q + yq + CHART_CORNER_Q / 2) >> 8);
}
