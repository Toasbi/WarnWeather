#include <stdio.h>
#include "c/appendix/temp_grid.h"

// Dumps temp_grid.h's results for scripts/check-temp-grid-lockstep.js, which recomputes every
// line with the settings page's mirror (src/pkjs/forecast-graphs/domain/temp-grid.js) and
// fails on any difference. Built with -DPBL_PLATFORM_EMERY, the only platform with grid lines.
//
// A header line `CONST` with the header's constants, then one line per case:
//   L <celsius> <top> <base> <off> <d> <span> <g_lo> <g_hi> <t_min_f> <t_max_f> <low> <high>
//     = <valid> [<lines>]
//   W <celsius> <base> <m_bottom> <m_top> <r_lo> <r_hi> <g_lo> <g_hi> <t_min_f> <t_max_f> <low>
//     <high> <ink_h> = <ok> <low> <high> <g_lo> <g_hi> <t_min_f> <t_max_f> <off> <d> <span>
//     [<lines>]
//                     temp_grid_fit on a plot 0 .. base (THE ONE LINE, or with the numbers' ink
//                     ink_h THE ONE NUMBER: each case without numbers, then in Gothic 24 and
//                     Gothic 18; THE SECOND LINE after either), and the lines on its fit
//     where <lines> is <step> <dy>, then in each size (Gothic 24, then Gothic 18: THE SIZES)
//     <every> <placed>, then each line as <t>:<y>:<-|.>:<ink|->:<ink|-> (- dashed, . dotted;
//     its number's first ink row in each size, - none)
//   X <side> <x0> <x1> <w> = <x>...
//   G <x> <w> <ink_top> <ink_h> <x0> <x1> <ink_top> <ink_h> = <0|1>
//   R <dashed> <x0> <x1> = <x>+<w>...   temp_grid_run's runs, left to right (THE LOOK)
//   S <days> <numbers> <large> = <small> <ink_h> <hilo_large>   THE SIZES
// and a last line `END <lines> <xs> <gives> <widened> <runs> <sizes>`, the cases' counts, so a
// shrunken loop fails.

static int s_l, s_x, s_g, s_w, s_r, s_s;

// math.c f_to_c: what the high and low labels print in °C.
static int f_to_c(int f) {
    const int num = (f - 32) * 5;
    return num >= 0 ? (num + 4) / 9 : (num - 4) / 9;
}

// One set of lines and their numbers in both sizes, as a dump line's tail.
static void dump_lines(const TempGridScale *s, int top, int base, int low, int high, int celsius) {
    TempGridLine l[TEMP_GRID_MAX_LINES];
    const TempGridSet set = temp_grid_lines(s, top, base, low, high, celsius, l);
    int16_t ink[2][TEMP_GRID_MAX_LINES];
    printf(" %d %d", set.step, set.dy);
    for (int small = 0; small <= 1; ++small) {
        const int ink_h = temp_grid_ink_h(small);
        const int placed = temp_grid_numbers(l, set, top, base, ink_h);
        printf(" %d %d", temp_grid_every(set.dy, ink_h), placed);
        for (int i = 0; i < set.n; ++i) { ink[small][i] = l[i].ink; }
    }
    for (int i = 0; i < set.n; ++i) {
        printf(" %d:%d:%c", l[i].t, l[i].y, l[i].dashed ? '-' : '.');
        for (int small = 0; small <= 1; ++small) {
            if (ink[small][i] == TEMP_GRID_NO_NUMBER) { printf(":-"); }
            else { printf(":%d", ink[small][i]); }
        }
    }
}

// One plot 0 .. base through temp_grid_fit: the fit range r_lo .. r_hi on the margins mb, mt,
// the band g_lo .. g_hi = t_min .. t_max °F, the range low .. high, the numbers' ink ink_h (0:
// none); then the lines on its fit.
static void dump_fit(int celsius, int base, int mb, int mt, int r_lo, int r_hi, int g_lo,
                     int g_hi, int t_min, int t_max, int low, int high, int ink_h) {
    TempGridFit g;
    TempGridLine scratch[TEMP_GRID_MAX_LINES];
    const TempAxisFit f = temp_grid_fit((TempAxisRange){ r_lo, r_hi }, (TempMargin){ mt, mb },
                                        base, 250, g_lo, g_hi, t_min, t_max, low, high, celsius,
                                        ink_h, scratch, &g);
    printf("W %d %d %d %d %d %d %d %d %d %d %d %d %d = %d %d %d %d %d %d %d %d %d %d",
           celsius, base, mb, mt, r_lo, r_hi, g_lo, g_hi, t_min, t_max, low, high, ink_h, g.ok,
           g.low, g.high, g.g_lo, g.g_hi, g.t_min_f, g.t_max_f, f.off, f.d, f.span);
    ++s_w;
    TempGridScale s;
    if (g.ok && temp_grid_scale(base, f.off, f.d, f.span, g.g_lo, g.g_hi, g.t_min_f, g.t_max_f,
                                celsius, &s)) {
        dump_lines(&s, 0, base, g.low, g.high, celsius);
    }
    printf("\n");
}

// The same plot without numbers, then with them in Gothic 24 and in Gothic 18 (THE SIZES).
static void dump_widen(int celsius, int base, int mb, int mt, int r_lo, int r_hi, int g_lo,
                       int g_hi, int t_min, int t_max, int low, int high) {
    static const int inks[] = { 0, TEMP_GRID_INK_H, TEMP_GRID_INK_H_SMALL };
    for (unsigned i = 0; i < sizeof(inks) / sizeof(inks[0]); ++i) {
        dump_fit(celsius, base, mb, mt, r_lo, r_hi, g_lo, g_hi, t_min, t_max, low, high, inks[i]);
    }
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
    if (ok) { dump_lines(&s, top, base, low, high, celsius); }
    printf("\n");
}

int main(void) {
    printf("CONST %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d "
           "%d\n",
           TEMP_GRID_STEP_C, TEMP_GRID_STEP_F, TEMP_GRID_DASHED_C, TEMP_GRID_DASHED_F,
           TEMP_GRID_MIN_GAP, TEMP_GRID_ROW_TOP, TEMP_GRID_ROW_BASE, TEMP_GRID_DOT_EVERY,
           TEMP_GRID_DASH_ON, TEMP_GRID_DASH_OFF, TEMP_GRID_INK_H, TEMP_GRID_INK_TOP,
           TEMP_GRID_INK_H_SMALL, TEMP_GRID_INK_TOP_SMALL, TEMP_GRID_SMALL_DAYS, TEMP_GRID_NUM_GAP,
           TEMP_GRID_OUTLINE, TEMP_GRID_EVERY_MAX, TEMP_GRID_EDGE, TEMP_GRID_GIVE_SIDE,
           TEMP_GRID_GIVE_OVER, TEMP_GRID_MAX_LINES, TEMP_GRID_F_MIN, TEMP_GRID_F_MAX,
           TEMP_GRID_T_LIMIT, TEMP_AXIS_CURVE_MIN, TEMP_GRID_KEEP_NUM, TEMP_GRID_KEEP_DEN);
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
                        if (top == 0) {
                            // The same two through THE ONE LINE.
                            dump_widen(celsius, base, 7, 7, 0, 250, 0, 250, t_min, t_max, lo, hi);
                            dump_widen(celsius, base, anchored > 7 ? anchored : 7, 7, 31, 250, 60,
                                       233, t_min, t_max, lo + 3, hi - 2);
                        }
                    }
                }
            }
        }
    }
    // 0 °C and 0 °F just past the low or the high: 33 .. 41 °F (0.6 .. 5 °C, the owner's 5-day
    // graph), 33 .. 50, -4 .. 31 and 31 .. 31 °F in °C; 2 .. 31 and -5 .. -1 °F in °F; on short
    // and tall plots, plain and through THE ONE LINE. And the narrow ranges THE ONE LINE widens:
    // 12.4 .. 14.2 °C (54 .. 58 °F), 53 .. 57 °F, and a flat 10.0 °C (50 °F on the phone's flat
    // byte, 125) and 12.2 °C (54 °F), on the same plots.
    static const int past[][3] = { { 1, 33, 41 }, { 1, 33, 50 }, { 1, -4, 31 }, { 1, 31, 31 },
                                   { 0, 2, 31 }, { 0, -5, -1 }, { 1, 54, 58 }, { 0, 53, 57 },
                                   { 1, 50, 51 }, { 0, 50, 51 } };
    static const int bases[] = { 20, 30, 38, 50, 60, 80, 100, 120, 160, 200, 228 };
    for (unsigned b = 0; b < sizeof(bases) / sizeof(bases[0]); ++b) {
        const int base = bases[b];
        for (unsigned k = 0; k < sizeof(past) / sizeof(past[0]); ++k) {
            const int c = past[k][0], t_min = past[k][1], t_max = past[k][2];
            const int lo = c ? f_to_c(t_min) : t_min, hi = c ? f_to_c(t_max) : t_max;
            dump_plot(c, 0, base, 7, 7, 0, 250, 0, 250, t_min, t_max, lo, hi);
            dump_widen(c, base, 7, 7, 0, 250, 0, 250, t_min, t_max, lo, hi);
        }
        for (int c = 0; c <= 1; ++c) {
            for (int t = 49; t <= 55; ++t) {   // flat: 9.4 .. 12.8 °C
                const int v = c ? f_to_c(t) : t;
                dump_widen(c, base, 7, 7, 125, 125, 125, 125, t, t, v, v);
                dump_widen(c, base, 7, 7, 125, 125, 0, 250, t, t, v, v);   // the scale flat
                dump_widen(c, base, 7, 7, 100, 140, 125, 125, t, t, v, v); // a feels-like about
            }
            dump_widen(c, base, 7, 7, 255, 255, 255, 255, 50, 50, c ? 10 : 50, c ? 10 : 50);
            dump_widen(c, base, 7, 7, 0, 0, 0, 0, 50, 50, c ? 10 : 50, c ? 10 : 50);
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
    for (int small = 0; small <= 1; ++small) {
        const int ink_h = temp_grid_ink_h(small);
        for (int x = 80; x <= 125; x += 3) {
            for (int ink = 20; ink <= 60; ink += 1) {
                const TempGridInkBox b = { 95, 110, 38, small ? 11 : 14 };
                printf("G %d %d %d %d %d %d %d %d = %d\n", x, 9, ink, ink_h, b.x0, b.x1, b.ink_top,
                       b.ink_h, temp_grid_gives_way(x, 9, ink, ink_h, &b, 1));
                ++s_g;
            }
        }
    }
    // The runs a dotted and a dashed line draw on plots from every left edge to every right end
    // of a few periods.
    for (int dashed = 0; dashed <= 1; ++dashed) {
        for (int x0 = -4; x0 <= 13; ++x0) {
            for (int x1 = x0 - 1; x1 <= x0 + 40; ++x1) {
                printf("R %d %d %d =", dashed, x0, x1);
                int w;
                for (int x = temp_grid_run(dashed, x0, x0, x1, &w); x < x1;
                     x = temp_grid_run(dashed, x + w, x0, x1, &w)) {
                    printf(" %d+%d", x, w);
                }
                printf("\n");
                ++s_r;
            }
        }
    }
    // THE SIZES over every days count and both switches.
    for (int days = 0; days <= 7; ++days) {
        for (int numbers = 0; numbers <= 1; ++numbers) {
            for (int large = 0; large <= 1; ++large) {
                const bool small = temp_grid_small(days);
                printf("S %d %d %d = %d %d %d\n", days, numbers, large, small,
                       temp_grid_ink_h(small), temp_grid_hilo_large(numbers, large, days));
                ++s_s;
            }
        }
    }
    dump_widen(0, 100, 7, 7, 0, 250, 0, 250, -151, 40, -151, 40);
    dump_widen(1, 100, 7, 7, 0, 250, 0, 250, 40, 201, 4, 94);
    // The owner's cases: Oslo, 11 Dec, a 24 h graph in °F whose high and low, 31 and 22, name the
    // band, on a plot of 62 rows; the same day in °C (-1 .. -6); a 5-day graph's 37 .. 48 °F
    // (3 .. 9 °C); Miami, 14 Dec, a 24 h graph in °C whose high and low are 27 and 24 (75 .. 81
    // and 76 .. 80 °F: 25 the one line between them, THE ONE LINE); 26 .. 29 °C (79 .. 84 °F: no
    // line between); 25 .. 28 °C (77 .. 82 °F: the one line on the curve's low, whose Gothic 24
    // number takes THE ONE NUMBER's margins). Each on emery's 24 h plot (62 rows), a tall one, a
    // short one and the short plots under Daily summary (20 rows and up: the numbers' margins
    // leave the curve TEMP_AXIS_CURVE_MIN rows from 22), with the margins the inset gives and with
    // the bottom edge anchored.
    static const int owners[][3] = { { 0, 22, 31 }, { 1, 22, 31 }, { 0, 37, 48 }, { 1, 37, 48 },
                                     { 1, 75, 81 }, { 1, 76, 80 }, { 1, 79, 84 }, { 1, 77, 82 } };
    static const int heights[] = { 20, 21, 22, 24, 28, 33, 40, 48, 62, 81, 111, 140 };
    for (unsigned k = 0; k < sizeof(owners) / sizeof(owners[0]); ++k) {
        const int c = owners[k][0], t_min = owners[k][1], t_max = owners[k][2];
        const int lo = c ? f_to_c(t_min) : t_min, hi = c ? f_to_c(t_max) : t_max;
        for (unsigned h = 0; h < sizeof(heights) / sizeof(heights[0]); ++h) {
            const int base = heights[h];
            const int anchored = base * (base > 64 ? base : 64) / 512;
            dump_widen(c, base, 7, 7, 0, 250, 0, 250, t_min, t_max, lo, hi);
            if (anchored > 7) {
                dump_widen(c, base, anchored, 7, 0, 250, 0, 250, t_min, t_max, lo, hi);
            }
        }
    }
    printf("END %d %d %d %d %d %d\n", s_l, s_x, s_g, s_w, s_r, s_s);
    return 0;
}
