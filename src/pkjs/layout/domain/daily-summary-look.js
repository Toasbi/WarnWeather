// src/pkjs/layout/domain/daily-summary-look.js — ES5. Daily summary's look as the watch lays it out
// (Pebble Time 2, docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): the settings page's
// mirror of the watch's rules in src/c/appendix/daily_summary.h (its comment states them: THE
// SETTING, THE LOOK, THE FONT, THE GAP, THE ROWS, WHERE IT STANDS, THE COLUMNS). Every function here
// is that header's function of the same name (daily_summary_<name>, daily_look_<name>, daily_<name>;
// daily_look_h is lookH, daily_summary_with_gap withGap), in the same integer arithmetic, so the
// screen pictures (page/layout/preview-watch.js) draw each day's weekday, icon, high and low on the
// pixels the watch draws them on; scripts/check-daily-summary-lockstep.js holds the two together
// over test/c/daily_summary_dump.c's results, and test/layout/domain/daily-summary-look.test.js
// pins the mirror's own cases.
//
// A day's widths (DailyWidths) are what the watch measures: its texts in Gothic 24 (THE FONT, at 3
// days and at 5; bold with the screen's Bold values: bold), the '|' between the high and the low,
// its icon's box at 17, 15 and 13 px (THE ICONS: a day whose icon doesn't fit beside its numbers
// takes it a box smaller), and the minus before a negative high or low (hiMinus, loMinus: THE
// DIGITS, a number standing over another by its digits; none where a day's widths name none).
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> on
// the settings page (window.DailySummaryLook), after days-graph.js, which it reads at load.
(function () {
    var daysGraph = typeof require !== 'undefined' ? require('../../forecast-graphs/domain/days-graph.js')
        : window.DaysGraph;

    // daily_summary.h DAILY_LOOK_*: the setting's bits for a screen (the days, Weather icons, no
    // weekdays, Bold values, and Stack high and low: every high over its low) and the watch's own
    // (the 15 px icons beside a short forecast graph, every high over its low, no weekdays where the
    // numbers don't fit even without the icons, the icon beside its high over its low at 5 days, and
    // the band's gap, 0 to GAP_MAX px at GAP_SHIFT).
    var LOOK = { DAYS: 0x07, ICONS: 0x08, SET: 0x16F, SMALL: 0x10, STACKED: 0x20, NO_WD: 0x40, BESIDE: 0x80,
                 BOLD: 0x100, GAP: 0x600 };
    var GAP_SHIFT = 9;     // DAILY_LOOK_GAP_SHIFT
    var GAP_MAX = 2;       // DAILY_GAP_MAX: the band's gap either side of the '|' (THE GAP)
    // daily_summary.h DAILY_WIRE_*: CLAY_DAILY_SUMMARY, 4 bits a screen (its place, its 3 days),
    // and screen 0's Weather icons off, Weekdays off, Bold values on and Stack high and low on,
    // screen i's i bits left of them (THE SETTING).
    var WIRE = { BITS: 4, PLACE: 0x07, THREE_DAYS: 0x08, ICONS_OFF: 0x2000, WD_OFF: 0x10000, BOLD: 0x80000,
                 STACKED: 0x400000, MASK: 0x1FFEFFF };
    // daily_summary.h DailyJoin: how the band meets a forecast graph beside it (view-cycle.js
    // dailyJoin).
    var JOIN = { NONE: 0, OVER: 1, UNDER: 2 };
    var FONT_H = 24;       // DAILY_FONT_H: Gothic 24
    var PAD = 2;           // DAILY_PAD
    var GAP = 3;           // DAILY_GAP: between two rows
    var ICON_GAP = 4;      // DAILY_ICON_GAP: side by side, between the icon and the numbers
    var ICON_PX = 17;      // DAILY_ICON_PX
    var ICON_SMALL_PX = 15;   // DAILY_ICON_SMALL_PX
    var ICON_SMALLEST_PX = 13;   // DAILY_ICON_SMALLEST_PX: the smallest box a day's icon takes
    var ICON_STEP = 2;     // DAILY_ICON_STEP: from one box to the next smaller, 17, 15, 13
    var FIT_PAD = 1;       // DAILY_FIT_PAD: a day fits while it leaves its column 1 px
    var GRAPH_GAP = 4;     // DAILY_GRAPH_GAP: right under the graph, the band's first rows
    var GRAPH_FOOT = 20;   // DAILY_GRAPH_FOOT: the graph's axis and its weekdays or hours
    var GRAPH_TICKS = 7;   // DAILY_GRAPH_TICKS: its ticks alone
    var PLOT_MIN = 20;     // DAILY_PLOT_MIN: the graph's lines the 17 px icons leave at least
    var DAY_S = 86400;     // DAILY_SUMMARY_DAY_S
    var NOON_S = 43200;    // DAILY_SUMMARY_NOON_S
    // status_metrics.h at Gothic 24: a line's cap (status_cap_h) and the blank rows over it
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
     * Whether a look draws its icons beside the numbers (daily_look_side): with the icons, at 3
     * days, or at 5 with BESIDE (the icon beside its high over its low).
     * @param {number} look LOOK bits.
     * @returns {boolean}
     */
    function side(look) {
        return Boolean(look & LOOK.ICONS) && (days(look) === 3 || Boolean(look & LOOK.BESIDE));
    }

    /**
     * The band's gap a look draws (daily_look_gap, THE GAP), px.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function gap(look) {
        return (look & LOOK.GAP) >> GAP_SHIFT;
    }

    /**
     * The px between the icon and the numbers beside it (daily_look_icon_gap): ICON_GAP at 3 days,
     * the band's gap at 5.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function iconGap(look) {
        return days(look) === 3 ? ICON_GAP : gap(look);
    }

    /**
     * Whether a look draws the band's gap (daily_look_gapped): around the '|' of a high|low, or
     * between the icon and its high over its low at 5 days.
     * @param {number} look LOOK bits.
     * @returns {boolean}
     */
    function gapped(look) {
        return !(look & LOOK.STACKED) || (side(look) && days(look) === 5);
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
     * The rows the weekday's line takes with the gap under it (daily_look_wd_h): 0 without
     * weekdays.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function wdH(look) {
        return (look & LOOK.NO_WD) ? 0 : CAP + GAP;
    }

    /**
     * The rows the numbers take (daily_look_num_h): the high|low's cap, or the high over the low.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function numH(look) {
        return (look & LOOK.STACKED) ? 2 * CAP + GAP : CAP;
    }

    /**
     * The rows a look draws (daily_look_h): its pads, the weekday, and the icon over or beside the
     * numbers.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function lookH(look) {
        var n = numH(look), ip = iconPx(look);
        var under = side(look) ? Math.max(ip, n) : (ip ? ip + GAP : 0) + n;
        return 2 * PAD + wdH(look) + under;
    }

    /**
     * A look with the icon beside its high over its low (daily_look_tall): STACKED, and BESIDE at
     * 5 days.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function tall(look) {
        return look | LOOK.STACKED | (days(look) === 3 ? 0 : LOOK.BESIDE);
    }

    /**
     * A screen's look as its fit reads it (daily_look_own): with Bold values and the icons
     * without its Stack high and low, which has no say there (each high is over its low beside the
     * icon anyway, first, and in every look the fit takes); else as it is.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function own(look) {
        return (look & LOOK.BOLD) && (look & LOOK.ICONS) ? look & ~LOOK.STACKED & 0xFFFF : look;
    }

    /**
     * The band's height in a screen's setting (daily_summary_h): the rows it draws; with Bold
     * values or Stack high and low, and the icons, the taller of the icon beside its high over its
     * low, which that setting draws, and the icon over its high|low, as tall as the icon over each
     * high over its low without the weekdays, which its fallbacks may take. A fitted look's is the
     * rows it draws (lookH).
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function height(look) {
        if ((look & (LOOK.BOLD | LOOK.STACKED)) && (look & LOOK.ICONS)) {
            var flat = look & ~LOOK.STACKED & 0xFFFF;
            return Math.max(lookH(flat), lookH(tall(flat)));
        }
        return lookH(look);
    }

    /**
     * Where a day's parts stand in the piece (daily_summary_rows), rows down from its content's
     * top: each line's cap's first row, the icon box's first row; -1 for a part the look doesn't
     * draw.
     * @param {number} look LOOK bits.
     * @returns {{wd: number, icon: number, hi: number, lo: number}}
     */
    function rows(look) {
        var ip = iconPx(look), r = { wd: -1, icon: -1, hi: -1, lo: -1 }, y = PAD, num;
        if (!(look & LOOK.NO_WD)) { r.wd = y; y += wdH(look); }
        num = y;
        if (side(look)) {
            var row = Math.max(ip, numH(look));
            r.icon = y + half(row - ip);
            num = y + half(row - numH(look));
        } else if (ip) {
            r.icon = y;
            num = y + ip + GAP;
        }
        r.hi = num;
        if (look & LOOK.STACKED) { r.lo = num + CAP + GAP; }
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
     * A day's icon's width in the box `px` rows (daily_icon_w_at, THE ICONS): 17, 15 or 13; 0 for
     * none.
     * @param {{icon: number, iconSmall: number, iconSmallest: number}} w The day's widths.
     * @param {number} px The box.
     * @returns {number}
     */
    function iconWAt(w, px) {
        if (px <= 0) { return 0; }
        return px >= ICON_PX ? w.icon : px >= ICON_SMALL_PX ? w.iconSmall : w.iconSmallest;
    }

    /**
     * The high|low row's width, the band's gap either side of its '|', or the wider of the high
     * and the low stacked (daily_numbers_w).
     * @param {{hi: number, bar: number, lo: number}} w The day's widths.
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function numbersW(w, look) {
        return (look & LOOK.STACKED) ? Math.max(w.hi, w.lo) : w.hi + w.bar + w.lo + 2 * gap(look);
    }

    /**
     * The px a day needs across in a look with its icon in the box `px` rows (daily_need_at): its
     * numbers, beside the icon at 3 days or BESIDE at 5 (the icon, its gap and the numbers). The
     * weekday stands on a row of its own.
     * @param {{hi: number, bar: number, lo: number, icon: number, iconSmall: number,
     *     iconSmallest: number}} w The day's widths.
     * @param {number} look LOOK bits. @param {number} px The icon's box.
     * @returns {number}
     */
    function needAt(w, look, px) {
        var num = numbersW(w, look);
        return side(look) ? iconWAt(w, px) + iconGap(look) + num : num;
    }

    /**
     * A number's minus, the first px of its width (DailyWidths hi_minus, lo_minus, THE DIGITS): 0
     * for none, or where a day's widths name none.
     * @param {number|undefined} m The minus's width.
     * @returns {number}
     */
    function minusW(m) {
        return m || 0;
    }

    /**
     * The digit block of a day's high over its low (daily_block_w, THE DIGITS): the wider of the two
     * numbers' digits, each number's width without its minus.
     * @param {{hi: number, lo: number, hiMinus: (number|undefined), loMinus: (number|undefined)}} w
     *     The day's widths.
     * @returns {number}
     */
    function blockW(w) {
        return Math.max(w.hi - minusW(w.hiMinus), w.lo - minusW(w.loMinus));
    }

    /**
     * Where the digits of a number `nw` px wide, its minus the first `m` of them, stand on a digit
     * block `block` px wide (daily_digits_at, THE DIGITS), px from the block's left: centred on it.
     * @param {number} nw The number's width. @param {number} m Its minus's.
     * @param {number} block The block's width.
     * @returns {number}
     */
    function digitsAt(nw, m, block) {
        return half(block - (nw - m));
    }

    /**
     * How far a day's high's or low's minus hangs left of their digit block (daily_hang, THE
     * DIGITS), the more of the two; 0 where neither does.
     * @param {Object} w The day's widths.
     * @returns {number}
     */
    function hang(w) {
        var block = blockW(w), hm = minusW(w.hiMinus), lm = minusW(w.loMinus);
        return Math.max(0, Math.max(hm - digitsAt(w.hi, hm, block), lm - digitsAt(w.lo, lm, block)));
    }

    /**
     * The px a day needs across in a look with its icon in the box `px` rows and its digits aligned
     * (daily_aligned_need_at, THE DIGITS): beside the icon, a high over its low takes its digit
     * block and the minus hanging left of it; anywhere else what needAt counts.
     * @param {Object} w The day's widths. @param {number} look LOOK bits.
     * @param {number} px The icon's box.
     * @returns {number}
     */
    function alignedNeedAt(w, look, px) {
        if (!(look & LOOK.STACKED) || !side(look)) { return needAt(w, look, px); }
        return iconWAt(w, px) + iconGap(look) + blockW(w) + hang(w);
    }

    /**
     * Whether a day's digits align in a look with its icon in the box `px` rows, in a column `cw`
     * px wide (daily_aligns_at, THE DIGITS): the day fits its column with them aligned.
     * @param {Object} w The day's widths. @param {number} look LOOK bits.
     * @param {number} px The icon's box. @param {number} cw The column's width.
     * @returns {boolean}
     */
    function alignsAt(w, look, px, cw) {
        return alignedNeedAt(w, look, px) <= cw - FIT_PAD;
    }

    /**
     * The box a day's icon takes in a look, in a column `cw` px wide (daily_day_icon_px, THE
     * ICONS): over the numbers, the look's (17, 15 with SMALL); beside them the largest from the
     * look's down, 15 then 13, that day alone, the day fits its column in with its digits aligned
     * (THE DIGITS); where none does, the largest it fits in at all; 13 where none fits. 0 without
     * icons.
     * @param {Object} w The day's widths. @param {number} look LOOK bits.
     * @param {number} cw The column's width.
     * @returns {number}
     */
    function dayIconPx(w, look, cw) {
        var top = iconPx(look), px = top;
        if (!side(look)) { return px; }
        while (px > ICON_SMALLEST_PX && !alignsAt(w, look, px, cw)) { px -= ICON_STEP; }
        if (alignsAt(w, look, px, cw)) { return px; }
        px = top;
        while (px > ICON_SMALLEST_PX && needAt(w, look, px) > cw - FIT_PAD) { px -= ICON_STEP; }
        return px;
    }

    /**
     * The px a day needs across in a look in a column `cw` px wide (daily_summary_need), its icon
     * in the box it takes there (dayIconPx).
     * @param {Object} w The day's widths. @param {number} look LOOK bits.
     * @param {number} cw The column's width.
     * @returns {number}
     */
    function need(w, look, cw) {
        return needAt(w, look, dayIconPx(w, look, cw));
    }

    /**
     * Whether every day fits a column `cw` px wide in a look (daily_summary_fits), each with its
     * icon in the box it takes.
     * @param {!Array<Object>} ws The days' widths.
     * @param {number} look LOOK bits. @param {number} cw The column's width.
     * @returns {boolean}
     */
    function fits(ws, look, cw) {
        for (var i = 0; i < ws.length; i++) {
            if (need(ws[i], look, cw) > cw - FIT_PAD) { return false; }
        }
        return true;
    }

    /**
     * A look with the band's gap (daily_summary_with_gap, THE GAP): the most of GAP_MAX px down to
     * 1 that keeps every day in it with its icon in the box it takes without a gap, its digits
     * aligned where they align without one (THE DIGITS), else none (a gap never costs a day its
     * icon's box or its digits' alignment); a look that draws no gap keeps none. A gap in `look` is
     * picked again.
     * @param {number} look LOOK bits.
     * @param {!Array<Object>} ws The days' widths. @param {number} cw The column's width.
     * @returns {number}
     */
    function withGap(look, ws, cw) {
        look &= ~LOOK.GAP & 0xFFFF;
        if (!gapped(look)) { return look; }
        for (var g = GAP_MAX; g > 0; g--) {
            var spaced = look | (g << GAP_SHIFT), keeps = true;
            for (var i = 0; i < ws.length && keeps; i++) {
                var px = dayIconPx(ws[i], look, cw);
                keeps = alignsAt(ws[i], look, px, cw) ? alignsAt(ws[i], spaced, px, cw)
                    : needAt(ws[i], spaced, px) <= cw - FIT_PAD;
            }
            if (keeps) { return spaced; }
        }
        return look;
    }

    /**
     * The look a screen's setting draws while its days fit (daily_look_first): its own without the
     * Bold; with Bold values or Stack high and low, and the icons, the icon beside its high over its
     * low, every day, at 3 days and at 5 (ADR 0015: as tall every day, nothing jumps; the owner,
     * 12 Dec, for 5 days bold, and 19 Dec, of the icon going over the high with Bold values off).
     * @param {number} look LOOK bits.
     * @returns {number}
     */
    function first(look) {
        var base = look & ~LOOK.BOLD & 0xFFFF;
        if ((look & (LOOK.BOLD | LOOK.STACKED)) && (look & LOOK.ICONS)) { return tall(base); }
        return base;
    }

    /**
     * The look the days fit in (daily_summary_fit), never taller than `look`, the height the band
     * is laid out at and the fit check counts, with its gap (withGap, picked after the look and each
     * day's icon box): the look the setting draws (first) while every day fits its column, a day's
     * icon a box or two smaller where it must (dayIconPx); else the first that fits and is no taller
     * of the icon beside its high over its low, the look without the icons, without the icons each
     * high over its low, and each high over its low in the weekday's row (the weekdays dropped). So
     * the icons go before the weekdays (the owner, 12 Dec); with the screen's Weekdays off the last
     * two trade places, each high over its low keeping its icon before the icons go. When none fits,
     * the last of them no taller, without a gap. Its STACKED (Stack high and low) stays in every
     * look it tries; with Bold values and the icons it has no say (own) and the fit takes only the
     * looks with each high over its low, in the same order. The fitted look keeps no BOLD.
     * @param {number} look LOOK bits (its SMALL and gap dropped first).
     * @param {!Array<Object>} ws The days' widths. @param {number} cw The column's width.
     * @returns {number}
     */
    function fit(look, ws, cw) {
        look &= ~(LOOK.SMALL | LOOK.GAP) & 0xFFFF;
        var h = height(look);
        // With Bold values and the icons every look keeps each high over its low (the owner, 12 Dec).
        var stacks = Boolean(look & LOOK.BOLD) && Boolean(look & LOOK.ICONS);
        look = own(look);
        var base = look & ~LOOK.BOLD & 0xFFFF, bare = base & ~LOOK.ICONS & 0xFFFF, i;
        // The icons go before the weekdays (the owner, 12 Dec): while the screen shows its weekdays,
        // every look without the icons that keeps them comes before the one that drops them.
        var wd = !(base & LOOK.NO_WD), bareStacked = bare | LOOK.STACKED;
        var noWd = base | LOOK.NO_WD | LOOK.STACKED;
        var tries = [first(look), tall(base), bare, wd ? bareStacked : noWd, wd ? noWd : bareStacked];
        var last = tries[0];
        for (i = 0; i < tries.length; i++) {
            // The icon beside its high over its low needs the icons, and is the first look already
            // with Bold values.
            if ((i === 1 && (!(base & LOOK.ICONS) || tries[1] === tries[0])) || lookH(tries[i]) > h
                    || (stacks && !(tries[i] & LOOK.STACKED))) {
                continue;
            }
            if (fits(ws, tries[i], cw)) { return withGap(tries[i], ws, cw); }
            last = tries[i];
        }
        return last;
    }

    /**
     * The left of a number `nw` px wide, its minus the first `m` of them, in a column
     * [colX, colX + cw) with nothing beside it (daily_column_number_x, THE DIGITS): its digits
     * centred in the column and its minus hanging left of them; where the minus would come within
     * FIT_PAD of the column's left edge, the number shifted right just enough, never past where it
     * stood centred whole.
     * @param {number} nw The number's width. @param {number} m Its minus's.
     * @param {number} colX The column's left. @param {number} cw Its width.
     * @returns {number}
     */
    function columnNumberX(nw, m, colX, cw) {
        var whole = colX + half(cw - nw), aligned = colX + half(cw - (nw - m)) - m;
        return Math.max(aligned, Math.min(colX + FIT_PAD, whole));
    }

    /**
     * A day's parts across in its column [colX, colX + cw) (daily_summary_x): each line's left;
     * with the icon beside the numbers (3 days with the icons, BESIDE at 5) the icon and the
     * numbers centred as one, the weekday over them centred in the column; the band's gap either
     * side of the '|'; a high over its low by their digits (THE DIGITS: beside the icon on their
     * digit block, the minus hanging past it where the column has the room, else a number shifted
     * right where it must; in the column each by its own, columnNumberX); and the box its icon takes
     * (dayIconPx), as wide as its drawing there.
     * @param {Object} w The day's widths. @param {number} look LOOK bits.
     * @param {number} colX The column's left. @param {number} cw Its width.
     * @returns {{wd: number, icon: number, iconPx: number, hi: number, bar: number, lo: number}}
     *     bar -1 stacked; iconPx 0 without icons
     */
    function x(w, look, colX, cw) {
        var px = dayIconPx(w, look, cw), iw = iconWAt(w, px), stacked = Boolean(look & LOOK.STACKED);
        var beside = side(look), num = numbersW(w, look), g = gap(look), out = { iconPx: px }, tx = colX, tw = cw;
        if (beside) {
            var ig = iconGap(look);
            tw = stacked ? Math.max(num, Math.min(blockW(w) + hang(w), cw - FIT_PAD - iw - ig)) : num;
            var left = colX + half(cw - iw - ig - tw);
            out.icon = left;
            tx = left + iw + ig;
        } else {
            out.icon = colX + half(cw - iw);
        }
        out.wd = colX + half(cw - w.wd);
        if (stacked && beside) {
            // The digit block at the right of the numbers' room, a minus hanging left of it into the
            // rest, a number shifted right where the room is short of it.
            var block = blockW(w), bx = tx + tw - block, hm = minusW(w.hiMinus), lm = minusW(w.loMinus);
            out.hi = Math.max(tx, bx + digitsAt(w.hi, hm, block) - hm);
            out.bar = -1;
            out.lo = Math.max(tx, bx + digitsAt(w.lo, lm, block) - lm);
        } else if (stacked) {
            out.hi = columnNumberX(w.hi, minusW(w.hiMinus), colX, cw);
            out.bar = -1;
            out.lo = columnNumberX(w.lo, minusW(w.loMinus), colX, cw);
        } else {
            out.hi = tx + half(tw - num);
            out.bar = out.hi + w.hi + g;
            out.lo = out.bar + w.bar + g;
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
     * A screen's place in CLAY_DAILY_SUMMARY (daily_wire_place): 0 none, else 1 + how many of its
     * bands stand above the band.
     * @param {number} wire CLAY_DAILY_SUMMARY. @param {number} i The screen, 0..2.
     * @returns {number}
     */
    function wirePlace(wire, i) {
        return (wire >> (WIRE.BITS * i)) & WIRE.PLACE;
    }

    /**
     * A screen's look in CLAY_DAILY_SUMMARY (daily_wire_look), the height the fit check counts
     * (view-cycle.js dailyLookOf): its days, Weather icons, Weekdays, Bold values and Stack high and
     * low (STACKED).
     * @param {number} wire CLAY_DAILY_SUMMARY. @param {number} i The screen, 0..2.
     * @returns {number}
     */
    function wireLook(wire, i) {
        var three = Boolean((wire >> (WIRE.BITS * i)) & WIRE.THREE_DAYS);
        var icons = !(wire & (WIRE.ICONS_OFF << i)), wd = !(wire & (WIRE.WD_OFF << i));
        var heavy = Boolean(wire & (WIRE.BOLD << i)), stacked = Boolean(wire & (WIRE.STACKED << i));
        return (three ? 3 : 5) | (icons ? LOOK.ICONS : 0) | (wd ? 0 : LOOK.NO_WD) | (heavy ? LOOK.BOLD : 0)
            | (stacked ? LOOK.STACKED : 0);
    }

    /**
     * Whether a screen's look (wireLook, view-cycle.js dailyLookOf) prints its weekdays, highs and
     * lows bold (daily_summary_bold): its Bold values, at 3 days and at 5. Read before the fit,
     * which keeps no BOLD.
     * @param {number} look LOOK bits.
     * @returns {boolean}
     */
    function bold(look) {
        return Boolean(look & LOOK.BOLD);
    }

    /**
     * Whether the days graph right over or right under the band drops its weekdays and keeps its
     * ticks (daily_summary_ticks_only): a graph of the band's days while the fitted look draws the
     * band's weekdays, so they never show twice, and while the screen's look has its Weekdays off,
     * so none show (the owner, 11 Dec: "When weekdays are disabled and it's sitting above/below the
     * graph, then the weekdays of the graph should not be shown"). Where the fit dropped the band's
     * weekdays, the screen's Weekdays on, the graph keeps its own, so the days stay named.
     * @param {number} set The screen's look (wireLook, view-cycle.js dailyLookOf), before the fit.
     * @param {number} look The fitted look (fit). @param {number} join A JOIN.
     * @param {number} graphDays
     * @returns {boolean}
     */
    function ticksOnly(set, look, join, graphDays) {
        return join !== JOIN.NONE && graphDays === days(look) && (!(look & LOOK.NO_WD) || Boolean(set & LOOK.NO_WD));
    }

    /**
     * The look beside a forecast graph `graphH` rows tall (daily_summary_plot_look): the 15 px
     * icons where the 17 px ones would leave its lines under PLOT_MIN rows.
     * @param {number} look The fitted look. @param {number} graphH The graph's band.
     * @param {boolean} ticks The graph keeps its ticks alone.
     * @returns {number}
     */
    function plotLook(look, graphH, ticks) {
        var foot = ticks ? GRAPH_TICKS : GRAPH_FOOT;
        if ((look & LOOK.ICONS) && !(look & LOOK.SMALL) && graphH - foot < PLOT_MIN) {
            return look | LOOK.SMALL;
        }
        return look;
    }

    var api = {
        LOOK: LOOK, WIRE: WIRE, JOIN: JOIN, FONT_H: FONT_H, PAD: PAD, GAP: GAP, ICON_GAP: ICON_GAP, ICON_PX: ICON_PX,
        ICON_SMALL_PX: ICON_SMALL_PX, ICON_SMALLEST_PX: ICON_SMALLEST_PX, ICON_STEP: ICON_STEP, FIT_PAD: FIT_PAD,
        GRAPH_GAP: GRAPH_GAP, GRAPH_FOOT: GRAPH_FOOT,
        GRAPH_TICKS: GRAPH_TICKS, PLOT_MIN: PLOT_MIN, DAY_S: DAY_S, NOON_S: NOON_S, CAP: CAP, INK_TOP: INK_TOP,
        GAP_SHIFT: GAP_SHIFT, GAP_MAX: GAP_MAX,
        days: days, side: side, gap: gap, iconGap: iconGap, gapped: gapped, iconPx: iconPx, half: half, wdH: wdH,
        numH: numH, lookH: lookH, tall: tall, own: own, first: first, height: height, rows: rows, colW: colW,
        iconWAt: iconWAt, numbersW: numbersW, needAt: needAt, blockW: blockW, digitsAt: digitsAt, hang: hang,
        alignedNeedAt: alignedNeedAt, alignsAt: alignsAt, dayIconPx: dayIconPx, need: need, fits: fits,
        withGap: withGap, fit: fit, columnNumberX: columnNumberX, x: x, past: past, column: column,
        wirePlace: wirePlace, wireLook: wireLook, bold: bold, ticksOnly: ticksOnly, plotLook: plotLook
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.DailySummaryLook = api; }
})();
