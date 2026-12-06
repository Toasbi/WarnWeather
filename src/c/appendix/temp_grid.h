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
// highest byte over every hour sent are TEMP_MIN and TEMP_MAX, or, with the high and low
// naming the scale (config.h GRAPH_OPT_SCALE_NUMS), bytes 0 and 250 are (forecast-series.js
// tempScaleRange). fit_temp_axis then puts byte b on row off + b * d / span above the plot's
// zero row (temp_axis_pad.h TempAxisFit), which the curve takes floored. So a temperature t in
// the display unit stands on screen row
//     y(t) = y0 - floor((p * t + q) / r)
// with y0 = zero_y - off and p, q, r from the two (temp_grid_scale): a value exactly on a
// byte lands on the curve's own row for that byte.
//
// THE LINES. A dotted line every 5 °C or 10 °F, a solid one at 0 and at every multiple of
// 20 °C or 40 °F, below 0 too; 32 °F gets no line of its own. Only over the curve's own
// range: a line's value lies between the low and the high the graph names (the values the
// high and low labels print: the hours on screen, or with GRAPH_OPT_SCALE_NUMS the scale's
// ends), never above the high or below the low. And only on the plot's rows from its top + 2
// to its zero row - 3 (nearer, it reads as the plot's frame). Where two
// shown lines would stand under TEMP_GRID_MIN_GAP rows apart the step doubles (5, 10, 20 ...
// °C; 10, 20, 40 ... °F), at every graph height. Order: 0 first, then the other solid lines,
// then the dotted ones, each group nearest 0 first (the lower of two as near).
//
// THE NUMBERS. In the high and low's font, Gothic 24, bold with Bold values (its digit ink 14
// rows, 10 under the box top, in both faces: status_metrics.h status_cap_h and status_ink_top,
// and the font's own glyphs, scripts/text-fonts-system.json), centred on their lines (the line
// on the ink's 7th row), each keeping TEMP_GRID_NUM_GAP clear rows from the next one's ink.
// In a steady rhythm: where the lines stand closer than that, every other line has its number,
// counted from 0 or a solid line; every fourth where even that is too close. Placed in the
// lines' order; a number whose ink would leave the plot's rows, or come too near one already
// placed, is left out (its line stays). At the plot's left edge (2 px in: right of the axis
// line On axis), at its right edge (2 px in, right-aligned) or both. A number gives way where
// it would come within 2 px beside, or 3 px over or under, the high's or the low's ink.
#include <stdbool.h>
#include <stdint.h>

#define TEMP_GRID_STEP_C        5     // a dotted line every 5 °C
#define TEMP_GRID_STEP_F        10    // or 10 °F
#define TEMP_GRID_SOLID_C       20    // a solid line at every multiple of 20 °C (0 among them)
#define TEMP_GRID_SOLID_F       40    // or 40 °F
#define TEMP_GRID_MIN_GAP       8     // rows between two shown lines, else the step doubles
#define TEMP_GRID_ROW_TOP       2     // the first row a line shows on: the plot's top + 2
#define TEMP_GRID_ROW_BASE      3     // the last: the zero row - 3
#define TEMP_GRID_INK_H         14    // Gothic 24's digit ink (status_metrics.h status_cap_h)
#define TEMP_GRID_INK_TOP       10    // its box top to its ink (status_ink_top)
#define TEMP_GRID_NUM_GAP       6     // clear rows between two numbers' ink
#define TEMP_GRID_EVERY_MAX     4     // every fourth line's number at the most
#define TEMP_GRID_EDGE          2     // a number's columns in from the plot's edge
#define TEMP_GRID_GIVE_SIDE     2     // columns a number keeps from the high's or low's ink
#define TEMP_GRID_GIVE_OVER     3     // rows it keeps over or under it
#define TEMP_GRID_MAX_LINES     32    // emery's tallest plot (228 rows) shows 29 at most
#define TEMP_GRID_NO_NUMBER     (-32767)   // a line without a number (TempGridLine.ink)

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

// One line: its value (display unit), its row, whether it is solid, and its number's first
// ink row (TEMP_GRID_NO_NUMBER: none).
typedef struct { int16_t t, y, ink; bool solid; } TempGridLine;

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

// Whether line a comes before line b in the numbers' order: 0, then the solid lines, then
// the dotted ones, each group nearest 0 first, the lower of two as near.
static inline bool temp_grid_before(const TempGridLine *a, const TempGridLine *b) {
    if ((a->t == 0) != (b->t == 0)) { return a->t == 0; }
    if (a->solid != b->solid) { return a->solid; }
    const int aa = a->t < 0 ? -a->t : a->t, ab = b->t < 0 ? -b->t : b->t;
    return aa != ab ? aa < ab : a->t < b->t;
}

// The lines on scale s in a plot whose top row is `top` and zero row `base` (screen rows), in
// the numbers' order, into out[TEMP_GRID_MAX_LINES], their numbers not yet placed
// (TEMP_GRID_NO_NUMBER), over the curve's range `low` .. `high` (whole degrees in the display
// unit: the low and the high the graph names). The values the lines take are those of that
// range the shown rows hold, [lo, hi]; the step doubles while two lines of it would stand
// under TEMP_GRID_MIN_GAP rows apart: at once while there are more of them than the rows
// could hold so far apart, else by their rows.
static inline TempGridSet temp_grid_lines(const TempGridScale *s, int top, int base, int low,
                                          int high, bool celsius, TempGridLine *out) {
    TempGridSet set = { 0, celsius ? TEMP_GRID_STEP_C : TEMP_GRID_STEP_F, INT16_MAX };
    const int solid = celsius ? TEMP_GRID_SOLID_C : TEMP_GRID_SOLID_F;
    const int y_top = top + TEMP_GRID_ROW_TOP, y_base = base - TEMP_GRID_ROW_BASE;
    if (y_top > y_base) { return set; }
    int lo = temp_grid_value_from(s, y_base), hi = temp_grid_value_to(s, y_top);
    if (lo < low) { lo = low; }      // never below the low the graph names
    if (hi > high) { hi = high; }    // nor above its high
    if (lo < -TEMP_GRID_T_LIMIT) { lo = -TEMP_GRID_T_LIMIT; }   // a scale no weather has
    if (hi > TEMP_GRID_T_LIMIT) { hi = TEMP_GRID_T_LIMIT; }
    if (lo > hi) { return set; }
    int k0, k1;
    for (;; set.step *= 2) {
        k0 = (int) temp_grid_ceil_div(lo, set.step);
        k1 = (int) temp_grid_floor_div(hi, set.step);
        if (k1 - k0 < 1) { break; }                            // one line or none
        if ((k1 - k0) * TEMP_GRID_MIN_GAP > y_base - y_top) { continue; }   // too many
        bool apart = true;
        for (int k = k0, prev = temp_grid_row(s, k0 * set.step); apart && k < k1; ++k) {
            const int y = temp_grid_row(s, (k + 1) * set.step);
            apart = prev - y >= TEMP_GRID_MIN_GAP;
            prev = y;
        }
        if (apart) { break; }
    }
    for (int k = k0; k <= k1 && set.n < TEMP_GRID_MAX_LINES; ++k) {
        const int t = k * set.step;
        TempGridLine l = { (int16_t) t, (int16_t) temp_grid_row(s, t), TEMP_GRID_NO_NUMBER,
                           t % solid == 0 };
        if (set.n > 0) {
            const int dy = out[set.n - 1].y - l.y;   // the previous line is a step lower
            if (dy < set.dy) { set.dy = dy; }
        }
        int i = set.n++;                              // insertion into the numbers' order
        for (; i > 0 && temp_grid_before(&l, &out[i - 1]); --i) { out[i] = out[i - 1]; }
        out[i] = l;
    }
    return set;
}

// The numbers' rhythm: every line's number (1), every other line's (2) or every fourth's (4),
// so that the lines with one stand at least a number's ink and its clear rows apart, `dy`
// the smallest rows between two lines a step apart (TempGridSet.dy).
static inline int temp_grid_every(int dy) {
    int every = 1;
    while (every < TEMP_GRID_EVERY_MAX && every * dy < TEMP_GRID_INK_H + TEMP_GRID_NUM_GAP) {
        every *= 2;
    }
    return every;
}

// The line the rhythm counts from, of lines[0..n) in the numbers' order (n >= 1): 0 if it
// shows, else the first solid line, else the lowest.
static inline int temp_grid_from(const TempGridLine *lines, int n) {
    int lowest = lines[0].t;
    for (int i = 0; i < n; ++i) {
        if (lines[i].solid) { return lines[i].t; }
        if (lines[i].t < lowest) { lowest = lines[i].t; }
    }
    return lowest;
}

// Each line's number of lines[0..set.n) (temp_grid_lines' order), in a plot whose top row is
// `top` and zero row `base`: the lines the rhythm names, in order, each centred on its line
// unless its ink would leave the plot's rows or come within the ink and clear rows of one
// placed before it. Sets each line's ink (its first ink row, or TEMP_GRID_NO_NUMBER) and
// returns how many have one.
static inline int temp_grid_numbers(TempGridLine *lines, TempGridSet set, int top, int base) {
    if (set.n <= 0) { return 0; }
    const int every = temp_grid_every(set.dy), from = temp_grid_from(lines, set.n);
    int placed = 0;
    for (int i = 0; i < set.n; ++i) {
        TempGridLine *const l = &lines[i];
        l->ink = TEMP_GRID_NO_NUMBER;
        if (((l->t - from) / set.step) % every != 0) { continue; }
        const int ink = l->y - (TEMP_GRID_INK_H - 1) / 2;
        if (ink < top || ink + TEMP_GRID_INK_H > base) { continue; }
        bool near = false;
        for (int j = 0; j < i && !near; ++j) {
            const int dy = lines[j].ink - ink;
            near = lines[j].ink != TEMP_GRID_NO_NUMBER
                   && (dy < 0 ? -dy : dy) < TEMP_GRID_INK_H + TEMP_GRID_NUM_GAP;
        }
        if (near) { continue; }
        l->ink = (int16_t) ink;
        ++placed;
    }
    return placed;
}

// A number `w` columns wide on a plot from column x0 to x1 (exclusive): the first column of
// each place `side` names (TEMP_GRID_LEFT, _RIGHT, _BOTH, _OFF) into xs[2]; how many.
static inline int temp_grid_xs(int side, int x0, int x1, int w, int xs[2]) {
    int n = 0;
    if (side == TEMP_GRID_LEFT || side == TEMP_GRID_BOTH) { xs[n++] = x0 + TEMP_GRID_EDGE; }
    if (side == TEMP_GRID_RIGHT || side == TEMP_GRID_BOTH) { xs[n++] = x1 - TEMP_GRID_EDGE - w; }
    return n;
}

// Whether a number `w` columns wide from column x, its ink from row ink_top, gives way to one
// of boxes[0..n) (the high's and the low's ink On graph): it would come within
// TEMP_GRID_GIVE_SIDE columns beside, or TEMP_GRID_GIVE_OVER rows over or under, its ink.
static inline bool temp_grid_gives_way(int x, int w, int ink_top, const TempGridInkBox *boxes,
                                       int n) {
    for (int i = 0; i < n; ++i) {
        const TempGridInkBox *const b = &boxes[i];
        if (x - TEMP_GRID_GIVE_SIDE < b->x1 && x + w + TEMP_GRID_GIVE_SIDE > b->x0
                && ink_top - TEMP_GRID_GIVE_OVER < b->ink_top + b->ink_h
                && ink_top + TEMP_GRID_INK_H + TEMP_GRID_GIVE_OVER > b->ink_top) {
            return true;
        }
    }
    return false;
}
