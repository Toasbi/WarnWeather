// src/pkjs/layout/domain/daily-summary-look.js — ES5. Daily summary's look as the watch lays it out
// (Pebble Time 2, docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): the settings page's
// mirror of the watch's rules in src/c/appendix/daily_summary.h (its comment states them: THE LOOK,
// THE ROWS, THE COLUMNS). Every function here is that header's function of the same name
// (daily_summary_<name>, daily_look_<name>), in the same integer arithmetic, so the screen pictures
// (page/layout/preview-watch.js) draw each day's weekday, icon, high and low on the pixels the watch
// draws them on; scripts/check-daily-summary-lockstep.js holds the two together over
// test/c/daily_summary_dump.c's results, and test/layout/domain/daily-summary-look.test.js pins the
// mirror's own cases.
//
// A day's widths (DailyWidths) are what the watch measures: its texts in Gothic 18 (bold with Bold
// values), the '|' between the high and the low, and its icon's box at 17 and at 15 px.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> on
// the settings page (window.DailySummaryLook), after days-graph.js, which it reads at load.
(function () {
    var daysGraph = typeof require !== 'undefined' ? require('../../forecast-graphs/domain/days-graph.js')
        : window.DaysGraph;

    // daily_summary.h DAILY_LOOK_*: CLAY_DAILY_SUMMARY's bits (the days, Weather icons) and the
    // watch's own (the 15 px icons, every high over its low, no weekdays).
    var LOOK = { DAYS: 0x07, ICONS: 0x08, WIRE: 0x0F, SMALL: 0x10, STACKED: 0x20, NO_WD: 0x40 };
    // daily_summary.h DailyPlace: the view ext word's bits 13-14 (view-cycle.js DAILY_*).
    var PLACE = { NONE: 0, CLOCK: 1, OVER: 2, UNDER: 3 };
    var FONT_H = 18;       // DAILY_FONT_H: Gothic 18
    var PAD = 2;           // DAILY_PAD
    var GAP = 3;           // DAILY_GAP: between two rows
    var ICON_GAP = 4;      // DAILY_ICON_GAP: side by side, between the icon and the text
    var ICON_PX = 17;      // DAILY_ICON_PX
    var ICON_SMALL_PX = 15;   // DAILY_ICON_SMALL_PX
    var FIT_PAD = 2;       // DAILY_FIT_PAD: a day fits while it leaves its column 2 px
    var GRAPH_GAP = 4;     // DAILY_GRAPH_GAP: right under the graph, the graph's bottom pad
    var GRAPH_FOOT = 20;   // DAILY_GRAPH_FOOT: the graph's axis and its weekdays or hours
    var GRAPH_TICKS = 7;   // DAILY_GRAPH_TICKS: its ticks alone
    var PLOT_MIN = 20;     // DAILY_PLOT_MIN: the graph's lines the 17 px icons leave at least
    var DAY_S = 86400;     // DAILY_SUMMARY_DAY_S
    var NOON_S = 43200;    // DAILY_SUMMARY_NOON_S
    // status_metrics.h at Gothic 18: a line's cap (status_cap_h) and the blank rows over it
    // (status_ink_top), where the watch's text box starts above a cap's first row.
    var CAP = Math.floor(FONT_H / 2) + 2;
    var INK_TOP = FONT_H - CAP;

    /**
     * C's integer division, truncating toward zero.
     * @param {number} a Dividend. @param {number} b Divisor.
     * @returns {number}
     */
    function cdiv(a, b) {
        var q = a / b;
        return q < 0 ? Math.ceil(q) : Math.floor(q);
    }

    /**
     * The days a look shows (daily_look_days): 3, else 5.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function days(look) {
        return (look & LOOK.DAYS) === 3 ? 3 : 5;
    }

    /**
     * Whether a look draws its icons beside the text (daily_look_side): 3 days with the icons.
     * @param {number} look LOOK bits.
     * @returns {boolean}
     */
    function side(look) {
        return days(look) === 3 && Boolean(look & LOOK.ICONS);
    }

    /**
     * The rows a look's icon box takes (daily_look_icon_px): 17, 15 with the small icons, 0
     * without icons.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function iconPx(look) {
        if (!(look & LOOK.ICONS)) { return 0; }
        return (look & LOOK.SMALL) ? ICON_SMALL_PX : ICON_PX;
    }

    /**
     * v / 2 rounded half up (daily_half), for any sign.
     * @param {number} v
     * @returns {number}
     */
    function half(v) {
        return v >= 0 ? cdiv(v + 1, 2) : -cdiv(-v, 2);
    }

    /**
     * A look's text lines (daily_look_lines): the weekday, the high|low, and the low under it
     * stacked.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function lines(look) {
        return ((look & LOOK.NO_WD) ? 0 : 1) + ((look & LOOK.STACKED) ? 2 : 1);
    }

    /**
     * The rows the text block takes (daily_look_text_h): each line's cap, GAP between two.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function textH(look) {
        var n = lines(look);
        return n * CAP + (n - 1) * GAP;
    }

    /**
     * The piece's height (daily_summary_h): its pads, and its text and icon one under the other
     * or beside.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function height(look) {
        var t = textH(look), ip = iconPx(look);
        var content = side(look) ? Math.max(ip, t) : t + (ip ? ip + GAP : 0);
        return 2 * PAD + content;
    }

    /**
     * Where a day's parts stand in the piece (daily_summary_rows), rows down from its content's
     * top: each line's cap's first row, the icon box's first row; -1 for a part the look doesn't
     * draw.
     * @param {number} look LOOK bits.
     * @returns {{wd: number, icon: number, hi: number, lo: number}}
     */
    function rows(look) {
        var wd = !(look & LOOK.NO_WD), ip = iconPx(look);
        var r = { wd: -1, icon: -1, hi: -1, lo: -1 }, text = PAD;
        if (side(look)) {
            var t = textH(look), block = Math.max(ip, t);
            text = PAD + half(block - t);
            r.icon = PAD + half(block - ip);
            if (wd) { r.wd = text; text += CAP + GAP; }
        } else {
            if (wd) { r.wd = text; text += CAP + GAP; }
            if (ip) { r.icon = text; text += ip + GAP; }
        }
        r.hi = text;
        if (look & LOOK.STACKED) { r.lo = text + CAP + GAP; }
        return r;
    }

    /**
     * A day column's width on a piece `w` px wide (daily_summary_col_w): the days graph's day
     * beside a days graph of as many days (`graphDays`, 0 for none or an hourly graph), else
     * w / days.
     * @param {number} d The days. @param {number} w The piece's width. @param {number} graphDays
     * @returns {number}
     */
    function colW(d, w, graphDays) {
        if (d <= 0) { return 0; }
        return graphDays === d ? daysGraph.dayW(daysGraph.pitch(d, w)) : cdiv(w, d);
    }

    /**
     * The icon's width a look draws for a day (daily_icon_w): 0 without icons.
     * @param {{icon: number, iconSmall: number}} w The day's widths.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function iconW(w, look) {
        if (!(look & LOOK.ICONS)) { return 0; }
        return (look & LOOK.SMALL) ? w.iconSmall : w.icon;
    }

    /**
     * The high|low row's width, or the wider of the high and the low stacked (daily_numbers_w).
     * @param {{hi: number, bar: number, lo: number}} w The day's widths.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function numbersW(w, look) {
        return (look & LOOK.STACKED) ? Math.max(w.hi, w.lo) : w.hi + w.bar + w.lo;
    }

    /**
     * The px a day needs across (daily_summary_need): its numbers, or beside its icon.
     * @param {{wd: number, hi: number, bar: number, lo: number, icon: number, iconSmall: number}} w
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function need(w, look) {
        var num = numbersW(w, look);
        if (!side(look)) { return num; }
        var wd = (look & LOOK.NO_WD) ? 0 : w.wd;
        return iconW(w, look) + ICON_GAP + Math.max(wd, num);
    }

    /**
     * Whether every day fits a column `cw` px wide in a look (daily_summary_fits).
     * @param {!Array<Object>} ws The days' widths.
     * @param {number} look LOOK bits. @param {number} cw The column's width.
     * @returns {boolean}
     */
    function fits(ws, look, cw) {
        for (var i = 0; i < ws.length; i++) {
            if (need(ws[i], look) > cw - FIT_PAD) { return false; }
        }
        return true;
    }

    /**
     * The look the days fit in (daily_summary_fit): as set while every day fits its column; else
     * first the 15 px icons (beside the text, at 3 days), then every day's high over its low.
     * @param {number} look LOOK bits (its SMALL and STACKED dropped first).
     * @param {!Array<Object>} ws The days' widths. @param {number} cw The column's width.
     * @returns {number}
     */
    function fit(look, ws, cw) {
        look &= ~(LOOK.SMALL | LOOK.STACKED) & 0xFF;
        if (fits(ws, look, cw)) { return look; }
        if (side(look)) {
            look |= LOOK.SMALL;
            if (fits(ws, look, cw)) { return look; }
        }
        return look | LOOK.STACKED;
    }

    /**
     * A day's parts across in its column [colX, colX + cw) (daily_summary_x): each line's left.
     * @param {Object} w The day's widths. @param {number} look LOOK bits.
     * @param {number} colX The column's left. @param {number} cw Its width.
     * @returns {{wd: number, icon: number, hi: number, bar: number, lo: number}} bar -1 stacked
     */
    function x(w, look, colX, cw) {
        var iw = iconW(w, look), stacked = Boolean(look & LOOK.STACKED), num = numbersW(w, look);
        var out = {}, tx = colX, tw = cw;
        if (side(look)) {
            tw = Math.max((look & LOOK.NO_WD) ? 0 : w.wd, num);
            var left = colX + half(cw - iw - ICON_GAP - tw);
            out.icon = left;
            tx = left + iw + ICON_GAP;
        } else {
            out.icon = colX + half(cw - iw);
        }
        out.wd = tx + half(tw - w.wd);
        if (stacked) {
            out.hi = tx + half(tw - w.hi);
            out.bar = -1;
            out.lo = tx + half(tw - w.lo);
        } else {
            out.hi = tx + half(tw - num);
            out.bar = out.hi + w.hi;
            out.lo = out.bar + w.bar;
        }
        return out;
    }

    /**
     * The days of `n` from `start` that lie before today's local midnight (daily_summary_past):
     * those whose noon is before it.
     * @param {number} start The first day's midnight, epoch s. @param {number} n The days.
     * @param {number} today Today's midnight, epoch s.
     * @returns {number}
     */
    function past(start, n, today) {
        var k = 0;
        while (k < n && start + k * DAY_S + NOON_S < today) { k++; }
        return k;
    }

    /**
     * The column day i stands in, the first column's day starting at `origin`
     * (daily_summary_column): its noon's whole days past origin, -1 before it.
     * @param {number} start @param {number} i @param {number} origin Epoch s.
     * @returns {number}
     */
    function column(start, i, origin) {
        var d = start + i * DAY_S + NOON_S - origin;
        return d < 0 ? -1 : Math.floor(d / DAY_S);
    }

    /**
     * The look a place starts from before the fit (daily_summary_base_look): the wire's bits, and
     * no weekdays right under a days graph whose columns it takes.
     * @param {number} wire CLAY_DAILY_SUMMARY. @param {number} place A PLACE.
     * @param {boolean} joined Beside a days graph of as many days.
     * @returns {number}
     */
    function baseLook(wire, place, joined) {
        var look = wire & LOOK.WIRE;
        if (place === PLACE.UNDER && joined) { look |= LOOK.NO_WD; }
        return look;
    }

    /**
     * A band `bandH` rows tall split for the piece over or under the graph (daily_summary_split).
     * @param {number} place PLACE.OVER or PLACE.UNDER. @param {number} look The fitted look.
     * @param {number} bandH The forecast graph's band. @param {boolean} joined
     * @returns {{sumY: number, sumH: number, lead: number, graphY: number, graphH: number,
     *     look: number, ticksOnly: boolean}}
     */
    function split(place, look, bandH, joined) {
        var ticksOnly = place === PLACE.OVER && joined;
        var gap = place === PLACE.UNDER ? GRAPH_GAP : 0;
        var foot = ticksOnly ? GRAPH_TICKS : GRAPH_FOOT;
        var h = height(look);
        if ((look & LOOK.ICONS) && !(look & LOOK.SMALL) && bandH - h - gap - foot < PLOT_MIN) {
            look |= LOOK.SMALL;
            h = height(look);
        }
        var graphH = Math.max(bandH - h - gap, 0);
        var out = { look: look, lead: gap, graphH: graphH, ticksOnly: ticksOnly, sumH: bandH - graphH };
        if (place === PLACE.UNDER) {
            out.graphY = 0;
            out.sumY = graphH;
        } else {
            out.sumY = 0;
            out.graphY = bandH - graphH;
        }
        return out;
    }

    var api = {
        LOOK: LOOK, PLACE: PLACE, FONT_H: FONT_H, PAD: PAD, GAP: GAP, ICON_GAP: ICON_GAP, ICON_PX: ICON_PX,
        ICON_SMALL_PX: ICON_SMALL_PX, FIT_PAD: FIT_PAD, GRAPH_GAP: GRAPH_GAP, GRAPH_FOOT: GRAPH_FOOT,
        GRAPH_TICKS: GRAPH_TICKS, PLOT_MIN: PLOT_MIN, DAY_S: DAY_S, NOON_S: NOON_S, CAP: CAP, INK_TOP: INK_TOP,
        days: days, side: side, iconPx: iconPx, half: half, lines: lines, textH: textH, height: height,
        rows: rows, colW: colW, iconW: iconW, numbersW: numbersW, need: need, fits: fits, fit: fit, x: x,
        past: past, column: column, baseLook: baseLook, split: split
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.DailySummaryLook = api; }
})();
