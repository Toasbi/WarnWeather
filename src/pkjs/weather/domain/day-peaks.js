// src/pkjs/weather/domain/day-peaks.js — the fetch side of the status slots' day max
// (UV, wind, gusts, AQI; the display side is wire-units' dayMaxShown). One
// module owns it all: which metrics have one (METRICS), whether a slot shows it
// (wanted), the per-metric record of today's hours kept across fetches
// (merge/earlierPeak/load/save, below), and the *_DAY_PEAKS triples a payload
// carries (recall + addToPayload). The provider only calls in.
//
// Today's high and low (TEMP_RANGE, the Today's high and low slot) keeps the
// temperature's record by the same rule, and reads both ends of the day off it
// (earlierRange, dayRange): the hours already begun from the record, the rest from
// the forecast. Its record is the place's, whatever feed brought it (recordId).
//
// The record: the forecast for the hours of today that have already begun,
// kept across fetches, one per metric. The UV slot is the worked example
// below; the others run the same rule on their own series, in their own units
// (km/h, AQI points).
//
// The UV slot's day max holds today's peak until the reading drops below it
// (wire-units' dayMaxShown). The fetched series starts at the current hour, so on
// its own it cannot tell "at the peak" from "past it": at 16:00 with 4 now and
// nothing higher to come, was 5 reached at 13:00 or is 4 the day's best? The
// answer is in earlier fetches, whose series covered those hours while they
// were still ahead. So each fetch stores its series here, over the hours an
// earlier fetch stored: an hour keeps the value of the last fetch that saw it
// begin or still ahead, the forecast's final word on it. Hours before today's
// local midnight are dropped, so the record never outgrows today plus the
// fetched series' own reach (about 3 days of bytes at worst, ~75 values).
//
// Only the hours back to the last dip matter: the peak the slot holds is
// running when no hour since the reading last printed below it printed more
// (earlierPeak's `hold`). So a second, lower peak after a cloudy noon runs as
// its own, and a record that began mid-morning (a move, a provider switch,
// install day) still answers as soon as it holds such a dip -- by midday on
// any day with a peak, in practice. Before that, earlierPeak answers
// "unknown" and the slot keeps the plain rule (see dayMaxShown).
//
// A record belongs to one UV feed around one place: another feed's morning
// says nothing about this one's peak, and a move of more than a few tens of
// km starts a new record. A shorter one keeps it: UV is regional, and the
// record only decides whether today's peak is running or behind.

var hourlyWindow = require('./hourly-window.js');
var storageKeys = require('../../settings/domain/storage-keys.js');
var wireUnits = require('../../wire/domain/wire-units.js');

var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;
// Two fetches this close (degrees, on each axis — about 55 km of latitude)
// count as the same place: a commute keeps the record, another region does not.
// That suits UV, which is regional; a source can ask for a tighter radius
// (source.degrees) — wind, gusts and air quality change over a few km.
var SAME_PLACE_DEGREES = 0.5;

/**
 * @param {Object} source A fetch's source.
 * @returns {number} The scale its record stores values in: the metric's payload
 *     scale (source.scale — UV's tenths, the others' whole units), 10 when absent.
 */
function scaleOf(source) {
    return typeof source.scale === 'number' ? source.scale : 10;
}

/**
 * A series value as the record stores it: whole in the metric's payload scale,
 * rounded ONCE, exactly as addToPayload rounds a peak and the trend bytes round
 * the current reading. (Storing tenths of a whole-unit metric rounded twice:
 * 14.48 km/h became 14.5, then 15, one above the slot's 14.)
 *
 * @param {*} value A series value.
 * @param {Object} source The fetch's source (its scale).
 * @returns {?number} The stored value, or null when unsourced.
 */
function encode(value, source) {
    return (typeof value === 'number' && isFinite(value)) ? Math.round(value * scaleOf(source)) : null;
}

/**
 * Whether a stored record came from this provider at (about) this place, on
 * the same hourly grid as this series.
 *
 * @param {*} record Stored record.
 * @param {{id: string, lat: number, lon: number, degrees: number=}} source This
 *   fetch's source; `degrees` is its same-place radius (SAME_PLACE_DEGREES when absent).
 * @param {number} startEpoch Epoch seconds of this series' entry 0.
 * @returns {boolean} True when the record's hours can stand for this source's.
 */
function sameSource(record, source, startEpoch) {
    if (!record || typeof record !== 'object' || !Array.isArray(record.v)
        || typeof record.t !== 'number' || !isFinite(record.t)
        || typeof record.lat !== 'number' || typeof record.lon !== 'number') {
        return false;
    }
    // NaN (unknown current coordinates) fails both comparisons: no reuse.
    var degrees = typeof source.degrees === 'number' ? source.degrees : SAME_PLACE_DEGREES;
    return record.id === source.id
        && Math.abs(record.lat - source.lat) <= degrees
        && Math.abs(record.lon - source.lon) <= degrees
        && (startEpoch - record.t) % HOUR_SECONDS === 0;
}

/**
 * The record after this fetch: its series from entry 0 on, preceded by the
 * stored values of today's hours before it (same source only).
 *
 * @param {*} record Stored record, or null.
 * @param {{id: string, lat: number, lon: number}} source This fetch's source.
 * @param {Array.<(number|null)>} series This fetch's series (UV index, km/h, AQI).
 * @param {number} startEpoch Epoch seconds of series entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds.
 * @returns {{id: string, lat: number, lon: number, t: number, v: Array.<(number|null)>}}
 *   The new record: v[i] is the hour starting at t + i h, in the source's scale.
 */
function merge(record, source, series, startEpoch, nowEpoch) {
    var dayStart = hourlyWindow.localDayStart(startEpoch, nowEpoch);
    var out = { id: source.id, lat: source.lat, lon: source.lon, t: startEpoch, v: [] };
    var same = sameSource(record, source, startEpoch);
    var i, t, v, old;
    if (same) {
        for (t = startEpoch - HOUR_SECONDS; t >= dayStart; t -= HOUR_SECONDS) {
            i = (t - record.t) / HOUR_SECONDS;
            if (i < 0 || i >= record.v.length) { break; }
            out.v.unshift(record.v[i]);
            out.t = t;
        }
    }
    // The whole series, tomorrow's hours included: they become TODAY's earlier
    // hours after midnight, and during the night weather pause the evening's
    // last fetch is the only one that ever saw them ahead.
    // An hour this fetch did not source (a failed auxiliary call, a feed gap)
    // keeps the value an earlier fetch stored for it: a null would otherwise
    // outlive the fetch and leave every later walk back across it "unknown".
    for (i = 0; i < series.length; i += 1) {
        v = encode(series[i], source);
        if (v === null && same) {
            old = (startEpoch + i * HOUR_SECONDS - record.t) / HOUR_SECONDS;
            if (old >= 0 && old < record.v.length) { v = record.v[old]; }
        }
        out.v.push(v);
    }
    return out;
}

/**
 * The peak of today's hours before entry 0 since the reading last printed
 * below `hold` — what the UV slot needs to know whether the peak it would hold
 * is running (nothing since that dip printed more) or behind it. The walk goes
 * back hour by hour from entry 0 and stops at the first hour that prints below
 * `hold` (a dip: the hours before it belong to an earlier peak) or at today's
 * midnight. Whole numbers, as the slot prints them.
 *
 * @param {*} record Stored record (before or after this fetch's merge).
 * @param {{id: string, lat: number, lon: number}} source This fetch's source.
 * @param {number} startEpoch Epoch seconds of the series' entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds.
 * @param {?number} hold The peak the slot would hold (the rest of today's), in
 *   the series' unit; null when today has none.
 * @param {function(number): number} [toShown] Series value -> the whole number
 *   the slot prints (wind: in the user's unit); defaults to rounding. A dip is
 *   judged on these, as dayMaxShown judges the peaks.
 * @returns {?number} The peak in the series' unit; 0 when no hour came between
 *   the last dip (or midnight) and entry 0; null when unknown — no peak to hold,
 *   the record is another source's, or it misses an hour before a dip is found.
 */
function earlierPeak(record, source, startEpoch, nowEpoch, hold, toShown) {
    if (typeof hold !== 'number' || !isFinite(hold)) { return null; }
    var shown = toShown || Math.round;
    var scale = scaleOf(source);
    var holdWhole = shown(encode(hold, source) / scale);   // as dayMaxShown reads the payload peak
    var dayStart = hourlyWindow.localDayStart(startEpoch, nowEpoch);
    var count = Math.floor((startEpoch - dayStart) / HOUR_SECONDS);
    if (count <= 0) { return 0; }
    if (!sameSource(record, source, startEpoch)) { return null; }
    var peak = 0;
    var m, i, v;
    for (m = 1; m <= count; m += 1) {
        i = (startEpoch - m * HOUR_SECONDS - record.t) / HOUR_SECONDS;
        if (i < 0 || i >= record.v.length) { return null; }
        v = record.v[i];
        if (typeof v !== 'number') { return null; }
        if (shown(v / scale) < holdWhole) { break; }
        if (v > peak) { peak = v; }
    }
    return peak / scale;
}

/**
 * The high and low of today's hours before entry 0 that a record holds, from
 * local midnight on. A day max walks back to a dip and answers "unknown" at a
 * missing hour (earlierPeak); a missing hour here only narrows the range to
 * the hours the record knows (install day, a move, another feed).
 *
 * @param {*} record Stored record (after this fetch's merge).
 * @param {{id: string, lat: number, lon: number}} source This fetch's source.
 * @param {number} startEpoch Epoch seconds of the series' entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds.
 * @returns {?{high: number, low: number}} In the series' unit; null when the
 *   record holds none of those hours (today's first hour, another source's record).
 */
function earlierRange(record, source, startEpoch, nowEpoch) {
    if (!sameSource(record, source, startEpoch)) { return null; }
    var scale = scaleOf(source);
    var count = Math.floor((startEpoch - hourlyWindow.localDayStart(startEpoch, nowEpoch)) / HOUR_SECONDS);
    var high = null;
    var low = null;
    var m, i, v;
    for (m = 1; m <= count; m += 1) {
        i = (startEpoch - m * HOUR_SECONDS - record.t) / HOUR_SECONDS;
        v = (i >= 0 && i < record.v.length) ? record.v[i] : null;
        if (typeof v !== 'number') { continue; }
        if (high === null || v > high) { high = v; }
        if (low === null || v < low) { low = v; }
    }
    return high === null ? null : { high: high / scale, low: low / scale };
}

/**
 * Today's high and low: of the hours already begun (earlierRange's) and of the
 * series' own hours up to local midnight. "Today" is localDayPeaks' (the day of
 * nowEpoch, clamped into entry 0's hour).
 *
 * @param {Array.<(number|null)>} series Hourly values from startEpoch.
 * @param {number} startEpoch Epoch seconds of entry 0.
 * @param {number} [nowEpoch] Current time in epoch seconds.
 * @param {?{high: number, low: number}} earlier earlierRange's; null for none.
 * @returns {?Array.<number>} [high, low] in the series' unit; null when no hour
 *   of today holds a value.
 */
function dayRange(series, startEpoch, nowEpoch, earlier) {
    var tomorrowStart = hourlyWindow.localDayStart(startEpoch, nowEpoch, 1);
    var high = earlier ? earlier.high : null;
    var low = earlier ? earlier.low : null;
    var i, v;
    for (i = 0; i < series.length && startEpoch + i * HOUR_SECONDS < tomorrowStart; i += 1) {
        v = series[i];
        if (typeof v !== 'number' || !isFinite(v)) { continue; }
        if (high === null || v > high) { high = v; }
        if (low === null || v < low) { low = v; }
    }
    return high === null ? null : [high, low];
}

// The metrics with a day max, one row each: the provider series it reads (the
// day-max ones reach hourly-window's PEAK_HOURS, past the graph's window), the
// scale its peaks are encoded in (UV in tenths, the rest whole; the payload key
// is wire-units' dayMaxPeaksKey), the record's storage key, the provider field
// naming its feed (records are keyed by feed: DWD's UV is Open-Meteo's), and
// its same-place radius (`degrees`: UV is regional, wind/gusts/air quality
// change over a few km). A metric with a `feedField` has no peaks without that
// feed — AQI from WAQI is the current reading, not a forecast. A `wind` metric
// judges its hours in the user's wind unit (provider.options.windUnits).
var METRICS = [
    { code: 'uv', series: 'uvTrend', scale: 10, degrees: 0.5, reading: 'uv',
        storageKey: storageKeys.UV_DAY_RECORD_KEY },
    { code: 'wind', series: 'windTrend', scale: 1, degrees: 0.1, wind: true, reading: 'wind',
        storageKey: storageKeys.WIND_DAY_RECORD_KEY },
    { code: 'gust', series: 'gustTrend', scale: 1, degrees: 0.1, wind: true, reading: 'gust',
        storageKey: storageKeys.GUST_DAY_RECORD_KEY },
    { code: 'aqi', series: 'aqiTrend', scale: 1, degrees: 0.1,
        storageKey: storageKeys.AQI_DAY_RECORD_KEY, feedField: 'aqiFeedId' }
];

// Today's high and low, a row of its own: it judges no peak (no triple) and needs
// no longer request, since a forecast's own hours reach today's midnight. The
// temperature, in tenths of °F, around a place as wide as UV's (SAME_PLACE_DEGREES):
// a commute keeps the morning's low. And kept by place alone (`byPlace`, recordId):
// every feed's temperature is the same air, so a temperature source that fails once,
// or another Provider, keeps the hours already begun.
var TEMP_RANGE = { code: 'highLow', series: 'tempTrend', scale: 10, byPlace: true, reading: 'temperature',
    storageKey: storageKeys.TEMP_DAY_RECORD_KEY };

/**
 * Whether a slot shows this metric's peak or its alert is on
 * (provider.options.dayPeakCodes, built per fetch by fetch-options.js from
 * forecast-series.js dayPeakCodes; all of them when unset, or when the provider
 * carries no options — the fail-safe direction, like fetchFeels) — the gate on
 * its record, its payload triple and its providers' longer requests. For
 * today's high and low, the gate on its record and its TEMP_DAY_RANGE.
 *
 * @param {Object} provider The fetching provider (reads .options.dayPeakCodes).
 * @param {string} code 'uv' | 'wind' | 'gust' | 'aqi' | 'highLow'.
 * @returns {boolean}
 */
function wanted(provider, code) {
    var codes = provider && provider.options && provider.options.dayPeakCodes;
    return !codes || codes.indexOf(code) !== -1;
}

/**
 * The feed a metric's series comes from — what its record is keyed by: the
 * provider its reading came from (provider.feeds, which the fetch names:
 * fetch-sources.js; a fill's, or a reading pick), else the fetching
 * provider's own. A metric with a feedField (AQI) reads that field alone,
 * and has none from WAQI: null, no day max at all.
 *
 * @param {Object} provider The fetching provider.
 * @param {Object} metric A METRICS row, or TEMP_RANGE.
 * @returns {?string}
 */
function feedOf(provider, metric) {
    if (metric.feedField) { return provider[metric.feedField] || null; }
    return (provider.feeds && provider.feeds[metric.reading]) || provider.id;
}

/**
 * What a row's record is keyed by besides the place: its feed (feedOf), or for a
 * row kept by place alone (TEMP_RANGE's `byPlace`) its code, which every feed shares.
 *
 * @param {Object} provider The fetching provider.
 * @param {Object} row A METRICS row, or TEMP_RANGE.
 * @returns {?string} null for a metric with no feed (feedOf).
 */
function recordId(provider, row) {
    return row.byPlace ? row.code : feedOf(provider, row);
}

/**
 * Whether this fetch keeps a row's record: a slot shows it (or its alert is
 * on), and the provider sourced its series (and feed).
 *
 * @param {Object} provider The fetching provider.
 * @param {Object} row A METRICS row, or TEMP_RANGE.
 * @returns {boolean}
 */
function keeps(provider, row) {
    var series = provider[row.series];
    return wanted(provider, row.code) && Boolean(series && series.length)
        && Boolean(recordId(provider, row)) && typeof provider.startTime === 'number';
}

/**
 * The metrics this fetch computes a day max for (keeps).
 *
 * @param {Object} provider The fetching provider.
 * @returns {Object[]} METRICS rows.
 */
function active(provider) {
    return METRICS.filter(function (metric) { return keeps(provider, metric); });
}

/**
 * Read every kept row's record: for a day max, the peak of today's hours
 * already begun, back to the last one below today's remaining peak; for today's
 * high and low, the range of those hours (both for addToPayload). And the
 * record with this fetch's series added (for the caller to save once the fetch
 * is known to be current). Each row on its own: a storage failure leaves that
 * slot on its plain rule and the others untouched.
 *
 * @param {Object} provider The fetching provider (series, startTime, feeds,
 *   options.windUnits).
 * @param {number|string} lat Latitude of this fetch (manual ones arrive as strings).
 * @param {number|string} lon Longitude of this fetch.
 * @param {number} nowEpoch The fetch's time, in epoch seconds.
 * @param {function(string): *} load Reads a metric's stored record by its storage key
 *   (weather/adapter/day-peaks-store.js load); null when there is none.
 * @returns {{earlier: Object, records: Array.<{storageKey: string, record: Object}>}}
 *   earlier: metric code -> peak, and 'highLow' -> earlierRange's (null when unknown).
 */
function recall(provider, lat, lon, nowEpoch, load) {
    var out = { earlier: {}, records: [] };
    // A provider without options judges wind in km/h, the fetch-options default.
    var windUnits = provider.options && provider.options.windUnits;
    /**
     * Merge a row's stored record with this fetch's series, and read what came before.
     * @param {Object} row A METRICS row, or TEMP_RANGE.
     * @param {function(Object, Object): *} readEarlier (merged record, source) -> its `earlier`.
     * @returns {void}
     */
    function read(row, readEarlier) {
        var source = { id: recordId(provider, row), lat: Number(lat), lon: Number(lon),
            degrees: row.degrees, scale: row.scale };
        try {
            var record = merge(load(row.storageKey), source, provider[row.series], provider.startTime, nowEpoch);
            out.earlier[row.code] = readEarlier(record, source);
            out.records.push({ storageKey: row.storageKey, record: record });
        }
        catch (ex) {
            out.earlier[row.code] = null;
            console.log('[!] Reading the ' + row.code + ' day record failed: ' + ex.message);
        }
    }
    active(provider).forEach(function (metric) {
        // As dayMaxShown prints them: a wind peak is whole km/h, then the user's unit.
        var toShown = metric.wind ? function (kmh) {
            return wireUnits.kmhToDisplay(Math.round(kmh), windUnits);
        } : null;
        read(metric, function (record, source) {
            var rest = hourlyWindow.localDayPeaks(provider[metric.series], provider.startTime, nowEpoch)[0];
            return earlierPeak(record, source, provider.startTime, nowEpoch, rest, toShown);
        });
    });
    if (keeps(provider, TEMP_RANGE)) {
        read(TEMP_RANGE, function (record, source) {
            return earlierRange(record, source, provider.startTime, nowEpoch);
        });
    }
    return out;
}

/**
 * Add each active metric's *_DAY_PEAKS triple to a payload: [rest of today's
 * peak, tomorrow's, today's hours already begun back to the last dip], null
 * when unknown. The first two are read off the FULL series — it reaches
 * PEAK_HOURS, past the graph's 24 h; the clock picks which local day is today.
 * The third is recall's (`earlier`).
 * And today's high and low, while its record is kept: TEMP_DAY_RANGE, [high,
 * low] in °F, unrounded like CURRENT_TEMP (formatTemp rounds once, in the
 * display unit); absent when no hour of today holds a temperature.
 * Transient PKJS-only: the status bake reads them, render-payload.js removes them.
 *
 * @param {Object} payload The weather payload (mutated).
 * @param {Object} provider The fetching provider.
 * @param {?Object} earlier recall().earlier; null = every third entry unknown,
 *   and the high and low only the rest of today's.
 * @param {number} nowEpoch The payload's time, in epoch seconds.
 * @returns {void}
 */
function addToPayload(payload, provider, earlier, nowEpoch) {
    var range = keeps(provider, TEMP_RANGE) ? dayRange(provider[TEMP_RANGE.series], provider.startTime,
        nowEpoch, earlier ? earlier[TEMP_RANGE.code] : null) : null;
    if (range) { payload.TEMP_DAY_RANGE = range; }
    active(provider).forEach(function (metric) {
        var before = earlier ? earlier[metric.code] : null;
        payload[wireUnits.dayMaxPeaksKey(metric.code)] =
            hourlyWindow.localDayPeaks(provider[metric.series], provider.startTime, nowEpoch)
                .concat([typeof before === 'number' ? before : null])
                .map(function (peak) {
                    if (peak === null) { return null; }
                    // UV's tenths and the wind/gust km/h stay a byte, like the trend
                    // bytes they are compared with (a 270 km/h gust against a trend
                    // capped at 255 would read as still to come); AQI reaches 500.
                    return metric.code === 'aqi' ? Math.round(peak)
                        : wireUnits.clampByte(peak * metric.scale);
                });
    });
}

module.exports = {
    METRICS: METRICS,
    TEMP_RANGE: TEMP_RANGE,
    wanted: wanted,
    recall: recall,
    addToPayload: addToPayload,
    merge: merge,
    earlierPeak: earlierPeak,
    earlierRange: earlierRange,
    dayRange: dayRange
};
