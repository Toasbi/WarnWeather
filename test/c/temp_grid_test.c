// Host tests for src/c/appendix/temp_grid.h (emery's grid lines, header-only, SDK-free): the
// scale through the curve's fit, the lines in °C and °F (their steps, the dashed ones, the rows
// they show on, the doubling at every height, the numbers' order), THE ONE LINE's and THE ONE
// NUMBER's widening (the owner's Miami and Oslo graphs among them), the numbers' rhythm and
// placement in both sizes (Gothic 24, and Gothic 18 on a 5-day graph), their sides and their
// giving way to the high and low, and the runs a dotted and a dashed line draw. forecast_layer.c
// draws them; the settings page's mirror (src/pkjs/forecast-graphs/domain/temp-grid.js) is held
// to the header by scripts/check-temp-grid-lockstep.js. Build & run via scripts/test-c.sh.
#include <stdio.h>
#include <string.h>

#include "c/appendix/status_metrics.h"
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

// The lines' values in order, as "t[d]" words: d for a dashed line.
static const char *said(const TempGridLine *l, int n) {
    static char buf[256];
    int at = 0;
    buf[0] = 0;
    for (int i = 0; i < n; ++i) {
        at += snprintf(buf + at, sizeof(buf) - (size_t) at, "%s%d%s", i ? " " : "", l[i].t,
                       l[i].dashed ? "d" : "");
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

// The rule as ADR 0013 states it (the approved renderer, settings-mockups days-graph.js
// gridLines, and "Which lines"): a line every step from the curve's low to its high (s_lo ..
// s_hi), and every dashed line past them, on the rows top + 2 .. base - 3, the step doubled while
// two side by side stand under 8 rows apart, ordered 0, dashed, dotted, nearest 0 first. Into
// out; how many, the step in *step.
static int reference(const TempGridScale *s, int top, int base, bool celsius,
                     TempGridLine *out, int *step) {
    const int dashed = celsius ? 20 : 40;
    int n;
    for (*step = celsius ? 5 : 10; ; *step *= 2) {
        n = 0;
        bool apart = true;
        for (int t = -400; t <= 400; ++t) {
            if (t % *step != 0 || ((t < s_lo || t > s_hi) && t % dashed != 0)) { continue; }
            const int y = temp_grid_row(s, t);
            if (y < top + 2 || y > base - 3) { continue; }
            if (n > 0 && out[n - 1].y - y < TEMP_GRID_MIN_GAP) { apart = false; }
            if (n < 64) { out[n++] = (TempGridLine){ (int16_t) t, (int16_t) y, 0, t % dashed == 0 }; }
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

// The temperature curve changes color on the 0° and the 30° lines' own rows (temp_axis_pad.h
// temp_axis_under_h): over plots, bands and fits, the air's bytes on the whole scale or inside a
// wider one.
static void test_color_rows(void) {
    static const TempAxisRange AIRS[] = { { 0, 250 }, { 40, 250 }, { 0, 180 }, { 60, 200 } };
    static const TempAxisRange FITS[] = { { 0, 250 }, { 0, 90 }, { 110, 250 }, { 30, 170 } };
    static const struct { const char *name; int limit, celsius; } ROWS[] = {
        { "color.freezing_row", TEMP_AXIS_FREEZING_F, 0 }, { "color.hot_row", TEMP_AXIS_HOT_F, 30 },
    };
    for (int r = 0; r < 2; ++r) {
        const int limit = ROWS[r].limit;
        int cases = 0;
        for (int base = 20; base <= 130; base += 11) {
            for (int lo = limit - 72; lo < limit; lo += 5) {
                for (int hi = limit; hi <= limit + 78; hi += 6) {
                    for (int k = 0; k < 16; ++k) {
                        const TempAxisRange air = AIRS[k / 4];
                        const TempMargin m = { MARGIN, MARGIN };
                        const TempAxisFit f = temp_axis_fit_range(FITS[k % 4], m, base, 250);
                        TempGridScale s;
                        if (!temp_grid_scale(base, f.off, f.d, f.span, air.lo, air.hi, lo, hi, true,
                                             &s)) {
                            continue;
                        }
                        const int rows = base - temp_grid_row(&s, ROWS[r].celsius);
                        expect(ROWS[r].name, temp_axis_under_h(f, air, lo, hi, limit),
                               rows < 0 ? 0 : rows > TEMP_AXIS_ALL_UNDER ? TEMP_AXIS_ALL_UNDER
                                                                         : rows);
                        ++cases;
                    }
                }
            }
        }
        expect("color.cases", cases > 20000, 1);
    }
}

static void test_lines(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridSet set;
    // °C on a tall plot (200 rows), -10 .. 30 °C: every 5 °C, dashed at 0 and 20, the lines
    // on the margin rows shown too (7 >= 2, 193 <= 197).
    plot_scale(0, 200, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, true, l);
    expect("c_tall.step", set.step, 5);
    expect_said("c_tall", l, set.n, "0d 20d -5 5 -10 10 15 25 30");
    expect("c_tall.zero_row", l[0].y, 147);
    expect("c_tall.dy", set.dy, 23);
    // The same range on a short plot (40 rows): 5 °C stand 3 rows apart, 10 °C 6; at 20 °C
    // only 0 and 20 show, both dashed.
    plot_scale(0, 40, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 40, s_lo, s_hi, true, l);
    expect("c_short.step", set.step, 20);
    expect_said("c_short", l, set.n, "0d 20d");
    // °F: every 10 °F, dashed at 40 only: 32 °F has no line, 0 °F lies off the plot.
    plot_scale(0, 200, 20, 60, false, &s);
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, false, l);
    expect("f.step", set.step, 10);
    expect_said("f", l, set.n, "40d 20 30 50 60");
    // °F across 0, short: the step doubles to 20, then 40 shows its dashed lines only.
    plot_scale(0, 62, -20, 60, false, &s);
    set = temp_grid_lines(&s, 0, 62, s_lo, s_hi, false, l);
    expect("f_short.step", set.step, 20);
    expect_said("f_short", l, set.n, "0d 40d -20 20 60");
    plot_scale(0, 40, -20, 60, false, &s);
    set = temp_grid_lines(&s, 0, 40, s_lo, s_hi, false, l);
    expect("f_shorter.step", set.step, 40);
    expect_said("f_shorter", l, set.n, "0d 40d");
    // Below 0 only (-25 .. -5 °C): the dashed line at -20 comes first, then the dotted ones
    // nearest 0.
    plot_scale(0, 62, -13, 23, true, &s);
    set = temp_grid_lines(&s, 0, 62, s_lo, s_hi, true, l);
    expect_said("c_neg", l, set.n, "-20d -5 -10 -15 -25");
    // Equally near 0: the lower first.
    plot_scale(0, 120, 14, 50, true, &s);
    set = temp_grid_lines(&s, 0, 120, s_lo, s_hi, true, l);
    expect_said("c_tie", l, set.n, "0d -5 5 -10 10");
    // A line two rows under the top or three over the zero row shows; one nearer does not.
    // -10 .. 0 °C on 0 .. 60: 0 °C on row 7 + 0, -10 °C on row 53.
    plot_scale(0, 60, 14, 32, true, &s);
    set = temp_grid_lines(&s, 0, 60, s_lo, s_hi, true, l);
    expect_said("edge", l, set.n, "0d -5 -10");
    set = temp_grid_lines(&s, 6, 60, s_lo, s_hi, true, l);    // the top 2 rows under row 7: off
    expect_said("edge.top", l, set.n, "-5 -10");
    set = temp_grid_lines(&s, 0, 55, s_lo, s_hi, true, l);    // row 53 two over the zero row: off
    expect_said("edge.base", l, set.n, "0d -5");
    set = temp_grid_lines(&s, 0, 56, s_lo, s_hi, true, l);    // three over: on
    expect_said("edge.base3", l, set.n, "0d -5 -10");
    // Only over the curve's range: never above the high or below the low it names, though the
    // plot's rows hold more. 14 .. 75 °F, the high 24 °C: no line at 25 (the emulator's day).
    plot_scale(0, 120, 14, 75, true, &s);
    expect("range.labels", s_lo * 100 + s_hi, -10 * 100 + 24);
    set = temp_grid_lines(&s, 0, 120, s_lo, s_hi, true, l);
    expect_said("range", l, set.n, "0d 20d -5 5 -10 10 15");
    set = temp_grid_lines(&s, 0, 120, -9, 25, true, l);     // a high of 25: its line shows
    expect_said("range.high_on", l, set.n, "0d 20d -5 5 10 15 25");
    set = temp_grid_lines(&s, 0, 120, 1, 4, true, l);       // no step inside the range:
    expect_said("range.none", l, set.n, "0d 20d");          // the dashed lines the rows show
    set = temp_grid_lines(&s, 0, 120, 0, 0, true, l);       // a range of one value on a line
    expect_said("range.one", l, set.n, "0d 20d");
    // The doubling counts the dashed lines past the range too: -10 .. 30 °C on 40 rows doubles to
    // 20 (0 and 20); with the high at 10 the lines from -10 to 10 stand 3 rows apart, so it
    // doubles there too, to 0 and the dashed 20 past the high, 13 rows apart.
    plot_scale(0, 40, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 40, -10, 10, true, l);
    expect_said("range.doubling", l, set.n, "0d 20d");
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

// The dashed lines past the range: 0 °C under a low of 1 °C and over a high of -1 °C, where the
// plot's rows hold it, as every 20 °C; never a dotted one.
static void test_past_the_range(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridSet set;
    // 33 .. 50 °F (1 .. 10 °C) on 0 .. 60: 46 rows for 17 °F, so 0 °C (32 °F) stands 2.7 rows
    // under the low's margin row, inside the shown rows.
    plot_scale(0, 60, 33, 50, true, &s);
    expect("past_low.labels", s_lo * 100 + s_hi, 1 * 100 + 10);
    set = temp_grid_lines(&s, 0, 60, s_lo, s_hi, true, l);
    expect_said("past_low", l, set.n, "0d 5 10");
    expect("past_low.row", l[0].y <= 60 - TEMP_GRID_ROW_BASE && l[0].y > 60 - MARGIN, 1);
    // A taller plot puts 0 °C under its zero row - 3: no line.
    plot_scale(0, 120, 33, 50, true, &s);
    set = temp_grid_lines(&s, 0, 120, s_lo, s_hi, true, l);
    expect_said("past_low.off", l, set.n, "5 10");
    // -4 .. 31 °F (-20 .. -1 °C) on 0 .. 60: 0 °C a row and a bit over the high's margin row.
    plot_scale(0, 60, -4, 31, true, &s);
    expect("past_high.labels", s_lo * 100 + s_hi, -20 * 100 - 1);
    set = temp_grid_lines(&s, 0, 60, s_lo, s_hi, true, l);
    expect_said("past_high", l, set.n, "0d -20d -5 -10 -15");
    // °F: 0 °F past the low of 2 °F; 32 °F, past the high, is no line.
    plot_scale(0, 60, 2, 31, false, &s);
    set = temp_grid_lines(&s, 0, 60, s_lo, s_hi, false, l);
    expect_said("past_low_f", l, set.n, "0d 10 20 30");
    // A dotted line past the low never shows: 5 °C under a low of 6.
    plot_scale(0, 30, 42, 50, true, &s);   // 5.6 .. 10 °C: the labels 6 and 10
    set = temp_grid_lines(&s, 0, 30, s_lo, s_hi, true, l);
    expect_said("past_low_dotted", l, set.n, "10");
}

// The pipeline a graph with grid lines takes (forecast_layer.c fit_temp_axis, grid_build): the
// air alone on bytes 0 .. 250 = t_min_f .. t_max_f on a plot 0 .. base, its margins `m`, the
// labels the band's ends (f_to_c in °C), the fit THE ONE LINE gives, or with the numbers' ink
// `fit_ink` THE ONE NUMBER (temp_grid_fit_one, its fit range into *taken), or without `taken`
// THE SECOND LINE after them too (the watch's whole fit, temp_grid_fit), and the lines on it,
// their numbers placed by the ink `ink_h` (none with 0). Sets *g, *fit, *n (the lines' count, into
// l) and s_step (the step they stand at); returns how many have a number.
static int s_step;
static int pipeline(int base, TempMargin m, int t_min_f, int t_max_f, bool celsius, int fit_ink,
                    int ink_h, TempGridFit *g, TempAxisFit *fit, TempGridLine *l, int *n,
                    TempAxisRange *taken) {
    const TempAxisRange r = { 0, 250 };
    TempGridLine scratch[TEMP_GRID_MAX_LINES];
    s_lo = celsius ? f_to_c(t_min_f) : t_min_f;
    s_hi = celsius ? f_to_c(t_max_f) : t_max_f;
    *fit = taken ? temp_grid_fit_one(r, m, base, 250, 0, 250, t_min_f, t_max_f, s_lo, s_hi, celsius,
                                     fit_ink, scratch, g, taken)
                 : temp_grid_fit(r, m, base, 250, 0, 250, t_min_f, t_max_f, s_lo, s_hi, celsius,
                                 fit_ink, scratch, g);
    *n = 0;
    TempGridScale s;
    if (!g->ok || !temp_grid_scale(base, fit->off, fit->d, fit->span, g->g_lo, g->g_hi,
                                   g->t_min_f, g->t_max_f, celsius, &s)) {
        return 0;
    }
    const TempGridSet set = temp_grid_lines(&s, 0, base, g->low, g->high, celsius, l);
    *n = set.n;
    s_step = set.step;
    return ink_h ? temp_grid_numbers(l, set, 0, base, ink_h) : 0;
}

// THE ONE LINE's and THE ONE NUMBER's pipeline (pipeline, without THE SECOND LINE).
static int numbered(int base, TempMargin m, int t_min_f, int t_max_f, bool celsius, int fit_ink,
                    int ink_h, TempGridFit *g, TempAxisFit *fit, TempGridLine *l, int *n) {
    TempAxisRange taken;
    return pipeline(base, m, t_min_f, t_max_f, celsius, fit_ink, ink_h, g, fit, l, n, &taken);
}

// The whole pipeline, THE SECOND LINE with it, the numbers placed in the ink they are fitted by.
static int drawn(int base, TempMargin m, int t_min_f, int t_max_f, bool celsius, int ink_h,
                 TempGridFit *g, TempAxisFit *fit, TempGridLine *l, int *n) {
    return pipeline(base, m, t_min_f, t_max_f, celsius, ink_h, ink_h, g, fit, l, n, NULL);
}

// THE ONE LINE's pipeline: the margins the inset, no numbers. Sets *g; returns the lines' count
// into l.
static int widened(int base, int t_min_f, int t_max_f, bool celsius, TempGridFit *g,
                   TempAxisFit *fit, TempGridLine *l) {
    int n;
    numbered(base, (TempMargin){ MARGIN, MARGIN }, t_min_f, t_max_f, celsius, 0, 0, g, fit, l,
             &n);
    return n;
}

// Whether the lines' range is the one the labels name, s_lo .. s_hi (numbered's last): nothing
// widened. A widened end lies past its label.
static bool unwidened(const TempGridFit *g) {
    return g->low == s_lo && g->high == s_hi;
}

// Whether two fits are the same.
static bool fit_eq(TempAxisFit a, TempAxisFit b) {
    return a.off == b.off && a.d == b.d && a.span == b.span;
}

// Whether two fits and the lines' bands and ranges on them are the same.
static bool same_fit(TempAxisFit a, TempAxisFit b, const TempGridFit *ga, const TempGridFit *gb) {
    return fit_eq(a, b) && ga->ok == gb->ok && ga->low == gb->low && ga->high == gb->high
           && ga->g_lo == gb->g_lo && ga->g_hi == gb->g_hi && ga->t_min_f == gb->t_min_f
           && ga->t_max_f == gb->t_max_f;
}

// Whether `fit` is the curve's own fit on the margins m of a plot `base` rows tall: the one
// the graph takes with Grid lines off (temp_axis_pad.h temp_axis_fit_range, the air on bytes
// 0 .. 250).
static bool own_fit(TempAxisFit fit, TempMargin m, int base) {
    return fit_eq(fit, temp_axis_fit_range((TempAxisRange){ 0, 250 }, m, base, 250));
}

// The screen row byte `byte` of the curve stands on, on the fit in a plot whose zero row is
// `base` (temp_axis_pad.h temp_axis_rows, without its hold to the plot's rows).
static int curve_row(TempAxisFit fit, int base, int byte) {
    return base - (fit.off + byte * fit.d / fit.span);
}

// THE ONE LINE (the owner, 14 Dec): where the curve's own fit shows a line, nothing widens and
// the curve keeps that fit exactly, as with Grid lines off; where it shows none, the range
// widens to the one nearest line past the low or the high, the nearer (the lower on a tie),
// never both, and the fit widens with it, so that line takes its margin row.
static void test_one_line(void) {
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridFit g;
    TempAxisFit fit;
    const TempMargin m = { MARGIN, MARGIN };
    int n;
    // Miami, 14 Dec: a 24 h graph in °C whose high and low, 27 and 24 (81 and 75 °F), name the
    // band, on emery's 24-hour plot (62 rows, screen rows 142 .. 204). 25 shows on the curve's
    // own fit: nothing widens.
    n = widened(62, 75, 81, true, &g, &fit, l);
    expect("miami.unwidened", unwidened(&g), 1);
    expect("miami.fit", own_fit(fit, m, 62), 1);
    expect_said("miami", l, n, "25");
    expect("miami.row", l[0].y, 39);
    // No line on the curve's own fit: 26 .. 29 °C (79 .. 84 °F) holds no multiple of 5; 25 lies 1
    // under the low and 30 1 over the high, so the lower alone, 25, on the row past its margin row
    // (the fit's offset rounds the negative byte's rows towards 0). The curve keeps its shape on
    // a scale a degree taller, between the margin rows.
    n = widened(62, 79, 84, true, &g, &fit, l);
    expect("noline.range", g.low * 100 + g.high, 25 * 100 + 29);
    expect_said("noline", l, n, "25");
    expect("noline.row", l[0].y, 62 - MARGIN + 1);
    expect("noline.curve_top", curve_row(fit, 62, 250), MARGIN + 1);
    expect("noline.span", fit.span, 350);   // 25 °C (77 °F) on byte -100
    // 26 .. 28 °C (79 .. 82 °F): 25 lies 1 under the low, 30 2 over the high: the low.
    n = widened(62, 79, 82, true, &g, &fit, l);
    expect("nearer_low.range", g.low * 100 + g.high, 25 * 100 + 28);
    expect_said("nearer_low", l, n, "25");
    // 12 .. 14 °C (54 .. 58 °F; the labels 12 and 14): 15 lies 1 over the high, 10 2 under the
    // low: the high alone, to 15, on its margin row or a row inside it, on a tall plot and a short
    // one.
    n = widened(200, 54, 58, true, &g, &fit, l);
    expect("narrow_c.range", g.low * 100 + g.high, 12 * 100 + 15);
    expect_said("narrow_c", l, n, "15");
    expect("narrow_c.row", l[0].y >= MARGIN && l[0].y <= MARGIN + 1, 1);
    expect("narrow_c.span", fit.span, 313);   // bytes 0 .. 313 (59 °F, ceil)
    n = widened(40, 54, 58, true, &g, &fit, l);
    expect_said("narrow_c.short", l, n, "15");
    // 53 .. 57 °F: 50 and 60 lie 3 past: the lower.
    n = widened(200, 53, 57, false, &g, &fit, l);
    expect("narrow_f.range", g.low * 100 + g.high, 50 * 100 + 57);
    expect_said("narrow_f", l, n, "50");
    expect("narrow_f.row", l[0].y >= 200 - MARGIN && l[0].y <= 200 - MARGIN + 1, 1);
    n = widened(40, 53, 57, false, &g, &fit, l);
    expect_said("narrow_f.short", l, n, "50");
    // One line between the low and the high is enough: 8 .. 12 °C (46 .. 54 °F) and 9 .. 13 °C
    // (48 .. 55 °F) show 10, and nothing widens.
    n = widened(120, 46, 54, true, &g, &fit, l);
    expect("one.unwidened", unwidened(&g), 1);
    expect("one.fit", own_fit(fit, m, 120), 1);
    expect_said("one", l, n, "10");
    n = widened(120, 48, 55, true, &g, &fit, l);
    expect("one_high.unwidened", unwidened(&g), 1);
    expect_said("one_high", l, n, "10");
    // The owner's 5-day graph (7 Dec): 0.6 .. 5 °C (33 .. 41 °F; the labels 1 and 5). 5 shows on
    // the top margin row, so nothing widens; 0 °C, under the plot's rows, shows no line.
    n = widened(100, 33, 41, true, &g, &fit, l);
    expect("owner.unwidened", unwidened(&g), 1);
    expect_said("owner", l, n, "5");
    // A dashed line past the low is a line too (0 °C under 1 .. 4 °C on a short plot): nothing
    // widens.
    n = widened(38, 33, 39, true, &g, &fit, l);
    expect("dashed_shown.unwidened", unwidened(&g), 1);
    expect_said("dashed_shown", l, n, "0d");
    // Lines a step apart: nothing widens either, the fit is the curve's own.
    n = widened(120, 41, 59, true, &g, &fit, l);   // 5 .. 15 °C
    expect("two.unwidened", unwidened(&g), 1);
    expect("two.fit", own_fit(fit, m, 120), 1);
    expect_said("two", l, n, "5 10 15");
    // A plot that shows no row widens nothing.
    n = widened(4, 54, 58, true, &g, &fit, l);
    expect("no_rows", unwidened(&g) && n == 0, 1);
    // The shortest plots widen one end too: 12 .. 14 °C on 20 rows, to 15.
    n = widened(20, 54, 58, true, &g, &fit, l);
    expect("short.range", g.low * 100 + g.high, 12 * 100 + 15);
    expect_said("short", l, n, "15");
}

// THE FLAT BAND: the air the same every hour sent, 10.0 °C (50 °F on byte 125, the phone's flat
// band): one °F a byte through the curve's byte, and the range widens to 5 and 15 either side
// of it; the curve, on 125, lands between them.
static void test_flat(void) {
    int g_lo = 125, g_hi = 125, t_min = 50, t_max = 50;
    expect("flat_band", temp_grid_flat_band(&g_lo, &g_hi, &t_min, &t_max, 125, 125), true);
    expect("flat_band.bytes", g_lo * 1000 + g_hi, 125 * 1000 + 126);
    expect("flat_band.temps", t_min * 1000 + t_max, 50 * 1000 + 51);
    g_lo = 250; g_hi = 250; t_min = 50; t_max = 50;
    temp_grid_flat_band(&g_lo, &g_hi, &t_min, &t_max, 255, 255);
    expect("flat_band.top", g_lo * 1000 + g_hi, 254 * 1000 + 255);
    expect("flat_band.top_temps", t_min * 1000 + t_max, 49 * 1000 + 50);
    g_lo = 0; g_hi = 250; t_min = 40; t_max = 60;
    expect("flat_band.slope", temp_grid_flat_band(&g_lo, &g_hi, &t_min, &t_max, 125, 125), false);
    g_lo = 125; g_hi = 125; t_min = 50; t_max = 50;
    expect("flat_band.fit_wide", temp_grid_flat_band(&g_lo, &g_hi, &t_min, &t_max, 100, 140),
           false);
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridFit g;
    const TempMargin m = { MARGIN, MARGIN };
    for (int base = 40; base <= 200; base += 160) {
        const TempAxisFit fit = temp_grid_fit((TempAxisRange){ 125, 125 }, m, base, 250, 125, 125,
                                              50, 50, 10, 10, true, 0, l, &g);
        expect("flat.range", g.low * 100 + g.high, 5 * 100 + 15);
        expect("flat.fit", fit.span, 134 - 116);   // 41 °F .. 59 °F, a byte a °F from 125
        TempGridScale s;
        expect("flat.scale", temp_grid_scale(base, fit.off, fit.d, fit.span, g.g_lo, g.g_hi,
                                             g.t_min_f, g.t_max_f, true, &s), true);
        const TempGridSet set = temp_grid_lines(&s, 0, base, g.low, g.high, true, l);
        expect_said("flat", l, set.n, "5 10 15");
        // The curve's byte, 125, on its row: midway between the two margin rows.
        const int curve = curve_row(fit, base, 125);
        expect("flat.curve", curve == temp_grid_row(&s, 10), 1);
    }
    // In °F: 50 °F is a line; 40 and 60 either side.
    temp_grid_fit((TempAxisRange){ 125, 125 }, m, 120, 250, 125, 125, 50, 50, 50, 50, false, 0,
                  l, &g);
    expect("flat_f.range", g.low * 100 + g.high, 40 * 100 + 60);
    // A flat band whose fit is wider (a feels-like line about it) has no scale: no lines.
    temp_grid_fit((TempAxisRange){ 100, 140 }, m, 120, 250, 125, 125, 50, 50, 10, 10, true, 0,
                  l, &g);
    expect("flat.no_scale", g.ok, 0);
}

// The bytes of a temperature on the band: the scale's b(t), rounded down or up.
static void test_byte(void) {
    expect("byte.f_lo", temp_grid_byte(0, 250, 40, 80, 40, false, false), 0);
    expect("byte.f_hi", temp_grid_byte(0, 250, 40, 80, 80, false, true), 250);
    expect("byte.f_mid", temp_grid_byte(0, 250, 40, 80, 61, false, false), 131);   // 131.25
    expect("byte.f_mid_up", temp_grid_byte(0, 250, 40, 80, 61, false, true), 132);
    expect("byte.below", temp_grid_byte(0, 250, 54, 58, 50, false, false), -250);
    expect("byte.c", temp_grid_byte(0, 250, 54, 58, 15, true, true), 313);         // 312.5
    expect("byte.c_neg", temp_grid_byte(0, 250, 33, 41, 0, true, false), -32);     // -31.25
    // Every byte of the band reads back to a temperature whose byte rounds to it.
    for (int t = 20; t <= 90; ++t) {
        const int lo = temp_grid_byte(0, 250, 20, 90, t, false, false);
        const int hi = temp_grid_byte(0, 250, 20, 90, t, false, true);
        expect("byte.round", hi - lo <= 1 && lo <= hi, 1);
    }
}

// Over many plots and bands: where the curve's own fit shows a line, nothing widens and the fit
// is the curve's own; where it shows none, the nearer end widens (the lower on a tie), never
// both, and the widened range holds one line, the widened end's, on its margin row or a row from
// it (past the low's, inside the high's), the curve's band between the margin rows.
static void test_one_line_sweep(void) {
    TempGridLine l[TEMP_GRID_MAX_LINES], own[TEMP_GRID_MAX_LINES];
    TempGridFit g;
    TempAxisFit fit;
    TempGridScale s;
    const TempMargin m = { MARGIN, MARGIN };
    int cases = 0, kept = 0, moved = 0;
    for (int celsius = 0; celsius <= 1; ++celsius) {
        const int step = celsius ? TEMP_GRID_STEP_C : TEMP_GRID_STEP_F;
        for (int base = 20; base <= 228; base += 3) {
            for (int t_min = -40; t_min <= 100; t_min += 3) {
                for (int span = 1; span <= 12; ++span) {
                    const int n = widened(base, t_min, t_min + span, celsius, &g, &fit, l);
                    ++cases;
                    if (!g.ok || !plot_scale(0, base, t_min, t_min + span, celsius, &s)) {
                        continue;
                    }
                    // The lines the curve's own fit shows (plot_scale: the same fit).
                    const TempGridSet set = temp_grid_lines(&s, 0, base, s_lo, s_hi, celsius, own);
                    if (set.n > 0 || unwidened(&g)) {
                        ++kept;
                        if (set.n == 0 || !unwidened(&g) || !own_fit(fit, m, base)) {
                            printf("FAIL one line c=%d base=%d %d..%d: %d lines, %d .. %d\n",
                                   celsius, base, t_min, t_min + span, set.n, g.low, g.high);
                            s_failures++;
                        }
                        continue;
                    }
                    ++moved;
                    const int under = (int) (temp_grid_ceil_div(s_lo, step) - 1) * step;
                    const int over = (int) (temp_grid_floor_div(s_hi, step) + 1) * step;
                    const bool low = s_lo - under <= over - s_hi;
                    if (g.low != (low ? under : s_lo) || g.high != (low ? s_hi : over)) {
                        printf("FAIL one line c=%d base=%d %d..%d: %d .. %d\n", celsius, base,
                               t_min, t_min + span, g.low, g.high);
                        s_failures++;
                    }
                    int in = 0, row = 0;
                    for (int i = 0; i < n; ++i) {
                        if (l[i].t >= g.low && l[i].t <= g.high) { ++in; row = l[i].y; }
                    }
                    expect("sweep.one", in, 1);
                    expect("sweep.row", low ? row == base - MARGIN || row == base - MARGIN + 1
                                            : row == MARGIN || row == MARGIN + 1, 1);
                    expect("sweep.curve_top", curve_row(fit, base, 250) >= MARGIN, 1);
                    expect("sweep.curve_low", curve_row(fit, base, 0) <= base - MARGIN, 1);
                }
            }
        }
    }
    expect("sweep.cases", cases > 10000, 1);
    expect("sweep.kept", kept > 10000, 1);
    expect("sweep.moved", moved > 10000, 1);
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
                        if (l[i].t != r[i].t || l[i].y != r[i].y || l[i].dashed != r[i].dashed) {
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
    expect("every.20", temp_grid_every(20, TEMP_GRID_INK_H), 1);
    expect("every.19", temp_grid_every(19, TEMP_GRID_INK_H), 2);
    expect("every.10", temp_grid_every(10, TEMP_GRID_INK_H), 2);
    expect("every.9", temp_grid_every(9, TEMP_GRID_INK_H), 4);
    expect("every.one_line", temp_grid_every(INT16_MAX, TEMP_GRID_INK_H), 1);
    // In Gothic 18 (a 5-day graph): its ink (11 rows) and 6 clear rows, 17 rows.
    expect("every.small.17", temp_grid_every(17, TEMP_GRID_INK_H_SMALL), 1);
    expect("every.small.16", temp_grid_every(16, TEMP_GRID_INK_H_SMALL), 2);
    expect("every.small.9", temp_grid_every(9, TEMP_GRID_INK_H_SMALL), 2);
    expect("every.small.8", temp_grid_every(8, TEMP_GRID_INK_H_SMALL), 4);   // the closest lines
    expect("every.small.one_line", temp_grid_every(INT16_MAX, TEMP_GRID_INK_H_SMALL), 1);
    // from: 0 if shown, else the first dashed line, else the lowest.
    const TempGridLine with0[] = { { 0, 50, 0, true }, { 20, 30, 0, true }, { -5, 55, 0, false } };
    expect("from.zero", temp_grid_from(with0, 3), 0);
    const TempGridLine dashed[] = { { -20, 50, 0, true }, { -5, 20, 0, false }, { -25, 60, 0, false } };
    expect("from.dashed", temp_grid_from(dashed, 3), -20);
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
    expect("tall.placed", temp_grid_numbers(l, set, 0, 200, TEMP_GRID_INK_H), 8);
    expect_numbers("tall", l, set.n,
                   "0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:1");
    // 30 °C the ink must not leave the plot: at row 7 its ink would start on row 1, fine;
    // on a plot starting at row 3 it would leave it.
    set = temp_grid_lines(&s, 3, 200, s_lo, s_hi, true, l);
    temp_grid_numbers(l, set, 3, 200, TEMP_GRID_INK_H);
    expect_numbers("tall.top", l, set.n,
                   "0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:-");
    // Lines 16 rows apart: every other one has its number, counted from 0 (-10's ink would
    // reach the zero row).
    plot_scale(0, 80, 14, 50, true, &s);   // -10 .. 10 °C, 66 rows for 20 degrees
    set = temp_grid_lines(&s, 0, 80, s_lo, s_hi, true, l);
    expect("half.step", set.step, 5);
    expect("half.dy", set.dy, 16);
    temp_grid_numbers(l, set, 0, 80, TEMP_GRID_INK_H);
    expect_numbers("half", l, set.n, "0:34 -5:- 5:- -10:- 10:1");
    // 9 rows apart: every fourth.
    plot_scale(0, 50, 14, 50, true, &s);   // -10 .. 10 °C, 36 rows for 20 degrees
    set = temp_grid_lines(&s, 0, 50, s_lo, s_hi, true, l);
    expect("quarter.dy", set.dy, 9);
    temp_grid_numbers(l, set, 0, 50, TEMP_GRID_INK_H);
    expect_numbers("quarter", l, set.n, "0:19 -5:- 5:- -10:- 10:-");
    // Counted from the dashed line where 0 is not shown: -20 °C, then -30, never -25 or -15.
    plot_scale(0, 100, -22, -4, true, &s);   // -30 .. -20 °C
    set = temp_grid_lines(&s, 0, 100, s_lo, s_hi, true, l);
    temp_grid_numbers(l, set, 0, 100, TEMP_GRID_INK_H);
    expect_said("dashed_from", l, set.n, "-20d -25 -30");
    expect("dashed_from.dy", set.dy >= 17, 1);
    plot_scale(0, 70, -40, 4, true, &s);   // -40 .. -15.6 °C, the high -16: no line at -15
    set = temp_grid_lines(&s, 0, 70, s_lo, s_hi, true, l);
    temp_grid_numbers(l, set, 0, 70, TEMP_GRID_INK_H);
    expect_said("dashed_from2", l, set.n, "-20d -40d -25 -30 -35");
    expect("dashed_from2.every", temp_grid_every(set.dy, TEMP_GRID_INK_H), 2);
    expect_numbers("dashed_from2", l, set.n, "-20:12 -40:- -25:- -30:35 -35:-");
    // A number too near one placed before it is left out, though the rhythm names it.
    TempGridLine tight[] = { { 0, 50, 0, true }, { 40, 34, 0, true }, { 80, 18, 0, false } };
    const TempGridSet ts = { 3, 40, 16 };   // the rhythm says every other: 0 and 80
    temp_grid_numbers(tight, ts, 0, 100, TEMP_GRID_INK_H);
    expect_numbers("tight", tight, 3, "0:44 40:- 80:12");
    TempGridLine tight2[] = { { 0, 50, 0, true }, { 40, 30, 0, true }, { 80, 36, 0, false } };
    const TempGridSet ts2 = { 3, 40, 20 };  // every line, but 80's ink 14 rows from 0's
    temp_grid_numbers(tight2, ts2, 0, 100, TEMP_GRID_INK_H);
    expect_numbers("tight2", tight2, 3, "0:44 40:24 80:-");
    // An empty set places nothing.
    const TempGridSet none = { 0, 5, INT16_MAX };
    expect("none", temp_grid_numbers(l, none, 0, 100, TEMP_GRID_INK_H), 0);
}

// The numbers in Gothic 18 (a 5-day graph: temp_grid.h THE SIZES), by its ink, 11 rows.
static void test_numbers_small(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridSet set;
    // The tall plot of test_numbers: each number centred with its line on the ink's 6th row (ink
    // 5 rows over it), and -10 °C's ink, 188 .. 198, now clear of the zero row.
    plot_scale(0, 200, 14, 86, true, &s);
    set = temp_grid_lines(&s, 0, 200, s_lo, s_hi, true, l);
    expect("small.placed", temp_grid_numbers(l, set, 0, 200, TEMP_GRID_INK_H_SMALL), 9);
    expect_numbers("small", l, set.n,
                   "0:142 20:49 -5:165 5:119 -10:188 10:95 15:72 25:26 30:2");
    // Lines 18 rows apart (0 °C on row 43): every line its number in Gothic 18; in Gothic 24
    // every other one, and -10 °C's ink (73 .. 86) would reach the zero row.
    plot_scale(0, 86, 14, 50, true, &s);   // -10 .. 10 °C, 72 rows for 20 degrees
    set = temp_grid_lines(&s, 0, 86, s_lo, s_hi, true, l);
    expect("small.dy", set.dy, 18);
    temp_grid_numbers(l, set, 0, 86, TEMP_GRID_INK_H_SMALL);
    expect_numbers("small.every_line", l, set.n, "0:38 -5:56 5:20 -10:74 10:2");
    temp_grid_numbers(l, set, 0, 86, TEMP_GRID_INK_H);
    expect_numbers("large.every_other", l, set.n, "0:37 -5:- 5:- -10:- 10:1");
    // Two numbers 17 rows apart in Gothic 18 (its ink and 6 clear rows) both show; 16 apart, the
    // one placed later is left out.
    TempGridLine tight[] = { { 0, 50, 0, true }, { 40, 34, 0, true }, { 80, 33, 0, false } };
    const TempGridSet ts = { 3, 40, 16 };   // every other line: 0 and 80, 17 rows apart
    temp_grid_numbers(tight, ts, 0, 100, TEMP_GRID_INK_H_SMALL);
    expect_numbers("small.tight", tight, 3, "0:45 40:- 80:28");
    tight[2].y = 34;                        // 80 on 40's row: 16 rows from 0
    temp_grid_numbers(tight, ts, 0, 100, TEMP_GRID_INK_H_SMALL);
    expect_numbers("small.tight16", tight, 3, "0:45 40:- 80:-");
}

// Every plot's numbers in both sizes: each centred on its line, its ink and its outline inside the
// plot's rows (the outline off the zero row's axis line), at least its ink and 6 clear rows from
// every other, and only on a line the rhythm names.
static void test_numbers_sweep(void) {
    TempGridScale s;
    TempGridLine l[TEMP_GRID_MAX_LINES];
    int cases = 0, placed = 0;
    for (int small = 0; small <= 1; ++small) {
        const int ink_h = temp_grid_ink_h(small);
        for (int celsius = 0; celsius <= 1; ++celsius) {
            for (int rows = 20; rows <= 220; rows += 7) {
                for (int lo_f = -40; lo_f <= 100; lo_f += 9) {
                    for (int span_f = 1; span_f <= 120; span_f += 7) {
                        const int top = 4, base = top + rows;
                        if (!plot_scale(top, base, lo_f, lo_f + span_f, celsius, &s)) { continue; }
                        const TempGridSet set = temp_grid_lines(&s, top, base, s_lo, s_hi,
                                                                celsius, l);
                        placed += temp_grid_numbers(l, set, top, base, ink_h);
                        if (set.n == 0) { continue; }
                        ++cases;
                        const int every = temp_grid_every(set.dy, ink_h);
                        const int from = temp_grid_from(l, set.n);
                        for (int i = 0; i < set.n; ++i) {
                            if (l[i].ink == TEMP_GRID_NO_NUMBER) { continue; }
                            expect("sweep.centred", l[i].ink, l[i].y - (ink_h - 1) / 2);
                            expect("sweep.top", l[i].ink - TEMP_GRID_OUTLINE >= top, 1);
                            expect("sweep.base", l[i].ink + ink_h + TEMP_GRID_OUTLINE <= base, 1);
                            expect("sweep.rhythm", ((l[i].t - from) / set.step) % every, 0);
                            for (int j = 0; j < i; ++j) {
                                if (l[j].ink == TEMP_GRID_NO_NUMBER) { continue; }
                                const int d = l[i].ink - l[j].ink;
                                if ((d < 0 ? -d : d) < ink_h + TEMP_GRID_NUM_GAP) {
                                    expect("sweep.apart", d, ink_h + TEMP_GRID_NUM_GAP);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    expect("sweep.cases", cases > 2000, 1);
    expect("sweep.placed", placed > 5000, 1);
}

// THE ONE NUMBER's margins: the rows a number needs with its line on a margin row, its ink
// inside the plot's rows; a larger margin (an anchored edge's) kept.
static void test_number_margins(void) {
    const TempMargin inset = { MARGIN, MARGIN };
    TempMargin m = temp_grid_margins(inset, TEMP_GRID_INK_H);
    expect("margins.g24", m.top * 100 + m.bottom, 7 * 100 + 9);   // 7 over, 9 under
    m = temp_grid_margins(inset, TEMP_GRID_INK_H_SMALL);
    expect("margins.g18", m.top * 100 + m.bottom, 7 * 100 + 7);   // 6 over, 7 under: the inset
    m = temp_grid_margins((TempMargin){ 0, 0 }, TEMP_GRID_INK_H);
    expect("margins.g24_rows", m.top * 100 + m.bottom, 7 * 100 + 9);
    m = temp_grid_margins((TempMargin){ 0, 0 }, TEMP_GRID_INK_H_SMALL);
    expect("margins.g18_rows", m.top * 100 + m.bottom, 6 * 100 + 7);
    m = temp_grid_margins((TempMargin){ MARGIN, 24 }, TEMP_GRID_INK_H);   // rain bars at the bottom
    expect("margins.anchored", m.top * 100 + m.bottom, 7 * 100 + 24);
    m = temp_grid_margins(inset, 0);                                     // Grid line values Off
    expect("margins.off", m.top * 100 + m.bottom, 7 * 100 + 7);
    // A line on either margin row: its number's outline from the plot's top row, or down to the
    // row over its zero row (the axis line), as THE NUMBERS place it. A row further out its ink
    // still fits, but its outline would stand on the axis line or over the plot: it is left out.
    for (int small = 0; small <= 1; ++small) {
        const int ink_h = temp_grid_ink_h(small), base = 100;
        m = temp_grid_margins((TempMargin){ 0, 0 }, ink_h);
        TempGridLine l[2] = { { 0, (int16_t) (base - m.bottom), 0, true },
                              { 40, (int16_t) m.top, 0, true } };
        const TempGridSet set = { 2, 40, base - m.bottom - m.top };
        expect("margins.both_fit", temp_grid_numbers(l, set, 0, base, ink_h), 2);
        expect("margins.low_outline", l[0].ink + ink_h - 1 + TEMP_GRID_OUTLINE, base - 1);
        expect("margins.top_outline", l[1].ink - TEMP_GRID_OUTLINE, 0);
        l[0].y = (int16_t) (base - m.bottom + 1);
        expect("margins.on_axis", temp_grid_numbers(l, set, 0, base, ink_h), 1);
        expect_numbers("margins.on_axis", l, 1, "0:-");
        expect("margins.on_axis.ink", l[0].y - (ink_h - 1) / 2 + ink_h, base);   // its ink fits
        l[0].y = (int16_t) (base - m.bottom);
        l[1].y = (int16_t) (m.top - 1);
        expect("margins.over_top", temp_grid_numbers(l, set, 0, base, ink_h), 1);
        expect("margins.over_top.ink", l[1].y - (ink_h - 1) / 2, 0);              // its ink fits
        expect("margins.over_top.left_out", l[1].ink, TEMP_GRID_NO_NUMBER);
    }
}

// A graph whose fit THE ONE NUMBER keeps (numbered, with the numbers' ink ink_h for the fit and
// the numbers): one number prints, the lines' numbers are `want` ("t:ink" words), nothing widens,
// and the fit is the curve's own on the margins `own` (m, or the numbers' margins where they lift
// a number without widening).
static void expect_kept(const char *name, int base, TempMargin m, int t_min_f, int t_max_f,
                        bool celsius, int ink_h, TempMargin own, const char *want) {
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridFit g;
    TempAxisFit fit;
    int n;
    char at[64];
    snprintf(at, sizeof(at), "%s.placed", name);
    expect(at, numbered(base, m, t_min_f, t_max_f, celsius, ink_h, ink_h, &g, &fit, l, &n), 1);
    expect_numbers(name, l, n, want);
    snprintf(at, sizeof(at), "%s.fit", name);
    expect(at, unwidened(&g) && own_fit(fit, own, base), 1);
}

// THE ONE NUMBER (the owner, 14 Dec): while the lines print numbers, one number is enough too.
// Where the fit THE ONE LINE gives prints one, it stays; else the numbers' margins make room for
// one, where they leave the curve its rows.
static void test_one_number(void) {
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridFit g, g0;
    TempAxisFit fit, fit0;
    const TempMargin m = { MARGIN, MARGIN };
    const TempMargin mn = temp_grid_margins(m, TEMP_GRID_INK_H);   // 7 over, 9 under
    int n;
    // Oslo, 11 Dec: a 24 h graph in °F whose high and low, 31 and 22, name the band, on a plot of
    // 62 rows. 30 shows with its number on the curve's own fit, in either size: it stays.
    expect_kept("oslo", 62, m, 22, 31, false, TEMP_GRID_INK_H, m, "30:7");
    expect_kept("oslo.small", 62, m, 22, 31, false, TEMP_GRID_INK_H_SMALL, m, "30:8");
    // The same day in °C (-6 .. -1, the labels' f_to_c): 0 (dashed, past the high) stands on row
    // 2, the lines' first, its number out of the plot; -5's prints: the fit stays.
    expect_kept("oslo_c", 62, m, 22, 31, true, TEMP_GRID_INK_H, m, "0:- -5:44");
    // Miami, 14 Dec (24 .. 27 °C): 25's number prints on the curve's own fit, in either size.
    expect_kept("miami", 62, m, 75, 81, true, TEMP_GRID_INK_H, m, "25:33");
    expect_kept("miami.small", 62, m, 75, 81, true, TEMP_GRID_INK_H_SMALL, m, "25:34");
    // No line on the curve's own fit (26 .. 29 °C): THE ONE LINE widens the low to 25, on the row
    // past its margin row, where its Gothic 24 number would reach the zero row: none. On the
    // numbers' margins the low widens to 25 exactly on its margin row, 53, and its number prints,
    // its outline down to row 61, over the axis line.
    expect("noline.lines", numbered(62, m, 79, 84, true, 0, TEMP_GRID_INK_H, &g0, &fit0, l, &n),
           0);
    expect_numbers("noline.lines", l, n, "25:-");
    expect("noline", numbered(62, m, 79, 84, true, TEMP_GRID_INK_H, TEMP_GRID_INK_H, &g, &fit, l,
                              &n), 1);
    expect("noline.range", g.low * 100 + g.high, 25 * 100 + 29);
    expect_numbers("noline", l, n, "25:47");
    expect("noline.margin_row", l[0].y, 62 - mn.bottom);
    expect("noline.outline", l[0].ink + TEMP_GRID_INK_H - 1 + TEMP_GRID_OUTLINE, 61);
    // The curve keeps its shape on the straight line through 25 and 29 °C: its highest byte on
    // the top margin row.
    expect("noline.curve_top", curve_row(fit, 62, 250), mn.top);
    // In Gothic 18 (a 5-day graph's numbers) too: on THE ONE LINE's fit 25 stands a row past its
    // margin row, where its number's outline would stand on the axis line. The numbers' margins are
    // the inset's 7 rows there, and their exact fit puts 25 on its margin row, where it prints.
    expect("noline.small.lines", numbered(62, m, 79, 84, true, 0, TEMP_GRID_INK_H_SMALL, &g0, &fit0,
                                          l, &n), 0);
    expect_numbers("noline.small.lines", l, n, "25:-");
    expect("noline.small", numbered(62, m, 79, 84, true, TEMP_GRID_INK_H_SMALL,
                                    TEMP_GRID_INK_H_SMALL, &g, &fit, l, &n), 1);
    expect_numbers("noline.small", l, n, "25:50");
    expect("noline.small.margin_row", l[0].y, 62 - MARGIN);
    // 25 .. 28 °C (77 .. 82 °F): 25 shows on its margin row, 55, so nothing widens, but its
    // Gothic 24 number would reach the zero row. The numbers' margins lift it two rows without
    // widening, and it prints; in Gothic 18 it prints on the curve's own fit.
    expect("low_line.lines", numbered(62, m, 77, 82, true, 0, TEMP_GRID_INK_H, &g0, &fit0, l, &n),
           0);
    expect_numbers("low_line.lines", l, n, "25:-");
    expect_kept("low_line", 62, m, 77, 82, true, TEMP_GRID_INK_H, mn, "25:47");
    expect_kept("low_line.small", 62, m, 77, 82, true, TEMP_GRID_INK_H_SMALL, m, "25:50");
    // The code review's case (14 Dec): 24.9 .. 27 °C, which the phone sends as 77 .. 81 °F, with
    // the rain bars anchoring the bottom edge of a plot of 64 rows, whose margin there is 8 rows
    // (temp_axis_margin). 25 stands on that margin row, 8 rows over the zero row, where its Gothic 24
    // number's ink would end on the row over the zero row and its outline would stand on the axis
    // line: it doesn't print there. On the numbers' margins 25 stands a row higher, and its number
    // prints, its outline over the axis line.
    const TempMargin bars = temp_axis_margins(MARGIN, 64, TEMP_AXIS_ANCHOR_BOTTOM);
    expect("axis.margin", bars.bottom, 8);
    expect("axis.lines", numbered(64, bars, 77, 81, true, 0, TEMP_GRID_INK_H, &g0, &fit0, l, &n), 0);
    expect_numbers("axis.lines", l, n, "25:-");
    expect("axis.lines.row", l[0].y, 64 - bars.bottom);
    expect("axis", numbered(64, bars, 77, 81, true, TEMP_GRID_INK_H, TEMP_GRID_INK_H, &g, &fit, l,
                            &n), 1);
    expect_numbers("axis", l, n, "25:49");
    expect("axis.outline", l[0].ink + TEMP_GRID_INK_H - 1 + TEMP_GRID_OUTLINE, 64 - 1);
    expect("axis.range", g.low * 100 + g.high, 25 * 100 + 27);
    expect("axis.fit", own_fit(fit, temp_grid_margins(bars, TEMP_GRID_INK_H), 64), 1);
    // A dashed line past the low shows, its number too near the zero row (0 °C under 1 .. 4 °C on
    // 38 rows): the low widens to it, so it takes its margin row: the numbers' 9 rows in Gothic
    // 24, the inset's 7 in Gothic 18, whose margins those are already.
    expect("dashed.lines", numbered(38, m, 33, 39, true, 0, TEMP_GRID_INK_H, &g0, &fit0, l, &n),
           0);
    expect("dashed", numbered(38, m, 33, 39, true, TEMP_GRID_INK_H, TEMP_GRID_INK_H, &g, &fit, l,
                              &n), 1);
    expect("dashed.range", g.low * 100 + g.high, 0 * 100 + 4);
    expect_numbers("dashed", l, n, "0:23");
    expect("dashed.row", l[0].y, 38 - mn.bottom);
    expect("dashed.small", numbered(38, m, 33, 39, true, TEMP_GRID_INK_H_SMALL,
                                    TEMP_GRID_INK_H_SMALL, &g, &fit, l, &n), 1);
    expect("dashed.small.range", g.low * 100 + g.high, 0 * 100 + 4);
    expect_numbers("dashed.small", l, n, "0:26");
    expect("dashed.small.row", l[0].y, 38 - MARGIN);
    // Lines too near for a number each, one of them printing: the fit stays. 10 .. 26 °C (50 ..
    // 78 °F) on 46 rows prints 20 alone, 23 .. 38 °F 30 alone.
    expect_kept("rhythm", 46, m, 50, 78, true, TEMP_GRID_INK_H, m, "20:13 10:- 15:- 25:-");
    expect_kept("rhythm_f", 46, m, 23, 38, false, TEMP_GRID_INK_H, m, "40:- 30:19");
    // The shortest graph's 33 rows and the Daily summary's 20 (in Gothic 18): 30's number prints
    // on the curve's own fit.
    expect_kept("short33", 33, m, 22, 31, false, TEMP_GRID_INK_H, m, "30:4");
    expect_kept("short20", 20, m, 22, 31, false, TEMP_GRID_INK_H_SMALL, m, "30:3");
    // SHORT GRAPHS: on 20 rows the numbers' margins would leave the curve 4 rows, under
    // TEMP_AXIS_CURVE_MIN: the fit stays THE ONE LINE's, and 25's number (25 .. 28 °C) doesn't
    // print. On 22 rows they leave it 6, and it does.
    numbered(20, m, 77, 82, true, 0, TEMP_GRID_INK_H, &g0, &fit0, l, &n);
    expect("curve_min.20", numbered(20, m, 77, 82, true, TEMP_GRID_INK_H, TEMP_GRID_INK_H, &g, &fit,
                                    l, &n), 0);
    expect("curve_min.20.fit", same_fit(fit, fit0, &g, &g0), 1);
    expect("curve_min.22", numbered(22, m, 77, 82, true, TEMP_GRID_INK_H, TEMP_GRID_INK_H, &g, &fit,
                                    l, &n), 1);
    expect_numbers("curve_min.22", l, n, "25:7");
    expect("curve_min.22.rows", fit.d * 1000 + fit.span, (22 - mn.top - mn.bottom) * 1000 + 250);
    // An anchored bottom edge (the rain bars: 24 rows on 111) keeps its margin, larger than a
    // number needs: 30's prints on the curve's own fit, and with no line on it (26 .. 29 °C) THE
    // ONE LINE's 25, a row past that margin row, prints its number.
    const TempMargin anchored = { MARGIN, 24 };
    expect_kept("anchored", 111, anchored, 22, 31, false, TEMP_GRID_INK_H, anchored, "30:10");
    expect("anchored_noline", numbered(111, anchored, 79, 84, true, TEMP_GRID_INK_H,
                                       TEMP_GRID_INK_H, &g, &fit, l, &n), 1);
    expect("anchored_noline.range", g.low * 100 + g.high, 25 * 100 + 29);
    expect_numbers("anchored_noline", l, n, "25:82");
    expect("anchored_noline.row", l[0].y, 111 - 24 + 1);
    // THE FLAT BAND with numbers: 10.0 °C on byte 125, on 40 rows. Both ends widen, to 5 and 15,
    // the curve mid-plot between them; 15's number prints there, so that fit stays.
    fit = temp_grid_fit((TempAxisRange){ 125, 125 }, m, 40, 250, 125, 125, 50, 50, 10, 10, true,
                        TEMP_GRID_INK_H, l, &g);
    fit0 = temp_grid_fit((TempAxisRange){ 125, 125 }, m, 40, 250, 125, 125, 50, 50, 10, 10, true,
                         0, l, &g0);
    expect("flat.fit", g.low == 5 && g.high == 15 && same_fit(fit, fit0, &g, &g0), 1);
    TempGridScale s;
    expect("flat.scale", temp_grid_scale(40, fit.off, fit.d, fit.span, g.g_lo, g.g_hi, g.t_min_f,
                                         g.t_max_f, true, &s), true);
    const TempGridSet set = temp_grid_lines(&s, 0, 40, g.low, g.high, true, l);
    expect("flat.placed", temp_grid_numbers(l, set, 0, 40, TEMP_GRID_INK_H), 1);
    expect_numbers("flat", l, set.n, "5:- 10:- 15:1");
}

// Over many plots, bands and both sizes, in both units, the bottom edge anchored or not: where
// the fit THE ONE LINE gives prints a number it stays, the curve's own where it widened nothing;
// wherever the fit changes, a number prints, on the numbers' margins with TEMP_AXIS_CURVE_MIN of
// the curve's rows left, one end widened at most, that line on its margin row or a row inside
// it, and the curve between the margin rows; on a plot of 34 rows or more (Gothic 24) or 30
// (Gothic 18) one always prints.
static void test_one_number_sweep(void) {
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridFit g, g0;
    TempAxisFit fit, fit0;
    int cases = 0, changed = 0, n;
    for (int small = 0; small <= 1; ++small) {
        const int ink_h = temp_grid_ink_h(small);
        for (int celsius = 0; celsius <= 1; ++celsius) {
            for (int anchored = 0; anchored <= 1; ++anchored) {
                for (int base = 20; base <= 228; base += 3) {
                    const TempMargin m = temp_axis_margins(MARGIN, base,
                                                           anchored ? TEMP_AXIS_ANCHOR_BOTTOM : 0);
                    const TempMargin mn = temp_grid_margins(m, ink_h);
                    for (int t_min = -20; t_min <= 100; t_min += 4) {
                        for (int span = 1; span <= 30; ++span) {
                            const int was = numbered(base, m, t_min, t_min + span, celsius, 0,
                                                     ink_h, &g0, &fit0, l, &n);
                            const int now = numbered(base, m, t_min, t_min + span, celsius, ink_h,
                                                     ink_h, &g, &fit, l, &n);
                            const bool same = same_fit(fit, fit0, &g, &g0);
                            ++cases;
                            if ((was >= 1 && !same) || (!same && now < 1)
                                    || (g.low < s_lo && g.high > s_hi)
                                    || (base >= (small ? 30 : 34) && now < 1)
                                    || (same && unwidened(&g) && !own_fit(fit, m, base))) {
                                printf("FAIL one number %s c=%d a=%d base=%d %d..%d: %d, "
                                       "%d without, %d .. %d\n", small ? "G18" : "G24", celsius,
                                       anchored, base, t_min, t_min + span, now, was, g.low,
                                       g.high);
                                s_failures++;
                            }
                            changed += !same;
                            if (same) { continue; }
                            expect("sweep2.curve_rows",
                                   base - mn.top - mn.bottom >= TEMP_AXIS_CURVE_MIN, 1);
                            // Widened on the numbers' margins: that line on its row.
                            for (int i = 0; i < n; ++i) {
                                if (g.low < s_lo && l[i].t == g.low) {
                                    expect("sweep2.low_row", l[i].y <= base - mn.bottom
                                                             && l[i].y >= base - mn.bottom - 1, 1);
                                }
                                if (g.high > s_hi && l[i].t == g.high) {
                                    expect("sweep2.high_row", l[i].y >= mn.top
                                                              && l[i].y <= mn.top + 1, 1);
                                }
                            }
                            // The curve's band, bytes 0 .. 250, between the margin rows.
                            expect("sweep2.curve_top", curve_row(fit, base, 250) >= mn.top, 1);
                            expect("sweep2.curve_low", curve_row(fit, base, 0) <= base - mn.bottom,
                                   1);
                        }
                    }
                }
            }
        }
    }
    expect("sweep2.cases", cases > 100000, 1);
    expect("sweep2.changed", changed > 10000, 1);
}

// THE SECOND LINE (the owner, 15 Dec): where the fit THE ONE LINE and THE ONE NUMBER give shows one
// line, the range widens to the line a step past it, the end that widens the fit range less, where
// the curve keeps two thirds of its height; else the graph keeps its one line.
static void test_second_line(void) {
    TempGridLine l[TEMP_GRID_MAX_LINES];
    TempGridFit g;
    TempAxisFit fit;
    const TempMargin m = { MARGIN, MARGIN };
    const TempMargin mn = temp_grid_margins(m, TEMP_GRID_INK_H);   // 7 over, 9 under
    int n;
    // Miami, 14 Dec (24 .. 27 °C on 62 rows): 30 would take the curve's fit range to 459 bytes of
    // its 250, half its height: one line, the curve's own fit, with or without the numbers.
    expect("miami.placed", drawn(62, m, 75, 81, true, 0, &g, &fit, l, &n), 0);
    expect_said("miami", l, n, "25");
    expect("miami.fit", unwidened(&g) && own_fit(fit, m, 62), 1);
    expect("miami.numbers", drawn(62, m, 75, 81, true, TEMP_GRID_INK_H, &g, &fit, l, &n), 1);
    expect_numbers("miami.numbers", l, n, "25:33");
    // A mild 5-day week, 1.7 .. 8.9 °C (35 .. 48 °F; the labels 2 and 9), on 100 rows in Gothic 18:
    // 5 alone on the curve's own fit. 10 widens the fit range to 289 bytes (0 would take 308): the
    // curve keeps 87 % of its height, 10 stands on the top margin row or the row under it, and both
    // numbers print.
    expect("week.placed", drawn(100, m, 35, 48, true, TEMP_GRID_INK_H_SMALL, &g, &fit, l, &n), 2);
    expect_said("week", l, n, "5 10");
    expect("week.range", g.low * 100 + g.high, 2 * 100 + 10);
    expect("week.span", fit.span, 289);
    expect("week.row", l[1].y >= MARGIN && l[1].y <= MARGIN + 1, 1);
    expect("week.curve_low", curve_row(fit, 100, 0), 100 - MARGIN);
    // Exactly two thirds: 24 .. 32 °F, 30 alone; 20 takes the fit range to bytes -125 .. 250, 375
    // of the curve's 250: it widens. 25 .. 32 °F would take 429: one line.
    drawn(100, m, 24, 32, false, 0, &g, &fit, l, &n);
    expect_said("two_thirds", l, n, "20 30");
    expect("two_thirds.range", g.low * 100 + g.high, 20 * 100 + 32);
    expect("two_thirds.span", fit.span, 375);
    expect("two_thirds.row", l[0].y >= 100 - MARGIN - 1 && l[0].y <= 100 - MARGIN, 1);
    drawn(100, m, 25, 32, false, 0, &g, &fit, l, &n);
    expect_said("under_two_thirds", l, n, "30");
    expect("under_two_thirds.fit", unwidened(&g) && own_fit(fit, m, 100), 1);
    // The worst case a 3° rule would have widened (15 Dec mockup): 5.6 .. 7.8 °C (42 .. 46 °F) shows
    // no line; THE ONE LINE widens the low to 5, and 10 would leave the curve 44 % of its height:
    // one line.
    drawn(100, m, 42, 46, true, 0, &g, &fit, l, &n);
    expect_said("worst", l, n, "5");
    expect("worst.range", g.low * 100 + g.high, 5 * 100 + 8);
    // The owner's 5-day graph of 7 Dec (0.6 .. 5 °C, 33 .. 41 °F) on 100 rows: 5 on the top margin
    // row, and now 0 too ("the 0 degree line is not showing.. Would be nice if at least that is
    // showing"), on the bottom margin row or the row over it: the curve keeps 89 %.
    drawn(100, m, 33, 41, true, 0, &g, &fit, l, &n);
    expect_said("owner", l, n, "0d 5");
    expect("owner.range", g.low * 100 + g.high, 0 * 100 + 5);
    expect("owner.row", l[0].y >= 100 - MARGIN - 1 && l[0].y <= 100 - MARGIN, 1);
    // Oslo, 11 Dec (22 .. 31 °F on 62 rows, the numbers in Gothic 24): 30 alone and its number; 20
    // widens the fit range to 306 bytes, on the numbers' margins, so 20's number prints too, its
    // outline over the axis line ("there should be the 25 degree one visible as well": 20 °F at
    // the 10 °F step).
    expect("oslo.placed", drawn(62, m, 22, 31, false, TEMP_GRID_INK_H, &g, &fit, l, &n), 2);
    expect_said("oslo", l, n, "20 30");
    expect("oslo.range", g.low * 100 + g.high, 20 * 100 + 31);
    expect("oslo.row", l[0].y >= 62 - mn.bottom - 1 && l[0].y <= 62 - mn.bottom, 1);
    expect("oslo.outline", l[0].ink + TEMP_GRID_INK_H - 1 + TEMP_GRID_OUTLINE < 62, 1);
    // A dashed line past the low is the one line (0 °C under 1 .. 4 °C on 38 rows): 5 over the high
    // widens the fit range less than -5 under it, and 0 still shows.
    drawn(38, m, 33, 39, true, 0, &g, &fit, l, &n);
    expect_said("dashed", l, n, "0d 5");
    expect("dashed.range", g.low * 100 + g.high, 1 * 100 + 5);
    // Two lines on the curve's own fit: nothing widens.
    drawn(120, m, 41, 59, true, 0, &g, &fit, l, &n);   // 5 .. 15 °C
    expect_said("two", l, n, "5 10 15");
    expect("two.fit", unwidened(&g) && own_fit(fit, m, 120), 1);
    // The end itself (temp_grid_second_end), in bytes: 30 alone on 0 .. 250, 20 on -125, 40 on 500.
    TempAxisRange r = { 0, 250 };
    expect("end.two_thirds", temp_grid_second_end(-125, 500, 250, &r), 1);
    expect("end.two_thirds.range", r.lo * 1000 + r.hi, -125 * 1000 + 250);
    r = (TempAxisRange){ 0, 250 };
    expect("end.under", temp_grid_second_end(-126, 500, 250, &r), 0);
    expect("end.under.range", r.lo * 1000 + r.hi, 250);
    r = (TempAxisRange){ 0, 250 };
    expect("end.tie", temp_grid_second_end(-40, 290, 250, &r), 1);
    r = (TempAxisRange){ 0, 250 };
    expect("end.high", temp_grid_second_end(-41, 290, 250, &r), 2);
    // A line inside the fit range widens nothing and joins, though THE ONE LINE left the curve 50
    // of 90 bytes (the code review, 15 Dec): a feels-like line took the range past the air's.
    r = (TempAxisRange){ 60, 150 };
    expect("end.inside", temp_grid_second_end(20, 140, 50, &r), 2);
    expect("end.inside.range", r.lo * 1000 + r.hi, 60 * 1000 + 150);
}

// Over many plots and bands, in both units, without numbers and in both sizes, the bottom edge
// anchored or not: THE SECOND LINE (temp_grid_second, temp_grid_fit's last step) on the fit THE ONE
// LINE and THE ONE NUMBER give (temp_grid_fit_one). Where that shows no line or two and more, the
// fit stays. Where it shows one, the fit widens exactly where the nearer line a step past it (the
// step it shows at, doubled on a short plot) keeps the curve two thirds of its height (on plots of
// 60 rows and more; on shorter ones it can still keep the one line, where the widened fit's two
// lines would stand too close or lose a number), and then: that end alone, to that line, on its
// margin row or a row inside it, the numbers' margins while numbers print, two lines or more, no
// fewer numbers, the curve between the margin rows.
static void test_second_line_sweep(void) {
    TempGridLine l[TEMP_GRID_MAX_LINES], one[TEMP_GRID_MAX_LINES];
    TempGridFit g, g1;
    TempAxisFit fit, fit1;
    TempAxisRange taken;
    int cases = 0, widened_n = 0, kept_one = 0, n, n1;
    for (int ink = 0; ink <= 2; ++ink) {
        const int ink_h = ink ? temp_grid_ink_h(ink == 2) : 0;
        for (int celsius = 0; celsius <= 1; ++celsius) {
            for (int anchored = 0; anchored <= 1; ++anchored) {
                for (int base = 20; base <= 228; base += 3) {
                    const TempMargin m = temp_axis_margins(MARGIN, base,
                                                           anchored ? TEMP_AXIS_ANCHOR_BOTTOM : 0);
                    TempMargin mn = temp_grid_margins(m, ink_h);
                    if (!temp_axis_curve_keeps_rows(mn, base)) { mn = m; }
                    for (int t_min = -20; t_min <= 100; t_min += 4) {
                        for (int span = 1; span <= 30; ++span) {
                            const int t_max = t_min + span;
                            const int placed1 = pipeline(base, m, t_min, t_max, celsius, ink_h,
                                                         ink_h, &g1, &fit1, one, &n1, &taken);
                            const int step = s_step;   // the stage's: doubled on short plots
                            // THE SECOND LINE on the stage's fit (temp_grid_fit's last step)
                            g = g1;
                            fit = temp_grid_second(250, taken, m, base, 250, celsius, ink_h, l, &g,
                                                   fit1);
                            int placed;
                            n = temp_grid_fit_lines(fit, &g, base, celsius, ink_h, l, &placed).n;
                            const bool same = same_fit(fit, fit1, &g, &g1);
                            ++cases;
                            if (n1 != 1) {
                                if (!same) {
                                    printf("FAIL second line %d lines c=%d ink=%d base=%d %d..%d\n",
                                           n1, celsius, ink_h, base, t_min, t_max);
                                    s_failures++;
                                }
                                continue;
                            }
                            const int t = one[0].t;
                            const int bu = temp_grid_byte(g1.g_lo, g1.g_hi, g1.t_min_f, g1.t_max_f,
                                                          t - step, celsius, false);
                            const int bo = temp_grid_byte(g1.g_lo, g1.g_hi, g1.t_min_f, g1.t_max_f,
                                                          t + step, celsius, true);
                            const bool low = taken.lo - bu <= bo - taken.hi;
                            const int lo = low && bu < taken.lo ? bu : taken.lo;
                            const int hi = !low && bo > taken.hi ? bo : taken.hi;
                            const bool keeps = hi - lo == taken.hi - taken.lo   // widens nothing
                                               || 3 * 250 >= 2 * (hi - lo);
                            if (same) {
                                kept_one += !keeps;
                                if (keeps && base >= 60) {
                                    printf("FAIL second line kept c=%d ink=%d a=%d base=%d %d..%d\n",
                                           celsius, ink_h, anchored, base, t_min, t_max);
                                    s_failures++;
                                }
                                continue;
                            }
                            ++widened_n;
                            const int want_low = low ? (t - step < g1.low ? t - step : g1.low)
                                                     : g1.low;
                            const int want_high = low ? g1.high
                                                      : (t + step > g1.high ? t + step : g1.high);
                            if (!keeps || n < 2 || placed < placed1 || g.low != want_low
                                    || g.high != want_high || fit.span != hi - lo) {
                                printf("FAIL second line c=%d ink=%d a=%d base=%d %d..%d: %d lines "
                                       "%d numbers (%d), %d .. %d, span %d\n", celsius, ink_h,
                                       anchored, base, t_min, t_max, n, placed, placed1, g.low,
                                       g.high, fit.span);
                                s_failures++;
                                continue;
                            }
                            for (int i = 0; i < n; ++i) {
                                if (l[i].t != (low ? t - step : t + step)) { continue; }
                                if (lo < taken.lo) {
                                    expect("sweep3.low_row", l[i].y <= base - mn.bottom
                                                             && l[i].y >= base - mn.bottom - 1, 1);
                                }
                                if (hi > taken.hi) {
                                    expect("sweep3.high_row", l[i].y >= mn.top
                                                              && l[i].y <= mn.top + 1, 1);
                                }
                            }
                            expect("sweep3.curve_top", curve_row(fit, base, 250) >= mn.top, 1);
                            expect("sweep3.curve_low", curve_row(fit, base, 0) <= base - mn.bottom,
                                   1);
                        }
                    }
                }
            }
        }
    }
    expect("sweep3.cases", cases > 100000, 1);
    expect("sweep3.widened", widened_n > 10000, 1);
    expect("sweep3.kept_one", kept_one > 10000, 1);
}

// THE SIZES: which graphs print the numbers small, and the high and low's size beside them.
static void test_sizes(void) {
    expect("small.hourly", temp_grid_small(0), false);
    expect("small.3_days", temp_grid_small(3), false);
    expect("small.5_days", temp_grid_small(5), true);
    expect("ink.large", temp_grid_ink_h(false), TEMP_GRID_INK_H);
    expect("ink.small", temp_grid_ink_h(true), TEMP_GRID_INK_H_SMALL);
    // With Larger graph fonts off, the high and low print in Gothic 24 while the numbers show,
    // but on a 5-day graph; with it on, they do anyway (not forced).
    expect("hilo.hourly", temp_grid_hilo_large(true, false, 0), true);
    expect("hilo.3_days", temp_grid_hilo_large(true, false, 3), true);
    expect("hilo.5_days", temp_grid_hilo_large(true, false, 5), false);
    expect("hilo.no_numbers", temp_grid_hilo_large(false, false, 0), false);
    expect("hilo.larger_fonts", temp_grid_hilo_large(true, true, 0), false);
    expect("hilo.larger_fonts_5", temp_grid_hilo_large(true, true, 5), false);
    // The digit ink of Gothic 24 and Gothic 18, as the status bars measure them.
    expect("ink.24", TEMP_GRID_INK_H, status_cap_h(24));
    expect("ink_top.24", TEMP_GRID_INK_TOP, status_ink_top(24));
    expect("ink.18", TEMP_GRID_INK_H_SMALL, status_cap_h(18));
    expect("ink_top.18", TEMP_GRID_INK_TOP_SMALL, status_ink_top(18));
}

// The runs a line draws on a plot from column x0 to x1, as "x+w" words.
static const char *runs(bool dashed, int x0, int x1) {
    static char buf[1024];
    int at = 0, w;
    buf[0] = 0;
    for (int x = temp_grid_run(dashed, x0, x0, x1, &w); x < x1;
         x = temp_grid_run(dashed, x + w, x0, x1, &w)) {
        at += snprintf(buf + at, sizeof(buf) - (size_t) at, "%s%d+%d", at ? " " : "", x, w);
    }
    return buf;
}

static void expect_runs(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\", want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

// THE LOOK: a dotted line 1 px every 3 px from the plot's left edge + 1, a dashed one 3 px on and
// 3 off from the edge itself, its last dash cut at the right end.
static void test_look(void) {
    expect_runs("dotted", runs(false, 10, 30), "11+1 14+1 17+1 20+1 23+1 26+1 29+1");
    expect_runs("dashed", runs(true, 10, 40), "10+3 16+3 22+3 28+3 34+3");
    expect_runs("dashed.cut2", runs(true, 10, 36), "10+3 16+3 22+3 28+3 34+2");
    expect_runs("dashed.cut1", runs(true, 10, 35), "10+3 16+3 22+3 28+3 34+1");
    expect_runs("dashed.in_gap", runs(true, 10, 34), "10+3 16+3 22+3 28+3");
    expect_runs("dashed.narrow", runs(true, 10, 12), "10+2");
    expect_runs("dashed.none", runs(true, 10, 10), "");
    expect_runs("dotted.none", runs(false, 10, 11), "");
    // Anchored to the left edge: the same runs whatever the right end, a run asked for from a
    // column in a gap or inside a dash the next one the line draws.
    int w;
    expect("from_gap", temp_grid_run(true, 13, 10, 200, &w), 16);
    expect("from_inside", temp_grid_run(true, 11, 10, 200, &w), 16);
    expect("from_left", temp_grid_run(true, 0, 10, 200, &w), 10);
    expect("dot_from_left", temp_grid_run(false, 0, 10, 200, &w), 11);
    for (int x0 = 0; x0 <= 30; ++x0) {
        for (int x1 = x0; x1 <= x0 + 90; ++x1) {
            // A dotted line inks the columns it always did: x0 + 1, then every 3rd.
            char want[1024];
            int at = 0;
            want[0] = 0;
            for (int x = x0 + 1; x < x1; x += 3) {
                at += snprintf(want + at, sizeof(want) - (size_t) at, "%s%d+1", at ? " " : "", x);
            }
            expect_runs("dotted.as_before", runs(false, x0, x1), want);
            // A dashed line: 3 columns from x0 every 6, centred on every other dot column (the
            // dash's middle column one a dotted line inks), cut at x1.
            int inked = 0;
            for (int x = temp_grid_run(true, x0, x0, x1, &w); x < x1;
                 x = temp_grid_run(true, x + w, x0, x1, &w)) {
                expect("dashed.from_x0", (x - x0) % (TEMP_GRID_DASH_ON + TEMP_GRID_DASH_OFF), 0);
                expect("dashed.on_dot", (x + 1 - (x0 + 1)) % (2 * TEMP_GRID_DOT_EVERY), 0);
                expect("dashed.w", w, x1 - x < TEMP_GRID_DASH_ON ? x1 - x : TEMP_GRID_DASH_ON);
                inked += w;
            }
            if ((x1 - x0) % 6 == 0) { expect("dashed.half", 2 * inked, x1 - x0); }
        }
    }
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
    const int ink = TEMP_GRID_INK_H;   // a number's ink in Gothic 24
    expect("clear", temp_grid_gives_way(20, 12, 40, ink, hi, 1), false);
    expect("no_boxes", temp_grid_gives_way(100, 12, 40, ink, hi, 0), false);
    expect("over", temp_grid_gives_way(100, 12, 40, ink, hi, 1), true);
    // Beside: 2 clear columns keep it, 1 does not.
    expect("left_2", temp_grid_gives_way(86, 12, 40, ink, hi, 1), false);   // ink to 97, gap 98, 99
    expect("left_1", temp_grid_gives_way(87, 12, 40, ink, hi, 1), true);
    expect("right_2", temp_grid_gives_way(114, 12, 40, ink, hi, 1), false);
    expect("right_1", temp_grid_gives_way(113, 12, 40, ink, hi, 1), true);
    // Over and under: 3 clear rows keep it, 2 do not.
    expect("above_3", temp_grid_gives_way(100, 12, 40 - 17, ink, hi, 1), false);   // ink to 36
    expect("above_2", temp_grid_gives_way(100, 12, 40 - 16, ink, hi, 1), true);
    expect("below_3", temp_grid_gives_way(100, 12, 57, ink, hi, 1), false);
    expect("below_2", temp_grid_gives_way(100, 12, 56, ink, hi, 1), true);
    // The low's box, second of two.
    const TempGridInkBox both[] = { { 100, 112, 40, 14 }, { 30, 42, 80, 14 } };
    expect("low", temp_grid_gives_way(35, 10, 85, ink, both, 2), true);
    expect("low_clear", temp_grid_gives_way(35, 10, 100, ink, both, 2), false);
    // A number in Gothic 18 (its ink 11 rows) stays clear over the high with its ink from row 26
    // (to 36, 3 rows clear), 3 rows lower than one in Gothic 24 can (row 23); under it as before.
    const int small = TEMP_GRID_INK_H_SMALL;
    expect("small.above_3", temp_grid_gives_way(100, 12, 26, small, hi, 1), false);
    expect("small.above_2", temp_grid_gives_way(100, 12, 27, small, hi, 1), true);
    expect("small.above_24", temp_grid_gives_way(100, 12, 24, small, hi, 1), false);
    expect("small.below_3", temp_grid_gives_way(100, 12, 57, small, hi, 1), false);
    expect("small.below_2", temp_grid_gives_way(100, 12, 56, small, hi, 1), true);
}

int main(void) {
    test_scale();
    test_color_rows();
    test_lines();
    test_past_the_range();
    test_one_line();
    test_flat();
    test_byte();
    test_one_line_sweep();
    test_against_reference();
    test_rhythm();
    test_numbers();
    test_numbers_small();
    test_numbers_sweep();
    test_number_margins();
    test_one_number();
    test_one_number_sweep();
    test_second_line();
    test_second_line_sweep();
    test_sizes();
    test_sides();
    test_give_way();
    test_look();
    if (s_failures) { printf("%d temp grid failure(s)\n", s_failures); return 1; }
    printf("temp grid OK\n");
    return 0;
}
