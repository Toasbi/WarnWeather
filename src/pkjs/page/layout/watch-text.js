// src/pkjs/page/layout/watch-text.js — ES5, WebView (+ Node for tests). The watch's text in the
// settings page's pictures of its screens: a line in one of the six Gothic fonts the watch
// draws with (watch-fonts.generated.js, the firmware's own glyphs as web fonts), measured by
// the glyphs' advances and seated as the firmware seats it — each glyph's bitmap below the
// line's top by its own offset, so the baseline is the font's height below that top. At
// font-size = the height, a watch pixel is a unit of the drawing, so a line lands on the
// pixels the watch lights. Today's high and low's marks draw as the triangles the watch draws
// in their place (markShape).
(function () {
    var NODE = typeof module !== 'undefined' && module.exports;
    var WF = NODE ? require('./watch-fonts.generated.js') : window.WatchFonts;
    var esc = NODE ? require('../../config-ui/lib/html.js').esc : PConf.html.esc;
    // A character none of the six fonts holds draws in the page's sans instead.
    var FALLBACK = ", Roboto, 'Helvetica Neue', Arial, sans-serif";
    var styled = false;

    // Today's high and low's marks (status-line-catalog.js MARK_HIGH and MARK_LOW): the watch
    // draws a filled triangle in each one's place, pointing up before the high and down before
    // the low, which none of its fonts has. LOCKSTEP: status_text_marks.h, whose sizes and seats
    // these are (test/page/layout/watch-text.test.js pins the numbers of
    // test/c/status_text_marks_test.c), and the blank column each side (STATUS_MARK_PAD).
    var MARK_HIGH = 0x11, MARK_LOW = 0x12, MARK_PAD = 1;

    /**
     * @param {number} code A UTF-16 code unit.
     * @returns {boolean} Whether it is one of the marks.
     */
    function isMark(code) {
        return code === MARK_HIGH || code === MARK_LOW;
    }

    /**
     * A mark's triangle at a size, as the watch draws it: its rows, a third of the digits' cap
     * height (status_metrics.h status_cap_h, half the size and 2), rounded; its columns, one at
     * the tip and two more each row; how far it moves the pen; and its top row below the line's
     * top, in the middle of the cap box, the odd row of slack above the one pointing up and below
     * the one pointing down.
     * @param {number} size 14 | 18 | 24 (the line's content height).
     * @returns {{h: number, w: number, advance: number, topUp: number, topDown: number}}
     */
    function markShape(size) {
        var cap = Math.floor(size / 2) + 2;
        var h = Math.floor((cap + 1) / 3);
        var slack = cap - h, inkTop = size - cap;
        return { h: h, w: 2 * h - 1, advance: 2 * h - 1 + 2 * MARK_PAD,
            topUp: inkTop + Math.floor(slack / 2), topDown: inkTop + Math.floor((slack + 1) / 2) };
    }

    /**
     * A text's pieces as the watch walks a text with marks (status_text_marks.h
     * status_text_piece): each run of text between them, and each mark.
     * @param {string} s The text.
     * @returns {!Array<{mark: number, run: string}>} mark 0 for a run.
     */
    function pieces(s) {
        var out = [], run = '', i, c;
        for (i = 0; i < s.length; i++) {
            c = s.charCodeAt(i);
            if (!isMark(c)) { run += s.charAt(i); continue; }
            if (run) { out.push({ mark: 0, run: run }); }
            out.push({ mark: c, run: '' });
            run = '';
        }
        if (run) { out.push({ mark: 0, run: run }); }
        return out;
    }

    /**
     * @param {string} s A text.
     * @returns {boolean} Whether it holds a mark: only such a text is walked piece by piece, as
     *     on the watch.
     */
    function hasMark(s) {
        for (var i = 0; i < s.length; i++) {
            if (isMark(s.charCodeAt(i))) { return true; }
        }
        return false;
    }

    /**
     * Today's high and low's high alone, as the watch keeps it where the pair is too wide for its
     * room (status_text_marks.h status_text_high_len, LOCKSTEP): the next-day mark before it if
     * any, the high's mark, its value (a '-' and its digits) and its degree where the pair has one.
     * @param {string} s A text with marks.
     * @returns {string} '' for a text without the high's mark.
     */
    function highAlone(s) {
        var at = s.indexOf(String.fromCharCode(MARK_HIGH));
        if (at < 0) { return ''; }
        return s.slice(0, at + 1) + /^-?[0-9]*°?/.exec(s.slice(at + 1))[0];
    }

    /**
     * The firmware font the watch draws at a size.
     * @param {number} size 14 | 18 | 24 (FONT_KEY_GOTHIC_<size>).
     * @param {boolean} [bold] Its _BOLD sibling.
     * @returns {{family: string, weight: number, height: number, missing: number, dense: string,
     *     extra: !Object<string, number>}}
     */
    function font(size, bold) {
        return WF.fonts['GOTHIC_' + size + (bold ? '_BOLD' : '')] || WF.fonts.GOTHIC_18;
    }

    /**
     * How far one character moves the pen: its glyph's advance, or the firmware's wildcard
     * glyph's for a character the font lacks.
     * @param {Object} f A font (font()).
     * @param {number} code A UTF-16 code unit.
     * @returns {number} Pixels.
     */
    function advance(f, code) {
        if (code >= 0x20 && code - 0x20 < f.dense.length) {
            var c = f.dense.charCodeAt(code - 0x20);
            return c === 32 ? f.missing : c - 48;
        }
        return Object.prototype.hasOwnProperty.call(f.extra, code) ? f.extra[code] : f.missing;
    }

    /**
     * A line's width as the watch measures it: the sum of its glyphs' advances, and a mark's
     * triangle's (markShape).
     * @param {number} size 14 | 18 | 24.
     * @param {boolean} bold Bold face.
     * @param {string} s The text.
     * @returns {number} Pixels.
     */
    function width(size, bold, s) {
        var f = font(size, bold), w = 0, i, c;
        for (i = 0; i < s.length; i++) {
            c = s.charCodeAt(i);
            w += isMark(c) ? markShape(size).advance : advance(f, c);
        }
        return w;
    }

    /**
     * The longest start of a line that fits a width, with the firmware's trailing ellipsis
     * (GTextOverflowModeTrailingEllipsis) where it had to cut. A text with marks takes the
     * watch's steps (status_text_marks.h status_marked_fit, LOCKSTEP): Today's high and low too
     * wide for the room shows its high alone where that fits, never a cut separator or a cut low;
     * narrower still, it is cut as the watch cuts it (status_row.c marked_piece): its pieces up to
     * the first that runs past the room, which is cut in the room left, a mark to an ellipsis
     * where that fits.
     * @param {number} size 14 | 18 | 24.
     * @param {boolean} bold Bold face.
     * @param {string} s The text.
     * @param {number} maxW The room, in pixels.
     * @returns {string} s itself when it fits.
     */
    function fit(size, bold, s, maxW) {
        if (width(size, bold, s) <= maxW) { return s; }
        if (hasMark(s)) {
            var high = highAlone(s);
            if (high && width(size, bold, high) <= maxW) { return high; }
            var out = '', x = 0, all = pieces(s), p;
            for (p = 0; p < all.length; p++) {
                var piece = all[p].mark ? String.fromCharCode(all[p].mark) : all[p].run;
                var pw = width(size, bold, piece);
                if (x + pw > maxW) { return out + fit(size, bold, all[p].mark ? '…' : piece, maxW - x); }
                out += piece;
                x += pw;
            }
            return out;
        }
        var f = font(size, bold), dots = advance(f, 0x2026), w = 0, i;
        for (i = 0; i < s.length; i++) {
            var a = advance(f, s.charCodeAt(i));
            if (w + a + dots > maxW) { break; }
            w += a;
        }
        return i ? s.slice(0, i) + '…' : '';
    }

    /**
     * Put the fonts' @font-face rules on the page once (a page without a document has none to
     * load: Node draws the markup only).
     * @returns {void}
     */
    function ensureStyle() {
        if (styled || typeof document === 'undefined' || !document.getElementById || !document.head) { return; }
        styled = true;
        if (document.getElementById('wtx-fonts')) { return; }
        var el = document.createElement('style');
        el.id = 'wtx-fonts';
        el.textContent = WF.css;
        document.head.appendChild(el);
    }

    /**
     * One line of the watch's text, its left edge and line top given (graphics_draw_text's box
     * origin, alignment already applied by the caller).
     * @param {number} size 14 | 18 | 24.
     * @param {boolean} bold Bold face.
     * @param {number} x Left edge.
     * @param {number} top The line's top (the firmware's text box top).
     * @param {string} fill Colour.
     * @param {string} s The text (escaped here).
     * @param {string} [attrs] More attributes, as markup (an outline's stroke).
     * @returns {string} SVG markup, '' for no text.
     */
    function line(size, bold, x, top, fill, s, attrs) {
        if (!s) { return ''; }
        if (hasMark(s)) {
            // Piece by piece, as the watch draws a text with marks: each run as any text, each
            // mark's triangle row by row (markRows).
            var out = '', pen = x;
            pieces(s).forEach(function (p) {
                out += p.mark ? markRows(size, pen, top, p.mark === MARK_HIGH, fill)
                    : line(size, bold, pen, top, fill, p.run, attrs);
                pen += p.mark ? markShape(size).advance : width(size, bold, p.run);
            });
            return out;
        }
        ensureStyle();
        var f = font(size, bold);
        return '<text x="' + x + '" y="' + (top + f.height) + '" font-size="' + f.height + '" fill="' + fill
            + '" font-family="' + f.family + esc(FALLBACK) + '" font-weight="' + f.weight + '"'
            + (attrs ? ' ' + attrs : '') + '>' + esc(s) + '</text>';
    }

    /**
     * A mark's triangle, its pixels as the watch fills them (status_row.c fill_mark): row by
     * row from the tip, each two columns wider than the one before, centred under the tip,
     * after the blank column before it.
     * @param {number} size 14 | 18 | 24.
     * @param {number} x Where the pen stands (the blank column's left edge).
     * @param {number} top The line's top.
     * @param {boolean} up Pointing up (the high's) or down (the low's).
     * @param {string} fill Colour.
     * @returns {string} SVG markup.
     */
    function markRows(size, x, top, up, fill) {
        var m = markShape(size), d = '', k;
        for (k = 0; k < m.h; k++) {
            var y = top + (up ? m.topUp + k : m.topDown + m.h - 1 - k);
            d += 'M' + (x + MARK_PAD + m.h - 1 - k) + ' ' + y + 'h' + (2 * k + 1) + 'v1h' + -(2 * k + 1) + 'z';
        }
        return '<path d="' + d + '" fill="' + fill + '" shape-rendering="crispEdges"></path>';
    }

    /**
     * A line drawn in a box as graphics_draw_text draws it: from the box's top, its left edge,
     * centred (the slack halved, rounded down) or against its right edge.
     * @param {number} size 14 | 18 | 24.
     * @param {boolean} bold Bold face.
     * @param {{x: number, y: number, w: number}} box The text box.
     * @param {string} align 'left' | 'center' | 'right'.
     * @param {string} fill Colour.
     * @param {string} s The text.
     * @returns {string} SVG markup.
     */
    function inBox(size, bold, box, align, fill, s) {
        var w = width(size, bold, s);
        var x = align === 'center' ? box.x + Math.floor((box.w - w) / 2) : align === 'right' ? box.x + box.w - w : box.x;
        return line(size, bold, x, box.y, fill, s);
    }

    var api = { font: font, width: width, fit: fit, line: line, inBox: inBox, ensureStyle: ensureStyle,
        markShape: markShape };
    if (NODE) { module.exports = api; }
    if (typeof window !== 'undefined') { window.WatchText = api; }
})();
