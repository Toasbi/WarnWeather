var WeatherProvider = require('../provider.js');
var mphToKmh = require('../../../wire/domain/wire-units.js').mphToKmh;
var condition = require('../../domain/condition.js');
var hourlyWindow = require('../../domain/hourly-window.js');
var request = WeatherProvider.request;
// The free 5 day / 3 hour forecast (the One Call key answers it): the days past One Call's 48 hours.
var FORECAST_3H_URL = 'https://api.openweathermap.org/data/2.5/forecast';
var failure = WeatherProvider.failure;

/**
 * Lift one numeric field out of the One Call `hourly` array, aligned 1:1 with
 * the other trends. A missing or non-finite hour becomes `null`, not 0: unlike
 * pressure (0 hPa is impossible) a dew point of 0 °F and a bearing of 0° (due
 * north) are both real readings, so a zero fallback would read as data instead
 * of as a gap. Consumers take the head and degrade on null — '--' for the dew
 * slot, no arrow for the wind slots. An `hourly` with no usable value at all
 * collapses to [], the "unsourced" contract the normalized fields promise, so
 * getPayload omits the key entirely.
 *
 * @param {Object[]} hourly One Call `hourly` entries.
 * @param {string} field Field name to lift out of each entry.
 * @param {Function|null} transform Optional (number) => number applied to each
 *   sound value; skipped for gaps.
 * @returns {Array<number|null>} One entry per hour, or [] when none are numeric.
 */
function hourlyTrend(hourly, field, transform) {
    var sourced = false;
    var trend = hourly.map(function(entry) {
        var value = entry ? entry[field] : undefined;
        if (typeof value !== 'number' || !isFinite(value)) { return null; }
        sourced = true;
        return transform ? transform(value) : value;
    });
    return sourced ? trend : [];
}

// Shared bearing fold (wire-units.js): null-tolerant, [0, 360).
var normalizeBearing = require('../../../wire/domain/wire-units.js').normalizeBearing;

/**
 * The weather condition (condition.js) One Call's current block names: the id
 * of its first `weather` entry, the primary one.
 *
 * @param {Object} current One Call `current`.
 * @returns {?string} A condition id, or null when it names none.
 */
function currentConditionOf(current) {
    var primary = Array.isArray(current.weather) ? current.weather[0] : null;
    return condition.fromOwm(primary ? primary.id : null);
}

/**
 * Map a One Call 3.0 response (units=imperial) onto the mapped-forecast
 * vocabulary (WeatherProvider.MAPPED_KEYS). Pure: it reads no options and no
 * instance state — adoptMapped applies the feels/uv gates and the Units tab's
 * feels-like formula. The unit work lives here: wind/gust mph → km/h,
 * rain.1h + snow.1h in mm, pressure 0 per missing hour (0 hPa is impossible,
 * so forecast-series reads it as a gap), dew point and bearing null per missing
 * hour and [] when wholly unsourced (hourlyTrend). The weather condition now is
 * current.weather[0].id (currentConditionOf), and the sun times are today's and
 * tomorrow's from `daily` (sunTimesOf).
 *
 * Precondition: `json.hourly` is a non-empty array and `json.current` an
 * object — withOwmResponse and withProviderData reject anything else first.
 *
 * @param {Object} json Parsed One Call response.
 * @returns {Object} The mapped forecast; carries every key of MAPPED_KEYS.all.
 */
function mapOneCall(json) {
    var hourly = json.hourly;
    var current = json.current;
    return {
        tempTrend: hourly.map(function(entry) {
            return entry.temp;
        }),
        precipTrend: hourly.map(function(entry) {
            return entry.pop;
        }),
        rainTrend: hourly.map(function(entry) {
            var rainAmount = (entry.rain && typeof entry.rain['1h'] === 'number') ? entry.rain['1h'] : 0;
            var snowAmount = (entry.snow && typeof entry.snow['1h'] === 'number') ? entry.snow['1h'] : 0;
            return rainAmount + snowAmount;
        }),
        windTrend: hourly.map(function(entry) {
            return mphToKmh(entry.wind_speed); // units=imperial → mph; normalize to km/h
        }),
        gustTrend: hourly.map(function(entry) {
            return mphToKmh(entry.wind_gust); // units=imperial → mph; normalize to km/h
        }),
        // OWM One Call hourly UV index. It rides the one response (no
        // extra request); adoptMapped keeps it only when options.fetchUv is on.
        uvTrend: hourly.map(function(entry) {
            return typeof entry.uvi === 'number' ? entry.uvi : 0;
        }),
        pressureTrend: hourly.map(function(entry) {
            return typeof entry.pressure === 'number' ? entry.pressure : 0; // One Call hourly pressure is sea-level hPa
        }),
        cloudTrend: hourly.map(function(entry) {
            return typeof entry.clouds === 'number' ? entry.clouds : 0; // One Call hourly cloudiness, %
        }),
        // Dew point rides the same One Call response — no extra request,
        // and already °F because the call is units=imperial, which is exactly
        // the unit the normalized field wants. No conversion.
        dewTrend: hourlyTrend(hourly, 'dew_point', null),
        // Wind bearing, degrees, meteorological "comes from" — the convention
        // OWM reports and the normalized field keeps. The downwind flip the
        // arrow draws happens once, later, at bake time.
        windDirTrend: hourlyTrend(hourly, 'wind_deg', normalizeBearing),
        // Feels-like inputs, all from the same response: the API's feels_like
        // (already °F under units=imperial, null per missing hour), humidity (%)
        // and the km/h windTrend above. adoptMapped's resolvers pick per hour
        // between the API value and Steadman under the Units tab's formula; a
        // missing hour falls back to the actual temp so the series stays numeric
        // (a feels of 0 °F is real).
        feelsTrend: hourlyTrend(hourly, 'feels_like', null),
        humidityTrend: hourlyTrend(hourly, 'humidity', null),
        // Raw readings; the resolver treats a non-number as missing, so a
        // missing current.feels_like yields null (→ FEELS_CURRENT omitted, the
        // temp slot degrades). current.wind_speed is mph like the hourly one; a
        // missing reading stays null (never "calm").
        currentFeels: current.feels_like,
        currentHumidity: current.humidity,
        currentWindKmh: typeof current.wind_speed === 'number' ? mphToKmh(current.wind_speed) : null,
        startTime: hourly[0].dt,
        currentTemp: current.temp,
        currentCondition: currentConditionOf(current),
        // Each hour's condition (the days read it): its first `weather` entry, as now's.
        conditionTrend: hourly.map(function(entry) { return currentConditionOf(entry); }),
        sunTimes: sunTimesOf(json.daily),
        dailyForecast: dailyOf(json.daily)
    };
}

/**
 * One Call's own daily forecast (forecast-model.js MAPPED_KEYS.daily): each day's high and low
 * (°F under units=imperial) and condition, `at` the day's dt, its local noon.
 *
 * @param {*} daily One Call `daily`.
 * @returns {?Array<{at: number, high: ?number, low: ?number, condition: ?string}>} null without one.
 */
function dailyOf(daily) {
    if (!Array.isArray(daily) || !daily.length) { return null; }
    return daily.filter(function(day) { return day && typeof day.dt === 'number'; }).map(function(day) {
        var temp = day.temp || {};
        return {
            at: day.dt,
            high: typeof temp.max === 'number' ? temp.max : null,
            low: typeof temp.min === 'number' ? temp.min : null,
            condition: currentConditionOf(day)
        };
    });
}

// The free 5 day / 3 hour forecast's stamps are 3 hours apart; each record's rain and snow are
// the 3 hours before its stamp.
var STEP_SECONDS = 3 * 3600;

/**
 * The 5 day / 3 hour forecast's records made hourly, as One Call `hourly` entries, for the hours
 * after `after` up to `end` (the days' reach, past One Call's 48 hours): the instants (temperature,
 * feels-like, wind, pressure, cloud, humidity, bearing) run linearly from the record before to the
 * record at or after the hour, each record's 3-hour rain and snow spread evenly over its hours
 * (totals kept) with its chance and condition. No UV and no dew point: the records have none.
 *
 * @param {*} list The forecast's `list` (units=imperial: °F, mph).
 * @param {number} after The last One Call hour, epoch seconds.
 * @param {number} end The first hour not wanted, epoch seconds.
 * @returns {Object[]} One Call-shaped hourly entries, ascending; [] for an unusable list.
 */
function hourlyFrom3h(list, after, end) {
    var rows = Array.isArray(list) ? list.filter(function(r) {
        return r && typeof r.dt === 'number' && r.main && typeof r.main.temp === 'number';
    }) : [];
    var out = [];
    var t, k = 0, block, a, b;
    for (t = after + 3600; t < end; t += 3600) {
        // The record whose 3 hours hold the hour [t, t + 1 h): the first stamped after t.
        while (k < rows.length && rows[k].dt <= t) { k += 1; }
        if (k >= rows.length || rows[k].dt - t > STEP_SECONDS) { break; }
        block = rows[k];
        // The instants at t: between the record at or before it and the one after.
        b = block;
        a = k > 0 && block.dt - rows[k - 1].dt === STEP_SECONDS ? rows[k - 1] : block;
        out.push(hourEntry(t, a, b, a === b ? 1 : (t - a.dt) / STEP_SECONDS, block));
    }
    return out;
}

/**
 * One hour between two 3-hourly records (hourlyFrom3h).
 * @param {number} t The hour's stamp, epoch seconds.
 * @param {Object} a The record at or before the hour (or `b`).
 * @param {Object} b The record after it.
 * @param {number} f How far from a to b, 0..1.
 * @param {Object} block The record whose 3 hours hold the hour: its rain, chance and condition.
 * @returns {Object} A One Call hourly entry.
 */
function hourEntry(t, a, b, f, block) {
    var lerp = function(x, y) {
        if (typeof x === 'number' && typeof y === 'number') { return x + (y - x) * f; }
        return typeof y === 'number' ? y : undefined;
    };
    var am = a.main || {}, bm = b.main || {}, aw = a.wind || {}, bw = b.wind || {};
    var spread = function(amount) {
        return amount && typeof amount['3h'] === 'number' ? { '1h': amount['3h'] / 3 } : undefined;
    };
    return {
        dt: t,
        temp: lerp(am.temp, bm.temp),
        feels_like: lerp(am.feels_like, bm.feels_like),
        pressure: lerp(am.pressure, bm.pressure),
        humidity: lerp(am.humidity, bm.humidity),
        clouds: lerp(a.clouds && a.clouds.all, b.clouds && b.clouds.all),
        wind_speed: lerp(aw.speed, bw.speed),
        wind_gust: lerp(aw.gust, bw.gust),
        wind_deg: bw.deg,
        pop: block.pop,
        rain: spread(block.rain),
        snow: spread(block.snow),
        weather: block.weather
    };
}

/**
 * Today's and tomorrow's sunrise and sunset from One Call's daily, in the order the
 * sun events read them. In polar day or night One Call leaves them out or sends 0:
 * such times make no usable pair, and the sun events take SunCalc's instead
 * (sun-events.js nextSunEvents), as they do without two days.
 *
 * @param {*} daily One Call `daily`.
 * @returns {?Array<{type: string, at: *}>} The four times (`at` in epoch seconds,
 *   as One Call sends it), or null with fewer than two days.
 */
function sunTimesOf(daily) {
    if (!Array.isArray(daily) || daily.length < 2) { return null; }
    return [
        { type: 'sunrise', at: daily[0].sunrise },
        { type: 'sunset', at: daily[0].sunset },
        { type: 'sunrise', at: daily[1].sunrise },
        { type: 'sunset', at: daily[1].sunset }
    ];
}

var OpenWeatherMapProvider = function(apiKey) {
    this._super.call(this);
    this.name = 'OpenWeatherMap';
    this.id = 'openweathermap';
    // Trimmed like the settings page's Test button, so a key stored with paste
    // whitespace (saved before the page trimmed it) doesn't test fine then 401.
    this.apiKey = typeof apiKey === 'string' ? apiKey.trim() : apiKey;
    console.log('Constructed (key ' + (this.apiKey ? 'set' : 'missing') + ')');
};

OpenWeatherMapProvider.prototype = Object.create(WeatherProvider.prototype);
OpenWeatherMapProvider.prototype.constructor = OpenWeatherMapProvider;
OpenWeatherMapProvider.prototype._super = WeatherProvider;

OpenWeatherMapProvider.prototype.withOwmResponse = function(lat, lon, callback, onFailure) {
    var url = 'https://api.openweathermap.org/data/3.0/onecall?appid=' + encodeURIComponent(this.apiKey) + '&lat=' + lat + '&lon=' + lon + '&units=imperial&exclude=alerts,minutely';

    request(
        url,
        'GET',
        (function(response) {
            var weatherData;
            try {
                weatherData = JSON.parse(response);
            }
            catch (ex) {
                onFailure(failure('provider_data', 'owm_parse_error'));
                return;
            }
            if (!weatherData || !weatherData.hourly || !weatherData.current || !weatherData.daily) {
                onFailure(failure('provider_data', 'owm_missing_fields'));
                return;
            }
            console.log('Found timezone: ' + weatherData.timezone);
            callback(weatherData);
        }).bind(this),
        function(error) {
            console.log('[!] OpenWeatherMap request failed: ' + JSON.stringify(error));
            onFailure(failure('provider_data', 'owm_' + error.code));
        }
    );
};

OpenWeatherMapProvider.prototype.withProviderData = function(lat, lon, force, onSuccess, onFailure) {
    // onSuccess expects that this.hasValidData() will be true
    console.log('This is the overridden implementation of withProviderData');
    this.withOwmResponse(lat, lon, (function(weatherData) {
        // Mistrust the response: an empty (or non-array) `hourly` passes the
        // truthiness guard in withOwmResponse but has no [0] element, so the
        // `hourly[0].dt` deref below would throw outside any try/catch and kill
        // the fetch chain silently. Reject it as a normal provider failure.
        if (!Array.isArray(weatherData.hourly) || weatherData.hourly.length === 0) {
            onFailure(failure('provider_data', 'owm_empty_hourly'));
            return;
        }
        // One Call carries every mapped field in its one response, the sun
        // times included (which the sun events then read: one metered request
        // serves both). adoptMapped owns the adoption and the feels/uv gates,
        // the same on every provider: "no feels selection" means no feels data,
        // and the UV series lands only when options.fetchUv is on.
        if (!this.options.days) {
            this.adoptMapped(mapOneCall(weatherData));
            onSuccess();
            return;
        }
        // A days graph or Daily summary: the hours past One Call's 48 come from the same key's
        // free 5 day / 3 hour forecast, one request more. Non-fatal: without it the days stop
        // where One Call's hours do.
        this.withForecast3h(lat, lon, (function(list) {
            var hourly = weatherData.hourly;
            var end = hourlyWindow.daysEnd(Math.floor(Date.now() / 1000));
            var data = Object.assign({}, weatherData, {
                hourly: hourly.concat(hourlyFrom3h(list, hourly[hourly.length - 1].dt, end))
            });
            this.adoptMapped(mapOneCall(data));
            onSuccess();
        }).bind(this));
    }).bind(this), onFailure);
};

/**
 * The free 5 day / 3 hour forecast's records for the place (units=imperial, the One Call key).
 * Always calls back: with null when the request or its answer fails.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {function(?Array)} callback Receives the answer's `list`, or null.
 * @returns {void}
 */
OpenWeatherMapProvider.prototype.withForecast3h = function(lat, lon, callback) {
    var url = FORECAST_3H_URL + '?appid=' + encodeURIComponent(this.apiKey) + '&lat=' + lat + '&lon=' + lon
        + '&units=imperial';
    request(url, 'GET', function(response) {
        var list = null;
        try { list = JSON.parse(response).list; }
        catch (ex) { list = null; }
        callback(Array.isArray(list) ? list : null);
    }, function(error) {
        console.log('[!] OpenWeatherMap 3-hour forecast failed: ' + JSON.stringify(error));
        callback(null);
    });
};

// The pure mapper, exposed for the adapter's tests (MAPPED_KEYS conformance).
OpenWeatherMapProvider.mapOneCall = mapOneCall;
OpenWeatherMapProvider.hourlyFrom3h = hourlyFrom3h;

module.exports = OpenWeatherMapProvider;
