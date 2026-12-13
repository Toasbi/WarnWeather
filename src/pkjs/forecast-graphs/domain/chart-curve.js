// src/pkjs/forecast-graphs/domain/chart-curve.js — ES5. Every line's runs and rounded corners, the
// forecast's and the Health graph's heart rate (page/health/preview-health.js), as the watch draws
// them (src/c/appendix/chart_runs.h, and chart_corner.h, whose comment states the rules: THE
// CORNERS, INSIDE THE POINT, THE NEIGHBOURS). Straight pieces from vertex to vertex, and at each
// vertex a quadratic Bezier with the vertex as its control point, its arms R px back along the piece
// before and on along the piece after, or half the shorter piece. path draws them in the preview's
// own units, not rounded to rows: a straight piece to each corner and an SVG quadratic through it
// (Q, the vertex its control point), each point to a hundredth of a unit, so a picture of the watch
// turns where the watch turns. scripts/check-chart-corner-lockstep.js holds it to the rows the
// watch draws (test/c/chart_corner_dump.c), within the watch's rounding. Pebble Time and the
// Classic draw straight lines (no WW_LINE_CURVE: platform.js NO_ROUNDED_CORNER_PLATFORMS), and
// their pictures draw this file's straight path (cornerSize 0). linePaths cuts a line into the
// runs the watch strokes (lineRuns) and draws each.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> in
// the settings-page webview (window.ChartCurve), which has no require(). A leaf: it reads nothing.
(function () {
    var R = 3;              // CHART_CORNER_R: the corners' size, px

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
     * An SVG point, to a hundredth of a unit: finer than any picture shows, and a short path.
     * @param {Array.<number>} p [x, y].
     * @returns {string}
     */
    function at(p) {
        return Math.round(p[0] * 100) / 100 + ',' + Math.round(p[1] * 100) / 100;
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

    /**
     * The runs one line's polyline draws: chart_runs.h chart_next_run, both held to
     * test/c/chart_absent_test.c's LINE_RUN_VECTORS (parsed by
     * test/page/settings/config-blocks.test.js). A segment between two samples draws when both are
     * readings, or on a joining line when one is: the line comes down to a zero next to a reading.
     * Two zeros in a row never draw. A run of one is a lone reading no segment reaches
     * (chart_render_line's small square).
     * @param {Array.<boolean>} absent Per sample: draws nothing on its own (byte 0, or an hour
     *     without a reading).
     * @param {boolean} join A zero next to a reading is a vertex (CHART_ZERO_JOIN).
     * @returns {Array.<Array.<number>>} [start, length] per run, left to right.
     */
    function lineRuns(absent, join) {
        var n = absent.length, runs = [], i = 0, start;
        function drawn(k) {
            return join ? !(absent[k] && absent[k + 1]) : !(absent[k] || absent[k + 1]);
        }
        while (i < n) {
            while (i < n && absent[i] && !(i + 1 < n && drawn(i))) { i += 1; }
            if (i >= n) { break; }
            start = i;
            while (i + 1 < n && drawn(i)) { i += 1; }
            runs.push([start, i + 1 - start]);
            i += 1;
        }
        return runs;
    }

    /**
     * The corners' size in a picture: R watch px, or none previewing a watch that draws its lines
     * straight (env.roundedCorners false, the WW_LINE_CURVE mirror: platform.js). Only an explicit
     * false straightens, as for the line styles.
     * @param {?Object} env Config-UI environment facts.
     * @param {number} [unit] A watch pixel in the picture's units (1).
     * @returns {number} The size path takes.
     */
    function cornerSize(env, unit) {
        return env && env.roundedCorners === false ? 0 : R * (unit || 1);
    }

    /**
     * A line as the watch's solid line strokes it (chart.c chart_render_line): a path per run of
     * lineRuns through its vertices, and a lone reading's point, which the picture marks with a
     * square the line's width. A joining line's run reads the zero past each of its ends for that
     * end's corner, as the fill under the line does; past any other line's run lies a missing
     * reading (an absent sample, chart_runs.h chart_sample_absent), no vertex, and that end takes
     * no corner (chart_corner.h THE NEIGHBOURS).
     * @param {Array.<?Array.<number>>} pts [x, y] per sample, left to right: a joining line's zero
     *     on the zero row; a missing reading's is never read.
     * @param {Array.<boolean>} absent Per sample: draws nothing on its own.
     * @param {boolean} join A zero next to a reading is a vertex (CHART_ZERO_JOIN).
     * @param {number} size The corners' size (cornerSize).
     * @returns {Array.<{d: (string|undefined), lone: (Array.<number>|undefined)}>} Per run, left to
     *     right: its path data `d`, or the `lone` reading's [x, y].
     */
    function linePaths(pts, absent, join, size) {
        return lineRuns(absent, join).map(function (run) {
            var a = run[0], b = a + run[1] - 1;
            if (b === a) { return { lone: pts[a] }; }
            return { d: join ? path(pts, a, b, size) : path(pts.slice(a, b + 1), 0, b - a, size) };
        });
    }

    var api = {
        R: R,
        path: path,
        lineRuns: lineRuns,
        cornerSize: cornerSize,
        linePaths: linePaths
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/temp-grid.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.ChartCurve = api;
    }
})();
