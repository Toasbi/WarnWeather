// src/pkjs/weather/domain/source-plan.js — ES5, watch runtime and settings page.
//
// The source plan: what one fetch asks for, in order. First the forecast, which a fetch
// requires, from the Provider. Then each other provider a reading pick names, for the
// readings it brings (partSteps): a reading without a pick, the default, comes from the
// Provider. Each provider brings every reading it sends (provider-readings.js); a reading the
// one it came from lacks comes from Open-Meteo while the watch draws it (fillSteps): DWD's UV
// by Open-Meteo's UV-only request, Yandex's humidity now, dew point, wind direction, cloud cover
// and air pressure by one request for all of them. Only a drawn-only reading is filled: the
// precipitation amount a weather model goes without comes only from a pick.
// weather/application/fetch-sources.js runs the steps.
// While a screen shows a days graph or Daily summary (the input's days), one more fill: where the
// forecast's temperature stops short of the days' end, Open-Meteo's hours for the place fill the
// rest (daysStep; days-fill.js joins them).
// The settings page lists the fills under Other sources, and the calls a day the steps come to
// (callsPerDay) under the Provider and at the end of Data sources (page/weather/weather-sources-page.js);
// the tomorrow.io budget counts its calls by the same rule (page/weather/budgets/tomorrowio-budget.js).
//
// What the watch draws is one list, `drawn`: the drawn-only readings it draws now
// (drawn-readings.js; the fetch options' drawn). A fetch asks for UV, and fills a reading, only
// while the list holds it.
//
// Dual-context like provider-readings.js: a CommonJS module on the phone and in the tests, a
// plain <script> on the settings page (scripts/build-config-page.js APP_FILES; window.SourcePlan).
(function () {
    var node = typeof require !== 'undefined';
    var providerReadings = node ? require('./provider-readings.js') : window.ProviderReadings;
    var openMeteoModels = node ? require('./open-meteo-models.js') : window.OpenMeteoModels;

    // Where a reading the anchor lacks comes from: keyless, worldwide, and it sends every reading.
    var FILL_PROVIDER = 'openmeteo';
    // How long the UV-only fill's answer serves (forecast-snapshot.js, its uv kind): UV forecasts
    // change slowly, so the fill asks Open-Meteo again only once this has passed.
    var UV_REUSE_MS = 3 * 60 * 60 * 1000;
    // The days fill (daysStep): the readings it brings, those only some screens draw while the watch
    // draws them and the feels-like while it is fetched, and each hour's condition beside them. Its
    // answer serves as long as the UV-only fill's (forecast-snapshot.js, its days kind): the hours
    // it fills are 4 or 5 days on, whose forecast changes slowly.
    var DAYS_READINGS = ['temperature', 'feels', 'dew', 'rainChance', 'rainAmount', 'wind', 'gust', 'cloud', 'pressure'];
    var DAYS_REUSE_MS = UV_REUSE_MS;
    // The most hours the days read: a fetch in the hour after local midnight reads 123 (hourly-window.js
    // fetchHours, through the fifth day's end and the 3-hour step past it), each later hour one fewer.
    var DAYS_REACH_HOURS = 5 * 24 + 3;

    /**
     * The readings a fetch fills from Open-Meteo: those the watch draws that the provider each
     * came from lacks.
     * @param {Object<string, string>} feeds Each reading's provider (feedsOf, or the fetch's
     *   feeds).
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @returns {string[]} provider-readings.js READINGS ids, in its order
     */
    function fillsOf(feeds, drawn) {
        return providerReadings.READING_IDS.filter(function (id) {
            return drawn.indexOf(id) !== -1 && !providerReadings.serves(feeds[id], id);
        });
    }

    /**
     * The setting that names a reading's provider: its row on Setup › Data sources.
     * @param {string} readingId A READINGS id.
     * @returns {string} e.g. 'weatherSourceWindDir'
     */
    function choiceKey(readingId) {
        return 'weatherSource' + readingId.charAt(0).toUpperCase() + readingId.slice(1);
    }

    /**
     * The readings the settings give a provider of their own.
     * @param {?Object} settings Clay settings.
     * @returns {Object<string, string>} reading id → provider id; none for '', which follows
     *   the Provider
     */
    function choicesOf(settings) {
        var out = {};
        providerReadings.READING_IDS.forEach(function (id) {
            var pick = settings && settings[choiceKey(id)];
            if (typeof pick === 'string' && pick) { out[id] = pick; }
        });
        return out;
    }

    /**
     * The providers whose API key the settings hold. A key of blanks is none: the providers
     * trim theirs, as the page's key status does.
     * @param {?Object} settings Clay settings.
     * @returns {string[]} Provider ids.
     */
    function keyedOf(settings) {
        return Object.keys(providerReadings.PROVIDERS).filter(function (id) {
            var key = providerReadings.keySetting(id);
            var value = key && settings ? settings[key] : null;
            return typeof value === 'string' && value.trim() !== '';
        });
    }

    /**
     * Where the weather comes from, as the settings say it: the reading picks (choicesOf)
     * and the providers whose key is stored (keyedOf). The fetch options carry it
     * (fetch-options.js sources), and the engine adds the Provider and the
     * place (fetch-sources.js); the settings page adds the Provider (inputOf).
     * @param {?Object} settings Clay settings.
     * @returns {{choices: Object<string, string>, keyed: string[]}}
     */
    function sourcesOf(settings) {
        return { choices: choicesOf(settings), keyed: keyedOf(settings) };
    }

    /**
     * The plan's input on the settings page, which does not know the place: the settings'
     * sources, the Provider and Open-Meteo's weather model (the fetch's openMeteoModel option).
     * @param {?Object} settings Clay settings.
     * @returns {Object} feedsOf()'s input, without a place.
     */
    function inputOf(settings) {
        return Object.assign({ provider: settings ? settings.provider : undefined,
            model: openMeteoModels.modelOf(settings) }, sourcesOf(settings));
    }

    /**
     * Whether a provider may be asked for the place: its key is stored, and it covers the place
     * where the place is known (the settings page does not know it).
     * @param {string} id A provider id.
     * @param {{keyed: string[], lat: (number|undefined), lon: (number|undefined)}} input The
     *   stored keys and the place.
     * @returns {boolean}
     */
    function askable(id, input) {
        var key = providerReadings.keySetting(id);
        return (!key || input.keyed.indexOf(id) !== -1)
            && (typeof input.lat !== 'number' || providerReadings.covers(id, input.lat, input.lon));
    }

    /**
     * Each reading's provider while no provider fails: its row's pick where the fetch uses the
     * reading (a drawn-only one while the watch draws it) and the pick sends it and may be asked
     * (askable: a cleared key, or a pick outside its area, follows the Provider again); else
     * the Provider's, which serves the forecast, whether it sends the reading or not: one it
     * lacks is filled (fillSteps).
     * @param {{provider: string, choices: (Object<string, string>|undefined), keyed: string[],
     *   lat: (number|undefined), lon: (number|undefined)}} input The Provider, the reading
     *   picks (choicesOf), the stored keys and the place (none on the settings page: askable).
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @returns {Object<string, string>} Every reading's provider id.
     */
    function feedsOf(input, drawn) {
        var out = {};
        providerReadings.READINGS.forEach(function (reading) {
            var id = reading.id;
            var pick = input.choices ? input.choices[id] : null;
            var used = !reading.drawnOnly || drawn.indexOf(id) !== -1;
            out[id] = used && pick && providerReadings.serves(pick, id) && askable(pick, input) ? pick : input.provider;
        });
        return out;
    }

    /**
     * The parts: each provider the feeds name besides the Provider, with the readings it brings,
     * in READINGS order. fetch-sources.js asks a part's provider for its whole forecast, once a
     * fetch, and lays the part's readings on by time; when it fails, or its hours do not line
     * up, they stay the Provider's.
     * @param {Object<string, string>} feeds Each reading's provider (feedsOf).
     * @param {string} provider The Provider.
     * @returns {Array<{provider: string, readings: string[]}>}
     */
    function partSteps(feeds, provider) {
        var steps = [];
        providerReadings.READING_IDS.forEach(function (id) {
            if (feeds[id] === provider) { return; }
            var step = steps.filter(function (s) { return s.provider === feeds[id]; })[0];
            if (!step) {
                step = { provider: feeds[id], readings: [] };
                steps.push(step);
            }
            step.readings.push(id);
        });
        return steps;
    }

    /**
     * The fills for what the forecast and its parts brought.
     * @param {Object<string, string>} feeds Each reading's provider (the fetch's feeds).
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @returns {Array<{provider: string, ask: string, readings: string[]}>} In order. `ask` is
     *   what a step asks for: 'uv', Open-Meteo's UV-only request; 'readings', its request for
     *   the other readings. Either brings the `readings` it names, whose feed its provider
     *   becomes (fetch-sources.js feeds).
     */
    function fillSteps(feeds, drawn) {
        var steps = [];
        var filled = fillsOf(feeds, drawn);
        if (filled.indexOf('uv') !== -1) {
            steps.push({ provider: FILL_PROVIDER, ask: 'uv', readings: ['uv'] });
        }
        var rest = filled.filter(function (id) { return id !== 'uv'; });
        if (rest.length) {
            steps.push({ provider: FILL_PROVIDER, ask: 'readings', readings: rest });
        }
        return steps;
    }

    /**
     * The days fill, while a screen shows a days graph or Daily summary: one Open-Meteo request
     * for the place's hours through the days' end (openmeteo.js fetchDaysInto), the readings it
     * brings (DAYS_READINGS) and each hour's condition, joined where the forecast's temperature
     * stops short of it (days-fill.js). fetch-sources.js runs it only then, by the answer's own end,
     * so it also fills a provider that answered short; one whose provider's forecast the fetch
     * holds is laid on from it.
     * @param {boolean} days Whether a screen shows a days graph or Daily summary (fetch-options.js
     *   days).
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @param {boolean} feels Whether the feels-like is fetched (fetch-options.js fetchFeels).
     * @returns {?{provider: string, ask: string, readings: string[]}} null without the days
     */
    function daysStep(days, drawn, feels) {
        if (!days) { return null; }
        return { provider: FILL_PROVIDER, ask: 'days', readings: DAYS_READINGS.filter(function (id) {
            if (id === 'feels') { return Boolean(feels); }
            return providerReadings.DRAWN_ONLY.indexOf(id) === -1 || drawn.indexOf(id) !== -1;
        }) };
    }

    /**
     * The hours a day the days fill asks while no provider fails. fetch-sources.js asks it by the
     * answer's own end, which the plan cannot know, so it counts it by the reach the temperature's
     * provider declares (provider-readings.js daysHours): the days read DAYS_REACH_HOURS from a
     * fetch just after local midnight and one hour fewer each hour after, so a feed that stops
     * short by h hours stops short in the first h hours of the day. A provider that declares none
     * reaches the days; one that answers short all the same is not counted.
     * @param {{days: (boolean|undefined)}} input The plan's input: whether the days are read.
     * @param {Object<string, string>} feeds Each reading's provider (feedsOf).
     * @returns {number} 0..24
     */
    function daysShortHours(input, feeds) {
        var reach = input.days ? providerReadings.daysHours(feeds.temperature) : null;
        return reach ? Math.max(0, Math.min(24, DAYS_REACH_HOURS - reach)) : 0;
    }

    /**
     * The steps a refresh runs while no provider fails: `asked`, the providers it asks for their
     * whole forecast (the Provider, then each part's), and the fills for what they leave. A fill
     * whose provider is asked is laid on from its forecast instead of asked (fetch-sources.js).
     * `daysShort`, the hours a day the days fill asks (daysShortHours).
     * @param {Object} input feedsOf()'s input, the place left out where it is unknown, and `days`.
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @returns {{asked: string[], fills: Array<Object>, daysShort: number}}
     */
    function steadySteps(input, drawn) {
        var feeds = feedsOf(input, drawn);
        var parts = partSteps(feeds, input.provider);
        return { asked: [input.provider].concat(parts.map(function (step) { return step.provider; })),
            fills: fillSteps(feeds, drawn), daysShort: daysShortHours(input, feeds) };
    }

    /**
     * Whether a fill asks a request of its own: one whose provider the refresh asks for its
     * forecast is laid on from it.
     * @param {{asked: string[]}} steps steadySteps().
     * @param {{provider: string}} step A fill.
     * @returns {boolean}
     */
    function asksApart(steps, step) {
        return steps.asked.indexOf(step.provider) === -1;
    }

    /**
     * The requests of a refresh's steps (refreshRequests): each provider asked for its forecast,
     * whose fetch makes its UV request while the watch draws UV (the fetch options' fetchUv),
     * Open-Meteo's chance request with a weather model that has none and its own requests for the
     * days (provider-readings.js requests), and the fill request that asks apart.
     * @param {{asked: string[], fills: Array<Object>}} steps steadySteps().
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @param {string} [model] Open-Meteo's weather model (the input's), which sets what one of its
     *   forecasts asks.
     * @param {boolean} [days] Whether the days are read (the input's).
     * @returns {Object<string, number>} provider id → requests
     */
    function requestsOf(steps, drawn, model, days) {
        var withUv = drawn.indexOf('uv') !== -1;
        var out = {};
        steps.asked.forEach(function (id) { out[id] = providerReadings.requests(id, withUv, model, days); });
        steps.fills.forEach(function (step) {
            if (step.ask !== 'uv' && asksApart(steps, step)) { out[step.provider] = (out[step.provider] || 0) + 1; }
        });
        return out;
    }

    /**
     * The requests one refresh makes while no provider fails, by provider: the Provider, the
     * parts (a part asks its provider's whole forecast), each with what it asks more for the days,
     * and Open-Meteo's request for the other readings. The UV-only fill and the days fill are left
     * out: the UV fill's answer serves for hours, and the days fill asks only in the night's first
     * hours (callsPerDay counts both). A forced fetch inside the refresh slot, which reuses its
     * snapshots, adds none.
     * @param {Object} input feedsOf()'s input, the place left out where it is unknown, and `days`.
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @returns {Object<string, number>} provider id → requests
     */
    function refreshRequests(input, drawn) {
        return requestsOf(steadySteps(input, drawn), drawn, input.model, input.days);
    }

    /**
     * The refreshes a day: one each update interval, none in the Battery saver's window.
     * @param {number} intervalMin The update interval, minutes.
     * @param {number} pauseHours The Battery saver's window, whole hours (0 when it is off).
     * @returns {number}
     */
    function refreshesPerDay(intervalMin, pauseHours) {
        return (24 - pauseHours) * 60 / intervalMin;
    }

    /**
     * The calls a fill whose answer serves `reuseMs` makes over some refreshes: one at the first,
     * and one at each refresh after its last answer stopped serving.
     * @param {number} refreshes The refreshes.
     * @param {number} reuseMs How long its answer serves.
     * @param {number} intervalMin The update interval, minutes.
     * @returns {number}
     */
    function reusedCalls(refreshes, reuseMs, intervalMin) {
        // A refresh at exactly reuseMs still reuses the answer (forecast-snapshot.js).
        var every = Math.floor(reuseMs / (intervalMin * 60 * 1000)) + 1;
        return Math.ceil(refreshes / every);
    }

    /**
     * The calls a day the plan comes to while no provider fails, by provider: each refresh's
     * requests (refreshRequests), the UV-only fill at the first refresh after its last answer
     * stopped serving (UV_REUSE_MS), and the days fill by the same rule (DAYS_REUSE_MS) over the
     * refreshes in the hours its provider stops short (daysShortHours). Those hours are the night's
     * first, which the Battery saver's window often holds; the plan doesn't know where the window
     * lies, so it counts them as awake: the days fill's figure is the most it asks.
     * @param {Object} input feedsOf()'s input, the place left out where it is unknown, and `days`.
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @param {number} intervalMin The update interval, minutes.
     * @param {number} pauseHours The Battery saver's window, whole hours.
     * @returns {Object<string, number>} provider id → calls a day, in the order the plan asks
     *   them: the Provider first
     */
    function callsPerDay(input, drawn, intervalMin, pauseHours) {
        var refreshes = refreshesPerDay(intervalMin, pauseHours);
        var steps = steadySteps(input, drawn);
        var perRefresh = requestsOf(steps, drawn, input.model, input.days);
        var out = {};
        var fill = { provider: FILL_PROVIDER };
        Object.keys(perRefresh).forEach(function (id) { out[id] = perRefresh[id] * refreshes; });
        if (steps.fills.some(function (step) { return step.ask === 'uv' && asksApart(steps, step); })) {
            out[FILL_PROVIDER] = (out[FILL_PROVIDER] || 0) + reusedCalls(refreshes, UV_REUSE_MS, intervalMin);
        }
        if (steps.daysShort && asksApart(steps, fill)) {
            out[FILL_PROVIDER] = (out[FILL_PROVIDER] || 0)
                + reusedCalls(steps.daysShort * 60 / intervalMin, DAYS_REUSE_MS, intervalMin);
        }
        return out;
    }

    /**
     * Whether the plan has the days fill ask while no provider fails: the days are read, the
     * temperature's provider stops short of them (daysShortHours), and the refresh asks Open-Meteo
     * for no forecast it could be laid on from. The settings page lists it under Other sources.
     * @param {Object} input feedsOf()'s input, the place left out where it is unknown, and `days`.
     * @param {string[]} drawn The drawn-only readings the watch draws.
     * @returns {boolean}
     */
    function daysFilled(input, drawn) {
        var steps = steadySteps(input, drawn);
        return steps.daysShort > 0 && asksApart(steps, { provider: FILL_PROVIDER });
    }

    // Every setting sourcesOf reads: the reading picks and the API keys (the tomorrow.io budget's
    // STATE_KEYS).
    var SETTINGS_KEYS = providerReadings.READING_IDS.map(choiceKey).concat(
        Object.keys(providerReadings.PROVIDERS).map(providerReadings.keySetting).filter(Boolean));

    var api = { FILL_PROVIDER: FILL_PROVIDER, UV_REUSE_MS: UV_REUSE_MS, DAYS_REUSE_MS: DAYS_REUSE_MS,
        DAYS_READINGS: DAYS_READINGS, DAYS_REACH_HOURS: DAYS_REACH_HOURS, SETTINGS_KEYS: SETTINGS_KEYS,
        fillsOf: fillsOf, choiceKey: choiceKey, choicesOf: choicesOf, keyedOf: keyedOf, sourcesOf: sourcesOf,
        inputOf: inputOf, askable: askable, feedsOf: feedsOf, partSteps: partSteps, fillSteps: fillSteps,
        daysStep: daysStep, daysShortHours: daysShortHours, daysFilled: daysFilled,
        refreshRequests: refreshRequests, refreshesPerDay: refreshesPerDay, callsPerDay: callsPerDay };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.SourcePlan = api; }
})();
