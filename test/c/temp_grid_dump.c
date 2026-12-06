#include <stdio.h>
#include "c/appendix/temp_grid.h"

// Dumps temp_grid.h's results for scripts/check-temp-grid-lockstep.js, which recomputes every
// line with the settings page's mirror (src/pkjs/forecast-graphs/domain/temp-grid.js) and
// fails on any difference. Built with -DPBL_PLATFORM_EMERY, the only platform with grid lines.
//
// A header line `CONST` with the header's constants, then one line per case:
//   L <celsius> <top> <base> <off> <d> <span> <g_lo> <g_hi> <t_min_f> <t_max_f> <low> <high>
//     = <valid> [<step> <dy> <every> <placed> <t>:<y>:<s|d>:<ink|->...]
//   X <side> <x0> <x1> <w> = <x>...
//   G <x> <w> <ink_top> <x0> <x1> <ink_top> <ink_h> = <0|1>
// and a last line `END <lines> <xs> <gives>`, the cases' counts, so a shrunken loop fails.

static int s_l, s_x, s_g;

// math.c f_to_c: what the high and low labels print in °C.
static int f_to_c(int f) {
    const int num = (f - 32) * 5;
    return num >= 0 ? (num + 4) / 9 : (num - 4) / 9;
}

// One plot: the curve's fit from its margins (temp_axis_pad.h temp_axis_fit_range: the
// fitted range r_lo .. r_hi on the margin rows), the band g_lo .. g_hi = t_min .. t_max °F
// and the curve's low and high in the display unit.
static void dump_plot(int celsius, int top, int base, int mb, int mt, int r_lo, int r_hi,
                      int g_lo, int g_hi, int t_min, int t_max, int low, int high) {
    const int rows = base - top, d = rows - mt - mb, span = r_hi - r_lo;
    const int off = d > 0 && span > 0 ? mb - r_lo * d / span : mb;
    TempGridScale s;
    const bool ok = temp_grid_scale(base, off, d, span, g_lo, g_hi, t_min, t_max, celsius, &s);
    printf("L %d %d %d %d %d %d %d %d %d %d %d %d = %d", celsius, top, base, off, d, span, g_lo,
           g_hi, t_min, t_max, low, high, ok);
    ++s_l;
    if (ok) {
        TempGridLine l[TEMP_GRID_MAX_LINES];
        const TempGridSet set = temp_grid_lines(&s, top, base, low, high, celsius, l);
        const int placed = temp_grid_numbers(l, set, top, base);
        printf(" %d %d %d %d", set.step, set.dy, temp_grid_every(set.dy), placed);
        for (int i = 0; i < set.n; ++i) {
            printf(" %d:%d:%c:", l[i].t, l[i].y, l[i].solid ? 's' : 'd');
            if (l[i].ink == TEMP_GRID_NO_NUMBER) { printf("-"); } else { printf("%d", l[i].ink); }
        }
    }
    printf("\n");
}

int main(void) {
    printf("CONST %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n", TEMP_GRID_STEP_C,
           TEMP_GRID_STEP_F, TEMP_GRID_SOLID_C, TEMP_GRID_SOLID_F, TEMP_GRID_MIN_GAP,
           TEMP_GRID_ROW_TOP, TEMP_GRID_ROW_BASE, TEMP_GRID_INK_H, TEMP_GRID_INK_TOP,
           TEMP_GRID_NUM_GAP, TEMP_GRID_EVERY_MAX, TEMP_GRID_EDGE, TEMP_GRID_GIVE_SIDE,
           TEMP_GRID_GIVE_OVER, TEMP_GRID_MAX_LINES, TEMP_GRID_F_MIN, TEMP_GRID_F_MAX,
           TEMP_GRID_T_LIMIT);
    static const int spans[] = { 0, 1, 3, 8, 15, 30, 55, 90 };
    for (int celsius = 0; celsius <= 1; ++celsius) {
        for (int top = 0; top <= 9; top += 9) {
            for (int base = top + 12; base <= 228; base += 5) {
                const int rows = base - top;
                const int anchored = rows * (rows > 64 ? rows : 64) / 512;   // temp_axis_margin
                for (int t_min = -60; t_min <= 110; t_min += 17) {
                    for (unsigned k = 0; k < sizeof(spans) / sizeof(spans[0]); ++k) {
                        const int t_max = t_min + spans[k];
                        // The air alone, on bytes 0 .. 250, both margins the inset; the
                        // labels name its band.
                        const int lo = celsius ? f_to_c(t_min) : t_min;
                        const int hi = celsius ? f_to_c(t_max) : t_max;
                        dump_plot(celsius, top, base, 7, 7, 0, 250, 0, 250, t_min, t_max, lo, hi);
                        // Inside a joint band (a feels-like line under it), the bottom edge
                        // anchored by the rain bars; the hours on screen name a narrower range.
                        dump_plot(celsius, top, base, anchored > 7 ? anchored : 7, 7, 31, 250,
                                  60, 233, t_min, t_max, lo + 3, hi - 2);
                    }
                }
            }
        }
    }
    // Out of bounds and steep: a fit of one row, a band past TEMP_GRID_F_MIN / _MAX.
    dump_plot(0, 0, 200, 7, 192, 0, 250, 0, 1, 0, 199, -5000, 5000);
    dump_plot(1, 0, 200, 7, 192, 0, 250, 0, 1, -150, 200, -5000, 5000);
    dump_plot(0, 0, 100, 7, 7, 0, 250, 0, 250, -151, 40, -151, 40);
    dump_plot(1, 0, 100, 7, 7, 0, 250, 0, 250, 40, 201, 4, 94);
    for (int side = 0; side <= 3; ++side) {
        for (int x0 = -9; x0 <= 60; x0 += 23) {
            for (int w = 5; w <= 25; w += 4) {
                int xs[2];
                const int n = temp_grid_xs(side, x0, 200, w, xs);
                printf("X %d %d %d %d =", side, x0, 200, w);
                for (int i = 0; i < n; ++i) { printf(" %d", xs[i]); }
                printf("\n");
                ++s_x;
            }
        }
    }
    for (int x = 80; x <= 125; x += 3) {
        for (int ink = 20; ink <= 60; ink += 2) {
            const TempGridInkBox b = { 95, 110, 38, 14 };
            printf("G %d %d %d %d %d %d %d = %d\n", x, 9, ink, b.x0, b.x1, b.ink_top, b.ink_h,
                   temp_grid_gives_way(x, 9, ink, &b, 1));
            ++s_g;
        }
    }
    printf("END %d %d %d\n", s_l, s_x, s_g);
    return 0;
}
