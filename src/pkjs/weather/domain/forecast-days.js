// src/pkjs/weather/domain/forecast-days.js — ES5, watch runtime. Every day's high, low and
// condition, for Daily summary and the Today's high and low slot alike (ADR 0015), so the two
// never disagree: up to five local days from today, each one pair and one condition.
//
// - Today's pair is the slot's: the temperatures seen today and the forecast to midnight
//   (day-peaks.js dayRange), handed in as `today`.
// - The other days' pairs come from the provider's own daily forecast (forecast-model.js
//   MAPPED_KEYS.daily) where it names the day, else from its hours: the day's high and low once
//   the hours reach its evening (EVENING_HOUR; a feed that stops in the night, tomorrow.io's free
//   120 hours, still gives the day: its low is the morning's), else unknown.
// - A day's condition is the daily forecast's where it names one, else the worst of its hours
//   from 6:00 to 20:00 (daily-condition.js), else unknown.
//
// Day edges are the phone's local midnights (hourly-window.js localDayStart), so a DST day of 23
// or 25 hours needs nothing of its own.

var hourlyWindow = require('./hourly-window.js');
var dailyCondition = require('./daily-condition.js');
var condition = require('./condition.js');

var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;
var DAYS = hourlyWindow.DAYS;
// A day from hours needs them through this local hour (its start included), daily-condition's last
// daytime hour.
var EVENING_HOUR = dailyCondition.LAST_HOUR;

/**
 * @param {*} v A value.
 * @returns {boolean} whether it is a finite number
 */
function isNumber(v) {
    return typeof v === 'number' && isFinite(v);
}

/**
 * The provider's daily entry for a day: the first whose `at` falls inside it.
 * @param {?Array} daily forecast-model.js's dailyForecast.
 * @param {number} start The day's local midnight, epoch seconds.
 * @param {number} end The next one.
 * @returns {?Object} the entry, null for none
 */
function dailyEntry(daily, start, end) {
    if (!Array.isArray(daily)) { return null; }
    for (var i = 0; i < daily.length; i += 1) {
        var e = daily[i];
        if (e && isNumber(e.at) && e.at >= start && e.at < end) { return e; }
    }
    return null;
}

/**
 * A day's high, low and condition from the hours.
 * @param {Object} input days()'s input.
 * @param {number} start The day's local midnight, epoch seconds.
 * @param {number} end The next one.
 * @returns {{high: ?number, low: ?number, condition: ?string, evening: boolean}} the pair null when
 *   the day has no temperature; `evening`, whether the hours reach EVENING_HOUR
 */
function fromHours(input, start, end) {
    var temps = input.temps || [];
    var conds = input.conditions || [];
    var high = null, low = null, last = -1;
    var hours = [];
    var i, t, v, c;
    var n = Math.max(temps.length, conds.length);
    for (i = 0; i < n; i += 1) {
        t = input.startEpoch + i * HOUR_SECONDS;
        if (t < start) { continue; }
        if (t >= end) { break; }
        v = temps[i];
        if (isNumber(v)) {
            if (high === null || v > high) { high = v; }
            if (low === null || v < low) { low = v; }
            last = t;
        }
        c = conds[i];
        if (condition.isCondition(c)) { hours[new Date(t * 1000).getHours()] = c; }
    }
    var d = new Date(start * 1000);
    var evening = new Date(d.getFullYear(), d.getMonth(), d.getDate(), EVENING_HOUR).getTime() / 1000;
    return { high: high, low: low, condition: dailyCondition.pickDailyCondition(hours), evening: last >= evening };
}

/**
 * Up to five days from today, each its high, low and condition.
 * @param {{startEpoch: number, nowEpoch: number, temps: Array.<?number>, conditions: Array.<?string>,
 *   daily: ?Array, today: ?Array.<number>}} input The provider's hours from startEpoch: the
 *   temperatures in °F and the condition.js ids; its daily forecast ({at, high, low, condition},
 *   °F); today's [high, low] in °F (day-peaks.js dayRange), null when unknown.
 * @returns {Array.<?{start: number, high: ?number, low: ?number, condition: ?string}>} DAYS entries,
 *   index 0 today: `start` the day's local midnight; the pair null where unknown (both or neither),
 *   the condition null where unknown; a day of neither is null.
 */
function days(input) {
    var out = [];
    var d, start, end, entry, hours, pair, cond;
    for (d = 0; d < DAYS; d += 1) {
        start = hourlyWindow.localDayStart(input.startEpoch, input.nowEpoch, d);
        end = hourlyWindow.localDayStart(input.startEpoch, input.nowEpoch, d + 1);
        entry = dailyEntry(input.daily, start, end);
        hours = fromHours(input, start, end);
        if (d === 0) {
            pair = input.today && isNumber(input.today[0]) && isNumber(input.today[1])
                ? [input.today[0], input.today[1]]
                : (hours.high !== null ? [hours.high, hours.low] : null);
        }
        else if (entry && isNumber(entry.high) && isNumber(entry.low)) {
            pair = [entry.high, entry.low];
        }
        else {
            pair = hours.high !== null && hours.evening ? [hours.high, hours.low] : null;
        }
        cond = entry && condition.isCondition(entry.condition) ? entry.condition : hours.condition;
        out.push(pair || cond ? { start: start, high: pair ? pair[0] : null, low: pair ? pair[1] : null,
            condition: cond || null } : null);
    }
    return out;
}

module.exports = {
    DAYS: DAYS,
    EVENING_HOUR: EVENING_HOUR,
    days: days
};
