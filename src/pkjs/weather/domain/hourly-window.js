// src/pkjs/weather/domain/hourly-window.js
//
// The shared forecast window: its size (the base 24 hours, or up to 68 for emery's
// spans: windowHours; the hours a payload sends: sendHours), the anchor rule (first
// bucket at or after the FLOORED current hour), the hourly-run rule and the
// timestamp-indexed alignment remap.
// Before this leaf module, FORECAST_HOURS/HOUR_SECONDS were re-declared per provider
// and the anchor loop was implemented four times against four timestamp encodings.
// Leaf: no dependencies, safe to require from anywhere.

var FORECAST_HOURS = 24;
var HOUR_SECONDS = 60 * 60;
// The day-max series' longer reach (UV, wind, gusts, AQI): enough hourly buckets
// from the anchor to run to the end of TOMORROW, which the status slots' day-max
// modes need once today's peak has passed (localDayPeaks). The worst case is the EARLIEST anchor, 00:00: the rest of
// today is then a whole day and tomorrow another, 48 h, plus one when either is a
// 25 h DST fall-back day — 49 buckets. Any later anchor needs fewer. (A :30/:45
// UTC-offset zone's anchor can start up to 45 min before today's midnight: still 49,
// bar that zone's fall-back days, where a fetch in those minutes reads tomorrow as
// unknown.) Only the day-max series read this far; every other trend keeps the
// graph's window, windowHours: 24, or emery's 26 or 68, and getPayload cuts
// these back to the hours it sends (sendHours). The day-max series
// read on to the graph's window when that is longer (reachHours).
var PEAK_HOURS = 2 * FORECAST_HOURS + 1;
// The longest forecast the graph is sent: emery's long span (forecast-span.js; its label,
// forecast-span-hours.js, names the hours shown). ceil(200 / 3) + 1: the widest plot (the whole 200 px screen: the hi/lo numbers On
// graph or Off draw no left axis) at the 3 px pitch, plus the hour whose vertex lies past the
// right edge. The watch picks what it shows (src/c/appendix/forecast_span.h). Lockstep with
// FORECAST_MAX_ENTRIES there (test/weather/domain/forecast-span.test.js reads both).
var MAX_FORECAST_HOURS = 68;
// The days graph and Daily summary (Pebble Time 2, docs/adr/0014 and 0015): while a screen shows
// one, a fetch reads through the end of the fifth local day (today + 4), and on through the step
// whose vertex lies past it: the days series' 41st 3-hour step, the sixth day's 00:00 to 03:00.
var DAYS = 5;
var DAYS_STEP_HOURS = 3;

/**
 * How many hourly buckets an adapter maps for this fetch: the graph's span when it is
 * longer than the base window (emery's 24 h with no left axis, 26, or its long span, 68,
 * capped at MAX_FORECAST_HOURS), else
 * the base FORECAST_HOURS every adapter has always required, so a 12 h span changes no
 * request and no failure rule (getPayload sends its 14).
 *
 * @param {?Object} [options] The fetch options (fetch-options.js); reads forecastHours.
 * @returns {number} FORECAST_HOURS..MAX_FORECAST_HOURS.
 */
function windowHours(options) {
    var span = options && options.forecastHours;
    return span > FORECAST_HOURS ? Math.min(span, MAX_FORECAST_HOURS) : FORECAST_HOURS;
}

/**
 * The end of the days' reach (DAYS): the sixth local day's midnight plus one step, epoch seconds.
 *
 * @param {number} nowEpoch Current time in epoch seconds.
 * @returns {number} Epoch seconds.
 */
function daysEnd(nowEpoch) {
    return localDayStart(nowEpoch, nowEpoch, DAYS) + DAYS_STEP_HOURS * HOUR_SECONDS;
}

/**
 * How many hourly buckets an adapter maps and asks for: windowHours(), or while a screen shows a
 * days graph or Daily summary (options.days) the hours from the current hour to daysEnd() when
 * that is longer. The payload's hours stay sendHours()': the hours past them feed the days series
 * and Daily summary alone (forecast-model.js buildPayload).
 *
 * @param {?Object} [options] The fetch options (fetch-options.js); reads forecastHours and days.
 * @param {number} nowEpoch Current time in epoch seconds.
 * @returns {number} The hours to map.
 */
function fetchHours(options, nowEpoch) {
    var hours = windowHours(options);
    if (!(options && options.days)) { return hours; }
    var hourFloor = Math.floor(nowEpoch / HOUR_SECONDS) * HOUR_SECONDS;
    return Math.max(hours, Math.ceil((daysEnd(nowEpoch) - hourFloor) / HOUR_SECONDS));
}

/**
 * How many hours the payload carries (NUM_ENTRIES, and every trend's length): the
 * graph's span, options.forecastHours (14, 24, 26 or 68; forecast-span.js hours()). A 12 h
 * span sends its 14 and the default 24 sends `base` (a provider whose base window is
 * shorter keeps it). A span past 24 (emery's 26 or 68) sends as many hours as every drawn series
 * holds (an empty, off series never limits it), never fewer than 24: a feed
 * that ends early sends the hours it has, which the watch's long grid widens to fill the
 * plot (forecast_span.h), never a 68-hour payload with a short series in it. So every
 * graph series an adapter maps must reach the window: a day-max read reaches
 * reachHours(), not PEAK_HOURS alone.
 *
 * @param {?Object} [options] The fetch options (fetch-options.js); reads forecastHours.
 * @param {number} base The provider's base window (WeatherProvider#numEntries).
 * @param {number[]} lengths Each drawn series' length (provider.js GRAPH_SERIES); 0 for an
 *   absent or empty one.
 * @returns {number} The hours to send.
 */
function sendHours(options, base, lengths) {
    var span = options && options.forecastHours;
    if (!(span > FORECAST_HOURS)) {
        return (span > 0 && span < base) ? span : base;
    }
    var n = windowHours(options);
    var i;
    for (i = 0; i < lengths.length; i += 1) {
        if (lengths[i] && lengths[i] < n) { n = lengths[i]; }
    }
    return Math.max(n, Math.min(base, FORECAST_HOURS));
}

/**
 * How far a day-max series (UV, wind, gusts) reads: PEAK_HOURS (to the end of tomorrow), or
 * the graph's window when that is longer (emery's long span, 68). sendHours() sends the
 * fewest hours any drawn series holds, so a day-max read stopping at 49 would cut a 68-hour
 * payload to 49.
 *
 * @param {number} [hours] The graph's window (windowHours); FORECAST_HOURS when absent.
 * @returns {number} PEAK_HOURS..MAX_FORECAST_HOURS.
 */
function reachHours(hours) {
    return Math.max(PEAK_HOURS, hours || FORECAST_HOURS);
}

/**
 * Index of the first hourly bucket at or after the current wall-clock hour.
 * Each provider's buckets carry a different timestamp encoding, so the caller
 * hands in the accessor; a bucket whose epoch is non-finite (an unparsable
 * time) never anchors — NaN compares false.
 *
 * @param {Array} items Hourly buckets, ascending.
 * @param {number} nowEpoch Current time in epoch seconds.
 * @param {function(*): number} [epochOf] Bucket -> epoch seconds; defaults to
 *   the bucket itself (a plain epoch array).
 * @returns {number} Index of the first bucket >= the floored hour, or -1.
 */
function anchorIndex(items, nowEpoch, epochOf) {
    var hourFloor = Math.floor(nowEpoch / HOUR_SECONDS) * HOUR_SECONDS;
    var i;
    var epoch;
    for (i = 0; i < items.length; i += 1) {
        epoch = epochOf ? epochOf(items[i]) : items[i];
        if (epoch >= hourFloor) { return i; }
    }
    return -1;
}

/**
 * Remap an Open-Meteo-shaped hourly response ({hourly: {time: [...epochs],
 * <field>: [...]}}) onto the FORECAST_HOURS window starting at startTime,
 * indexed BY TIMESTAMP — the response may start earlier or later than the
 * window, and holes come back null. Shared by the Open-Meteo aux fetches and
 * the keyless air-quality fetch, which used to carry a byte-identical copy.
 *
 * @param {Object} json Parsed response.
 * @param {string} field Hourly field name to extract.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} [hours] Window length; defaults to FORECAST_HOURS.
 * @returns {Array.<(number|null)>|null} Window values, or null when malformed.
 */
function alignHourly(json, field, startTime, hours) {
    var hourly = json && json.hourly;
    var times = hourly && hourly.time;
    var series = hourly && hourly[field];
    if (!hourly || !Array.isArray(times) || !Array.isArray(series)) {
        return null;
    }
    var byTime = {};
    var i;
    for (i = 0; i < times.length; i += 1) {
        byTime[times[i]] = series[i];
    }
    var out = [];
    var h;
    var value;
    for (h = 0; h < (hours || FORECAST_HOURS); h += 1) {
        value = byTime[startTime + h * HOUR_SECONDS];
        out.push(typeof value === 'number' ? value : null);
    }
    return out;
}

/**
 * Up to `hours` values of a series (a day-max series' PEAK_HOURS), read from the
 * provider's own buckets starting at items[anchor]: the first FORECAST_HOURS
 * unconditionally (mapResponse has already checked they exist, like every other
 * series in its window), then only while each bucket is exactly the next hour —
 * a feed that thins to 3- or 6-hourly steps, or simply ends, leaves the result
 * short rather than passing a coarse sample off as an hour (localDayPeaks then
 * reports the uncovered day as unknown).
 *
 * @param {Array} items The provider's buckets, ascending.
 * @param {number} anchor Index of entry 0 in items (a valid anchorIndex result).
 * @param {number} hours Maximum series length.
 * @param {function(*): number} epochOf Bucket -> epoch seconds.
 * @param {function(*, number): number} valueOf (Bucket, its index in items) -> the
 *   series value.
 * @returns {number[]} A fresh array.
 */
function readHourly(items, anchor, hours, epochOf, valueOf) {
    var count = hourlyRun(items, anchor, hours, epochOf);
    var out = [];
    var i;
    for (i = 0; i < count; i += 1) {
        out.push(valueOf(items[anchor + i], anchor + i));
    }
    return out;
}

/**
 * How many of a provider's buckets from items[anchor] are hourly slots, up to `hours`:
 * the first FORECAST_HOURS unconditionally (mapResponse has already checked they exist),
 * then only while each bucket is exactly the next hour, so a feed that thins to 3- or
 * 6-hourly steps, or ends, stops the run. readHourly reads its values; the adapters size
 * a long graph's window with it.
 *
 * @param {Array} items The provider's buckets, ascending.
 * @param {number} anchor Index of entry 0 in items (a valid anchorIndex result).
 * @param {number} hours Maximum run length.
 * @param {function(*): number} [epochOf] Bucket -> epoch seconds; defaults to the bucket
 *   itself (a plain epoch array, anchorIndex's convention).
 * @returns {number} 0..hours.
 */
function hourlyRun(items, anchor, hours, epochOf) {
    var epoch = epochOf || function(item) { return item; };
    var startEpoch = epoch(items[anchor]);
    var n = 0;
    while (n < hours && anchor + n < items.length
        && (n < FORECAST_HOURS || epoch(items[anchor + n]) === startEpoch + n * HOUR_SECONDS)) {
        n += 1;
    }
    return n;
}

/**
 * The local midnight that opens "today" — or, with `days`, the day that many
 * after it — for a series whose entry 0 starts at startEpoch. "Today" is the day
 * of nowEpoch clamped into entry 0's hour (see localDayPeaks for why), and the
 * edges come from the phone's own calendar, so a 23 or 25 h DST day needs no
 * special case.
 *
 * @param {number} startEpoch Epoch seconds of entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds; defaults to startEpoch.
 * @param {number} [days] Days after today; 0 when absent.
 * @returns {number} That day's local midnight, in epoch seconds.
 */
function localDayStart(startEpoch, nowEpoch, days) {
    var ref = Math.min(Math.max(nowEpoch || startEpoch, startEpoch), startEpoch + HOUR_SECONDS - 1);
    var today = new Date(ref * 1000);
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + (days || 0)).getTime() / 1000;
}

/**
 * The high and the low of an hourly series per LOCAL calendar day: [the rest
 * of today, the next day], each {high, low}. Entry i is the hour starting at
 * startEpoch + i h; unsourced (non-numeric) hours are skipped, and a day with no
 * sourced hour is null. Day edges come from the phone's own calendar (local
 * midnight via Date), so a DST day of 23 or 25 hours needs no special case.
 *
 * With `whole`, the next day's is reported only when the series' last SOURCED
 * hour reaches that day's end: a feed that stops short would otherwise
 * under-report it (a peak it never reached), so it answers "unknown" instead
 * (localDayPeaks). Judging by the last sourced hour, not the array length, makes
 * both encodings of a feed end mean the same: a short array (readHourly) and a
 * full-length one padded with null (alignHourly). Without it, the next day's is
 * of the hours of it the series holds: Today's high and low reads tomorrow's
 * off the graph's 24 hours (day-peaks.js), which reach this hour tomorrow, not
 * its end.
 *
 * "Today" is the day of nowEpoch, clamped into entry 0's hour — not of
 * startEpoch alone: that hour is a UTC one, so in a :30/:45-offset zone local
 * midnight falls INSIDE it, and for the day's first 30 or 45 minutes it starts on
 * yesterday (which would hand today's peak to tomorrow). The clamp keeps a stale
 * start (a fixture replay) deterministic.
 *
 * @param {Array.<(number|null)>} series Hourly values from startEpoch.
 * @param {number} startEpoch Epoch seconds of entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds; defaults to startEpoch.
 * @param {boolean} [whole] Whether the next day is known only once the series reaches its end.
 * @returns {Array.<?{high: number, low: number}>} [today, tomorrow]; [null, null] when unusable.
 */
function localDayRange(series, startEpoch, nowEpoch, whole) {
    var days = [null, null];
    if (!series || !series.length || typeof startEpoch !== 'number' || !isFinite(startEpoch)) {
        return days;
    }
    var tomorrowStart = localDayStart(startEpoch, nowEpoch, 1);
    var dayAfterStart = localDayStart(startEpoch, nowEpoch, 2);
    var i, t, v, day;
    var lastSourced = -1;
    for (i = 0; i < series.length; i += 1) {
        t = startEpoch + i * HOUR_SECONDS;
        if (t >= dayAfterStart) { break; }
        v = series[i];
        if (typeof v !== 'number' || !isFinite(v)) { continue; }
        lastSourced = i;
        day = t < tomorrowStart ? 0 : 1;
        if (days[day] === null) { days[day] = { high: v, low: v }; }
        if (v > days[day].high) { days[day].high = v; }
        if (v < days[day].low) { days[day].low = v; }
    }
    if (whole && startEpoch + (lastSourced + 1) * HOUR_SECONDS < dayAfterStart) { days[1] = null; }
    return days;
}

/**
 * The peaks of an hourly series per LOCAL calendar day: [the rest of today,
 * the whole next day], the highs of localDayRange's days, the next day's only
 * once the series' last sourced hour reaches its end (`whole`).
 *
 * @param {Array.<(number|null)>} series Hourly values from startEpoch.
 * @param {number} startEpoch Epoch seconds of entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds; defaults to startEpoch.
 * @returns {Array.<(number|null)>} [today, tomorrow]; [null, null] when unusable.
 */
function localDayPeaks(series, startEpoch, nowEpoch) {
    return localDayRange(series, startEpoch, nowEpoch, true).map(function (day) {
        return day ? day.high : null;
    });
}

module.exports = {
    FORECAST_HOURS: FORECAST_HOURS,
    PEAK_HOURS: PEAK_HOURS,
    MAX_FORECAST_HOURS: MAX_FORECAST_HOURS,
    DAYS: DAYS,
    DAYS_STEP_HOURS: DAYS_STEP_HOURS,
    HOUR_SECONDS: HOUR_SECONDS,
    windowHours: windowHours,
    daysEnd: daysEnd,
    fetchHours: fetchHours,
    sendHours: sendHours,
    reachHours: reachHours,
    hourlyRun: hourlyRun,
    anchorIndex: anchorIndex,
    alignHourly: alignHourly,
    readHourly: readHourly,
    localDayStart: localDayStart,
    localDayRange: localDayRange,
    localDayPeaks: localDayPeaks
};
