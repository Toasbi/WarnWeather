// Host-side pin of every line's rounded corners (chart_corner.h), in the watch's fixed point. The
// walk that draws them column by column (chart_corner_row) is pinned through chart.c by
// test/c/chart_raster_test.c, so the corners' own promises are pinned here:
//   - the integer square root is the true one, rounded down;
//   - a corner is the quadratic Bezier its rule describes: every column on it lies within a
//     twelfth of a row of the same corner worked out in floating point (arms of r = R or half the
//     shorter piece, t found by bisection, not by the header's closed form), and the columns past
//     it on the straight pieces;
//   - it reaches no further than R px, nor past half of either piece, and its ends meet the
//     pieces' own rows;
//   - it never runs past a peak or a trough, and a peak with sides alike drops a quarter of its
//     arms' rows at its vertex column, at most R / 2;
//   - a corner between two pieces one way runs one way, and a straight run stays straight.
// The pitches and the rows are the ones the watch draws: every piece of a 228 row plot.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#include "c/appendix/chart_corner.h"

static int s_failures;
static double s_worst;   // the largest gap to the floating point corner, in rows

#define CHECK(cond, ...) do { \
    if (!(cond)) { \
        if (s_failures < 20) { printf("FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); \
                               printf("\n"); } \
        s_failures++; \
    } \
} while (0)

// The pitches the watch draws: the 144 px watches' 7, emery's long span from 3, the days graphs'
// 5 and 8, the 24 h 8 and 9, the 12 h up to 16, and a two-hour graph's wide pieces.
static const int PITCHES[] = { 1, 2, 3, 4, 5, 7, 8, 9, 11, 16, 45, 90 };
#define NUM_PITCHES ((int)(sizeof(PITCHES) / sizeof(PITCHES[0])))
#define R CHART_CORNER_R
#define Q CHART_CORNER_Q
// The fixed point's gap to the floating point corner, in rows: the lengths' 1/16 px, t's 1/256
// and the truncations, largest on a steep piece's short arm (under 0.075 rows up to 4 px arms).
#define TOLERANCE (1.0 / 12)

static int row_of(int32_t yq) {
    return (yq + Q / 2) >> 8;
}

static void check_isqrt(void) {
    for (uint32_t n = 0; n <= (1u << 20); ++n) {
        const uint32_t r = chart_corner_isqrt(n);
        CHECK(r * r <= n && (r + 1) * (r + 1) > n, "isqrt(%u) = %u", n, r);
    }
    srand(3);
    for (int k = 0; k < 200000; ++k) {
        const uint32_t n = ((uint32_t)rand() << 16) ^ (uint32_t)rand() ^ ((uint32_t)rand() << 30);
        const uint64_t r = chart_corner_isqrt(n);
        CHECK(r * r <= n && (r + 1) * (r + 1) > n, "isqrt(%u) = %u", n, (unsigned)r);
    }
    CHECK(chart_corner_isqrt(0xFFFFFFFFu) == 65535, "isqrt of the largest");
    CHECK(chart_corner_isqrt(65535u * 65535u) == 65535, "isqrt of the largest square");
    CHECK(chart_corner_isqrt(65535u * 65535u - 1) == 65534, "isqrt just under it");
    CHECK(chart_corner_len16(3, 4) == 80 && chart_corner_len16(0, 228) == 228 * 16
          && chart_corner_len16(1, 1) == 22, "lengths in 1/16 px");
}

// The same corner in floating point, from its rule alone: arms of r = R, or half the shorter
// piece, along both pieces, and the column's t found by bisecting x(t). The row of column u on it,
// from the vertex's, or on the straight piece where u lies outside it.
static double float_row(int dx, int dy0, int dy1, int u) {
    const double l0 = sqrt((double)dx * dx + (double)dy0 * dy0);
    const double l1 = sqrt((double)dx * dx + (double)dy1 * dy1);
    double r = R;
    if (r > l0 / 2) { r = l0 / 2; }
    if (r > l1 / 2) { r = l1 / 2; }
    const double ax0 = dx * r / l0, ay0 = dy0 * r / l0, ax1 = dx * r / l1, ay1 = dy1 * r / l1;
    if (u < -ax0 || u > ax1) {
        return (double)(u < 0 ? dy0 : dy1) * u / dx;
    }
    double lo = 0, hi = 1;
    for (int k = 0; k < 30; ++k) {   // t to 1/2^30: far finer than a row's 1/256
        const double t = (lo + hi) / 2;
        if (-(1 - t) * (1 - t) * ax0 + t * t * ax1 < u) { lo = t; } else { hi = t; }
    }
    const double t = (lo + hi) / 2;
    return -(1 - t) * (1 - t) * ay0 + t * t * ay1;
}

// The corner at a vertex between a piece rising dy0 rows to it and one rising dy1 from it, both dx
// px wide, every column out to R + 2 px either side of the vertex (or to the pieces' ends, where
// nearer): against the floating point corner, inside R and half of each piece, never past a peak
// or a trough, and one way where both pieces run one way. Its arms are R px long at most, so
// further out only the straight pieces lie. Rows grow downwards.
static void check_corner(int dx, int dy0, int dy1) {
    const int reach = dx < R + 2 ? dx : R + 2;
    int prev = 0;
    for (int u = -reach; u <= reach; ++u) {
        const int32_t yq = chart_corner_yq(dx, dy0, dy1, u);
        const double line = (double)(u < 0 ? dy0 : dy1) * u / dx;
        const double got = yq == CHART_CORNER_NONE ? line : yq / (double)Q;
        const double want = float_row(dx, dy0, dy1, u);
        const double gap = fabs(got - want);
        if (gap > s_worst) { s_worst = gap; }
        CHECK(gap <= TOLERANCE, "corner %d %d over %d at %d: row %.4f, the corner's %.4f", dy0,
              dy1, dx, u, got, want);
        if (yq != CHART_CORNER_NONE) {
            CHECK(abs(u) <= R && 2 * abs(u) <= dx, "corner %d %d over %d reaches %d", dy0, dy1, dx,
                  u);
            // A peak (both neighbours below it) and a trough: never past them.
            const int row = row_of(yq);
            CHECK(!(dy0 <= 0 && dy1 >= 0) || row >= 0, "peak %d %d over %d: row %d at %d", dy0,
                  dy1, dx, row, u);
            CHECK(!(dy0 >= 0 && dy1 <= 0) || row <= 0, "trough %d %d over %d: row %d at %d", dy0,
                  dy1, dx, row, u);
        }
        const int row = yq == CHART_CORNER_NONE ? (int)floor(line + 0.5) : row_of(yq);
        if (u > -reach) {
            // One way: never back against both pieces' way.
            CHECK(!(dy0 >= 0 && dy1 >= 0) || row >= prev, "falling %d %d over %d turns at %d",
                  dy0, dy1, dx, u);
            CHECK(!(dy0 <= 0 && dy1 <= 0) || row <= prev, "rising %d %d over %d turns at %d",
                  dy0, dy1, dx, u);
        }
        prev = row;
    }
}

static void check_all_corners(void) {
    for (int p = 0; p < NUM_PITCHES; ++p) {
        for (int dy0 = -40; dy0 <= 40; ++dy0) {
            for (int dy1 = -40; dy1 <= 40; ++dy1) {
                check_corner(PITCHES[p], dy0, dy1);
            }
        }
    }
    // Tall pieces, as a full emery plot draws them (rows up to 228 apart).
    srand(7);
    for (int k = 0; k < 200000; ++k) {
        check_corner(PITCHES[rand() % NUM_PITCHES], rand() % 457 - 228, rand() % 457 - 228);
    }
}

static void check_shapes(void) {
    // A peak with sides alike: its vertex column halfway along the corner (t = 1/2), a quarter of
    // both arms' rows inside the vertex, at most R / 2 rows, never the vertex's own row.
    for (int d = 1; d <= 228; ++d) {
        const int32_t yq = chart_corner_yq(8, -d, d, 0);
        const int32_t l = chart_corner_len16(8, d);
        const int32_t r = (l < 32 * R ? l : 32 * R) >> 1;
        const int32_t f = r * 65536 / l;   // each arm's share of its piece
        const int32_t up = -d * f >> 8, down = d * f >> 8;   // the arms' rows, 1/256
        CHECK(yq == (down - up) >> 2, "peak %d: %d, want %d", d, yq, (down - up) >> 2);
        CHECK(yq > 0 && yq <= R * Q / 2, "peak %d: %d rows/256 inside", d, yq);
    }
    // A plateau's start rounded: a 45 degree rise of 8 rows in 8 px onto a flat piece. The
    // vertex's own column drops below its row, under R / 2 rows, and the flat piece is met R px
    // on, at its own row, and runs straight from there.
    const int32_t v = chart_corner_yq(8, -8, 0, 0);
    CHECK(v > 0 && v < R * Q / 2, "the plateau's vertex column: %d", v);
    CHECK(chart_corner_yq(8, -8, 0, R) == 0, "the plateau is met R px on");
    CHECK(chart_corner_yq(8, -8, 0, R + 1) == CHART_CORNER_NONE,
          "the plateau runs straight past the corner");
    // Short pieces, 2 px wide: flat, then a 45 degree fall. The corner reaches half way along the
    // flat one, 1 px, where it meets the flat row, and no further; its arm as long along the fall
    // reaches under a column.
    CHECK(chart_corner_yq(2, 0, 2, -1) == 0, "half a 2 px flat piece");
    CHECK(chart_corner_yq(2, 0, 2, -2) == CHART_CORNER_NONE, "no further");
    CHECK(chart_corner_yq(2, 0, 2, 1) == CHART_CORNER_NONE, "1 px along the fall");
    // A straight run: its corner is the line itself, within the tolerance.
    for (int p = 0; p < NUM_PITCHES; ++p) {
        for (int d = -40; d <= 40; ++d) {
            for (int u = -R; u <= R; ++u) {
                const int32_t yq = chart_corner_yq(PITCHES[p], d, d, u);
                CHECK(yq == CHART_CORNER_NONE
                      || fabs(yq - (double)d * u / PITCHES[p] * Q) <= TOLERANCE * Q,
                      "straight %d over %d at %d: %d", d, PITCHES[p], u, yq);
            }
        }
    }
    // Past R from the vertex, nothing, however long the pieces.
    CHECK(chart_corner_yq(90, 90, -90, R + 1) == CHART_CORNER_NONE
          && chart_corner_yq(90, 90, -90, -R - 1) == CHART_CORNER_NONE, "past R");
}

int main(void) {
    check_isqrt();
    check_shapes();
    check_all_corners();
    if (s_failures) {
        printf("%d chart corner failure(s)\n", s_failures);
        return 1;
    }
    printf("chart_corner_test OK (R %d px, worst gap %.4f rows)\n", R, s_worst);
    return 0;
}
