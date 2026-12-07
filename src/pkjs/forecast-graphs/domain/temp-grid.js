// src/pkjs/forecast-graphs/domain/temp-grid.js — ES5. Grid lines (emery only;
// docs/adr/0013-grid-lines-ride-the-graph-style.md): the forecast graph's temperature lines and
// their numbers, the settings page's mirror of the watch's rules in src/c/appendix/temp_grid.h
// (its comment states them: THE SCALE, THE LINES, THE NUMBERS). Every function here is that
// header's function of the same name, in the same integer arithmetic, so the preview draws
// exactly the lines and numbers the watch does; scripts/check-temp-grid-lockstep.js holds the
// two together over test/c/temp_grid_dump.c's results, and test/forecast-graphs/domain/
// temp-grid.test.js pins the mirror's own cases.
//
// A plot's scale puts temperature t (in the display unit) on screen row
//     y(t) = y0 - floor((p * t + q) / r)
// built by scale() from the curve's fit and its band (TEMP_MIN / TEMP_MAX). lines() gives the
// lines a plot shows, over the curve's range (the low and the high the graph names) and every
// solid line past it the plot's rows hold, in the numbers' order (0, the solid lines, the dotted
// ones, each group nearest 0 first); widen() the range THE TWO LINES widen to where fewer than
// two lines show, and fit() the curve's fit widened with it (the watch's integer fit; the
// preview widens its own scale's ends by widen()); numbers() sets each line's number's first
// ink row (null: none); xs() the numbers' columns; givesWay() whether a number gives way to the
// high's or the low's ink.
//
// Every product stays inside 2^31 (the header's bounds), so plain numbers hold them exactly.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated
// <script> in the settings-page webview (window.TempGrid), which has no require().
(function () {
    var STEP_C = 5;          // a dotted line every 5 °C
    var STEP_F = 10;         // or 10 °F
    var SOLID_C = 20;        // a solid line at every multiple of 20 °C (0 among them)
    var SOLID_F = 40;        // or 40 °F
    var MIN_GAP = 8;         // rows between two shown lines, else the step doubles
    var ROW_TOP = 2;         // the first row a line shows on: the plot's top + 2
    var ROW_BASE = 3;        // the last: the zero row - 3
    var INK_H = 14;          // Gothic 24's digit ink, regular and bold
    var INK_TOP = 10;        // its box top to its ink
    var NUM_GAP = 6;         // clear rows between two numbers' ink
    var EVERY_MAX = 4;       // every fourth line's number at the most
    var EDGE = 2;            // a number's columns in from the plot's edge
    var GIVE_SIDE = 2;       // columns a number keeps from the high's or low's ink
    var GIVE_OVER = 3;       // rows it keeps over or under it
    var MAX_LINES = 32;      // the most lines a plot shows (emery's tallest: 29)
    var F_MIN = -150;        // the band's bounds, °F
    var F_MAX = 200;
    var T_LIMIT = 999;       // the values a line can name
    var INT16_MAX = 32767;   // TempGridSet.dy with one line or none

    // Where the numbers stand (graph_style.h GS_GRID_VALUES_*).
    var SIDE = { LEFT: 0, RIGHT: 1, BOTH: 2, OFF: 3 };

    /**
     * a / b rounded down (temp_grid_floor_div).
     * @param {number} a An integer.
     * @param {number} b A positive integer.
     * @returns {number}
     */
    function floorDiv(a, b) {
        var m = ((a % b) + b) % b;
        return (a - m) / b;
    }

    /**
     * a / b rounded up (temp_grid_ceil_div).
     * @param {number} a An integer.
     * @param {number} b A positive integer.
     * @returns {number}
     */
    function ceilDiv(a, b) {
        return -floorDiv(-a, b);
    }

    /**
     * The scale of a plot whose zero row is screen row zeroY (temp_grid_scale): the curve's fit
     * (off, d, span: temp_axis_pad.h TempAxisFit) and its band, bytes gLo and gHi being tMinF
     * and tMaxF °F.
     * @param {number} zeroY The plot's zero row.
     * @param {number} off The fit's offset.
     * @param {number} d The fit's rows between the band's ends.
     * @param {number} span The fit's bytes between them.
     * @param {number} gLo The byte TEMP_MIN stands on.
     * @param {number} gHi The byte TEMP_MAX stands on.
     * @param {number} tMinF TEMP_MIN, whole °F.
     * @param {number} tMaxF TEMP_MAX, whole °F.
     * @param {boolean} celsius Values in °C.
     * @returns {?{p: number, q: number, r: number, y0: number}} null where the scale has no
     *     slope or the band lies outside the bounds: no lines.
     */
    function scale(zeroY, off, d, span, gLo, gHi, tMinF, tMaxF, celsius) {
        var g = gHi - gLo, t = tMaxF - tMinF;
        if (g <= 0 || t <= 0 || d <= 0 || span <= 0 || gLo < 0 || gHi > 255
                || tMinF < F_MIN || tMaxF > F_MAX) {
            return null;
        }
        var den = celsius ? 5 : 1, m = celsius ? 9 : 1;
        var c0 = celsius ? 160 - 5 * tMinF : -tMinF;
        return { p: g * d * m, q: (gLo * den * t + c0 * g) * d, r: den * t * span,
            y0: zeroY - off };
    }

    /**
     * Temperature t's screen row (temp_grid_row).
     * @param {{p: number, q: number, r: number, y0: number}} s The scale.
     * @param {number} t A whole temperature in the display unit.
     * @returns {number}
     */
    function row(s, t) {
        return s.y0 - floorDiv(s.p * t + s.q, s.r);
    }

    /**
     * The lowest temperature whose row is y or above (temp_grid_value_from).
     * @param {{p: number, q: number, r: number, y0: number}} s The scale.
     * @param {number} y A screen row.
     * @returns {number}
     */
    function valueFrom(s, y) {
        return ceilDiv((s.y0 - y) * s.r - s.q, s.p);
    }

    /**
     * The highest temperature whose row is y or below (temp_grid_value_to).
     * @param {{p: number, q: number, r: number, y0: number}} s The scale.
     * @param {number} y A screen row.
     * @returns {number}
     */
    function valueTo(s, y) {
        return floorDiv((s.y0 - y + 1) * s.r - 1 - s.q, s.p);
    }

    /**
     * Whether line a comes before line b in the numbers' order (temp_grid_before).
     * @param {{t: number, solid: boolean}} a A line.
     * @param {{t: number, solid: boolean}} b Another.
     * @returns {boolean}
     */
    function before(a, b) {
        if ((a.t === 0) !== (b.t === 0)) { return a.t === 0; }
        if (a.solid !== b.solid) { return a.solid; }
        var aa = Math.abs(a.t), ab = Math.abs(b.t);
        return aa !== ab ? aa < ab : a.t < b.t;
    }

    /**
     * The values the shown rows of a plot hold, from its top row + ROW_TOP to its zero row -
     * ROW_BASE, inside T_LIMIT (temp_grid_rows_values).
     * @param {{p: number, q: number, r: number, y0: number}} s The scale.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @returns {?{lo: number, hi: number}} null where it shows no row, or no value.
     */
    function rowsValues(s, top, base) {
        var yTop = top + ROW_TOP, yBase = base - ROW_BASE;
        if (yTop > yBase) { return null; }
        var lo = valueFrom(s, yBase), hi = valueTo(s, yTop);
        if (lo < -T_LIMIT) { lo = -T_LIMIT; }
        if (hi > T_LIMIT) { hi = T_LIMIT; }
        return lo <= hi ? { lo: lo, hi: hi } : null;
    }

    /**
     * The next line's value over t at a step (temp_grid_next): the next multiple of the step in
     * lo .. hi, or the next solid line on the step's grid, whichever is lower.
     * @param {number} t A value.
     * @param {number} step The step.
     * @param {number} solid The solid lines' step.
     * @param {number} lo The range's low, inside the shown rows' values.
     * @param {number} hi Its high.
     * @returns {number}
     */
    function next(t, step, solid, lo, hi) {
        var big = step > solid ? step : solid;
        var on = (floorDiv(t, big) + 1) * big;
        var at = ceilDiv(t + 1 > lo ? t + 1 : lo, step) * step;
        return (at <= hi && at < on) ? at : on;
    }

    /**
     * The lines on scale s in a plot from row top to its zero row base, over the curve's range
     * low .. high and every solid line past it the shown rows hold, in the numbers' order, their
     * numbers not yet placed (temp_grid_lines).
     * @param {{p: number, q: number, r: number, y0: number}} s The scale.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @param {number} low The low the graph names (whole degrees, the display unit), or as
     *     widen() widened it.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @returns {{n: number, step: number, dy: number, lines: !Array<{t: number, y: number,
     *     ink: ?number, solid: boolean}>}} How many, their step, the smallest rows between two
     *     side by side a step apart (32767 for none), and the lines.
     */
    function lines(s, top, base, low, high, celsius) {
        var set = { n: 0, step: celsius ? STEP_C : STEP_F, dy: INT16_MAX, lines: [] };
        var solid = celsius ? SOLID_C : SOLID_F;
        var v = rowsValues(s, top, base);
        if (!v) { return set; }
        var lo = low > v.lo ? low : v.lo, hi = high < v.hi ? high : v.hi;
        var t, y;
        for (;; set.step *= 2) {
            var apart = true;
            t = next(v.lo - 1, set.step, solid, lo, hi);
            for (var prev = row(s, t); apart && t <= v.hi;) {
                t = next(t, set.step, solid, lo, hi);
                if (t > v.hi) { break; }
                y = row(s, t);
                apart = prev - y >= MIN_GAP;
                prev = y;
            }
            if (apart) { break; }
        }
        var out = set.lines, prevT = 0, prevY = 0;
        for (t = next(v.lo - 1, set.step, solid, lo, hi); t <= v.hi && set.n < MAX_LINES;
            t = next(t, set.step, solid, lo, hi)) {
            var l = { t: t, y: row(s, t), ink: null, solid: t % solid === 0 };
            if (set.n > 0 && t - prevT === set.step && prevY - l.y < set.dy) { set.dy = prevY - l.y; }
            prevT = t;
            prevY = l.y;
            var i = set.n;
            set.n += 1;
            for (; i > 0 && before(l, out[i - 1]); i -= 1) { out[i] = out[i - 1]; }
            out[i] = l;
        }
        return set;
    }

    /**
     * THE TWO LINES (temp_grid_widen): where the first step shows fewer than two lines over low ..
     * high (and the solid lines past it), the range widened to the nearest line past the low or
     * past the high, the nearer (the lower on a tie), or to both where none shows.
     * @param {?{p: number, q: number, r: number, y0: number}} s The scale; null for a flat band,
     *     where none shows.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @param {number} low The low the graph names.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @returns {{ends: number, low: number, high: number}} The ends widened (bit 0 the low, bit 1
     *     the high, 0 none) and the range.
     */
    function widen(s, top, base, low, high, celsius) {
        var step = celsius ? STEP_C : STEP_F, solid = celsius ? SOLID_C : SOLID_F;
        var out = { ends: 0, low: low, high: high };
        if (top + ROW_TOP > base - ROW_BASE) { return out; }
        var shown = 0, loEdge = low, hiEdge = high;
        var v = s ? rowsValues(s, top, base) : null;
        if (v) {
            var lo = low > v.lo ? low : v.lo, hi = high < v.hi ? high : v.hi;
            for (var t = next(v.lo - 1, step, solid, lo, hi); t <= v.hi && shown < 2;
                t = next(t, step, solid, lo, hi)) {
                shown += 1;
                if (t < loEdge) { loEdge = t; }
                if (t > hiEdge) { hiEdge = t; }
            }
        }
        if (shown >= 2) { return out; }
        var l = (ceilDiv(loEdge, step) - 1) * step, h = (floorDiv(hiEdge, step) + 1) * step;
        out.ends = shown === 0 ? 3 : (low - l <= h - high ? 1 : 2);
        if (out.ends & 1) { out.low = l; }
        if (out.ends & 2) { out.high = h; }
        return out;
    }

    /**
     * Temperature t's byte on the band, rounded down or up (temp_grid_byte).
     * @param {number} gLo The byte tMinF stands on.
     * @param {number} gHi The byte tMaxF stands on.
     * @param {number} tMinF Whole °F.
     * @param {number} tMaxF Whole °F, over tMinF.
     * @param {number} t A whole temperature in the display unit.
     * @param {boolean} celsius Values in °C.
     * @param {boolean} up Rounded up.
     * @returns {number}
     */
    function byte(gLo, gHi, tMinF, tMaxF, t, celsius, up) {
        var g = gHi - gLo, ts = tMaxF - tMinF;
        var den = celsius ? 5 : 1, m = celsius ? 9 : 1, c0 = celsius ? 160 - 5 * tMinF : -tMinF;
        var num = gLo * den * ts + (m * t + c0) * g, d = den * ts;
        return up ? ceilDiv(num, d) : floorDiv(num, d);
    }

    /**
     * THE FLAT BAND (temp_grid_flat_band): a band with no slope whose fit range is one byte rLo
     * becomes that byte and the next (the one under it at 255) one °F apart.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number}} b The band.
     * @param {number} rLo The fit range's lowest byte.
     * @param {number} rHi Its highest.
     * @returns {?{gLo: number, gHi: number, tMinF: number, tMaxF: number}} null: the band as it
     *     is.
     */
    function flatBand(b, rLo, rHi) {
        if (rLo !== rHi || (b.gHi > b.gLo && b.tMaxF > b.tMinF)) { return null; }
        var g = rLo < 255 ? rLo : 254, tMin = b.tMinF - (rLo - g);
        return { gLo: g, gHi: g + 1, tMinF: tMin, tMaxF: tMin + 1 };
    }

    /**
     * The curve's fit over the bytes rLo .. rHi on the margins of a plot plotH content rows tall:
     * temp_axis_pad.h temp_axis_fit_range, in its integer arithmetic (C's division truncates).
     * @param {number} rLo The lowest byte.
     * @param {number} rHi The highest.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @returns {{off: number, d: number, span: number, rows: number}}
     */
    function fitRange(rLo, rHi, m, plotH, fullScale) {
        if (rHi === rLo) { rLo = 0; rHi = fullScale; }
        var d = plotH - m.top - m.bottom;
        return { off: m.bottom - Math.trunc(rLo * d / (rHi - rLo)), d: d, span: rHi - rLo, rows: plotH };
    }

    /**
     * The curve's fit as a graph with grid lines takes it, widened by THE TWO LINES (temp_grid_fit).
     * @param {{lo: number, hi: number}} r The fit range, bytes.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number}} band The band.
     * @param {number} low The low the graph names.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @returns {{fit: {off: number, d: number, span: number, rows: number}, grid: {gLo: number,
     *     gHi: number, tMinF: number, tMaxF: number, low: number, high: number, ok: boolean,
     *     ends: number}}}
     */
    function fit(r, m, plotH, fullScale, band, low, high, celsius) {
        var f = fitRange(r.lo, r.hi, m, plotH, fullScale);
        var b = flatBand(band, r.lo, r.hi), flat = Boolean(b);
        b = b || band;
        var g = { gLo: b.gLo, gHi: b.gHi, tMinF: b.tMinF, tMaxF: b.tMaxF, low: low, high: high, ok: false,
            ends: 0 };
        var s = scale(plotH, f.off, f.d, f.span, b.gLo, b.gHi, b.tMinF, b.tMaxF, celsius);
        if (!s) { return { fit: f, grid: g }; }
        g.ok = true;
        var w = widen(flat ? null : s, 0, plotH, low, high, celsius);
        if (!w.ends) { return { fit: f, grid: g }; }
        g.ends = w.ends;
        g.low = w.low;
        g.high = w.high;
        var rLo = r.lo, rHi = r.hi;
        if (w.ends & 1) { rLo = Math.min(rLo, byte(b.gLo, b.gHi, b.tMinF, b.tMaxF, w.low, celsius, false)); }
        if (w.ends & 2) { rHi = Math.max(rHi, byte(b.gLo, b.gHi, b.tMinF, b.tMaxF, w.high, celsius, true)); }
        return { fit: fitRange(rLo, rHi, m, plotH, fullScale), grid: g };
    }

    /**
     * The numbers' rhythm (temp_grid_every): 1, 2 or 4.
     * @param {number} dy The smallest rows between two lines a step apart.
     * @returns {number}
     */
    function every(dy) {
        var e = 1;
        while (e < EVERY_MAX && e * dy < INK_H + NUM_GAP) { e *= 2; }
        return e;
    }

    /**
     * The line the rhythm counts from (temp_grid_from): 0 if it shows, else the first solid
     * line, else the lowest.
     * @param {!Array<{t: number, solid: boolean}>} ls The lines in the numbers' order (one or more).
     * @returns {number}
     */
    function from(ls) {
        var lowest = ls[0].t;
        for (var i = 0; i < ls.length; i += 1) {
            if (ls[i].solid) { return ls[i].t; }
            if (ls[i].t < lowest) { lowest = ls[i].t; }
        }
        return lowest;
    }

    /**
     * Each line's number (temp_grid_numbers): sets each line's ink, its first ink row or null.
     * @param {{n: number, step: number, dy: number, lines: !Array<Object>}} set lines()'s.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @returns {number} How many lines have a number.
     */
    function numbers(set, top, base) {
        if (set.n <= 0) { return 0; }
        var ls = set.lines, e = every(set.dy), f = from(ls), placed = 0;
        for (var i = 0; i < set.n; i += 1) {
            var l = ls[i];
            l.ink = null;
            // Exact: every line's value is a multiple of the step, `f` among them.
            if (((l.t - f) / set.step) % e !== 0) { continue; }
            var ink = l.y - Math.floor((INK_H - 1) / 2);
            if (ink < top || ink + INK_H > base) { continue; }
            var near = false;
            for (var j = 0; j < i && !near; j += 1) {
                near = ls[j].ink !== null && Math.abs(ls[j].ink - ink) < INK_H + NUM_GAP;
            }
            if (near) { continue; }
            l.ink = ink;
            placed += 1;
        }
        return placed;
    }

    /**
     * A number's first column at each place side names (temp_grid_xs).
     * @param {number} side SIDE.LEFT, RIGHT, BOTH or OFF.
     * @param {number} x0 The plot's left column.
     * @param {number} x1 Its right end (exclusive).
     * @param {number} w The number's width.
     * @returns {!Array<number>}
     */
    function xs(side, x0, x1, w) {
        var out = [];
        if (side === SIDE.LEFT || side === SIDE.BOTH) { out.push(x0 + EDGE); }
        if (side === SIDE.RIGHT || side === SIDE.BOTH) { out.push(x1 - EDGE - w); }
        return out;
    }

    /**
     * Whether a number gives way to one of the high's and low's ink boxes (temp_grid_gives_way).
     * @param {number} x Its first column.
     * @param {number} w Its width.
     * @param {number} inkTop Its first ink row.
     * @param {!Array<{x0: number, x1: number, inkTop: number, inkH: number}>} boxes The ink
     *     boxes: columns [x0, x1), rows inkTop .. inkTop + inkH - 1.
     * @returns {boolean}
     */
    function givesWay(x, w, inkTop, boxes) {
        for (var i = 0; i < boxes.length; i += 1) {
            var b = boxes[i];
            if (x - GIVE_SIDE < b.x1 && x + w + GIVE_SIDE > b.x0
                    && inkTop - GIVE_OVER < b.inkTop + b.inkH
                    && inkTop + INK_H + GIVE_OVER > b.inkTop) {
                return true;
            }
        }
        return false;
    }

    var api = {
        STEP_C: STEP_C,
        STEP_F: STEP_F,
        SOLID_C: SOLID_C,
        SOLID_F: SOLID_F,
        MIN_GAP: MIN_GAP,
        ROW_TOP: ROW_TOP,
        ROW_BASE: ROW_BASE,
        INK_H: INK_H,
        INK_TOP: INK_TOP,
        NUM_GAP: NUM_GAP,
        EVERY_MAX: EVERY_MAX,
        EDGE: EDGE,
        GIVE_SIDE: GIVE_SIDE,
        GIVE_OVER: GIVE_OVER,
        MAX_LINES: MAX_LINES,
        F_MIN: F_MIN,
        F_MAX: F_MAX,
        T_LIMIT: T_LIMIT,
        SIDE: SIDE,
        floorDiv: floorDiv,
        ceilDiv: ceilDiv,
        scale: scale,
        row: row,
        valueFrom: valueFrom,
        valueTo: valueTo,
        before: before,
        rowsValues: rowsValues,
        next: next,
        lines: lines,
        widen: widen,
        byte: byte,
        flatBand: flatBand,
        fitRange: fitRange,
        fit: fit,
        every: every,
        from: from,
        numbers: numbers,
        xs: xs,
        givesWay: givesWay
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.TempGrid = api;
    }
})();
