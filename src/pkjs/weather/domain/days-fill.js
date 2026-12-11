// src/pkjs/weather/domain/days-fill.js — ES5, watch runtime. The days fill (docs/adr/0014, What the
// phone sends): while a screen shows a days graph or Daily summary (fetch-options.js days), the days
// read the hours through hourly-window.js daysEnd(). Where the forecast's temperature stops short of
// it (OpenWeatherMap's 3-hourly forecast ends 5 days from now, tomorrow.io's free plan 118 hours
// from now, or an answer that came back short), Open-Meteo's hours for the same place fill the rest
// (source-plan.js daysStep; weather/application/fetch-sources.js runs it). The fill feeds the days
// series and Daily summary alone (forecast-model.js addDaysInput): the hourly payload, the day
// records and the status bars keep the provider's own hours.
//
// THE JOIN. Each series the fill brings (SERIES) is joined where its own values end, when they run
// to the temperature's last hour at least. One that stops before it (OpenWeatherMap's dew point
// after One Call's 48 hours) is left as it is: the days series would draw a line straight across
// the gap (days-series.js bridge). A series the forecast holds none of stays none: the fill never
// brings a reading the provider goes without, only the hours past its reach. Past its own end, each
// hour takes the fill's value at the same time, through daysEnd().
//
// THE EASE. A series on the temperature's axis (the temperature, the feels-like and the dew point:
// EASED) is eased over the EASE_HOURS hours after the join by the difference at the join: hour k
// after the join takes the fill's value + d * (EASE_HOURS - k) / EASE_HOURS, d the provider's last
// value minus the fill's at that hour, so the curve shows no step. The rain chance and amount, the
// conditions, the wind, the gusts, the cloud cover and the air pressure are taken as sent.

var hourlyWindow = require('./hourly-window.js');

var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;
var EASE_HOURS = 12;
// The hourly series the days read that a fill can bring, each condition.js id included
// (conditionTrend, which Daily summary reads).
var SERIES = ['tempTrend', 'feelsTrend', 'dewTrend', 'precipTrend', 'rainTrend', 'conditionTrend', 'windTrend',
    'gustTrend', 'cloudTrend', 'pressureTrend'];
var EASED = ['tempTrend', 'feelsTrend', 'dewTrend'];

/**
 * @param {*} v A value.
 * @returns {boolean} whether it is a finite number
 */
function isNumber(v) {
    return typeof v === 'number' && isFinite(v);
}

/**
 * Whether an hour holds a value: a number, or a condition.js id.
 * @param {*} v An hour's value.
 * @returns {boolean}
 */
function isPresent(v) {
    return isNumber(v) || (typeof v === 'string' && v !== '');
}

/**
 * Where a series' own values end: the index after its last value.
 * @param {*} series An hourly series.
 * @returns {number} 0 for none
 */
function ownEnd(series) {
    if (!Array.isArray(series)) { return 0; }
    var i = series.length;
    while (i > 0 && !isPresent(series[i - 1])) { i -= 1; }
    return i;
}

/**
 * Whether a forecast's temperature stops short of an end: the hours the fill would add.
 * @param {{startTime: number, tempTrend: Array}} forecast The forecast (the fetch's anchor).
 * @param {number} end The days' end, epoch seconds (hourly-window.js daysEnd).
 * @returns {boolean} false for a forecast with no temperature
 */
function stopsShort(forecast, end) {
    var have = ownEnd(forecast && forecast.tempTrend);
    return have > 0 && isNumber(forecast.startTime) && forecast.startTime + have * HOUR_SECONDS < end;
}

/**
 * A filled value k hours after the join (THE EASE).
 * @param {number} value The fill's value.
 * @param {number} d The provider's value at the join minus the fill's.
 * @param {number} k The hours after the join, 1 or more.
 * @returns {number}
 */
function easeAt(value, d, k) {
    return k < EASE_HOURS ? value + d * (EASE_HOURS - k) / EASE_HOURS : value;
}

/**
 * One series joined (THE JOIN).
 * @param {Array} mine The forecast's own series, from its startTime.
 * @param {Array} theirs The fill's, from its own startTime.
 * @param {number} shift The fill's index of the forecast's first hour.
 * @param {number} n The hours through the days' end.
 * @param {number} reach Where the forecast's temperature ends (ownEnd).
 * @param {boolean} eased Whether the series is eased (EASED).
 * @returns {Array} mine itself where nothing is joined
 */
function joinSeries(mine, theirs, shift, n, reach, eased) {
    var end = ownEnd(mine);
    if (!end || !theirs.length || end < reach || end >= n) { return mine; }
    var last = end - 1;
    var atJoin = theirs[last + shift];
    var d = eased && isNumber(mine[last]) && isNumber(atJoin) ? mine[last] - atJoin : 0;
    var out = mine.slice(0, end);
    for (var i = end; i < n; i += 1) {
        var v = i + shift >= 0 ? theirs[i + shift] : null;
        out.push(isPresent(v) ? (eased && isNumber(v) ? easeAt(v, d, i - last) : v) : null);
    }
    while (out.length > end && !isPresent(out[out.length - 1])) { out.pop(); }
    return out;
}

/**
 * The forecast's SERIES with the fill joined (THE JOIN, THE EASE): what the days series and Daily
 * summary read.
 * @param {Object} forecast The forecast: its startTime and SERIES.
 * @param {?{startTime: number}} fill The fill's hours (the SERIES it brings, from its startTime), or
 *   none.
 * @param {number} end The days' end, epoch seconds (hourly-window.js daysEnd).
 * @returns {Object<string, Array>} Each SERIES key; the forecast's own series where nothing is joined
 *   ([] for one it holds none of).
 */
function join(forecast, fill, end) {
    var out = {};
    var reach = ownEnd(forecast.tempTrend);
    var shift = fill && isNumber(fill.startTime) && isNumber(forecast.startTime)
        ? (forecast.startTime - fill.startTime) / HOUR_SECONDS : NaN;
    var n = Math.ceil((end - forecast.startTime) / HOUR_SECONDS);
    var joins = reach > 0 && Math.floor(shift) === shift;
    SERIES.forEach(function (key) {
        var mine = Array.isArray(forecast[key]) ? forecast[key] : [];
        var theirs = joins && Array.isArray(fill[key]) ? fill[key] : [];
        out[key] = joinSeries(mine, theirs, shift, n, reach, EASED.indexOf(key) !== -1);
    });
    return out;
}

/**
 * A fill from a forecast this fetch already holds (Open-Meteo's, asked as a reading pick): its
 * SERIES from its startTime.
 * @param {Object} forecast The forecast (a provider instance).
 * @returns {Object} The fill.
 */
function fromForecast(forecast) {
    var out = { startTime: forecast.startTime };
    SERIES.forEach(function (key) { out[key] = Array.isArray(forecast[key]) ? forecast[key] : []; });
    return out;
}

/**
 * Whether a fill holds what it is for: an hour of temperature.
 * @param {*} fill A fill, or anything stored in its place.
 * @returns {boolean}
 */
function holds(fill) {
    return Boolean(fill) && typeof fill === 'object' && isNumber(fill.startTime) && ownEnd(fill.tempTrend) > 0;
}

module.exports = {
    EASE_HOURS: EASE_HOURS,
    SERIES: SERIES,
    EASED: EASED,
    ownEnd: ownEnd,
    stopsShort: stopsShort,
    easeAt: easeAt,
    join: join,
    fromForecast: fromForecast,
    holds: holds
};
