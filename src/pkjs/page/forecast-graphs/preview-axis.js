// src/pkjs/page/forecast-graphs/preview-axis.js — ES5, WebView. The forecast preview's mirror of the
// watch's two axes: src/c/appendix/temp_axis_pad.h's temperature-axis margins, hi/lo labels,
// scale and numbers on the graph, and src/c/appendix/forecast_span.h's hour marks. Pure
// numbers, no SVG: preview-forecast.js lays its plot out with them, and
// test/page/forecast-graphs/config-temp-axis-pad.test.js holds the constants to the watch's headers.
// Registers nothing; it is a library, not a block.
(function () {
    // Dual-context pattern (see line-style.js): a CommonJS module under Node, a
    // concatenated <script> reading window.ForecastSpanHours in the webview.
    // forecast-span-hours.js precedes this file in APP_FILES.
    var spanHours = (typeof require !== 'undefined')
        ? require('../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;

    // The temperature-axis margins and hi/lo labels (src/c/appendix/temp_axis_pad.h),
    // mirrored: an anchored edge's margin is an eighth of the plot height, or from 64 rows on
    // its square over TEMP_AXIS_PAD_SQ_DIV (the share grows with the plot: an eighth at 64
    // rows, a quarter at 128), and the labels keep TEMP_LABEL_MIN_INK_GAP watch px of blank
    // rows between their ink. Both are the watch's numbers, held equal to the header's by
    // test/page/forecast-graphs/config-temp-axis-pad.test.js. WATCH_INSET_PX is the watch's temperature inset
    // (bottom_view.h BOTTOM_VIEW_PRIMARY_LINE_INSET_Y), the unit the preview scales watch px by.
    var TEMP_AXIS_PAD_SQ_DIV = 512;
    var TEMP_LABEL_MIN_INK_GAP = 11;
    var WATCH_INSET_PX = 7;
    // The hi/lo labels' digit cap, in preview units: about 0.7 em of their 8-unit font.
    var LABEL_CAP = 5.6;
    // The preview's curve inset in units: 12 units stand for the watch's WATCH_INSET_PX.
    var CURVE_INSET_PREV = 12;
    // The numbers on the graph (left axis; temp_axis_pad.h THE NUMBERS ON THE GRAPH,
    // mirrored): watch px from a line's ink to its number's ink, and between the two
    // numbers' ink (test/page/forecast-graphs/config-temp-axis-pad.test.js holds both equal to the header's),
    // scaled to preview units like the label gap (CURVE_INSET_PREV units a WATCH_INSET_PX).
    var TEMP_LABEL_POINT_GAP = 2;
    var TEMP_LABEL_PART_GAP = 3;
    // Short graphs (temp_axis_pad.h SHORT GRAPHS, the Pebble Time 2's, mirrored in watch rows;
    // docs/adr/0015, its 2026-12-12 amendment): the rows a curve keeps between its margins where
    // its plot has them, and the clear rows On axis between the hi label's ink and the lo one's,
    // held equal to the header's by test/page/forecast-graphs/preview-short-graph.test.js.
    var TEMP_AXIS_CURVE_MIN = 6;
    var TEMP_LABEL_AXIS_GAP = 1;
    // The hour axis (forecast_grid.c forecast_grid_fill_axis_span, mirrored): what a slot
    // draws (src/c/appendix/forecast_span.h FORECAST_MARK_*), and an hour digit's width in
    // the 7.5-unit axis font, for the edge drop (forecast_span_label_fits).
    var MARK_NONE = 0;
    var MARK_TICK = 1;
    var MARK_LABEL = 2;
    var HOUR_DIGIT_W = 4.5;
    // A number's width per character of the 8-unit label font, in units.
    var NUMBER_CHAR_W = 4.6;
    // The scale the label rules below draw at: the labels' digit cap, the units a watch px
    // takes (CURVE_INSET_PREV units a WATCH_INSET_PX, as the inset and the label gap) and the
    // one-row step over the zero line. The preview's own, unless a caller passes the watch's: a
    // screen picture's graph band draws its labels at the watch's size, the cap its Gothic
    // digits' and a px a watch pixel (preview-forecast.js opts.watch).
    var PREVIEW_SCALE = { cap: LABEL_CAP, px: CURVE_INSET_PREV / WATCH_INSET_PX, row: 1 };

    /**
     * The hour axis's cadence for the span this watch draws — forecast_span.h forecast_span's
     * label_every / tick_every / by_clock, mirrored for the preview's own window (its 12
     * samples model no pitch): 12 h a label every 2nd slot, 24 h every 3rd, a tick on each,
     * both counted from slot 0; the long span (option 48) the clock's marks, a label every
     * 6 clock hours (a full feed's 3 px pitch) and a small tick on the other 3-hour marks.
     * The span is forecast-span-hours.js option's: every watch but emery (env.forecastSpan)
     * draws 24 h.
     * @param {?Object} state Clay settings.
     * @param {?Object} env computeEnv() result.
     * @returns {{labelEvery: number, tickEvery: number, byClock: boolean}}
     */
    function axisCadence(state, env) {
        var span = spanHours.option(state, env);
        if (span === 12) { return { labelEvery: 2, tickEvery: 1, byClock: false }; }
        if (span === 48) { return { labelEvery: 6, tickEvery: 3, byClock: true }; }
        return { labelEvery: 3, tickEvery: 1, byClock: false };
    }

    /**
     * Slot i's mark — forecast_span.h forecast_span_mark, mirrored: a label on every
     * labelEvery-th unit, a small tick on every tickEvery-th one between, else none. The unit
     * is the slot (from slot 0) or, by the clock, its hour, a repeated hour (a daylight-saving
     * fall-back) marked once.
     * @param {{labelEvery: number, tickEvery: number, byClock: boolean}} c axisCadence.
     * @param {number} i The slot.
     * @param {number} hour Its clock hour, 0..23.
     * @param {number} prevHour Slot i - 1's clock hour, -1 for slot 0.
     * @returns {number} MARK_NONE, MARK_TICK or MARK_LABEL.
     */
    function axisMark(c, i, hour, prevHour) {
        var unit = i;
        if (c.byClock) {
            if (hour === prevHour) { return MARK_NONE; }
            unit = hour;
        }
        if (unit % c.labelEvery === 0) { return MARK_LABEL; }
        return unit % c.tickEvery === 0 ? MARK_TICK : MARK_NONE;
    }

    /**
     * Whether an hour label centred on x is whole between the frame's edges —
     * forecast_span.h forecast_span_label_fits, mirrored: a label either edge would cut is
     * not drawn, and its tick stays.
     * @param {number} x The tick's x.
     * @param {string} text The label.
     * @param {number} left The first unit on screen.
     * @param {number} right The last.
     * @returns {boolean}
     */
    function axisLabelFits(x, text, left, right) {
        var w = text.length * HOUR_DIGIT_W;
        return x - w / 2 >= left && x + w / 2 <= right;
    }

    /**
     * The y a line's ink reaches over the columns [l, r] — forecast_numbers.h
     * number_line_reach, mirrored: its lowest (under) or highest, from its point's y on. A
     * polyline: its points and the stretches between two readings, grown by half its stroke.
     * Marks: each mark's box where its columns meet [l, r].
     * @param {Array.<?number>} ys The line's y per sample (null: no reading).
     * @param {function(number): Array.<number>} xAt A sample's ink edges [x0, x1] (a
     *   polyline's point is their middle, its tick).
     * @param {boolean} marks Whether the line draws marks, not a polyline.
     * @param {number} hw Half its ink's height round its y (a polyline: half its stroke).
     * @param {number} l The number's columns and its ring's, left edge.
     * @param {number} r Their right edge.
     * @param {number} y The point's y.
     * @param {boolean} under The lowest (the hi number goes under it), else the highest.
     * @returns {number} The y.
     */
    function lineReach(ys, xAt, marks, hw, l, r, y, under) {
        var top = y, bot = y;
        /**
         * Widens [top, bot] by one y.
         * @param {number} v The y.
         */
        function widen(v) {
            if (v < top) { top = v; }
            if (v > bot) { bot = v; }
        }
        for (var i = 0; i < ys.length; i += 1) {
            if (ys[i] === null) { continue; }
            var e = xAt(i);
            if (marks) {
                if (e[0] <= r && e[1] >= l) { widen(ys[i]); }
                continue;
            }
            var x = (e[0] + e[1]) / 2;
            if (x >= l - hw && x <= r + hw) { widen(ys[i]); }
            if (i + 1 < ys.length && ys[i + 1] !== null) {
                var ne = xAt(i + 1), nx = (ne[0] + ne[1]) / 2;
                var c0 = Math.max(x, l - hw), c1 = Math.min(nx, r + hw);
                if (c0 <= c1) {
                    widen(ys[i] + (ys[i + 1] - ys[i]) * (c0 - x) / (nx - x));
                    widen(ys[i] + (ys[i + 1] - ys[i]) * (c1 - x) / (nx - x));
                }
            }
        }
        return under ? bot + hw : top - hw;
    }

    /**
     * A number centred on its point — temp_axis_pad.h temp_label_centred_x, mirrored: held
     * inside the area's columns.
     * @param {number} x0 The point's ink, left edge.
     * @param {number} x1 The point's ink, right edge.
     * @param {number} w The number's width.
     * @param {{left: number, right: number, top: number, bottom: number}} area Where its ink
     *   may go.
     * @returns {number} The text's left edge.
     */
    function numberCentred(x0, x1, w, area) {
        var x = (x0 + x1 - w) / 2;
        if (x + w > area.right) { x = area.right - w; }
        if (x < area.left) { x = area.left; }
        return x;
    }

    /**
     * A number clear of its line — temp_axis_pad.h temp_label_clear_y, mirrored: its ink
     * (LABEL_CAP over the baseline) TEMP_LABEL_POINT_GAP watch px under the line's lowest y
     * (under, the hi number) or over its highest (the lo one), held inside the area's rows,
     * where it may then touch the line.
     * @param {number} reach The line's lowest (under) or highest y over the number's columns
     *   (lineReach).
     * @param {boolean} under Under the line, else over it.
     * @param {{left: number, right: number, top: number, bottom: number}} area Where its ink
     *   may go.
     * @param {{cap: number, px: number, row: number}} [scale] The scale (PREVIEW_SCALE).
     * @returns {number} The text's baseline.
     */
    function numberClear(reach, under, area, scale) {
        var m = scale || PREVIEW_SCALE, gap = TEMP_LABEL_POINT_GAP * m.px;
        var base = under ? reach + gap + m.cap : reach - gap;
        if (base - m.cap < area.top) { base = area.top + m.cap; }
        if (base > area.bottom) { base = area.bottom; }
        return base;
    }

    /**
     * The two numbers apart — temp_axis_pad.h temp_labels_part, mirrored (mutates both):
     * untouched when their ink, grown by TEMP_LABEL_PART_GAP, does not meet; else the lo
     * number right under the hi one; else the lo number on the area's last row and the hi
     * one right over it. When even that does not fit, the hi number keeps numberClear's
     * place, inside the area.
     * @param {{x: number, base: number}} hi The hi number (numberCentred, numberClear).
     * @param {number} wHi Its width.
     * @param {{x: number, base: number}} lo The lo number.
     * @param {number} wLo Its width.
     * @param {{left: number, right: number, top: number, bottom: number}} area The area.
     * @param {{cap: number, px: number, row: number}} [scale] The scale (PREVIEW_SCALE).
     * @returns {boolean} False when even that does not fit: the lo number is not drawn.
     */
    function numbersPart(hi, wHi, lo, wLo, area, scale) {
        var m = scale || PREVIEW_SCALE, cap = m.cap, gap = TEMP_LABEL_PART_GAP * m.px;
        if (lo.x >= hi.x + wHi + gap || hi.x >= lo.x + wLo + gap
            || lo.base - cap >= hi.base + gap || hi.base - cap >= lo.base + gap) {
            return true;
        }
        lo.base = hi.base + cap + gap;
        if (lo.base <= area.bottom) { return true; }
        lo.base = area.bottom;
        var lifted = lo.base - cap - gap;
        if (lifted - cap < area.top) { return false; }   // no room: hi stays put
        hi.base = lifted;
        return true;
    }

    /**
     * Where the numbers' ink may go — forecast_numbers_on_graph's TempLabelArea,
     * mirrored: the plot's left edge (no axis On graph) to its right edge, from the first
     * content row under the top stripe band to the row over the zero line, shrunk on every side
     * by the outline's ring (one watch px), so the ring never crosses an edge, a band or the
     * zero line.
     * @param {number} px0 The plot's left edge (no axis column On graph).
     * @param {number} px1 The plot's right edge.
     * @param {number} top The first content row under the top stripe band.
     * @param {number} zero The zero line's row.
     * @param {{cap: number, px: number, row: number}} [scale] The scale (PREVIEW_SCALE).
     * @returns {{left: number, right: number, top: number, bottom: number}}
     */
    function numbersArea(px0, px1, top, zero, scale) {
        var m = scale || PREVIEW_SCALE, o = m.px;   // the outline On graph always draws
        return { left: px0 + o, right: px1 - o, top: top + o, bottom: zero - m.row - o };
    }

    /**
     * Whether the lo number is drawn too — forecast_numbers_on_graph's rule, mirrored: a flat
     * range (equal texts) draws the hi number alone; else both, kept apart by numbersPart,
     * which may still leave the lo one out. The preview's own sample never has a flat range,
     * so only the tests reach that case.
     * @param {string} hiText The hi number's text.
     * @param {string} loText The lo number's text.
     * @param {{x: number, base: number}} hi The hi number (numbersPart may move it).
     * @param {number} wHi Its width.
     * @param {{x: number, base: number}} lo The lo number (numbersPart may move it).
     * @param {number} wLo Its width.
     * @param {{left: number, right: number, top: number, bottom: number}} area numbersArea.
     * @param {{cap: number, px: number, row: number}} [scale] The scale (PREVIEW_SCALE).
     * @returns {boolean} False when only the hi number is drawn.
     */
    function bothNumbers(hiText, loText, hi, wHi, lo, wLo, area, scale) {
        return hiText !== loText && numbersPart(hi, wHi, lo, wLo, area, scale);
    }

    /**
     * An anchored edge's share of a plot `units` preview units tall, in preview units:
     * temp_axis_pad.h temp_axis_margin, mirrored, the larger of its two terms. The eighth,
     * the floor, is linear, so it is taken in units as it always was (Math.floor(units / 8)).
     * The curve is not, so it is taken where the watch takes it, in watch rows: the plot goes
     * to whole watch px at the preview's scale (CURVE_INSET_PREV units per WATCH_INSET_PX, as
     * the inset and the label gap), the watch's integer square over TEMP_AXIS_PAD_SQ_DIV is
     * taken there, and the px it gives come back as units. The curve passes the eighth only
     * from 64 watch rows (about 110 units); the preview's own plots are at most 87 units (50
     * watch rows, about the watch's default view), so the preview keeps the flat eighth's
     * margins, as the watch does in plots that small.
     * @param {number} units The plot's height in preview units (>= 0).
     * @returns {number} The share, in preview units.
     */
    function anchorShare(units) {
        var eighth = Math.floor(units / 8);
        var rows = Math.floor(units * WATCH_INSET_PX / CURVE_INSET_PREV);
        var curve = Math.floor(rows * rows / TEMP_AXIS_PAD_SQ_DIV) * CURVE_INSET_PREV / WATCH_INSET_PX;
        return curve > eighth ? curve : eighth;
    }

    /**
     * The hi/lo labels' baselines, aligned with the temperature curve's extremes when there
     * is space — temp_axis_pad.h temp_labels_align, mirrored. Each label's ink (the cap above
     * its baseline) is centred on its row, moved only inward from today's baseline, and the
     * two keep the watch's minimum ink gap apart (scaled like the inset); else both keep
     * today's.
     *
     * The reach gate. On the watch, on an edge with no stripe band, today's label ink sits just
     * inside the row the curve reaches with today's margins (its inset row), so the label stays
     * put until the curve stops short of that row: an anchored edge's wider margin, or a
     * feels-like or dew point line widening the band. The preview's labels sit further out, in
     * the plot's corners beyond its inset rows, so there each one moves only once its extreme
     * lies inside `reachTop` / `reachBottom`, today's reach: with nothing anchored and no band
     * the labels stay where they always were, as the watch's do. The lo label sits on the
     * plot's floor on both, so its reach is always the inset row over it. The hi label's place
     * is fixed to the top of the graph on both, not to a top stripe band, so under a band there
     * is no gate (`reachTop` -Infinity, the watch's plain rule): the curve's top keeps its inset
     * below the band, which lies below the label's ink under any band, and the label follows
     * it, as basalt's does (its default view under one stripe: row 13 against the ink's centre
     * row 9; temp_axis_pad.h temp_labels_align).
     * @param {number} hiBase Today's hi baseline.
     * @param {number} loBase Today's lo baseline.
     * @param {number} curveTop The curve's highest y.
     * @param {number} curveBottom The curve's lowest y.
     * @param {number} reachTop The highest y the curve reaches with today's top margin, or
     *   -Infinity under a top stripe band (no gate).
     * @param {number} reachBottom The lowest y it reaches with today's bottom margin.
     * @param {{cap: number, px: number, row: number}} [scale] The scale (PREVIEW_SCALE).
     * @returns {{hi: number, lo: number}} The baselines to draw.
     */
    function alignLabels(hiBase, loBase, curveTop, curveBottom, reachTop, reachBottom, scale) {
        var m = scale || PREVIEW_SCALE;
        var hi = curveTop > reachTop ? Math.max(hiBase, curveTop + m.cap / 2) : hiBase;
        var lo = curveBottom < reachBottom ? Math.min(loBase, curveBottom + m.cap / 2) : loBase;
        if (lo - m.cap - hi >= TEMP_LABEL_MIN_INK_GAP * m.px) {
            return { hi: hi, lo: lo };
        }
        return { hi: hiBase, lo: loBase };
    }

    /**
     * Whether margins leave a curve its rows (temp_axis_pad.h temp_axis_curve_keeps_rows, mirrored
     * in watch rows): TEMP_AXIS_CURVE_MIN rows of a plot `plotRows` rows tall between them.
     * @param {number} top The top margin, rows.
     * @param {number} bottom The bottom margin, rows.
     * @param {number} plotRows The plot's content rows, between its stripe bands.
     * @returns {boolean}
     */
    function curveKeepsRows(top, bottom, plotRows) {
        return plotRows - top - bottom >= TEMP_AXIS_CURVE_MIN;
    }

    /**
     * A short graph's margins (temp_axis_pad.h temp_axis_margins_short, mirrored in watch rows):
     * where a plot `plotRows` rows tall is shorter than both margins and TEMP_AXIS_CURVE_MIN rows
     * of curve, the margins give up rows until the curve has them, or the whole plot, the rows
     * left to them shared as they share theirs, the odd row the bottom's.
     * @param {number} top The top margin, rows.
     * @param {number} bottom The bottom margin, rows.
     * @param {number} plotRows The plot's content rows, between its stripe bands.
     * @returns {{top: number, bottom: number}} The margins, rows.
     */
    function shortMargins(top, bottom, plotRows) {
        var sum = top + bottom;
        if (curveKeepsRows(top, bottom, plotRows) || sum <= 0) { return { top: top, bottom: bottom }; }
        var keep = plotRows - TEMP_AXIS_CURVE_MIN, both = keep > 0 ? keep : 0;
        var t = Math.floor(both * top / sum);
        return { top: t, bottom: both - t };
    }

    /**
     * Whether a short graph draws its lo label On axis (temp_axis_pad.h temp_labels_lo_shown,
     * mirrored in watch rows): while a clear row stands between its ink and the hi label's.
     * @param {number} hiTop The hi label's box top, rows.
     * @param {number} loTop The lo label's box top, rows.
     * @param {number} size The label font's size: its box's rows (18 or 24).
     * @returns {boolean}
     */
    function loLabelShown(hiTop, loTop, size) {
        return loTop - hiTop - (Math.floor(size / 2) + 2) >= TEMP_LABEL_AXIS_GAP;
    }

    /**
     * Whether a number On graph has the rows of its ink (temp_axis_pad.h temp_labels_area_fits,
     * mirrored in watch rows): the plot's content rows from `topRow` (under a top stripe band) to
     * its zero row `zeroRow`, less the outline's ring.
     * @param {number} topRow The plot's first content row.
     * @param {number} zeroRow Its zero row.
     * @param {number} size The label font's size (18 or 24).
     * @returns {boolean}
     */
    function numbersFit(topRow, zeroRow, size) {
        return (zeroRow - 2) - (topRow + 1) + 1 >= Math.floor(size / 2) + 2;
    }

    /**
     * The temperature scale's range (temp_axis_pad.h THE SCALE, mirrored; owner, 2026-10-04:
     * "always fit all lines"): the lowest and highest value of the temperature and of every
     * feels-like or dew point line drawn, an hour with no reading (null) left out — the
     * watch's TEMP_AXIS_RANGE_NONE widened by temp_axis_range_widen. Its ends land on the
     * margin rows; min === max is a flat range, which sits mid-plot.
     * @param {number[]} temps The temperature sample (every hour a reading).
     * @param {Array.<Array.<?number>>} lines The drawn temperature-axis lines' samples.
     * @returns {{min: number, max: number}}
     */
    function tempAxisRange(temps, lines) {
        var all = [temps].concat(lines);
        var min = Infinity, max = -Infinity;
        for (var s = 0; s < all.length; s += 1) {
            for (var i = 0; i < all[s].length; i += 1) {
                var v = all[s][i];
                if (typeof v !== 'number') { continue; }
                if (v < min) { min = v; }
                if (v > max) { max = v; }
            }
        }
        return { min: min, max: max };
    }

    var api = {
        TEMP_AXIS_PAD_SQ_DIV: TEMP_AXIS_PAD_SQ_DIV,
        TEMP_LABEL_MIN_INK_GAP: TEMP_LABEL_MIN_INK_GAP,
        WATCH_INSET_PX: WATCH_INSET_PX,
        LABEL_CAP: LABEL_CAP,
        CURVE_INSET_PREV: CURVE_INSET_PREV,
        TEMP_LABEL_POINT_GAP: TEMP_LABEL_POINT_GAP,
        TEMP_LABEL_PART_GAP: TEMP_LABEL_PART_GAP,
        TEMP_AXIS_CURVE_MIN: TEMP_AXIS_CURVE_MIN,
        TEMP_LABEL_AXIS_GAP: TEMP_LABEL_AXIS_GAP,
        MARK_NONE: MARK_NONE,
        MARK_TICK: MARK_TICK,
        MARK_LABEL: MARK_LABEL,
        NUMBER_CHAR_W: NUMBER_CHAR_W,
        axisCadence: axisCadence,
        axisMark: axisMark,
        axisLabelFits: axisLabelFits,
        lineReach: lineReach,
        numberCentred: numberCentred,
        numberClear: numberClear,
        numbersPart: numbersPart,
        numbersArea: numbersArea,
        bothNumbers: bothNumbers,
        anchorShare: anchorShare,
        alignLabels: alignLabels,
        curveKeepsRows: curveKeepsRows,
        shortMargins: shortMargins,
        loLabelShown: loLabelShown,
        numbersFit: numbersFit,
        tempAxisRange: tempAxisRange
    };

    // Dual-context export — mirrors the tail of src/pkjs/alerts/domain/status-thresholds.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PreviewAxis = api;
    }
})();
