// src/pkjs/forecast-graphs/domain/chart-curve.js — ES5. Every line's rounded corners, the
// forecast's and the Health graph's heart rate (page/health/preview-health.js): the settings page's
// mirror of the watch's src/c/appendix/chart_corner.h (its comment states the rules: THE CORNERS,
// INSIDE THE POINT, THE NEIGHBOURS, THE NUMBERS). Straight pieces from vertex to vertex, and at each
// vertex a quadratic Bezier with the vertex as its control point, its arms R px back along the piece
// before and on along the piece after, or half the shorter piece.
//
// isqrt, len16 and cornerYq are the header's chart_corner_isqrt, chart_corner_len16 and
// chart_corner_yq in the watch's own integer arithmetic, and rowAt is chart.c's
// chart_curve_y_for_x over them: the rows the watch draws. scripts/check-chart-corner-lockstep.js
// holds cornerYq to the header over test/c/chart_corner_dump.c. path draws the same corners in the
// preview's own units, without rounding: a straight piece to each corner and an SVG quadratic
// through it (Q, the vertex its control point), so a picture of the watch turns where the watch
// turns (test/forecast-graphs/domain/chart-curve.test.js holds the two within a row of each other).
// Pebble Time and the Classic draw straight lines (no WW_LINE_CURVE: platform.js
// NO_ROUNDED_CORNER_PLATFORMS), and their pictures draw this file's straight path.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> in
// the settings-page webview (window.ChartCurve), which has no require(). A leaf: it reads nothing.
(function () {
    var R = 3;              // CHART_CORNER_R: the corners' size, px
    var Q = 256;            // CHART_CORNER_Q: rows, and t
    var XQ = 4096;          // CHART_CORNER_XQ: the arms along x
    var NO_END = -32768;    // CHART_CURVE_NO_END: no sample past a line's end

    /**
     * chart_corner_isqrt: the integer square root of n, rounded down.
     * @param {number} n A whole number, 0 to 2^32 - 1.
     * @returns {number}
     */
    function isqrt(n) {
        var root = 0;
        for (var bit = 1073741824; bit !== 0; bit = Math.floor(bit / 4)) {
            if (n >= root + bit) {
                n -= root + bit;
                root = Math.floor(root / 2) + bit;
            } else {
                root = Math.floor(root / 2);
            }
        }
        return root;
    }

    /**
     * chart_corner_len16: the length of a piece dx by dy px, in 1/16 px, rounded down.
     * @param {number} dx Its width, px.
     * @param {number} dy Its rise, rows.
     * @returns {number}
     */
    function len16(dx, dy) {
        return isqrt((dx * dx + dy * dy) * 256);
    }

    /**
     * chart_corner_yq: the corner at a vertex between a piece that reaches it rising dy0 rows and a
     * piece that leaves it rising dy1, both dx px wide: column u px from the vertex, its row from
     * the vertex's in 1/Q rows, or null where the column lies outside the corner (the straight
     * piece holds it). Each division truncates and each shift is arithmetic, as on the watch.
     * @param {number} dx The pieces' width, px (a whole number, at least 1).
     * @param {number} dy0 The piece before's rise, rows (whole).
     * @param {number} dy1 The piece after's rise, rows (whole).
     * @param {number} u The column, px from the vertex (whole).
     * @returns {?number} 1/Q rows, an integer, or null.
     */
    function cornerYq(dx, dy0, dy1, u) {
        var l0 = len16(dx, dy0), l1 = len16(dx, dy1);
        var r = l0 < l1 ? l0 : l1;
        if (r > 32 * R) { r = 32 * R; }
        r >>= 1;
        var f0 = (r * 65536 / l0) | 0, f1 = (r * 65536 / l1) | 0;
        var ax0 = (dx * f0) >> 4, ax1 = (dx * f1) >> 4;
        var x = u * XQ;
        if (x < -ax0 || x > ax1) { return null; }
        var w = ax0 + x;
        var t = (w * Q / (ax0 + isqrt(ax0 * ax0 + (ax1 - ax0) * w))) | 0;
        var ay0 = (dy0 * f0) >> 8, ay1 = (dy1 * f1) >> 8;
        return ((((ay1 - ay0) * t + 2 * Q * ay0) * t) >> 16) - ay0;
    }

    /**
     * chart.c chart_curve_y_for_x: the row the watch draws at column x through pts[0 .. count):
     * the corner of the nearer vertex of the piece holding x, else that piece, rounded to the
     * nearest row. An end vertex of the first count - tail points takes its corner only from the
     * row before or after a pitch past it (NO_END: none); the tail's points join straight.
     * @param {Array.<Array.<number>>} pts [x, y] vertices in whole px, one pitch apart.
     * @param {number} count The vertices read.
     * @param {number} tail The last ones joined straight (the area's closing vertex).
     * @param {number} before The row a pitch before the first vertex, or NO_END.
     * @param {number} after The row a pitch after the last of the first count - tail, or NO_END.
     * @param {number} x The column (whole).
     * @returns {number} The row, an integer.
     */
    function rowAt(pts, count, tail, before, after, x) {
        if (count < 2 || x < pts[0][0]) { return pts[0][1]; }
        if (x > pts[count - 1][0]) { return pts[count - 1][1]; }
        var i = 0;
        while (x > pts[i + 1][0]) { i += 1; }
        var dx = pts[i + 1][0] - pts[i][0];
        var k = 2 * x <= pts[i][0] + pts[i + 1][0] ? i : i + 1;
        var vy = pts[k][1], u = x - pts[k][0];
        var yPrev = k > 0 ? pts[k - 1][1] : before;
        var yNext = k + 1 < count - tail ? pts[k + 1][1] : after;
        var yq = null;
        if (yPrev !== NO_END && yNext !== NO_END) { yq = cornerYq(dx, vy - yPrev, yNext - vy, u); }
        if (yq === null) { yq = ((pts[i + 1][1] - pts[i][1]) * Q * u / dx) | 0; }
        return (vy * Q + yq + Q / 2) >> 8;
    }

    /**
     * The corner at vertex k of pts in the preview's units, or null at an end of pts (THE
     * NEIGHBOURS: a vertex takes its corner from the vertices beside it).
     * @param {Array.<Array.<number>>} pts [x, y] vertices, left to right.
     * @param {number} k The vertex.
     * @param {number} size The corners' size, the preview's units (R px).
     * @returns {?{a: Array.<number>, v: Array.<number>, b: Array.<number>, t: number,
     *     m: Array.<number>}} Its start a, the vertex v, its end b, and t and the point m where it
     *     crosses the vertex's column.
     */
    function corner(pts, k, size) {
        if (k < 1 || k + 1 >= pts.length) { return null; }
        var p = pts[k - 1], v = pts[k], n = pts[k + 1];
        var l0 = Math.sqrt((v[0] - p[0]) * (v[0] - p[0]) + (v[1] - p[1]) * (v[1] - p[1]));
        var l1 = Math.sqrt((n[0] - v[0]) * (n[0] - v[0]) + (n[1] - v[1]) * (n[1] - v[1]));
        var r = Math.min(size, l0 / 2, l1 / 2);
        var a = [v[0] + (p[0] - v[0]) * r / l0, v[1] + (p[1] - v[1]) * r / l0];
        var b = [v[0] + (n[0] - v[0]) * r / l1, v[1] + (n[1] - v[1]) * r / l1];
        // x(t) = v.x - (1 - t)^2 (v.x - a.x) + t^2 (b.x - v.x) is v.x where t / (1 - t) is the root
        // of the arms' widths' ratio.
        var s0 = Math.sqrt(v[0] - a[0]), s1 = Math.sqrt(b[0] - v[0]);
        var t = s0 / (s0 + s1);
        var m = [v[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * v[1] + t * t * b[1]];
        return { a: a, v: v, b: b, t: t, m: m };
    }

    /**
     * A point on a straight line from p to q.
     * @param {Array.<number>} p From.
     * @param {Array.<number>} q To.
     * @param {number} t How far, 0 to 1.
     * @returns {Array.<number>}
     */
    function lerp(p, q, t) {
        return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    }

    /**
     * An SVG point.
     * @param {Array.<number>} p [x, y].
     * @returns {string}
     */
    function at(p) {
        return p[0] + ',' + p[1];
    }

    /**
     * The line through pts as SVG path data, from vertex i0 to vertex i1: a straight piece to each
     * corner and a quadratic through it (Q, the vertex its control point), every vertex that has
     * one beside it on each side in pts taking its corner (THE NEIGHBOURS: a run's ends read the
     * points past it). Where i0 or i1 has its corner, the path starts or ends on it at the vertex's
     * column, as the watch's stroke does, so two parts of one line drawn apart meet there. A size
     * of 0 draws straight segments, as Pebble Time and the Classic draw them.
     * @param {Array.<Array.<number>>} pts [x, y] vertices, left to right.
     * @param {number} [i0] The first vertex drawn (0).
     * @param {number} [i1] The last vertex drawn (the last of pts).
     * @param {number} [size] The corners' size, the preview's units (R: a unit a px).
     * @returns {string} SVG path data ('' for fewer than two vertices).
     */
    function path(pts, i0, i1, size) {
        var a = typeof i0 === 'number' ? i0 : 0;
        var b = typeof i1 === 'number' ? i1 : pts.length - 1;
        var s = typeof size === 'number' ? size : R;
        if (b - a < 1) { return ''; }
        var d, c, k;
        if (s <= 0) {
            d = 'M' + at(pts[a]);
            for (k = a + 1; k <= b; k += 1) { d += ' L' + at(pts[k]); }
            return d;
        }
        c = corner(pts, a, s);
        // The first vertex's corner from its column on: the quadratic's second part, from the
        // point over the column to the corner's end.
        d = c ? 'M' + at(c.m) + ' Q' + at(lerp(c.v, c.b, c.t)) + ' ' + at(c.b) : 'M' + at(pts[a]);
        for (k = a + 1; k < b; k += 1) {
            c = corner(pts, k, s);
            d += ' L' + at(c.a) + ' Q' + at(c.v) + ' ' + at(c.b);
        }
        c = corner(pts, b, s);
        // The last vertex's corner up to its column: the quadratic's first part.
        d += c ? ' L' + at(c.a) + ' Q' + at(lerp(c.a, c.v, c.t)) + ' ' + at(c.m) : ' L' + at(pts[b]);
        return d;
    }

    var api = {
        R: R,
        Q: Q,
        XQ: XQ,
        NO_END: NO_END,
        isqrt: isqrt,
        len16: len16,
        cornerYq: cornerYq,
        rowAt: rowAt,
        corner: corner,
        path: path
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/temp-grid.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.ChartCurve = api;
    }
})();
