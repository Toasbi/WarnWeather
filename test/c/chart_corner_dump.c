#include <stdio.h>
#include "c/appendix/chart_corner.h"

// Dumps the rows chart_corner.h's walk draws (chart_corner_row: every curved line and area chart.c
// draws) for scripts/check-chart-corner-lockstep.js, which draws each curve with the settings
// page's path (src/pkjs/forecast-graphs/domain/chart-curve.js) and fails where the two part by
// more than the watch's rounding.
//
// A header line `R <CHART_CORNER_R>`, then one line per curve:
//   <pitch> <before> <after> <y> ... : <row> ...
// its vertices one pitch apart from column 0, the rows a pitch past its ends that give its end
// vertices their corners (- for CHART_CURVE_NO_END: none), and the row the walk draws at every
// column from its first vertex to its last; and a last line `END <curves>`, so a shrunken loop
// fails. The curves: every corner between pieces rising up to 20 rows on every pitch from 1 to
// 12 px and a few wider ones, steep pieces up to 228 rows (a full emery plot) on the pitches up to
// 12, and lines of 2 to 14 vertices on every pitch the watch draws, with plateaus, steps and the
// samples past their ends.

#define MAX_VERTICES 14
static int s_curves;

// A row past an end, as the dump writes it.
static void print_end(int row) {
    if (row == CHART_CURVE_NO_END) {
        printf(" -");
    } else {
        printf(" %d", row);
    }
}

// One curve, as a dump line.
static void dump(int pitch, int before, int after, const int *ys, int n) {
    GPoint pts[MAX_VERTICES];
    printf("%d", pitch);
    print_end(before);
    print_end(after);
    for (int i = 0; i < n; ++i) {
        pts[i] = GPoint(i * pitch, ys[i]);
        printf(" %d", ys[i]);
    }
    printf(" :");
    for (int x = 0; x <= (n - 1) * pitch; ++x) {
        printf(" %d", chart_corner_row(pts, n, 0, before, after, (int16_t)x));
    }
    printf("\n");
    s_curves++;
}

// A corner at the middle of three vertices: a piece rising dy0 rows into it, one rising dy1 out.
static void dump_corner(int pitch, int dy0, int dy1) {
    const int ys[] = { 300 - dy0, 300, 300 + dy1 };
    dump(pitch, CHART_CURVE_NO_END, CHART_CURVE_NO_END, ys, 3);
}

// The next of a fixed sequence (an LCG), 0 to n - 1, so every run dumps the same curves.
static unsigned s_seed = 7;
static int next(int n) {
    s_seed = s_seed * 1103515245u + 12345u;
    return (int)((s_seed >> 8) % (unsigned)n);
}

int main(void) {
    static const int PITCHES[] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 24, 45, 90 };
    static const int STEEP[] = { 25, 32, 40, 50, 64, 80, 100, 127, 200, 228 };
    static const int NUM_PITCHES = sizeof PITCHES / sizeof PITCHES[0];
    printf("R %d\n", CHART_CORNER_R);
    for (int p = 0; p < NUM_PITCHES; ++p) {
        const int dx = PITCHES[p];
        // The wide pitches every 4 rows: each of their curves is many columns.
        const int step = dx > 16 ? 4 : 1;
        for (int dy0 = -20; dy0 <= 20; dy0 += step) {
            for (int dy1 = -20; dy1 <= 20; dy1 += step) {
                dump_corner(dx, dy0, dy1);
            }
        }
        if (dx > 12) {
            continue;
        }
        for (unsigned s = 0; s < sizeof STEEP / sizeof STEEP[0]; ++s) {
            for (int sign = -1; sign <= 1; sign += 2) {
                const int steep = sign * STEEP[s];
                for (int dy = -20; dy <= 20; dy += 2) {
                    dump_corner(dx, steep, dy);
                    dump_corner(dx, dy, steep);
                }
                for (unsigned s1 = 0; s1 < sizeof STEEP / sizeof STEEP[0]; ++s1) {
                    dump_corner(dx, steep, STEEP[s1]);
                    dump_corner(dx, steep, -STEEP[s1]);
                }
            }
        }
    }
    // Whole lines on a 228 row plot: each vertex a step, a jump or a plateau from the one before,
    // and the samples past their ends, or none.
    for (int k = 0; k < 4000; ++k) {
        const int pitch = PITCHES[next(NUM_PITCHES - 2)];   // up to 24 px: a line of many columns
        const int n = 2 + next(MAX_VERTICES - 1);
        int ys[MAX_VERTICES];
        for (int i = 0; i < n; ++i) {
            const int kind = next(4);
            ys[i] = i == 0 || kind == 0 ? next(229)
                    : kind == 1 ? ys[i - 1]
                    : ys[i - 1] + next(41) - 20;
        }
        const int before = next(2) ? next(229) : CHART_CURVE_NO_END;
        const int after = next(2) ? next(229) : CHART_CURVE_NO_END;
        dump(pitch, before, after, ys, n);
    }
    printf("END %d\n", s_curves);
    return 0;
}
