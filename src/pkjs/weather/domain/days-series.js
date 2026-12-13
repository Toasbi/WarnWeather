// src/pkjs/weather/domain/days-series.js — ES5, watch runtime. The days graph's series,
// DAYS_SERIES_UINT8 (docs/adr/0014-the-days-graph-has-a-series-of-its-own.md): the hourly forecast
// in 3-hour steps from today's local midnight, for the graph styles a screen shows as 3 days or 5
// days (graph-styles.js daysShown). Sent to a known emery only, in the weather category 'days'.
//
// THE VALUES. The watch draws value i of the temperature or a line as a vertex at the step's start,
// start + i * 3 h, as the hourly graph draws hour i at its hour, and the rain bars between vertex i
// and i + 1. So:
//   - the temperature and every line are the hourly value AT start + i * 3 h;
//   - the rain is per step: the chance the highest of the step's 3 hours
//     [start + 3i, start + 3i + 3), the amount (the rain bars) their sum. A Chance of rain line
//     therefore draws the step's highest chance at its start.
// Today's hours before the forecast's first: the temperature from the day record the Today's high
// and low slot keeps (day-peaks.js earlierHours); a lines' hour, or a temperature the record
// misses, holds the first value the forecast has (those vertices are drawn in the past colour); a
// rain bar wholly before it is 0. A gap inside the forecast is drawn straight across (linear), and
// the series stops at its last vertex with a temperature: a provider that stops short sends fewer.
//
// THE TRENDS. The rows follow the hourly series' slots: a days style's record map reads them as it
// reads the hourly ones, so row t carries the union's row t (graph-styles.js assign over the records
// that ride, recordsSent), encoded as forecast-series.js applyForecastSeries encodes the hourly
// one. The phone sends the temperature, each row a shown days style reads, and the rain bars while
// one of them draws them.
//
// THE TUPLE (all little endian):
//   [0]      n, the values per trend, 2 to 41
//   [1]      the step in hours: 3
//   [2]      the trends sent: bit 0 the temperature, 1..4 SECOND..FIFTH, 5 the spare, 6 the rain bars
//   [3..6]   the first value's time: today's local midnight, uint32 epoch seconds
//   [7..8]   the lowest temperature, int16 °F (as TEMP_MIN)
//   [9..10]  the highest, int16 °F (as TEMP_MAX)
//   [11..]   n bytes for each trend sent, in bit order, 0..250

var hourlyWindow = require('./hourly-window.js');
var forecastSeries = require('./forecast-series.js');
var wireUnits = require('../../wire/domain/wire-units.js');
var graphStyles = require('../../forecast-graphs/domain/graph-styles.js');
var platforms = require('../../config-ui/lib/platform.js');

var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;
var STEP_HOURS = hourlyWindow.DAYS_STEP_HOURS;
var STEP_SECONDS = STEP_HOURS * HOUR_SECONDS;
// The values per trend: the days' steps, the steps that run on to the graph's right edge, and the
// vertex past the last one (ADR 0014's columns: 8 px a step at 3 days, 5 px at 5 days, 200 px).
var VALUES = { 3: 26, 5: 41 };
var HEADER_BYTES = 11;
var BIT_TEMP = 0;
var BIT_BARS = 6;
// The rows' wire trends, by row (graph-styles.js ROWS: the four lines, then the spare).
var ROW_KEYS = ['SECONDARY_LINE_TREND_UINT8', 'THIRD_LINE_TREND_UINT8', 'FOURTH_LINE_TREND_UINT8',
    'FIFTH_LINE_TREND_UINT8', 'SPARE_LINE_TREND_UINT8'];

/**
 * @param {*} v A value.
 * @returns {boolean} whether it is a finite number
 */
function isNumber(v) {
    return typeof v === 'number' && isFinite(v);
}

/**
 * What the days graph needs from the settings: the most days a shown days style draws and the
 * trends it reads (the tuple's byte [2]).
 * @param {Object} settings Clay settings.
 * @param {?Object} watchInfo Pebble.getActiveWatchInfo() result, or null.
 * @returns {?{days: number, mask: number}} null while no screen shows a days graph (or the watch
 *   draws none)
 */
function wanted(settings, watchInfo) {
    var env = platforms.computeEnv(watchInfo);
    if (!settings || !env.graphStyles) { return null; }
    var shown = graphStyles.daysShown(settings, env);
    if (!shown.length) { return null; }
    var u = graphStyles.assign(settings, env, graphStyles.recordsSent(settings, env));
    var days = 0;
    var mask = 1 << BIT_TEMP;
    shown.forEach(function (d) {
        if (d.days > days) { days = d.days; }
        (u.maps[d.style] || []).forEach(function (row) { if (row) { mask |= 1 << row; } });
        if (graphStyles.settingsFor(settings, d.style).barSource === 'rain') { mask |= 1 << BIT_BARS; }
    });
    return { days: days, mask: mask };
}

/**
 * An hourly series' value at an hour: the series' own from its first hour on, today's earlier
 * record before it (`before`, the temperature's), else the first value it has; null past its end.
 * @param {Array} series Hourly values from startEpoch.
 * @param {number} startEpoch Epoch seconds of entry 0.
 * @param {number} t The hour, epoch seconds.
 * @param {?{t: number, v: Array}} [before] Today's hours before startEpoch.
 * @returns {?number}
 */
function valueAt(series, startEpoch, t, before) {
    if (t >= startEpoch) {
        var i = Math.floor((t - startEpoch) / HOUR_SECONDS);
        return i < series.length && isNumber(series[i]) ? series[i] : null;
    }
    if (before && Array.isArray(before.v)) {
        var j = Math.floor((t - before.t) / HOUR_SECONDS);
        if (j >= 0 && j < before.v.length && isNumber(before.v[j])) { return before.v[j]; }
    }
    for (var k = 0; k < series.length; k += 1) {
        if (isNumber(series[k])) { return series[k]; }
    }
    return null;
}

/**
 * A series' values at the vertices, its gaps drawn straight across: an unknown vertex between two
 * known ones takes the line between them; trailing ones stay null.
 * @param {Array.<?number>} values One a vertex.
 * @returns {Array.<?number>}
 */
function bridge(values) {
    var out = values.slice();
    var last = -1;
    for (var i = 0; i < out.length; i += 1) {
        if (out[i] === null) { continue; }
        if (last !== -1 && i - last > 1) {
            for (var k = last + 1; k < i; k += 1) {
                out[k] = out[last] + (out[i] - out[last]) * (k - last) / (i - last);
            }
        }
        last = i;
    }
    return out;
}

/**
 * The vertices' values of one hourly series (THE VALUES).
 * @param {Object} input DAYS_INPUT.
 * @param {string} key The series' key (forecast-model.js GRAPH_SERIES).
 * @param {number} start Today's local midnight, epoch seconds.
 * @param {number} n The vertices.
 * @param {?Object} [before] Today's earlier hours (the temperature's).
 * @returns {Array.<?number>} null where unknown
 */
function points(input, key, start, n, before) {
    var series = input.series[key] || [];
    if (!series.length) { return []; }
    var out = [];
    for (var i = 0; i < n; i += 1) { out.push(valueAt(series, input.startEpoch, start + i * STEP_SECONDS, before)); }
    return bridge(out);
}

/**
 * One rain bar a step: the highest chance of its hours (0..1) or the sum of their amounts (mm),
 * of the hours the forecast has; 0 for a step it has none of.
 * @param {Object} input DAYS_INPUT.
 * @param {string} key 'precipTrend' or 'rainTrend'.
 * @param {boolean} sum Sum the hours (else the highest).
 * @param {number} start Today's local midnight, epoch seconds.
 * @param {number} n The steps.
 * @returns {number[]}
 */
function steps(input, key, sum, start, n) {
    var series = input.series[key] || [];
    var out = [];
    for (var i = 0; i < n; i += 1) {
        var v = 0;
        for (var h = 0; h < STEP_HOURS; h += 1) {
            var t = start + i * STEP_SECONDS + h * HOUR_SECONDS;
            if (t < input.startEpoch) { continue; }
            var x = series[(t - input.startEpoch) / HOUR_SECONDS];
            if (!isNumber(x)) { continue; }
            v = sum ? v + x : Math.max(v, x);
        }
        out.push(v);
    }
    return out;
}

/**
 * @param {Array.<?number>} values Values, null where unknown.
 * @returns {number[]} with 0 for null
 */
function orZero(values) {
    return values.map(function (v) { return v === null ? 0 : v; });
}

/**
 * The encoded trends of the days (THE TRENDS): the vertices' values run through the hourly
 * encoding, a payload of n hours.
 * @param {Object} input DAYS_INPUT.
 * @param {number} start Today's local midnight, epoch seconds.
 * @param {number} n The vertices.
 * @param {Array.<number>} temps The temperature at each vertex, °F.
 * @param {Object} settings Clay settings.
 * @param {?Object} watchInfo Pebble.getActiveWatchInfo() result, or null.
 * @returns {Object} applyForecastSeries' payload: TEMP_TREND_UINT8, TEMP_MIN / TEMP_MAX, the rows,
 *   BAR_TREND_UINT8
 */
function encode(input, start, n, temps, settings, watchInfo) {
    // As exact as they came, over their whole-degree range (forecast-series.js overWholeRange).
    var air = forecastSeries.overWholeRange(temps);
    var min = Math.min.apply(null, air);
    var max = Math.max.apply(null, air);
    var at = function (key) { return points(input, key, start, n); };
    var fake = {
        TEMP_RAW_TREND: air,
        TEMP_MIN: min,
        TEMP_MAX: max,
        PRECIP_TREND_UINT8: steps(input, 'precipTrend', false, start, n).map(function (p) { return Math.round(p * 100); }),
        RAIN_TREND_UINT8: wireUnits.scaleTrendToBytes(steps(input, 'rainTrend', true, start, n), n, 10),
        WIND_TREND_UINT8: wireUnits.scaleTrendToBytes(orZero(at('windTrend')), n, 1),
        GUST_TREND_UINT8: wireUnits.scaleTrendToBytes(orZero(at('gustTrend')), n, 1),
        UV_TREND_UINT8: wireUnits.scaleTrendToBytes(orZero(at('uvTrend')), n, 10),
        CLOUD_TREND: at('cloudTrend'),
        PRESSURE_TREND: at('pressureTrend')
    };
    var feels = at('feelsTrend');
    if (feels.length) { fake.FEELS_TREND = feels.map(function (v) { return v === null ? null : Math.round(v); }); }
    var dew = at('dewTrend');
    if (dew.length) { fake.DEW_TREND = dew; }
    return forecastSeries.applyForecastSeries(fake, settings, watchInfo);
}

/**
 * @param {number[]} out Bytes (mutated).
 * @param {number} v A value.
 * @param {number} count Its bytes, little endian.
 * @returns {void}
 */
function pushLE(out, v, count) {
    for (var i = 0; i < count; i += 1) { out.push((v >>> (8 * i)) & 0xFF); }
}

/**
 * The days series for a payload (THE TUPLE): [] while no screen shows a days graph or nothing is
 * known of the days.
 * @param {?Object} input DAYS_INPUT (forecast-model.js addDaysInput): {startEpoch, series,
 *   earlierTemps, days}.
 * @param {Object} settings Clay settings.
 * @param {?Object} watchInfo Pebble.getActiveWatchInfo() result, or null.
 * @param {number} nowEpoch The payload's time, epoch seconds.
 * @returns {number[]}
 */
function build(input, settings, watchInfo, nowEpoch) {
    var want = wanted(settings, watchInfo);
    if (!want || !input || !input.series || !isNumber(input.startEpoch)) { return []; }
    var start = hourlyWindow.localDayStart(input.startEpoch, nowEpoch);
    var temps = points(input, 'tempTrend', start, VALUES[want.days], input.earlierTemps);
    var n = temps.length;
    while (n > 0 && temps[n - 1] === null) { n -= 1; }
    if (n < 2) { return []; }
    temps = temps.slice(0, n);
    var enc = encode(input, start, n, temps, settings, watchInfo);
    var trends = [enc.TEMP_TREND_UINT8];
    ROW_KEYS.forEach(function (key) { trends.push(enc[key] || []); });
    trends.push(enc.BAR_TREND_UINT8 || []);
    var mask = 0;
    var body = [];
    trends.forEach(function (bytes, bit) {
        if (!(want.mask & (1 << bit))) { return; }
        mask |= 1 << bit;
        for (var i = 0; i < n; i += 1) { body.push(isNumber(bytes[i]) ? bytes[i] : 0); }
    });
    var out = [n, STEP_HOURS, mask];
    pushLE(out, start, 4);
    pushLE(out, enc.TEMP_MIN & 0xFFFF, 2);
    pushLE(out, enc.TEMP_MAX & 0xFFFF, 2);
    return out.concat(body);
}

module.exports = {
    VALUES: VALUES,
    HEADER_BYTES: HEADER_BYTES,
    STEP_HOURS: STEP_HOURS,
    BIT_TEMP: BIT_TEMP,
    BIT_BARS: BIT_BARS,
    wanted: wanted,
    valueAt: valueAt,
    bridge: bridge,
    steps: steps,
    build: build
};
