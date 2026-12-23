// src/pkjs/page/layout/screen-frame.js — ES5, WebView (+ Node for tests). The frame every picture
// of a watch screen sits in: the screen's drawing on the watch's own ground (its black or
// white), with a margin of that ground all round. The round corners of the card that holds a
// picture then clip only the margin, never a slot or a label on the screen's edge rows, and the
// card reads as one black (or white) screen with no grey or bezel round it. Every screen picture
// draws through it: the Watchface tab's views, the Clock font pictures, the screen editor and
// Add a screen (preview-watch.js), and the setup wizard's screens and forecast graph (wizard.js,
// wizard-forecast.js). The card round a picture is its caller's.
//
// A card's corner radius clips nothing on the screen while it stays under about 3.4 times the
// margin as drawn: the corner's arc reaches the screen's corner at r = m·√2 / (√2 − 1).
//
// A ROUND SCREEN (the Pebble Round 2) is a disc of the ground with its margin round it, and
// nothing in the picture's corners: a card with a border radius of 50 % (body.round, engine.js) fits
// it. A ring of the ground lies over the drawing from the screen's edge on, so what the watch cuts
// off there the picture does too.
(function () {
    var svgLib = typeof require !== 'undefined' ? require('../settings/preview-svg.js') : window.PreviewSvg;
    // The margin, in the drawing's own pixels: about 6 % of its width, 9 on the 144 px wide
    // screens and 12 on emery's 200; a round one's 260 need less, as its card clips no corner.
    var MARGIN = { 144: 9, 200: 12, 260: 10 };

    /**
     * The margin a drawing keeps all round.
     * @param {number} w The drawing's width (a screen's: 144, 200 on emery, 260 on a round one).
     * @returns {number} The margin, in the drawing's pixels.
     */
    function margin(w) {
        return MARGIN[w] || Math.round(w * 0.0625);
    }

    /**
     * A circle as a path's data, for a ring's two edges.
     * @param {number} c Its centre, across and down. @param {number} r Its radius.
     * @returns {string}
     */
    function circle(c, r) {
        return 'M' + (c - r) + ' ' + c + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 '
            + (-2 * r) + ' 0z';
    }

    /**
     * A picture's <svg>: the drawing on its ground, the ground running on its margin all round,
     * in the colours the watch's screen shows (preview-svg.js displayColors), as a screenshot of
     * it has them. The <svg> has no size of its own: the caller's CSS gives it a width (height:
     * auto).
     * @param {number} w The drawing's width.
     * @param {number} h Its height.
     * @param {string} bg The ground, the watch's background ('#000000' or '#FFFFFF').
     * @param {string} inner The drawing, in its own coordinates (0,0 its top-left corner).
     * @param {string} [cls] The <svg>'s class.
     * @param {boolean} [round] A round screen (A ROUND SCREEN above): `w` across, `h` the same.
     * @returns {string} SVG markup.
     */
    function svg(w, h, bg, inner, cls, round) {
        var m = margin(w), vw = w + 2 * m, vh = h + 2 * m;
        var ring = round ? '<path d="' + circle(w / 2, vw / 2) + circle(w / 2, w / 2) + '" fill="' + bg
            + '" fill-rule="evenodd"></path>' : '';
        return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="' + (-m) + ' ' + (-m) + ' ' + vw + ' ' + vh
            + '" aria-hidden="true" focusable="false">'
            + '<rect x="' + (-m) + '" y="' + (-m) + '" width="' + vw + '" height="' + vh + (round ? '" rx="' + vw / 2 : '')
            + '" fill="' + bg + '"></rect>' + svgLib.displayColors(inner) + ring + '</svg>';
    }

    /**
     * A picture's frame without its drawing: the <svg> svg drew it in and its ground, the size the
     * picture takes, for its place until it is drawn (Add a screen's roll, screens-page.js).
     * @param {string} markup A picture svg drew (its ids tagged or not).
     * @returns {string} SVG markup, '' for markup svg did not draw
     */
    function ground(markup) {
        var m = /^<svg[^>]*><rect[^>]*><\/rect>/.exec(markup);
        return m ? m[0] + '</svg>' : '';
    }

    var api = { margin: margin, svg: svg, ground: ground };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.ScreenFrame = api; }
})();
