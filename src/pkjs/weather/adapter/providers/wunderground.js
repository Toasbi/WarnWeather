var WeatherProvider = require('../provider.js');
var KEYS = require('../../../settings/domain/storage-keys');
var mphToKmh = require('../../../wire/domain/wire-units.js').mphToKmh;
var wuCache = require('./wu-current-hour-cache.js');
var condition = require('../../domain/condition.js');
var hourlyWindow = require('../../domain/hourly-window.js');
var request = WeatherProvider.request;
// The v3 forecasts the days ask for (the scraped key answers them: docs/adr/0014).
var V3_BASE = 'https://api.weather.com/v3/wx/forecast';
var failure = WeatherProvider.failure;

// Shared bearing fold (wire-units.js): null-tolerant, [0, 360).
var normalizeBearing = require('../../../wire/domain/wire-units.js').normalizeBearing;

// Inches of mercury → hPa (1 inHg = 33.8639 hPa): the units=e feed reports mslp in inHg.
var INHG_TO_HPA = 33.8639;

/**
 * Map the anchored v1 hourly forecast and the v3 current observation into the
 * provider's mapped forecast (keys from WeatherProvider.MAPPED_KEYS), for
 * adoptMapped. Both feeds are units=e: temp, feels_like and dewpt pass through as
 * °F; pop % → [0, 1]; qpf inches → mm; wspd/gust mph → km/h. The forecast carries
 * API feels_like AND humidity (hourly rh, the observation's relativeHumidity), so
 * feelsTrend/currentFeels are WU's raw values (null per missing reading) beside
 * humidityTrend/currentHumidity/currentWindKmh: adoptMapped applies the fetchFeels
 * gate and the Units tab's formula to them, and the fetchUv gate to uvTrend. The
 * weather condition now is the observation's (its iconCode).
 *
 * @param {Object[]} forecast Anchored v1 hourly buckets (wuCache.anchorForecast); non-empty.
 * @param {{temp: number, feels: ?number, humidity: ?number, windKmh: ?number, condition: ?string}} current
 *   The parsed v3 observation (withWundergroundCurrent's callback value).
 * @returns {Object} The mapped forecast.
 */
function mapForecast(forecast, current) {
    return {
        tempTrend: forecast.map(function(entry) {
            return entry.temp;
        }),
        precipTrend: forecast.map(function(entry) {
            return entry.pop / 100.0;
        }),
        rainTrend: forecast.map(function(entry) {
            var qpfInches = typeof entry.qpf === 'number' ? entry.qpf : 0;
            return qpfInches * 25.4;
        }),
        windTrend: forecast.map(function(entry) {
            var wspdMph = typeof entry.wspd === 'number' ? entry.wspd : 0;
            return mphToKmh(wspdMph); // imperial feed → mph; normalize to km/h
        }),
        gustTrend: forecast.map(function(entry) {
            // WU reports gust=null on calm hours; fall back to wind speed so the
            // gust line never dips below wind (gust ≥ wind physically). mph → km/h.
            var gustMph = typeof entry.gust === 'number' ? entry.gust : 0;
            var wspdMph = typeof entry.wspd === 'number' ? entry.wspd : 0;
            return mphToKmh(Math.max(gustMph, wspdMph));
        }),
        // Rides the forecast response (no extra request); adoptMapped lands it
        // only when options.fetchUv is set, and resets it to [] otherwise.
        uvTrend: forecast.map(function(entry) {
            return typeof entry.uv_index === 'number' ? entry.uv_index : 0;
        }),
        pressureTrend: forecast.map(function(entry) {
            // v1 hourly mslp follows the feed's unit system: the forecast
            // call carries no units param, so it defaults to units=e and
            // mslp arrives in inches of mercury (~29.9), not millibars —
            // convert to hPa. Absent on some station feeds → 0, which
            // forecast-series rejects, so the line stays off rather than
            // drawing a spike to the graph floor.
            return typeof entry.mslp === 'number' ? entry.mslp * INHG_TO_HPA : 0;
        }),
        cloudTrend: forecast.map(function(entry) {
            // v1 hourly clds: total cloud cover, percent. Absent → 0,
            // which the cloud line draws as clear sky.
            return typeof entry.clds === 'number' ? entry.clds : 0;
        }),
        dewTrend: forecast.map(function(entry) {
            // v1 hourly dewpt, already °F (the forecast call carries no
            // units param, so it defaults to units=e, same as temp).
            // Absent on a station feed → null, not 0: 0 °F is a real
            // reading, and the dew slot degrades to '--' on null.
            return typeof entry.dewpt === 'number' ? entry.dewpt : null;
        }),
        windDirTrend: forecast.map(function(entry) {
            // v1 hourly wdir, degrees the wind comes FROM. null on calm
            // hours → no arrow for that hour, rather than a bogus north.
            return normalizeBearing(entry.wdir);
        }),
        // API-sourced (no extra request). adoptMapped gates it on
        // options.fetchFeels, so "no feels selection" means no feels data
        // anywhere, and its formula may swap WU's feels_like for Steadman from
        // the hourly rh (%) and the km/h windTrend above; a missing hour falls
        // back to that hour's temp either way.
        feelsTrend: forecast.map(function(entry) {
            // v1 hourly feels_like, °F (units=e); the anchored current-hour
            // bucket carries it too (wu-current-hour-cache picks it). Absent
            // on a station feed → null → that hour's temp.
            return typeof entry.feels_like === 'number' ? entry.feels_like : null;
        }),
        humidityTrend: forecast.map(function(entry) {
            // v1 hourly rh (%), picked into the cached current-hour bucket too.
            return typeof entry.rh === 'number' ? entry.rh : null;
        }),
        // Each hour's condition (The Weather Company's icon code): the days read it.
        conditionTrend: forecast.map(function(entry) {
            return condition.fromWu(entry.icon_code);
        }),
        startTime: forecast[0].fcst_valid,
        currentTemp: current.temp,
        currentFeels: current.feels,
        currentHumidity: current.humidity,
        currentWindKmh: current.windKmh,
        currentCondition: current.condition || null
    };
}

var WundergroundProvider = function() {
    this._super.call(this);
    this.name = 'Weather Underground';
    this.shortName = 'Wunderground';
    this.id = 'wunderground';
    // The key is scraped, never the user's: a refusal is answered with a timed retry
    // (asUnavailable below), never the indefinite auth backoff, and fetch-cycle.js drops
    // an auth backoff an older build left behind for it.
    this.scrapesKey = true;
};

WundergroundProvider.prototype = Object.create(WeatherProvider.prototype);
WundergroundProvider.prototype.constructor = WundergroundProvider;
WundergroundProvider.prototype._super = WeatherProvider;

/**
 * The v3 hourly forecast's parallel arrays (hourly/10day, units=e) as the v1 48-hour feed's
 * entries, the shape mapForecast and the current-hour cache read: the same units (°F, mph,
 * inches, inHg), the hour's stamp in fcst_valid. Stops at the first hour without a time or a
 * temperature.
 *
 * @param {Object} json Parsed v3 hourly answer.
 * @returns {?Object[]} The entries, null when the answer has no hours.
 */
function hourlyFromV3(json) {
    var times = json && json.validTimeUtc;
    if (!Array.isArray(times) || !times.length) { return null; }
    var at = function(field, i) {
        var list = json[field];
        return Array.isArray(list) && typeof list[i] === 'number' ? list[i] : null;
    };
    var out = [];
    for (var i = 0; i < times.length; i += 1) {
        if (typeof times[i] !== 'number' || at('temperature', i) === null) { break; }
        out.push({
            fcst_valid: times[i], temp: at('temperature', i), pop: at('precipChance', i) || 0,
            qpf: at('qpf', i), wspd: at('windSpeed', i), gust: at('windGust', i), uv_index: at('uvIndex', i),
            mslp: at('pressureMeanSeaLevel', i), clds: at('cloudCover', i), dewpt: at('temperatureDewPoint', i),
            wdir: at('windDirection', i), feels_like: at('temperatureFeelsLike', i), rh: at('relativeHumidity', i),
            icon_code: at('iconCode', i)
        });
    }
    return out.length ? out : null;
}

/**
 * The v3 daily forecast (daily/5day, units=e) as the mapped daily forecast
 * (forecast-model.js MAPPED_KEYS.daily): calendarDayTemperatureMax / Min, which stay set all day
 * (temperatureMax reads null for today in the evening), and the day part's icon, else the night
 * part's (today's day part is null in the evening). `at` is the day's validTimeUtc, its local
 * 7:00.
 *
 * @param {Object} json Parsed v3 daily answer.
 * @returns {?Array<{at: number, high: ?number, low: ?number, condition: ?string}>} null when unusable.
 */
function dailyFromV3(json) {
    var times = json && json.validTimeUtc;
    if (!Array.isArray(times) || !times.length) { return null; }
    var parts = Array.isArray(json.daypart) && json.daypart[0] ? json.daypart[0].iconCode : null;
    var num = function(list, i) { return Array.isArray(list) && typeof list[i] === 'number' ? list[i] : null; };
    return times.map(function(t, i) {
        var icon = num(parts, 2 * i);
        return {
            at: t,
            high: num(json.calendarDayTemperatureMax, i),
            low: num(json.calendarDayTemperatureMin, i),
            condition: condition.fromWu(icon !== null ? icon : num(parts, 2 * i + 1))
        };
    });
}

/**
 * The days' requests (a days graph or Daily summary on the screens): v3 hourly/10day in place of
 * the v1 48-hour feed (hourlyFromV3), cut to the days' reach, then v3 daily/5day (dailyFromV3),
 * whose failure leaves the days to the hours.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {string} apiKey The scraped key.
 * @param {function(Object[], ?Array)} callback Receives the v1-shaped entries and the daily forecast.
 * @param {Function} onFailure Receives a failure() object (the hourly request's).
 * @returns {void}
 */
WundergroundProvider.prototype.withWundergroundDays = function(lat, lon, apiKey, callback, onFailure) {
    var query = '?geocode=' + lat + ',' + lon + '&format=json&units=e&language=en-US&apiKey=' + apiKey;
    var end = hourlyWindow.daysEnd(Math.floor(Date.now() / 1000));
    request(V3_BASE + '/hourly/10day' + query, 'GET', function(response) {
        var entries = null;
        try { entries = hourlyFromV3(JSON.parse(response)); }
        catch (ex) {
            onFailure(failure('provider_data', 'wu_forecast_parse_error'));
            return;
        }
        if (!entries) {
            onFailure(failure('provider_data', 'wu_forecast_missing_fields'));
            return;
        }
        entries = entries.filter(function(entry) { return entry.fcst_valid < end; });
        request(V3_BASE + '/daily/5day' + query, 'GET', function(dailyResponse) {
            var daily = null;
            try { daily = dailyFromV3(JSON.parse(dailyResponse)); }
            catch (ex2) { daily = null; }
            callback(entries, daily);
        }, function(error) {
            console.log('[!] Weather Underground daily forecast failed: ' + error.code);
            callback(entries, null);
        });
    }, function(error) {
        onFailure(failure('provider_data', 'wu_forecast_' + error.code));
    });
};


WundergroundProvider.prototype.withWundergroundForecast = function(lat, lon, apiKey, callback, onFailure) {
    // callback(wundergroundResponse)
    var url = 'https://api.weather.com/v1/geocode/' + lat + '/' + lon + '/forecast/hourly/48hour.json?apiKey=' + apiKey + '&language=en-US';

    request(
        url,
        'GET',
        function(response) {
            var weatherData;
            try {
                weatherData = JSON.parse(response);
            }
            catch (ex) {
                onFailure(failure('provider_data', 'wu_forecast_parse_error'));
                return;
            }

            if (!weatherData || !Array.isArray(weatherData.forecasts) || weatherData.forecasts.length === 0) {
                onFailure(failure('provider_data', 'wu_forecast_missing_fields'));
                return;
            }

            callback(weatherData.forecasts);
        },
        function(error) {
            onFailure(failure('provider_data', 'wu_forecast_' + error.code));
        }
    );
};

WundergroundProvider.prototype.withWundergroundCurrent = function(lat, lon, apiKey, callback, onFailure) {
    // callback(wundergroundResponse)
    var url = 'https://api.weather.com/v3/wx/observations/current?language=en-US&units=e&format=json'
        + '&apiKey=' + apiKey
        + '&geocode=' + lat + ',' + lon;

    request(
        url,
        'GET',
        (function(response) {
            var weatherData;
            try {
                weatherData = JSON.parse(response);
            }
            catch (ex) {
                onFailure(failure('provider_data', 'wu_current_parse_error'));
                return;
            }

            if (!weatherData || typeof weatherData.temperature !== 'number') {
                onFailure(failure('provider_data', 'wu_current_missing_fields'));
                return;
            }

            // units=e → °F and mph. temperatureFeelsLike may be null on some
            // station feeds; null → FEELS_CURRENT omitted, temp slot degrades.
            // relativeHumidity (%) and windSpeed feed the Units tab's Steadman
            // option; a missing reading stays null (never "calm" / "dry").
            // iconCode (0..47, part of the default response) is the weather
            // condition now; a missing or unknown code reads null.
            callback({
                temp: weatherData.temperature,
                feels: typeof weatherData.temperatureFeelsLike === 'number'
                    ? weatherData.temperatureFeelsLike : null,
                humidity: typeof weatherData.relativeHumidity === 'number'
                    ? weatherData.relativeHumidity : null,
                windKmh: typeof weatherData.windSpeed === 'number'
                    ? mphToKmh(weatherData.windSpeed) : null,
                condition: condition.fromWu(weatherData.iconCode)
            });
        }).bind(this),
        function(error) {
            onFailure(failure('provider_data', 'wu_current_' + error.code));
        }
    );
};

WundergroundProvider.prototype.clearApiKey = function() {
    localStorage.removeItem(KEYS.WU_API_KEY);
    console.log('Cleared API key');
};

// A 401/403 from api.weather.com: the key itself was refused.
var KEY_REJECTED_PATTERN = /_status_(401|403)$/;
// How long Weather Underground rests after it refused even a freshly scraped key, or
// its page carried none: the next update after that tries again (fetch-cycle.js reads
// failure.retryAfterMs as the failure backoff).
var UNAVAILABLE_RETRY_MS = 60 * 60 * 1000;

/**
 * A failure that says Weather Underground will not serve us right now — a refused key
 * (401/403, on the API or on the scrape) or a page without a key to scrape — turned
 * into the neutral "not answering" failure: the code stays as it is, and retryAfterMs
 * asks for the timed retry. A failure that names its own retry is never the auth
 * backoff (auth-backoff.js isAuthFailure) nor the "API key error" notice (notices.js
 * noticeForFailure): the user has no key to fix. Any other failure passes through
 * unchanged.
 * @param {{stage: string, code: string}} failure The failure.
 * @returns {{stage: string, code: string, retryAfterMs?: number}} The failure to report.
 */
function asUnavailable(failure) {
    var code = (failure && typeof failure.code === 'string') ? failure.code : '';
    if (!KEY_REJECTED_PATTERN.test(code) && code !== 'wu_api_key_not_found') {
        return failure;
    }
    return {
        stage: failure.stage,
        code: code,
        retryAfterMs: UNAVAILABLE_RETRY_MS
    };
}

/**
 * Pull the API key out of the wunderground.com homepage. The page's config JSON
 * carries it; older pages only had it in an observations URL.
 * @param {string} page The page's HTML.
 * @returns {?string} The key, or null when the page has none.
 */
function scrapeApiKey(page) {
    var match = page.match(/"API_KEY"\s*:\s*"([a-zA-Z0-9]+)"/) ||
        page.match(/observations\/current\?apiKey=([a-zA-Z0-9]+)/);
    return match ? match[1] : null;
}

WundergroundProvider.prototype.withApiKey = function(callback, onFailure) {
    // callback(apiKey, scraped): scraped is true when the key was fetched from
    // wunderground.com just now, false when it came from the cache.

    var apiKey = localStorage.getItem(KEYS.WU_API_KEY);
    var url = 'https://www.wunderground.com/';

    if (apiKey === null) {
        console.log('Fetching Weather Underground API key');

        request(
            url,
            'GET',
            function(response) {
                apiKey = scrapeApiKey(response);
                if (apiKey === null) {
                    onFailure(failure('provider_data', 'wu_api_key_not_found'));
                    return;
                }

                localStorage.setItem(KEYS.WU_API_KEY, apiKey);
                console.log('Fetched the Weather Underground API key');
                callback(apiKey, true);
            },
            function(error) {
                onFailure(failure('provider_data', 'wu_api_key_' + error.code));
            }
        );
    }
    else {
        callback(apiKey, false);
    }
};

// ============== IMPORTANT OVERRIDE ================

WundergroundProvider.prototype.withProviderData = function(lat, lon, force, onSuccess, onFailure) {
    // onSuccess expects that this.hasValidData() will be true

    this.withKeyedData(lat, lon, onSuccess, (function(failure) {
        var reported = asUnavailable(failure);
        if (reported !== failure) {
            // Refused even after the one re-scrape (or nothing to scrape): rest for the
            // timed retry, and start that retry from a fresh scrape.
            console.log('Weather Underground is not answering (' + failure.code + '), retrying in an hour');
            this.clearApiKey();
        }
        onFailure(reported);
    }).bind(this), false);
};

/**
 * Fetch current conditions + the hourly forecast with the scraped API key.
 *
 * The key is scraped from wunderground.com and cached indefinitely, and
 * weather.com rotates it. A 401/403 on a CACHED key therefore most likely
 * means the key went stale, not that access is gone: drop it and run once
 * more, which scrapes the current one. Without this the rejection armed the
 * indefinite auth backoff (auth-backoff.js) and weather stopped until the
 * user forced a fetch, although the fix needs no user action. Only one
 * retry, and none for a key scraped this cycle: a freshly scraped key that is
 * refused is refused for now, and withProviderData reports it as Weather
 * Underground not answering, with a timed retry (asUnavailable) rather than the
 * auth backoff: the user has no key to fix, and the scrape often works again
 * later.
 *
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {Function} onSuccess Called once provider data is populated.
 * @param {Function} onFailure Called with a failure object on error.
 * @param {boolean} rescraped True on the one retry after a stale key.
 * @returns {void}
 */
WundergroundProvider.prototype.withKeyedData = function(lat, lon, onSuccess, onFailure, rescraped) {
    this.withApiKey((function(apiKey, scraped) {
        var onApiFailure = (function(apiFailure) {
            if (!scraped && !rescraped && apiFailure && KEY_REJECTED_PATTERN.test(apiFailure.code)) {
                console.log('Weather Underground refused the cached API key (' + apiFailure.code
                    + '), fetching a fresh one');
                this.clearApiKey();
                this.withKeyedData(lat, lon, onSuccess, onFailure, true);
                return;
            }
            onFailure(apiFailure);
        }).bind(this);

        this.withWundergroundCurrent(lat, lon, apiKey, (function(current) {
            var adopt = (function(rawForecast, daily) {
                // WU's hourly feed rounds up and drops the in-progress hour;
                // anchor it to the current wall-clock hour, reusing the real
                // forecast for that hour captured last cycle at this location.
                // See wu-current-hour-cache.js.
                var hourFloor = Math.floor(Date.now() / 1000 / 3600) * 3600;
                var forecast = wuCache.anchorForecast(rawForecast, hourFloor, lat, lon);
                // Mapped once per cycle, only after both requests succeeded (a
                // refused key fails before this callback runs). adoptMapped owns
                // the fetchFeels/fetchUv gates and the feels-like formula.
                var mapped = mapForecast(forecast, current);
                if (daily) { mapped.dailyForecast = daily; }
                this.adoptMapped(mapped);
                onSuccess();
            }).bind(this);
            // A days graph or Daily summary on the screens: 10 days of hours and the daily
            // forecast (withWundergroundDays); else the 48-hour feed, as always.
            if (this.options.days) {
                this.withWundergroundDays(lat, lon, apiKey, adopt, onApiFailure);
                return;
            }
            this.withWundergroundForecast(lat, lon, apiKey, function(rawForecast) {
                adopt(rawForecast, null);
            }, onApiFailure);
        }).bind(this), onApiFailure);
    }).bind(this), onFailure);
};

// The pure mapper, exposed for the adapter-shape test (the MAPPED_KEYS vocabulary).
WundergroundProvider.mapForecast = mapForecast;
WundergroundProvider.hourlyFromV3 = hourlyFromV3;
WundergroundProvider.dailyFromV3 = dailyFromV3;
WundergroundProvider.scrapeApiKey = scrapeApiKey;
WundergroundProvider.UNAVAILABLE_RETRY_MS = UNAVAILABLE_RETRY_MS;

module.exports = WundergroundProvider;
