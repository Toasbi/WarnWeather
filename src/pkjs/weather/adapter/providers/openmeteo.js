var WeatherProvider = require('../provider.js');
var request = WeatherProvider.request;
var failure = WeatherProvider.failure;

var hourlyWindow = require('../../domain/hourly-window.js');
var dayPeaks = require('../../domain/day-peaks.js');
var openMeteoModels = require('../../domain/open-meteo-models.js');
var weightedCloudCover = require('../../domain/cloud-cover.js').weightedCloudCover;
var condition = require('../../domain/condition.js');
var FORECAST_HOURS = hourlyWindow.FORECAST_HOURS;
var HOUR_SECONDS = hourlyWindow.HOUR_SECONDS;

// hourly-window owns the anchor rule; Open-Meteo times are plain epoch arrays.
function anchorIndex(times, nowEpoch) {
    return hourlyWindow.anchorIndex(times, nowEpoch);
}

/**
 * A PRECEDING-HOUR series read onto the watch's slots: slot i takes the bucket
 * one after its own (anchor + 1 + i), the one stamped at the slot's END. Only
 * the last slot reaches past the instants' window, into the bucket after it;
 * when the response stops right at the window's end (a truncated, stale or
 * skewed one: the 72-bucket response anchored at bucket 48), that one slot
 * degrades to `fill` instead of failing the whole fetch — the degrade DWD
 * applies to a missing trailing record and mapGusts to a missing bucket. A
 * field array shorter than `time` still comes back short, so hasValidData
 * rejects it as before.
 *
 * @param {Array} series The hourly field array.
 * @param {number} anchor Index of slot 0's bucket.
 * @param {number} bucketCount hourly.time.length.
 * @param {*} fill Value for a last slot whose bucket is past the response.
 * @param {number} [hours] The window's slots (mapResponse's count); FORECAST_HOURS when absent.
 * @returns {Array} Up to `hours` values.
 */
function precedingHourSlice(series, anchor, bucketCount, fill, hours) {
    var n = hours || FORECAST_HOURS;
    var out = series.slice(anchor + 1, anchor + 1 + n);
    if (anchor + n === bucketCount && out.length === n - 1) {
        out.push(fill);
    }
    return out;
}

/**
 * The cloud line's hours, from the anchor up to `end`: each bucket's low, mid
 * and high layers weighted by cloud-cover.js, so a veil of thin high cloud
 * draws half, not overcast. A bucket without the layer split keeps its total
 * cover, and one with neither (a gap in the model output) reads as 0 %, the
 * same zero-fill the other providers apply, so the series stays numeric and
 * hour-aligned.
 * @param {Object} hourly The response's hourly block; cloud_cover is an array.
 * @param {number} anchor Index of slot 0's bucket.
 * @param {number} end Index one past the last slot's bucket.
 * @returns {number[]} Cloud cover percent per slot, 0..100.
 */
function cloudSlice(hourly, anchor, end) {
    var layer = function(field, i) {
        return Array.isArray(hourly[field]) ? hourly[field][i] : null;
    };
    var out = [];
    var last = Math.min(end, hourly.cloud_cover.length);
    for (var i = anchor; i < last; i += 1) {
        out.push(weightedCloudCover(layer('cloud_cover_low', i), layer('cloud_cover_mid', i),
            layer('cloud_cover_high', i), hourly.cloud_cover[i]));
    }
    return out;
}

/**
 * precipitation_probability read by the block of hours one value of it covers (`stepHours`:
 * open-meteo-models.js chanceHours). Open-Meteo makes the chance from an ensemble. The default
 * model's, the IFS 0.25° ensemble, has 3-hourly steps: the bucket stamped at a 3-hour UTC
 * boundary T holds the chance of rain in [T-3h, T), and the two stamps between boundaries are a
 * smooth (hermite) blend of the neighbouring blocks, as if each block's value were an instant at
 * its stamp. Read one bucket ahead like the rain, the chance therefore peaked in the last hour of
 * a wet block and trailed two hours past it -- an hour behind the rain bars, which spread the
 * same 3-hour block's total evenly over its three hours. Slot i reads its own block's boundary
 * bucket instead: the first boundary at or after the slot's end. An hourly chance (a step of 1)
 * is its own block: slot i reads the bucket one ahead, as the rain does. A block whose boundary
 * is past the response keeps the one-bucket-ahead value, and a short series stays short so
 * hasValidData still rejects it. A last slot whose bucket is past the response has no chance
 * (null), as an hour the model sends none for: the slot prints --, never 0 %.
 *
 * @param {Array} series hourly.precipitation_probability.
 * @param {Array.<number>} times hourly.time (epoch seconds, GMT hours).
 * @param {number} anchor Index of slot 0's bucket.
 * @param {number} hours The window's slots (mapResponse's count).
 * @param {number} stepHours The hours one value of the chance covers: 3, or 1.
 * @returns {Array} Up to `hours` chances in %, null where there is none.
 */
function chanceBlockSlice(series, times, anchor, hours, stepHours) {
    var out = precedingHourSlice(series, anchor, times.length, null, hours);
    var step = stepHours * HOUR_SECONDS;
    var at = {};
    var i;
    var slotEnd;
    var block;
    for (i = 0; i < times.length; i += 1) {
        at[times[i]] = i;
    }
    for (i = 0; i < out.length; i += 1) {
        slotEnd = times[anchor] + (i + 1) * HOUR_SECONDS;
        block = at[Math.ceil(slotEnd / step) * step];
        if (block !== undefined && typeof series[block] === 'number') {
            out[i] = series[block];
        }
    }
    return out;
}

/**
 * The chance of a window from startTime on, as a fraction: the hourly block that holds it (the
 * main answer's, or the ECMWF chance request's for a model that has none) read by its model's
 * step. An answer with no chance for any of the window's hours holds none: read as it is, it
 * would say 0 % all day. An hour without one in a window that holds some is null, as Met.no's:
 * the graph draws it as 0 (buildPayload).
 *
 * @param {Object} hourly An answer's hourly block, its time and precipitation_probability arrays.
 * @param {number} startTime The window's first hour, epoch seconds.
 * @param {number} count The window's slots.
 * @param {number} stepHours The hours one value of the chance covers (chanceBlockSlice).
 * @returns {?Array.<?number>} Up to `count` chances, 0..1, null for an hour without one; null when
 *   the answer holds none for the window.
 */
function chanceSlice(hourly, startTime, count, stepHours) {
    var series = hourly.precipitation_probability;
    var anchor = hourly.time.indexOf(startTime);
    if (anchor < 0 || !holdsReading(series.slice(anchor + 1, anchor + 1 + count))) {
        return null;
    }
    return chanceBlockSlice(series, hourly.time, anchor, count, stepHours).map(function(p) {
        return typeof p === 'number' ? p / 100 : null;
    });
}

/**
 * How many hours from `from` on hold a number, `max` at most.
 * @param {Array} series An hourly field array.
 * @param {number} from The first index.
 * @param {number} max The most hours counted.
 * @returns {number}
 */
function numberRun(series, from, max) {
    var n = 0;
    while (n < max && typeof series[from + n] === 'number') {
        n += 1;
    }
    return n;
}

/**
 * Whether an answer's hourly block holds a chance series: its time and precipitation_probability
 * arrays.
 * @param {*} hourly An answer's hourly block.
 * @returns {boolean}
 */
function hasChanceArrays(hourly) {
    return Boolean(hourly) && Array.isArray(hourly.time) && Array.isArray(hourly.precipitation_probability);
}

/**
 * Map an Open-Meteo forecast response into provider trend fields.
 *
 * Anchors the window (24 hours, or `hours` for emery's long span) at the
 * current wall-clock hour and slices each hourly array forward from there (the
 * window naturally spans into the next day). Units pass through unconverted: the request asks Open-Meteo for °F,
 * km/h and mm directly, matching the provider unit convention.
 *
 * Two kinds of field, two offsets. Temperature, wind speed and pressure are
 * instants, read at the anchor. precipitation, precipitation_probability and
 * windgusts_10m are PRECEDING-HOUR values (Open-Meteo documents a sum, a
 * probability and a max "of the preceding hour"): the bucket stamped 16:00 is
 * the 15:00-16:00 hour. The watch draws slot i as the hour STARTING at
 * startTime + i h (bar i sits right of tick i), so those three read one bucket
 * ahead — slot i takes the bucket stamped startTime + (i + 1) h. Read at the
 * anchor, the current-hour bar showed the hour that had just ended and every
 * shower landed an hour late. (The settings page's Weather tab re-stamps the
 * same three fields the same way, weather-tab-model.js's startHourFields, so
 * a tap on 14:00 there reads the hour this slot shows.) The chance goes one
 * step further: it comes from an ensemble, so each slot reads the block of
 * hours one of its values covers, three for the default model's (chanceSlice).
 *
 * The weather model (open-meteo-models.js) sets three things. A model whose
 * chance is not its own brings no precipitation amount (rainTrend []): the bars
 * would come and go against the chance line. A model with no chance at all
 * takes the chance of ECMWF's request beside it (`ask.chance`). And a model's
 * answer can stop holding temperatures before the window's end (past its own
 * forecast, or outside its area): the window ends at the first hour without
 * one, as Math.round(null) would send 0 °F. A window that comes up short of a
 * day, or without a chance, is no forecast.
 *
 * The weather condition now is the current block's WMO weather_code, beside its
 * temperature_2m (currentTemp) and its relative_humidity_2m (currentHumidity).
 *
 * @param {Object} json Parsed Open-Meteo /v1/forecast response.
 * @param {number} nowEpoch Current time in epoch seconds.
 * @param {number} [hours] The window to map (hourly-window.js windowHours: 24, or
 *   emery's 26 or 68); FORECAST_HOURS when absent. Past the base 24 the window
 *   takes what the response holds.
 * @param {{model: (string|undefined), chance: (?Object|undefined)}} [ask] What the request
 *   was for: `model`, the weather model (the default when absent); `chance`, the parsed
 *   answer of ECMWF's chance request, for a model that has no chance (asksChance).
 * @returns {{tempTrend: number[], precipTrend: Array.<?number>, rainTrend: number[], windTrend: number[], gustTrend: number[], pressureTrend: number[], cloudTrend: number[], startTime: number, currentTemp: number, currentHumidity: ?number, currentCondition: ?string}|null}
 *   Mapped fields, or null when the response is malformed, has fewer than
 *   FORECAST_HOURS hours with a temperature at/after the current hour, or holds no
 *   chance for them. (The last slot's preceding-hour values sit in the bucket
 *   after the window; a response without it reads that slot as dry, with no
 *   chance — see precedingHourSlice.)
 */
function mapResponse(json, nowEpoch, hours, ask) {
    var model = openMeteoModels.modelRow(ask && ask.model);
    var hourly = json && json.hourly;
    var current = json && json.current;
    var times = hourly && hourly.time;
    // The chance's own answer: this one, or the default's beside a model with none.
    var chanceHourly = openMeteoModels.asksChance(model.id) ? (ask && ask.chance && ask.chance.hourly) : hourly;
    var anchor;

    if (!hourly || !current || !Array.isArray(times)
        || !Array.isArray(hourly.temperature_2m)
        || !hasChanceArrays(chanceHourly)
        || !Array.isArray(hourly.precipitation)
        || !Array.isArray(hourly.windspeed_10m)
        || !Array.isArray(hourly.windgusts_10m)
        || typeof current.temperature_2m !== 'number') {
        return null;
    }

    anchor = anchorIndex(times, nowEpoch);
    if (anchor < 0) {
        return null;
    }
    // The long span takes the hours past the base 24 the response holds with a
    // temperature (buildForecastUrl asks for a fourth day then).
    var count = numberRun(hourly.temperature_2m, anchor,
        hourlyWindow.hourlyRun(times, anchor, hours || FORECAST_HOURS));
    if (count < FORECAST_HOURS) {
        return null;
    }
    var end = anchor + count;
    // Preceding-hour fields: one bucket ahead (see the doc comment), the chance
    // by its block, at the step of the model it comes from. forecast_days=3 at
    // GMT is 72 buckets (4 and 96 past 24 h: emery's 26 or 68) and the anchor is
    // at most 23, so the bucket after the window and the last slot's block
    // boundary are there for a well-formed response.
    var chance = chanceSlice(chanceHourly, times[anchor], count, openMeteoModels.chanceRow(model.id).chanceHours);
    if (!chance) {
        return null;
    }
    var pressure = Array.isArray(hourly.pressure_msl) ? hourly.pressure_msl.slice(anchor, end) : null;
    var cloud = Array.isArray(hourly.cloud_cover) ? hourly.cloud_cover.slice(anchor, end) : null;
    return {
        tempTrend: hourly.temperature_2m.slice(anchor, end),
        precipTrend: chance,
        rainTrend: openMeteoModels.bringsAmount(model.id)
            ? precedingHourSlice(hourly.precipitation, anchor, times.length, 0, count) : [],
        // Wind reads on to PEAK_HOURS for the wind slot's day max (the 72
        // buckets always hold it), or the graph's window when that is longer (the
        // long span's 68, inside its 96); getPayload cuts it back to the graph's
        // window.
        windTrend: hourly.windspeed_10m.slice(anchor, anchor + hourlyWindow.reachHours(hours)),
        gustTrend: precedingHourSlice(hourly.windgusts_10m, anchor, times.length, null, count),
        // Optional, unlike the guarded fields above: an absent series, or one
        // without a number in the window, degrades to line-off rather than
        // failing the whole fetch. Verified 2026-08-12 that the default model,
        // ECMWF IFS, does emit pressure_msl (unlike windgusts_10m, which it
        // returns all-null, hence the separate gust call below).
        pressureTrend: holdsReading(pressure) ? pressure : [],
        // Optional like pressure: cloud cover (%) and its low/mid/high layers
        // ride the main request. An absent total, or one without a number in the
        // window → [] → the cloud line stays off, rather than a clear sky.
        cloudTrend: holdsReading(cloud) ? cloudSlice(hourly, anchor, end) : [],
        startTime: times[anchor],
        currentTemp: current.temperature_2m,
        // Optional like pressure: adoptMapped keeps a number and reads anything else as none.
        currentHumidity: current.relative_humidity_2m,
        currentCondition: condition.fromWmo(current.weather_code),
        // Each hour's condition, while the days ask for it (buildForecastUrl): weather_code
        // describes the hour before its stamp, like the rain, so slot i reads one bucket ahead.
        conditionTrend: Array.isArray(hourly.weather_code)
            ? precedingHourSlice(hourly.weather_code, anchor, times.length, null, count).map(condition.fromWmo) : []
    };
}

var OPEN_METEO_BASE = 'https://api.open-meteo.com/v1/forecast';

var OpenMeteoProvider = function() {
    this._super.call(this);
    this.name = 'Open-Meteo';
    this.id = 'openmeteo';
};

OpenMeteoProvider.prototype = Object.create(WeatherProvider.prototype);
OpenMeteoProvider.prototype.constructor = OpenMeteoProvider;
OpenMeteoProvider.prototype._super = WeatherProvider;

/**
 * Build the Open-Meteo forecast request URL. Requests native °F / km/h / mm
 * units and unixtime so the mapper does zero conversion, and forecast_days=3
 * (72 buckets) so a current-hour-anchored 24h window always fits along with
 * the bucket after it and the 3-hour ensemble boundary the chance reads for
 * its last slot (up to 00:00 GMT two days on, from a 22:00 or 23:00 anchor).
 * A window past 24 h (emery's 26 or 68) asks for 4 days (96 buckets): the long
 * span's last slot's boundary sits at index anchor + 69 from a 22:00 or 23:00
 * anchor (92 at most), past the third day's 72.
 *
 * Pins a model rather than the default best_match: best_match blends models
 * and sources precipitation_probability separately from the deterministic
 * precipitation amount, so high-probability hours frequently report 0.0 mm —
 * which makes the (amount-driven) rain bars vanish. The default, ECMWF IFS
 * (ecmwf_ifs025), is a single coherent global model whose amount tracks its
 * probability in every region tested, so the bars show wherever the watch is
 * used. (Its chance comes from the same model's ensemble, 3-hourly -- see
 * chanceBlockSlice.) The settings may pick another (open-meteo-models.js);
 * the request asks every model for the same fields.
 *
 * The current block carries the WMO weather_code beside the temperature: the
 * condition slot's "now", from the same model as the rain bars and the cloud
 * line. The default model does answer it, current and hourly (verified
 * 2026-11-13), unlike the derived fields the aux call fetches. The relative
 * humidity rides it too, the Humidity slot's "now" (the default model answers it
 * current: plugins/test/fixtures/open-meteo-freiburg-forecast.json).
 *
 * @param {number} lat Latitude in decimal degrees.
 * @param {number} lon Longitude in decimal degrees.
 * @param {number} [hours] The window mapResponse maps (windowHours); 24 when absent.
 * @param {string} [model] The weather model (open-meteo-models.js); the default when absent
 *   or unknown.
 * @param {boolean} [days] Whether a screen shows a days graph or Daily summary (fetch-options.js
 *   days): the hours' conditions too.
 * @returns {string} Fully-formed request URL.
 */
function buildForecastUrl(lat, lon, hours, model, days) {
    return OPEN_METEO_BASE
        + '?latitude=' + lat
        + '&longitude=' + lon
        + '&hourly=temperature_2m,precipitation_probability,precipitation,windspeed_10m,windgusts_10m,pressure_msl,cloud_cover'
        + ',cloud_cover_low,cloud_cover_mid,cloud_cover_high'
        // The days graph and Daily summary (days): each hour's condition. Their days come from
        // these hours: a daily block is made in the request's timezone, and the hours here stay on
        // GMT so they line up with the aux calls' (in a zone a half hour off GMT, local hours would
        // not).
        + (days ? ',weather_code' : '')
        + '&current=temperature_2m,relative_humidity_2m,weather_code'
        + '&temperature_unit=fahrenheit'
        + '&windspeed_unit=kmh'
        + '&precipitation_unit=mm'
        + '&timeformat=unixtime'
        + '&timezone=GMT'
        + '&models=' + openMeteoModels.modelRow(model).id
        + '&forecast_days=' + forecastDays(hours);
}

/**
 * The GMT days the main request asks for: three hold a 24-hour window, four one past it, seven
 * the days' (DAYS_FORECAST_DAYS).
 * @param {number} [hours] The window mapResponse maps (windowHours); 24 when absent.
 * @returns {number} forecast_days.
 */
function forecastDays(hours) {
    if (hours > hourlyWindow.MAX_FORECAST_HOURS) { return DAYS_FORECAST_DAYS; }
    return hours > FORECAST_HOURS ? 4 : 3;
}

// The GMT days a request asks for while the days are fetched (hourly-window.js fetchHours, past
// the long span's 68): the days' end is at most 124 hours from the anchor, which with the anchor's
// GMT hour (23 at most), the bucket after the window and the chance's 3-hour block is GMT hour
// 151 at most, inside seven days.
var DAYS_FORECAST_DAYS = 7;

/**
 * Build the request for the chance alone, beside the main request of a model that has no
 * chance (open-meteo-models.js asksChance): the model it takes its chance from (chanceRow, the
 * default), over the main request's GMT days and timestamps, so mapResponse reads it by that
 * model's block from the same hour on.
 * @param {number} lat Latitude in decimal degrees.
 * @param {number} lon Longitude in decimal degrees.
 * @param {number} [hours] The window mapResponse maps (windowHours); 24 when absent.
 * @param {string} [model] The main request's model; the default when absent.
 * @returns {string} Fully-formed request URL.
 */
function buildChanceUrl(lat, lon, hours, model) {
    return OPEN_METEO_BASE
        + '?latitude=' + lat
        + '&longitude=' + lon
        + '&hourly=precipitation_probability'
        + '&timeformat=unixtime'
        + '&timezone=GMT'
        + '&models=' + openMeteoModels.chanceRow(model).id
        + '&forecast_days=' + forecastDays(hours);
}

/**
 * Build a minimal Open-Meteo request for the derived hourly fields: 10m wind
 * gusts, apparent temperature (feels-like), dew point and 10m wind bearing. The
 * main forecast asks the picked weather model (ECMWF IFS by default), and ECMWF IFS
 * doesn't output derived fields (they come back all-null), so all four ride this
 * always-fetched best_match call instead — dew point and the bearing cost no
 * extra request, which is why neither needs a fetch gate. temperature_unit is
 * per-request, so the °F ask must repeat here (it governs dew point too, so the
 * dew mapper converts nothing). Mirrors the main request's unixtime/GMT/km-h
 * conventions so the hourly buckets line up with the main window by
 * timestamp. Two GMT days hold every bucket the graph's window reads (the gust's
 * startTime + 24 h included); four for the long span's 68 h window (emery: the
 * gust's startTime + 68 h is bucket anchor + 68, up to 91, past the 72 of three);
 * four too while the gust slot shows its day max, whose window reads on to
 * PEAK_HOURS (to the end of tomorrow, plus the one-bucket-ahead stamp — in a zone
 * ahead of GMT on a 25 h fall-back day that lands on a fourth GMT day, as it does
 * for UV). The other three fields keep the graph's window.
 *
 * @param {number} lat Latitude in decimal degrees.
 * @param {number} lon Longitude in decimal degrees.
 * @param {boolean} [gustPeak] Whether the gust slot shows its day max.
 * @param {number} [hours] The graph's window (windowHours); 24 when absent.
 * @returns {string} Fully-formed aux (gust/feels/dew/bearing) request URL.
 */
function buildGustUrl(lat, lon, gustPeak, hours) {
    return OPEN_METEO_BASE
        + '?latitude=' + lat
        + '&longitude=' + lon
        // The current dew point and wind join apparent_temperature as the Units
        // tab's Steadman "now" inputs (the hourly dew point is already here for
        // the dew slot); km/h and °F per the units below.
        + '&hourly=windgusts_10m,apparent_temperature,dew_point_2m,wind_direction_10m'
        + '&current=apparent_temperature,dew_point_2m,wind_speed_10m'
        + '&temperature_unit=fahrenheit'
        + '&windspeed_unit=kmh'
        + '&timeformat=unixtime'
        + '&timezone=GMT'
        + '&forecast_days=' + auxDays(gustPeak, hours);
}

/**
 * The GMT days an aux call (gusts/feels/dew/bearing, or UV) asks for: seven for the days'
 * window (DAYS_FORECAST_DAYS, past the long span's 68), four for a
 * day max (PEAK_HOURS) or a window past two days (the long span's 68: the read at
 * anchor 23 + 1 + 67 is bucket 91), three for a window past 24 h up to 48 (bucket
 * 71 at most; emery's 26 reads to 49), else two.
 *
 * @param {boolean} [dayPeak] Whether the call's slot shows its day max.
 * @param {number} [hours] The graph's window (windowHours); 24 when absent.
 * @returns {number} forecast_days.
 */
function auxDays(dayPeak, hours) {
    if (hours > hourlyWindow.MAX_FORECAST_HOURS) { return DAYS_FORECAST_DAYS; }
    if (dayPeak || hours > 2 * FORECAST_HOURS) { return 4; }
    return hours > FORECAST_HOURS ? 3 : 2;
}

// hourly-window owns the timestamp-indexed remap (air-quality.js shares it —
// its mapAqi used to be a byte-identical copy of this function).
var alignHourly = hourlyWindow.alignHourly;
// The Units tab's feels-like formula resolvers (provider value vs Steadman).
var feelsLike = require('../../domain/feels-like.js');

/**
 * Extract a reachHours(hours) gust window aligned to a forecast start time — the
 * graph's hours (24, or emery's 26 or 68) plus the rest the gust slot's
 * day max reads (PEAK_HOURS; getPayload cuts the graph's part back out). windgusts_10m is the max "of the preceding
 * hour", so slot i (the hour starting at startTime + i h) reads the bucket
 * stamped one hour later — the same one-bucket-ahead rule mapResponse applies.
 * With the gust day max on, the aux call's four GMT days hold every stamp this needs. Missing or
 * non-numeric buckets become null, which getPayload coerces to 0 — i.e.
 * rendered as no gust for that hour.
 *
 * @param {Object} json Parsed Open-Meteo /v1/forecast response carrying windgusts_10m.
 * @param {number} startTime Window start in epoch seconds (the main forecast's startTime).
 * @param {number} [hours] The graph's window (windowHours); FORECAST_HOURS when absent.
 * @returns {Array.<(number|null)>|null} reachHours(hours) gust values in km/h (null
 *   where absent), or null when the response is malformed.
 */
function mapGusts(json, startTime, hours) {
    return alignHourly(json, 'windgusts_10m', startTime + HOUR_SECONDS, hourlyWindow.reachHours(hours));
}

/**
 * Extract an apparent-temperature window (the graph's, FORECAST_HOURS by default)
 * aligned to a forecast start time. Missing/non-numeric buckets become null
 * (adoptFeels backfills those from the actual temperature).
 *
 * @param {Object} json Parsed Open-Meteo response carrying hourly.apparent_temperature.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} [hours] Window length (windowHours); FORECAST_HOURS when absent.
 * @returns {Array.<(number|null)>|null} Feels values in °F, or null when malformed.
 */
function mapFeels(json, startTime, hours) {
    return alignHourly(json, 'apparent_temperature', startTime, hours);
}

/**
 * Extract a dew-point window (the graph's, FORECAST_HOURS by default) aligned to a
 * forecast start time. No conversion: the aux request asks for
 * temperature_unit=fahrenheit, and °F is the repo's internal temperature unit.
 * Missing/non-numeric buckets stay null — a null head renders the dew slot as
 * '--' rather than lying with a 0.
 *
 * @param {Object} json Parsed Open-Meteo response carrying hourly.dew_point_2m.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} [hours] Window length (windowHours); FORECAST_HOURS when absent.
 * @returns {Array.<(number|null)>|null} Dew points in °F, or null when malformed.
 */
function mapDew(json, startTime, hours) {
    return alignHourly(json, 'dew_point_2m', startTime, hours);
}

/**
 * Extract a wind-bearing window (the graph's, FORECAST_HOURS by default) aligned
 * to a forecast start time, normalized into [0, 360). Open-Meteo reports the meteorological "comes from"
 * convention, which is exactly what windDirTrend carries — the downwind flip the
 * arrow draws happens once, later, at bake time. Normalizing here keeps a feed
 * that reports 360 for north out of the sector arithmetic's 17th sector.
 *
 * @param {Object} json Parsed Open-Meteo response carrying hourly.wind_direction_10m.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} [hours] Window length (windowHours); FORECAST_HOURS when absent.
 * @returns {Array.<(number|null)>|null} Bearings in degrees 0-359 (null where
 *   absent), or null when malformed.
 */
function mapWindDirection(json, startTime, hours) {
    var raw = alignHourly(json, 'wind_direction_10m', startTime, hours);
    if (!raw) { return null; }
    return raw.map(function(value) {
        return value === null ? null : ((value % 360) + 360) % 360;
    });
}

/**
 * Adopt dew point and wind bearing from the parsed aux (gust/feels) response.
 * Both ride that always-fetched call, so neither costs a request and neither
 * has a fetch gate — the work is one timestamp remap each. A malformed or absent
 * series leaves the [] adoptMapped set, so the dew slot degrades to '--'
 * and the wind/gust slots simply draw no arrow. The two series are adopted
 * independently: a feed carrying only one must not block the other.
 *
 * @param {Object} provider Active provider (reads .startTime, writes .dewTrend/.windDirTrend).
 * @param {Object|null} json Parsed aux response, or null on parse failure.
 * @returns {void}
 */
function adoptDewAndDirection(provider, json) {
    if (!json) { return; }
    // The graph's window (a bare provider-like object without options reads 24).
    var hours = hourlyWindow.fetchHours(provider.options, provider.startTime);
    var dew = mapDew(json, provider.startTime, hours);
    if (dew) { provider.dewTrend = dew; }
    var bearings = mapWindDirection(json, provider.startTime, hours);
    if (bearings) { provider.windDirTrend = bearings; }
}

/**
 * Adopt apparent temperature from the parsed gust-call response into
 * provider.feelsTrend/currentFeels. Always parsed, no fetch gate: the call runs
 * for gusts anyway, so feels is free. Missing hourly buckets fall back to the
 * provider's (already-°F) tempTrend so the series stays numeric; a malformed
 * series or missing current leaves what adoptMapped set — []/null, as the main
 * response carries no feels (line off, slot degrades).
 *
 * @param {Object} provider Active provider (reads .options.fetchFeels/feelsFormula,
 *   .startTime/.tempTrend, writes .feelsTrend/.currentFeels).
 * @param {Object|null} json Parsed gust-call response, or null on parse failure.
 * @returns {void}
 */
function adoptFeels(provider, json) {
    // The request happens regardless (it carries the gusts), so the gate saves only
    // the timestamp-indexed remap — but it keeps "no feels selection" meaning no
    // feels data on every provider, so the temp slot degrades identically.
    var formula = provider.options.feelsFormula;
    if (!provider.options.fetchFeels) { return; }
    var steadman = formula === feelsLike.FORMULA_STEADMAN;
    var hours = hourlyWindow.fetchHours(provider.options, provider.startTime);
    var feels = json ? mapFeels(json, provider.startTime, hours) : null;
    // The Steadman option takes its moisture from this call's dew point (the
    // series adoptDewAndDirection maps for the dew slot), not a relative
    // humidity: the temps are the main call's model (ECMWF IFS by default) while
    // this call is best_match, and an RH only means something at the temperature it was
    // computed for, whereas a dew point carries the moisture model's own vapour
    // pressure whichever T it is paired with (feelsLikeFromDewF). Read only
    // under Steadman: under 'provider' a response with a dew point but no
    // apparent_temperature still leaves the line off, as before.
    var dew = (steadman && json) ? mapDew(json, provider.startTime, hours) : null;
    if (feels || dew) {
        // The resolver backfills: Steadman where computable, else the API value,
        // else that hour's (already-°F) temp. windTrend is the main call's km/h.
        provider.feelsTrend = feelsLike.resolveFeelsTrendFromDew(formula, feels,
            provider.tempTrend, dew, provider.windTrend);
    }
    var current = json && json.current;
    if (current) {
        // km/h and °F: the aux request asks for both units explicitly.
        var currentFeels = feelsLike.resolveCurrentFeelsFromDew(formula,
            current.apparent_temperature, provider.currentTemp,
            current.dew_point_2m, current.wind_speed_10m);
        if (currentFeels !== null) {
            provider.currentFeels = currentFeels;
        }
    }
}

/**
 * Build a minimal keyless Open-Meteo request for hourly UV index only,
 * mirroring the gust call's unixtime/GMT conventions so buckets align with the
 * main window by timestamp (ECMWF IFS, the main forecast's default model, omits
 * UV, and DWD has no UV at all). Pins GFS: it is the source of Open-Meteo's UV almost
 * everywhere, and its UV is the MEAN of the hour ending at the stamp (built
 * from GFS's time-averaged UV-B flux) -- but best_match hands the UK and
 * Ireland to the Met Office UKV model, whose UV is an instant at the stamp, so
 * the same stamp meant two different hours depending on where the watch was.
 * With GFS everywhere, mapUv reads one bucket ahead for every location. Four
 * GMT days while the UV slot shows its day max or the window is the long span's
 * 68 h (its last read is bucket anchor + 68, past the 72 of three; two hold the
 * 24 h window, three emery's 26):
 * the UV window reaches PEAK_HOURS ahead so the UV slot can name TOMORROW's peak, the end of the phone's local tomorrow can fall on the
 * third GMT day (far-east zones early in their morning), and the one-bucket-
 * ahead read reaches an hour past that.
 * @param {number} lat Latitude in decimal degrees.
 * @param {number} lon Longitude in decimal degrees.
 * @param {boolean} [dayPeak] Whether the UV slot shows its day max.
 * @param {number} [hours] The graph's window (windowHours); 24 when absent.
 * @returns {string} Fully-formed UV request URL.
 */
function buildUvUrl(lat, lon, dayPeak, hours) {
    return OPEN_METEO_BASE
        + '?latitude=' + lat
        + '&longitude=' + lon
        + '&hourly=uv_index'
        + '&timeformat=unixtime'
        + '&timezone=GMT'
        + '&models=ncep_gfs_global'
        + '&forecast_days=' + auxDays(dayPeak, hours);
}

/**
 * Extract a reachHours(hours) UV window aligned to a forecast start time — PEAK_HOURS,
 * longer than the 24 h forecast window, so the UV slot can place tomorrow's peak, or
 * the long span's 68 h window (the graph still takes only its own hours; getPayload
 * slices) — indexing the
 * response's hourly uv_index by timestamp (so a feed whose offset differs still
 * lines up). GFS UV is the mean of the hour ENDING at its stamp (buildUvUrl), so
 * entry i -- the hour starting at startTime + i h, where the UV slot's current
 * reading and the day peaks put it -- reads the bucket stamped an hour later,
 * the one-bucket-ahead rule the gust and rain follow. Read at its own stamp,
 * the UV and the day-max hold ran an hour late. Missing/non-numeric buckets
 * become null (getPayload coerces to 0).
 * @param {Object} json Parsed Open-Meteo response carrying hourly.uv_index.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} [hours] The graph's window (windowHours); FORECAST_HOURS when absent.
 * @returns {Array.<(number|null)>|null} UV values, or null when malformed.
 */
function mapUv(json, startTime, hours) {
    return alignHourly(json, 'uv_index', startTime + HOUR_SECONDS, hourlyWindow.reachHours(hours));
}

/**
 * Fetch UV from Open-Meteo into provider.uvTrend, but only when
 * provider.options.fetchUv is set (UV is on a line or in a slot). Runs after the
 * caller's adoptMapped, which already left uvTrend at [] (the main response
 * carries no UV) — so a failed/empty UV call leaves the UV line off and the slot
 * at '--' rather than failing the whole forecast, or, on a reused provider
 * instance, shipping the previous cycle's window against the new startTime.
 * Shared by the Open-Meteo provider and the source plan's UV fill for a provider
 * that sends none (weather/adapter/source-ports.js: DWD's).
 * @param {Object} provider Active provider (reads .options.fetchUv/.startTime, writes .uvTrend).
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {Function} done Continuation (always called exactly once).
 * @returns {void}
 */
function fetchUvInto(provider, lat, lon, done) {
    // A provider without options skips the request (fail-safe, like day-peaks' wanted/recall).
    if (!(provider.options && provider.options.fetchUv)) { done(); return; }
    var hours = hourlyWindow.fetchHours(provider.options, provider.startTime);
    var uvUrl = buildUvUrl(lat, lon, dayPeaks.wanted(provider, 'uv'), hours);
    request(uvUrl, 'GET', function(resp) {
        var uvs = null;
        try { uvs = mapUv(JSON.parse(resp), provider.startTime, hours); }
        catch (ex) { uvs = null; }
        if (uvs) { provider.uvTrend = uvs; }
        done();
    }, function(err) {
        console.log('[!] Open-Meteo uv request failed: ' + JSON.stringify(err));
        done();
    });
}

/**
 * Whether a mapped window holds a reading: a number for one hour at least. A window the
 * response has no bucket for comes back all null (a forecast whose hours are not on the GMT
 * hour, such as a provider's local hours on the half hour), and its reading stays empty
 * rather than drawing a clear sky.
 * @param {?Array} series A mapped window (alignHourly), or null when malformed.
 * @returns {boolean}
 */
function holdsReading(series) {
    return Boolean(series) && series.some(function(v) { return typeof v === 'number'; });
}

/**
 * The cloud cover of a fill's answer, from the hour startTime on: its layers weighted as the
 * main request's are (cloudSlice).
 * @param {Object} json Parsed Open-Meteo response.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} hours Window length (windowHours).
 * @returns {?Array.<number>} null when the answer holds no total cover.
 */
function mapFillCloud(json, startTime, hours) {
    var aligned = {};
    FILL_FIELDS.cloud.hourly.forEach(function(field) { aligned[field] = alignHourly(json, field, startTime, hours); });
    return holdsReading(aligned.cloud_cover) ? cloudSlice(aligned, 0, aligned.cloud_cover.length) : null;
}

/**
 * The air pressure of a fill's answer, from the hour startTime on.
 * @param {Object} json Parsed Open-Meteo response.
 * @param {number} startTime Window start in epoch seconds.
 * @param {number} hours Window length (windowHours).
 * @returns {?Array.<(number|null)>}
 */
function mapFillPressure(json, startTime, hours) {
    return alignHourly(json, 'pressure_msl', startTime, hours);
}

// Open-Meteo's request for the other readings a provider lacks (fetchReadingsInto), per reading
// it brings: the hourly fields it asks for, the series they land on and how they are read,
// aligned by time to the provider's startTime, or `now`, the value of the moment it lands (the
// humidity now): its key, and the field whose first hour it is. All five are values at the
// hour's stamp, so none reads a bucket ahead, and all five come from best_match: ECMWF IFS, the
// main request's default model, sends no dew point or wind bearing. A reading whose window holds
// no number keeps what the provider had (holdsReading): one of the moment, its first hour.
var FILL_FIELDS = {
    humidity: { hourly: ['relative_humidity_2m'], now: { key: 'currentHumidity', field: 'relative_humidity_2m' } },
    dew: { hourly: ['dew_point_2m'], key: 'dewTrend', map: mapDew },
    windDir: { hourly: ['wind_direction_10m'], key: 'windDirTrend', map: mapWindDirection },
    // The hours weighted as the main request's are.
    cloud: { hourly: ['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'], key: 'cloudTrend',
        map: mapFillCloud },
    pressure: { hourly: ['pressure_msl'], key: 'pressureTrend', map: mapFillPressure }
};
/**
 * Put the readings of a fill's answer on the provider, aligned to its startTime: each one whose
 * window holds a number (one of the moment: its first hour); the others keep what the provider
 * had (FILL_FIELDS).
 * @param {Object} provider The provider the readings go on (reads startTime).
 * @param {Object} json Parsed Open-Meteo response.
 * @param {number} hours The graph's window (windowHours).
 * @param {string[]} readings FILL_FIELDS ids.
 * @returns {void}
 */
function adoptFill(provider, json, hours, readings) {
    readings.forEach(function(id) {
        var field = FILL_FIELDS[id];
        var series = field.key ? field.map(json, provider.startTime, hours) : null;
        var now = field.now ? alignHourly(json, field.now.field, provider.startTime, 1) : null;
        if (!holdsReading(field.key ? series : now)) { return; }
        if (field.key) { provider[field.key] = series; }
        if (field.now) { provider[field.now.key] = now ? now[0] : null; }
    });
}

/**
 * Build Open-Meteo's request for the other readings a provider lacks: the hourly fields of the readings asked for, in °F (the dew
 * point), unixtime and GMT like the aux calls, so the buckets line up with the provider's
 * hours by timestamp, over the graph's window (auxDays).
 * @param {number} lat Latitude in decimal degrees.
 * @param {number} lon Longitude in decimal degrees.
 * @param {string[]} readings FILL_FIELDS ids.
 * @param {number} [hours] The graph's window (windowHours); 24 when absent.
 * @returns {string} Fully-formed request URL.
 */
function buildReadingsUrl(lat, lon, readings, hours) {
    var fields = [];
    readings.forEach(function(id) { fields = fields.concat(FILL_FIELDS[id].hourly); });
    return OPEN_METEO_BASE
        + '?latitude=' + lat
        + '&longitude=' + lon
        + '&hourly=' + fields.join(',')
        + '&temperature_unit=fahrenheit'
        + '&timeformat=unixtime'
        + '&timezone=GMT'
        + '&forecast_days=' + auxDays(false, hours);
}

/**
 * Fetch the readings a provider lacks from Open-Meteo in one request, onto the provider's
 * series, aligned to its startTime: the source plan's fill of the other readings
 * (source-plan.js fillSteps, run through weather/adapter/source-ports.js). It always calls back; a failed request leaves
 * every series as it was, and an answer without a reading's hours leaves that one.
 * @param {Object} provider The provider the readings go on (reads .options and .startTime).
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {string[]} readings Reading ids (the drawn-only readings but UV: provider-readings.js
 *   DRAWN_ONLY); others are skipped.
 * @param {Function} done Continuation (always called exactly once).
 * @returns {void}
 */
function fetchReadingsInto(provider, lat, lon, readings, done) {
    var wanted = readings.filter(function(id) { return Object.prototype.hasOwnProperty.call(FILL_FIELDS, id); });
    if (!wanted.length) { done(); return; }
    var hours = hourlyWindow.fetchHours(provider.options, provider.startTime);
    request(buildReadingsUrl(lat, lon, wanted, hours), 'GET', function(resp) {
        var json = null;
        try { json = JSON.parse(resp); }
        catch (ex) { json = null; }
        if (json) { adoptFill(provider, json, hours, wanted); }
        done();
    }, function(err) {
        console.log('[!] Open-Meteo readings request failed: ' + JSON.stringify(err));
        done();
    });
}

// The days fill's request (fetchDaysInto), per reading it brings (source-plan.js DAYS_READINGS):
// the hourly fields it asks for. weather_code rides every one: each hour's condition, which Daily
// summary reads. The feels-like is resolved by the feels-like formula from Open-Meteo's own
// apparent temperature and dew point, as the Provider Open-Meteo's is (adoptFeels).
var DAYS_FIELDS = {
    temperature: ['temperature_2m'],
    feels: ['apparent_temperature', 'dew_point_2m'],
    dew: ['dew_point_2m'],
    rainChance: ['precipitation_probability'],
    rainAmount: ['precipitation'],
    wind: ['windspeed_10m'],
    gust: ['windgusts_10m'],
    cloud: FILL_FIELDS.cloud.hourly,
    pressure: ['pressure_msl']
};

/**
 * Build the days fill's request: the hourly fields of the readings it brings (DAYS_FIELDS) and each
 * hour's condition, from the default weather model, ECMWF IFS, whose chance matches its amounts as
 * the Provider Open-Meteo's does (buildForecastUrl), and which answers every field here (a recorded
 * answer: plugins/test/fixtures/open-meteo-freiburg-forecast.json). °F, km/h, mm, unixtime and GMT
 * like the main request, over the days' seven GMT days (DAYS_FORECAST_DAYS), so the buckets line up
 * with the provider's hours by timestamp. UV is not asked: the model has none.
 * @param {number} lat Latitude in decimal degrees.
 * @param {number} lon Longitude in decimal degrees.
 * @param {string[]} readings DAYS_FIELDS ids; others are skipped.
 * @returns {string} Fully-formed request URL.
 */
function buildDaysUrl(lat, lon, readings) {
    var fields = [];
    readings.concat(['condition']).forEach(function(id) {
        var own = id === 'condition' ? ['weather_code']
            : Object.prototype.hasOwnProperty.call(DAYS_FIELDS, id) ? DAYS_FIELDS[id] : [];
        own.forEach(function(field) { if (fields.indexOf(field) === -1) { fields.push(field); } });
    });
    return OPEN_METEO_BASE
        + '?latitude=' + lat
        + '&longitude=' + lon
        + '&hourly=' + fields.join(',')
        + '&temperature_unit=fahrenheit'
        + '&windspeed_unit=kmh'
        + '&precipitation_unit=mm'
        + '&timeformat=unixtime'
        + '&timezone=GMT'
        + '&models=' + openMeteoModels.DEFAULT
        + '&forecast_days=' + DAYS_FORECAST_DAYS;
}

/**
 * Map the days fill's answer onto the provider's hours from startTime (days-fill.js SERIES), read
 * as the main request's are: the temperature, the feels-like, the dew point, the wind, the cloud
 * cover and the pressure at the hour's stamp; the amount, the gusts and the condition one bucket
 * ahead (each describes the hour before its stamp); the chance by the default model's block
 * (chanceSlice). A reading not asked for, or that the answer holds none of, is empty.
 * @param {Object} json Parsed Open-Meteo response.
 * @param {number} startTime The provider's first hour, epoch seconds.
 * @param {number} hours The hours to map (hourly-window.js fetchHours).
 * @param {string[]} readings DAYS_FIELDS ids asked for.
 * @param {string} formula The feels-like formula (fetch-options.js feelsFormula).
 * @returns {?Object} The fill: startTime and its series; null for an answer without an hour of
 *   temperature in the window.
 */
function mapDays(json, startTime, hours, readings, formula) {
    var temps = alignHourly(json, 'temperature_2m', startTime, hours);
    if (!holdsReading(temps)) { return null; }
    var asked = function(id) { return readings.indexOf(id) !== -1; };
    var at = function(field) { var s = alignHourly(json, field, startTime, hours); return holdsReading(s) ? s : []; };
    var ahead = function(field) {
        var s = alignHourly(json, field, startTime + HOUR_SECONDS, hours);
        return holdsReading(s) ? s : [];
    };
    var hourly = json.hourly;
    var wind = asked('wind') ? at('windspeed_10m') : [];
    var codes = ahead('weather_code');
    var out = {
        startTime: startTime,
        tempTrend: temps,
        precipTrend: asked('rainChance') && hasChanceArrays(hourly)
            ? chanceSlice(hourly, startTime, hours, openMeteoModels.chanceRow(openMeteoModels.DEFAULT).chanceHours) || []
            : [],
        rainTrend: asked('rainAmount') ? ahead('precipitation') : [],
        conditionTrend: codes.map(condition.fromWmo),
        windTrend: wind,
        gustTrend: asked('gust') ? ahead('windgusts_10m') : [],
        dewTrend: asked('dew') ? at('dew_point_2m') : [],
        cloudTrend: asked('cloud') ? (mapFillCloud(json, startTime, hours) || []) : [],
        pressureTrend: asked('pressure') ? at('pressure_msl') : []
    };
    out.feelsTrend = asked('feels')
        ? feelsLike.resolveFeelsTrendFromDew(formula, alignHourly(json, 'apparent_temperature', startTime, hours), temps,
            alignHourly(json, 'dew_point_2m', startTime, hours), wind.length ? wind : null)
        : [];
    return out;
}

/**
 * Fetch Open-Meteo's hours through the days' end for the place in one request, into the
 * provider's daysFill (days-fill.js joins them past the provider's reach): the source plan's days
 * fill (source-plan.js daysStep, run through weather/adapter/source-ports.js). It always calls
 * back; a failed request, or an answer without the temperature's hours, leaves the daysFill as it
 * was. Its log line names the failure's code alone, never the URL, which holds the place.
 * @param {Object} provider The provider the hours go on (reads .options and .startTime, writes
 *   .daysFill).
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {string[]} readings The readings the fill brings (source-plan.js daysStep).
 * @param {Function} done Continuation (always called exactly once).
 * @returns {void}
 */
function fetchDaysInto(provider, lat, lon, readings, done) {
    var hours = hourlyWindow.fetchHours(provider.options, Math.floor(Date.now() / 1000));
    var formula = provider.options ? provider.options.feelsFormula : undefined;
    request(buildDaysUrl(lat, lon, readings), 'GET', function(resp) {
        var fill = null;
        try { fill = mapDays(JSON.parse(resp), provider.startTime, hours, readings, formula); }
        catch (ex) { fill = null; }
        if (fill) { provider.daysFill = fill; }
        done();
    }, function(err) {
        console.log('[!] Open-Meteo days request failed: ' + (err && err.code));
        done();
    });
}

// The weather models that had no forecast for a place (noForecast), each with the last
// NO_FORECAST_PLACES such places, to a tenth of a degree, for NO_FORECAST_MS: a fetch there asks
// the default model at once, without the request the model would refuse again. A few, so a
// position that wavers across a tenth's edge does not ask the model again at every other fetch;
// for some hours, so an answer that failed for another reason (a run without its temperatures,
// the phone's clock gone wrong) keeps the model away no longer. Kept in memory only, so a PKJS
// start asks the model again.
var noForecastAt = {};
var NO_FORECAST_PLACES = 4;
var NO_FORECAST_MS = 6 * 60 * 60 * 1000;

/**
 * A place to a tenth of a degree (about 11 km), the key noForecastAt keeps.
 * @param {*} lat Latitude, a number or decimal text.
 * @param {*} lon Longitude.
 * @returns {string}
 */
function placeKey(lat, lon) {
    return Math.round(Number(lat) * 10) / 10 + ',' + Math.round(Number(lon) * 10) / 10;
}

/**
 * The places a model had no forecast for that are still known at a time (noForecastAt).
 * @param {string} model A model id.
 * @param {number} now Epoch ms.
 * @returns {Array<{place: string, until: number}>} The newest last.
 */
function knownNoForecast(model, now) {
    return (noForecastAt[model] || []).filter(function(known) { return known.until > now; });
}

/**
 * Note that a model had no forecast for a place (noForecastAt), the newest last.
 * @param {string} model A model id.
 * @param {string} place A placeKey.
 * @param {number} now Epoch ms.
 * @returns {void}
 */
function rememberNoForecast(model, place, now) {
    var places = knownNoForecast(model, now).filter(function(known) { return known.place !== place; });
    noForecastAt[model] = places.concat([{ place: place, until: now + NO_FORECAST_MS }]).slice(-NO_FORECAST_PLACES);
}

/**
 * Whether a main request's failure says the model has no forecast for the place: Open-Meteo
 * answers HTTP 400 outside a regional model's area, and a model can answer without a day of
 * temperatures or a chance there (mapResponse). The fetch takes the default model instead. Any
 * other failure (the server, the connection, the daily limit) would be the default's too.
 * @param {{code: string}} mainFailure The failure value (requestMapped).
 * @returns {boolean}
 */
function noForecast(mainFailure) {
    return mainFailure.code === 'openmeteo_status_400' || mainFailure.code === 'openmeteo_missing_fields';
}

/**
 * Ask for one model's forecast and map it: for a model without a chance, ECMWF's chance
 * request first, whose answer the main one is mapped with (a failed one fails the forecast).
 * @param {string} model A model id (open-meteo-models.js).
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {number} hours The graph's window (windowHours).
 * @param {Function} onMapped Receives the mapped forecast.
 * @param {Function} onFailure Receives a failure value.
 * @param {boolean} [days] Whether the days are fetched (buildForecastUrl).
 * @returns {void}
 */
function requestForecast(model, lat, lon, hours, onMapped, onFailure, days) {
    var main = function(chance) {
        WeatherProvider.requestMapped({
            url: buildForecastUrl(lat, lon, hours, model, days), id: 'openmeteo', label: 'Open-Meteo',
            map: function(json) {
                return mapResponse(json, Math.floor(Date.now() / 1000), hours, { model: model, chance: chance });
            }
        }, onMapped, onFailure);
    };
    if (!openMeteoModels.asksChance(model)) {
        main(null);
        return;
    }
    WeatherProvider.requestMapped({
        url: buildChanceUrl(lat, lon, hours, model), id: 'openmeteo_chance', label: 'Open-Meteo chance',
        map: function(json) { return hasChanceArrays(json && json.hourly) ? json : null; }
    }, main, onFailure);
}

OpenMeteoProvider.prototype.withProviderData = function(lat, lon, force, onSuccess, onFailure) {
    // requestMapped owns the parse/missing-fields/error-code grammar; adoptMapped
    // assigns the mapped forecast (gustTrend included: ECMWF IFS, the default
    // model, returns all-null gusts, so the aux call below overrides when available).
    // The graph's window: 24 hours, or emery's 26 or 68, or through the days' end while a screen
    // shows a days graph or Daily summary (fetch-options.js).
    var hours = hourlyWindow.fetchHours(this.options, Math.floor(Date.now() / 1000));
    var days = Boolean(this.options.days);
    var self = this;
    // The settings' weather model (fetch-options.js openMeteoModel), or the default where it
    // had no forecast for this place.
    var picked = openMeteoModels.modelRow(this.options.openMeteoModel).id;
    var place = placeKey(lat, lon);
    var model = knownNoForecast(picked, Date.now()).some(function(known) { return known.place === place; })
        ? openMeteoModels.DEFAULT : picked;
    var adopt = function(mapped) {
        // Total: feels, dew point, the wind bearing and UV ride the aux calls
        // below, so the mapped shape lacks their keys and adoptMapped leaves them
        // []/null — on a reused provider instance an aux failure degrades to
        // line-off / '--' / no arrow instead of shipping the previous window's
        // values against the new startTime.
        self.adoptMapped(mapped);
        // The pinned models don't all output 10m gusts, apparent temperature,
        // dew point or the wind bearing (ECMWF IFS sends none of them), so fetch
        // them all from best_match and align by timestamp. Non-fatal: a failed
        // or empty call just leaves what adoptMapped set (the main response's
        // gusts, []/null feels, dew and bearing), so the gust/feels lines stay
        // hidden, the dew slot shows '--' and the wind arrow is omitted rather
        // than failing the whole forecast.
        var gustUrl = buildGustUrl(lat, lon, dayPeaks.wanted(self, 'gust'), hours);
        request(gustUrl, 'GET', function(gustResponse) {
            var aux = null;
            var gusts = null;
            try {
                aux = JSON.parse(gustResponse);
                gusts = mapGusts(aux, self.startTime, hours);
            }
            catch (gustEx) {
                gusts = null;
            }
            if (gusts) {
                self.gustTrend = gusts;
            }
            adoptFeels(self, aux);
            adoptDewAndDirection(self, aux);
            fetchUvInto(self, lat, lon, onSuccess);
        }, function(gustError) {
            console.log('[!] Open-Meteo gust request failed: ' + JSON.stringify(gustError));
            fetchUvInto(self, lat, lon, onSuccess);
        });
    };
    requestForecast(model, lat, lon, hours, adopt, function(mainFailure) {
        if (model === openMeteoModels.DEFAULT || !noForecast(mainFailure)) {
            onFailure(mainFailure);
            return;
        }
        // The picked model has no forecast here: the default's serves, and the fetch's
        // telemetry carries why once (fetch-cycle.js recoveredFailure).
        rememberNoForecast(model, place, Date.now());
        if (!self.recoveredFailure) { self.recoveredFailure = mainFailure; }
        requestForecast(openMeteoModels.DEFAULT, lat, lon, hours, adopt, onFailure, days);
    }, days);
};

/**
 * Forget the places without a forecast, as a PKJS start does (tests only).
 * @returns {void}
 */
function resetForTests() {
    noForecastAt = {};
}

module.exports = {
    _resetForTests: resetForTests,
    mapResponse: mapResponse,
    buildForecastUrl: buildForecastUrl,
    DAYS_FORECAST_DAYS: DAYS_FORECAST_DAYS,
    buildChanceUrl: buildChanceUrl,
    buildGustUrl: buildGustUrl,
    mapGusts: mapGusts,
    mapFeels: mapFeels,
    adoptFeels: adoptFeels,
    mapDew: mapDew,
    mapWindDirection: mapWindDirection,
    adoptDewAndDirection: adoptDewAndDirection,
    buildUvUrl: buildUvUrl,
    mapUv: mapUv,
    fetchUvInto: fetchUvInto,
    FILL_FIELDS: FILL_FIELDS,
    adoptFill: adoptFill,
    buildReadingsUrl: buildReadingsUrl,
    fetchReadingsInto: fetchReadingsInto,
    DAYS_FIELDS: DAYS_FIELDS,
    buildDaysUrl: buildDaysUrl,
    mapDays: mapDays,
    fetchDaysInto: fetchDaysInto,
    OpenMeteoProvider: OpenMeteoProvider
};
