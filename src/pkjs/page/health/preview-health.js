// src/pkjs/page/health/preview-health.js — ES5, WebView. The health-graph preview block
// ('healthPreview'), pinned over the Graphs tab's Health pane: a sample day drawn the way
// health_graph_layer.c draws the real one — hourly step bars standing on the axis, over
// last night's sleep band along the bottom (deep and light sleep), and the heart-rate line on the Heart-rate
// scale the pane sets, with an off-scale hour as a dot on the edge the line left
// through. The scale is the one setting here, so the sample is built to cross it: a
// resting night near 50 bpm and a workout near 160 bpm.
(function () {
    var PreviewSvg = (typeof require !== 'undefined') ? require('../settings/preview-svg.js') : window.PreviewSvg;
    var resolveInk = (typeof require !== 'undefined') ? require('../../theme/domain/resolve-ink.js') : window.ResolveInk;
    // The heart-rate line's rounded corners, the watch's (chart_corner.h).
    var chartCurve = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/chart-curve.js') : window.ChartCurve;
    var rect = PreviewSvg.rect, txt = PreviewSvg.txt, svgFrame = PreviewSvg.svgFrame, previewInk = PreviewSvg.previewInk;

    // The sample: 24 hours ending at 18:00, one entry per hour (the watch's slots).
    var START_HOUR = 19;
    var STEPS = [300, 120, 0, 0, 0, 0, 0, 0, 0, 0, 0, 400, 1400, 900, 300, 500, 700, 1200, 600, 300, 900, 2100, 2600, 800];
    // 0 awake, 1 light, 2 deep — the night from 23:00 to 06:00.
    var SLEEP = [0, 0, 0, 0, 1, 2, 2, 1, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var HR = [72, 70, 66, 60, 54, 49, 47, 50, 48, 52, 55, 68, 84, 78, 70, 74, 76, 82, 75, 72, 96, 148, 162, 104];

    /**
     * The Heart-rate scale's two ends, as the watch reads them (the range control's
     * 'lo-hi'; the schema default 40-150 for anything else).
     * @param {*} v The stored value.
     * @returns {{lo: number, hi: number}} The scale.
     */
    function hrScale(v) {
        var m = /^(\d+)-(\d+)$/.exec(String(v || ''));
        var lo = m ? parseInt(m[1], 10) : 40, hi = m ? parseInt(m[2], 10) : 150;
        return hi > lo ? {lo: lo, hi: hi} : {lo: 40, hi: 150};
    }

    /**
     * The step marks the watch rules and labels for a day's peak (step_scale.h
     * step_scale_marks): the closest full 500 at or under the peak, and the halfway full
     * 500 when that is a different line; under 500 steps one full-200 line.
     * @param {number} peak The day's busiest hour.
     * @returns {number[]} The marks, top first.
     */
    function stepMarks(peak) {
        if (peak < 500) { return [Math.max(200, Math.floor(peak / 200) * 200)]; }
        var topU = Math.floor(peak / 500), midU = Math.floor((topU + 1) / 2);
        return midU === topU ? [topU * 500] : [topU * 500, midU * 500];
    }

    /**
     * The health graph's colours (health_graph_layer.c), for its drawing and its legend: the
     * step bars green on a colour theme and the background on black-and-white, outlined in the
     * ink on every theme but colour-dark; the heart rate red (the ink); light and deep sleep
     * blue (light gray and the ink).
     * @param {Object} st Settings.
     * @param {Object} env Platform env.
     * @returns {{ink: Object, color: boolean, steps: string, outlined: boolean, hr: string,
     *     sleepLight: string, sleepDeep: string}}
     */
    function healthInk(st, env) {
        var ink = previewInk(st.theme);
        var color = Boolean(env && env.color !== false) && !resolveInk.isBwTheme(st.theme);
        return { ink: ink, color: color, steps: color ? '#00FF00' : ink.bg, outlined: !(color && ink.bg === '#000000'),
            hr: color ? '#FF0000' : ink.fg, sleepLight: color ? '#00AAFF' : '#AAAAAA', sleepDeep: color ? '#0000FF' : ink.fg };
    }

    /**
     * What the health graph draws, as a legend lists it: the steps as bars, the heart rate as a
     * line on a watch with a heart-rate sensor, the sleep as a band along the bottom.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {Array<{metric: string, kind: string, color: string, outline: ?string, deep: ?string}>}
     */
    function healthLegend(S, env) {
        var k = healthInk(S || {}, env);
        return [{ metric: 'steps', kind: 'bars', color: k.steps, outline: k.outlined ? k.ink.fg : null, deep: null }]
            .concat(env && env.hr ? [{ metric: 'hr', kind: 'line', color: k.hr, outline: null, deep: null }] : [],
                [{ metric: 'sleep', kind: 'band', color: k.sleepLight, outline: null, deep: k.sleepDeep }]);
    }

    /**
     * The block.
     * @param {Object} S Live settings state.
     * @param {Object} env Platform env.
     * @returns {string} SVG markup.
     */
    function healthPreview(S, env) {
        var st = S || {};
        var hk = healthInk(st, env), ink = hk.ink, color = hk.color;
        // The frame and the step gridlines: dark gray on a colour theme, black on light,
        // the ink on B&W (health_graph_layer.c HEALTH_AXIS_COLOR / STEP_GRID_COLOR).
        var furniture = color ? (ink.bg === '#000000' ? '#555555' : '#000000') : ink.fg;
        var PX0 = 20, PX1 = 180, PT = 8, PB = 94, STRIPE = 5, GAP = 4;
        var n = STEPS.length, pitch = (PX1 - PX0) / n, bw = pitch - 1.6;
        var e = rect(0, 0, 200, 112, ink.bg);
        // Last night's sleep along the bottom of the plot, under everything else
        // (health_graph_layer.c's z-order: the stripe, the gridlines, the bars, the HR line).
        for (var i = 0; i < n; i++) {
            if (!SLEEP[i]) { continue; }
            var fill = SLEEP[i] === 2 ? hk.sleepDeep : hk.sleepLight;
            e += rect((PX0 + i * pitch).toFixed(1), PB - STRIPE, (pitch + 0.2).toFixed(1), STRIPE, fill);
        }
        // Step bars, on their own scale from the axis (the peak hour reaches near the top),
        // over the sleep stripe as the watch draws them (its BARS layer maps a value from
        // the plot's bottom): green on a colour theme, the background on B&W, and — on
        // every theme but colour-dark — an outline in the ink round the top and sides
        // (chart.c's bar outline; the axis closes the bottom). Colour-dark draws chart.c's halo
        // alone: a ring of the background round the top and sides, in the room the picture
        // leaves beside each bar, between it and the stripe and gridlines.
        var peak = 0;
        STEPS.forEach(function (v) { if (v > peak) { peak = v; } });
        var barTop = PT + 6, barSpan = PB - barTop;
        // The marks' dashed gridlines under the data, labelled in thousands on the left.
        stepMarks(peak).forEach(function (m) {
            var gy = (PB - m / (peak * 1.1) * barSpan).toFixed(1);
            e += '<line x1="' + PX0 + '" y1="' + gy + '" x2="' + PX1 + '" y2="' + gy + '" stroke="' + furniture
                + '" stroke-width="0.8" stroke-dasharray="2 2"></line>';
            e += txt(PX0 - 3, (+gy + 2.5).toFixed(1), 7, ink.fg, 'end', 700, String(m / 1000));
        });
        var outlined = hk.outlined;
        for (i = 0; i < n; i++) {
            if (!STEPS[i]) { continue; }
            var h = Math.max(1.5, STEPS[i] / (peak * 1.1) * barSpan);
            var x0 = PX0 + i * pitch + 0.8, y0 = PB - h, x1 = x0 + bw, yb = PB;
            if (!outlined) {
                e += rect((x0 - 0.8).toFixed(1), (y0 - 0.8).toFixed(1), (bw + 1.6).toFixed(1), (h + 0.8).toFixed(1),
                    ink.bg);
            }
            e += rect(x0.toFixed(1), y0.toFixed(1), bw.toFixed(1), h.toFixed(1), hk.steps);
            if (outlined) {
                e += '<path d="M' + x0.toFixed(1) + ' ' + yb + ' V' + y0.toFixed(1) + ' H' + x1.toFixed(1) + ' V' + yb
                    + '" fill="none" stroke="' + ink.fg + '" stroke-width="0.8"></path>';
            }
        }
        // The heart-rate line on the scale: an hour outside it breaks the line and shows as
        // a dot on the edge it left through. Each run of hours on the scale is the watch's line
        // through them (chart.c chart_render_line): a rounded corner at each hour, R of the
        // picture's units (chart-curve.js path), and none at a run's ends, which an hour off
        // the scale or the day's edge leaves straight (chart_corner.h THE NEIGHBOURS); straight
        // segments previewing a watch that draws its lines straight (platform.js
        // roundedCorners). A lone hour between two breaks is a square the line's width, as the
        // watch marks one.
        var sc = hrScale(st.hrScale), yHi = PT + 3, yLo = PB - STRIPE - GAP;
        var hrColor = hk.hr, hrW = 2.2;
        var cornerSize = env && env.roundedCorners === false ? 0 : chartCurve.R;
        var run = [], dots = '';
        var drawRun = function () {
            if (run.length > 1) {
                e += '<path d="' + chartCurve.path(run, 0, run.length - 1, cornerSize) + '" fill="none" stroke="'
                    + hrColor + '" stroke-width="' + hrW + '" stroke-linejoin="round" stroke-linecap="round"></path>';
            } else if (run.length === 1) {
                e += rect((run[0][0] - hrW / 2).toFixed(1), (run[0][1] - hrW / 2).toFixed(1), hrW, hrW, hrColor);
            }
            run = [];
        };
        for (i = 0; i < n; i++) {
            var cx = +(PX0 + (i + 0.5) * pitch).toFixed(1);
            if (HR[i] > sc.hi || HR[i] < sc.lo) {
                dots += rect((cx - 1.5).toFixed(1), ((HR[i] > sc.hi ? yHi : yLo) - 1.5).toFixed(1), 3, 3, hrColor);
                drawRun();
                continue;
            }
            run.push([cx, +(yLo - (HR[i] - sc.lo) / (sc.hi - sc.lo) * (yLo - yHi)).toFixed(1)]);
        }
        drawRun();
        e += dots;
        // The frame (left and bottom) and the hour axis.
        e += '<path d="M' + PX0 + ' ' + PT + ' V' + PB + ' H' + PX1 + '" fill="none" stroke="' + furniture
            + '" stroke-width="0.8"></path>';
        for (i = 0; i < n; i += 6) {
            var hour = (START_HOUR + i + 1) % 24;
            e += txt((PX0 + (i + 1) * pitch).toFixed(1), 105, 8, ink.rgba('0.7'), 'middle', 700, String(hour));
        }
        // The scale's two ends, small at the right edge.
        e += txt(198, yHi + 3, 7, ink.rgba('0.55'), 'end', 600, String(sc.hi));
        e += txt(198, yLo + 1, 7, ink.rgba('0.55'), 'end', 600, String(sc.lo));
        return svgFrame(e, 112);
    }

    if (typeof PConf !== 'undefined' && PConf && PConf.blocks) { PConf.blocks.register('healthPreview', healthPreview); }
    var api = { healthPreview: healthPreview, legend: healthLegend, hrScale: hrScale, stepMarks: stepMarks };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    // Add a screen's legend (screen-legend.js) reads the legend.
    if (typeof window !== 'undefined') { window.PreviewHealth = api; }
})();
