// src/pkjs/weather/application/fetch-sources.js — ES5, watch runtime.
//
// One fetch's weather sources: the source plan's steps (weather/domain/source-plan.js), onto
// the Provider (the anchor, the instance the rest of the fetch chain reads:
// provider.js fetchWithCoordinates). The forecast is the anchor's own answer; the providers
// the reading picks name come next, each laid on by time (the parts). Then come the fills for
// what the readings' providers lack, and last, while the days are read, the days fill for the
// hours past the forecast's reach (the anchor's daysFill, which forecast-model.js addDaysInput
// joins). Each step reuses its snapshot when one serves
// (weather/domain/forecast-snapshot.js), else asks and keeps a valid answer, and each
// provider's forecast is asked once a fetch. A forecast the anchor does not serve fails the
// fetch; a part that fails leaves its readings the anchor's, and a fill that fails leaves its
// readings empty, as a reading a provider does not send is everywhere. A days fill that fails
// leaves the days where the forecast's hours end.
//
// The steps run through the source ports (weather/adapter/source-ports.js create, which the
// fetch cycle hands the provider: shell/fetch-cycle.js prepareFetch), so this file touches no
// runtime.

var sourcePlan = require('../domain/source-plan.js');
var forecastSnapshot = require('../domain/forecast-snapshot.js');
var providerReadings = require('../domain/provider-readings.js');
var forecastModel = require('../domain/forecast-model.js');
var daysFill = require('../domain/days-fill.js');
var hourlyWindow = require('../domain/hourly-window.js');

/**
 * A failure value, in the shape every fetch stage reports (weather/adapter/http.js failure).
 * @param {string} code The failure code.
 * @returns {{stage: string, code: string}}
 */
function failure(code) {
    return { stage: 'provider_data', code: code };
}

/**
 * Whether a forecast holds a reading: hours of it (its series a non-empty list), or a number for
 * a value of the moment (the humidity now).
 * @param {Object} forecast A provider.
 * @param {string} id A READINGS id.
 * @returns {boolean}
 */
function holdsReading(forecast, id) {
    var value = forecast[providerReadings.keyOf(id)];
    return Array.isArray(value) ? value.length > 0 : typeof value === 'number' && isFinite(value);
}

/**
 * Whether a fill brought one of its readings at least: an answer without one (Open-Meteo has no
 * dew point there) still brings the rest.
 * @param {Object} anchor The Provider.
 * @param {{readings: string[]}} step The fill.
 * @returns {boolean}
 */
function fillHolds(anchor, step) {
    return step.readings.some(function (id) { return holdsReading(anchor, id); });
}

/**
 * A fill's request through its port: it clears the fill's readings on the anchor first (an hourly
 * series to none, a value of the moment to null), so what the anchor holds afterwards is the
 * fill's alone, and it always calls back.
 * @param {function(Object, Object, number, number, string[], Function): void} call Asks the port.
 * @returns {function(Object, Object, Object, number, number, boolean, Function): void} A run.
 */
function fillRun(call) {
    return function (ports, step, anchor, lat, lon, force, done) {
        providerReadings.keysOf(step.readings).forEach(function (key) {
            anchor[key] = forecastModel.HOURLY_KEYS.indexOf(key) !== -1 ? [] : null;
        });
        call(ports, anchor, lat, lon, step.readings, function () { done(null); });
    };
}

// Each kind of step (a plan step's `ask`): how it asks (run: it calls back with a failure value,
// or null once answered), whether the instance then holds what the kind brings (holds), and the
// failure an answer, or a stored snapshot, that does not hold it is (empty).
var ASKS = {
    forecast: {
        /**
         * A provider's own request, onto its instance.
         * @param {Object} ports The source ports.
         * @param {Object} step The plan step.
         * @param {Object} provider The provider asked.
         * @param {number} lat Latitude.
         * @param {number} lon Longitude.
         * @param {boolean} force Whether this is a forced refresh.
         * @param {function(?Object): void} done Receives a failure value or null.
         * @returns {void}
         */
        run: function (ports, step, provider, lat, lon, force, done) {
            provider.withProviderData(lat, lon, force, function () {
                done(null);
            }, function (providerFailure) {
                done(providerFailure || failure('unknown_error'));
            });
        },
        /**
         * What the rest of the fetch can use (hasValidData: the core fields, a day's hours of
         * temperature and rain chance).
         * @param {Object} provider The provider asked.
         * @returns {boolean}
         */
        holds: function (provider) { return provider.hasValidData(); },
        empty: 'invalid_data'
    },
    // Open-Meteo's UV-only request into the anchor's uvTrend, aligned to its startTime.
    uv: {
        run: fillRun(function (ports, anchor, lat, lon, readings, done) { ports.fillUv(anchor, lat, lon, done); }),
        holds: fillHolds,
        empty: 'fill_empty'
    },
    // Open-Meteo's one request for the other readings the anchor lacks that the watch draws.
    readings: {
        run: fillRun(function (ports, anchor, lat, lon, readings, done) {
            ports.fillReadings(anchor, lat, lon, readings, done);
        }),
        holds: fillHolds,
        empty: 'fill_empty'
    },
    // Open-Meteo's hours through the days' end, into the anchor's daysFill (days-fill.js), which
    // it clears first: the anchor's own series stay as its forecast left them.
    days: {
        /**
         * The days fill's request through its port; it always calls back.
         * @param {Object} ports The source ports.
         * @param {{readings: string[]}} step The plan step.
         * @param {Object} anchor The Provider.
         * @param {number} lat Latitude.
         * @param {number} lon Longitude.
         * @param {boolean} force Whether this is a forced refresh (unused).
         * @param {function(?Object): void} done Receives null.
         * @returns {void}
         */
        run: function (ports, step, anchor, lat, lon, force, done) {
            anchor.daysFill = null;
            ports.fillDays(anchor, lat, lon, step.readings, function () { done(null); });
        },
        /**
         * @param {Object} anchor The Provider.
         * @returns {boolean} Whether its daysFill holds an hour of temperature.
         */
        holds: function (anchor) { return daysFill.holds(anchor.daysFill); },
        empty: 'fill_empty'
    }
};

/**
 * The snapshots one fetch reads from, loaded once. A keep loads them again, since a source's
 * answer takes a network wait in which the store can change: Update weather on save drops it, and
 * then nothing this fetch asked for before the drop is kept, so the fetch it forces asks again.
 * @param {Object} ports The source ports.
 * @returns {{entries: Object[], drops: number, keep: function(Object): void}}
 */
function storeOf(ports) {
    var loaded = ports.snapshots.load();
    var store = { entries: loaded.entries, drops: loaded.drops };
    /**
     * Keep a snapshot just taken, with the stored ones that still serve.
     * @param {Object} entry forecastSnapshot.snapshotOf().
     * @returns {void}
     */
    store.keep = function (entry) {
        var stored = ports.snapshots.load();
        if (stored.drops !== store.drops) { return; }
        store.entries = forecastSnapshot.remember(stored.entries, entry, ports.now(), ports.refreshMs);
        ports.snapshots.save({ entries: store.entries, drops: stored.drops });
    };
    return store;
}

/**
 * Run some items one after another.
 * @param {Array} items The items.
 * @param {function(*, Function): void} each Runs one, then calls its second argument.
 * @param {Function} done Called once every item has run.
 * @returns {void}
 */
function inTurn(items, each, done) {
    var i = 0;
    /**
     * Run the next item, or finish.
     * @returns {void}
     */
    function next() {
        if (i === items.length) {
            done();
            return;
        }
        i += 1;
        each(items[i - 1], next);
    }
    next();
}

/**
 * Keep a failure as the anchor's recovered one, the first a fetch met (reported to telemetry
 * once, never a notice: shell/fetch-cycle.js).
 * @param {Object} run The fetch (fetchSources).
 * @param {?Object} stepFailure A failure value, or none.
 * @returns {void}
 */
function recover(run, stepFailure) {
    if (stepFailure && !run.anchor.recoveredFailure) { run.anchor.recoveredFailure = stepFailure; }
}

/**
 * One plan step on one instance: its snapshot when one serves, else its own answer, kept. A
 * forecast is asked of the provider's instance, a fill onto the anchor.
 * @param {Object} run The fetch (fetchSources).
 * @param {{provider: string, ask: string, readings: (string[]|undefined)}} step The plan step.
 * @param {Object} target The instance the step's fields land on.
 * @param {function(?Object): void} done Receives a failure value or null.
 * @returns {void}
 */
function ask(run, step, target, done) {
    var kind = ASKS[step.ask];
    var query = forecastSnapshot.queryOf(step, target, run.lat, run.lon);
    var fields = forecastSnapshot.reuse(run.store.entries, query, run.ports.now(), run.ports.refreshMs, target);
    if (fields) {
        Object.assign(target, fields);
        // Only an answer that held is kept, so a snapshot that does not was damaged where it
        // was stored: the source is asked, and its answer replaces every field.
        if (kind.holds(target, step)) {
            done(null);
            return;
        }
    }
    kind.run(run.ports, step, target, run.lat, run.lon, run.force, function (stepFailure) {
        var outcome = stepFailure || (kind.holds(target, step) ? null : failure(kind.empty));
        if (!outcome && query) { run.store.keep(forecastSnapshot.snapshotOf(query, target, run.ports.now())); }
        done(outcome);
    });
}

/**
 * A provider's forecast this fetch, asked once (the Provider, then each part's: no two parts
 * share a provider): the instance holding it, or null once it failed. The Provider's own
 * answers on the anchor; another provider on an instance of its own, so the forecast on the
 * anchor stays. Each provider asked joins the anchor's answers, and another instance's own
 * recovered failure (Yandex's refused condition field) is kept as the anchor's would be.
 * @param {Object} run The fetch (fetchSources).
 * @param {Object} target The instance asked: the anchor, or a new one of a part's provider.
 * @param {function(?Object, ?Object): void} done Receives the instance, or null, and its
 *   failure.
 * @returns {void}
 */
function forecastOf(run, target, done) {
    ask(run, { provider: target.id, ask: 'forecast' }, target, function (stepFailure) {
        run.anchor.answers.push({ id: target.id, apiKey: target.apiKey, failure: stepFailure });
        if (stepFailure) {
            done(null, stepFailure);
            return;
        }
        run.forecasts[target.id] = target;
        if (target !== run.anchor) { recover(run, target.recoveredFailure); }
        done(target, null);
    });
}

/**
 * The parts, in order: each part's readings are laid on the anchor by time (forecast-model.js
 * adoptReadings) from its provider's forecast, which the feeds already name. A reading that
 * could not be laid on stays the anchor's, all of it, its feed the anchor's provider: every
 * reading of a part whose forecast failed, and every reading with hours (its value of the moment
 * too) of one whose hours do not line up with the anchor's, which is the recovered failure.
 * @param {Object} run The fetch (fetchSources).
 * @param {Array<{provider: string, readings: string[]}>} parts sourcePlan.partSteps().
 * @param {Function} done Called once every part has run.
 * @returns {void}
 */
function layParts(run, parts, done) {
    inTurn(parts, function (part, next) {
        forecastOf(run, run.ports.providerFor(part.provider), function (forecast, stepFailure) {
            recover(run, stepFailure);
            var laid = forecast ? forecastModel.adoptReadings(run.anchor, forecast, part.readings) : [];
            if (forecast && laid.length < part.readings.length) {
                recover(run, failure(part.provider + '_hours_misaligned'));
            }
            part.readings.forEach(function (reading) {
                if (laid.indexOf(reading) === -1) { run.anchor.feeds[reading] = run.anchor.id; }
            });
            next();
        });
    }, done);
}

/**
 * The fills, in order. A fill whose provider's whole forecast this fetch already holds (a part,
 * or the forecast) is laid on from it by time instead of asked, where the hours line up; another
 * asks its request. One
 * that brings its readings names its provider as their feed; one that fails leaves them empty.
 * @param {Object} run The fetch (fetchSources).
 * @param {Object[]} fills sourcePlan.fillSteps().
 * @param {Function} done Called once every fill has run.
 * @returns {void}
 */
function fill(run, fills, done) {
    inTurn(fills, function (step, next) {
        /**
         * Name the fill's provider as its readings' feed.
         * @returns {void}
         */
        function brought() {
            step.readings.forEach(function (id) { run.anchor.feeds[id] = step.provider; });
            next();
        }
        var inHand = run.forecasts[step.provider];
        if (inHand && forecastModel.adoptReadings(run.anchor, inHand, step.readings).length === step.readings.length) {
            brought();
            return;
        }
        ask(run, step, run.anchor, function (stepFailure) {
            if (stepFailure) {
                next();
                return;
            }
            brought();
        });
    }, done);
}

/**
 * The days fill, while the days are read (source-plan.js daysStep): only where the anchor's
 * temperature, the parts laid on, stops short of the days' end, by its own end, so a provider that
 * answered short is filled too. Open-Meteo's forecast in hand (a reading pick's) is laid on as it
 * is; the anchor's own, when Open-Meteo is the Provider, has nothing past its end. Another fill
 * asks its request. One that fails leaves no daysFill: the days end where the forecast's hours do.
 * @param {Object} run The fetch (fetchSources).
 * @param {?{provider: string, ask: string, readings: string[]}} step sourcePlan.daysStep().
 * @param {Function} done Called once it has run.
 * @returns {void}
 */
function fillDays(run, step, done) {
    // The days' end from the fetch's clock, as the adapters' hours and the days input read it: the
    // anchor's first hour lies half an hour before local midnight in a zone half an hour off UTC.
    var end = step ? hourlyWindow.daysEnd(Math.floor(run.ports.now() / 1000)) : 0;
    if (!step || !daysFill.stopsShort(run.anchor, end)) {
        done();
        return;
    }
    var inHand = run.forecasts[step.provider];
    if (inHand) {
        if (inHand !== run.anchor) { run.anchor.daysFill = daysFill.fromForecast(inHand); }
        done();
        return;
    }
    ask(run, Object.assign({ end: end }, step), run.anchor, function () { done(); });
}

/**
 * Run the plan's steps for the anchor, from snapshots where they serve: its own forecast, the
 * parts, then the fills for what came, the days fill last.
 *
 * @param {Object} anchor The Provider (provider.js), its options set for
 *   this fetch.
 * @param {{fillUv: function(Object, number, number, Function): void,
 *   fillReadings: function(Object, number, number, string[], Function): void,
 *   fillDays: function(Object, number, number, string[], Function): void,
 *   providerFor: function(string): Object, now: function(): number,
 *   refreshMs: number, snapshots: {load: function(): {entries: Object[], drops: number},
 *   save: function({entries: Object[], drops: number}): void}}} ports The source ports.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {boolean} force Whether this is a forced refresh (withProviderData).
 * @param {Function} onSuccess Called once every step has run: the anchor holds a valid forecast,
 *   its feeds name the provider each reading came from, its answers each provider asked and its
 *   daysFill the hours the days fill brought, or null.
 * @param {Function} onFailure Called with the anchor's forecast failure.
 * @returns {void}
 */
function fetchSources(anchor, ports, lat, lon, force, onSuccess, onFailure) {
    var options = anchor.options;
    // Each reading's feed, the provider its series came from (day-peaks.js feedOf keeps the
    // day records by it): the anchor's, a part's or a fill's for what it brings.
    anchor.feeds = null;
    // Each provider this fetch asked for its forecast, in turn, with the key its request carried
    // and its failure or null (shell/fetch-cycle.js records each keyed one's answer to its key).
    anchor.answers = [];
    // Open-Meteo's hours past the forecast's reach while the days are read (fillDays), so a reused
    // instance never joins a fill from an earlier fetch.
    anchor.daysFill = null;
    // forecasts: the forecasts this fetch holds, by provider id (forecastOf); a fill from one of
    // those providers is laid on from its forecast instead of asked.
    var run = { anchor: anchor, ports: ports, store: storeOf(ports), lat: lat, lon: lon, force: force,
        forecasts: {} };
    var input = Object.assign({ provider: anchor.id, lat: Number(lat), lon: Number(lon) }, options.sources);
    forecastOf(run, anchor, function (served, stepFailure) {
        if (!served) {
            onFailure(stepFailure);
            return;
        }
        anchor.feeds = sourcePlan.feedsOf(input, options.drawn);
        layParts(run, sourcePlan.partSteps(anchor.feeds, anchor.id), function () {
            fill(run, sourcePlan.fillSteps(anchor.feeds, options.drawn), function () {
                fillDays(run, sourcePlan.daysStep(options.days, options.drawn, options.fetchFeels), onSuccess);
            });
        });
    });
}

module.exports = { fetchSources: fetchSources };
