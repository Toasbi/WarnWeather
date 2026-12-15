// src/pkjs/forecast-graphs/domain/temp-grid.js — ES5. Grid lines (emery only;
// docs/adr/0013-grid-lines-ride-the-graph-style.md): the forecast graph's temperature lines and
// their numbers, the settings page's mirror of the watch's rules in src/c/appendix/temp_grid.h
// (its comment states them: THE SCALE, THE LINES, THE LOOK, THE ONE LINE, THE ONE NUMBER, THE
// SECOND LINE, THE NUMBERS, THE SIZES). Every
// function here is that header's function of the same name, in the same integer arithmetic, so
// the preview draws exactly the lines and numbers the watch does;
// scripts/check-temp-grid-lockstep.js holds the two together over test/c/temp_grid_dump.c's
// results, and test/forecast-graphs/domain/temp-grid.test.js pins the mirror's own cases.
//
// A plot's scale puts temperature t (in the display unit) on screen row
//     y(t) = y0 - floor((p * t + q) / r)
// built by scale() from the curve's fit and its band (TEMP_MIN / TEMP_MAX). lines() gives the
// lines a plot shows, over the curve's range (the low and the high the graph names) and every
// dashed line past it the plot's rows hold, in the numbers' order (0, the dashed lines, the
// dotted ones, each group nearest 0 first); widen() the range THE ONE LINE widens to where no
// line shows (the owner, 14 Dec: "It should be okay that there's only one, but it's in the
// better centered or spaced"), or THE ONE NUMBER where no number does, at the nearer end, margins()
// the curve's margins where the numbers need them, choose() which of its tries a graph takes,
// secondEnd() the end THE SECOND LINE widens where the curve keeps two thirds of its height (the
// owner, 15 Dec), chooseSecond() whether it does, and fit() the curve's fit widened with them (the
// watch's integer fit: fitOne() THE ONE LINE and THE ONE NUMBER, fitOn() each of their tries,
// second() THE SECOND LINE; the preview chooses between tries on its own scale, widened by
// widen(), through choose() and chooseSecond()); run() and
// runs() the runs of ink a dotted or a dashed line draws; numbers() sets each line's number's first ink row (null:
// none), by the ink of the size they print in (small(), inkH(): Gothic 18 on a 5-day graph, else
// Gothic 24), and hiloLarge() says whether the high and low print in Gothic 24 beside them; xs()
// the numbers' columns; givesWay() whether a number gives way to the high's or the low's ink.
//
// Every product stays inside 2^31 (the header's bounds), so plain numbers hold them exactly.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated
// <script> in the settings-page webview (window.TempGrid), which has no require().
(function () {
    var STEP_C = 5;          // a dotted line every 5 °C
    var STEP_F = 10;         // or 10 °F
    var DASHED_C = 20;       // a dashed line at every multiple of 20 °C (0 among them)
    var DASHED_F = 40;       // or 40 °F
    var MIN_GAP = 8;         // rows between two shown lines, else the step doubles
    var ROW_TOP = 2;         // the first row a line shows on: the plot's top + 2
    var ROW_BASE = 3;        // the last: the zero row - 3
    var DOT_EVERY = 3;       // a dotted line: 1 px every 3 px from the plot's left + 1
    var DASH_ON = 3;         // a dashed line: 3 px on
    var DASH_OFF = 3;        // and 3 px off, from the plot's left edge
    var INK_H = 14;          // Gothic 24's digit ink, regular and bold
    var INK_TOP = 10;        // its box top to its ink
    var INK_H_SMALL = 11;    // Gothic 18's, a 5-day graph's numbers (THE SIZES)
    var INK_TOP_SMALL = 7;   // its box top to its ink
    var SMALL_DAYS = 5;      // the days graph whose numbers print in Gothic 18
    var NUM_GAP = 6;         // clear rows between two numbers' ink
    var OUTLINE = 1;         // a number's outline round its ink (draw_number), in rows
    var EVERY_MAX = 4;       // every fourth line's number at the most
    var EDGE = 2;            // a number's columns in from the plot's edge
    var GIVE_SIDE = 2;       // columns a number keeps from the high's or low's ink
    var GIVE_OVER = 3;       // rows it keeps over or under it
    var MAX_LINES = 32;      // the most lines a plot shows (emery's tallest: 29)
    var CURVE_MIN = 6;       // the curve's rows the numbers' margins leave it at least
                             // (temp_axis_pad.h TEMP_AXIS_CURVE_MIN, SHORT GRAPHS)
    var F_MIN = -150;        // the band's bounds, °F
    var F_MAX = 200;
    var T_LIMIT = 999;       // the values a line can name
    var INT16_MAX = 32767;   // TempGridSet.dy with one line or none
    var KEEP_NUM = 2;        // THE SECOND LINE: the curve keeps at least 2
    var KEEP_DEN = 3;        // thirds of its height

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
     * @param {{t: number, dashed: boolean}} a A line.
     * @param {{t: number, dashed: boolean}} b Another.
     * @returns {boolean}
     */
    function before(a, b) {
        if ((a.t === 0) !== (b.t === 0)) { return a.t === 0; }
        if (a.dashed !== b.dashed) { return a.dashed; }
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
     * lo .. hi, or the next dashed line on the step's grid, whichever is lower.
     * @param {number} t A value.
     * @param {number} step The step.
     * @param {number} dashed The dashed lines' step.
     * @param {number} lo The range's low, inside the shown rows' values.
     * @param {number} hi Its high.
     * @returns {number}
     */
    function next(t, step, dashed, lo, hi) {
        var big = step > dashed ? step : dashed;
        var on = (floorDiv(t, big) + 1) * big;
        var at = ceilDiv(t + 1 > lo ? t + 1 : lo, step) * step;
        return (at <= hi && at < on) ? at : on;
    }

    /**
     * The lines on scale s in a plot from row top to its zero row base, over the curve's range
     * low .. high and every dashed line past it the shown rows hold, in the numbers' order, their
     * numbers not yet placed (temp_grid_lines).
     * @param {{p: number, q: number, r: number, y0: number}} s The scale.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @param {number} low The low the graph names (whole degrees, the display unit), or as
     *     widen() widened it.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @returns {{n: number, step: number, dy: number, lines: !Array<{t: number, y: number,
     *     ink: ?number, dashed: boolean}>}} How many, their step, the smallest rows between two
     *     side by side a step apart (32767 for none), and the lines.
     */
    function lines(s, top, base, low, high, celsius) {
        var set = { n: 0, step: celsius ? STEP_C : STEP_F, dy: INT16_MAX, lines: [] };
        var dashed = celsius ? DASHED_C : DASHED_F;
        var v = rowsValues(s, top, base);
        if (!v) { return set; }
        var lo = low > v.lo ? low : v.lo, hi = high < v.hi ? high : v.hi;
        var t, y;
        for (;; set.step *= 2) {
            var apart = true;
            t = next(v.lo - 1, set.step, dashed, lo, hi);
            for (var prev = row(s, t); apart && t <= v.hi;) {
                t = next(t, set.step, dashed, lo, hi);
                if (t > v.hi) { break; }
                y = row(s, t);
                apart = prev - y >= MIN_GAP;
                prev = y;
            }
            if (apart) { break; }
        }
        var out = set.lines, prevT = 0, prevY = 0;
        for (t = next(v.lo - 1, set.step, dashed, lo, hi); t <= v.hi && set.n < MAX_LINES;
            t = next(t, set.step, dashed, lo, hi)) {
            var l = { t: t, y: row(s, t), ink: null, dashed: t % dashed === 0 };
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
     * The numbers' rhythm (temp_grid_every): 1, 2 or 4.
     * @param {number} dy The smallest rows between two lines a step apart.
     * @param {number} ink The numbers' digit ink, in rows (inkH()).
     * @returns {number}
     */
    function every(dy, ink) {
        var e = 1;
        while (e < EVERY_MAX && e * dy < ink + NUM_GAP) { e *= 2; }
        return e;
    }

    /**
     * The line the rhythm counts from (temp_grid_from): 0 if it shows, else the first dashed
     * line, else the lowest.
     * @param {!Array<{t: number, dashed: boolean}>} ls The lines in the numbers' order (one or
     *     more).
     * @returns {number}
     */
    function from(ls) {
        var lowest = ls[0].t;
        for (var i = 0; i < ls.length; i += 1) {
            if (ls[i].dashed) { return ls[i].t; }
            if (ls[i].t < lowest) { lowest = ls[i].t; }
        }
        return lowest;
    }

    /**
     * Each line's number (temp_grid_numbers): sets each line's ink, its first ink row or null. A
     * number whose ink or outline would leave the plot's rows (the outline on the zero row is on
     * the axis line) is left out.
     * @param {{n: number, step: number, dy: number, lines: !Array<Object>}} set lines()'s.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @param {number} ink The numbers' digit ink, in rows (inkH()).
     * @returns {number} How many lines have a number.
     */
    function numbers(set, top, base, ink) {
        if (set.n <= 0) { return 0; }
        var ls = set.lines, e = every(set.dy, ink), f = from(ls), placed = 0;
        for (var i = 0; i < set.n; i += 1) {
            var l = ls[i];
            l.ink = null;
            // Exact: every line's value is a multiple of the step, `f` among them.
            if (((l.t - f) / set.step) % e !== 0) { continue; }
            var at = l.y - Math.floor((ink - 1) / 2);
            if (at - OUTLINE < top || at + ink + OUTLINE > base) { continue; }
            var near = false;
            for (var j = 0; j < i && !near; j += 1) {
                near = ls[j].ink !== null && Math.abs(ls[j].ink - at) < ink + NUM_GAP;
            }
            if (near) { continue; }
            l.ink = at;
            placed += 1;
        }
        return placed;
    }

    /**
     * THE ONE LINE (temp_grid_widen): where the first step shows no line over low .. high (nor a
     * dashed one past it), the range widened to the nearest line past the low or past the high,
     * the nearer (the lower on a tie); a flat band's (s null) to both. With ink (THE ONE NUMBER)
     * it counts numbers instead, as numbers() places them on the lines over low .. high, and
     * widens to the nearest line past the low or the high whose number the rhythm names: every
     * every()th line from the one from() names (0 where no line shows).
     * @param {?{p: number, q: number, r: number, y0: number}} s The scale; null for a flat band,
     *     where none shows.
     * @param {number} top The plot's top row.
     * @param {number} base Its zero row.
     * @param {number} low The low the graph names.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @param {number=} ink The numbers' digit ink, in rows (inkH()); 0 or none while they are off.
     * @returns {{ends: number, low: number, high: number, placed: number, set: ?Object}} The ends
     *     widened (bit 0 the low, bit 1 the high, both only for a flat band, 0 none) and the range;
     *     where the numbers widen nothing (THE ONE NUMBER), how many print and the lines they print
     *     on (lines()'s set), else 0 and null.
     */
    function widen(s, top, base, low, high, celsius, ink) {
        var step = celsius ? STEP_C : STEP_F, dashed = celsius ? DASHED_C : DASHED_F, f = 0;
        var out = { ends: 0, low: low, high: high, placed: 0, set: null };
        if (top + ROW_TOP > base - ROW_BASE) { return out; }
        if (s && ink > 0) {
            var set = lines(s, top, base, low, high, celsius);
            var placed = numbers(set, top, base, ink);
            if (placed > 0) {
                out.placed = placed;
                out.set = set;
                return out;
            }
            if (set.n > 0) {                    // the lines the rhythm gives a number
                f = from(set.lines);
                step = set.step * every(set.dy, ink);
            }
        } else {
            var v = s ? rowsValues(s, top, base) : null;
            if (v && next(v.lo - 1, step, dashed, low > v.lo ? low : v.lo, high < v.hi ? high : v.hi) <= v.hi) {
                return out;                     // a line shows
            }
        }
        var under = f + (ceilDiv(low - f, step) - 1) * step;
        var over = f + (floorDiv(high - f, step) + 1) * step;
        out.ends = !s ? 3 : (low - under <= over - high ? 1 : 2);
        if (out.ends & 1) { out.low = under; }
        if (out.ends & 2) { out.high = over; }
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
     * Whether the margins m leave the curve CURVE_MIN rows of a plot plotH content rows tall
     * (temp_axis_pad.h temp_axis_curve_keeps_rows, SHORT GRAPHS).
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @returns {boolean}
     */
    function curveKeepsRows(m, plotH) {
        return plotH - m.top - m.bottom >= CURVE_MIN;
    }

    /**
     * THE ONE NUMBER (temp_grid_margins): the curve's margins where its own fit prints no number
     * ink rows tall, at least the rows a number needs with its line on a margin row, its ink and
     * its outline inside the plot; a larger margin stays.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} ink The numbers' digit ink, in rows (inkH()); 0: m.
     * @returns {{top: number, bottom: number}}
     */
    function margins(m, ink) {
        var out = { top: m.top, bottom: m.bottom };
        if (ink > 0) {
            var over = Math.floor((ink - 1) / 2) + OUTLINE;
            var under = ink - Math.floor((ink - 1) / 2) + OUTLINE;
            if (out.top < over) { out.top = over; }
            if (out.bottom < under) { out.bottom = under; }
        }
        return out;
    }

    /**
     * The lines on the fit f in a plot plotH content rows tall, on g's band and over its range, and how
     * many print a number ink rows tall (temp_grid_fit_lines); none without a scale.
     * @param {{off: number, d: number, span: number}} f The fit.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number, low: number, high: number}} g
     *     The band and the lines' range.
     * @param {number} plotH The plot's content rows.
     * @param {boolean} celsius Values in °C.
     * @param {number} ink The numbers' digit ink, in rows (inkH()); 0: no numbers.
     * @returns {{set: {n: number, step: number, dy: number, lines: !Array<Object>}, placed: number}}
     */
    function fitLines(f, g, plotH, celsius, ink) {
        var s = scale(plotH, f.off, f.d, f.span, g.gLo, g.gHi, g.tMinF, g.tMaxF, celsius);
        if (!s) { return { set: { n: 0, step: 0, dy: INT16_MAX, lines: [] }, placed: 0 }; }
        var set = lines(s, 0, plotH, g.low, g.high, celsius);
        return { set: set, placed: ink > 0 ? numbers(set, 0, plotH, ink) : 0 };
    }

    /**
     * How many of the lines on the fit f print a number ink rows tall (temp_grid_fit_numbers).
     * @param {{off: number, d: number, span: number}} f The fit.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number, low: number, high: number}} g
     *     The band and the lines' range.
     * @param {number} plotH The plot's content rows.
     * @param {boolean} celsius Values in °C.
     * @param {number} ink The numbers' digit ink, in rows (inkH()).
     * @returns {number}
     */
    function fitNumbers(f, g, plotH, celsius, ink) {
        return fitLines(f, g, plotH, celsius, ink).placed;
    }

    /**
     * The fit over the fit range r on the margins m, exact (temp_grid_fit_exact): a byte under the
     * wire's 0 has its rows rounded down, so a line widened in lands on its margin row or inside it.
     * @param {{lo: number, hi: number}} r The fit range, bytes.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @returns {{off: number, d: number, span: number, rows: number}}
     */
    function fitExact(r, m, plotH, fullScale) {
        var f = fitRange(r.lo, r.hi, m, plotH, fullScale);
        if (r.lo < 0) { f.off = m.bottom - floorDiv(r.lo * f.d, f.span); }
        return f;
    }

    /**
     * One fit fitOne() tries (temp_grid_fit_on): the curve's fit on the margins m, THE ONE LINE on
     * its scale (with the numbers' ink, THE ONE NUMBER) and, where an end widened, the fit again
     * over that line's byte; for THE ONE NUMBER, a negative byte's rows round down.
     * @param {{lo: number, hi: number}} r The fit range, bytes.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number}} b The band, THE FLAT BAND
     *     applied.
     * @param {boolean} flat THE FLAT BAND made it.
     * @param {number} low The low the graph names.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @param {number} ink The numbers' digit ink, in rows: THE ONE NUMBER; 0: THE ONE LINE.
     * @returns {{fit: {off: number, d: number, span: number, rows: number}, grid: {gLo: number,
     *     gHi: number, tMinF: number, tMaxF: number, low: number, high: number, ok: boolean},
     *     placed: number, r: {lo: number, hi: number}}} The fit, the lines' band and range, how many
     *     numbers they print (0 for THE ONE LINE), and the fit range it fits.
     */
    function fitOn(r, m, plotH, fullScale, b, flat, low, high, celsius, ink) {
        var f = fitRange(r.lo, r.hi, m, plotH, fullScale);
        var g = { gLo: b.gLo, gHi: b.gHi, tMinF: b.tMinF, tMaxF: b.tMaxF, low: low, high: high, ok: false };
        var out = { fit: f, grid: g, placed: 0, r: { lo: r.lo, hi: r.hi } };
        var s = scale(plotH, f.off, f.d, f.span, b.gLo, b.gHi, b.tMinF, b.tMaxF, celsius);
        if (!s) { return out; }
        g.ok = true;
        var w = widen(flat ? null : s, 0, plotH, low, high, celsius, ink);
        if (!w.ends) {
            out.placed = w.placed;              // the fit stays, its numbers counted
            return out;
        }
        g.low = w.low;
        g.high = w.high;
        var rLo = r.lo, rHi = r.hi;
        if (w.ends & 1) { rLo = Math.min(rLo, byte(b.gLo, b.gHi, b.tMinF, b.tMaxF, w.low, celsius, false)); }
        if (w.ends & 2) { rHi = Math.max(rHi, byte(b.gLo, b.gHi, b.tMinF, b.tMaxF, w.high, celsius, true)); }
        out.r = { lo: rLo, hi: rHi };
        if (!(ink > 0)) {                       // THE ONE LINE
            out.fit = fitRange(rLo, rHi, m, plotH, fullScale);
            return out;
        }
        out.fit = fitExact(out.r, m, plotH, fullScale);
        out.placed = fitNumbers(out.fit, g, plotH, celsius, ink);
        return out;
    }

    /**
     * Which try a graph with grid lines takes (temp_grid_fit_one): the first, THE ONE LINE on the
     * margins m; while the lines print numbers and it prints none, THE ONE NUMBER on the numbers'
     * margins (margins()), where they leave the curve CURVE_MIN rows and it prints one; else the
     * first. fitOne() tries the watch's integer fit (fitOn()), the preview its own scale.
     * @param {function({top: number, bottom: number}, number): {placed: number}} attempt One try:
     *     on the margins given, widened by THE ONE LINE (0) or by THE ONE NUMBER with the ink given;
     *     its `placed`, how many numbers its lines print (0 without ink).
     * @param {{top: number, bottom: number}} m The curve's margins, rows.
     * @param {number} plotH The plot's content rows.
     * @param {number} ink The numbers' digit ink, in rows (inkH()); 0 while they are off.
     * @returns {{placed: number}} The try taken, as attempt returned it.
     */
    function choose(attempt, m, plotH, ink) {
        var first = attempt(m, 0);
        if (first.placed > 0 || !(ink > 0)) { return first; }   // a number prints, or none is asked for
        var mn = margins(m, ink);
        if (!curveKeepsRows(mn, plotH)) { return first; }      // SHORT GRAPHS
        var numbered = attempt(mn, ink);
        return numbered.placed > 0 ? numbered : first;
    }

    /**
     * The fit THE ONE LINE and THE ONE NUMBER give (temp_grid_fit_one): THE ONE LINE on the margins
     * m, the fit as Grid lines off draws it where a line shows; while the lines print numbers and
     * that fit prints none, THE ONE NUMBER on the numbers' margins (where they leave the curve
     * CURVE_MIN rows) where it prints one, else the first fit (choose()).
     * @param {{lo: number, hi: number}} r The fit range, bytes.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number}} band The band.
     * @param {number} low The low the graph names.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @param {number=} ink The numbers' digit ink, in rows (inkH()); 0 or none while they are off.
     * @returns {{fit: {off: number, d: number, span: number, rows: number}, grid: {gLo: number,
     *     gHi: number, tMinF: number, tMaxF: number, low: number, high: number, ok: boolean},
     *     r: {lo: number, hi: number}}} The fit, the lines' band and range, and the fit range.
     */
    function fitOne(r, m, plotH, fullScale, band, low, high, celsius, ink) {
        var b = flatBand(band, r.lo, r.hi), flat = Boolean(b);
        b = b || band;
        ink = ink || 0;
        var on = choose(function (mm, numbersInk) {
            var tried = fitOn(r, mm, plotH, fullScale, b, flat, low, high, celsius, numbersInk);
            if (!numbersInk && ink > 0) { tried.placed = fitNumbers(tried.fit, tried.grid, plotH, celsius, ink); }
            return tried;
        }, m, plotH, ink);
        return { fit: on.fit, grid: on.grid, r: on.r };
    }

    /**
     * THE SECOND LINE's end (temp_grid_second_end): of the line a step under the one line a fit
     * shows (at bUnder) and the line a step over it (at bOver), the one that widens the range r
     * less (the lower on a tie), where it widens nothing (inside r) or the curve's own range,
     * ownSpan, keeps KEEP_NUM / KEEP_DEN of the range widened to it. The watch reckons in bytes
     * (under rounded down, over rounded up), the preview in degrees.
     * @param {number} bUnder The line under, on r's scale.
     * @param {number} bOver The line over.
     * @param {number} ownSpan The curve's own range, on r's scale.
     * @param {{lo: number, hi: number}} r The range; widened to that line in place.
     * @returns {number} 1 for the low, 2 for the high; 0 where the curve would keep less, r as it
     *     was.
     */
    function secondEnd(bUnder, bOver, ownSpan, r) {
        var end = r.lo - bUnder <= bOver - r.hi ? 1 : 2;
        var lo = end === 1 && bUnder < r.lo ? bUnder : r.lo;
        var hi = end === 2 && bOver > r.hi ? bOver : r.hi;
        if (hi - lo > r.hi - r.lo && KEEP_DEN * ownSpan < KEEP_NUM * (hi - lo)) { return 0; }
        r.lo = lo;
        r.hi = hi;
        return end;
    }

    /**
     * THE SECOND LINE's choice (temp_grid_second), the watch's and the preview's alike: where the
     * try c that choose() took shows one line, the try widened to the line a step past it
     * (secondEnd()) on the numbers' margins while they print (where those leave the curve CURVE_MIN
     * rows); that try where it shows two lines and prints no fewer numbers, else c. second() tries
     * the watch's integer fit, in bytes; the preview its own scale, in degrees.
     * @param {{set: ?{n: number, step: number, lines: !Array<{t: number}>}, placed: number, r: {lo:
     *     number, hi: number}, low: number, high: number}} c The try taken: its lines, how many
     *     print a number, the range its scale fits and the lines' range.
     * @param {function({top: number, bottom: number}, number, {r: {lo: number, hi: number}, low:
     *     number, high: number}): Object} attempt One try: on the margins given, its numbers by the
     *     ink given, over the range and the lines' range given; returns it as c is.
     * @param {{top: number, bottom: number}} m The curve's own margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} ink The numbers' digit ink, in rows (inkH()); 0 while they are off.
     * @param {function(number, boolean): number} at A temperature's place on c.r's scale, rounded
     *     up with true (the watch's bytes).
     * @param {number} ownSpan The curve's own range on that scale.
     * @returns {Object} The try taken, as attempt or c.
     */
    function chooseSecond(c, attempt, m, plotH, ink, at, ownSpan) {
        if (!c.set || c.set.n !== 1) { return c; }
        var under = c.set.lines[0].t - c.set.step, over = c.set.lines[0].t + c.set.step;
        var r = { lo: c.r.lo, hi: c.r.hi };
        var end = secondEnd(at(under, false), at(over, true), ownSpan, r);
        if (!end) { return c; }
        var mn = margins(m, ink);
        var wide = attempt(curveKeepsRows(mn, plotH) ? mn : m, ink, { r: r,
            low: end === 1 && under < c.low ? under : c.low, high: end === 2 && over > c.high ? over : c.high });
        return wide.set && wide.set.n >= 2 && wide.placed >= c.placed ? wide : c;
    }

    /**
     * THE SECOND LINE (temp_grid_second) on the fit f over the fit range r, the band and the lines'
     * range in g, the curve's own fit range ownSpan bytes tall and its margins m: chooseSecond() over
     * the watch's integer fit, exact (fitExact()).
     * @param {number} ownSpan The curve's own fit range, bytes.
     * @param {{lo: number, hi: number}} r The fit range f fits.
     * @param {{top: number, bottom: number}} m The curve's own margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @param {boolean} celsius Values in °C.
     * @param {number} ink The numbers' digit ink, in rows (inkH()); 0 while they are off.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number, low: number, high: number,
     *     ok: boolean}} g The band and the lines' range.
     * @param {{off: number, d: number, span: number, rows: number}} f The fit.
     * @returns {{fit: {off: number, d: number, span: number, rows: number}, grid: {gLo: number,
     *     gHi: number, tMinF: number, tMaxF: number, low: number, high: number, ok: boolean}}}
     */
    function second(ownSpan, r, m, plotH, fullScale, celsius, ink, g, f) {
        var one = fitLines(f, g, plotH, celsius, ink);
        var c = chooseSecond({ fit: f, grid: g, set: one.set, placed: one.placed, r: r, low: g.low, high: g.high },
            function (mm, numbersInk, wide) {
                var wf = fitExact(wide.r, mm, plotH, fullScale);
                var wg = Object.assign({}, g, { low: wide.low, high: wide.high });
                var on = fitLines(wf, wg, plotH, celsius, numbersInk);
                return { fit: wf, grid: wg, set: on.set, placed: on.placed };
            }, m, plotH, ink, function (t, up) {
                return byte(g.gLo, g.gHi, g.tMinF, g.tMaxF, t, celsius, up);
            }, ownSpan);
        return { fit: c.fit, grid: c.grid };
    }

    /**
     * The curve's fit as a graph with grid lines takes it (temp_grid_fit): THE ONE LINE and THE ONE
     * NUMBER (fitOne()), then THE SECOND LINE on the fit they give (second()), r the curve's own fit
     * range.
     * @param {{lo: number, hi: number}} r The fit range, bytes.
     * @param {{top: number, bottom: number}} m The margins.
     * @param {number} plotH The plot's content rows.
     * @param {number} fullScale The wire's full scale, 250.
     * @param {{gLo: number, gHi: number, tMinF: number, tMaxF: number}} band The band.
     * @param {number} low The low the graph names.
     * @param {number} high The high it names.
     * @param {boolean} celsius Values in °C.
     * @param {number=} ink The numbers' digit ink, in rows (inkH()); 0 or none while they are off.
     * @returns {{fit: {off: number, d: number, span: number, rows: number}, grid: {gLo: number,
     *     gHi: number, tMinF: number, tMaxF: number, low: number, high: number, ok: boolean}}}
     */
    function fit(r, m, plotH, fullScale, band, low, high, celsius, ink) {
        var one = fitOne(r, m, plotH, fullScale, band, low, high, celsius, ink);
        return second(r.hi - r.lo, one.r, m, plotH, fullScale, celsius, ink || 0, one.grid, one.fit);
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
     * @param {number} top Its first ink row.
     * @param {number} ink Its digit ink, in rows (inkH()).
     * @param {!Array<{x0: number, x1: number, inkTop: number, inkH: number}>} boxes The ink
     *     boxes: columns [x0, x1), rows inkTop .. inkTop + inkH - 1.
     * @returns {boolean}
     */
    function givesWay(x, w, top, ink, boxes) {
        for (var i = 0; i < boxes.length; i += 1) {
            var b = boxes[i];
            if (x - GIVE_SIDE < b.x1 && x + w + GIVE_SIDE > b.x0
                    && top - GIVE_OVER < b.inkTop + b.inkH
                    && top + ink + GIVE_OVER > b.inkTop) {
                return true;
            }
        }
        return false;
    }

    /**
     * THE SIZES (temp_grid_small): whether a graph of `days` days prints its lines' numbers in
     * Gothic 18, the smaller size: a days graph of SMALL_DAYS days or more.
     * @param {number} days The graph's days: 0 for an hourly graph, 3 or 5.
     * @returns {boolean}
     */
    function small(days) {
        return days >= SMALL_DAYS;
    }

    /**
     * The numbers' digit ink, in rows (temp_grid_ink_h): Gothic 18's while small, else Gothic
     * 24's.
     * @param {boolean} isSmall small()'s reading.
     * @returns {number}
     */
    function inkH(isSmall) {
        return isSmall ? INK_H_SMALL : INK_H;
    }

    /**
     * The rows from the numbers' box top to their ink (TEMP_GRID_INK_TOP, _SMALL): Gothic 18's
     * while small, else Gothic 24's.
     * @param {boolean} isSmall small()'s reading.
     * @returns {number}
     */
    function inkTop(isSmall) {
        return isSmall ? INK_TOP_SMALL : INK_TOP;
    }

    /**
     * THE SIZES (temp_grid_hilo_large): whether the high and low print in Gothic 24 though
     * Larger graph fonts is off: while the lines' numbers show, on every graph but one whose
     * numbers print small. With Larger graph fonts on they print in it anyway.
     * @param {boolean} shown The lines' numbers show: Grid lines on, Grid line values not Off.
     * @param {boolean} large Larger graph fonts.
     * @param {number} days The graph's days: 0 for an hourly graph.
     * @returns {boolean}
     */
    function hiloLarge(shown, large, days) {
        return shown && !large && !small(days);
    }

    /**
     * THE LOOK (temp_grid_run): the first run of ink a line draws that starts at column x or
     * right of it, on a plot from column x0 (its left edge, which the pattern is anchored to) to
     * x1 (exclusive), cut at x1: a dashed line's runs DASH_ON wide from x0 every DASH_ON +
     * DASH_OFF columns, a dotted line's a column from x0 + 1 every DOT_EVERY.
     * @param {boolean} dashed A dashed line, else a dotted one.
     * @param {number} x The column to look from.
     * @param {number} x0 The plot's left edge.
     * @param {number} x1 Its right end (exclusive).
     * @returns {{x: number, w: number}} The run's first column (x1 or more where none is left)
     *     and its width.
     */
    function run(dashed, x, x0, x1) {
        var period = dashed ? DASH_ON + DASH_OFF : DOT_EVERY;
        var on = dashed ? DASH_ON : 1, first = dashed ? x0 : x0 + 1;
        var k = x > first ? ceilDiv(x - first, period) : 0;
        var start = first + k * period;
        return { x: start, w: x1 - start < on ? x1 - start : on };
    }

    /**
     * Every run of ink a line draws on a plot from column x0 to x1 (exclusive), left to right,
     * as forecast_layer.c grid_lines_draw walks them.
     * @param {boolean} dashed A dashed line, else a dotted one.
     * @param {number} x0 The plot's left edge.
     * @param {number} x1 Its right end (exclusive).
     * @returns {!Array<{x: number, w: number}>}
     */
    function runs(dashed, x0, x1) {
        var out = [];
        for (var r = run(dashed, x0, x0, x1); r.x < x1; r = run(dashed, r.x + r.w, x0, x1)) {
            out.push(r);
        }
        return out;
    }

    var api = {
        STEP_C: STEP_C,
        STEP_F: STEP_F,
        DASHED_C: DASHED_C,
        DASHED_F: DASHED_F,
        MIN_GAP: MIN_GAP,
        ROW_TOP: ROW_TOP,
        ROW_BASE: ROW_BASE,
        DOT_EVERY: DOT_EVERY,
        DASH_ON: DASH_ON,
        DASH_OFF: DASH_OFF,
        INK_H: INK_H,
        INK_TOP: INK_TOP,
        INK_H_SMALL: INK_H_SMALL,
        INK_TOP_SMALL: INK_TOP_SMALL,
        SMALL_DAYS: SMALL_DAYS,
        NUM_GAP: NUM_GAP,
        OUTLINE: OUTLINE,
        EVERY_MAX: EVERY_MAX,
        EDGE: EDGE,
        GIVE_SIDE: GIVE_SIDE,
        GIVE_OVER: GIVE_OVER,
        MAX_LINES: MAX_LINES,
        CURVE_MIN: CURVE_MIN,
        F_MIN: F_MIN,
        F_MAX: F_MAX,
        T_LIMIT: T_LIMIT,
        KEEP_NUM: KEEP_NUM,
        KEEP_DEN: KEEP_DEN,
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
        fitExact: fitExact,
        fitLines: fitLines,
        margins: margins,
        fitOn: fitOn,
        choose: choose,
        fitOne: fitOne,
        secondEnd: secondEnd,
        chooseSecond: chooseSecond,
        second: second,
        fit: fit,
        every: every,
        from: from,
        numbers: numbers,
        xs: xs,
        givesWay: givesWay,
        small: small,
        inkH: inkH,
        inkTop: inkTop,
        hiloLarge: hiloLarge,
        run: run,
        runs: runs
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.TempGrid = api;
    }
})();
