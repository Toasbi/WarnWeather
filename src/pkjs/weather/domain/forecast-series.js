var rainTier = require('../../forecast-graphs/domain/rain-tier');
var lineStyle = require('../../forecast-graphs/domain/line-style.js');   // LINE_COLORS/FILL_COLORS + the resolved line styling
var platforms = require('../../config-ui/lib/platform.js');   // computeEnv, isLineStylePlatform
var statusCatalog = require('../../status-bars/domain/status-line-catalog.js');
// alertOn — whether a metric's alert is placed on a status bar (On demand), which the
// fetch gates below add to what the slots and lines ask for.
var statusThresholds = require('../../alerts/domain/status-thresholds.js');
var pressurePlausibility = require('./pressure-plausibility.js');
// A wind, gust or UV line's Show: Alert: its band and which samples reach warn.
var lineAlert = require('../../alerts/domain/line-alert.js');
// A line drawn as a stripe: each hour's level on the metric's own scale.
var stripeLevels = require('../../forecast-graphs/domain/stripe-levels.js');
// The forecast's left axis options (emery): whether TEMP_MIN/TEMP_MAX name the scale.
var forecastAxis = require('../../forecast-graphs/domain/forecast-axis.js');
// Graph styles (emery): the settings the bake reads while screens show several styles.
var graphStyleWire = require('../../forecast-graphs/domain/graph-style-wire.js');
// Whether the watch draws a reading only some screens draw (UV among them), and whether a slot
// or a placed alert shows a metric: the one rule the fetch and the settings page share.
var drawnReadings = require('./drawn-readings.js');
// Today's high and low's code (TEMP_RANGE), which keeps a day record like the day-max kinds.
var dayPeaks = require('./day-peaks.js');

/**
 * Quantize a permille value (0..1000) to a 0..250 byte for the wire.
 * @param {number} pm Permille value.
 * @returns {number} Byte 0..250.
 */
function permilleToByte(pm) {
    var b = Math.round(pm / 4);
    if (b < 0) { b = 0; }
    if (b > 250) { b = 250; }
    return b;
}

/**
 * The lowest and highest value of a series, a value that is no finite number skipped.
 * @param {Array} values The series.
 * @returns {?{min: number, max: number}} null when it holds no finite number.
 */
function rangeOf(values) {
    var min = Infinity, max = -Infinity, i, v;
    for (i = 0; i < values.length; i += 1) {
        v = values[i];
        if (typeof v !== 'number' || !isFinite(v)) { continue; }
        if (v < min) { min = v; }
        if (v > max) { max = v; }
    }
    return isFinite(min) ? { min: min, max: max } : null;
}

/**
 * THE TEMPERATURE AXIS: the one value space the air's curve and the feels-like and dew point lines
 * are drawn in, worked out once from the air's temperatures as exact as the provider gave them
 * (applyForecastSeries). The coolest hour lands on its rounded value (min) and the warmest on its own
 * (max), the whole degrees TEMP_MIN and TEMP_MAX name, and every temperature between them as far
 * along as its exact value lies: the curves keep the shape the forecast has between whole degrees
 * (rounded, a narrow day's hours share a handful of rows: steps where the temperature glides), while
 * the air's lowest and highest byte still name the labels' whole degrees, as the watch's grid lines
 * and numbers read them (temp_grid.h). A feels-like or dew point value the air never reaches keeps
 * its distance in degrees from the end it passes, as the watch's numbers read it back
 * (temp_axis_pad.h temp_axis_byte_temp): stretched as the air between its ends is, a narrow day
 * would move it by degrees. A flat air series sits on its whole degree.
 * @param {Array} exact The air, °F, unrounded; a value that is no finite number is skipped.
 * @returns {?{min: number, max: number, at: function(*): *}} The air's whole-degree ends, and where a
 *   °F value lies on the axis (a value that is no finite number as it is); null when the air holds no
 *   finite number.
 */
function tempAxisOf(exact) {
    var range = rangeOf(exact);
    if (!range) { return null; }
    var lo = range.min, hi = range.max, min = Math.round(lo), max = Math.round(hi);
    return {
        min: min,
        max: max,
        at: function (t) {
            if (typeof t !== 'number' || !isFinite(t)) { return t; }
            if (t <= lo) { return min + (t - lo); }
            if (t >= hi) { return max + (t - hi); }
            // (t - lo) / (hi - lo) runs from 0 to 1 between the ends, which land on whole degrees.
            return min + (max - min) * ((t - lo) / (hi - lo));
        }
    };
}

/**
 * Scale a temperature series to 0..250 bytes across its own min..max — or, when a
 * band is supplied, across the union of that band and the series — and report the
 * band actually used (for the watch's hi/lo labels). Callers without a band get
 * today's behaviour unchanged; the band arm exists for the joint temp∪feels axis
 * (see applyForecastSeries).
 * @param {number[]} temps Temperatures, °F, on the temperature axis (tempAxisOf).
 * @param {{min: number, max: number}} [band] Optional wider scaling band.
 * @returns {{bytes: number[], min: number, max: number}} Scaled bytes + used range.
 */
function tempTrendToBytes(temps, band) {
    var own = rangeOf(temps), i;
    if (!own) { return { bytes: [], min: 0, max: 0 }; }
    var min = own.min, max = own.max;
    if (band) {
        if (band.min < min) { min = band.min; }
        if (band.max > max) { max = band.max; }
    }
    var span = max - min;
    var bytes = [];
    for (i = 0; i < temps.length; i += 1) {
        if (span === 0) { bytes.push(125); continue; }
        var b = Math.round((temps[i] - min) * 250 / span);
        if (b < 0) { b = 0; }
        if (b > 250) { b = 250; }
        bytes.push(b);
    }
    return { bytes: bytes, min: min, max: max };
}

// windScale → km/h ceiling at the top of the graph (wind and gust share it, so a gust
// line always reads as >= the wind line), and the UV full scale (raw uv values are
// tenths, UV×10; UV 11.0 = 110 tenths maps to the graph top). Both live in
// line-alert.js, whose Show: Alert bands top out at the higher of them and the danger
// level; re-exported below for the settings page's wind scale hints.
var WIND_SCALE_KMH = lineAlert.WIND_SCALE_KMH;
// Sea-level pressure curve mapped to graph height, selected by the pressureScale
// setting: FIXED and ABSOLUTE (the same reading always lands on the same row — a
// self-centring band was tried and rejected: with no printed axis the absolute level
// became unreadable), but PIECEWISE like the rain-bar tiers so nothing ever clamps.
// Each curve is [hPa, permille] breakpoints: the normal-weather core gets 70% of the
// plot height at full resolution, and the deep-low / high shoulders compress the
// remaining 940..1060 hPa into the outer 30% — a storm still dives visibly, just not
// in the core's proportion. Always MSL — station pressure falls ~12 hPa per 100 m
// and the plausibility gate below would reject it at altitude anyway.
var PRESSURE_SCALE_CURVE_HPA = {
    low:  [[940, 0], [1010, 150], [1020, 850], [1060, 1000]],   // Narrow — core 1010..1020
    mid:  [[940, 0], [1005, 150], [1025, 850], [1060, 1000]],   // Mid    — core 1005..1025 (default)
    high: [[940, 0], [995, 200], [1035, 900], [1060, 1000]]     // Wide   — core 995..1035
};

/**
 * Piecewise-linear interpolation over [x, y] breakpoints, clamped at both ends.
 * @param {number} v Input value.
 * @param {Array.<Array.<number>>} pts Breakpoints, ascending in x.
 * @returns {number} Interpolated y, rounded to an integer.
 */
function curvePermille(v, pts) {
    if (v <= pts[0][0]) { return pts[0][1]; }
    for (var i = 1; i < pts.length; i += 1) {
        if (v <= pts[i][0]) {
            var x0 = pts[i - 1][0], y0 = pts[i - 1][1];
            return Math.round(y0 + (v - x0) * (pts[i][1] - y0) / (pts[i][0] - x0));
        }
    }
    return pts[pts.length - 1][1];
}
// Plausibility window for one sea-level reading -- shared with status-lines.js via
// weather/domain/pressure-plausibility.js (see that file's header for why it lives there
// instead of being exported from here). 0 hPa is physically impossible but is
// exactly what an absent value coerces to, and it would otherwise draw a spike to
// the graph floor -- or, in the status slot, print as a bogus "0hPa" reading.
var isPlausiblePressure = pressurePlausibility.isPlausiblePressure;

// Smallest permille value that survives permilleToByte's /4-and-round quantization
// to a non-zero byte (round(2/4) === 1; round(1/4) === 0).
var BAND_FLOOR_PERMILLE = 2;

// WIRE INVARIANT — byte 0 is a sentinel, not a value.
//
// chart.c's mark renderer skips any sample at or below the layer's floor
// ("if (l->values[i] <= l->lo) continue;", chart_draw_bar_marks) because a mark
// sitting on the x-axis "reads as data where there is none", and the solid stroke
// honors the same reading on the metric lines (their layers set zero_absent, so
// the polyline breaks into runs across byte-0 stretches instead of hugging the
// baseline; a ZERO-BASED metric's line still comes down to the zero row at a byte 0
// next to a reading, a floating one's — below — keeps a plain gap, chart_runs.h).
// With lo = 0 that makes wire byte 0 mean ABSENT in every style, so a
// metric may only emit it where zero genuinely means "nothing".
//
// That splits the metrics in two:
//
//   ZERO-BASED  (precip_prob, cloud, wind, gust, uv) — scaled 0..max against a fixed
//     ceiling. A zero is a real, meaningful zero (no rain, no wind), and skipping
//     its dot is the DESIRED rendering. These must NOT be floored.
//
//   BAND-SCALED (pressure, feels, dew) — scaled against a band whose floor is just the
//     lowest value on the plot, not a physical zero. Their minimum sample is a real
//     reading that has to render, so it must be floated off byte 0.
//
//   A wind, gust or UV line drawn Show: Alert (line-alert.js) is band-scaled too: its
//     floor is the warn level, a reading there is real and has to render, and every
//     sample below it is null, so byte 0 means exactly "below your warn level".
//
// Both go through metricBytes() below, which is the ONLY place a permille series
// becomes wire bytes. Adding a metric here rather than hand-clamping inside its
// own permille function is what stops this from recurring — see the
// "no band-scaled metric ever emits wire byte 0" test.
//
// A line DRAWN AS A STRIPE skips the permille: stripeBytes() sends each hour as one of
// the five level bytes (stripe-levels.js), picked on the metric's own scale, and byte 0
// still means "nothing" there (no reading, nothing of the metric, below the warn level).
var BAND_SCALED_METRICS = ['pressure'].concat(lineStyle.TEMP_AXIS_METRIC_IDS);

/**
 * Whether a metric is scaled against a value band (floor = lowest reading) rather
 * than a physical zero. See BAND_SCALED_METRICS.
 * @param {string} metric Metric code.
 * @returns {boolean} True for band-scaled metrics.
 */
function isBandScaledMetric(metric) {
    return BAND_SCALED_METRICS.indexOf(metric) !== -1;
}

/**
 * The single permille -> wire-bytes conversion for a metric line. Applies the
 * byte-0 floor for band-scaled metrics and leaves zero-based metrics alone, so the
 * wire invariant above holds for every metric by construction. A null permille is
 * an hour with no reading (a dew-point feed gap), or one below the warn level on an
 * Show: Alert line: it ships as byte 0, which the watch draws as nothing, in every
 * metric.
 * @param {string} metric Metric code.
 * @param {Array.<(number|null)>|null} permille Permille series, or null for an unknown metric.
 * @param {boolean} [alertOnly] The line is drawn Show: Alert (band-scaled from the warn level).
 * @returns {number[]} Wire bytes (0..250).
 */
function metricBytes(metric, permille, alertOnly) {
    if (!permille) { return []; }
    var floorPm = (isBandScaledMetric(metric) || alertOnly) ? BAND_FLOOR_PERMILLE : 0;
    return permille.map(function (pm) {
        if (pm === null) { return 0; }
        return permilleToByte(pm < floorPm ? floorPm : pm);
    });
}

// An amount metric (every stripe metric, line-style.js STRIPE_METRIC_IDS) -> its raw
// series in buildForecastSeries' input: the one map metricPermille and stripeBytes both
// read the samples through.
var AMOUNT_SERIES = { precip_prob: 'precips', cloud: 'clouds', wind: 'winds', gust: 'gusts', uv: 'uvs' };

/**
 * A line drawn as a stripe, as wire bytes: each hour's level on the metric's own scale
 * (stripe-levels.js), sent as the byte the watch reads back as exactly that level. The
 * percentage comes straight from the reading, unrounded (line-alert.js scalePercent: rain
 * chance and cloud cover as they are; wind, gusts and UV on their line's scale, or on the
 * Show: Alert band when the line has one), so it is rounded once, by the scale. An hour
 * below the warn level on a Show: Alert line is byte 0, nothing, as on every style. An
 * absent series is [] (line off, as metricPermille degrades).
 * @param {string} metric A stripe metric (stripe-levels.js scaleOf).
 * @param {Object} raw Raw provider series (buildForecastSeries' input).
 * @param {Object} settings Clay settings (windScale, windUnits, the Alert levels).
 * @param {?{bottom: number, top: number}} band The line's Show: Alert band, or null.
 * @returns {number[]} Wire bytes, each one of stripe-levels.js LEVEL_BYTES.
 */
function stripeBytes(metric, raw, settings, band) {
    return (raw[AMOUNT_SERIES[metric]] || []).map(function (v) {
        return stripeLevels.metricByte(metric, lineAlert.scalePercent(settings, metric, v, band),
            Boolean(band));
    });
}

/**
 * Scale a km/h-style series to permille (0..1000) against a ceiling, clamped to the top.
 * @param {number[]} arr Per-hour values.
 * @param {number} max Value mapped to permille 1000.
 * @returns {number[]} Permille values, each clamped to 0..1000.
 */
function scaleToPermille(arr, max) {
    return (arr || []).map(function(v) {
        var permille = Math.round((Number(v) || 0) / max * 1000);
        if (permille < 0) { permille = 0; }
        if (permille > 1000) { permille = 1000; }
        return permille;
    });
}

/**
 * Permille series for the pressure metric, or [] when the data is unusable. Validates
 * the WHOLE series before scaling: a single implausible entry rejects everything rather
 * than being interpolated away, which keeps the rule simple and never invents data. An
 * empty result renders as line-off — the same graceful degrade an absent series gets.
 * A reading at or below the band floor is real data, not "no data": pressure is in
 * BAND_SCALED_METRICS, so metricBytes() floats it off wire byte 0 on the way out.
 * (This used to be clamped here by hand; the shared gate covers feels-like too.)
 * @param {Array.<number>} arr Per-hour sea-level pressure in hPa.
 * @param {string} scale pressureScale setting: low|mid|high.
 * @returns {number[]} Permille series, or [] when any entry is implausible.
 */
function pressurePermille(arr, scale) {
    if (!arr || !arr.length) { return []; }
    var v;
    for (var i = 0; i < arr.length; i += 1) {
        v = Number(arr[i]);
        if (!isPlausiblePressure(v)) {
            // Diagnostic only -- the whole-series rejection rule above is intentional
            // and must not change; this just makes an otherwise-silent blank line
            // debuggable (provider zero-fill for an unreported station hour is the
            // common cause).
            console.log('[pressure] series rejected: implausible value ' + v + ' at hour ' + i);
            return [];
        }
    }
    var curve = PRESSURE_SCALE_CURVE_HPA[scale] || PRESSURE_SCALE_CURVE_HPA.mid;
    return arr.map(function(reading) {
        return curvePermille(Number(reading), curve);
    });
}

/**
 * Whether a temperature-axis line (feels, dew) is the effective metric of a
 * forecast line this watch actually DRAWS. Every line carries its own curve-inset
 * byte (clay-payload.js' CLAY_CURVE_INSET_UINT8), so any of them can share the
 * temperature axis: the Main and Second metric lines (secondaryLine/thirdLine) on
 * every non-aplite watch, the Third and Fourth metric lines (fourthLine/fifthLine)
 * only where the watch compiles them (platform.isLineStylePlatform — the same gate
 * applyForecastSeries puts on their wire keys). line-style.js firstDrawnLine walks
 * them by effectiveLineMetric: an off line, or one repeating an earlier line's pick,
 * draws nothing and so widens nothing.
 *
 * Never on aplite: such a curve only lines up with the temp curve when both share
 * a band AND a pixel inset, and aplite compiles the configurable inset out (no
 * WW_CURVE_INSET — its insets are frozen at 7/0/0 and clay-payload.js never sends
 * it CLAY_CURVE_INSET_UINT8), so the line would map full-height against a 7 px-inset
 * temp curve squashed into the joint band. The settings page never offers these
 * there, but a stored blob can still carry one (picked on a colour watch paired to
 * the same phone), so this is the bake-time gate — the line degrades to off and the
 * temps keep their own band. Gates on exactly 'aplite': an unknown platform (no
 * watchInfo) stays capable, as in computeEnv and clay-payload.js.
 * @param {Object} settings Clay settings.
 * @param {Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @param {string} metric 'feels' | 'dew'.
 * @returns {boolean} True when the line is selected and the watch can draw it.
 */
function tempAxisLineDrawn(settings, watchInfo, metric) {
    var platform = watchInfo && watchInfo.platform ? watchInfo.platform : '';
    if (platform === 'aplite') { return false; }
    return lineStyle.firstDrawnLine(settings, platforms.isLineStylePlatform(platform),
        function (m) { return m === metric; }) !== null;
}

// Where each temperature-axis metric's series rides: its transient payload key
// (getPayload, already cut to the graph's window) and its key in
// buildForecastSeries' raw input. `atMostTemp`: the metric can never exceed the
// air temperature, so each hour is capped at that hour's temp, both on the axis --
// dew point comes on Open-Meteo from a different model than the temps, so in
// saturated air it would draw above the temp curve.
var TEMP_AXIS_SERIES = {
    feels: { payload: 'FEELS_TREND', raw: 'feels' },
    dew: { payload: 'DEW_TREND', raw: 'dews', atMostTemp: true }
};

/**
 * Widen a temperature band to also cover a temperature-axis series (feels, dew).
 * Idempotent: feeding back an already-joint band returns it unchanged. Hours with
 * no reading (null) are skipped.
 * @param {number} tempMin Band floor (°F).
 * @param {number} tempMax Band ceiling (°F).
 * @param {Array.<(number|null)>} series Feels-like or dew-point series (°F).
 * @returns {{min: number, max: number}} Joint band.
 */
function jointTempAxisBand(tempMin, tempMax, series) {
    var range = rangeOf(series), min = tempMin, max = tempMax;
    if (range) {
        min = Math.min(min, range.min);
        max = Math.max(max, range.max);
    }
    // Whole degrees, widening outward: a fractional edge (an exact feels-like or dew
    // point) must still cover every series after truncation.
    return { min: Math.floor(min), max: Math.ceil(max) };
}

/**
 * Permille series for a temperature-axis metric (feels, dew), mapped against the
 * shared temperature axis: the joint band of the temperature and every drawn
 * temperature-axis series (applyForecastSeries has already built it, so all the
 * curves share one value space and the gaps between them are real; the watch fits
 * that space so the lowest and highest of all the curves fill its margins,
 * temp_axis_pad.h).
 * No band (a direct buildForecastSeries caller) → the series scales against
 * its own min/max. Empty/absent series → [] (line off, same graceful degrade as the
 * other metrics); an hour with no reading → null (metricBytes ships it as absent).
 * @param {Array.<(number|null)>} series Feels-like or dew-point series (°F).
 * @param {{min: number, max: number}|null} band Temperature axis band, or null.
 * @returns {Array.<(number|null)>} Permille series.
 */
function tempAxisPermille(series, band) {
    var own = jointTempAxisBand(Infinity, -Infinity, series || []);
    if (!isFinite(own.min)) { return []; }   // empty, or no hour sourced: line off
    var joint = band ? jointTempAxisBand(band.min, band.max, series) : own;
    var span = joint.max - joint.min;
    return series.map(function (v) {
        if (typeof v !== 'number' || !isFinite(v)) { return null; }
        // A flat joint band sits mid-plot, mirroring tempTrendToBytes' byte 125.
        if (span === 0) { return 500; }
        return Math.min(1000, Math.max(0, Math.round((v - joint.min) / span * 1000)));
    });
}

/**
 * Permille (0..1000) series for one metric. Unknown metric → null. An absent/empty
 * raw series yields [] so the line renders as off (graceful degrade). A wind, gust or
 * UV line drawn Show: Alert maps over its band instead (line-alert.js alertPermille):
 * null below the warn level, the band's bottom at 0.
 * @param {string} metric One of precip_prob|cloud|wind|gust|uv|pressure|feels|dew.
 * @param {Object} raw Raw provider series (feels and dew also read raw.tempBand).
 * @param {Object} settings Clay settings (windScale).
 * @param {?{bottom: number, top: number}} [band] The line's Show: Alert band, or null.
 * @returns {Array.<(number|null)>|null} Permille series, or null for an unknown metric.
 */
function metricPermille(metric, raw, settings, band) {
    // An amount metric's samples (AMOUNT_SERIES, the map stripeBytes reads too).
    var values = Object.prototype.hasOwnProperty.call(AMOUNT_SERIES, metric)
        ? raw[AMOUNT_SERIES[metric]] : null;
    if (metric === 'precip_prob') {
        return (values || []).map(function(p) { return p * 10; }); // %→permille
    }
    if (metric === 'cloud') {
        return scaleToPermille(values, 100);   // cloud cover %, clamped 0..100
    }
    if (metric === 'wind' || metric === 'gust' || metric === 'uv') {
        // km/h for wind and gusts against the Wind graph scale, UV tenths against UV 11.
        if (band) { return lineAlert.alertPermille(settings, metric, values, band); }
        return scaleToPermille(values, lineAlert.scaleTop(settings, metric));
    }
    if (metric === 'pressure') {
        return pressurePermille(raw.pressures, settings.pressureScale);
    }
    if (lineStyle.isTempAxisMetric(metric)) {
        return tempAxisPermille(raw[TEMP_AXIS_SERIES[metric].raw], raw.tempBand);
    }
    return null;
}

/**
 * One forecast row's wire bytes: [] for no metric, level bytes for a stripe
 * (stripeBytes), else the metric's permille series as bytes (metricBytes), each over
 * the row's Show: Alert band when its metric has one and the row draws it Show: Alert.
 * @param {?string} metric The row's metric, or null when it draws nothing.
 * @param {boolean} stripe Whether the row is drawn as a stripe.
 * @param {Object} raw Raw provider series (buildForecastSeries' input).
 * @param {Object} settings Clay settings.
 * @param {Object<string, {bottom: number, top: number}>} bands The Show: Alert lines' bands.
 * @param {boolean} [all] The row draws its metric with all its values, whatever its band: a
 *   graph style's row (graphStyleSlots) whose alert flag is off.
 * @returns {number[]} Wire bytes.
 */
function rowBytes(metric, stripe, raw, settings, bands, all) {
    if (!metric) { return []; }
    var band = !all && Object.prototype.hasOwnProperty.call(bands, metric) ? bands[metric] : null;
    if (stripe) { return stripeBytes(metric, raw, settings, band); }
    return metricBytes(metric, metricPermille(metric, raw, settings, band), Boolean(band));
}

/**
 * Map raw provider series + settings to the render-ready forecast wire fields.
 * Which metric each line actually draws — off and duplicate-of-an-earlier-line
 * rules included — is resolved by line-style.js' effectiveLineMetric, the one
 * home for the rule the settings preview and the pickers share. Only the
 * secondary line can fill. While screens show several graph styles (emery), the
 * settings are forecast-graphs/domain/graph-style-wire.js weatherSettings' and graphStyleSlots names
 * each line's series outright: the union may draw one metric twice, as a line and as
 * a stripe or with all its values and Show: Alert, which effectiveLineMetric would read
 * as a repeat. The union's fifth row,
 * the spare (graph-styles.js ROWS), then bakes into SPARE_LINE_TREND_UINT8; the key is
 * absent while there is no fifth series (the watch then deletes its spare trend, as
 * app_message.c's trend table treats every missing trend).
 *
 * Values only: the lines' COLOURS and styles (and the fill flag) are
 * settings-derived, so they ride the Clay settings message instead — see
 * line-style.js and clay-payload.js's CLAY_LINE_STYLE_UINT8. The style reaches the
 * values in one place: a line drawn as a stripe sends level bytes (stripeBytes). The
 * platform facts the values read — which lines the watch draws, for the band a wind
 * and a gust line both drawn Show: Alert share, whether it has Alert settings at all,
 * and whether it draws the line styles (raw.lineStyles: aplite draws its frozen line
 * and dots whatever is stored, so its lines never take stripe bytes) — arrive on raw
 * from applyForecastSeries, the way the temp axis band does; without them the values
 * are those of a watch that draws every line and style and has Alert settings.
 *
 * @param {{precips:number[], clouds:number[], rains:number[], winds:number[], gusts:number[], uvs:number[], pressures:number[], feels:number[], dews:Array, tempBand:Object, alertBands:Object, lineStyles:boolean}} raw Raw series (+ the temp axis band the feels and dew metrics share, the Show: Alert lines' bands, line-alert.js alertBands, and whether the watch draws the line styles).
 * @param {{secondaryLine:string, thirdLine:string, fourthLine:string, fifthLine:string, windScale:string, barSource:string, graphStyleSlots:(Array|undefined)}} settings Settings.
 * @returns {Object} Wire fields (see module interface).
 */
function buildForecastSeries(raw, settings) {
    var out = {};
    var bands = raw.alertBands || lineAlert.alertBands(settings, null);
    var stylesDrawn = raw.lineStyles !== false;
    var slots = settings.graphStyleSlots || null;

    // One symmetric block per ordered line (line-style.js FORECAST_LINES).
    var LINE_TREND_KEYS = {
        secondaryLine: 'SECONDARY_LINE_TREND_UINT8',
        thirdLine: 'THIRD_LINE_TREND_UINT8',
        fourthLine: 'FOURTH_LINE_TREND_UINT8',
        fifthLine: 'FIFTH_LINE_TREND_UINT8'
    };
    for (var i = 0; i < lineStyle.FORECAST_LINES.length; i++) {
        var key = lineStyle.FORECAST_LINES[i].key;
        var slot = slots ? slots[i] : null;
        var metric = slots ? (slot ? slot.metric : null) : lineStyle.effectiveLineMetric(settings, key);
        // Drawn as a stripe: the watch draws the styles and the line's effective style is
        // a stripe (lineStyleValue never resolves one on a metric that cannot be one, and
        // every metric that can has a scale: stripe-levels.js METRIC_SCALES, pinned equal).
        var stripe = Boolean(metric) && stylesDrawn && (slots ? slot.stripe
            : lineStyle.isStripeStyle(settings, lineStyle.FORECAST_LINES[i].styleKey));
        // A graph style's row draws its metric Show: Alert only where its own flag says so: the
        // union may draw it with all its values on another row.
        out[LINE_TREND_KEYS[key]] = rowBytes(metric, stripe, raw, settings, bands, Boolean(slot) && !slot.alert);
    }
    // The union's spare row: its series as the lines bake theirs.
    var spare = slots ? slots[lineStyle.FORECAST_LINES.length] : null;
    if (spare) {
        out.SPARE_LINE_TREND_UINT8 = rowBytes(spare.metric, stylesDrawn && spare.stripe, raw, settings,
            bands, !spare.alert);
    }

    // Rain bars: independent of the metric lines.
    out.BAR_TREND_UINT8 = settings.barSource === 'rain'
        ? (raw.rains || []).map(rainTier.rainPermille).map(permilleToByte) : [];
    return out;
}

/**
 * The temperature scale's ends (the left axis's 'High/low includes feels-like & dew point'):
 * the lowest and highest finite value over the air temps and the drawn temperature-axis
 * series, widened outward to whole degrees (TEMP_MIN / TEMP_MAX are whole °F int32s) --
 * jointTempAxisBand's own rule, so the ends are exactly the band the bytes were scaled
 * against and the watch's label readback (temp_axis_pad.h temp_axis_byte_temp, emery's
 * 12 h and long spans) maps them onto whole degrees exactly. A missing reading (null, NaN)
 * is skipped.
 * @param {number[]} temps The air temps on the temperature axis (°F; tempAxisOf).
 * @param {Array} series The drawn feels-like / capped dew point values on it, concatenated.
 * @returns {?{min: number, max: number}} The whole-degree ends, or null when no value is finite.
 */
function tempScaleRange(temps, series) {
    var range = rangeOf((temps || []).concat(series || []));
    return range ? { min: Math.floor(range.min), max: Math.ceil(range.max) } : null;
}

/**
 * Replace a payload's raw precip/rain/wind/gust/uv trend keys with the render-ready
 * secondary + third + bar wire series. Mutates and returns the payload. Both the
 * live-fetch and fixture send paths call this so the two can't drift.
 * @param {Object} payload Weather payload with PRECIP_/RAIN_/WIND_/GUST_/UV_TREND_UINT8.
 * @param {Object} settings Clay settings.
 * @param {Object} watchInfo getActiveWatchInfo() result, or null/undefined. The series
 *   are platform-independent now that the line styling rides the Clay message, save four
 *   gates: a feels or dew line is dropped on aplite, which cannot draw it (tempAxisLineDrawn),
 *   the fourth line's key is suppressed on platforms without WW_LINE_STYLE, a line
 *   draws Show: Alert only on a watch with Alert settings (not aplite), a wind and a
 *   gust line sharing its band only where the watch draws both, and a line stored as a
 *   stripe takes stripe level bytes only where the watch draws the styles (not aplite).
 * @returns {Object} The same payload, raw keys removed and wire keys set.
 */
function applyForecastSeries(payload, settings, watchInfo) {
    // The caller (weather/application/render-payload.js) also bakes the status lines and
    // removes their inputs afterwards; this reads some of the same trends and leaves them.
    // From here on the graph's settings: with screens showing several graph styles
    // (emery), the shown styles' union (forecast-graphs/domain/graph-style-wire.js weatherSettings),
    // else the settings themselves.
    settings = graphStyleWire.weatherSettings(settings, watchInfo);
    // THE one temp encode: getPayload ships the temps as exact as the provider gave
    // them (TEMP_RAW_TREND, transient), and the feels-like and dew point unrounded too,
    // and this is where they become wire bytes — with settings in hand. All of them go
    // on THE TEMPERATURE AXIS first (tempAxisOf, worked out from the air): the curves
    // only read as one graph if they share one value space, so with a feels or dew
    // line selected the temps encode against the joint band (the lowest and highest
    // value of the three, unpadded), and tempAxisPermille maps those against that
    // same band via raw.tempBand. The FITTING is the watch's: it reads the lowest and highest
    // byte of the temperature and of every feels or dew line back and lands them
    // on its margin rows, so a feels peak or a dew trough beyond the temperature
    // takes the margin row and the temperature curve sits inside it (owner,
    // 2026-10-04: "always fit all lines"; temp_axis_pad.h THE SCALE) — only the
    // watch knows the plot's height and margins, so padding the band here would
    // only spend byte resolution.
    //
    // TEMP_MIN/TEMP_MAX are NOT the scaling band: the watch scales purely from
    // the bytes and reads these two only to print the hi/lo labels
    // (text_labels_refresh). So they carry the ACTUAL air temperature range (the
    // axis's whole-degree ends: whole °F int32s, which for °C the watch's f_to_c
    // rounds a second time, so a label can sit a degree off the single-rounded temp
    // slot), over the very window the watch's fit reads off the bytes — a "lo" of 52
    // on a day whose air never dropped below 60 would be a plain lie — unless a
    // known emery has the left axis's 'High/low includes feels-like & dew point' option on
    // (forecast-axis.js bakesScale): then the labels name the temperature
    // scale's ends, the lowest and highest value of the air and of every drawn
    // feels-like / capped dew point line, and the numbers sit at those points
    // (temp_axis_pad.h THE NUMBERS ON THE GRAPH). Otherwise the feels and dew
    // curves' own extremes are unlabelled.
    //
    // A line the watch cannot draw (aplite, see tempAxisLineDrawn) takes the
    // empty-series path: no joint band, and its channel renders off.
    var axis = tempAxisOf(payload.TEMP_RAW_TREND || []);
    var onAxis = function (series) { return axis ? series.map(axis.at) : series; };
    var temps = onAxis(payload.TEMP_RAW_TREND || []);
    payload.TEMP_MIN = axis ? axis.min : 0;
    payload.TEMP_MAX = axis ? axis.max : 0;
    var tempBand = axis ? { min: axis.min, max: axis.max } : null;
    var raw = { precips: payload.PRECIP_TREND_UINT8, clouds: payload.CLOUD_TREND,
        rains: payload.RAIN_TREND_UINT8,
        winds: payload.WIND_TREND_UINT8, gusts: payload.GUST_TREND_UINT8,
        uvs: payload.UV_TREND_UINT8, pressures: payload.PRESSURE_TREND };
    var drawnAxis = [];
    lineStyle.TEMP_AXIS_METRIC_IDS.forEach(function (m) {
        // A new series on the axis: the status bake reads DEW_TREND as it came.
        var series = onAxis(tempAxisLineDrawn(settings, watchInfo, m)
            ? (payload[TEMP_AXIS_SERIES[m].payload] || []) : []);
        if (TEMP_AXIS_SERIES[m].atMostTemp) {
            series = series.map(function (v, i) {
                return (typeof v === 'number' && typeof temps[i] === 'number')
                    ? Math.min(v, temps[i]) : v;
            });
        }
        raw[TEMP_AXIS_SERIES[m].raw] = series;
        drawnAxis = drawnAxis.concat(series);
    });
    if (drawnAxis.length && tempBand) {
        // The scaling band the metric channels must share; TEMP_MIN/TEMP_MAX stay put.
        tempBand = jointTempAxisBand(tempBand.min, tempBand.max, drawnAxis);
    }
    raw.tempBand = tempBand;
    // The Show: Alert lines' bands, over the lines THIS watch draws: a gust line on the
    // Third or Fourth metric line, which aplite never draws, must not pull a drawn wind
    // line's shared bottom down there. aplite has no Alert settings at all, so it gets
    // none and draws every line All whatever is stored. An unknown platform draws every
    // line, and Alert.
    var env = platforms.computeEnv(watchInfo);
    raw.alertBands = lineAlert.alertBands(settings, env);
    // Whether the watch draws the line styles (WW_LINE_STYLE): only then does a line
    // stored as a stripe take stripe level bytes. aplite draws its frozen line and dots.
    raw.lineStyles = env.lineStyles;
    // emery's left axis (forecast-axis.js): the numbers name the temperature scale's
    // ends -- the air and every drawn feels-like / capped dew point value, over the window
    // the watch fits (getPayload's payloadEntries hours). tempBand read the air pair above,
    // so no byte changes; with no line drawn the ends are the air's own.
    if (forecastAxis.bakesScale(settings, env) && axis) {
        var ends = tempScaleRange(temps, drawnAxis);
        if (ends) {
            payload.TEMP_MIN = ends.min;
            payload.TEMP_MAX = ends.max;
        }
    }
    payload.TEMP_TREND_UINT8 = tempTrendToBytes(temps, tempBand || undefined).bytes;
    var series = buildForecastSeries(raw, settings);
    // This file's own inputs go once read; none is the status bake's.
    delete payload.TEMP_RAW_TREND; // transient PKJS-only; encoded into TEMP_TREND_UINT8 above, never wired
    delete payload.PRECIP_TREND_UINT8; // transient PKJS-only; the chance, consumed by the rain bars above, never wired
    delete payload.RAIN_TREND_UINT8;   // transient PKJS-only; the amount, consumed by the rain bars above, never wired
    delete payload.CLOUD_TREND;       // transient PKJS-only; cloud cover %, consumed by the cloud line above, never wired
    delete payload.FEELS_TREND;       // transient PKJS-only; consumed by the joint band + feels line above, never wired
    // The status bake's inputs (status-lines.js SOURCE_KEYS: the city, the current values,
    // the day-max kinds' trends and peaks, …) stay: render-payload.js removes them once
    // both this and the bake have read them.
    // Values only — the line colours and the fill flag ride the Clay settings
    // message now (CLAY_LINE_STYLE_UINT8), so the weather send carries no styling.
    payload.SECONDARY_LINE_TREND_UINT8 = series.SECONDARY_LINE_TREND_UINT8;
    payload.THIRD_LINE_TREND_UINT8 = series.THIRD_LINE_TREND_UINT8;
    // The third- and fourth-metric lines only ship to platforms that compile them
    // (WW_LINE_STYLE — aplite has no SERIES_FOURTH/FIFTH, so the keys would only
    // spend weather-bundle bytes there). An unknown platform keeps the key:
    // the capability table treats missing watchInfo as capable.
    if (env.lineStyles) {
        payload.FOURTH_LINE_TREND_UINT8 = series.FOURTH_LINE_TREND_UINT8;
        payload.FIFTH_LINE_TREND_UINT8 = series.FIFTH_LINE_TREND_UINT8;
    }
    // The graph styles' spare row (emery): only while the shown styles' union has a fifth
    // series (records ride only to a known emery). Left out otherwise, which costs no byte
    // and clears an earlier one on the watch (handle_forecast deletes a trend it is not sent).
    if (Object.prototype.hasOwnProperty.call(series, 'SPARE_LINE_TREND_UINT8')) {
        payload.SPARE_LINE_TREND_UINT8 = series.SPARE_LINE_TREND_UINT8;
    }
    payload.BAR_TREND_UINT8 = series.BAR_TREND_UINT8;
    return payload;
}

/**
 * Whether the watch wants a metric outside the forecast lines: a status slot shows
 * it (unfetched, the slot bakes empty), or its alert is on (ticked on an On demand
 * side of any bar, statusThresholds.alertOn). A placed alert needs the metric
 * with no slot showing it, and unfetched the alert can never fire. A known aplite has
 * no On demand (computeEnv), so it never fetches for an alert it cannot show; a
 * missing watchInfo counts as capable. The status half of every metric fetch gate
 * below; each adds its own line or provider rule.
 * @param {Object} settings Clay settings (non-null).
 * @param {string} code 'uv' | 'aqi' | 'pollen'.
 * @param {?Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @returns {boolean}
 */
function metricWanted(settings, code, watchInfo) {
    return drawnReadings.shown(settings, code, platforms.computeEnv(watchInfo));
}

/**
 * The day-max kinds that need the day's peaks: a slot shows one
 * (status-line-catalog's dayMaxInUse), or the kind's alert is placed — an alert judges
 * the highest value left today, whatever any slot shows. The provider keeps a day
 * record and fetches the longer series for these only. And today's high and low
 * (day-peaks.js TEMP_RANGE) while a slot shows it: its record, with no longer series.
 * Every input is in renderSignature, so switching a slot to Day max or placing an
 * alert forces the refetch that starts its record. No stored settings keep no record.
 * @param {Object} settings Clay settings.
 * @param {?Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @returns {string[]} Codes out of 'uv' | 'wind' | 'gust' | 'aqi', then 'highLow'.
 */
function dayPeakCodes(settings, watchInfo) {
    if (!settings) { return []; }
    var env = platforms.computeEnv(watchInfo);
    var codes = statusCatalog.DAY_MAX_KINDS.filter(function (kind) {
        return statusThresholds.alertOn(settings, kind, env) || statusCatalog.dayMaxInUse(settings, kind, env);
    });
    if (statusCatalog.selectedCodes(settings, env).indexOf(dayPeaks.TEMP_RANGE.code) !== -1) {
        codes.push(dayPeaks.TEMP_RANGE.code);
    }
    return codes;
}

/**
 * Whether AQI is in a status slot or placed as an alert, so providers fetch it. AQI
 * is status-only (never a forecast line), so unlike UV (drawn-readings.js) there is no
 * secondary/third check.
 * @param {Object} settings Clay settings.
 * @param {?Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @returns {boolean} True when any status slot selects AQI, or its alert is placed.
 */
function needsAqi(settings, watchInfo) {
    if (!settings) { return false; }
    return metricWanted(settings, 'aqi', watchInfo);
}

/**
 * Whether feels-like data is needed: on a forecast line the watch can draw, or because
 * the temp slot's display mode shows the feels value ('feels'/'both'). Providers gate
 * the (sometimes Steadman-computed) apparent-temperature work on this so non-users
 * pay nothing — including an aplite watch whose stored feels line is never drawn.
 * @param {Object} settings Clay settings.
 * @param {Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @returns {boolean} True when any rendered selection needs feels-like data.
 */
function needsFeels(settings, watchInfo) {
    if (!settings) { return false; }
    if (tempAxisLineDrawn(settings, watchInfo, 'feels')) { return true; }
    return Boolean(settings.tempSlotDisplay) && settings.tempSlotDisplay !== 'actual';
}

/**
 * Whether a status slot selects pollen, or its alert is placed. Pollen is status-only;
 * every Provider has it, from the pollen source the Provider reads (pollen-days.js sourceOf).
 * @param {Object} settings Clay settings.
 * @param {?Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @returns {boolean} True when the slot selection (or the pollen alert) needs pollen.
 */
function needsPollen(settings, watchInfo) {
    if (!settings) { return false; }
    return metricWanted(settings, 'pollen', watchInfo);
}

module.exports = {
    WIND_SCALE_KMH: WIND_SCALE_KMH,
    buildForecastSeries: buildForecastSeries,
    applyForecastSeries: applyForecastSeries,
    needsAqi: needsAqi,
    dayPeakCodes: dayPeakCodes,
    needsFeels: needsFeels,
    needsPollen: needsPollen,
    permilleToByte: permilleToByte,
    tempTrendToBytes: tempTrendToBytes,
    tempAxisOf: tempAxisOf,
    // The left axis's scale bake, for the tests.
    tempScaleRange: tempScaleRange,
    // Re-exported from line-style.js, which owns them now: theme/domain/preview-palette.js
    // and the colour tests read them through this module.
    PRESSURE_SCALE_CURVE_HPA: PRESSURE_SCALE_CURVE_HPA,
    isBandScaledMetric: isBandScaledMetric,
    BAND_SCALED_METRICS: BAND_SCALED_METRICS
};
