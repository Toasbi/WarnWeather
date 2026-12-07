var WeatherProvider = require('../provider.js');
var failure = WeatherProvider.failure;

var hourlyWindow = require('../../domain/hourly-window.js');
var dayPeaks = require('../../domain/day-peaks.js');
var condition = require('../../domain/condition.js');
var FORECAST_HOURS = hourlyWindow.FORECAST_HOURS;
var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;
// Shared unit helpers (wire-units.js owns them; local aliases keep call sites).
var celsiusToFahrenheit = require('../../../wire/domain/wire-units.js').celsiusToFahrenheit;
var normalizeBearing = require('../../../wire/domain/wire-units.js').normalizeBearing;
var TIMELINES_ENDPOINT = 'https://api.tomorrow.io/v4/timelines';
// Core-layer fields only. AQI/pollen are enterprise-gated (403 on a free key).
// dewPoint, windDirection, humidity and weatherCode are free Core-tier fields and
// cost nothing extra: the budget guard bills per CALL, not per field
// (page/weather/budgets/tomorrowio-budget.js weatherCalls, by provider-readings.js
// requests), and this is still the same single Timelines GET.
// humidity feeds the Units tab's Steadman feels-like option (feels-like.js):
// temperatureApparent is the US heat-index / wind-chill value, equal to the air
// temperature between roughly 5 °C and 27 °C. The anchor interval's weatherCode is
// the weather condition slot's "now" (condition.js fromTomorrow).
var FIELDS = 'temperature,precipitationProbability,precipitationIntensity,windSpeed,windGust,uvIndex,pressureSeaLevel,cloudCover,temperatureApparent,dewPoint,windDirection,humidity,weatherCode';
var MPS_TO_KMH = 3.6;
// The most hours a request reads (buildUrl's reach): the free plan refuses (403) an endTime past
// 120 hours from now, and the end is the reach plus one hour from the hour floor, so 118 keeps it
// at most 119 hours on, an hour inside the plan. Only the days' window (hourly-window.js fetchHours)
// comes near it; its last hours past this stay unfetched.
var FREE_PLAN_HOURS = 118;

/**
 * Build the Timelines request URL. startTime is the floored current wall-clock
 * hour (<=59 min in the past — within the free plan's recent-history window) so
 * the returned intervals are hour-aligned like every other provider; endTime is
 * `hours` + 1 buckets out so `hours` future buckets always remain after the
 * anchor — the forecast window takes the graph's hours of them (FORECAST_HOURS,
 * or emery's 26 or 68), and while a UV, wind or gust slot shows its day
 * max those series read on to reachHours (hourly-window.js: PEAK_HOURS, or the
 * long span's 68). One timestep, one call — the calls-per-cycle
 * constants in tomorrowio-budget.js assume this; the longer window costs bytes,
 * not calls.
 *
 * @param {number|string} lat Latitude.
 * @param {number|string} lon Longitude.
 * @param {string} apiKey tomorrow.io API key.
 * @param {number} nowEpoch Current time in epoch seconds.
 * @param {number} [hours] The graph's window or its reachHours; PEAK_HOURS when absent.
 * @returns {string} Fully-formed request URL.
 */
function buildUrl(lat, lon, apiKey, nowEpoch, hours) {
    var hourFloor = Math.floor(nowEpoch / HOUR_SECONDS) * HOUR_SECONDS;
    var startIso = new Date(hourFloor * 1000).toISOString();
    var reach = typeof hours === 'number' ? hours : hourlyWindow.PEAK_HOURS;
    var endIso = new Date((hourFloor + (reach + 1) * HOUR_SECONDS) * 1000).toISOString();
    return TIMELINES_ENDPOINT
        + '?location=' + Number(lat) + ',' + Number(lon)
        + '&fields=' + FIELDS
        + '&timesteps=1h'
        + '&units=metric'
        + '&startTime=' + encodeURIComponent(startIso)
        + '&endTime=' + encodeURIComponent(endIso)
        + '&apikey=' + encodeURIComponent(apiKey);
}

/**
 * Numeric field or 0 — a missing/non-numeric optional value collapses to 0
 * (getPayload renders 0), the same convention yandex.js uses.
 *
 * @param {*} value Candidate value.
 * @returns {number} The number, or 0.
 */
function num(value) {
    return typeof value === 'number' ? value : 0;
}

/**
 * @param {Object} interval A Timelines interval.
 * @returns {number} Its startTime in epoch seconds (NaN when unparsable).
 */
function intervalEpoch(interval) {
    return Math.round(Date.parse(interval.startTime) / 1000);
}

/**
 * @param {Object} interval A Timelines interval.
 * @returns {number} Its UV index, 0 when unreported.
 */
function intervalUv(interval) {
    return num((interval.values || {}).uvIndex);
}

/**
 * @param {Object} interval A Timelines interval.
 * @returns {number} Its wind speed in km/h, 0 when unreported.
 */
function intervalWind(interval) {
    return num((interval.values || {}).windSpeed) * MPS_TO_KMH;
}

/**
 * @param {Object} interval A Timelines interval.
 * @returns {number} Its gust speed in km/h, 0 when unreported.
 */
function intervalGust(interval) {
    return num((interval.values || {}).windGust) * MPS_TO_KMH;
}

// hourly-window owns the anchor rule; Timelines intervals carry ISO startTimes.
function anchorIndex(intervals, nowEpoch) {
    return hourlyWindow.anchorIndex(intervals, nowEpoch, intervalEpoch);
}

/**
 * Map a Timelines response into provider trend fields. Anchors the window (24
 * hours, or `hours` for emery's long span, while the intervals stay hourly) at
 * the current wall-clock hour. Conversions: °C->°F, m/s->km/h,
 * probability %->[0,1]; rain (mm/h) and UV pass through (getPayload scales);
 * dew point °C->°F; the bearing is already degrees and only gets normalized.
 * The anchor bucket's temperature doubles as currentTemp (metno.js precedent —
 * no separate "current conditions" call, keeping the cycle at one API call), and
 * its weatherCode as the weather condition now.
 *
 * @param {Object} json Parsed Timelines response.
 * @param {number} nowEpoch Current time in epoch seconds.
 * @param {number} [hours] The window to map (hourly-window.js windowHours);
 *   FORECAST_HOURS when absent.
 * @returns {Object|null} Mapped fields, or null when malformed / <24 future buckets.
 */
function mapResponse(json, nowEpoch, hours) {
    var timelines = json && json.data && json.data.timelines;
    if (!Array.isArray(timelines) || timelines.length === 0) {
        return null;
    }
    var intervals = timelines[0] && timelines[0].intervals;
    if (!Array.isArray(intervals)) {
        return null;
    }
    var anchor = anchorIndex(intervals, nowEpoch);
    if (anchor < 0 || intervals.length - anchor < FORECAST_HOURS) {
        return null;
    }

    var tempTrend = [];
    var precipTrend = [];
    var rainTrend = [];
    var pressureTrend = [];
    var cloudTrend = [];
    var feelsTrend = [];
    var currentFeels = null;
    // Dew point and bearing skip num()'s 0-collapse: 0 °F and 0° are both real
    // readings, so a missing value must never be flattened into one. A missing
    // hour becomes null and the series still runs the full length — the same
    // convention the other five adapters use, so a future consumer that reads
    // past index 0 (a dew forecast line, a per-hour arrow) sees one shape from
    // every provider. A null head renders '--' / draws no arrow.
    var dewTrend = [];
    var windDirTrend = [];
    // Relative humidity (%), null where unreported — the Steadman option's
    // moisture input (adoptMapped resolves it; a null hour keeps the API feels).
    var humidityTrend = [];
    var conditionTrend = [];
    // The anchor bucket's wind for the Steadman "now" value, null when the feed
    // omits it — unlike windTrend's 0, so a missing reading degrades to the API
    // value (the OWM/WU observation convention) instead of reading as calm.
    var anchorWindKmh = null;
    var i;
    var values;
    var count = hourlyWindow.hourlyRun(intervals, anchor, hours || FORECAST_HOURS, intervalEpoch);
    for (i = 0; i < count; i += 1) {
        values = intervals[anchor + i].values || {};
        tempTrend.push(typeof values.temperature === 'number' ? celsiusToFahrenheit(values.temperature) : 0);
        // An hour without a chance is null, as Met.no's: the graph draws it as 0, the Chance of
        // precipitation slot as unknown (buildPayload).
        precipTrend.push(typeof values.precipitationProbability === 'number'
            ? values.precipitationProbability / 100 : null);
        rainTrend.push(num(values.precipitationIntensity));
        pressureTrend.push(num(values.pressureSeaLevel));   // sea-level, NOT pressureSurfaceLevel
        cloudTrend.push(num(values.cloudCover));            // total cloud cover, %
        // °C→°F like temperature; a missing hour falls back to the mapped temp
        // so the series stays numeric (0 would be a real 0 °F feels).
        feelsTrend.push(typeof values.temperatureApparent === 'number'
            ? celsiusToFahrenheit(values.temperatureApparent) : tempTrend[i]);
        dewTrend.push(typeof values.dewPoint === 'number'
            ? celsiusToFahrenheit(values.dewPoint) : null);
        windDirTrend.push(typeof values.windDirection === 'number'
            ? normalizeBearing(values.windDirection) : null);
        humidityTrend.push(typeof values.humidity === 'number' ? values.humidity : null);
        // The condition at the stamp holds for the hour that starts there, as the rate does.
        conditionTrend.push(condition.fromTomorrow(values.weatherCode));
        if (i === 0 && typeof values.windSpeed === 'number') {
            anchorWindKmh = values.windSpeed * MPS_TO_KMH;
        }
        if (i === 0 && typeof values.temperatureApparent === 'number') {
            // Anchor bucket doubles as "now" (currentTemp precedent); missing →
            // null so FEELS_CURRENT is omitted rather than echoing the temp.
            currentFeels = feelsTrend[0];
        }
    }

    return {
        tempTrend: tempTrend,
        precipTrend: precipTrend,
        rainTrend: rainTrend,
        // The day-max series (UV, wind, gusts) read on to PEAK_HOURS, or the graph's
        // window when longer (hourly-window.js reachHours).
        windTrend: hourlyWindow.readHourly(intervals, anchor, hourlyWindow.reachHours(hours),
            intervalEpoch, intervalWind),
        gustTrend: hourlyWindow.readHourly(intervals, anchor, hourlyWindow.reachHours(hours),
            intervalEpoch, intervalGust),
        uvTrend: hourlyWindow.readHourly(intervals, anchor, hourlyWindow.reachHours(hours),
            intervalEpoch, intervalUv),
        pressureTrend: pressureTrend,
        cloudTrend: cloudTrend,
        feelsTrend: feelsTrend,
        dewTrend: dewTrend,             // °F, unrounded (formatValue rounds per unit)
        windDirTrend: windDirTrend,     // degrees 0-359, "comes from"
        humidityTrend: humidityTrend,   // %, null where unreported
        conditionTrend: conditionTrend, // condition.js ids, null where unreported
        startTime: intervalEpoch(intervals[anchor]),
        currentTemp: tempTrend[0],
        currentFeels: currentFeels,
        // The anchor bucket doubles as "now" for the Steadman inputs too, exactly
        // as it does for currentTemp above (the wind null-preserving, see above).
        currentHumidity: humidityTrend[0],
        currentWindKmh: anchorWindKmh,
        currentCondition: condition.fromTomorrow((intervals[anchor].values || {}).weatherCode)
    };
}

var TomorrowIoProvider = function(apiKey) {
    this._super.call(this);
    this.name = 'Tomorrow.io';
    this.id = 'tomorrowio';
    // Trimmed like the settings page's Test button, so a key stored with paste
    // whitespace (saved before the page trimmed it) doesn't test fine then 401.
    this.apiKey = typeof apiKey === 'string' ? apiKey.trim() : apiKey;
};

TomorrowIoProvider.prototype = Object.create(WeatherProvider.prototype);
TomorrowIoProvider.prototype.constructor = TomorrowIoProvider;
TomorrowIoProvider.prototype._super = WeatherProvider;

/**
 * Fetch the tomorrow.io forecast (one Timelines GET) and populate provider
 * fields. UV is adopted only when this.options.fetchUv is set (adoptMapped's
 * gate, the same on every provider) but costs no extra call. Failure codes:
 * tomorrowio_status_401/403 engage the shared auth backoff; 429 is an ordinary
 * transient failure — NO retrying here, the next scheduled tick is the retry
 * (OWM runaway-retry lesson).
 *
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {boolean} force Whether this is a forced refresh (unused; single call).
 * @param {Function} onSuccess Called once provider data is populated.
 * @param {Function} onFailure Called with a failure object on error.
 * @returns {void}
 */
TomorrowIoProvider.prototype.withProviderData = function(lat, lon, force, onSuccess, onFailure) {
    if (!this.apiKey) {
        onFailure(failure('provider_data', 'tomorrowio_missing_api_key'));
        return;
    }
    // requestMapped owns the parse/missing-fields/error-code grammar; adoptMapped
    // owns the field adoption and the feels/uv gates. Everything rides the one
    // Timelines call (dew point, bearing and temperatureApparent are Core-tier
    // fields), so mapped carries the full shape and the gates decide what lands.
    // The graph's window: 24 hours, or emery's 26 or 68 (fetch-options.js).
    // A day max reads reachHours: PEAK_HOURS, or the long span's 68 (asking PEAK_HOURS
    // there would cut the payload to 49); still one call per cycle.
    // Through the days' end while a screen shows a days graph or Daily summary (fetchHours), held
    // to the free plan's window (FREE_PLAN_HOURS).
    var hours = Math.min(hourlyWindow.fetchHours(this.options, Math.floor(Date.now() / 1000)), FREE_PLAN_HOURS);
    WeatherProvider.requestMapped({
        url: buildUrl(lat, lon, this.apiKey, Math.floor(Date.now() / 1000),
            Math.min((dayPeaks.wanted(this, 'uv') || dayPeaks.wanted(this, 'wind') || dayPeaks.wanted(this, 'gust'))
                ? hourlyWindow.reachHours(hours) : hours, FREE_PLAN_HOURS)),
        id: 'tomorrowio', label: 'Tomorrow.io',
        map: function(json) { return mapResponse(json, Math.floor(Date.now() / 1000), hours); }
    }, (function(mapped) {
        this.adoptMapped(mapped);
        onSuccess();
    }).bind(this), onFailure);
};

module.exports = {
    FREE_PLAN_HOURS: FREE_PLAN_HOURS,
    buildUrl: buildUrl,
    mapResponse: mapResponse,
    TomorrowIoProvider: TomorrowIoProvider
};
