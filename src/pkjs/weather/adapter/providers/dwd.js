var WeatherProvider = require('../provider.js');
var request = WeatherProvider.request;
var failure = WeatherProvider.failure;
var feelsLike = require('../../domain/feels-like.js');
var feelsLikeF = feelsLike.feelsLikeF;
var feelsLikeFromDewF = feelsLike.feelsLikeFromDewF;
var condition = require('../../domain/condition.js');

var BRIGHTSKY_BASE = require('./brightsky.js').BASE_URL;
var MAX_DIST_METERS = 500000;
var hourlyWindow = require('../../domain/hourly-window.js');
var dayPeaks = require('../../domain/day-peaks.js');
var FORECAST_HOURS = hourlyWindow.FORECAST_HOURS;
var PEAK_HOURS = hourlyWindow.PEAK_HOURS;
var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;
var HOUR_MS = HOUR_SECONDS * 1000;
// Shared unit helpers (wire-units.js owns them; local aliases keep call sites).
var celsiusToFahrenheit = require('../../../wire/domain/wire-units.js').celsiusToFahrenheit;
var normalizeBearing = require('../../../wire/domain/wire-units.js').normalizeBearing;

/**
 * Steadman feels-like °F for one Brightsky hourly record (temperature °C,
 * wind_speed km/h — no API feels-like field). Moisture comes from
 * relative_humidity when present, else dew_point: Brightsky FORECAST (MOSMIX)
 * records return relative_humidity null on every hour but always carry
 * dew_point (verified live 2026-08-16) — without the dew route the whole
 * series silently fell back to the plain temp and the feels curve rendered
 * invisibly underneath the temp curve. No moisture data at all → plain temp
 * so the series stays numeric; missing wind reads 0 (the windTrend convention).
 *
 * @param {Object} e Brightsky hourly weather record.
 * @returns {number} Feels-like (or actual, as fallback) temperature in °F.
 */
function hourFeels(e) {
    var tempF = celsiusToFahrenheit(e.temperature);
    var windKmh = e.wind_speed || 0;
    var feels = feelsLikeF(tempF, e.relative_humidity, windKmh);
    if (feels === null && typeof e.dew_point === 'number') {
        feels = feelsLikeFromDewF(tempF, celsiusToFahrenheit(e.dew_point), windKmh);
    }
    return feels === null ? tempF : feels;
}

/**
 * Dew point in °F for one Brightsky record, or null when the record omits it.
 * Brightsky reports dew_point in °C; °F is the repo's internal temperature unit
 * (currentTemp/feelsTrend), so convert at this boundary. The value is already in
 * hand — hourFeels leans on it whenever relative_humidity is null — so sourcing
 * the dew slot costs no request and no extra parsing. Null (not NaN) on a record
 * without it, so the slot degrades to '--' instead of rendering garbage.
 *
 * @param {Object} e Brightsky hourly weather record.
 * @returns {number|null} Dew point in °F, or null when unsourced.
 */
function hourDewF(e) {
    return typeof e.dew_point === 'number' ? celsiusToFahrenheit(e.dew_point) : null;
}

/**
 * Wind bearing for one Brightsky hourly record.
 *
 * @param {Object} e Brightsky hourly weather record.
 * @returns {number|null} Bearing in [0, 360), or null when unsourced.
 */
function hourBearing(e) {
    return normalizeBearing(e.wind_direction);
}

/**
 * Wind bearing from the /current_weather record. Like the wind speed, the
 * observation reports no plain `wind_direction` — only 10/30/60-minute means —
 * so walk the same shortest-window-present ladder currentFeelsFrom uses.
 *
 * @param {Object} current Brightsky current_weather `weather` record.
 * @returns {number|null} Bearing in [0, 360), or null when unsourced.
 */
function currentBearingFrom(current) {
    var degrees = typeof current.wind_direction_10 === 'number' ? current.wind_direction_10
        : (typeof current.wind_direction_30 === 'number' ? current.wind_direction_30
            : current.wind_direction_60);
    return normalizeBearing(degrees);
}

/**
 * Feels-like °F from the Brightsky /current_weather record, or null when the
 * inputs are missing (→ FEELS_CURRENT omitted, temp slot degrades). Unlike the
 * hourly feed, current_weather reports wind only as 10/30/60-minute means —
 * take the shortest window present (verified live 2026-08-16).
 *
 * @param {Object} current Brightsky current_weather `weather` record.
 * @returns {number|null} Feels-like temperature in °F, or null.
 */
function currentFeelsFrom(current) {
    if (typeof current.temperature !== 'number') {
        return null;
    }
    var windKmh = typeof current.wind_speed_10 === 'number' ? current.wind_speed_10
        : (typeof current.wind_speed_30 === 'number' ? current.wind_speed_30
            : current.wind_speed_60);
    var tempF = celsiusToFahrenheit(current.temperature);
    var feels = feelsLikeF(tempF, current.relative_humidity, windKmh);
    if (feels === null && typeof current.dew_point === 'number') {
        // Observation records usually carry RH, but degrade the same way the
        // hourly feed does when a station omits it.
        feels = feelsLikeFromDewF(tempF, celsiusToFahrenheit(current.dew_point), windKmh);
    }
    return feels;
}

/**
 * The weather condition (condition.js) from the /current_weather record: its
 * icon, else its condition, the rain or snow graded by the last hour's
 * precipitation (precipitation_60).
 *
 * @param {Object} current Brightsky current_weather `weather` record.
 * @returns {?string} A condition id, or null when the record names none.
 */
function currentConditionFrom(current) {
    return condition.fromBrightsky(current.icon, current.condition, current.precipitation_60);
}

/**
 * The weather condition (condition.js) a forecast record names for the hour
 * ENDING at its stamp: its icon, else its condition, the rain or snow graded by
 * its precipitation. All three are that preceding hour's: Brightsky derives the
 * icon and the condition from the record's precipitation, which covers the 60
 * minutes before the stamp (slotRecords).
 *
 * @param {Object} e Brightsky hourly weather record.
 * @returns {?string} A condition id, or null when the record names none.
 */
function hourCondition(e) {
    return condition.fromBrightsky(e.icon, e.condition, e.precipitation);
}

/**
 * The relative humidity of a Brightsky record, in percent: an observation's, or a
 * forecast record's, which MOSMIX leaves null on every hour (hourFeels).
 *
 * @param {Object} e Brightsky weather record.
 * @returns {?number} The humidity, or null when the record has none.
 */
function humidityOf(e) {
    return typeof e.relative_humidity === 'number' ? e.relative_humidity : null;
}

/**
 * The current conditions read off the current hour's forecast record, for a
 * place with no observing station within MAX_DIST_METERS (withDwdCurrent): the
 * temperature, feels-like (hourFeels) and bearing (hourBearing) the hourly
 * series read from slot 0's own record, so the current values match the graph's
 * first slot, and its humidity, which MOSMIX leaves out. Its weather condition is
 * the forecast's, as for an observation that names none (mapForecast).
 *
 * @param {Object} e Brightsky hourly weather record (slot 0's own).
 * @param {boolean} fetchFeels options.fetchFeels: the Steadman arithmetic runs
 *   only when the feels-like is wanted (mapForecast's compute-skip).
 * @returns {{tempF: number, feelsF: ?number, bearing: (number|null), condition: null,
 *   humidity: ?number}} Shaped like withDwdCurrent's observation.
 */
function currentFromHour(e, fetchFeels) {
    return {
        tempF: celsiusToFahrenheit(e.temperature),
        feelsF: fetchFeels ? hourFeels(e) : null,
        bearing: hourBearing(e),
        condition: null,
        humidity: humidityOf(e)
    };
}

/**
 * ISO 8601 forecast window starting at the current wall-clock hour and
 * covering the graph's hours + 1 buckets (FORECAST_HOURS, or emery's 26 or 68
 * hours; or to the end of tomorrow, whichever is later). Brightsky returns `hourly[0]` as the
 * bucket whose timestamp >= `date`, so anchoring `date` at the hour
 * boundary keeps `hourly[0]` on the bucket the user is currently inside.
 * `last_date` is inclusive, so ending it the graph's hours on returns one record
 * past the window: the one stamped at the last slot's END, which carries that
 * slot's preceding-hour rain, chance and gust (see slotRecords). While a wind
 * or gust slot shows its day max it runs on to the end of local tomorrow
 * where that is later: only wind and gusts read on (peakTail). At 24 h it
 * always is (the end of tomorrow + 1 h is never under start + 24 h); at the long
 * span's 68 h it never is (the end of tomorrow + 1 h is at most start + 49 h).
 *
 * @param {boolean} peak Whether a wind or gust slot shows its day max.
 * @param {number} [hours] The graph's window (hourly-window.js windowHours);
 *   FORECAST_HOURS when absent.
 * @returns {{ start: string, end: string }} ISO timestamps.
 */
function forecastWindow(peak, hours) {
    var nowMs = Date.now();
    var startMs = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
    var endMs = startMs + (hours || FORECAST_HOURS) * HOUR_MS;
    if (peak) {
        // The day max reads no further than the end of local tomorrow
        // (localDayPeaks), plus the record after it that holds the last gust.
        endMs = Math.max(endMs,
            hourlyWindow.localDayStart(startMs / 1000, Math.floor(nowMs / 1000), 2) * 1000 + HOUR_MS);
    }
    return {
        start: new Date(startMs).toISOString(),
        end: new Date(endMs).toISOString()
    };
}

/**
 * Wind and gusts for the hours after the graph's slots (from `from`: 24, or emery's
 * 26 or 68), out to PEAK_HOURS — what the wind and gust slots' day
 * max reads past the graph. From 68 there is nothing to add: the slots already
 * run past PEAK_HOURS.
 * Paired by timestamp like slotRecords (wind from the hour's own record, the
 * gust from the one an hour on), but a record Brightsky does not return reads
 * as null rather than carrying the previous hour forward: past the graph a
 * made-up hour could only invent a peak, and localDayPeaks treats a null tail
 * as the end of the feed.
 *
 * @param {Object} byEpoch Brightsky records by epoch second (recordsByEpoch).
 * @param {number} startEpoch Epoch seconds of slot 0.
 * @param {number} from The first hour past the graph's slots (the slot count).
 * @returns {{wind: Array.<(number|null)>, gust: Array.<(number|null)>}} km/h.
 */
function peakTail(byEpoch, startEpoch, from) {
    var wind = [];
    var gust = [];
    var i, own, next;
    for (i = from; i < PEAK_HOURS; i += 1) {
        own = byEpoch[startEpoch + i * HOUR_SECONDS];
        next = byEpoch[startEpoch + (i + 1) * HOUR_SECONDS];
        wind.push(own && typeof own.wind_speed === 'number' ? own.wind_speed : null);
        gust.push(next && typeof next.wind_gust_speed === 'number' ? next.wind_gust_speed : null);
    }
    return { wind: wind, gust: gust };
}

/**
 * Whether a wind or gust slot shows its day max — the only reason to read
 * Brightsky past the graph's window.
 *
 * @param {Object} provider The DWD provider.
 * @returns {boolean}
 */
function windPeaksWanted(provider) {
    return dayPeaks.wanted(provider, 'wind') || dayPeaks.wanted(provider, 'gust');
}

/**
 * Brightsky records keyed by their timestamp's epoch second — the lookup both
 * slotRecords and peakTail pair by, built once per fetch.
 *
 * @param {Object[]} hourly Brightsky `weather` records.
 * @returns {Object} Epoch second -> record.
 */
function recordsByEpoch(hourly) {
    var byEpoch = {};
    for (var i = 0; i < hourly.length; i += 1) {
        byEpoch[Math.floor(Date.parse(hourly[i].timestamp) / 1000)] = hourly[i];
    }
    return byEpoch;
}

/**
 * Each forecast slot's two Brightsky records, both looked up BY TIMESTAMP.
 *
 * `own[i]` is the record stamped startTime + i h: the slot's instants
 * (temperature, wind speed, pressure, dew point, bearing, feels), drawn on
 * tick i.
 *
 * `following[i]` is the record stamped startTime + (i + 1) h: the slot's
 * PRECEDING-HOUR values. Brightsky reports precipitation,
 * precipitation_probability and wind_gust_speed for the 60 minutes BEFORE a
 * record's timestamp, but the watch draws slot i as the hour STARTING at
 * startTime + i h (bar i sits right of tick i). Read from the slot's own
 * record, every shower landed an hour late and the current-hour bar showed the
 * hour that had just ended. (The settings page's Weather tab re-stamps the
 * same fields the same way, weather-tab-model.js's startHourFields, so a tap
 * on 14:00 there reads the hour this slot shows.)
 *
 * Both halves pair by timestamp, not by index, so a record Brightsky skips
 * cannot slide every later hour — and cannot pair one slot's rain with the
 * next hour's temperature. A skipped `own` record carries the previous hour's
 * forward (slot 0's is hourly[0] itself, so there is always one): a null
 * temperature would draw as 0 °F. A missing `following` record — the end of
 * the MOSMIX horizon, a short response, a skip — comes back null, which the
 * caller reads as no rain / no gust.
 *
 * @param {Object[]} hourly Brightsky `weather` records, ascending.
 * @param {Object} byEpoch The same records by epoch second (recordsByEpoch).
 * @param {number} startEpoch Epoch seconds of slot 0 (hourly[0]'s timestamp).
 * @param {number} count Number of slots to pair.
 * @returns {{own: Object[], following: Array.<(Object|null)>}} One record per
 *   slot each (`following` entries may be null).
 */
function slotRecords(hourly, byEpoch, startEpoch, count) {
    var own = [];
    var following = [];
    var i;
    var record;
    for (i = 0; i < count; i += 1) {
        record = byEpoch[startEpoch + i * HOUR_SECONDS] || (i > 0 ? own[i - 1] : hourly[0]);
        own.push(record);
        following.push(byEpoch[startEpoch + (i + 1) * HOUR_SECONDS] || null);
    }
    return { own: own, following: following };
}

/**
 * Map Brightsky's forecast records, with the current observation when there is
 * one, into adoptMapped's shape (WeatherProvider.MAPPED_KEYS).
 *
 * @param {Object} provider The DWD provider (reads options).
 * @param {Object[]} hourly Brightsky `weather` records, ascending (non-empty).
 * @param {?{tempF: number, feelsF: ?number, bearing: ?number, condition: ?string,
 *   humidity: ?number}} observed The observation (withDwdCurrent), or null when no station
 *   is near enough.
 * @returns {Object} The mapped forecast.
 */
function mapForecast(provider, hourly, observed) {
    var startEpoch = Math.floor(Date.parse(hourly[0].timestamp) / 1000);
    // The window asks for records out to PEAK_HOURS (forecastWindow);
    // the slots themselves stop at the graph's window (FORECAST_HOURS, or
    // emery's 26 or 68) so every series agrees
    // on its length (wind and gusts read on, peakTail below). A response short of that (fewer records than slots)
    // stays short, so hasValidData still rejects it.
    // Instants (temperature, wind speed, pressure, dew point, bearing)
    // read the slot's own record; the preceding-hour totals read the
    // record one hour on (slotRecords).
    var byEpoch = recordsByEpoch(hourly);
    var paired = slotRecords(hourly, byEpoch, startEpoch,
        Math.min(hourly.length, hourlyWindow.fetchHours(provider.options, startEpoch)));
    var slots = paired.own;
    var following = paired.following;
    // Steadman-computed (no Brightsky feels field): the most expensive
    // feels path of any provider — an exp() per hour — so the arithmetic
    // is skipped when options.fetchFeels is off. That is only a
    // compute-skip; adoptMapped applies the semantic fetchFeels gate on
    // top. No humidityTrend key, so adoptMapped ships this series
    // verbatim under either feelsFormula (the humidity branch would
    // back-fill temp under 'provider' and change DWD's numbers).
    var fetchFeels = provider.options.fetchFeels;
    // No observation (no station within max_dist): the current hour's forecast
    // record stands in, slot 0's own, the one the graph's first slot draws.
    var current = observed || currentFromHour(slots[0], fetchFeels);
    var mapped = {
        tempTrend: slots.map(function(e) { return celsiusToFahrenheit(e.temperature); }),
        // An hour Brightsky names no chance for is null, as Met.no's: the graph draws it as 0
        // (buildPayload).
        precipTrend: following.map(function(e) {
            return e && typeof e.precipitation_probability === 'number' ? e.precipitation_probability / 100 : null;
        }),
        rainTrend: following.map(function(e) { return e ? e.precipitation : 0; }),
        windTrend: slots.map(function(e) { return e.wind_speed || 0; }), // Brightsky wind_speed is km/h
        gustTrend: following.map(function(e) { return (e && e.wind_gust_speed) || 0; }), // Brightsky wind_gust_speed is km/h
        pressureTrend: slots.map(function(e) { return e.pressure_msl || 0; }), // Brightsky pressure_msl is sea-level hPa; 0 → forecast-series rejects the series
        cloudTrend: slots.map(function(e) { return e.cloud_cover || 0; }), // Brightsky cloud_cover is total %
        // Dew point rides along free: Brightsky returns the full field set, so
        // this is the same value hourFeels already reads. Ungated by fetchFeels
        // — the dew slot is independent of the feels curve and costs no math.
        dewTrend: slots.map(hourDewF), // °F, null where unsourced
        windDirTrend: slots.map(hourBearing), // degrees 0-359, "comes from"
        // Each hour's condition (the days read it), from the record an hour on, which covers
        // the hour as its rain does.
        conditionTrend: following.map(function(e) { return e ? hourCondition(e) : null; }),
        feelsTrend: fetchFeels ? slots.map(hourFeels) : [],
        currentFeels: fetchFeels ? current.feelsF : null,
        startTime: startEpoch,
        currentTemp: current.tempF,
        // The observation's relative humidity, %; none without a station near (MOSMIX).
        currentHumidity: current.humidity,
        // The observation's; where it names none (no station near, or a station whose
        // record has neither icon nor condition), the forecast's for the hour now: the
        // record an hour on, which covers it, where slot 0's rain comes from too.
        currentCondition: current.condition || (following[0] ? hourCondition(following[0]) : null)
    };
    // MOSMIX can omit the bearing on the hour we are inside (it already
    // omits relative_humidity there); the live observation carries it, so
    // fill just that gap. The forecast wins whenever it has a value: the
    // arrow annotates windTrend[0], which is the forecast, so the speed and
    // the direction it points must come from the same record.
    if (mapped.windDirTrend[0] === null && typeof current.bearing === 'number') {
        mapped.windDirTrend[0] = current.bearing;
    }
    // The day-max series read on past the graph (hourly-window.js
    // PEAK_HOURS) while a wind or gust slot shows its day max (the
    // window reached that far, forecastWindow); getPayload cuts them
    // back to the graph's window. Built on `mapped`, so adoptMapped
    // takes the full series in one step.
    if (slots.length >= FORECAST_HOURS
        && windPeaksWanted(provider)) {
        var tail = peakTail(byEpoch, startEpoch, slots.length);
        mapped.windTrend = mapped.windTrend.concat(tail.wind);
        mapped.gustTrend = mapped.gustTrend.concat(tail.gust);
    }
    return mapped;
}

var DwdProvider = function() {
    this._super.call(this);
    this.name = 'Brightsky (Deutscher Wetterdienst)';
    this.shortName = 'DWD';
    this.id = 'dwd';
};

DwdProvider.prototype = Object.create(WeatherProvider.prototype);
DwdProvider.prototype.constructor = DwdProvider;
DwdProvider.prototype._super = WeatherProvider;

/**
 * Brightsky's hourly records for the place (/weather), from the nearest source
 * within MAX_DIST_METERS. A 404 is Brightsky finding no source that near: DWD
 * has no forecast for the place, so the failure is marked noCoverage.
 *
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {function(*)} callback Receives the response's `weather` records.
 * @param {Function} onFailure Receives a failure() object.
 * @returns {void}
 */
DwdProvider.prototype.withDwdForecast = function(lat, lon, callback, onFailure) {
    // Through the days' end while a screen shows a days graph or Daily summary (fetchHours).
    var win = forecastWindow(windPeaksWanted(this), hourlyWindow.fetchHours(this.options, Math.floor(Date.now() / 1000)));
    var url = BRIGHTSKY_BASE + '/weather'
        + '?lat=' + lat
        + '&lon=' + lon
        + '&date=' + encodeURIComponent(win.start)
        + '&last_date=' + encodeURIComponent(win.end)
        + '&max_dist=' + MAX_DIST_METERS;
    request(url, 'GET', function(response) {
        var hourly;
        // Only the parse: a parse error means an unreadable answer, which
        // notices.js counts as DWD failing, so nothing further down may raise it.
        try {
            hourly = JSON.parse(response).weather;
        }
        catch (ex) {
            onFailure(failure('provider_data', 'dwd_forecast_parse_error'));
            return;
        }
        callback(hourly);
    }, function(error) {
        console.log('[!] DWD forecast request failed: ' + JSON.stringify(error));
        var lost = failure('provider_data', 'dwd_forecast_' + error.code);
        // The coverage notice's mark (notices.js); the stage and code stay as they are.
        if (error.code === 'status_404') { lost.noCoverage = true; }
        onFailure(lost);
    });
};

/**
 * Brightsky's latest observation near the place (/current_weather): its
 * temperature, feels-like, wind bearing, weather condition and humidity. A 404 is
 * Brightsky finding no station within MAX_DIST_METERS (far from Germany, where
 * /weather still has a MOSMIX forecast): that calls back null, and the update
 * goes on with the current hour's forecast in its place (mapForecast). Every
 * other failure (a timeout, a 5xx, no connection, an unreadable answer) fails
 * the update.
 *
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {function(?{tempF: number, feelsF: ?number, bearing: ?number, condition: ?string,
 *   humidity: ?number})} callback Receives the observation (°F; feels-like °F or null;
 *   bearing in [0, 360) or null; a condition.js id or null; relative humidity % or null),
 *   or null when no station is near enough.
 * @param {Function} onFailure Receives a failure() object.
 * @returns {void}
 */
DwdProvider.prototype.withDwdCurrent = function(lat, lon, callback, onFailure) {
    var url = BRIGHTSKY_BASE + '/current_weather'
        + '?lat=' + lat
        + '&lon=' + lon
        + '&max_dist=' + MAX_DIST_METERS;
    request(url, 'GET', function(response) {
        var current;
        var observed;
        // Only the parse and the record's reading, as in withDwdForecast.
        try {
            current = JSON.parse(response).weather;
            observed = {
                tempF: celsiusToFahrenheit(current.temperature),
                feelsF: currentFeelsFrom(current),
                bearing: currentBearingFrom(current),
                condition: currentConditionFrom(current),
                humidity: humidityOf(current)
            };
        }
        catch (ex) {
            onFailure(failure('provider_data', 'dwd_current_parse_error'));
            return;
        }
        callback(observed);
    }, function(error) {
        if (error.code === 'status_404') {
            console.log('No DWD station near enough for the current weather: the forecast\'s current hour stands in.');
            callback(null);
            return;
        }
        console.log('[!] DWD current request failed: ' + JSON.stringify(error));
        onFailure(failure('provider_data', 'dwd_current_' + error.code));
    });
};

DwdProvider.prototype.withProviderData = function(lat, lon, force, onSuccess, onFailure) {
    this.withDwdForecast(lat, lon, (function(hourly) {
        // Reject an empty/missing forecast before the current-weather call (the
        // mapping reads hourly[0]). Not the coverage notice's no data for the place:
        // Brightsky says that with a 404, so an answer without records is a fault of
        // its own (a gap in its data, a malformed answer) that may heal.
        if (!Array.isArray(hourly) || hourly.length === 0) {
            onFailure(failure('provider_data', 'dwd_forecast_empty'));
            return;
        }
        this.withDwdCurrent(lat, lon, (function(observed) {
            var mapped;
            // The mapping runs inside an XHR callback, where a throw would strand
            // the fetch. It is our reading of the records, not an unreadable
            // answer: requestMapped's '<id>_map_error'.
            try {
                mapped = mapForecast(this, hourly, observed);
            }
            catch (ex) {
                console.log('[!] DWD response mapping threw: ' + ex.message);
                onFailure(failure('provider_data', 'dwd_map_error'));
                return;
            }
            // Total: DWD sends no UV, so there is no uvTrend key and adoptMapped
            // leaves uvTrend at []. The source plan fills it from Open-Meteo when the
            // screens draw it (weather/application/fetch-sources.js), so a failed UV
            // call on a reused instance cannot ship the previous cycle's window
            // against the new startTime.
            this.adoptMapped(mapped);
            onSuccess();
        }).bind(this), onFailure);
    }).bind(this), onFailure);
};

module.exports = DwdProvider;
