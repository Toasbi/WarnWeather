// Host tests for src/c/appendix/temp_grid.h (emery's grid lines, header-only, SDK-free): the
// scale through the curve's fit, the lines in °C and °F (their steps, the solid ones, the rows
// they show on, the doubling at every height, the numbers' order), the numbers' rhythm and
// placement, their sides and their giving way to the high and low. forecast_layer.c draws
// them; the settings page's mirror (src/pkjs/forecast-graphs/domain/temp-grid.js) is held to
// the header by scripts/check-temp-grid-lockstep.js. Build & run via scripts/test-c.sh.
#include <stdio.h>
#include <string.h>

#include "c/appendix/temp_grid.h"

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d, want %d\n", name, got, want);
        s_failures++;
    }
}

// The curve's inset on both edges (bottom_view.h BOTTOM_VIEW_PRIMARY_LINE_INSET_Y): with no
// anchored edge the fit puts the band's ends on these margin rows.
#define MARGIN 7

// The low and the high the graph names, in the display unit (plot_scale sets them): what the
// high and low labels print, TEMP_MIN / TEMP_MAX through config.c config_localize_temp.
static int s_lo, s_hi;

// math.c f_to_c: °F to °C, rounded half away from zero.
static int f_to_c(int f) {
    const int num = (f - 32) * 5;
    return num >= 0 ? (num + 4) / 9 : (num - 4) / 9;
}

// The scale of a plot from row `top` to its zero row `base` whose curve spans t_min_f ..
// t_max_f °F on bytes 0 .. 250 (the air alone, or the scale's ends): the fit as
// temp_axis_pad.h temp_axis_fit_range makes it, the band on the margin rows. Sets the low and
// the high the graph names (s_lo, s_hi).
static bool plot_scale(int top, int base, int t_min_f, int t_max_f, bool celsius,
                       TempGridScale *s) {
    const int rows = base - top;
    s_lo = celsius ? f_to_c(t_min_f) : t_min_f;
    s_hi = celsius ? f_to_c(t_max_f) : t_max_f;
    return temp_grid_scale(base, MARGIN, rows - 2 * MARGIN, 250, 0, 250, t_min_f, t_max_f,
                           celsius, s);
}

// The lines' values in order, as "t[s]" words: s for a solid line.
static const char *said(const TempGridLine *l, int n) {
    static char buf[256];
    int at = 0;
    buf[0] = 0;
    for (int i = 0; i < n; ++i) {
        at += snprintf(buf + at, sizeof(buf) - (size_t) at, "%s%d%s", i ? " " : "", l[i].t,
                       l[i].solid ? "s" : "");
    }
    return buf;
}

static void expect_said(const char *name, const TempGridLine *l, int n, const char *want) {
    const char *got = said(l, n);
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\", want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

// The rule as the approved renderer states it (settings-mockups days-graph.js gridLines):
// a line every step from the curve's low to its high (s_lo .. s_hi), on the rows top + 2 ..
// base - 3, the step doubled while two stand under 8 rows apart, ordered 0, solid, dotted,
// nearest 0 first. Into out; how many, the step in *step.
static int reference(const TempGridScale *s, int top, int base, bool celsius,
                     TempGridLine *out, int *step) {
    const int solid = celsius ? 20 : 40;
    int n;
    for (*step = celsius ? 5 : 10; ; *step *= 2) {
        n = 0;
        bool apart = true;
        for (int t = -400; t <= 400; ++t) {
            if (t % *step != 0 || t < s_lo || t > s_hi) { continue; }
            const int y = temp_grid_row(s, t);
            if (y < top + 2 || y > base - 3) { continue; }
            if (n > 0 && out[n - 1].y - y < TEMP_GRID_MIN_GAP) { apart = false; }
            if (n < 64) { out[n++] = (TempGridLine){ (int16_t) t, (int16_t) y, 0, t % solid == 0 }; }
        }
        if (n <= 1 || apart) { break; }
    }
    for (int i = 1; i < n; ++i) {   // insertion sort into the numbers' order
        TempGridLine l = out[i];
        int j = i;
        for (; j > 0 && temp_grid_before(&l, &out[j - 1]); --j) { out[j] = out[j - 1]; }
        out[j] = l;
    }
    return n;
}

static void test_scale(void) {
    TempGridScale s;
    // A flat band, no fit rows or a band outside the bounds: no scale, no lines.
    expect("scale.flat", plot_scale(0, 60, 40, 40, false, &s), false);
    expect("scale.no_rows", plot_scale(0, 14, 40, 50, false, &s), false);
    expect("scale.flat_bytes", temp_grid_scale(60, 7, 46, 250, 125, 125, 40, 50, false, &s), false);
    expect("scale.cold", plot_scale(0, 60, -160, 50, false, &s), false);
    expect("scale.hot", plot_scale(0, 60, 40, 210, false, &s), false);
    // °F: the band's ends land on the margin rows, as the curve's bytes 0 and 250 do; a
    // value between on its floored row (fit_temp_axis: off + floor(b * d / span)).
    expect("scale.f", plot_scale(0, 60, 40, 80, false, &s), true);
    expect("scale.f_lo", temp_grid_row(&s, 40), 60 - MARGIN);
    expect("scale.f_hi", temp_grid_row(&s, 80), MARGIN);
    expect("scale.f_mid", temp_grid_row(&s, 60), 60 - MARGIN - 23);   // 125 * 46 / 250 = 23
    expect("scale.f_beyond", temp_grid_row(&s, 90), MARGIN - 11);      // 312.5 * 46 / 250 = 57.5
    // °C, the same band: 40 °F is 4.44 °C, 80 °F 26.67 °C; 0 °C (32 °F) below the plot.
    expect("scale.c", plot_scale(0, 60, 40, 80, true, &s), true);
    expect("scale.c_10", temp_grid_row(&s, 10), 60 - MARGIN - 11);     // 50 °F: 62.5 * 46 / 250
    expect("scale.c_0", temp_grid_row(&s, 0), 60 - MARGIN + 10);       // 32 °F: -50 * 46 / 250 = -9.2, floored
    // The air's bytes inside a wider joint band (a feels-like line): TEMP_MIN on byte 50,
    // TEMP_MAX on byte 200; the fit over bytes 50 .. 250, off = 7 - 50 * 86 / 200 = -14.
    expect("scale.joint", temp_grid_scale(100, 7 - 50 * 86 / 200, 86, 200, 50, 200, 40, 70,
                                          false, &s), true);
    expect("scale.joint_lo", temp_grid_row(&s, 40), 100 - MARGIN);
    expect("scale.joint_hi", temp_grid_row(&s, 70), 100 + 14 - 86);   // byte 200: 200 * 86 / 200
    // The values the rows hold, the rows' own inverse.
    plot_scale(0, 100, 20, 60, false, &s);
    for (int y = -20; y <= 120; ++y) {
        const int from = temp_grid_value_from(&s, y), to = temp_grid_value_to(&s, y);
        if (temp_grid_row(&s, from) > y || temp_grid_row(&s, from - 1) <= y) {
            expect("scale.value_from", y, -1);
        }
        if (temp_grid_row(&s, to) < y || temp_grid_row(&s, to + 1) >= y) {
            expect("scale.value_to", y, -1);
        }
    }
    expect("floor_div.neg", temp_grid_floor_div(-7, 2), -4);
    expect("floor_div.pos", temp_grid_floor_div(7, 2), 3);
    expect("floor_div.exact", temp_grid_floor_div(-8, 2), -4);
    expect("ceil_div.neg", temp_grid_ceil_div(-7, 2), -3);
    expect("ceil_div.pos", temp_grid_ceil_div(7, 2), 4);
}

static void test_lines(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridSet set;
    // °C on a tall plot (200 rows), -10 .. 30 °C: every 5 °C, solid at 0 and 20, the lines
    // on the margin rows shown too (7 >= 2, 193 <= 197).
    plot_scale(0, 200, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, true, l);
    expect("c_tall.step", set.step, 5);
    expect_said("c_tall", l, set.n, "0s 20s -5 5 -10 10 15 25 30");
    expect("c_tall.zero_row", l[0].y, 147);
    expect("c_tall.dy", set.dy, 23);
    // The same range on a short plot (40 rows): 5 °C stand 3 rows apart, 10 °C 6; at 20 °C
    // only 0 and 20 show, both solid.
    plot_scale(0, 40, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 40, s_lo, s_hi, true, l);
    expect("c_short.step", set.step, 20);
    expect_said("c_short", l, set.n, "0s 20s");
    // °F: every 10 °F, solid at 40 only: 32 °F has no line, 0 °F lies off the plot.
    plot_scale(0, 200, 20, 60, false, &s);
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, false, l);
    expect("f.step", set.step, 10);
    expect_said("f", l, set.n, "40s 20 30 50 60");
    // °F across 0, short: the step doubles to 20, then 40 shows its solid lines only.
    plot_scale(0, 62, -20, 60, false, &s);
    set = temp_grid_lines(&s, 0, 62, s_lo, s_hi, false, l);
    expect("f_short.step", set.step, 20);
    expect_said("f_short", l, set.n, "0s 40s -20 20 60");
    plot_scale(0, 40, -20, 60, false, &s);
    set = temp_grid_lines(&s, 0, 40, s_lo, s_hi, false, l);
    expect("f_shorter.step", set.step, 40);
    expect_said("f_shorter", l, set.n, "0s 40s");
    // Below 0 only (-25 .. -5 °C): the solid line at -20 comes first, then the dotted ones
    // nearest 0.
    plot_scale(0, 62, -13, 23, true, &s);
    set = temp_grid_lines(&s, 0, 62, s_lo, s_hi, true, l);
    expect_said("c_neg", l, set.n, "-20s -5 -10 -15 -25");
    // Equally near 0: the lower first.
    plot_scale(0, 120, 14, 50, true, &s);
    set = temp_grid_lines(&s, 0, 120, s_lo, s_hi, true, l);
    expect_said("c_tie", l, set.n, "0s -5 5 -10 10");
    // A line two rows under the top or three over the zero row shows; one nearer does not.
    // -10 .. 0 °C on 0 .. 60: 0 °C on row 7 + 0, -10 °C on row 53.
    plot_scale(0, 60, 14, 32, true, &s);
    set = temp_grid_lines(&s, 0, 60, s_lo, s_hi, true, l);
    expect_said("edge", l, set.n, "0s -5 -10");
    set = temp_grid_lines(&s, 6, 60, s_lo, s_hi, true, l);    // the top 2 rows under row 7: off
    expect_said("edge.top", l, set.n, "-5 -10");
    set = temp_grid_lines(&s, 0, 55, s_lo, s_hi, true, l);    // row 53 two over the zero row: off
    expect_said("edge.base", l, set.n, "0s -5");
    set = temp_grid_lines(&s, 0, 56, s_lo, s_hi, true, l);    // three over: on
    expect_said("edge.base3", l, set.n, "0s -5 -10");
    // Only over the curve's range: never above the high or below the low it names, though the
    // plot's rows hold more. 14 .. 75 °F, the high 24 °C: no line at 25 (the emulator's day).
    plot_scale(0, 120, 14, 75, true, &s);
    expect("range.labels", s_lo * 100 + s_hi, -10 * 100 + 24);
    set = temp_grid_lines(&s, 0, 120, s_lo, s_hi, true, l);
    expect_said("range", l, set.n, "0s 20s -5 5 -10 10 15");
    set = temp_grid_lines(&s, 0, 120, -9, 25, true, l);     // a high of 25: its line shows
    expect_said("range.high_on", l, set.n, "0s 20s -5 5 10 15 25");
    set = temp_grid_lines(&s, 0, 120, 1, 4, true, l);       // no step inside the range
    expect("range.none", set.n, 0);
    set = temp_grid_lines(&s, 0, 120, 0, 0, true, l);       // a range of one value on a line
    expect_said("range.one", l, set.n, "0s");
    // The doubling counts only the lines inside the range: -10 .. 30 °C on 40 rows doubles to
    // 20 (0 and 20); with the high at 10 the lines from -10 to 10 stand 3 rows apart, so it
    // doubles there too and only 0 shows.
    plot_scale(0, 40, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 40, -10, 10, true, l);
    expect_said("range.doubling", l, set.n, "0s");
    // No room: no lines.
    set = temp_grid_lines(&s, 0, 4, s_lo, s_hi, true, l);
    expect("no_room", set.n, 0);
    // A scale so steep its plot spans thousands of degrees keeps inside TEMP_GRID_T_LIMIT.
    expect("steep.scale", temp_grid_scale(200, 7, 1, 250, 0, 1, 0, 199, false, &s), true);
    s_lo = -5000;
    s_hi = 5000;
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, false, l);
    expect("steep.some", set.n > 0, 1);
    for (int i = 0; i < set.n; ++i) {
        expect("steep.limit", l[i].t >= -TEMP_GRID_T_LIMIT && l[i].t <= TEMP_GRID_T_LIMIT, 1);
    }
}

// Every plot height and band against the renderer's rule (reference): the same lines, rows
// and order, and no two shown lines under 8 rows apart.
static void test_against_reference(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES], r[64];
    int cases = 0;
    for (int celsius = 0; celsius <= 1; ++celsius) {
        for (int base = 20; base <= 228; base += 3) {
            for (int t_min = -60; t_min <= 100; t_min += 13) {
                for (int span = 1; span <= 90; span += 7) {
                    if (!plot_scale(0, base, t_min, t_min + span, celsius, &s)) { continue; }
                    const TempGridSet set = temp_grid_lines(&s, 0, base, s_lo, s_hi, celsius, l);
                    int step;
                    const int n = reference(&s, 0, base, celsius, r, &step);
                    ++cases;
                    if (set.n != n || (n > 1 && set.step != step)) {
                        printf("FAIL reference c=%d base=%d %d..%d: %d lines step %d, want %d step %d\n",
                               celsius, base, t_min, t_min + span, set.n, set.step, n, step);
                        s_failures++;
                        continue;
                    }
                    for (int i = 0; i < n; ++i) {
                        if (l[i].t != r[i].t || l[i].y != r[i].y || l[i].solid != r[i].solid) {
                            printf("FAIL reference c=%d base=%d %d..%d line %d\n", celsius,
                                   base, t_min, t_min + span, i);
                            s_failures++;
                            break;
                        }
                    }
                    for (int i = 0; i < n; ++i) {
                        for (int j = 0; j < n; ++j) {
                            const int d = l[i].y - l[j].y;
                            if (i != j && (d < 0 ? -d : d) < TEMP_GRID_MIN_GAP) {
                                expect("reference.apart", d, TEMP_GRID_MIN_GAP);
                            }
                        }
                    }
                }
            }
        }
    }
    expect("reference.cases", cases > 1000, 1);
}

static void test_rhythm(void) {
    // A number's ink (14 rows, Gothic 24) and its 6 clear rows: 20 rows from one to the next.
    expect("every.20", temp_grid_every(20), 1);
    expect("every.19", temp_grid_every(19), 2);
    expect("every.10", temp_grid_every(10), 2);
    expect("every.9", temp_grid_every(9), 4);
    expect("every.one_line", temp_grid_every(INT16_MAX), 1);
    // from: 0 if shown, else the first solid line, else the lowest.
    const TempGridLine with0[] = { { 0, 50, 0, true }, { 20, 30, 0, true }, { -5, 55, 0, false } };
    expect("from.zero", temp_grid_from(with0, 3), 0);
    const TempGridLine solid[] = { { -20, 50, 0, true }, { -5, 20, 0, false }, { -25, 60, 0, false } };
    expect("from.solid", temp_grid_from(solid, 3), -20);
    const TempGridLine dotted[] = { { 5, 50, 0, false }, { 10, 40, 0, false }, { 15, 30, 0, false } };
    expect("from.lowest", temp_grid_from(dotted, 3), 5);
}

// The ink tops of lines[0..n) by value, as "t:ink" words ("t:-" without a number), in the
// lines' order.
static void expect_numbers(const char *name, const TempGridLine *l, int n, const char *want) {
    char buf[256];
    int at = 0;
    buf[0] = 0;
    for (int i = 0; i < n; ++i) {
        if (l[i].ink == TEMP_GRID_NO_NUMBER) {
            at += snprintf(buf + at, sizeof(buf) - (size_t) at, "%s%d:-", i ? " " : "", l[i].t);
        } else {
            at += snprintf(buf + at, sizeof(buf) - (size_t) at, "%s%d:%d", i ? " " : "", l[i].t,
                           l[i].ink);
        }
    }
    if (strcmp(buf, want) != 0) {
        printf("FAIL %s: got \"%s\", want \"%s\"\n", name, buf, want);
        s_failures++;
    }
}

static void test_numbers(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridSet set;
    // 23 rows a step: every line its number, each centred (ink 6 rows over its row), but -10
    // °C, on row 193, whose ink (187 .. 200) would reach the zero row.
    plot_scale(0, 200, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, true, l);
    expect("tall.placed", temp_grid_numbers(l, set, 0, 200), 8);
    expect_numbers("tall", l, set.n,
                   "0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:1");
    // 30 °C the ink must not leave the plot: at row 7 its ink would start on row 1, fine;
    // on a plot starting at row 3 it would leave it.
    set = temp_grid_lines(&s, 3, 200, s_lo, s_hi, true, l);
    temp_grid_numbers(l, set, 3, 200);
    expect_numbers("tall.top", l, set.n,
                   "0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:-");
    // Lines 16 rows apart: every other one has its number, counted from 0 (-10's ink would
    // reach the zero row).
    plot_scale(0, 80, 14, 50, true, &s);   // -10 .. 10 °C, 66 rows for 20 degrees
    set = temp_grid_lines(&s, 0, 80, s_lo, s_hi, true, l);
    expect("half.step", set.step, 5);
    expect("half.dy", set.dy, 16);
    temp_grid_numbers(l, set, 0, 80);
    expect_numbers("half", l, set.n, "0:34 -5:- 5:- -10:- 10:1");
    // 9 rows apart: every fourth.
    plot_scale(0, 50, 14, 50, true, &s);   // -10 .. 10 °C, 36 rows for 20 degrees
    set = temp_grid_lines(&s, 0, 50, s_lo, s_hi, true, l);
    expect("quarter.dy", set.dy, 9);
    temp_grid_numbers(l, set, 0, 50);
    expect_numbers("quarter", l, set.n, "0:19 -5:- 5:- -10:- 10:-");
    // Counted from the solid line where 0 is not shown: -20 °C, then -30, never -25 or -15.
    plot_scale(0, 100, -22, -4, true, &s);   // -30 .. -20 °C
    set = temp_grid_lines(&s, 0, 100, s_lo, s_hi, true, l);
    temp_grid_numbers(l, set, 0, 100);
    expect_said("solid_from", l, set.n, "-20s -25 -30");
    expect("solid_from.dy", set.dy >= 17, 1);
    plot_scale(0, 70, -40, 4, true, &s);   // -40 .. -15.6 °C, the high -16: no line at -15
    set = temp_grid_lines(&s, 0, 70, s_lo, s_hi, true, l);
    temp_grid_numbers(l, set, 0, 70);
    expect_said("solid_from2", l, set.n, "-20s -40s -25 -30 -35");
    expect("solid_from2.every", temp_grid_every(set.dy), 2);
    expect_numbers("solid_from2", l, set.n, "-20:12 -40:- -25:- -30:35 -35:-");
    // A number too near one placed before it is left out, though the rhythm names it.
    TempGridLine tight[] = { { 0, 50, 0, true }, { 40, 34, 0, true }, { 80, 18, 0, false } };
    const TempGridSet ts = { 3, 40, 16 };   // the rhythm says every other: 0 and 80
    temp_grid_numbers(tight, ts, 0, 100);
    expect_numbers("tight", tight, 3, "0:44 40:- 80:12");
    TempGridLine tight2[] = { { 0, 50, 0, true }, { 40, 30, 0, true }, { 80, 36, 0, false } };
    const TempGridSet ts2 = { 3, 40, 20 };  // every line, but 80's ink 14 rows from 0's
    temp_grid_numbers(tight2, ts2, 0, 100);
    expect_numbers("tight2", tight2, 3, "0:44 40:24 80:-");
    // An empty set places nothing.
    const TempGridSet none = { 0, 5, INT16_MAX };
    expect("none", temp_grid_numbers(l, none, 0, 100), 0);
}

static void test_sides(void) {
    int xs[2];
    expect("left.n", temp_grid_xs(TEMP_GRID_LEFT, 20, 200, 12, xs), 1);
    expect("left.x", xs[0], 22);
    expect("right.n", temp_grid_xs(TEMP_GRID_RIGHT, 20, 200, 12, xs), 1);
    expect("right.x", xs[0], 186);   // its ink ends on 197: 2 columns clear of 200
    expect("both.n", temp_grid_xs(TEMP_GRID_BOTH, -9, 200, 12, xs), 2);
    expect("both.left", xs[0], -7);
    expect("both.right", xs[1], 186);
    expect("off.n", temp_grid_xs(TEMP_GRID_OFF, 20, 200, 12, xs), 0);
}

static void test_give_way(void) {
    // The high's ink: columns 100 .. 111, rows 40 .. 53.
    const TempGridInkBox hi[] = { { 100, 112, 40, 14 } };
    expect("clear", temp_grid_gives_way(20, 12, 40, hi, 1), false);
    expect("no_boxes", temp_grid_gives_way(100, 12, 40, hi, 0), false);
    expect("over", temp_grid_gives_way(100, 12, 40, hi, 1), true);
    // Beside: 2 clear columns keep it, 1 does not.
    expect("left_2", temp_grid_gives_way(86, 12, 40, hi, 1), false);   // ink to 97, gap 98, 99
    expect("left_1", temp_grid_gives_way(87, 12, 40, hi, 1), true);
    expect("right_2", temp_grid_gives_way(114, 12, 40, hi, 1), false);
    expect("right_1", temp_grid_gives_way(113, 12, 40, hi, 1), true);
    // Over and under: 3 clear rows keep it, 2 do not.
    expect("above_3", temp_grid_gives_way(100, 12, 40 - 17, hi, 1), false);   // ink to 36
    expect("above_2", temp_grid_gives_way(100, 12, 40 - 16, hi, 1), true);
    expect("below_3", temp_grid_gives_way(100, 12, 57, hi, 1), false);
    expect("below_2", temp_grid_gives_way(100, 12, 56, hi, 1), true);
    // The low's box, second of two.
    const TempGridInkBox both[] = { { 100, 112, 40, 14 }, { 30, 42, 80, 14 } };
    expect("low", temp_grid_gives_way(35, 10, 85, both, 2), true);
    expect("low_clear", temp_grid_gives_way(35, 10, 100, both, 2), false);
}

int main(void) {
    test_scale();
    test_lines();
    test_against_reference();
    test_rhythm();
    test_numbers();
    test_sides();
    test_give_way();
    if (s_failures) { printf("%d temp grid failure(s)\n", s_failures); return 1; }
    printf("temp grid OK\n");
    return 0;
}
