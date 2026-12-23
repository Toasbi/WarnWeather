#pragma once
// Grid lines (emery only; docs/adr/0013-grid-lines-ride-the-graph-style.md): the forecast
// graph's temperature lines and their numbers, as pure integer rules over plain ints, so the
// host suite can pin every one (test/c/temp_grid_test.c; the temp_axis_pad.h pattern).
// forecast_layer.c is the one caller (grid_build, grid_lines_draw, grid_numbers_draw), only
// while the graph style on screen has a record whose grid byte turns them on (graph_style.h
// GS_GRID). The settings page's preview draws with a mirror of these rules,
// src/pkjs/forecast-graphs/domain/temp-grid.js, held to this header by
// scripts/check-temp-grid-lockstep.js over test/c/temp_grid_dump.c's results.
//
// THE SCALE. The lines follow the curve's own temperature scale. The phone sends TEMP_MIN and
// TEMP_MAX as whole °F, and the curve's bytes on a band through them: the air's lowest and
// highest byte over every hour sent are TEMP_MIN and TEMP_MAX, or, where the two name the scale of
// every feels-like and dew point line shown (graph_style.h GS_SCALE), bytes 0 and 250 are
// (forecast-series.js applyForecastSeries, jointTempAxisBand; forecast_layer.c
// forecast_temp_ends). fit_temp_axis then puts byte b on row
// off + b * d / span above the plot's zero row (temp_axis_pad.h TempAxisFit), which the curve
// takes floored. So a temperature t in the display unit stands on screen row
//     y(t) = y0 - floor((p * t + q) / r)
// with y0 = zero_y - off and p, q, r from the two (temp_grid_scale): a value exactly on a
// byte lands on the curve's own row for that byte.
//
// THE LINES. A dotted line every 5 °C or 10 °F, a dashed one at 0 and at every multiple of
// 20 °C or 40 °F, below 0 too; 32 °F gets no line of its own. Over the curve's own range: a
// line's value lies between the low and the high the graph names (the values the high and low
// labels print: the hours on screen, or with GRAPH_OPT_SCALE_NUMS the scale's ends), never
// above the high or below the low; and every dashed line whose row the plot shows, past the
// high or the low too (the owner, 7 Dec: "the 0 degree line is not showing.. Would be nice if
// at least that is showing"). Only on the plot's rows from its top + 2 to its zero row - 3
// (nearer, it reads as the plot's frame). Where two shown lines would stand under
// TEMP_GRID_MIN_GAP rows apart the step doubles (5, 10, 20 ... °C; 10, 20, 40 ... °F), at
// every graph height; a dashed line then is one on the doubled step's grid too. Order: 0 first,
// then the other dashed lines, then the dotted ones, each group nearest 0 first (the lower of
// two as near).
//
// THE LOOK. Both in light gray, anchored to the plot's left edge x0, so the pattern stands still
// from one redraw to the next and every line of a kind lines up with the others (temp_grid_run):
// a dotted line inks 1 px every TEMP_GRID_DOT_EVERY px from x0 + 1, a dashed one
// TEMP_GRID_DASH_ON px every TEMP_GRID_DASH_ON + TEMP_GRID_DASH_OFF px from x0 itself, each dash
// centred on every other dot column; the last run is cut at the plot's right end. The dashed
// lines were solid until the owner found them "taking too much attention" (7 Dec: "can we make
// it dashed maybe instead of solid?? - - - - instead of . . . . like the dotted ones?"): half
// their columns inked, against the dotted lines' third.
//
// THE ONE LINE (the owner, 14 Dec, on a 24 h graph whose 24 .. 27 °C curve lay at the bottom of
// a scale widened to 30: "is there a rule that always has to show 2 grid lines? It looks kind of
// bad when there's so much space above it. It should be okay that there's only one, but it's in
// the better centered or spaced"). One line is enough. Where the curve's own fit, the one the
// graph takes with Grid lines off, shows a line at the first step (5 °C or 10 °F, before any
// doubling), between the low and the high or a dashed one past them, the scale stays: the curve
// keeps that fit and its spacing, and the plot shows the lines that fall in it. Where it shows
// none, the range widens to the one nearest line past the low (a multiple of the step under it)
// or past the high, the nearer (the lower on a tie), never both; and the curve's fit widens with
// it (temp_grid_fit), so the curve keeps its shape on a slightly taller scale whose end row that
// line takes. The step is then decided once more on the widened scale, as THE LINES say; only THE
// SECOND LINE widens again, at most one end and only where the curve keeps two thirds of its
// height. The high and low labels keep printing the hours' own values, and keep naming the
// curve's own highest and lowest rows. Only a graph with Grid lines on widens. The step stays (the
// owner, 7 Dec, on halving it: "Stay at 5").
//
// THE ONE NUMBER. While the lines print their numbers (Grid line values not Off), one number is
// enough too, counted as THE NUMBERS place it. Where the curve's own fit prints one, the fit stays
// exactly as with Grid line values Off. Where it prints none (its one line too near the plot's top
// or bottom for a number, or no line), the curve's margins (temp_axis_pad.h THE MARGINS) take the
// rows a number needs with its line on a margin row (temp_grid_margins): its ink (THE NUMBERS) and
// its outline (TEMP_GRID_OUTLINE) inside the plot, (ink_h - 1) / 2 + 1 rows over the line at the
// top, the rest of its ink, its outline and the zero row under it at the bottom (7 and 9 rows in
// Gothic 24, 6 and 7 in Gothic 18), so the outline stays off the zero row's axis line. An anchored
// edge keeps its larger margin, and only Gothic 24's bottom passes the 7 px inset, by 2 rows. On
// those margins the fit stays where a number prints; else it widens to the nearest line past the
// low or the high whose number the rhythm names (every line's, every other's or every fourth's,
// from the line temp_grid_from names), the nearer, so that line takes a margin row and its number
// fits. That fit is exact: where temp_axis_fit_range rounds a byte under the wire's 0 towards 0,
// its offset rounds it down (temp_grid_fit_on), so the widened line lands on its margin row or a
// row inside it, never the row past it. The numbers' margins apply only where they leave the
// curve TEMP_AXIS_CURVE_MIN rows (temp_axis_pad.h SHORT GRAPHS: a 2-row graph's 20-row plot keeps
// its 7 px margins). Where neither fit prints a number (a plot too short for one), the graph
// keeps the fit THE ONE LINE gives and shows what fits. The count is THE NUMBERS' before a number
// gives way to the high's or the low's ink On graph: those stand clear of the curve the fit draws
// (forecast_numbers.h), so there the one number can still give way, its copy on the other side
// kept with Both.
//
// THE SECOND LINE (the owner, 15 Dec, on 3- and 5-day graphs: "it's kind of hard to understand
// where how much the temperature changes without the second line"; docs/adr/0013, its 2026-12-15
// amendment). Where the fit THE ONE LINE and THE ONE NUMBER give shows one line, the range widens
// to the line a step past it, under it or over it, whichever widens the curve's fit range less
// (the lower on a tie), where the curve keeps at least two thirds of its height: its own fit
// range, the one it takes with Grid lines off, at least TEMP_GRID_KEEP_NUM / TEMP_GRID_KEEP_DEN of
// the range widened to that line (temp_grid_second_end); a line that widens nothing, inside a fit
// range a feels-like or dew point line took past the air's, always joins. On a 24 h graph from 24
// to 27 °C, 30 °C would leave the curve half its height, so it keeps its one line; on a 5-day graph
// from 2 to 9 °C, 10 °C leaves it 87 %, and 5 and 10 show. While the lines print numbers, the
// widened fit takes the numbers' margins (THE ONE NUMBER's, where they leave the curve
// TEMP_AXIS_CURVE_MIN rows), so the new line, on its margin row, has room for its number. Its fit
// is exact (temp_grid_fit_exact). The widened fit stays only where it shows two lines and prints no
// fewer numbers than the fit before it (temp_grid_second); else the graph keeps that fit and its
// one line.
//
// THE FLAT BAND. Where the air is the same every hour sent, TEMP_MIN and TEMP_MAX are one value
// and the band has no slope, so no scale: the curve then lies mid-plot (temp_axis_pad.h
// temp_axis_fit_range), and no line shows. Where the curve's fit range is that one byte too,
// the band takes one °F a byte through it (temp_grid_flat_band): no line shows on it, so the
// range widens to the lines either side of the curve, which lands between them, mid-plot as
// without grid lines: the one range that widens at both ends.
//
// THE NUMBERS. In the high and low's font, Gothic 24, bold with Bold values (its digit ink 14
// rows, 10 under the box top, in both faces: status_metrics.h status_cap_h and status_ink_top,
// and the font's own glyphs, scripts/text-fonts-system.json), centred on their lines (the line
// on the ink's 7th row), each keeping TEMP_GRID_NUM_GAP clear rows from the next one's ink.
// In a steady rhythm: where the lines stand closer than that, every other line has its number,
// counted from 0 or a dashed line; every fourth where even that is too close. Placed in the
// lines' order; a number whose ink or outline (TEMP_GRID_OUTLINE) would leave the plot's rows,
// the outline over the plot's top or on the zero row's axis line, or whose ink would come too
// near one already placed, is left out (its line stays). At the plot's left edge (2 px in: right
// of the axis line On axis), at its right edge (2 px in, right-aligned) or both. A number gives
// way where it would come within 2 px beside, or 3 px over or under, the high's or the low's
// ink. Every rule here reads the numbers' own ink height (ink_h), so it holds in either size.
//
// THE SIZES. The numbers print in Gothic 24, and with Larger graph fonts off the high and low
// print in it too while the numbers show (temp_grid_hilo_large: the owner found the lines'
// numbers in Gothic 18, a size under the high and low, too small). On a days graph of
// TEMP_GRID_SMALL_DAYS days (5 days) the numbers print in Gothic 18 whatever Larger graph fonts
// says (temp_grid_small; the owner, 7 Dec: "the grid line values are too large when it's 5
// days. 5 days should force the smaller font size for the grid line values"), the size the high
// and low take with Larger graph fonts off: digit ink 11 rows, 7 under the box top, in both
// faces; the line on the ink's 6th row. There the high and low follow Larger graph fonts alone,
// as they did before grid lines. 3 days and the hourly graphs keep Gothic 24.
#include <stdbool.h>
#include <stdint.h>

#include "c/appendix/temp_axis_pad.h"

#define TEMP_GRID_STEP_C        5     // a dotted line every 5 °C
#define TEMP_GRID_STEP_F        10    // or 10 °F
#define TEMP_GRID_DASHED_C      20    // a dashed line at every multiple of 20 °C (0 among them)
#define TEMP_GRID_DASHED_F      40    // or 40 °F
#define TEMP_GRID_MIN_GAP       8     // rows between two shown lines, else the step doubles
#define TEMP_GRID_ROW_TOP       2     // the first row a line shows on: the plot's top + 2
#define TEMP_GRID_ROW_BASE      3     // the last: the zero row - 3
#define TEMP_GRID_DOT_EVERY     3     // a dotted line: 1 px every 3 px from the plot's left + 1
#define TEMP_GRID_DASH_ON       3     // a dashed line: 3 px on
#define TEMP_GRID_DASH_OFF      3     // and 3 px off, from the plot's left edge
#define TEMP_GRID_INK_H         14    // Gothic 24's digit ink (status_metrics.h status_cap_h)
#define TEMP_GRID_INK_TOP       10    // its box top to its ink (status_ink_top)
#define TEMP_GRID_INK_H_SMALL   11    // Gothic 18's, a 5-day graph's numbers (THE SIZES)
#define TEMP_GRID_INK_TOP_SMALL 7     // its box top to its ink
#define TEMP_GRID_SMALL_DAYS    5     // the days graph whose numbers print in Gothic 18
#define TEMP_GRID_NUM_GAP       6     // clear rows between two numbers' ink
#define TEMP_GRID_OUTLINE       1     // a number's outline round its ink (draw_number), in rows
#define TEMP_GRID_EVERY_MAX     4     // every fourth line's number at the most
#define TEMP_GRID_EDGE          2     // a number's columns in from the plot's edge
#define TEMP_GRID_GIVE_SIDE     2     // columns a number keeps from the high's or low's ink
#define TEMP_GRID_GIVE_OVER     3     // rows it keeps over or under it
#define TEMP_GRID_MAX_LINES     32    // emery's tallest plot (228 rows) shows 29 at most
#define TEMP_GRID_NO_NUMBER     (-32767)   // a line without a number (TempGridLine.ink)
#define TEMP_GRID_KEEP_NUM      2     // THE SECOND LINE: the curve keeps at least 2
#define TEMP_GRID_KEEP_DEN      3     // thirds of its height

// Where the numbers stand (graph_style.h GS_GRID_VALUES_*).
#define TEMP_GRID_LEFT          0
#define TEMP_GRID_RIGHT         1
#define TEMP_GRID_BOTH          2
#define TEMP_GRID_OFF           3

// The bounds TEMP_MIN / TEMP_MAX (°F) are read in: every product below stays inside an
// int32_t (p * t + q under 2^31 for any row of emery's screen).
#define TEMP_GRID_F_MIN         (-150)
#define TEMP_GRID_F_MAX         200
// The values a line can name: a scale so steep that its plot spans more (a few rows for the
// whole band) keeps the lines inside these, which no weather reaches.
#define TEMP_GRID_T_LIMIT       999

// A temperature's row: y0 - floor((p * t + q) / r), p > 0, r > 0 (THE SCALE).
typedef struct { int32_t p, q, r; int y0; } TempGridScale;

// One line: its value (display unit), its row, whether it is dashed (else dotted), and its
// number's first ink row (TEMP_GRID_NO_NUMBER: none).
typedef struct { int16_t t, y, ink; bool dashed; } TempGridLine;

// The lines a plot shows: how many, the step they stand at, and the smallest rows between
// two of them that are a step apart (INT16_MAX for one line or none).
typedef struct { int n, step, dy; } TempGridSet;

// The high's or the low's ink box: columns [x0, x1), rows ink_top .. ink_top + ink_h - 1.
typedef struct { int x0, x1, ink_top, ink_h; } TempGridInkBox;

// a / b rounded down, b > 0 (C's division truncates towards 0).
static inline int32_t temp_grid_floor_div(int32_t a, int32_t b) {
    const int32_t q = a / b;
    return (a % b != 0 && a < 0) ? q - 1 : q;
}

// a / b rounded up, b > 0.
static inline int32_t temp_grid_ceil_div(int32_t a, int32_t b) {
    return -temp_grid_floor_div(-a, b);
}

// The scale (THE SCALE) of a plot whose zero row is screen row zero_y, with the curve's fit
// (off, d, span: temp_axis_pad.h TempAxisFit) and the curve's band: bytes g_lo and g_hi are
// t_min_f and t_max_f °F. In °C with `celsius`. False where it has no slope (a flat band, a
// fit with no rows) or the band lies outside TEMP_GRID_F_MIN .. TEMP_GRID_F_MAX: no lines.
static inline bool temp_grid_scale(int zero_y, int off, int d, int span, int g_lo, int g_hi,
                                   int t_min_f, int t_max_f, bool celsius,
                                   TempGridScale *out) {
    const int32_t g = g_hi - g_lo, t = t_max_f - t_min_f;
    if (g <= 0 || t <= 0 || d <= 0 || span <= 0 || g_lo < 0 || g_hi > 255
            || t_min_f < TEMP_GRID_F_MIN || t_max_f > TEMP_GRID_F_MAX) {
        return false;
    }
    // b(t) = g_lo + num(t) * g / (den * t_span), num(t) = m * t + c0: in °F t - t_min_f, in
    // °C (32 + 9 t / 5 - t_min_f) * 5 = 9 t + 160 - 5 t_min_f.
    const int32_t den = celsius ? 5 : 1, m = celsius ? 9 : 1;
    const int32_t c0 = celsius ? 160 - 5 * t_min_f : -t_min_f;
    out->p = g * d * m;
    out->q = ((int32_t) g_lo * den * t + c0 * g) * d;
    out->r = den * t * span;
    out->y0 = zero_y - off;
    return true;
}

// Temperature t's screen row on scale s.
static inline int temp_grid_row(const TempGridScale *s, int t) {
    return s->y0 - (int) temp_grid_floor_div(s->p * t + s->q, s->r);
}

// The lowest temperature whose row is `y` or above (the row a value no lower stands on).
static inline int temp_grid_value_from(const TempGridScale *s, int y) {
    // y(t) <= y  <=>  floor(N / r) >= y0 - y  <=>  p t + q >= (y0 - y) r
    return (int) temp_grid_ceil_div((int32_t) (s->y0 - y) * s->r - s->q, s->p);
}

// The highest temperature whose row is `y` or below.
static inline int temp_grid_value_to(const TempGridScale *s, int y) {
    // y(t) >= y  <=>  floor(N / r) <= y0 - y  <=>  p t + q <= (y0 - y + 1) r - 1
    return (int) temp_grid_floor_div((int32_t) (s->y0 - y + 1) * s->r - 1 - s->q, s->p);
}

// Whether line a comes before line b in the numbers' order: 0, then the dashed lines, then
// the dotted ones, each group nearest 0 first, the lower of two as near.
static inline bool temp_grid_before(const TempGridLine *a, const TempGridLine *b) {
    if ((a->t == 0) != (b->t == 0)) { return a->t == 0; }
    if (a->dashed != b->dashed) { return a->dashed; }
    const int aa = a->t < 0 ? -a->t : a->t, ab = b->t < 0 ? -b->t : b->t;
    return aa != ab ? aa < ab : a->t < b->t;
}

// The values the shown rows of a plot hold (THE LINES: from its top row `top` + 2 to its zero
// row `base` - 3) on scale s, inside TEMP_GRID_T_LIMIT, into *vlo .. *vhi. False where it shows
// no row, or no value.
static inline bool temp_grid_rows_values(const TempGridScale *s, int top, int base, int *vlo,
                                         int *vhi) {
    const int y_top = top + TEMP_GRID_ROW_TOP, y_base = base - TEMP_GRID_ROW_BASE;
    if (y_top > y_base) { return false; }
    *vlo = temp_grid_value_from(s, y_base);
    *vhi = temp_grid_value_to(s, y_top);
    if (*vlo < -TEMP_GRID_T_LIMIT) { *vlo = -TEMP_GRID_T_LIMIT; }   // a scale no weather has
    if (*vhi > TEMP_GRID_T_LIMIT) { *vhi = TEMP_GRID_T_LIMIT; }
    return *vlo <= *vhi;
}

// The next line's value over t (THE LINES) at `step`: the next multiple of the step in lo .. hi
// (the range the graph names, inside the shown rows' values), or the next dashed line on the
// step's grid (a multiple of `dashed`, or of the step once it has doubled past it), whichever is
// lower. The caller stops past the shown rows' highest value. Every step doubles from 5 °C or
// 10 °F and every dashed step is 4 of them, so the larger of the two is a multiple of the other.
static inline int temp_grid_next(int t, int step, int dashed, int lo, int hi) {
    const int big = step > dashed ? step : dashed;
    const int on = (int) (temp_grid_floor_div(t, big) + 1) * big;
    const int from = t + 1 > lo ? t + 1 : lo;
    const int in = (int) temp_grid_ceil_div(from, step) * step;
    return (in <= hi && in < on) ? in : on;
}

// The lines on scale s in a plot whose top row is `top` and zero row `base` (screen rows), in
// the numbers' order, into out[TEMP_GRID_MAX_LINES], their numbers not yet placed
// (TEMP_GRID_NO_NUMBER), over the curve's range `low` .. `high` (whole degrees in the display
// unit: the low and the high the graph names, or as temp_grid_fit widened them), with every
// dashed line past it that the shown rows hold. The step doubles while two of them, side by
// side, would stand under TEMP_GRID_MIN_GAP rows apart.
static inline TempGridSet temp_grid_lines(const TempGridScale *s, int top, int base, int low,
                                          int high, bool celsius, TempGridLine *out) {
    TempGridSet set = { 0, celsius ? TEMP_GRID_STEP_C : TEMP_GRID_STEP_F, INT16_MAX };
    const int dashed = celsius ? TEMP_GRID_DASHED_C : TEMP_GRID_DASHED_F;
    int vlo, vhi;
    if (!temp_grid_rows_values(s, top, base, &vlo, &vhi)) { return set; }
    const int lo = low > vlo ? low : vlo, hi = high < vhi ? high : vhi;
    for (;; set.step *= 2) {
        bool apart = true;
        int t = temp_grid_next(vlo - 1, set.step, dashed, lo, hi);
        for (int prev = temp_grid_row(s, t); apart && t <= vhi; ) {
            t = temp_grid_next(t, set.step, dashed, lo, hi);
            if (t > vhi) { break; }
            const int y = temp_grid_row(s, t);
            apart = prev - y >= TEMP_GRID_MIN_GAP;
            prev = y;
        }
        if (apart) { break; }                   // one line or none, or all far enough apart
    }
    int prev_t = 0, prev_y = 0;
    for (int t = temp_grid_next(vlo - 1, set.step, dashed, lo, hi);
         t <= vhi && set.n < TEMP_GRID_MAX_LINES; t = temp_grid_next(t, set.step, dashed, lo, hi)) {
        TempGridLine l = { (int16_t) t, (int16_t) temp_grid_row(s, t), TEMP_GRID_NO_NUMBER,
                           t % dashed == 0 };
        if (set.n > 0 && t - prev_t == set.step && prev_y - l.y < set.dy) {
            set.dy = prev_y - l.y;              // two lines side by side, a step apart
        }
        prev_t = t;
        prev_y = l.y;
        int i = set.n++;                        // insertion into the numbers' order
        for (; i > 0 && temp_grid_before(&l, &out[i - 1]); --i) { out[i] = out[i - 1]; }
        out[i] = l;
    }
    return set;
}

// The numbers' rhythm: every line's number (1), every other line's (2) or every fourth's (4),
// so that the lines with one stand at least a number's ink (`ink_h` rows: temp_grid_ink_h) and
// its clear rows apart, `dy` the smallest rows between two lines a step apart (TempGridSet.dy).
static inline int temp_grid_every(int dy, int ink_h) {
    int every = 1;
    while (every < TEMP_GRID_EVERY_MAX && every * dy < ink_h + TEMP_GRID_NUM_GAP) {
        every *= 2;
    }
    return every;
}

// The line the rhythm counts from, of lines[0..n) in the numbers' order (n >= 1): 0 if it
// shows, else the first dashed line, else the lowest.
static inline int temp_grid_from(const TempGridLine *lines, int n) {
    int lowest = lines[0].t;
    for (int i = 0; i < n; ++i) {
        if (lines[i].dashed) { return lines[i].t; }
        if (lines[i].t < lowest) { lowest = lines[i].t; }
    }
    return lowest;
}

// Each line's number of lines[0..set.n) (temp_grid_lines' order), in a plot whose top row is
// `top` and zero row `base`, its digits' ink `ink_h` rows tall (temp_grid_ink_h): the lines the
// rhythm names, in order, each centred on its line unless its ink or its outline would leave the
// plot's rows (the outline on the zero row is on the axis line) or its ink would come within the
// ink and clear rows of one placed before it. Sets each line's ink (its first ink row, or
// TEMP_GRID_NO_NUMBER) and returns how many have one.
static inline int temp_grid_numbers(TempGridLine *lines, TempGridSet set, int top, int base,
                                    int ink_h) {
    if (set.n <= 0) { return 0; }
    const int every = temp_grid_every(set.dy, ink_h), from = temp_grid_from(lines, set.n);
    int placed = 0;
    for (int i = 0; i < set.n; ++i) {
        TempGridLine *const l = &lines[i];
        l->ink = TEMP_GRID_NO_NUMBER;
        if (((l->t - from) / set.step) % every != 0) { continue; }
        const int ink = l->y - (ink_h - 1) / 2;
        if (ink - TEMP_GRID_OUTLINE < top || ink + ink_h + TEMP_GRID_OUTLINE > base) { continue; }
        bool near = false;
        for (int j = 0; j < i && !near; ++j) {
            const int dy = lines[j].ink - ink;
            near = lines[j].ink != TEMP_GRID_NO_NUMBER
                   && (dy < 0 ? -dy : dy) < ink_h + TEMP_GRID_NUM_GAP;
        }
        if (near) { continue; }
        l->ink = (int16_t) ink;
        ++placed;
    }
    return placed;
}

// THE ONE LINE on scale s (NULL: THE FLAT BAND, where none shows) in a plot whose top row is
// `top` and zero row `base`: where the first step shows no line over *low .. *high (nor a dashed
// one past it), the range widened to the nearest line past the low or past the high, the nearer
// (the lower on a tie); THE FLAT BAND's to both. With `ink_h` (THE ONE NUMBER: the numbers' ink,
// temp_grid_ink_h; 0 while they are off) it counts numbers instead, as THE NUMBERS place them on
// the lines over *low .. *high (into lines[TEMP_GRID_MAX_LINES]), and widens to the nearest line
// past the low or the high whose number the rhythm names: every `every`th line from the one
// temp_grid_from names (0 where no line shows). Returns the
// ends it widened: bit 0 the low, bit 1 the high, both only for THE FLAT BAND, 0 none (a line or
// a number shows, or the plot shows no row); *placed: how many numbers print where they widen
// nothing (THE ONE NUMBER, lines[] holding them), else 0.
static inline int temp_grid_widen(const TempGridScale *s, int top, int base, int *low,
                                  int *high, bool celsius, int ink_h, TempGridLine *lines,
                                  int *placed) {
    int step = celsius ? TEMP_GRID_STEP_C : TEMP_GRID_STEP_F, from = 0, vlo, vhi;
    const int dashed = celsius ? TEMP_GRID_DASHED_C : TEMP_GRID_DASHED_F;
    *placed = 0;
    if (top + TEMP_GRID_ROW_TOP > base - TEMP_GRID_ROW_BASE) { return 0; }
    if (s && ink_h > 0) {
        const TempGridSet set = temp_grid_lines(s, top, base, *low, *high, celsius, lines);
        *placed = temp_grid_numbers(lines, set, top, base, ink_h);
        if (*placed > 0) { return 0; }
        if (set.n > 0) {                        // the lines the rhythm gives a number
            from = temp_grid_from(lines, set.n);
            step = set.step * temp_grid_every(set.dy, ink_h);
        }
    } else if (s && temp_grid_rows_values(s, top, base, &vlo, &vhi)) {
        const int lo = *low > vlo ? *low : vlo, hi = *high < vhi ? *high : vhi;
        if (temp_grid_next(vlo - 1, step, dashed, lo, hi) <= vhi) { return 0; }   // a line shows
    }
    const int l = from + (int) (temp_grid_ceil_div(*low - from, step) - 1) * step;    // under
    const int h = from + (int) (temp_grid_floor_div(*high - from, step) + 1) * step;  // over
    const int ends = !s ? 3 : (*low - l <= h - *high ? 1 : 2);
    if (ends & 1) { *low = l; }
    if (ends & 2) { *high = h; }
    return ends;
}

// Temperature t's byte on the band (THE SCALE's b(t): bytes g_lo and g_hi are t_min_f and
// t_max_f °F, t_max_f > t_min_f), rounded down, or up with `up`. In °C with `celsius`.
static inline int temp_grid_byte(int g_lo, int g_hi, int t_min_f, int t_max_f, int t,
                                 bool celsius, bool up) {
    const int32_t g = g_hi - g_lo, ts = t_max_f - t_min_f;
    const int32_t den = celsius ? 5 : 1, m = celsius ? 9 : 1;
    const int32_t c0 = celsius ? 160 - 5 * t_min_f : -t_min_f;
    const int32_t num = (int32_t) g_lo * den * ts + (m * t + c0) * g, d = den * ts;
    return (int) (up ? temp_grid_ceil_div(num, d) : temp_grid_floor_div(num, d));
}

// THE FLAT BAND: where the band has no slope and the curve's fit range is one byte r_lo, the
// band becomes that byte and the next (the one under it at 255) one °F apart, the curve's
// TEMP_MIN on its byte. True where it did; false leaves the band as it is.
static inline bool temp_grid_flat_band(int *g_lo, int *g_hi, int *t_min_f, int *t_max_f,
                                       int r_lo, int r_hi) {
    if (r_lo != r_hi || (*g_hi > *g_lo && *t_max_f > *t_min_f)) { return false; }
    const int b = r_lo < 255 ? r_lo : 254;
    *t_min_f -= r_lo - b;
    *t_max_f = *t_min_f + 1;
    *g_lo = b;
    *g_hi = b + 1;
    return true;
}

// The grid lines' scale for one redraw: the band (bytes g_lo .. g_hi are t_min_f .. t_max_f °F)
// and the range the lines take, low .. high, as THE ONE LINE, THE ONE NUMBER or THE SECOND LINE
// widened it; ok false: no scale, no lines.
typedef struct { int16_t g_lo, g_hi, t_min_f, t_max_f, low, high; uint8_t ok; } TempGridFit;

// THE ONE NUMBER: the curve's margins m (temp_axis_pad.h THE MARGINS) where the curve's own fit
// prints no number `ink_h` rows tall (temp_grid_ink_h), at least the rows a number needs with its
// line on a margin row, its ink (THE NUMBERS) and its outline inside the plot: (ink_h - 1) / 2 and
// the outline over it at the top, the rest of its ink, the outline and the zero row under it at
// the bottom; a larger margin (an anchored edge's) stays. ink_h 0: m.
static inline TempMargin temp_grid_margins(TempMargin m, int ink_h) {
    if (ink_h > 0) {
        const int over = (ink_h - 1) / 2 + TEMP_GRID_OUTLINE;
        const int under = ink_h - (ink_h - 1) / 2 + TEMP_GRID_OUTLINE;
        if (m.top < over) { m.top = (int16_t) over; }
        if (m.bottom < under) { m.bottom = (int16_t) under; }
    }
    return m;
}

// The lines on the fit `fit` in a plot `plot_h` content rows tall, on g's band and over its range
// (into lines[]), and into *placed how many print a number `ink_h` rows tall (THE NUMBERS; 0 with
// ink_h 0); none without a scale.
static inline TempGridSet temp_grid_fit_lines(TempAxisFit fit, const TempGridFit *g, int plot_h,
                                              bool celsius, int ink_h, TempGridLine *lines,
                                              int *placed) {
    TempGridScale s;
    *placed = 0;
    if (!temp_grid_scale(plot_h, fit.off, fit.d, fit.span, g->g_lo, g->g_hi, g->t_min_f,
                         g->t_max_f, celsius, &s)) {
        return (TempGridSet){ 0, 0, INT16_MAX };
    }
    const TempGridSet set = temp_grid_lines(&s, 0, plot_h, g->low, g->high, celsius, lines);
    if (ink_h > 0) { *placed = temp_grid_numbers(lines, set, 0, plot_h, ink_h); }
    return set;
}

// How many of the lines on the fit `fit` print a number `ink_h` rows tall (temp_grid_fit_lines).
static inline int temp_grid_fit_numbers(TempAxisFit fit, const TempGridFit *g, int plot_h,
                                        bool celsius, int ink_h, TempGridLine *lines) {
    int placed;
    temp_grid_fit_lines(fit, g, plot_h, celsius, ink_h, lines, &placed);
    return placed;
}

// The fit over the fit range r on the margins m (temp_axis_fit_range), exact: where a byte under
// the wire's 0 widened it, its offset rounds that byte's rows down, where temp_axis_fit_range
// rounds them towards 0, so a line widened in lands on its margin row or a row inside it.
static inline TempAxisFit temp_grid_fit_exact(TempAxisRange r, TempMargin m, int plot_h,
                                              int full_scale) {
    TempAxisFit fit = temp_axis_fit_range(r, m, plot_h, full_scale);
    if (r.lo < 0) {
        fit.off = m.bottom - (int) temp_grid_floor_div((int32_t) r.lo * fit.d, fit.span);
    }
    return fit;
}

// One fit temp_grid_fit_one tries, on the margins m: the curve's fit over the fit range *r, THE ONE
// LINE on its scale (with the numbers' ink `ink_h`, THE ONE NUMBER: temp_grid_widen) and, where an
// end widened, the fit again with *r taking that line's byte (rounded outward) where it lies past
// it, so the line lands on the margin row or a row inside it. For THE ONE LINE the fit's offset
// rounds a negative byte's rows towards 0, as temp_axis_fit_range does, and the line can land a
// row past its margin row; for THE ONE NUMBER it rounds down (temp_grid_fit_exact). The band is
// g's (`flat`: THE FLAT BAND made it); the lines' range goes into g, the fit into *fit, the range
// it fits into *r. Returns how many numbers `ink_h` rows tall the lines print then (THE NUMBERS,
// into lines[]), 0 for THE ONE LINE.
static inline int temp_grid_fit_on(TempAxisRange *r, TempMargin m, int plot_h, int full_scale,
                                   bool flat, int low, int high, bool celsius, int ink_h,
                                   TempGridLine *lines, TempGridFit *g, TempAxisFit *fit) {
    *fit = temp_axis_fit_range(*r, m, plot_h, full_scale);
    g->low = (int16_t) low;
    g->high = (int16_t) high;
    g->ok = 0;
    TempGridScale s;
    if (!temp_grid_scale(plot_h, fit->off, fit->d, fit->span, g->g_lo, g->g_hi, g->t_min_f,
                         g->t_max_f, celsius, &s)) {
        return 0;
    }
    g->ok = 1;
    int placed;
    const int ends = temp_grid_widen(flat ? NULL : &s, 0, plot_h, &low, &high, celsius, ink_h,
                                     lines, &placed);
    if (!ends) { return placed; }               // the fit stays, its numbers counted
    g->low = (int16_t) low;
    g->high = (int16_t) high;
    if (ends & 1) {
        const int b = temp_grid_byte(g->g_lo, g->g_hi, g->t_min_f, g->t_max_f, low, celsius,
                                     false);
        if (b < r->lo) { r->lo = b; }
    }
    if (ends & 2) {
        const int b = temp_grid_byte(g->g_lo, g->g_hi, g->t_min_f, g->t_max_f, high, celsius,
                                     true);
        if (b > r->hi) { r->hi = b; }
    }
    if (ink_h <= 0) {                           // THE ONE LINE
        *fit = temp_axis_fit_range(*r, m, plot_h, full_scale);
        return 0;
    }
    *fit = temp_grid_fit_exact(*r, m, plot_h, full_scale);
    return temp_grid_fit_numbers(*fit, g, plot_h, celsius, ink_h, lines);
}

// THE SECOND LINE's end: of the line a step under the one line a fit shows (its byte b_under,
// rounded down) and the line a step over it (b_over, rounded up), the one that widens the fit
// range *r less (the lower on a tie), where it widens nothing (its byte inside *r: a feels-like or
// dew point line took the fit range past the air's) or the curve's own fit range, `own_span`
// bytes, keeps TEMP_GRID_KEEP_NUM / TEMP_GRID_KEEP_DEN of the range widened to it. Returns 1 for
// the low, 2 for the high, *r widened to it; 0 where the curve would keep less, *r as it was.
static inline int temp_grid_second_end(int b_under, int b_over, int own_span, TempAxisRange *r) {
    TempAxisRange w = *r;
    const int end = r->lo - b_under <= b_over - r->hi ? 1 : 2;
    if (end == 1 && b_under < w.lo) { w.lo = b_under; }
    if (end == 2 && b_over > w.hi) { w.hi = b_over; }
    if (w.hi - w.lo > r->hi - r->lo
            && TEMP_GRID_KEEP_DEN * own_span < TEMP_GRID_KEEP_NUM * (w.hi - w.lo)) {
        return 0;
    }
    *r = w;
    return end;
}

// THE SECOND LINE on the fit `fit` of a plot `plot_h` content rows tall, over the fit range `r`,
// the band and the lines' range in *g, the curve's own fit range `own_span` bytes tall and its
// margins m: where its lines (into lines[]) are one, the fit widened to the line a step past it
// (temp_grid_second_end), on the numbers' margins while they print (`ink_h`, temp_grid_margins,
// where those leave the curve TEMP_AXIS_CURVE_MIN rows), exact; *g's range widened with it. That
// fit where it shows two lines and prints no fewer numbers than `fit`; else `fit`, *g as it was.
static inline TempAxisFit temp_grid_second(int own_span, TempAxisRange r, TempMargin m, int plot_h,
                                           int full_scale, bool celsius, int ink_h,
                                           TempGridLine *lines, TempGridFit *g, TempAxisFit fit) {
    int placed, placed_two;
    const TempGridSet one = temp_grid_fit_lines(fit, g, plot_h, celsius, ink_h, lines, &placed);
    if (one.n != 1) { return fit; }
    const int under = lines[0].t - one.step, over = lines[0].t + one.step;
    const int end = temp_grid_second_end(
        temp_grid_byte(g->g_lo, g->g_hi, g->t_min_f, g->t_max_f, under, celsius, false),
        temp_grid_byte(g->g_lo, g->g_hi, g->t_min_f, g->t_max_f, over, celsius, true),
        own_span, &r);
    if (!end) { return fit; }
    TempMargin mn = temp_grid_margins(m, ink_h);
    if (!temp_axis_curve_keeps_rows(mn, plot_h)) { mn = m; }
    const TempAxisFit wide = temp_grid_fit_exact(r, mn, plot_h, full_scale);
    TempGridFit two = *g;
    if (end == 1 && under < two.low) { two.low = (int16_t) under; }
    if (end == 2 && over > two.high) { two.high = (int16_t) over; }
    if (temp_grid_fit_lines(wide, &two, plot_h, celsius, ink_h, lines, &placed_two).n < 2
            || placed_two < placed) {
        return fit;
    }
    *g = two;
    return wide;
}

// The fit THE ONE LINE and THE ONE NUMBER give, the first part of temp_grid_fit's (which says what
// the arguments are): THE ONE LINE on the margins m, the fit as Grid lines off draws it where a
// line shows; while the lines print numbers `ink_h` rows tall and that fit prints none, THE ONE
// NUMBER on the numbers' margins (temp_grid_margins, where they leave the curve
// TEMP_AXIS_CURVE_MIN rows), where it prints one; else the first fit (temp_grid_fit_on). The band
// and the lines' range into *g, the fit range it fits into *taken; returns the fit.
static inline TempAxisFit temp_grid_fit_one(TempAxisRange r, TempMargin m, int plot_h,
                                            int full_scale, int g_lo, int g_hi, int t_min_f,
                                            int t_max_f, int low, int high, bool celsius,
                                            int ink_h, TempGridLine *lines, TempGridFit *g,
                                            TempAxisRange *taken) {
    const bool flat = temp_grid_flat_band(&g_lo, &g_hi, &t_min_f, &t_max_f, r.lo, r.hi);
    *g = (TempGridFit){ (int16_t) g_lo, (int16_t) g_hi, (int16_t) t_min_f, (int16_t) t_max_f,
                        (int16_t) low, (int16_t) high, 0 };
    TempAxisFit fit, numbered;
    TempAxisRange nr = r;
    *taken = r;
    temp_grid_fit_on(taken, m, plot_h, full_scale, flat, low, high, celsius, 0, lines, g, &fit);
    if (ink_h <= 0 || temp_grid_fit_numbers(fit, g, plot_h, celsius, ink_h, lines) > 0) {
        return fit;                             // none is asked for, or a number prints
    }
    const TempMargin mn = temp_grid_margins(m, ink_h);
    TempGridFit gn = *g;
    if (temp_axis_curve_keeps_rows(mn, plot_h)    // SHORT GRAPHS
            && temp_grid_fit_on(&nr, mn, plot_h, full_scale, flat, low, high, celsius, ink_h, lines,
                                &gn, &numbered) > 0) {
        *g = gn;
        *taken = nr;
        return numbered;
    }
    return fit;
}

// The curve's fit (temp_axis_pad.h temp_axis_fit_range: the fit range `r`, bytes, on the
// margins `m` of a plot `plot_h` content rows tall) as a graph with grid lines takes it. The band
// bytes g_lo .. g_hi are t_min_f .. t_max_f °F (THE SCALE; THE FLAT BAND where it has no slope),
// the range the high and low name low .. high (the display unit, °C with `celsius`), the numbers
// `ink_h` rows tall (temp_grid_ink_h; 0 with Grid line values Off). THE ONE LINE and THE ONE
// NUMBER (temp_grid_fit_one), then THE SECOND LINE on the fit they give (temp_grid_second), `r`
// the curve's own fit range. lines[] is the scratch: TEMP_GRID_MAX_LINES lines. The band and the
// lines' range into *g; returns the fit.
static inline TempAxisFit temp_grid_fit(TempAxisRange r, TempMargin m, int plot_h, int full_scale,
                                        int g_lo, int g_hi, int t_min_f, int t_max_f, int low,
                                        int high, bool celsius, int ink_h, TempGridLine *lines,
                                        TempGridFit *g) {
    TempAxisRange taken;
    const TempAxisFit fit = temp_grid_fit_one(r, m, plot_h, full_scale, g_lo, g_hi, t_min_f,
                                              t_max_f, low, high, celsius, ink_h, lines, g, &taken);
    return temp_grid_second(r.hi - r.lo, taken, m, plot_h, full_scale, celsius, ink_h, lines, g,
                            fit);
}

// A number `w` columns wide on a plot from column x0 to x1 (exclusive): the first column of
// each place `side` names (TEMP_GRID_LEFT, _RIGHT, _BOTH, _OFF) into xs[2]; how many.
static inline int temp_grid_xs(int side, int x0, int x1, int w, int xs[2]) {
    int n = 0;
    if (side == TEMP_GRID_LEFT || side == TEMP_GRID_BOTH) { xs[n++] = x0 + TEMP_GRID_EDGE; }
    if (side == TEMP_GRID_RIGHT || side == TEMP_GRID_BOTH) { xs[n++] = x1 - TEMP_GRID_EDGE - w; }
    return n;
}

// Whether a number `w` columns wide from column x, its ink `ink_h` rows from row ink_top, gives
// way to one of boxes[0..n) (the high's and the low's ink On graph): it would come within
// TEMP_GRID_GIVE_SIDE columns beside, or TEMP_GRID_GIVE_OVER rows over or under, its ink.
static inline bool temp_grid_gives_way(int x, int w, int ink_top, int ink_h,
                                       const TempGridInkBox *boxes, int n) {
    for (int i = 0; i < n; ++i) {
        const TempGridInkBox *const b = &boxes[i];
        if (x - TEMP_GRID_GIVE_SIDE < b->x1 && x + w + TEMP_GRID_GIVE_SIDE > b->x0
                && ink_top - TEMP_GRID_GIVE_OVER < b->ink_top + b->ink_h
                && ink_top + ink_h + TEMP_GRID_GIVE_OVER > b->ink_top) {
            return true;
        }
    }
    return false;
}

// THE SIZES: whether a graph of `days` days (forecast_days.h forecast_days_count: 0 for an hourly
// graph) prints its lines' numbers in Gothic 18, the smaller size: a days graph of
// TEMP_GRID_SMALL_DAYS days or more.
static inline bool temp_grid_small(int days) {
    return days >= TEMP_GRID_SMALL_DAYS;
}

// The numbers' digit ink, in rows: Gothic 18's with `small` (temp_grid_small), else Gothic 24's.
static inline int temp_grid_ink_h(bool small) {
    return small ? TEMP_GRID_INK_H_SMALL : TEMP_GRID_INK_H;
}

// THE SIZES: whether the high and low print in Gothic 24 though Larger graph fonts (`large`) is
// off: while the lines' numbers show (`numbers`: Grid lines on, Grid line values not Off), on
// every graph but one whose numbers print small (`days`, temp_grid_small). With Larger graph
// fonts on they print in Gothic 24 anyway.
static inline bool temp_grid_hilo_large(bool numbers, bool large, int days) {
    return numbers && !large && !temp_grid_small(days);
}

// THE LOOK: the first run of ink a line draws that starts at column x or right of it, on a plot
// from column x0 (its left edge, which the pattern is anchored to) to x1 (exclusive); its width
// into *w, cut at x1. x1 or more where no run is left. A dashed line's runs are TEMP_GRID_DASH_ON
// wide from x0 every TEMP_GRID_DASH_ON + TEMP_GRID_DASH_OFF columns, a dotted line's a column from
// x0 + 1 every TEMP_GRID_DOT_EVERY; so from x0 a run, then from its end the next: every run, left
// to right.
static inline int temp_grid_run(bool dashed, int x, int x0, int x1, int *w) {
    const int period = dashed ? TEMP_GRID_DASH_ON + TEMP_GRID_DASH_OFF : TEMP_GRID_DOT_EVERY;
    const int on = dashed ? TEMP_GRID_DASH_ON : 1, first = dashed ? x0 : x0 + 1;
    const int k = x > first ? (int) temp_grid_ceil_div(x - first, period) : 0;
    const int start = first + k * period;
    *w = x1 - start < on ? x1 - start : on;
    return start;
}
