// src/pkjs/page/forecast-graphs/preview-forecast.js — ES5, WebView. The forecast-graph
// preview block: the 12-hour sample scenario (a watch with a Forecast length draws
// its span's hours of forecast-sample.js' instead), the metric scales (including the
// pressure-curve mirror of the watch's), and the SVG that paints them. Its
// colours are not modelled here — line-style.js resolves every one of them from
// the same settings blob the watch is sent.
/* global PConf */
// The `.blocks` test is not redundant. lib/color.js and lib/schema-walk.js
// each do `global.PConf = global.PConf || {}` to attach their own shard, and
// line-style.js pulls both in — so under Node, from the second preview file onwards,
// global.PConf EXISTS while carrying no block registry unless engine.js was loaded
// first. The page and every test do load it first; without the test, a require of
// this file on its own would pick that shard up and throw on the register below.
var PConf = (typeof global !== 'undefined' && global.PConf && global.PConf.blocks)
    ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : { blocks: { register: function () {}, get: function () {} } };
(function () {
    // Dual-context pattern (see line-style.js): CommonJS modules under Node, the
    // matching window globals from files concatenated ahead of this one in the
    // webview, which has no require(). See scripts/build-config-page.js's APP_FILES.
    var svg = (typeof require !== 'undefined') ? require('../settings/preview-svg.js') : window.PreviewSvg;
    var rect = svg.rect, txt = svg.txt, previewInk = svg.previewInk, svgFrame = svg.svgFrame;
    var previewRain = (typeof require !== 'undefined')
        ? require('./preview-rain.js') : window.PreviewRain;
    var rainBars = previewRain.rainBars, FALLBACK_PALETTE = previewRain.FALLBACK_PALETTE;
    // This is the reason the forecast preview is not a second implementation of the
    // graph-colour model: line-style.js resolves every colour the preview paints (and
    // resolve-ink.js the polarity predicate), from the same settings blob the watch is
    // sent. Both are in the page bundle ahead of this file.
    var lineStyle = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/line-style.js') : window.LineStyle;
    // The wind, gust and UV lines' scale and their Show: Alert band and gaps, from the
    // module the bake reads them through (in the page bundle ahead of this file).
    var lineAlert = (typeof require !== 'undefined')
        ? require('../../alerts/domain/line-alert.js') : window.LineAlert;
    // A stripe cell's level on its metric's own scale: the table the bake reads.
    var stripeLevels = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/stripe-levels.js') : window.StripeLevels;
    // Draw from / Bars from [Bottom | Top]: which lines and the bars hang from the top,
    // read as the wire reads it (in the page bundle ahead of this file).
    var drawFrom = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/draw-from.js') : window.DrawFrom;
    // The forecast's left axis options (emery): where the hi/lo numbers go and what
    // they name, read as the wire reads them (in the page bundle ahead of this file).
    var forecastAxis = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/forecast-axis.js') : window.ForecastAxis;
    // The watch's temperature axis (temp_axis_pad.h) and hour marks (forecast_span.h),
    // mirrored: the plot's layout rules (in the page bundle ahead of this file).
    var previewAxis = (typeof require !== 'undefined')
        ? require('./preview-axis.js') : window.PreviewAxis;
    var WATCH_INSET_PX = previewAxis.WATCH_INSET_PX, CURVE_INSET_PREV = previewAxis.CURVE_INSET_PREV,
        NUMBER_CHAR_W = previewAxis.NUMBER_CHAR_W, MARK_NONE = previewAxis.MARK_NONE,
        MARK_LABEL = previewAxis.MARK_LABEL, axisCadence = previewAxis.axisCadence,
        axisMark = previewAxis.axisMark, axisLabelFits = previewAxis.axisLabelFits,
        lineReach = previewAxis.lineReach, numberCentred = previewAxis.numberCentred,
        numberClear = previewAxis.numberClear,
        numbersArea = previewAxis.numbersArea, bothNumbers = previewAxis.bothNumbers,
        anchorShare = previewAxis.anchorShare, alignLabels = previewAxis.alignLabels,
        tempAxisRange = previewAxis.tempAxisRange;
    // Grid lines (ADR 0013): the watch's rules for where the temperature's lines and their
    // numbers go (temp_grid.h, mirrored; in the page bundle ahead of this file).
    var tempGrid = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/temp-grid.js') : window.TempGrid;
    // The grid lines' colour on the watch (forecast_layer.c grid_lines_draw: GColorLightGray, black
    // in the light theme through theme_furniture).
    var GRID_COLOR = '#AAAAAA';
    var GRID_COLOR_LIGHT = '#000000';
    // Grid line values' places, by the grid byte's codes (temp-grid.js SIDE).
    var GRID_SIDE = { left: tempGrid.SIDE.LEFT, right: tempGrid.SIDE.RIGHT, both: tempGrid.SIDE.BOTH,
        off: tempGrid.SIDE.OFF };
    // The scale's denominator for the preview's mapping (gridScale): fine enough that a line's row
    // rounds as the preview's own y does.
    var GRID_SCALE_R = 4096;
    var resolveInkLib = (typeof require !== 'undefined')
        ? require('../../theme/domain/resolve-ink.js') : window.ResolveInk;
    var isLightPolarity = resolveInkLib.isLightPolarity;
    // The watch's Gothic, for a screen picture's band (opts.watch): its labels at the watch's size.
    var WT = (typeof require !== 'undefined') ? require('../layout/watch-text.js') : window.WatchText;
    // A watch with a Forecast length draws the hours its graph shows (spanSample), of the
    // sample the graph cards and the setup draw (both in the page bundle ahead of this file).
    var forecastSample = (typeof require !== 'undefined')
        ? require('./forecast-sample.js') : window.ForecastSample;
    var spanHours = (typeof require !== 'undefined')
        ? require('../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;
    // A days graph's columns, bars, ticks and weekdays (Forecast length 3 days or 5 days, emery:
    // ADR 0014): the watch's forecast_days.h, mirrored (in the page bundle ahead of this file).
    var daysGraph = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/days-graph.js') : window.DaysGraph;

    // 0xRRGGBB int -> uppercase '#RRGGBB'. line-style.js speaks ints; SVG wants strings.
    // The canonical converter, not a local copy: lib/color.js is the page
    // bundle's single-source int<->hex and is concatenated ahead of every app file
    // (build-page.js emits LIB_PAGE_FILES first), so PConf.color is always there.
    var previewStripe = (typeof require !== 'undefined')
        ? require('./preview-stripe.js') : window.PreviewStripe;
    var hexColor = (typeof require !== 'undefined')
        ? require('../../lib/color.js').intToHex : PConf.color.intToHex;

    // The forecast lines' runs and rounded corners, the watch's (chart_runs.h, chart_corner.h; in
    // the page bundle ahead of this file): straight pieces and a quadratic at each vertex, which
    // cuts inside it, so past no peak, no zero row and out of no plot.
    var chartCurve = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/chart-curve.js') : window.ChartCurve;

    /**
     * The night hatch's pattern: 45-degree strokes 4 units apart.
     * @param {string} id The pattern's id.
     * @param {string} stroke Its strokes' colour.
     * @returns {string} SVG markup.
     */
    function hatchPattern(id, stroke) {
        return '<pattern id="' + id + '" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            + '<line x1="0" y1="0" x2="0" y2="4" stroke="' + stroke + '" stroke-width="0.7"></line></pattern>';
    }

    /**
     * Is this line style one of the two stripes? line-style.js' own vocabulary test.
     * @param {string} style lineStyleValue output.
     * @returns {boolean} True for 'stripeTop' / 'stripeBottom'.
     */
    function isStripe(style) {
        return lineStyle.isStripeValue(style);
    }

    // The plot's left edge: the label strip's 20 units with the numbers On axis, the frame's
    // left edge with them On graph or Off, which draw no left axis (forecast_layer.c: the plot
    // starts at the screen's left edge). The legend keeps LEGEND_X0_NO_AXIS units in then.
    var PX0_AXIS = 20;
    // A bare frame's room under its hour axis (opts.bare): the labels hang 11 below it.
    var BARE_FOOT = 13;
    // A days graph's weekdays (the watch's Gothic 18) take 20 rows under its axis: outside a screen
    // picture its axis rises DAYS_LIFT and its frame keeps an hourly graph's height, so the
    // pictures in a row (Add a screen's roll, New graph's sheet) stand alike.
    var DAYS_LIFT = 10;
    // A days graph's weekdays (forecast_layer.c days_labels_draw): Gothic 18 whatever Larger graph
    // fonts says, bold with Bold values as the numbers (the owner's, 2026-12-12), in chart.c's box
    // under the axis row, its bottom on the strip's last row (BOTTOM_VIEW_AXIS_H +
    // BOTTOM_VIEW_BOTTOM_PAD - BOTTOM_VIEW_LABEL_FONT_H rows down).
    var DAYS_LABEL_CH = 18;
    var DAYS_LABEL_DY = 2;
    var PX0_NO_AXIS = 0;
    var LEGEND_X0_NO_AXIS = 8;
    // The frame's edges (preview-svg.js svgFrame's viewBox is 200 units wide).
    var FRAME_W = 200;

    // Mirrors forecast-series.PRESSURE_SCALE_CURVE_HPA (+ curvePermille); a drift
    // test keeps the curves equal. Duplicated rather than imported because this file
    // is bundled into the config page, which has no access to the watch modules (the
    // wind scale, by contrast, lives in line-alert.js, which the page does load).
    var PRESSURE_CURVES = {
        low:  [[940, 0], [1010, 150], [1020, 850], [1060, 1000]],
        mid:  [[940, 0], [1005, 150], [1025, 850], [1060, 1000]],
        high: [[940, 0], [995, 200], [1035, 900], [1060, 1000]]
    };
    /**
     * Piecewise-linear interpolation over [x, y] breakpoints, clamped at both ends —
     * the pressurePermille mapping, mirrored.
     * @param {number} v Input value.
     * @param {Array.<Array.<number>>} pts Breakpoints, ascending in x.
     * @returns {number} Interpolated y (permille), rounded.
     */
    function pressureCurvePermille(v, pts) {
        if (v <= pts[0][0]) { return pts[0][1]; }
        for (var i = 1; i < pts.length; i += 1) {
            if (v <= pts[i][0]) {
                var x0 = pts[i - 1][0], y0 = pts[i - 1][1];
                return Math.round(y0 + (v - x0) * (pts[i][1] - y0) / (pts[i][0] - x0));
            }
        }
        return pts[pts.length - 1][1];
    }

    // A wind, gust or UV line drawn Visible values: Alert (owner, 2026-10-02: "when
    // enabling alert values only for a gust line, nothing shows in the preview anymore").
    // The preview's samples are a mild day that never reaches the seed warn levels, so such a
    // line would draw nothing; on Alert it draws alertSamples' instead.
    // Series units per sample unit: the bake's UV series is UV x 10, the sample the index.
    var SERIES_PER_SAMPLE = { wind: 1, gust: 1, uv: 10 };
    // How far from its warn level towards its band's top a sample on Alert peaks: past the
    // band scale's full-colour step (stripe-levels.js SCALES.band, 90 %), so a stripe shows
    // every step from the faintest up.
    var ALERT_PEAK_SHARE = 0.9;
    // Wind and gusts sharing one band: the wind peaks lower, this share of the way from its
    // warn level to the band's top, and wherever it draws the gust sits at least
    // SHARED_GUST_LIFT of the way from the wind up to that top, so the gust line runs clearly
    // above the wind's, as real gusts do, instead of on it: apart by at least a fifth of the
    // room the band leaves above the wind's warn level. (A wind warn level at the band's top
    // leaves none: the wind can only draw at the top there, and the gusts with it, as on
    // the watch.)
    var SHARED_WIND_PEAK_SHARE = 0.6;
    var SHARED_GUST_LIFT = 0.5;

    /**
     * The samples a Visible values: Alert line draws: each keeps its shape, redrawn against
     * the user's own levels. The lower half of its range goes under half the band's bottom:
     * the line's gaps, whatever the unit rounds. The upper half runs from the metric's warn
     * level to ALERT_PEAK_SHARE of the way up to the band's top (line-alert.js alertBand:
     * the higher of the usual top and the danger level). Wind and gusts sharing one band
     * keep gusts above the wind (SHARED_WIND_PEAK_SHARE, SHARED_GUST_LIFT). A metric
     * without a band keeps its very array.
     * @param {Object} state Live settings (windUnits, windScale, the Alert levels).
     * @param {Object<string, {bottom: number, top: number}>} bands line-alert.js alertBands.
     * @param {Object<string, number[]>} samples wind and gust (km/h) and uv (the index).
     * @returns {Object<string, number[]>} The samples to draw, by metric.
     */
    function alertSamples(state, bands, samples) {
        var shared = Boolean(bands.wind && bands.gust && samples.wind && samples.gust);
        var out = {};
        Object.keys(samples).forEach(function (id) {
            var vals = samples[id], band = bands[id];
            if (!band) { out[id] = vals; return; }
            var perUnit = SERIES_PER_SAMPLE[id];
            var hi = Math.max.apply(null, vals);
            var mid = (Math.min.apply(null, vals) + hi) / 2;
            // The metric's own warn level: the bottom of the band its line has alone.
            var warn = lineAlert.alertBand(state, id, [id]).bottom;
            var share = (shared && id === 'wind') ? SHARED_WIND_PEAK_SHARE : ALERT_PEAK_SHARE;
            var peak = warn + share * (band.top - warn);
            out[id] = vals.map(function (s) {
                if (s < mid) { return s / mid * band.bottom / 2 / perUnit; }
                // At least one series unit: 0 is no value on these lines, even at warn 0.
                var x = Math.max(warn + (s - mid) / (hi - mid) * (peak - warn), 1) / perUnit;
                // A stored warn level with decimals in mph, knots or UV can sit between two
                // shown numbers (line-alert.js shownNumber rounds): lift to the next one.
                for (var k = 0; k < 20 && !lineAlert.reachesWarn(state, id, x * perUnit); k += 1) {
                    x += 1 / perUnit;
                }
                return x;
            });
        });
        if (shared) {
            out.gust = out.gust.map(function (g, i) {
                var w = out.wind[i];
                // Where the wind draws, the gust a share of the room above it higher (the
                // wind's own rounding lift can leave it a hair past the top: no room).
                var lift = lineAlert.reachesWarn(state, 'wind', w)
                    ? SHARED_GUST_LIFT * Math.max(bands.gust.top - w, 0) : 0;
                return Math.max(g, w + lift);
            });
        }
        return out;
    }

    // The settings page's scenario: one coherent 12 points from noon (slot 0 = 12:00), in the
    // shape forecast-sample.js gives the setup wizard. An afternoon shower that suppresses UV, UV
    // gone overnight, temp dipping then rising toward dawn; the night from sunset at 21:00 (slot 9)
    // on to the right edge.
    var NOON = {
        startHour: 12,
        nights: [[9, 11]],
        temps: [24, 24, 22, 20, 18, 16, 15, 14, 14, 15, 17, 19],
        precip: [20, 55, 80, 85, 60, 35, 20, 15, 12, 10, 14, 22],
        wind: [14, 16, 20, 24, 22, 19, 17, 16, 18, 22, 26, 24],
        rain: [0, 0.5, 6, 12, 4, 1, 0.3, 0, 0, 0, 0, 0],
        gust: [22, 25, 30, 34, 32, 28, 25, 24, 27, 31, 36, 33],
        uv: [8, 6, 4, 2, 1, 0, 0, 0, 0, 0, 1, 3],
        // Tracks temps a few degrees under through the shower (wind chill), then a degree
        // under the calm night low: the gap between the two curves is the story it tells,
        // and the night shows it dipping under the temperature's low.
        feels: [21, 21, 19, 17, 15, 14, 13, 13, 13, 14, 15, 17],
        // Climbs toward the temperature through the shower (the air saturates), then
        // settles a few degrees under the cool night temps: the lowest of the three, so
        // with a dew line on, its night low takes the bottom margin row and the temperature
        // curve sits above it.
        dew: [13, 14, 17, 18, 16, 14, 13, 12, 12, 12, 13, 13],
        // Falls into the shower (slots 2-4), dips to a below-floor low at slot 4 (984 hPa,
        // below the 'low' band's 990 floor — exercises the floor-clamp-not-skip dot
        // behavior below), then recovers as it clears — the same weather story the other
        // samples tell.
        pressure: [1016, 1012, 1007, 1003, 984, 1004, 1007, 1010, 1012, 1013, 1014, 1015],
        // Cloud cover (%): thickening into the shower, overcast through it, then
        // breaking up overnight before the morning clouds return.
        cloud: [35, 60, 90, 100, 95, 75, 45, 20, 10, 15, 40, 65]
    };

    /**
     * A sample with the series of its temperature axis (temperature, feels like, dew point) changed.
     * @param {Object} sample A sample in NOON's shape.
     * @param {function(number): number} fn A temperature's new value, rounded here.
     * @returns {Object} A copy, those three series its own.
     */
    function mapTemps(sample, fn) {
        var out = Object.assign({}, sample);
        ['temps', 'feels', 'dew'].forEach(function (series) {
            out[series] = sample[series].map(function (t) { return Math.round(fn(t)); });
        });
        return out;
    }

    /**
     * NOON in the watch's temperature unit: on a Fahrenheit watch its temperature-axis series
     * (temperature, feels like, dew point) in whole °F, as forecast-sample.js sample() converts
     * the setup's sample; the other series and the hours as they are.
     * @param {string} [units] The temperatureUnits setting, 'c' or 'f'.
     * @returns {Object} NOON, or a °F copy of it.
     */
    function noonIn(units) {
        return units === 'f' ? mapTemps(NOON, function (c) { return c * 9 / 5 + 32; }) : NOON;
    }

    /**
     * A sample whose temperature runs from frost to heat, -10 to 40 °C or 14 to 104 °F, in its own
     * shape, so the curve takes each of its colours (temperaturePreview). Feels-like and dew point
     * stretch with it: the three share a scale.
     * @param {Object} sample A sample in NOON's shape, in the watch's temperature unit.
     * @param {string} [units] That unit, 'c' or 'f'.
     * @returns {Object} The sample, those three series its own.
     */
    function frostToHeat(sample, units) {
        var lo = units === 'f' ? 14 : -10, hi = units === 'f' ? 104 : 40;
        var min = Math.min.apply(null, sample.temps), k = (hi - lo) / (Math.max.apply(null, sample.temps) - min);
        return mapTemps(sample, function (t) { return lo + (t - min) * k; });
    }

    /**
     * The weather a watch with a Forecast length (emery: env.forecastSpan) draws: the hours its
     * graph shows (forecast-span-hours.js shownHours) of forecast-sample.js' sample, in the
     * watch's temperature unit. The graph cards' pictures draw the same (wizard-forecast.js
     * previewSvg), so the pinned preview follows the 12 h, 24 h and long spans with them. Null
     * on every other watch: one span, and the noon scenario above.
     * @param {Object} state Settings.
     * @param {?Object} env Platform env.
     * @returns {?Object} The sample, in NOON's shape, or null.
     */
    function spanSample(state, env) {
        if (!(env && env.forecastSpan)) { return null; }
        return forecastSample.sample(spanHours.shownHours(state, env) + 1, state && state.temperatureUnits);
    }

    /**
     * The weather a forecast preview draws: a days graph's days; else the caller's sample (the setup
     * wizard's spans), else on a watch with a Forecast length the hours its graph shows (spanSample),
     * else the noon scenario in the watch's temperature unit.
     * @param {Object} state Live settings.
     * @param {?Object} env Config-UI environment facts.
     * @param {{sample: Object, now: Date}} [opts] forecastPreview's.
     * @returns {Object} A sample in NOON's shape.
     */
    function weatherOf(state, env, opts) {
        var sample = opts && opts.sample, units = state && state.temperatureUnits;
        var daysN = spanHours.storedDays(state, env);
        if (!daysN) { return sample || spanSample(state, env) || noonIn(units); }
        return sample && sample.stepHours ? sample : forecastSample.days(daysN, units, opts && opts.now);
    }

    /**
     * How a forecast graph draws, read off its settings once for the draw pass and every legend
     * (forecastPreview, graphLegend): its colours (line-style.js resolveGraphColors, the resolver the
     * watch's wire packs with), the effective colour flag, the ink, the palette, the rain bars'
     * colours, and its metric lines in order, each with its style and whether it draws.
     * @param {Object} state Live settings (colours as hex strings).
     * @param {?Object} env Config-UI environment facts.
     * @param {Object} [userData] Page userData; `palette` is the page-open snapshot.
     * @returns {{cx: Object, gc: Object, isColor: boolean, ink: Object, P: Object, barFg: string,
     *     barEdge: ?string, stylesFrozen: boolean, lines: Array<Object>,
     *     temp: {cold: string, line: string, hot: string}}} temp: the temperature's colours, one and
     *     the same while it draws in one.
     */
    function graphKey(state, env, userData) {
        // The graph's colours, resolved by the SAME function whose answer the watch's Clay
        // wire packs (forecast-graphs/domain/graph-wire.js, over the connected watch's computeEnv)
        // and read off `state` — the LIVE settings object render() hands every block —
        // so a pick shows up the moment it is made, not on the next page open. What the
        // page supplies in place of a watchInfo:
        //   color:         the DISPLAY's capability; the resolver folds bw/bw-light in.
        //   themePolarity: TRUE unconditionally, even previewing aplite. The preview
        //                  shows the theme the user picked; the aplite light→dark fold
        //                  is a watch-render fact this preview has never modelled, and
        //                  wiring it in here would change what aplite users see.
        //   lineStyles:    the WW_LINE_STYLE mirror (stylesFrozen below), so a stored
        //                  stripe cannot switch the fill off on a watch that ignores it.
        // The other readings (draw-from.js, line-alert.js) take `env` itself.
        var caps = { color: !(env && !env.color), themePolarity: true,
            lineStyles: !(Boolean(env) && env.lineStyles === false) };
        var cx = lineStyle.renderContextFor(state, caps);
        var gc = lineStyle.resolveGraphColors(state, caps);
        // The EFFECTIVE colour flag: a colour display renders as colour only when the
        // theme isn't Black & White, so a bw/bw-light theme reuses the exact preview a
        // B&W watch gets. Same value the resolver gated the picks on, by construction.
        var isColor = cx.isColor;
        var ink = previewInk(cx.theme);
        var P = (userData && userData.palette) || FALLBACK_PALETTE;
        // Solid ('white'/Solid) rain-bar color, mirroring rain-tier.js buildPalette's
        // colorMode==='white' branch: DarkGray in light polarity (not black — a pure
        // white bar reads too flat on a white background), white in dark. Only used on
        // effectively-color displays (isColor); B&W/bw themes draw an OUTLINE instead
        // (see rainBars' `outline` param below) using ink.fg as the stroke color, which
        // this variable also equals there — same value, different role.
        var barFg = isColor ? (isLightPolarity(cx.theme) ? '#555555' : '#FFFFFF') : ink.fg;
        // The light colour theme keeps that interior and adds chart.c's theme_fg()
        // silhouette on top (the bar outline is drawn in every theme but colour-dark).
        var barEdge = (isColor && isLightPolarity(cx.theme)) ? ink.fg : null;

        // The frozen-styles gate: env.lineStyles is the WW_LINE_STYLE mirror
        // (platform.js). Previewing such a watch pins the pre-feature look —
        // its style pickers are hidden and the watch ignores the style bytes —
        // and it never draws the third-metric line. Only an explicit false
        // freezes: a hand-built preview env without the fact stays capable.
        var stylesFrozen = Boolean(env) && env.lineStyles === false;
        /**
         * The effective style for one line-style key: the frozen built-in on a
         * watch without WW_LINE_STYLE, else the stored pick (or its default) as
         * the bake resolves it — never a stripe on a metric that cannot be one
         * (line-style.js metricAllowsStripe), exactly as the watch draws it.
         * @param {string} styleKey secondaryLineStyle|thirdLineStyle|fourthLineStyle|fifthLineStyle.
         * @returns {string} 'line'|'bold'|'dots'|'x'|'stripeTop'|'stripeBottom'.
         */
        function styleFor(styleKey) {
            return stylesFrozen ? lineStyle.LINE_STYLE_DEFAULTS[styleKey]
                : lineStyle.lineStyleValue(state, styleKey);
        }
        // The ordered metric lines, modelled ONCE for the draw pass and the
        // legend: colours off the resolver, styles off the pickers, on-gates
        // from line-style.js' effectiveLineMetric — the same off/duplicate
        // rules the bake applies, so the preview matches the watch by
        // construction. Entries are named by the settings keys they read (the
        // one frozen vocabulary); the UI ordinals ("Third metric") are labels only.
        var LINES = [
            { key: 'secondaryLine', metric: state.secondaryLine, on: true,
              style: styleFor('secondaryLineStyle'), color: hexColor(gc.secondary) },
            { key: 'thirdLine', metric: state.thirdLine,
              on: Boolean(lineStyle.effectiveLineMetric(state, 'thirdLine')),
              style: styleFor('thirdLineStyle'), color: hexColor(gc.third) },
            { key: 'fourthLine', metric: state.fourthLine,
              on: !stylesFrozen && Boolean(lineStyle.effectiveLineMetric(state, 'fourthLine')),
              style: styleFor('fourthLineStyle'), color: hexColor(gc.fourth) },
            { key: 'fifthLine', metric: state.fifthLine,
              on: !stylesFrozen && Boolean(lineStyle.effectiveLineMetric(state, 'fifthLine')),
              style: styleFor('fifthLineStyle'), color: hexColor(gc.fifth) }
        ];
        return { cx: cx, gc: gc, isColor: isColor, ink: ink, P: P, barFg: barFg, barEdge: barEdge,
            stylesFrozen: stylesFrozen, lines: LINES,
            temp: isColor ? { cold: hexColor(gc.temp.cold), line: hexColor(gc.temp.line), hot: hexColor(gc.temp.hot) }
                : { cold: ink.fg, line: ink.fg, hot: ink.fg } };
    }

    /**
     * What a forecast graph draws, as a legend lists it, top to bottom: the temperature (a thick
     * line, `colors` each colour it can take, the coldest first), each metric line the
     * graph draws in its style and colour (graphKey's lines, the draw pass's own: a filled main
     * line `fill`, with its area's colour on a colour display `fillColor`, a stripe `top` or
     * along the bottom), then the rain bars (`tiers`: the palette's tier colours, else one
     * `color`, outlined on a black-and-white display; `top`: hung from the top). The graph's own
     * legend (drawLegend) and Add a screen's (screen-legend.js) read it.
     * @param {Object} state Live settings.
     * @param {?Object} env Config-UI environment facts.
     * @param {Object} [userData] Page userData (the palette).
     * @param {Object} [key] graphKey(state, env, userData), when the caller has it.
     * @returns {Array<{metric: string, kind: string, color: string, colors: (string[]|undefined),
     *     bold: boolean, fill: boolean, fillColor: ?string, top: boolean, tiers: ?Array<string>,
     *     outline: boolean}>} kind: 'line' | 'dots' | 'x' | 'stripe' | 'bars'; metric: 'temp', a line's
     *     metric, or 'rain'; `colors` on the temperature alone.
     */
    function graphLegend(state, env, userData, key) {
        var k = key || graphKey(state, env, userData);
        var temps = [k.temp.cold, k.temp.line, k.temp.hot].filter(function (c, i, all) { return all.indexOf(c) === i; });
        var out = [{ metric: 'temp', kind: 'line', color: k.temp.line, colors: temps, bold: true, fill: false,
            top: false, tiers: null, outline: false }];
        k.lines.forEach(function (l) {
            if (!l.on) { return; }
            var fills = l.key === 'secondaryLine' && Boolean(k.gc.fillOn);
            out.push({ metric: l.metric, kind: isStripe(l.style) ? 'stripe' : (l.style === 'dots' || l.style === 'x') ? l.style
                : 'line', color: l.color, bold: l.style === 'bold', fill: fills,
                fillColor: fills && k.isColor ? hexColor(k.gc.fill) : null, top: l.style === 'stripeTop', tiers: null,
                outline: false });
        });
        if (state.barSource === 'rain') {
            var tiers = k.isColor && state.rainBarColor !== 'white';
            out.push({ metric: 'rain', kind: 'bars', color: k.barFg, bold: false, fill: false,
                top: drawFrom.barsFromTop(state, 'rain', env), outline: !k.isColor,
                tiers: tiers ? k.P.rainTiers.map(function (t) { return t.color; }) : null });
        }
        return out;
    }

    /**
     * The forecast-graph preview block: temp curve, up to three metric lines — each
     * in its selected style (thin/thick line, square dots, x marks); the main one
     * optionally filled — rain bars, night band, axis and legend — the same z-order
     * and geometry rules forecast_layer.c draws with.
     * Adapted from index.html:231-267's forecastSVG.
     * @param {Object} state Live settings (colours as hex strings).
     * @param {Object} env Config-UI environment facts ({ color, platform, … }).
     * @param {Object} [userData] Page userData; `palette` is the page-open snapshot.
     * @param {{sample: Object, minHeight: number, bleed: boolean, bare: boolean, axisY: number,
     *     watch: {u: number, f: number, w: number, h: number, pad: number, large: boolean},
     *     ticksOnly: boolean}} [opts]
     *   For the setup wizard and the Watchface tab's watch, which call this directly
     *   (window.PreviewForecast); the settings page's block call passes none. `sample`: the
     *   weather to draw in its shape (forecast-sample.js sample), so a span draws its own hours;
     *   without one a span watch draws its span's (spanSample) and any other NOON. `minHeight`:
     *   the frame's least height in viewBox units, the background running on under the legend,
     *   so one height fits every look. `bleed: false`: the svg fills its box instead of bleeding
     *   over a settings card's padding. `bare`: no legend, the frame ending BARE_FOOT under the
     *   hour axis. `axisY`: where that axis sits (94 without), so the plot takes the height of a
     *   band on the watch's screen. `watch`: a band of a picture of the screen (preview-watch.js
     *   graphBand), drawn at the watch's pixels: `u` frame units a watch pixel, `f` 1 on emery,
     *   `w` the band's width and `h` its height in frame units, `pad` the screen's side pad,
     *   `large` emery's larger graph fonts. Its labels, ticks and frame lines are the watch's
     *   (watch-text.js Gothic, no degree sign), its plot runs to the band's right edge.
     *   A days graph (Forecast length 3 days or 5 days on emery: forecast-span-hours.js
     *   storedDays) draws THE DAYS below: forecast-sample.js' days in 3-hour steps, whatever hourly
     *   `sample` the caller hands (a days sample, one with stepHours, is drawn as given), each named
     *   from `now`'s day (the clock's without). `ticksOnly`: a days graph right over or right
     *   under Daily summary of its days while the summary names them or its screen's Weekdays are
     *   off (forecast_layer.c forecast_layer_set_weekdays, daily-summary-look.js ticksOnly): its
     *   ticks without its weekdays.
     * @returns {string} SVG markup.
     */
    function forecastPreview(state, env, userData, opts) {
        // How the graph draws: its colours, its lines' styles and on-gates (graphKey).
        var key = graphKey(state, env, userData);
        var cx = key.cx, gc = key.gc, isColor = key.isColor, ink = key.ink, P = key.P;
        var barFg = key.barFg, barEdge = key.barEdge, stylesFrozen = key.stylesFrozen, LINES = key.lines;

        // THE DAYS. A days graph (ADR 0014) draws as the watch does (forecast_layer.c's days mode,
        // forecast_days.h mirrored by days-graph.js): the sample's days in 3-hour steps from
        // today's midnight, a whole number of pixels a step from the plot's left edge to the
        // screen's right one (the 3-day graph runs on into the 4th day), a rain bar a step with
        // every bar and gap alike, a big tick at each midnight and a small one every 6 hours under
        // the zero row, each whole day's weekday under them, the nights hatched, and the steps
        // before now drawing only the temperature, in its past colours. It has no axis strip: High
        // and low On axis draws On graph (forecast-span-hours.js axisDrawn).
        var daysN = spanHours.storedDays(state, env);
        // Its nights are [from, to] slot positions.
        var sample = weatherOf(state, env, opts);
        var temps = sample.temps, precip = sample.precip, wind = sample.wind, rain = sample.rain,
            gust = sample.gust, uv = sample.uv, feels = sample.feels, dew = sample.dew,
            pressure = sample.pressure, cloud = sample.cloud;
        var startHour = sample.startHour, nights = sample.nights, stepH = sample.stepHours || 1;

        var n = temps.length;
        var windMax = lineAlert.scaleTop(state, 'wind');
        var pCurve = PRESSURE_CURVES[state.pressureScale] || PRESSURE_CURVES.mid;
        // A wind, gust or UV line drawn Show: Alert: the band the bake maps it over, for
        // the lines this watch draws (the shared wind/gust band only where both draw), on
        // a watch with Alert settings (aplite draws every line All).
        var alertBands = lineAlert.alertBands(state, env);
        // Such a line draws its sample redrawn against the user's levels (alertSamples).
        var shown = alertSamples(state, alertBands, { wind: wind, gust: gust, uv: uv });
        // metric -> { sample series, full-scale max, fill? }. Color resolves per render.
        // feels and dew have no max: they ride the shared temperature axis
        // (lineStyle.isTempAxisMetric), so they map through yT like the temp curve
        // instead of a 0..max scale; pressure maps through its curve. `alert`: the
        // metric's Show: Alert band, or null; `perUnit`: series units per sample unit
        // there (SERIES_PER_SAMPLE).
        var METRIC = {
            precip_prob: { vals: precip, max: 100, fill: true },
            cloud: { vals: cloud, max: 100 },
            wind: { vals: shown.wind, max: windMax, perUnit: SERIES_PER_SAMPLE.wind },
            gust: { vals: shown.gust, max: windMax, perUnit: SERIES_PER_SAMPLE.gust },
            uv: { vals: shown.uv, max: 11, perUnit: SERIES_PER_SAMPLE.uv },
            pressure: { vals: pressure, curve: pCurve },
            feels: { vals: feels },
            dew: { vals: dew }
        };
        Object.keys(METRIC).forEach(function (k) {
            METRIC[k].id = k;
            METRIC[k].tempAxis = lineStyle.isTempAxisMetric(k);
            METRIC[k].alert = Object.prototype.hasOwnProperty.call(alertBands, k) ? alertBands[k] : null;
        });
        /**
         * Whether one sample of a metric shows on its line, its marks or its fill: the
         * watch's wire byte above 0 (forecast-series.js metricBytes). A zero-based metric's
         * zero, and a Show: Alert line's sample below the warn level, ship as byte 0 and draw
         * nothing; pressure, feels-like and dew point always draw. metricYRaw skips by it.
         * @param {Object} m METRIC entry.
         * @param {number} i Sample index.
         * @returns {boolean}
         */
        function sampleShown(m, i) {
            if (m.tempAxis || m.curve) { return true; }
            if (m.alert) {
                return lineAlert.alertPermille(state, m.id, [m.vals[i] * m.perUnit], m.alert)[0] !== null;
            }
            return Math.min(m.vals[i], m.max) > 0;
        }
        /**
         * Whether a line draws anything in the hours the preview draws: the watch's one scan
         * (temp_axis_pad.h temp_axis_any_above_zero), a value above 0. A stripe over its
         * n - 1 hour cells (a cell above level 0), any other style over its n hour ticks.
         * @param {Object} line LINES entry.
         * @returns {boolean} False for a line that is off or has nothing above 0.
         */
        function drawsAny(line) {
            var m = METRIC[line.metric];
            if (!line.on || !m) { return false; }
            var stripe = isStripe(line.style);
            for (var i = 0; i < (stripe ? n - 1 : n); i += 1) {
                if (stripe ? stripeLevel(m, i) > 0 : sampleShown(m, i)) { return true; }
            }
            return false;
        }
        // Only a line with a value above 0 takes part in the layout (temp_axis_pad.h): a
        // stripe with none takes no band (the plot grows into its rows, and the next stripe
        // on its edge closes up), a line with none anchors no edge. The rain bars likewise,
        // over their n - 1 hour columns.
        LINES.forEach(function (line) { line.drawn = drawsAny(line); });
        var rainDrawn = false;
        for (var ri = 0; ri < n - 1; ri += 1) {
            if (previewRain.barPermille(Math.round(rain[ri] * 10)) > 0) { rainDrawn = true; }
        }
        // Bottom stripes sit BELOW the plot's zero line, in their own band above the
        // hour axis (forecast_layer.c's stripe_band): the first flush under the zero
        // line, further ones 1 unit apart, and one free row over the ticks. The
        // plot's baseline PB lifts by it; AXIS_Y is where the ticks and labels hang.
        var STRIPE_H = 5, STRIPE_GAP = 1;
        var bottomStripes = 0;
        for (var bs = 0; bs < LINES.length; bs += 1) {
            if (LINES[bs].drawn && LINES[bs].style === 'stripeBottom') { bottomStripes += 1; }
        }
        // The Watchface tab's watch (opts.axisY) sets its own: the plot's height for the band
        // the graph takes on the watch's screen.
        var AXIS_Y = ((opts && opts.axisY) || 94) - (daysN && !(opts && opts.watch) ? DAYS_LIFT : 0);
        // A picture of the Pebble Time 2's screen (opts.watch on emery) draws the watch's own
        // stripe, a twelfth of the graph over its hour axis, 3 to 6 px (temp_axis_pad.h
        // FORECAST_STRIPE_H), so a short graph's bands, and so its plot, are the watch's (SHORT
        // GRAPHS).
        if (opts && opts.watch && opts.watch.f) {
            STRIPE_H = Math.min(6, Math.max(3, Math.floor(Math.round(AXIS_Y / opts.watch.u) / 12)))
                * opts.watch.u;
        }
        var stripeBand = bottomStripes
            ? bottomStripes * STRIPE_H + (bottomStripes - 1) * STRIPE_GAP + 1 : 0;
        // Top stripes get a band of their own ABOVE the plot (forecast_layer.c's top_band):
        // stacked from the top edge, 2 free rows under the last. The plot — lines, fill,
        // bars — starts below it (PTL); the metric lines run up to it, the temperature
        // curve keeps its inset under it, as over the bottom edge, as the watch does. Only
        // the night shading runs on up through the band (PT).
        var topStripes = 0;
        for (var ts = 0; ts < LINES.length; ts += 1) {
            if (LINES[ts].drawn && LINES[ts].style === 'stripeTop') { topStripes += 1; }
        }
        var TOP_BAND_GAP = 2;
        var topBand = topStripes
            ? topStripes * STRIPE_H + (topStripes - 1) * STRIPE_GAP + TOP_BAND_GAP : 0;
        // The left axis options (forecast-axis.js resolved: every default off a known
        // emery, so every other preview is unchanged whatever is stored). With the numbers On
        // graph or Off there is no left axis: the graph starts at the frame's left edge
        // (PX0_NO_AXIS), and the zero line, the ticks and the vertices follow PX0; the legend
        // keeps LEGEND_X0_NO_AXIS in. The axis line itself is not modelled (no preview draws
        // one).
        // A days graph's On axis draws On graph, and Grid line values' Auto Both (axisDrawn).
        var drawnAxis = spanHours.axisDrawn(state, env);
        var ax = forecastAxis.resolved(drawnAxis, env);
        var axisOn = ax.numbers === forecastAxis.AXIS;
        // The temperature axis (temp_axis_pad.h THE SCALE, mirrored; owner, 2026-10-04:
        // "always fit all lines"): the lowest and highest value of the temperature and of
        // every feels-like or dew point line drawn — whatever its style — land on the margin
        // rows, all three on one scale, so the gaps between the curves are real and no curve
        // runs past a margin: a feels-like peak over the air's high takes the top margin row
        // and the temperature curve sits under it (yT). The hi/lo LABELS name the actual
        // temperature's range, wherever its curve sits. A flat joint range gives no scale:
        // then, as on the watch, it sits mid-plot. Each line is gated on its own
        // LINES[i].on, not on bare effectiveLineMetric: previewing a watch without
        // WW_LINE_STYLE turns the third- and fourth-metric lines off while
        // effectiveLineMetric would still name their metric, and a line nobody draws must not
        // widen that range. Previewing aplite none widens it: the bake never sends a feels or
        // dew line there (forecast-series.js tempAxisLineDrawn) and the frozen fork has no
        // fit, so a stored pick leaves the temperature on its own range. Each drawn line is
        // kept with its samples, in line order: the range reads the samples, the numbers on
        // the graph (drawNumbersOnGraph) the lines' styles too.
        var axisLines = [];
        var AXIS_SAMPLES = { feels: feels, dew: dew };
        LINES.forEach(function (line) {
            if (line.on && !stylesFrozen && lineStyle.isTempAxisMetric(line.metric)) {
                axisLines.push({ line: line, samples: AXIS_SAMPLES[line.metric] });
            }
        });
        var tLabelMin = Math.min.apply(null, temps), tLabelMax = Math.max.apply(null, temps);
        var axisRange = tempAxisRange(temps, axisLines.map(function (a) { return a.samples; }));
        // 'High/low includes feels-like & dew point' (left axis): the numbers name the scale's ends,
        // as the bake puts them in TEMP_MIN / TEMP_MAX (forecast-series.js applyForecastSeries: the
        // joint band the bytes are scaled against, jointTempAxisBand).
        // ax.scale already asks for such a line (forecast-axis.js tempAxisLineDrawn); where none
        // is drawn here, the range is the temperature's own whole degrees, the labels' anyway.
        if (ax.scale) {
            tLabelMin = Math.floor(axisRange.min);
            tLabelMax = Math.ceil(axisRange.max);
        }
        var tmin = axisRange.min, tmax = axisRange.max;
        // A screen picture's graph band (opts.watch, preview-watch.js graphBand) draws the watch's
        // own axis furniture, in watch pixels of `u` units each: the label strip as wide as its
        // Gothic hi/lo numbers need (forecast_layer.c text_labels_refresh: 2 px more, 15 at
        // least, then BOTTOM_VIEW_LABEL_GAP to the plot), from the screen's edge or emery's pad.
        var watch = (opts && opts.watch) || null;
        // Grid lines (ADR 0013, forecast-axis.js gridDrawn: a known emery with them on) and
        // whether they print their numbers (Grid line values not Off).
        var gridOn = forecastAxis.gridDrawn(state, env);
        var gridNumbers = gridOn && forecastAxis.gridValues(drawnAxis) !== 'off';
        // The high and low print in GOTHIC_24 with Larger graph fonts, or on emery while the
        // grid lines print their numbers, but on a 5-day graph (temp-grid.js hiloLarge;
        // forecast_layer.c s_hilo_large), On axis too, where the strip follows. The lines'
        // numbers print in the high and low's font, but on a 5-day graph in GOTHIC_18 whatever
        // Larger graph fonts says (temp-grid.js small, temp_grid.h THE SIZES): gridCh.
        var gridSmall = tempGrid.small(daysN);
        var labelCh = watch && (watch.large || (watch.f && tempGrid.hiloLarge(gridNumbers, watch.large, daysN)))
            ? 24 : 18;
        var gridCh = gridSmall ? 18 : labelCh;
        // Bold values (forecast-axis.js numbersBold): the watch prints the hi/lo numbers in the
        // label font's bold face, and sizes the strip by them (bottom_view.c
        // bottom_view_number_size).
        var labelBold = Boolean(watch) && forecastAxis.numbersBold(state, env);
        var stripW = 0;
        if (watch && axisOn) {
            stripW = Math.max(15, Math.max(WT.width(labelCh, labelBold, String(tLabelMax)),
                WT.width(labelCh, labelBold, String(tLabelMin))) + 2);
        }
        var PX0 = !axisOn ? PX0_NO_AXIS : watch ? (watch.pad + stripW + 2) * watch.u : PX0_AXIS;
        // A days graph's plot runs to the screen's right edge in every preview: the frame's 200
        // units are emery's 200 px, so its columns are the watch's.
        var PX1 = watch || daysN ? FRAME_W : 197, PT = watch ? 0 : 4, PB = AXIS_Y - stripeBand;
        var PTL = PT + topBand;
        // Where a full-height metric value lands: under a top stripe band its foot, in a picture
        // of the Pebble Time 2's screen the plot's top row as on the watch (chart.c maps the full
        // scale to it), so a short graph's curve keeps the watch's rows (SHORT GRAPHS); else 3
        // units under the frame's top.
        var MT = topBand || (watch && watch.f) ? PTL : PT + 3;
        var plotW = PX1 - PX0, plotH = PB - PTL;
        // A watch pixel in frame units: a screen picture's `u`, one unit in the other previews.
        var pxU = watch ? watch.u : 1;
        // The lines' corners (linePath): the watch's R px, none previewing a watch that draws its
        // lines straight.
        var cornerSize = chartCurve.cornerSize(env, pxU);
        // One watch-faithful slot grid (chart.c): N hourly slots, one tick per slot. Slot 0 is
        // 12:00; hour = 12 + i. Line vertices sit ON the ticks (so a line spans the first tick to
        // the last), and rain bars / second-metric dots sit centred in the hour COLUMN between two
        // ticks — exactly how chart_render_line vs chart_render_bars place them on the watch.
        // A days graph's slots are its steps, a whole number of watch pixels each (days-graph.js
        // span), its bars `bar` px wide past the tick column and a pad.
        var daysSpan = daysN ? daysGraph.span(daysN, n, Math.round(plotW / pxU)) : null;
        var pitch = daysSpan ? daysSpan.pitch * pxU : plotW / (n - 1);
        var tickX = function (i) { return PX0 + i * pitch; };              // line vertex / hour tick x
        var gapCenter = daysSpan                                           // bar / dot column centre
            ? function (i) { return tickX(i) + (daysSpan.tickW + daysSpan.pad + daysSpan.bar / 2) * pxU; }
            : function (i) { return PX0 + (i + 0.5) * pitch; };
        // A days graph's steps before now (days-graph.js past, from the sample's now): they draw
        // the temperature alone, in its past colours; the fill, the bars and the metric lines start
        // at the step that holds now. 0 on an hourly graph.
        var from = daysN ? daysGraph.past((sample.nowHour - startHour) * 3600, 0, n) : 0;
        // Configurable curve offset: the temp axis (temp + feels/dew via isTempAxisMetric
        // below) is inset symmetrically from the shared full-height band
        // ([MT .. PB], the mapping every other metric uses), mirroring the
        // watch's per-series inset_y (fixed 7 px — not a user setting). Scale:
        // the preview band (87 units) is taller than the watch plot; 7 watch px
        // = the preview's long-standing 12-unit bottom clearance over the axis
        // row (the top gains the same symmetric margin the watch actually draws).
        var curveInsetPrev = watch ? WATCH_INSET_PX * watch.u : CURVE_INSET_PREV;
        // The label rules' scale (preview-axis.js PREVIEW_SCALE), the watch's in a screen picture:
        // its label font's digit cap (status_metrics.h: half the size plus 2) and its pixel.
        var labelScale = watch ? { cap: (labelCh / 2 + 2) * watch.u, px: watch.u, row: watch.u } : undefined;
        // On an anchored edge (the rain bars' or a drawn amount line's with a value above 0:
        // draw-from.js forecastAnchors; none previewing aplite, whose margins are frozen) the
        // margin is at least the share (anchorShare: the eighth, or the curve past it) of the
        // band [MT, PB], the plot the metrics map into between the stripe bands —
        // temp_axis_pad.h temp_axis_margin, mirrored. Both edges start from the inset, the
        // top under a top stripe band too.
        var anchored = drawFrom.forecastAnchors(state, env, function (key) {
            if (key === 'bars') { return rainDrawn; }
            for (var li = 0; li < LINES.length; li += 1) {
                if (LINES[li].key === key) { return LINES[li].drawn; }
            }
            return false;
        });
        var share = anchorShare(PB - MT);
        var topMargin = curveInsetPrev, bottomMargin = curveInsetPrev;
        if (anchored.top && share > topMargin) { topMargin = share; }
        if (anchored.bottom && share > bottomMargin) { bottomMargin = share; }
        // A short graph on the Pebble Time 2 (temp_axis_pad.h SHORT GRAPHS): where its plot, in
        // watch rows between its stripe bands, is shorter than both margins and the curve's rows,
        // the margins give up rows (shortMargins).
        if (watch && watch.f) {
            var mTop = Math.round(topMargin / watch.u), mBottom = Math.round(bottomMargin / watch.u);
            var shortM = previewAxis.shortMargins(mTop, mBottom,
                Math.round(PB / watch.u) - Math.round(PTL / watch.u));
            if (shortM.top !== mTop || shortM.bottom !== mBottom) {
                topMargin = shortM.top * watch.u;
                bottomMargin = shortM.bottom * watch.u;
            }
        }
        var ytop = MT + topMargin, ybot = PB - bottomMargin;
        // The rows a temperature-axis value is held inside (temp_axis_pad.h temp_axis_rows):
        // the plot's content rows, from where a full-height metric value lands (MT: under a
        // top stripe band, never into its gap) down to one watch row over the zero line. A
        // safety net, as on the watch: every value the range covers lies between the margin
        // rows, and the line between two of them never runs past either (its corners cut
        // inside their vertices: chart-curve.js).
        var yTTop = MT, yTBottom = PB - (watch ? watch.u : CURVE_INSET_PREV / WATCH_INSET_PX);
        /**
         * A temperature-axis value's y: the scale through the margin rows, held in the plot (the
         * net).
         * @param {number} t A temperature-axis value.
         * @returns {number} Its y, inside [yTTop, yTBottom].
         */
        var yT = function (t) {
            var y = tmax > tmin ? ybot - (t - tmin) / (tmax - tmin) * (ybot - ytop) : (ybot + ytop) / 2;
            return Math.min(yTBottom, Math.max(yTTop, y));
        };
        // The night bands, [x0, x1] each: sunset to sunrise, held to the ticks drawn.
        var nightXs = nights.map(function (nt) {
            return [tickX(Math.max(0, nt[0])), tickX(Math.min(n - 1, nt[1]))];
        });
        // Rain-bar / dot width: 9, narrower only where a longer sample's columns are; a days
        // graph's its step's bar.
        var bw = daysSpan ? daysSpan.bar * pxU : Math.min(9, pitch * 0.56);

        // The graph strokes, as SVG colours. Every rule that used to be restated
        // here — the effective-colour gate, the per-polarity colours, gust's coupling to
        // the rain bars and the B&W arm's exactly-white→black readability flip — lives in
        // line-style.js and reaches the preview through `gc`.
        var mainFill = hexColor(gc.fill);
        var tempW = isColor ? 2.2 : 3;               // B&W: thick temp vs thin main line
        var mainW = isColor ? 1.6 : 1;
        var boldW = isColor ? 2.8 : 3;               // the 'bold' (3 px) line style
        if (watch) {
            // The watch's own: the temperature 3 px (forecast_layer.c), a line 1, a bold one 3.
            tempW = 3 * watch.u; mainW = watch.u; boldW = 3 * watch.u;
        }

        // The night colours apply only on an effectively-colour preview. The WIRE carries
        // them either way (resolveNightColors has no isColor gate, deliberately), but a
        // B&W watch or a bw/bw-light theme discards all five night bytes and paints from
        // its own constants — so the preview, which shows the RENDER, must not use them.
        // The band being off suppresses them too, so a colour nothing paints stays out.
        var nightPicksApply = isColor && Boolean(state.dayNightShading);
        // The night hatch stroke, feeding the single `nh` pattern in the defs below.
        // Every night colour is stored concrete now, so the colour arm just paints what
        // the resolver hands back — DarkGray on an untouched blob, which is what the watch
        // draws (forecast_layer.c's night_over hatch), or whatever the user moved it to.
        // The translucent ink is the B&W arm, standing in for the theme foreground the
        // watch hatches with there.
        var nightHatchStroke = nightPicksApply ? hexColor(gc.night.hatch) : ink.rgba('0.30');
        // A screen picture's axis furniture (opts.watch), in the watch's colours
        // (bottom_view.c bottom_view_tick_style, forecast_layer.c axis_color): the ink on a
        // black-and-white watch or theme; else the ticks LightGray on a label and, on a tick,
        // DarkGray on emery and LightGray on the 144 px watches (black in the light theme), and
        // the frame's lines DarkGray under the night shading (black in the light theme) or Orange.
        var lightInk = isLightPolarity(cx.theme);
        var FUR = !isColor ? { big: ink.fg, small: ink.fg, line: ink.fg }
            : { big: lightInk ? '#000000' : '#AAAAAA',
                small: lightInk ? '#000000' : ((watch && watch.f) || daysN ? '#555555' : '#AAAAAA'),
                line: !state.dayNightShading ? '#FF5500' : (lightInk ? '#000000' : '#555555') };
        /**
         * The night band: the hatch, from the top of the graph (PT) down to the zero line —
         * up through a top stripe band too, as the watch's night hatch runs on through it
         * (forecast_layer.c's extend_top). The stripe cells are drawn later and are opaque
         * (preview-stripe.js cell), so the shading shows only in a stripe's empty hours and
         * its gaps.
         * @returns {string} SVG markup, or '' with the shading off.
         */
        function drawNightShading() {
            if (!state.dayNightShading) { return ''; }
            return nightXs.map(function (x) {
                return '<rect x="' + x[0] + '" y="' + PT + '" width="' + (x[1] - x[0]) + '" height="' + (PB - PT) + '" fill="url(#nh)"></rect>';
            }).join('');
        }
        /**
         * The day line: a line on each midnight's hour tick, from the top of the graph down
         * to the zero line, part of the night shading (forecast_layer.c day_lines_draw). The
         * first tick is the graph's own edge, never a line. The shorter samples end at 23:00,
         * before any midnight: there one line stands in the middle of the sample's night, so
         * the colour still shows.
         * @returns {string} SVG markup, or '' with the shading off.
         */
        function drawDayLine() {
            if (!state.dayNightShading) { return ''; }
            var stroke = nightPicksApply ? hexColor(gc.night.dayLine) : ink.rgba('0.45');
            var xs = [];
            for (var i = 1; i < n; i += 1) {
                if ((startHour + i * stepH) % 24 === 0) { xs.push(tickX(i)); }
            }
            if (!xs.length && nightXs.length) { xs.push((nightXs[0][0] + nightXs[0][1]) / 2); }
            return xs.map(function (x) {
                return '<line x1="' + x + '" y1="' + PT + '" x2="' + x + '" y2="' + PB + '" stroke="' + stroke + '" stroke-width="0.7"></line>';
            }).join('');
        }
        /**
         * A line's path from vertex i0 to vertex i1 of pts: straight pieces with the watch's rounded
         * corner at each vertex (chart-curve.js path), or straight segments previewing Pebble Time
         * or the Classic, which draw no corners (chart-curve.js cornerSize 0).
         * @param {Array.<Array.<number>>} pts [x, y] vertices, left to right.
         * @param {number} [i0] The first vertex drawn (0).
         * @param {number} [i1] The last vertex drawn (the last of pts).
         * @returns {string} SVG path data ('' for fewer than two vertices).
         */
        function linePath(pts, i0, i1) {
            return chartCurve.path(pts, i0, i1, cornerSize);
        }
        /**
         * The temperature curve, in its colours (graphKey temp). It changes colour where the watch's
         * does (chart.c chart_line_piece): at the rows 30 °C and 0 °C (line-style.js TEMP_STEPS) take
         * on its own scale, a grid line's there (gridScale). On such a row and over it it has the
         * warmer colour, under it the colder: the whole curve in each colour it takes, each in the
         * band of its rows, as one under the other would show along its edges.
         * @returns {string} SVG markup.
         */
        function drawTempCurve() {
            var pts = temps.map(function (t, i) { return [tickX(i), yT(t)]; });
            /**
             * The curve whole, in one colour. A days graph's steps before now, up to the step that holds
             * now, are muted and a pixel thinner, under the rest (forecast_layer.c). Both parts read
             * the whole curve's vertices, so they meet on now's corner (chart_corner.h THE NEIGHBOURS).
             * @param {string} color Its colour from now on.
             * @returns {string} SVG markup.
             */
            function curve(color) {
                var past = from ? '<path class="past" d="' + linePath(pts, 0, from) + '" fill="none" stroke="'
                    + (isColor ? daysGraph.pastColor(color) : color) + '" stroke-width="' + (tempW - pxU)
                    + '" stroke-linecap="round"></path>' : '';
                return past + '<path d="' + linePath(pts, from) + '" fill="none" stroke="' + color
                    + '" stroke-width="' + tempW + '" stroke-linecap="round"></path>';
            }
            /**
             * What a band of the frame shows of a drawing: an <svg> of its own, which clips to its
             * box, its viewBox that box, so the drawing keeps the frame's coordinates. A clipPath
             * would need an id, and the page looks an id up in its first picture that has it: with
             * that one hidden, the others' curves would draw unclipped, or not at all.
             * @param {number} y The band's top.
             * @param {number} foot Its foot.
             * @param {string} markup The drawing.
             * @returns {string} SVG markup.
             */
            function band(y, foot, markup) {
                var h = Math.round((foot - y) * 1000) / 1000;
                return '<svg x="0" y="' + y + '" width="' + FRAME_W + '" height="' + h + '" viewBox="0 ' + y + ' '
                    + FRAME_W + ' ' + h + '">' + markup + '</svg>';
            }
            var at = lineStyle.TEMP_STEPS[state.temperatureUnits === 'f' ? 'f' : 'c'];
            var lo = Math.min.apply(null, temps), hi = Math.max.apply(null, temps), scale = gridScale();
            var out = '', top = 0, ink = key.temp.hot;
            // Each step, the warmer first, as the watch takes it (temp_axis_pad.h temp_axis_under_h): the
            // whole curve is under it, or nothing is, by its row (a flat range has none), or the colour
            // changes at that row's foot. A step into the colour drawn anyway cuts nothing.
            [[at.hot, key.temp.line], [at.cold, key.temp.cold]].forEach(function (step) {
                var under = step[1];
                if (hi < step[0]) { ink = under; return; }
                if (under === ink || !scale || tempGrid.row(scale, lo) <= tempGrid.row(scale, step[0])) { return; }
                var foot = Math.round((tempGrid.row(scale, step[0]) + 1) * gu * 1000) / 1000;
                out += band(top, foot, curve(ink));
                top = foot;
                ink = under;
            });
            return top ? out + band(top, frameH, curve(ink)) : curve(ink);
        }
        function drawAxis() {
            // The watch's hour axis (forecast_grid.c forecast_grid_fill_axis_span, mirrored):
            // each slot's mark at the span's cadence (axisCadence, axisMark), a big tick and
            // the hour digit on a label, a small tick on a tick. Hour = 12 + i (mod 24): 12, 15,
            // 18, 21 over the noon→23:00 window at 24 h, folded to 12, 3, 6, 9 by the 12h axis
            // setting (config.c config_axis_hour: 0 → 12). With no left axis slot 0 (the
            // current hour) keeps its tick but no label, and no label a frame edge would cut is
            // drawn (axisLabelFits).
            if (daysN) { return drawDaysAxis(); }
            var cad = axisCadence(state, env);
            if (watch) { return drawWatchAxis(cad); }
            var out = '', prev = -1;
            for (var i = 0; i < n; i += 1) {
                var hour = (startHour + i) % 24;
                var mark = axisMark(cad, i, hour, prev);
                prev = hour;
                if (mark === MARK_NONE) { continue; }
                var big = mark === MARK_LABEL;
                out += '<line x1="' + tickX(i) + '" y1="' + AXIS_Y + '" x2="' + tickX(i) + '" y2="' + (AXIS_Y + (big ? 4 : 2)) + '" stroke="' + ink.rgba('0.32') + '" stroke-width="0.6"></line>';
                if (!big || (i === 0 && !axisOn)) { continue; }
                var h = hour;
                if (state.axisTimeFormat === '12h') { h = h % 12 || 12; }
                if (axisLabelFits(tickX(i), String(h), 0, FRAME_W)) {
                    out += txt(tickX(i), AXIS_Y + 11, 7.5, '#7C828D', 'middle', 600, String(h));
                }
            }
            return out;
        }
        /**
         * A days graph's axis as the watch draws it (forecast_grid.c forecast_grid_fill_axis_days,
         * days-graph.js mark), in watch pixels in every preview: a big tick (7 px) on each new
         * day's first step and a small one (5 px) every 6 hours between, none on step 0, a pixel
         * wide from the axis row down in the furniture's colours (FUR); under them each whole
         * day's weekday (days-graph.js whole), Gothic 18, in its bold face with Bold values
         * (forecast-axis.js numbersBold: drawn in the watch's font in every preview), centred in
         * its day (days_labels_draw).
         * @returns {string} SVG markup.
         */
        function drawDaysAxis() {
            var u = pxU, ticks = '', labels = '', prevDay = -1;
            var bold = forecastAxis.numbersBold(state, env);
            var top = Math.round(AXIS_Y / u) + DAYS_LABEL_DY;
            for (var i = 0; i < n; i += 1) {
                var at = startHour + i * stepH, day = Math.floor(at / 24);
                var mark = daysGraph.mark(i, at % 24, day !== prevDay);
                prevDay = day;
                if (mark === MARK_NONE) { continue; }
                var big = mark === MARK_LABEL;
                ticks += rect(Math.round(tickX(i) / u) * u, AXIS_Y, u, (big ? 7 : 5) * u, big ? FUR.big : FUR.small);
            }
            var w = Math.round(plotW / u), dayW = daysGraph.dayW(daysSpan.pitch), x0 = Math.round(PX0 / u);
            var named = !(opts && opts.ticksOnly);
            for (var d = 0; named && daysGraph.whole(d, daysSpan.pitch, w) && sample.weekdays[d]; d += 1) {
                labels += WT.inBox(DAYS_LABEL_CH, bold, { x: x0 + d * dayW, y: top, w: dayW }, 'center', ink.fg,
                    sample.weekdays[d]);
            }
            return ticks + (labels ? '<g class="days-labels" transform="scale(' + u + ')">' + labels + '</g>' : '');
        }
        /**
         * The hour axis as the watch draws it, in a screen picture's band (opts.watch): each
         * mark's tick a pixel wide from the axis row down, 6 px on a label and 4 on a tick, in
         * the furniture's colours (FUR), and each label in the watch's Gothic (14, or 18 with
         * emery's larger graph fonts) centred in chart.c's 40 px box under its tick: on the
         * 144 px watches the box 4 rows over the axis row and 3 px left (CHART_LABEL_BOTTOM_DY,
         * CHART_LABEL_NUDGE_X), on emery its ink on the strip's last rows (chart_axis_label),
         * where a label the screen's edge would cut is left out (forecast_span_label_fits).
         * @param {{labelEvery: number, tickEvery: number, byClock: boolean}} cad The cadence.
         * @returns {string} SVG markup.
         */
        function drawWatchAxis(cad) {
            var u = watch.u, ch = watch.large ? 18 : 14, ticks = '', labels = '', prev = -1;
            var row = Math.round(AXIS_Y / u), top = watch.f ? row + 20 - ch : row - 4;
            for (var i = 0; i < n; i += 1) {
                var hour = (startHour + i) % 24;
                var mark = axisMark(cad, i, hour, prev);
                prev = hour;
                if (mark === MARK_NONE) { continue; }
                var big = mark === MARK_LABEL, x = Math.round(tickX(i) / u);
                ticks += rect(x * u, AXIS_Y, u, (big ? 7 : 5) * u, big ? FUR.big : FUR.small);
                if (!big || (i === 0 && !axisOn)) { continue; }
                var label = String(state.axisTimeFormat === '12h' ? (hour % 12 || 12) : hour);
                var w = WT.width(ch, false, label), lx = x - 20 + (watch.f ? 0 : -3) + Math.floor((40 - w) / 2);
                var cw = label.length * (watch.large ? 7 : 6), start = x - 20 + Math.floor((40 - cw) / 2);
                if (watch.f && (start + 1 < 0 || start + cw - 2 > watch.w - 1)) { continue; }
                labels += WT.line(ch, false, lx, top, ink.fg, label);
            }
            return ticks + (labels ? '<g transform="scale(' + u + ')">' + labels + '</g>' : '');
        }
        /**
         * One metric value's y in column/tick i — THE value→y mapping. The
         * bar-aligned marks (skipZero true: a zero-based metric's zero is
         * genuinely "no data" and returns null, mirroring the watch's mark skip),
         * the line vertices and the area fill (skipZero false: a zero lands on the
         * baseline — the fill's contour drops to it over the gaps, like
         * chart_render_area's h = 0, and the line comes down to it next to a
         * reading, lineFor) all share it. Feels rides the
         * shared temperature axis (the joint scale via yT — a temperature has no
         * skippable zero, never a 0..max scale); pressure's piecewise absolute
         * curve draws EVERY reading — a deep low off the visible band is real
         * data clamped to the baseline, never a skippable zero, mirroring
         * forecast-series.pressurePermille's floor-clamp so the preview and
         * the watch don't diverge. A Show: Alert line maps over its band
         * (line-alert.js alertPermille, as the bake does): a sample below the
         * warn level is a gap like a zero, one at the bottom is lifted off it
         * by the bake's 2 ‰ floor (forecast-series.js BAND_FLOOR_PERMILLE).
         * This is the standing (Draw from: Bottom) y; metricY mirrors it for a line
         * that hangs from the top.
         * @param {Object} m METRIC entry.
         * @param {number} i Sample index.
         * @param {boolean} skipZero Null out a zero-based metric's zero.
         * @returns {?number} y, or null to skip the sample.
         */
        function metricYRaw(m, i, skipZero) {
            if (m.tempAxis) { return yT(m.vals[i]); }
            // The skip rule is sampleShown's (the one the layout's scan reads): a sample that
            // ships as byte 0 is a gap, or the baseline under a fill.
            if (!sampleShown(m, i)) { return skipZero ? null : PB; }
            if (m.alert) {
                var apm = lineAlert.alertPermille(state, m.id, [m.vals[i] * m.perUnit], m.alert)[0];
                return PB - Math.max(apm, 2) / 1000 * (PB - MT);
            }
            var pm = m.curve ? pressureCurvePermille(m.vals[i], m.curve) / 1000
                : Math.min(m.vals[i], m.max) / m.max;
            return PB - pm * (PB - MT);
        }
        /**
         * Whether a metric's line hangs from the top (Draw from: Top, draw-from.js
         * metricFromTop: never previewing aplite). Only the five amount metrics have the
         * setting; a temperature-axis curve never hangs. Only a drawn line or marks, or the
         * Main metric's fill, ever asks (stripes shade by level and keep their own
         * Top/Bottom), which is lineEdge's rule.
         * @param {string} metric A metric id.
         * @returns {boolean}
         */
        function hangs(metric) {
            var m = METRIC[metric];
            return Boolean(m) && !m.tempAxis && drawFrom.metricFromTop(state, metric, env);
        }
        /**
         * One metric value's y in column/tick i, as drawn: metricYRaw's, mirrored over
         * the plot box [PTL, PB] for a line that hangs from the top (the watch's mirror
         * over its content rows) — zero then lands on PTL, under a top stripe band or at
         * the plot's top, and full height at PB - (MT - PTL). A Visible values: Alert
         * line's below-warn PB and its 2 ‰ floor flip with it. The skipped sample and
         * the temperature axis are unchanged.
         * @param {Object} m METRIC entry.
         * @param {number} i Sample index.
         * @param {boolean} skipZero Null out a zero-based metric's zero.
         * @returns {?number} y, or null to skip the sample.
         */
        function metricY(m, i, skipZero) {
            var y = metricYRaw(m, i, skipZero);
            if (y === null || m.tempAxis) { return y; }
            return hangs(m.id) ? PTL + PB - y : y;
        }
        // Vertex computation for the main-metric FILL contour (the stroke takes the
        // same vertices run by run in lineFor, skipping two zeros in a row): one
        // point per sample, vertices on the hour ticks, zeros at the baseline.
        // Returns null for an unknown metric or fewer than 2 points (nothing to draw).
        function metricPoints(metric) {
            var m = METRIC[metric];
            if (!m) { return null; }
            var pts = [];
            for (var i = from; i < m.vals.length; i += 1) {
                pts.push([tickX(i), metricY(m, i, false)]);
            }
            return pts.length >= 2 ? pts : null;
        }
        /**
         * The closed area path under a metric's curve — the `d` string both the day fill
         * and the night tint paint. Factored out so the tint re-draws the SAME geometry
         * rather than a second, drifting copy of it.
         * @param {string} metric precip_prob|cloud|wind|gust|uv|pressure|feels|dew
         * @returns {?string} SVG path data, or null when the metric has no curve.
         */
        function areaPathFor(metric) {
            var pts = metricPoints(metric);
            if (!pts) { return null; }
            // The fill closes on its line's zero edge: the plot's top for a hanging line.
            var edge = hangs(metric) ? PTL : PB;
            return linePath(pts) + ' L' + pts[pts.length - 1][0] + ',' + edge + ' L' + pts[0][0] + ',' + edge + ' Z';
        }
        // Whether the main metric draws a filled area at all — the resolver's own fill
        // flag, which is the authoritative gate (feels-like never fills: it rides the
        // temperature axis, so "below the line" has no meaningful zero, and the flag
        // stays false even for a settings blob still carrying a stale `true`). It is
        // resolved for state.secondaryLine, the only metric the preview ever fills.
        var fillsArea = gc.fillOn;
        /**
         * Main metric's area fill only (no stroke) — the resolved fill colour on colour
         * displays, solid as the watch paints it (chart.c chart_render_area: the display has
         * no alpha, so a full area covers the plot; the owner's, 2026-11-10, after a preview
         * drawn at a quarter strength looked far lighter than the watch), a dithered stipple
         * on B&W (mirrors the watch's 1-bit dither of the GColorLightGray fill — not diagonal
         * lines). Drawn separately from lineFor() so the caller can place it beneath the rain
         * bars, matching chart.c's z-order (CHART_LAYER_AREA before CHART_LAYER_BARS in
         * forecast_layer.c) — the bars paint over the fill, not the other way around.
         * @param {string} metric The main metric — state.secondaryLine.
         * @returns {string} SVG markup
         */
        function areaFillFor(metric) {
            if (!fillsArea) { return ''; }
            var area = areaPathFor(metric);
            if (!area) { return ''; }
            return isColor
                ? '<path d="' + area + '" fill="' + mainFill + '"></path>'
                : '<path d="' + area + '" fill="url(#fillhatch)"></path>';
        }
        // Whether the night tint carries the area's hatch, as the resolver decided it: none comes
        // in the night base's own colour, whose dots would draw nothing (line-style.js
        // nightAreaHatch, docs/adr/0003-graph-colour-model.md §7).
        var nightAreaHatched = gc.night.areaHatch !== gc.night.areaBase;
        /**
         * The night fill tint: the same area path re-drawn clipped to the night band, in
         * the resolved night-area base, solid — the watch's night UNDERLAY (chart.c
         * chart_render_hatch), which re-shades the filled area during the night hours and
         * covers the night hatch there. Where nightAreaHatched, the area's hatch over it, in
         * the area's hatch colour (`nha`), as the watch draws it.
         *
         * The gate is that underlay's, from forecast_layer.c: a night band and a filled
         * area to re-shade (`night_on && fill_on`) and colour only (`!theme_is_bw()`,
         * folded into nightPicksApply). Both polarities re-shade — light used to be skipped
         * unless the tint was an explicit pick, until NIGHT_AREA_COLORS grew a light arm
         * tuned on hardware.
         * @returns {string} SVG markup, or '' when nothing is tinted.
         */
        function nightFillTint() {
            if (!nightPicksApply || !fillsArea || !nightXs.length) { return ''; }
            var area = areaPathFor(state.secondaryLine);
            if (!area) { return ''; }
            // areaBase is the metric's hand-tuned night base, or the user's tint verbatim
            // once moved off it (nightAreaColorsFor).
            return '<path d="' + area + '" fill="' + hexColor(gc.night.areaBase) + '" clip-path="url(#nightclip)"></path>'
                + (nightAreaHatched
                    ? '<path d="' + area + '" fill="url(#nha)" clip-path="url(#nightclip)"></path>'
                    : '');
        }
        /**
         * One metric as a line whose vertices sit on the hour ticks. A zero-based
         * metric's zero draws nothing on its own (sampleShown — the wire's byte 0),
         * but the line still comes down to the zero row at a zero next to a reading,
         * the vertex the fill's contour has there (metricY, skipZero false): the
         * stroke is one path per run (chart-curve.js linePaths, chart_runs.h), so two
         * zeros in a row stay a gap, a lone zero between readings is a dip and a lone
         * reading between zeros a peak. A floating metric (pressure, feels, dew) never
         * has a zero here, and would keep a plain gap, its runs' ends straight (the
         * watch's GAP lines). A lone reading no segment reaches would be a small
         * stroke-width square, mirroring chart_render_line's run == 1 arm. Each run is
         * the watch's line through its vertices (rounded corners, straight previewing
         * Pebble Time or the Classic), whose corners cut inside their vertices, so past
         * no zero row either. The fill (if any) is drawn separately by areaFillFor() —
         * see its doc comment for why.
         * @param {string} metric The metric the colour was resolved for.
         * @param {string} color Resolved stroke colour (hex).
         * @param {number} w Stroke width (mainW for 'line', boldW for 'bold').
         * @returns {string} SVG markup
         */
        var lineFor = function (metric, color, w) {
            var m = METRIC[metric];
            if (!m) { return ''; }
            // From the step that holds now on (a days graph's past draws no line), every vertex,
            // a zero's on the zero row.
            var absent = [], pts = [];
            for (var k = from; k < m.vals.length; k += 1) {
                absent.push(!sampleShown(m, k));
                pts.push([tickX(k), metricY(m, k, false)]);
            }
            return chartCurve.linePaths(pts, absent, !(m.tempAxis || m.curve), cornerSize).map(function (part) {
                // A lone reading: no series here reaches one (a zero-based line joins its zeros,
                // a floating one has none), so this arm is pinned through linePaths' tests and
                // the C kernel's (test/c/chart_absent_test.c LINE_RUN_VECTORS).
                return part.lone ? rect(part.lone[0] - w / 2, part.lone[1] - w / 2, w, w, color)
                    : '<path d="' + part.d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '"></path>';
            }).join('');
        };
        /**
         * A metric as bar-aligned squares centred in the hour column (same columns as
         * the rain bars) — the 'dots' style. Skips no-data samples (metricY skipZero).
         * @param {string} metric The metric the colour was resolved for.
         * @param {string} col Resolved mark colour (hex).
         * @returns {string} SVG markup
         */
        var barDotsFor = function (metric, col) {
            var m = METRIC[metric];
            if (!m) { return ''; }
            // Mirrors chart.c's dot cap: achromatic dots (theme foreground or either
            // gray) read heavier than a hue at the same size, so they get the short
            // cap; hued dots keep the tall one. Preview units, not watch px.
            var dh = (isColor && (col === ink.fg || col === '#AAAAAA' || col === '#555555'))
                ? 3 : 4;
            var out = '';
            for (var i = from; i < n - 1; i += 1) {
                var cy = metricY(m, i, true);
                if (cy === null) { continue; }
                out += rect(gapCenter(i) - bw / 2, cy - dh / 2, bw, dh, col);
            }
            return out;
        };
        /**
         * A metric as little x marks centred in the hour column — the 'x' style
         * (chart.c's x arm of chart_draw_bar_marks). Two 1-px diagonals over an odd box.
         * @param {string} metric The metric the colour was resolved for.
         * @param {string} col Resolved mark colour (hex).
         * @returns {string} SVG markup
         */
        var barXFor = function (metric, col) {
            var m = METRIC[metric];
            if (!m) { return ''; }
            var out = '', arm = Math.min(2.4, bw / 2);
            for (var i = from; i < n - 1; i += 1) {
                var cy = metricY(m, i, true);
                if (cy === null) { continue; }
                var cx = gapCenter(i);
                out += '<line x1="' + (cx - arm) + '" y1="' + (cy - arm) + '" x2="' + (cx + arm) + '" y2="' + (cy + arm) + '" stroke="' + col + '" stroke-width="1.1"></line>'
                    + '<line x1="' + (cx - arm) + '" y1="' + (cy + arm) + '" x2="' + (cx + arm) + '" y2="' + (cy - arm) + '" stroke="' + col + '" stroke-width="1.1"></line>';
            }
            return out;
        };
        // --- Stripes: chart.c's chart_render_stripe, mirrored -------------------
        // STRIPE_H / STRIPE_GAP (above) are the watch's FORECAST_STRIPE_H / _GAP,
        // scaled to this plot. The cells' line pattern keys off watch pixel columns:
        // here, as it always drew, 2 preview units a column from x 0 — near the watch's
        // scale (7 px an hour, 8 on emery), not its phase (preview-stripe.js cell).
        var STRIPE_UNIT = 2, STRIPE_ORIGIN = 0;
        /**
         * A metric value's stripe level, 0..4, as the bake picks it (forecast-series.js
         * stripeBytes): the value's place on its line's scale (line-alert.js
         * scalePercent — the Show: Alert band when the line has one), on the metric's
         * own scale (stripe-levels.js), read back from the wire byte the way the
         * watch's chart_stripe_level reads it. Only intensity metrics are ever stripes
         * (line-style.js metricAllowsStripe — styleFor never hands this a feels, dew or
         * pressure stripe).
         * @param {Object} m METRIC entry.
         * @param {number} i Sample index.
         * @returns {number} 0 (draws nothing) .. 4 (full colour).
         */
        function stripeLevel(m, i) {
            var pct = lineAlert.scalePercent(state, m.id, m.vals[i] * (m.perUnit || 1), m.alert);
            return previewStripe.levelOfByte(stripeLevels.metricByte(m.id, pct, Boolean(m.alert)));
        }
        // The cell look itself (tint + lines on colour, dither on B&W) is shared with
        // the radar preview's sky rows: preview-stripe.js, chart_stripe_fill_cell's mirror.
        /**
         * One metric as a stripe of hourly cells: along the plot's top edge, or in the
         * band below its zero line (stacked downward from a 1-unit gap).
         * Colour: the blended ramp. B&W: the theme foreground in one of four dither
         * densities (the `sd1`..`sd4` patterns below), as the watch dithers.
         * @param {string} metric The metric the colour was resolved for.
         * @param {string} color Resolved colour (hex).
         * @param {boolean} top Top edge (else bottom).
         * @param {number} slot 0 for the first stripe on that edge, 1 for the next...
         * @returns {string} SVG markup
         */
        function stripeFor(metric, color, top, slot) {
            var m = METRIC[metric];
            if (!m) { return ''; }
            var off = slot * (STRIPE_H + STRIPE_GAP);
            // Bottom: flush under the zero line — past its 0.7-unit stroke's half.
            var y = top ? PT + off : PB + 0.35 + off;
            var out = '';
            for (var i = 0; i < n - 1; i += 1) {
                var level = stripeLevel(m, i);
                if (!level) { continue; }
                out += previewStripe.cell(isColor, tickX(i), y, pitch, STRIPE_H, color, level,
                    ink.bg, 'sd', STRIPE_UNIT, STRIPE_ORIGIN);
            }
            return out;
        }

        /**
         * One metric line in its selected style — the style dispatch chart.c's
         * chart_render_line does on the watch. Stripes are drawn by the caller (they
         * sit under the bars), so they are not dispatched here.
         * @param {string} metric The metric the colour was resolved for.
         * @param {string} style 'line'|'bold'|'dots'|'x' (lineStyleValue output).
         * @param {string} color Resolved colour (hex).
         * @returns {string} SVG markup
         */
        function seriesFor(metric, style, color) {
            if (isStripe(style)) { return ''; }
            if (style === 'dots') { return barDotsFor(metric, color); }
            if (style === 'x') { return barXFor(metric, color); }
            return lineFor(metric, color, style === 'bold' ? boldW : mainW);
        }

        // The grid lines' geometry in watch pixels (a screen picture's `u` frame units each; one
        // frame unit in the other previews, whose 200-unit frame is emery's 200 px): the plot's
        // columns and its content rows, from its top (under a top stripe band) to its zero row.
        var gu = watch ? watch.u : 1;
        var gridX0 = Math.round(PX0 / gu), gridX1 = Math.round(PX1 / gu);
        /**
         * The preview's temperature scale as temp-grid.js takes one: row(t) = y0 - floor((p t + q)
         * / r), here the row nearest yT(t) (in watch pixels), the curve's own mapping, so the
         * lines stand where the preview's curve says each temperature is.
         * @returns {?{p: number, q: number, r: number, y0: number}} null for a flat range.
         */
        function gridScale() {
            if (!(tmax > tmin)) { return null; }
            var k = (ybot - ytop) / (tmax - tmin) / gu;
            var p = Math.round(k * GRID_SCALE_R);
            if (p <= 0) { return null; }
            return { p: p, q: Math.round(((-ybot / gu) - tmin * k + 0.5) * GRID_SCALE_R), r: GRID_SCALE_R, y0: 0 };
        }
        /**
         * The grid lines of this graph (forecast_layer.c grid_build): over the range its labels
         * print, and the dashed lines past it, in the plot's content rows, their numbers placed
         * while they show, by the ink of the size they print in (gridSmall: Gothic 18 on a 5-day
         * graph). The range and the curve's scale widen as temp_grid.h THE ONE LINE and THE ONE
         * NUMBER say, through temp-grid.js choose, then THE SECOND LINE through chooseSecond, on the
         * preview's own scale: its ends (tmin, tmax) and its margins (ytop, ybot), so the curve, drawn later
         * on yT, keeps its shape. The high and low keep printing the curve's own values (tLabelMin,
         * tLabelMax).
         * @returns {!Array<{t: number, y: number, ink: ?number, dashed: boolean}>} none while it
         *   draws no grid lines.
         */
        function gridLines() {
            if (!gridOn) { return []; }
            var top = Math.round(PTL / gu), base = Math.round(PB / gu);
            var celsius = state.temperatureUnits !== 'f';
            var ink = gridNumbers ? tempGrid.inkH(gridSmall) : 0;
            var own = { ytop: ytop, ybot: ybot, tmin: tmin, tmax: tmax };
            // The curve's own margins in watch rows from the plot's top and its zero row, rounded as
            // a short graph's are (shortMargins).
            var ownRows = { top: Math.round((ytop - PTL) / gu), bottom: Math.round((PB - ybot) / gu) };
            /**
             * One try (temp-grid.js choose and chooseSecond; fitOn and second on the watch): the
             * scale on the margins m from the curve's own ends, widened by THE ONE LINE, or by THE
             * ONE NUMBER with `numbersInk`, or to `wide`'s range for THE SECOND LINE, and its lines,
             * their numbers placed while they show. A margin wider than the curve's own (the
             * numbers') takes its row; the curve's own keeps its pixels.
             * @param {{top: number, bottom: number}} m The margins, watch rows.
             * @param {number} numbersInk The numbers' ink THE ONE NUMBER counts by; 0: THE ONE LINE.
             * @param {{r: {lo: number, hi: number}, low: number, high: number}=} wide THE SECOND
             *   LINE's scale ends and lines' range, in place of THE ONE LINE's.
             * @returns {{set: ?Object, placed: number, ytop: number, ybot: number, tmin: number,
             *   tmax: number, r: {lo: number, hi: number}, low: number, high: number}} The lines
             *   (null without a scale), how many have a number, the scale's margins and ends, and the
             *   lines' range.
             */
            function attempt(m, numbersInk, wide) {
                ytop = m.top > ownRows.top ? PTL + m.top * gu : own.ytop;
                ybot = m.bottom > ownRows.bottom ? PB - m.bottom * gu : own.ybot;
                tmin = wide ? wide.r.lo : own.tmin;
                tmax = wide ? wide.r.hi : own.tmax;
                var w = wide ? { ends: 0, low: wide.low, high: wide.high, set: null, placed: 0 }
                    : tempGrid.widen(gridScale(), top, base, tLabelMin, tLabelMax, celsius, numbersInk);
                var set = w.set, placed = w.placed;   // THE ONE NUMBER's, where a number prints as it is
                if (!set) {
                    if (w.ends) {
                        var flat = !(tmax > tmin);
                        if (w.ends & 1) { tmin = flat ? w.low : Math.min(tmin, w.low); }
                        if (w.ends & 2) { tmax = flat ? w.high : Math.max(tmax, w.high); }
                    }
                    var sc = gridScale();
                    set = sc ? tempGrid.lines(sc, top, base, w.low, w.high, celsius) : null;
                    placed = set && ink ? tempGrid.numbers(set, top, base, ink) : 0;
                }
                return { set: set, placed: placed, ytop: ytop, ybot: ybot, tmin: tmin, tmax: tmax,
                    r: { lo: tmin, hi: tmax }, low: w.low, high: w.high };
            }
            var c = tempGrid.chooseSecond(tempGrid.choose(attempt, ownRows, base - top, ink), attempt, ownRows,
                base - top, ink, function (t) { return t; }, own.tmax - own.tmin);
            ytop = c.ytop;
            ybot = c.ybot;
            tmin = c.tmin;
            tmax = c.tmax;
            return c.set ? c.set.lines : [];
        }
        var grid = gridLines();
        // The high's and low's ink boxes On graph (drawNumbersOnGraph writes them), in watch
        // pixels: the grid lines' numbers give way to them.
        var hiloInk = [];
        /**
         * The grid lines, over the fill and under the rain bars and the curve (forecast_layer.c
         * grid_lines_draw), both light gray (black in the light theme) and anchored to the plot's
         * left edge (temp-grid.js
         * run, temp_grid.h THE LOOK): a dotted one 1 px every 3 px from the edge + 1, a dashed one
         * 3 px on and 3 off from the edge itself, as a dash pattern from the line's first run to
         * the plot's right end, which cuts the last run as the watch does.
         * @returns {string} SVG markup.
         */
        function drawGridLines() {
            return grid.map(function (l) {
                var y = l.y * gu + gu / 2;
                var on = l.dashed ? tempGrid.DASH_ON : 1;
                var off = l.dashed ? tempGrid.DASH_OFF : tempGrid.DOT_EVERY - 1;
                var x = tempGrid.run(l.dashed, gridX0, gridX0, gridX1).x;
                return '<line class="grid-line" x1="' + x * gu + '" y1="' + y + '" x2="' + gridX1 * gu + '" y2="' + y
                    + '" stroke="' + (lightInk ? GRID_COLOR_LIGHT : GRID_COLOR) + '" stroke-width="' + gu
                    + '" stroke-dasharray="' + on * gu + ' '
                    + off * gu + '" shape-rendering="crispEdges"></line>';
            }).join('');
        }
        /**
         * The grid lines' numbers (forecast_layer.c grid_numbers_draw): at the plot's left edge,
         * its right end or both (Grid line values), 2 px in, each left out where it would touch
         * the high's or the low's ink. A screen picture prints them as the watch does, in the high
         * and low's font, Gothic 24 while they show, or Gothic 18 on a 5-day graph (gridCh; bold
         * with Bold values), outlined in the background; the other previews in their own small
         * type, as their high and low.
         * @returns {string} SVG markup.
         */
        function drawGridNumbers() {
            if (!gridNumbers) { return ''; }
            var side = GRID_SIDE[forecastAxis.gridValues(drawnAxis)], out = '';
            var inkH = tempGrid.inkH(gridSmall);
            grid.forEach(function (l) {
                if (l.ink === null) { return; }
                var t = String(l.t);
                var w = watch ? WT.width(gridCh, labelBold, t) : t.length * NUMBER_CHAR_W;
                tempGrid.xs(side, gridX0, gridX1, w).forEach(function (x) {
                    if (tempGrid.givesWay(x, w, l.ink, inkH, hiloInk)) { return; }
                    if (watch) {
                        var top = l.ink - tempGrid.inkTop(gridSmall);
                        out += '<g class="grid-num" transform="scale(' + gu + ')">'
                            + WT.line(gridCh, labelBold, x, top, ink.bg, t, 'stroke="' + ink.bg
                                + '" stroke-width="2" stroke-linejoin="round"')
                            + WT.line(gridCh, labelBold, x, top, ink.fg, t) + '</g>';
                        return;
                    }
                    out += '<g class="grid-num"><text x="' + x + '" y="' + (l.y + 3) + '" font-size="8" fill="' + ink.bg
                        + '" stroke="' + ink.bg + '" stroke-width="2" stroke-linejoin="round" font-family="sans-serif"'
                        + ' font-weight="600" text-anchor="start">' + t + '</text>'
                        + txt(x, l.y + 3, 8, '#AEB4BD', 'start', 600, t) + '</g>';
                });
            });
            return out;
        }

        /**
         * The hi/lo numbers on the graph (left axis, On graph): forecast_numbers.h
         * forecast_numbers_on_graph (via forecast_layer.c draw_axis_numbers), mirrored. The hi
         * number sits under the point it names and the lo number over its own — the
         * temperature curve's highest and lowest sample or, with ax.scale, the highest and
         * lowest of the curve and every drawn feels-like / dew point line (the curve first,
         * then line order: a strictly higher or lower value replaces, so the earliest wins a
         * tie) — centred on it, clear of its line over the number's width (lineReach), held
         * inside the plot's content rows; numbersPart keeps them apart, and equal texts draw
         * one. The outline is an underlay <text> in the background colour stroked 2 units wide
         * (no paint-order: an old WebView ignores it), the watch's 1 px ring in theme_bg.
         * @returns {string} SVG markup.
         */
        function drawNumbersOnGraph() {
            // The candidate series: their samples, their y per sample (null: no point there)
            // and each point's ink edges.
            var cands = [{ vals: temps, x: function (i) { return [tickX(i) - tempW / 2, tickX(i) + tempW / 2]; },
                marks: false, hw: tempW / 2 }];
            if (ax.scale) {
                axisLines.forEach(function (a) {
                    var marks = a.line.style === 'dots' || a.line.style === 'x';
                    var w = a.line.style === 'bold' ? boldW : mainW;
                    // A mark's ink round its y: a dot's half cap (2), an x's arm and stroke (3).
                    cands.push({ vals: a.samples, marks: marks, hw: marks ? 3 : w / 2,
                        x: marks ? function (i) { return [gapCenter(i) - bw / 2, gapCenter(i) + bw / 2]; }
                            : function (i) { return [tickX(i) - w / 2, tickX(i) + w / 2]; } });
                });
            }
            var hi = null, lo = null;
            cands.forEach(function (c) {
                // A mark-style line draws its marks in the hour columns, n - 1 of them.
                c.ys = c.vals.map(function (v, i) {
                    return (v === null || (c.marks && i >= n - 1)) ? null : yT(v);
                });
                for (var i = 0; i < c.vals.length; i += 1) {
                    if (c.ys[i] === null) { continue; }
                    if (!hi || c.vals[i] > hi.v) { hi = { v: c.vals[i], i: i, c: c }; }
                    if (!lo || c.vals[i] < lo.v) { lo = { v: c.vals[i], i: i, c: c }; }
                }
            });
            if (!hi) { return ''; }
            // A short graph on the Pebble Time 2 whose plot has no rows for a number's ink shows
            // none (numbersFit: temp_axis_pad.h SHORT GRAPHS).
            if (watch && watch.f && !previewAxis.numbersFit(Math.round(PTL / watch.u), Math.round(PB / watch.u), labelCh)) {
                return '';
            }
            var area = numbersArea(PX0, PX1, PTL, PB, labelScale);
            // A screen picture's band (opts.watch) prints them as the watch does: the bare number
            // in its label font, its width the glyphs' advances.
            var hiText = tLabelMax + (watch ? '' : '°'), loText = tLabelMin + (watch ? '' : '°');
            var wHi = watch ? WT.width(labelCh, labelBold, hiText) * watch.u : hiText.length * NUMBER_CHAR_W;
            var wLo = watch ? WT.width(labelCh, labelBold, loText) * watch.u : loText.length * NUMBER_CHAR_W;
            var ring = watch ? watch.u : CURVE_INSET_PREV / WATCH_INSET_PX;   // the outline's, one watch px
            /**
             * One number centred on its point, under (the hi one) or over its line.
             * @param {{i: number, c: Object}} p The point (its sample and series).
             * @param {number} w The number's width.
             * @param {boolean} under Under the line, else over it.
             * @returns {{x: number, base: number}} Where.
             */
            function place(p, w, under) {
                var e = p.c.x(p.i), x = numberCentred(e[0], e[1], w, area);
                var reach = lineReach(p.c.ys, p.c.x, p.c.marks, p.c.hw, x - ring, x + w + ring,
                    p.c.ys[p.i], under);
                return { x: x, base: numberClear(reach, under, area, labelScale) };
            }
            var hb = place(hi, wHi, true), lb = place(lo, wLo, false);
            var both = bothNumbers(hiText, loText, hb, wHi, lb, wLo, area, labelScale);
            /**
             * One number, over its outline (the background colour: On graph always draws it).
             * @param {{x: number, base: number}} b Where (place).
             * @param {string} t The text.
             * @returns {string} SVG markup.
             */
            function number(b, t) {
                if (watch) {
                    var u = watch.u, x = Math.round(b.x / u), top = Math.round(b.base / u) - labelCh;
                    // Its ink box, which the grid lines' numbers give way to (forecast_numbers.h:
                    // status_ink_top and status_cap_h of the label font).
                    var cap = Math.floor(labelCh / 2) + 2;
                    hiloInk.push({ x0: x, x1: x + WT.width(labelCh, labelBold, t), inkTop: top + labelCh - cap,
                        inkH: cap });
                    return '<g transform="scale(' + u + ')">'
                        + WT.line(labelCh, labelBold, x, top, ink.bg, t, 'stroke="' + ink.bg
                            + '" stroke-width="2" stroke-linejoin="round"')
                        + WT.line(labelCh, labelBold, x, top, ink.fg, t) + '</g>';
                }
                // The small type's ink, about 6 units over its baseline.
                hiloInk.push({ x0: Math.round(b.x), x1: Math.round(b.x + t.length * NUMBER_CHAR_W),
                    inkTop: Math.round(b.base) - 6, inkH: 6 });
                var under = '<text x="' + b.x + '" y="' + b.base + '" font-size="8" fill="' + ink.bg + '" stroke="' + ink.bg
                    + '" stroke-width="2" stroke-linejoin="round" font-family="sans-serif" font-weight="600" text-anchor="start">'
                    + t + '</text>';
                return under + txt(b.x, b.base, 8, '#AEB4BD', 'start', 600, t);
            }
            return number(hb, hiText) + (both ? number(lb, loText) : '');
        }

        /**
         * A little legend-sized x glyph centred on (cx, cy).
         * @param {number} cx Centre x.
         * @param {number} cy Centre y.
         * @param {string} col Stroke colour (hex).
         * @returns {string} SVG markup
         */
        function legendX(cx, cy, col) {
            var a = 1.8;
            return '<line x1="' + (cx - a) + '" y1="' + (cy - a) + '" x2="' + (cx + a) + '" y2="' + (cy + a) + '" stroke="' + col + '" stroke-width="1.1"></line>'
                + '<line x1="' + (cx - a) + '" y1="' + (cy + a) + '" x2="' + (cx + a) + '" y2="' + (cy - a) + '" stroke="' + col + '" stroke-width="1.1"></line>';
        }
        /**
         * Legend strip below the chart. Lists only the shown series (Temp always; the metric
         * lines that are on; Rain if bars on), each with a glyph in the line's own style, Temp's
         * in each of its colours.
         * Color watch: hued glyph + label, with a 5-band gradient for Rain. B&W: white style
         * glyphs (thick line / thin line / dots / x / outline box).
         *
         * LAYOUT-FIRST: with three metric lines + Rain the entries can outgrow the
         * 200-unit frame, so the legend wraps onto further rows — and the frame
         * height follows the last row. Positions are computed before any markup so
         * the caller can size the background and viewBox from `height`.
         * @returns {{markup: string, height: number}} Legend markup + total frame height.
         */
        function drawLegend() {
            var LABEL = { temp: 'Temp', precip_prob: 'Precip %', cloud: 'Cloud %', wind: 'Wind', gust: 'Gust', uv: 'UV',
                pressure: 'Pressure', feels: 'Feels', dew: 'Dew', rain: 'Rain' };
            // What the graph draws (legend), each glyph at this frame's line widths.
            var entries = graphLegend(state, env, userData, key).map(function (en) {
                return { kind: en.kind === 'bars' ? 'rain' : en.kind, color: en.color, colors: en.colors || [en.color],
                    label: LABEL[en.metric] || '', w: en.metric === 'temp' ? tempW : en.bold ? boldW : mainW };
            });

            // Pass 1 — layout. Same width model the draw pass uses: glyph gw, 3-unit
            // gap, ~4.3 units per label character, 8-unit trailing gap. An entry that
            // would cross the right edge starts the next row (never the first in a
            // row, so an over-long single entry still renders).
            // Under a days graph's weekdays (Gothic 18) a row further down.
            var ROW_H = 10, RIGHT_EDGE = 198, gy0 = AXIS_Y + (daysN ? 18 + DAYS_LIFT : 18);
            var X0 = axisOn ? PX0 : LEGEND_X0_NO_AXIS;
            var x = X0, row = 0, i, en;
            for (i = 0; i < entries.length; i += 1) {
                en = entries[i];
                en.gw = (en.kind === 'rain' && isColor && state.rainBarColor !== 'white')
                    ? P.rainTiers.length * 2.4 + 2 : 14;
                var w = en.gw + 3 + en.label.length * 4.3;
                if (x > X0 && x + w > RIGHT_EDGE) { x = X0; row += 1; }
                en.x = x;
                en.gy = gy0 + row * ROW_H;
                x = en.x + w + 8;
            }

            // Pass 2 — markup, at the computed positions.
            var out = '';
            for (i = 0; i < entries.length; i += 1) {
                en = entries[i];
                var ex = en.x, gy = en.gy;
                if (en.kind === 'line') {
                    out += svg.lineGlyph(ex, ex + 12, gy, en.w, en.colors);
                } else if (en.kind === 'dots') {
                    out += rect(ex + 1, gy - 1.6, 3.2, 3.2, en.color) + rect(ex + 8, gy - 1.6, 3.2, 3.2, en.color);
                } else if (en.kind === 'x') {
                    out += legendX(ex + 2.6, gy, en.color) + legendX(ex + 9.6, gy, en.color);
                } else if (en.kind === 'stripe') {
                    // The ramp itself, weakest to strongest: what the cells mean.
                    for (var sl = 1; sl <= 4; sl += 1) {
                        out += previewStripe.cell(isColor, ex + (sl - 1) * 3, gy - 2, 3, 4,
                            en.color, sl, ink.bg, 'sd', STRIPE_UNIT, STRIPE_ORIGIN);
                    }
                } else if (isColor && state.rainBarColor !== 'white') {
                    for (var k = 0; k < P.rainTiers.length; k += 1) {
                        out += rect(ex + k * 2.4, gy - 3.5, 2.4, 7, P.rainTiers[k].color);
                    }
                } else if (isColor) {
                    // colour + Solid bars: a solid swatch, matching the solid bars (dims to
                    // DarkGray in the light theme, like the bars themselves — see barFg)
                    out += rect(ex, gy - 3.5, 12, 7, barFg);
                } else {
                    // B&W: outline box, matching the outlined silhouette bars
                    out += '<rect x="' + ex + '" y="' + (gy - 3.5) + '" width="12" height="7" fill="none" stroke="' + ink.fg + '" stroke-width="1"></rect>';
                }
                out += txt(ex + en.gw + 3, en.gy + 3, 7.5, '#AEB4BD', 'start', 600, en.label);
            }
            return { markup: out, height: gy0 + row * ROW_H + 6 };
        }

        /**
         * The four B&W stripe dither densities as 2x2 SVG patterns (`sd1`..`sd4`) —
         * chart.c's chart_stripe_dither_on: one pixel in four, a checkerboard, three
         * in four, solid. Only emitted when a B&W render actually draws a stripe.
         * @returns {string} SVG pattern defs, or ''.
         */
        function stripeDitherDefs() {
            var used = false;
            for (var k = 0; k < LINES.length; k += 1) {
                if (LINES[k].on && isStripe(LINES[k].style)) { used = true; }
            }
            if (isColor || !used) { return ''; }
            return previewStripe.ditherDefs(ink.fg, 'sd');
        }

        // The night hatch (nh) is unconditional: its stroke, not its presence, carries the
        // night colour. The night clip and the night area's hatch (nha) exist only with a tint
        // to clip, the B&W stripes' dither (sd) only where a B&W picture draws a stripe.
        var nightTint = nightFillTint();
        // Legend layout runs first: its row count sets the frame height, which the
        // background rect below needs before any chart markup is emitted.
        // opts.bare (the Watchface tab's watch): no legend, the frame ends under the hour labels.
        var bare = Boolean(opts && opts.bare);
        var legend = bare ? { height: watch ? watch.h : AXIS_Y + BARE_FOOT + (daysN ? DAYS_LIFT : 0), markup: '' }
            : drawLegend();
        var frameH = Math.max(legend.height, (opts && opts.minHeight) || 0);
        var e = '';
        e += rect(0, 0, 200, frameH, ink.bg);
        e += '<defs>'
            + hatchPattern('nh', nightHatchStroke)
            // The night area's hatch: the same hatch in the area's own hatch colour, only
            // where the tint draws it (nightAreaHatched).
            + (nightTint && nightAreaHatched ? hatchPattern('nha', hexColor(gc.night.areaHatch)) : '')
            + stripeDitherDefs()
            + '<pattern id="fillhatch" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="' + ink.rgba('0.55') + '" shape-rendering="crispEdges"></rect><rect x="1" y="1" width="1" height="1" fill="' + ink.rgba('0.55') + '" shape-rendering="crispEdges"></rect></pattern>'
            + (nightTint
                ? '<clipPath id="nightclip">' + nightXs.map(function (x) {
                    return '<rect x="' + x[0] + '" y="' + PTL + '" width="' + (x[1] - x[0]) + '" height="' + (PB - PTL) + '"></rect>';
                }).join('') + '</clipPath>'
                : '')
            + '</defs>';
        e += drawNightShading();
        if (!watch) {
            e += '<line x1="' + PX0 + '" y1="' + PB + '" x2="' + PX1 + '" y2="' + PB + '" stroke="' + ink.rgba('0.20') + '" stroke-width="0.7"></line>';
        }
        // Z-order matches forecast_layer.c: AREA fill, then BARS, then the LINE strokes —
        // so the bars paint over the (possibly dithered) area fill, and the lines paint over
        // the bars, all but the Main metric's line without its fill (mainBehind, below). See
        // areaFillFor()'s doc comment.
        e += areaFillFor(state.secondaryLine);
        // The night tint sits on top of the day fill and under the bars — the watch's
        // night-area underlay, which re-shades the filled area during the night hours.
        e += nightTint;
        // The day line crosses the fill and its tint, behind the bars and lines.
        e += drawDayLine();
        // The grid lines, over the fill and the night shading, under the rain bars, the metric
        // lines and the curve (forecast_layer.c grid_lines_draw: the owner wants the rain bars
        // over them).
        e += drawGridLines();
        // Stripes: in their own band above the plot (top), over the night shading that
        // runs up through it — each cell that draws covers it — or in their own band
        // below the zero line (bottom) — forecast_layer.c's CHART_LAYER_STRIPE slots.
        // Stacked per edge in line order.
        var stripeSlots = { top: 0, bottom: 0 };
        for (var si = 0; si < LINES.length; si += 1) {
            if (LINES[si].drawn && isStripe(LINES[si].style)) {
                var sTop = LINES[si].style === 'stripeTop';
                e += stripeFor(LINES[si].metric, LINES[si].color, sTop,
                    stripeSlots[sTop ? 'top' : 'bottom']++);
            }
        }
        // The Main metric's line without its fill draws behind the rain bars, so the bars read
        // over it (forecast_layer.c line_behind; the owner, 2026-12-12). Drawn as marks, or over
        // its fill, it draws over the bars with the other lines, below.
        var mainLine = LINES[0];
        var mainBehind = mainLine.on && !fillsArea && lineStyle.isSolidValue(mainLine.style);
        if (mainBehind) {
            e += seriesFor(mainLine.metric, mainLine.style, mainLine.color);
        }
        if (state.barSource === 'rain') {
            // White (or theme-flipped) when the setting says so OR effectively-B&W. The watch
            // draws every one of these bars with chart.c's bar outline: B&W as a theme_bg()-filled
            // silhouette, colour-light as the palette/Solid interior with the theme_fg()
            // silhouette over it (barEdge), colour-dark with no outline, in its halo alone (a watch
            // pixel of the background round each bar: rainBars' ring).
            var rainWhite = state.rainBarColor === 'white' || !isColor;
            // Bars from: Top hangs them from the plot's top (PTL: under a top stripe band),
            // the way the watch anchors them under its content's top row.
            var barsTop = drawFrom.barsFromTop(state, 'rain', env);
            for (var i = from; i < n - 1; i += 1) {
                e += rainBars(rain[i], gapCenter(i) - bw / 2, bw, barsTop ? PTL : PB, plotH, rainWhite,
                    P.rainTiers, !isColor, barFg, ink.bg, barEdge, barsTop, pxU);
            }
        }
        for (var li = mainBehind ? 1 : 0; li < LINES.length; li += 1) {
            if (LINES[li].on) {
                e += seriesFor(LINES[li].metric, LINES[li].style, LINES[li].color);
            }
        }
        e += drawTempCurve();
        // On axis the watch clears the label strip after everything the plot drew
        // (forecast_layer.c draw_left_axis: the strip filled with the background down to the hour
        // axis), so nothing of the plot, the curve's round cap included, shows left of the axis
        // line; the frame and the labels come after.
        if (axisOn) {
            e += '<rect class="axis-strip" x="0" y="0" width="' + PX0 + '" height="' + PB + '" fill="' + ink.bg
                + '"></rect>';
        }
        if (watch) {
            // The plot's frame over the curve (forecast_layer.c CHART_LAYER_FRAME): its zero
            // row and, with the left axis on, its left edge, a watch pixel wide.
            e += rect(PX0, PB, PX1 - PX0, watch.u, FUR.line);
            if (axisOn) { e += rect(PX0, 0, watch.u, PB, FUR.line); }
        }
        // No status chrome (location / sunset / current-temp pill): the preview doesn't model it.
        // Hi/lo labels are the ACTUAL temperature range (TEMP_MIN/TEMP_MAX on the
        // wire), never the joint band the phone encodes on — the watch prints them as
        // text (forecast_layer.c text_labels_refresh) and a low the air never reached
        // would be a lie. Its curve fills the margins unless a feels-like or dew point line
        // reaches past it (yT). The one exception is emery's left axis option 'Include
        // feels-like & dew point' (ax.scale): then they name the scale's ends, which the
        // bake puts in TEMP_MIN/TEMP_MAX.
        // Where they go is the left axis option (ax.numbers): on the axis (today), on
        // the graph (drawNumbersOnGraph) or nowhere.
        // On axis: where there is space each label's ink sits level with the curve's extreme
        // it names (alignLabels; never previewing aplite, whose labels are frozen). Today's
        // reach gates the lo label always and the hi label only without a top stripe band:
        // under one the watch's plain rule applies (see alignLabels).
        if (axisOn && watch) {
            // As the watch draws them (forecast_layer.c draw_left_axis): the bare numbers in the
            // label font, right-aligned in the strip, the hi one's box 3 rows over the band (on
            // emery its ink on row 7 whatever the font), the lo one's 2 rows over the zero row,
            // each moved in to its curve's extreme where there is room (temp_labels_align). On
            // emery the lo one is left out where its ink would touch the hi one's (loLabelShown:
            // temp_axis_pad.h SHORT GRAPHS).
            var u = watch.u, hiTop = watch.f ? 7 - (labelCh / 2 - 2) : -3;
            var loTop = Math.round(PB / u) - labelCh - 2;
            var bases = stylesFrozen ? { hi: (hiTop + labelCh) * u, lo: (loTop + labelCh) * u }
                : alignLabels((hiTop + labelCh) * u, (loTop + labelCh) * u, yT(tLabelMax), yT(tLabelMin),
                    topBand ? -Infinity : MT + curveInsetPrev, PB - curveInsetPrev, labelScale);
            var hiBox = Math.round(bases.hi / u) - labelCh, loBox = Math.round(bases.lo / u) - labelCh;
            e += '<g transform="scale(' + u + ')">'
                + WT.inBox(labelCh, labelBold, { x: watch.pad, y: hiBox, w: stripW }, 'right', ink.fg, String(tLabelMax))
                + (!watch.f || previewAxis.loLabelShown(hiBox, loBox, labelCh)
                    ? WT.inBox(labelCh, labelBold, { x: watch.pad, y: loBox, w: stripW }, 'right', ink.fg, String(tLabelMin))
                    : '')
                + '</g>';
        } else if (axisOn) {
            var labels = stylesFrozen ? { hi: PT + 11, lo: PB - 1 }
                : alignLabels(PT + 11, PB - 1, yT(tLabelMax), yT(tLabelMin),
                    topBand ? -Infinity : MT + curveInsetPrev, PB - curveInsetPrev);
            e += txt(3, labels.hi, 8, '#AEB4BD', 'start', 600, tLabelMax + '°') + txt(3, labels.lo, 8, '#AEB4BD', 'start', 600, tLabelMin + '°');
        } else if (ax.numbers === forecastAxis.GRAPH) {
            e += drawNumbersOnGraph();
        }
        // The grid lines' numbers, with the high and low, giving way to them.
        e += drawGridNumbers();
        e += drawAxis();
        e += legend.markup;
        return svgFrame(e, frameH, { bleed: !(opts && opts.bleed === false) });
    }

    PConf.blocks.register('forecastPreview', forecastPreview);
    // The Temperature colors dialog's: the same graph on weather that shows every colour picked there.
    PConf.blocks.register('temperaturePreview', function (state, env, userData, opts) {
        var weather = frostToHeat(weatherOf(state, env, opts), state && state.temperatureUnits);
        return forecastPreview(state, env, userData, Object.assign({}, opts, { sample: weather }));
    });

    var api = {
        forecastPreview: forecastPreview,
        legend: graphLegend,
        // The noon scenario in a unit: the tests that place marks on its shape pass it as the
        // sample on emery too, whose span draws its own hours without one (spanSample).
        noonSample: noonIn,
        PX0_AXIS: PX0_AXIS,
        PX0_NO_AXIS: PX0_NO_AXIS,
        alertSamples: alertSamples,
        pressureCurves: PRESSURE_CURVES
    };
    // Dual-context export: the setup wizard calls forecastPreview with its options directly
    // (window.PreviewForecast), not through the block registry's three-argument contract.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PreviewForecast = api;
    }
})();
