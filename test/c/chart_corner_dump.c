#include <stdio.h>
#include "c/appendix/chart_corner.h"

// Dumps chart_corner.h's corners for scripts/check-chart-corner-lockstep.js, which recomputes
// every one with the settings page's mirror (src/pkjs/forecast-graphs/domain/chart-curve.js
// cornerYq) and fails on any difference.
//
// A header line `R <CHART_CORNER_R>`, then one line per corner:
//   <dx> <dy0> <dy1> <yq> ... chart_corner_yq for the columns u = -R - 1 to R + 1, each in
//                             1/CHART_CORNER_Q rows, or - outside the corner
// over every pitch from 1 to 12 px and a few wider, every rise from -20 to 20 rows into and out
// of the vertex, and steep pieces up to 255 rows on the pitches up to 12; and a last line
// `END <corners>`, so a shrunken loop fails.

static int s_corners;

// One corner's columns, as a dump line.
static void dump(int dx, int dy0, int dy1) {
    printf("%d %d %d", dx, dy0, dy1);
    for (int u = -CHART_CORNER_R - 1; u <= CHART_CORNER_R + 1; ++u) {
        const int32_t yq = chart_corner_yq(dx, dy0, dy1, u);
        if (yq == CHART_CORNER_NONE) {
            printf(" -");
        } else {
            printf(" %ld", (long)yq);
        }
    }
    printf("\n");
    s_corners++;
}

int main(void) {
    static const int PITCHES[] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 24, 45, 90 };
    static const int STEEP[] = { 25, 32, 40, 50, 64, 80, 100, 127, 200, 255 };
    printf("R %d\n", CHART_CORNER_R);
    for (unsigned p = 0; p < sizeof PITCHES / sizeof PITCHES[0]; ++p) {
        const int dx = PITCHES[p];
        for (int dy0 = -20; dy0 <= 20; ++dy0) {
            for (int dy1 = -20; dy1 <= 20; ++dy1) {
                dump(dx, dy0, dy1);
            }
        }
        if (dx > 12) {
            continue;
        }
        for (unsigned s = 0; s < sizeof STEEP / sizeof STEEP[0]; ++s) {
            for (int sign = -1; sign <= 1; sign += 2) {
                const int steep = sign * STEEP[s];
                for (int dy = -20; dy <= 20; ++dy) {
                    dump(dx, steep, dy);
                    dump(dx, dy, steep);
                }
                for (unsigned s1 = 0; s1 < sizeof STEEP / sizeof STEEP[0]; ++s1) {
                    dump(dx, steep, STEEP[s1]);
                    dump(dx, steep, -STEEP[s1]);
                }
            }
        }
    }
    printf("END %d\n", s_corners);
    return 0;
}
