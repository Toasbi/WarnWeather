// src/pkjs/page/weather/weather-sources-page.js — ES5. Where the weather comes from, on the
// settings page: the Weather row of Setup › Data sources and the Weather dialog it opens
// (weather-sources-schema.js). The row's second line (weatherSourcesSummary); under the
// Provider, the calls a day the choices come to (weatherCallsLine, at the interval the budget
// read-outs count with); and the Other sources list (block weatherOtherSources): the values that
// come from another source than the Provider, each opening its picker (weatherValueSources). A
// value picked to another provider has an × that gives it back to the Provider; a value a screen
// draws that the Provider sends none of comes from Open-Meteo (the source plan's fills, by the
// phone's own rules: source-plan.js fills, drawn-readings.js), and the precipitation amount
// Open-Meteo's weather model brings none of comes from nowhere until a source is picked for it
// (missingAmount: the Model row and the graphs' Bars row ask for one, weatherAmountPickTail and
// weatherAmountBarsTail). While a screen shows a days graph or Daily summary and the temperature's
// provider stops short of the days, a row says Open-Meteo brings the end of the fifth day (the
// days fill: daysFillRow). Then Use another source, whose list (weatherFreeValues) hands a picked
// value on to its picker. A new Provider takes back the values picked to it or left at the old
// one (weatherProviderPicked). The Model picker's list is the page's too (weatherModelOptions).
// Where a reading comes from with the settings answers the status slot dialogs' notes on a
// reading the weather goes without (when resolver weatherFeed, readingFeed).
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings
// page (scripts/build-config-page.js APP_FILES, after open-meteo-models.js, provider-readings.js,
// source-plan.js, graph-styles.js, drawn-readings.js and weather-words.js, which it binds while its
// body runs; window.WeatherSourcesPage). At load it reads the page's html helpers
// (config-ui/lib/html.js, concatenated ahead of every app file). Daily summary's places
// (window.DailySummary) it reads when it counts, wherever the page lists them.
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var sourcePlan = node ? require('../../weather/domain/source-plan.js') : window.SourcePlan;
    var providerReadings = node ? require('../../weather/domain/provider-readings.js') : window.ProviderReadings;
    var openMeteoModels = node ? require('../../weather/domain/open-meteo-models.js') : window.OpenMeteoModels;
    var drawnReadings = node ? require('../../weather/domain/drawn-readings.js') : window.DrawnReadings;
    var graphStyles = node ? require('../../forecast-graphs/domain/graph-styles.js') : window.GraphStyles;
    var dailySummary = node ? require('../../layout/domain/daily-summary.js') : null;
    var words = node ? require('./weather-words.js') : window.WeatherWords;
    // The interval and the night pause the budget read-outs count with.
    var intervalBudget = node ? require('./budgets/interval-budget.js') : PConf.intervalBudget;
    var tomorrowioBudget = node ? require('./budgets/tomorrowio-budget.js') : PConf.tomorrowioBudget;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var WORDS = words.WORDS;
    var NAMES = words.NAMES;
    var READING_IDS = providerReadings.READING_IDS;
    // Use another source's page-only picker (weather-sources-schema.js SOURCE_PICKERS).
    var OTHER_FOR = 'weatherOtherSourceFor';
    // The action of a row's ×, which gives its value back to the Provider (removePick).
    var REMOVE = 'weatherPickRemove';
    var KEY_FIRST = 'Pick it as Provider to add its key';
    // The list's last row, which adds a value (the feature tip names it: feature-tips.js).
    var USE_ANOTHER = 'Use another source';
    // The days fill's row (daysFillRow): the hours past the temperature's reach, which end the
    // fifth day the days graphs and Daily summary read.
    var DAYS_ROW = 'End of day 5';

    /**
     * Whether a screen shows a days graph or Daily summary, as the phone reads it for a fetch
     * (fetch-options.js daysWanted): only on a watch that draws the graph styles (a known emery).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function daysShown(S, env) {
        if (!S || !env || !env.graphStyles) { return false; }
        var summary = dailySummary || (typeof window !== 'undefined' ? window.DailySummary : null);
        return graphStyles.daysShown(S, env).length > 0 || Boolean(summary && summary.shown(S, env));
    }

    /**
     * The source plan's input for the settings (source-plan.js inputOf), with whether the days are
     * read: what the calls line and the days fill's row count with.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Object}
     */
    function planInput(S, env) {
        return Object.assign(sourcePlan.inputOf(S), { days: daysShown(S, env) });
    }

    /**
     * The days fill's row, while the plan has it ask (source-plan.js daysFilled): a screen shows a
     * days graph or Daily summary, the temperature's provider stops short of the days (its
     * provider-readings.js daysHours), and no forecast from Open-Meteo is asked it could be laid on
     * from.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {?{provider: string, hours: number}} The temperature's provider and its hours; null
     *   without the fill
     */
    function daysFillRow(S, env) {
        if (!S || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return null; }
        var input = planInput(S, env), drawn = drawnReadings.drawn(S, env || {});
        if (!sourcePlan.daysFilled(input, drawn)) { return null; }
        var feed = sourcePlan.feedsOf(input, drawn).temperature;
        return { provider: feed, hours: providerReadings.daysHours(feed) };
    }

    /**
     * The values that come from another provider than the Provider, in the pickers' order:
     * each value whose pick is a provider that sends it.
     * @param {Object} S Settings.
     * @returns {Array<{id: string, provider: string}>} The values and their picks.
     */
    function readingPicks(S) {
        var choices = sourcePlan.choicesOf(S);
        return READING_IDS.filter(function (id) {
            var pick = choices[id];
            return Object.prototype.hasOwnProperty.call(NAMES, pick) && pick !== S.provider
                && providerReadings.serves(pick, id);
        }).map(function (id) { return { id: id, provider: choices[id] }; });
    }

    /**
     * Whether a pick names a source of the precipitation amount, its key stored or not.
     * @param {Array<{id: string}>} picks readingPicks.
     * @returns {boolean}
     */
    function amountPicked(picks) {
        return picks.some(function (o) { return o.id === 'rainAmount'; });
    }

    /**
     * The weather model whose precipitation amount the watch goes without: the Provider sends none
     * with the model the settings pick (provider-readings.js serves: some of Open-Meteo's do) and
     * no pick the phone may ask brings one instead (source-plan.js askable: a pick without its key
     * is not asked).
     * @param {?Object} S Settings.
     * @param {Array<{id: string, provider: string}>} [picks] readingPicks(S), where it is read
     *   already.
     * @returns {?Object} Its open-meteo-models.js MODELS row; null while the watch has an amount.
     */
    function missingAmount(S, picks) {
        if (!S || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return null; }
        var input = sourcePlan.inputOf(S);
        if (providerReadings.serves(input.provider, 'rainAmount', input.model)) { return null; }
        return (picks || readingPicks(S)).some(function (o) {
            return o.id === 'rainAmount' && sourcePlan.askable(o.provider, input);
        }) ? null : openMeteoModels.modelRow(input.model);
    }

    /**
     * The Other sources list's rows, in the pickers' order: each value picked to another provider
     * (readingPicks; kind 'pick'), each value a screen draws that the Provider sends none of,
     * from Open-Meteo (source-plan.js fills; 'fill'), and the precipitation amount the weather
     * model goes without ('none', provider '', the model's name) while no pick has its row: a
     * pick without its key keeps its own, which says so.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {Array<{id: string, provider: string, kind: string, model: (string|undefined)}>}
     *   none for a provider the page does not know
     */
    function sourceRows(S, env) {
        if (!S || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return []; }
        var byId = {}, picks = readingPicks(S), missing = missingAmount(S, picks);
        picks.forEach(function (o) { byId[o.id] = { id: o.id, provider: o.provider, kind: 'pick' }; });
        var drawn = drawnReadings.drawn(S, env || {});
        sourcePlan.fillsOf(sourcePlan.feedsOf(sourcePlan.inputOf(S), drawn), drawn).forEach(function (id) {
            if (!byId[id]) { byId[id] = { id: id, provider: sourcePlan.FILL_PROVIDER, kind: 'fill' }; }
        });
        if (missing && !byId.rainAmount) {
            byId.rainAmount = { id: 'rainAmount', provider: '', kind: 'none', model: missing.name };
        }
        return READING_IDS.filter(function (id) { return byId[id]; }).map(function (id) { return byId[id]; });
    }

    /**
     * onChange of the Provider: a value picked to the new Provider, or left at the old one,
     * comes from the Provider. The list shows neither as a pick, so neither may come back as one
     * with a later Provider.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The Provider before.
     * @param {string} newV The Provider now.
     * @returns {void}
     */
    function providerPicked(S, oldV, newV) {
        READING_IDS.forEach(function (id) {
            var key = sourcePlan.choiceKey(id);
            if (S[key] === oldV || S[key] === newV) { S[key] = ''; }
        });
    }

    /**
     * The Weather row's second line: the Provider, with Open-Meteo's weather model where it is
     * not the default, then after a dot the values from other sources ("DWD · feels-like from Met.no
     * and precipitation amount from Open-Meteo"), so the Provider never reads as one of a list of
     * them, the values each provider brings named while that stays short (two of them, or three from
     * one provider), else counted ("DWD · 4 values from Met.no and Open-Meteo"), and last, in the
     * accent, a precipitation amount the model goes without while nothing is picked for it
     * (missingAmount; a pick without its key is named as the others are). A key the Provider is missing or that is refused says that instead, as the
     * tab's dot does (key-status.js keyAttention).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {string} HTML; '' for a provider the page does not know
     */
    function summary(S, env) {
        if (!S || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return ''; }
        var keyCheck = PConf && PConf.attentionResolvers ? PConf.attentionResolvers.get('keyAttention') : null;
        var key = keyCheck ? keyCheck(S, env, { picker: 'provider' }) : null;
        if (key) { return html.esc(key.note); }
        var list = readingPicks(S), groups = [], byProvider = {};
        list.forEach(function (o) {
            if (!byProvider[o.provider]) {
                byProvider[o.provider] = { provider: o.provider, values: [] };
                groups.push(byProvider[o.provider]);
            }
            byProvider[o.provider].values.push(WORDS[o.id]);
        });
        var named = list.length <= 2 || (groups.length === 1 && list.length <= 3);
        var parts = named
            ? groups.map(function (g) { return html.andList(g.values) + ' from ' + NAMES[g.provider]; })
            : [list.length + ' values from ' + html.andList(groups.map(function (g) { return NAMES[g.provider]; }))];
        var model = openMeteoModels.modelOf(S);
        var head = NAMES[S.provider] + (model !== openMeteoModels.DEFAULT ? ' (' + openMeteoModels.modelRow(model).name + ')' : '');
        return html.esc(head + (list.length ? ' · ' + html.andList(parts) : ''))
            + (!amountPicked(list) && missingAmount(S, list)
                ? ', <span class="txt-acc">no ' + html.esc(WORDS.rainAmount) + '</span>' : '');
    }

    /**
     * A value's picker's options: where it comes from without a pick of its own (''), then each
     * other provider that sends it, in the Provider picker's order. Without a pick it comes from
     * the Provider, or from Open-Meteo where the Provider sends none (source-plan.js fills), so
     * Open-Meteo is not offered twice; a value no fill brings (one every forecast holds, which
     * Open-Meteo's weather model leaves out) from nowhere. A keyed provider stays listed but
     * cannot be picked until its key is stored, which its key row under the Provider does; one
     * that covers only an area names it (DWD's "Germany and nearby only").
     * @param {Object} S Settings.
     * @param {Object} env Platform env (unused).
     * @param {{reading: string}} args The picker's value.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function valueSources(S, env, args) {
        var reading = args && args.reading, input = sourcePlan.inputOf(S), model = input.model;
        var main = NAMES[input.provider] || '';
        var lacks = !providerReadings.serves(input.provider, reading, model);
        var filled = providerReadings.DRAWN_ONLY.indexOf(reading) !== -1;
        var out = [!lacks ? [main, '', { desc: 'Provider' }]
            : filled ? [NAMES[sourcePlan.FILL_PROVIDER], '', { desc: main + ' sends none' }]
            : ['None', '', { desc: openMeteoModels.modelRow(model).name + ' brings none' }]];
        Object.keys(NAMES).forEach(function (id) {
            if (id === input.provider || (lacks && id === sourcePlan.FILL_PROVIDER)
                || !providerReadings.serves(id, reading)) { return; }
            var area = words.AREAS[id];
            out.push(!sourcePlan.askable(id, input) ? [NAMES[id], id, { desc: KEY_FIRST, disabled: true }]
                : area ? [NAMES[id], id, { desc: area + ' only' }] : [NAMES[id], id]);
        });
        return out;
    }

    /**
     * Use another source's list: the values without a row in the list, which still come from
     * the Provider, in two groups, Right now and Forecast. Each names its picker to open next
     * (meta.next), so a pick stores nothing.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {Array<Array>} [label, value, meta?] options, each group under its header.
     */
    function freeValues(S, env) {
        var taken = sourceRows(S, env).map(function (o) { return o.id; }), out = [];
        [['Right now', true], ['Forecast', false]].forEach(function (group) {
            var free = READING_IDS.filter(function (id) {
                return (providerReadings.NOW.indexOf(id) !== -1) === group[1] && taken.indexOf(id) === -1;
            });
            if (!free.length) { return; }
            out.push([group[0], '', { groupHeader: true }]);
            free.forEach(function (id, i) {
                out.push([words.label(id), id, { groupChild: true, groupEnd: i === free.length - 1,
                    next: sourcePlan.choiceKey(id) }]);
            });
        });
        return out;
    }

    /**
     * The × of an Other sources row: the value comes from the Provider again. Focus goes to the
     * × of the row now in its place, else of the row before it, else to Use another source: the
     * engine repaints and focuses the first that shows.
     * @param {string} id Reading id.
     * @param {Object} S Settings (mutated).
     * @returns {{focus: string[]}} Where focus goes, most wanted first.
     */
    function removePick(id, S) {
        var ids = readingPicks(S).map(function (o) { return o.id; });
        var at = ids.indexOf(id);
        S[sourcePlan.choiceKey(id)] = '';
        return { focus: [ids[at + 1], ids[at - 1]].filter(Boolean).map(function (other) {
            return '[data-action="' + REMOVE + '"][data-action-arg="' + other + '"]';
        }).concat(['[data-select="' + OTHER_FOR + '"]']) };
    }

    /**
     * The Other sources list (block weatherOtherSources), in the page's shared parts (kit): a
     * row for each value from another source than the Provider (sourceRows), its name and where
     * it comes from, opening its picker: a pick names its provider and has an × after it; a value
     * the Provider sends none of names Open-Meteo, which fills it, and says so ("Open-Meteo · DWD
     * sends none"); the precipitation amount the weather model goes without says that, in the
     * accent ("None with ČHMÚ ALADIN · pick a source"). Last the days fill's row (daysFillRow),
     * which says where the temperature's provider stops ("End of day 5", "Open-Meteo · Tomorrow.io
     * sends 118 hours") and opens the Temperature picker, whose pick decides it; it is no value,
     * so the count below leaves it out. Then Use another source, a list's New row
     * as Your status bars draws its own (the owner's ask, 2026-11-22): the plus beside its words,
     * and at the row's end, where the status bars say how many there are, how many values still
     * come from the Provider ("12 from DWD", short enough for the row on a phone). A keyed
     * provider without its key says so: the phone asks the Provider then (source-plan.js
     * feedsOf).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {string} HTML; '' outside the page, and for a provider the page does not know.
     */
    function otherSourcesBlock(S, env) {
        if (!S || !PConf || !PConf.ui || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return ''; }
        var kit = PConf.ui, list = sourceRows(S, env), main = NAMES[S.provider], keyed = { keyed: sourcePlan.keyedOf(S) };
        var rows = list.map(function (o) {
            var label = words.label(o.id), at = { 'data-select': sourcePlan.choiceKey(o.id), 'aria-haspopup': 'listbox' };
            if (o.kind === 'fill') {
                return kit.listRow({ name: label, line: NAMES[o.provider] + ' · ' + main + ' sends none', at: at });
            }
            if (o.kind === 'none') {
                return kit.listRow({ name: label, line: 'None with ' + o.model + ' · pick a source', at: at,
                    accent: true });
            }
            return kit.listRow({ name: label,
                line: NAMES[o.provider] + (sourcePlan.askable(o.provider, keyed) ? '' : ' · no API key'), at: at,
                x: { 'data-action': REMOVE, 'data-action-arg': o.id, 'aria-label': label + ' back to ' + main } });
        }).join('');
        var days = daysFillRow(S, env);
        if (days) {
            rows += kit.listRow({ name: DAYS_ROW,
                line: NAMES[sourcePlan.FILL_PROVIDER] + ' · ' + NAMES[days.provider] + ' sends ' + days.hours + ' hours',
                at: { 'data-select': sourcePlan.choiceKey('temperature'), 'aria-haspopup': 'listbox' } });
        }
        var rest = (list.length ? READING_IDS.length - list.length : 'All') + ' from ' + main;
        return '<div class="ui-list">' + (rows ? '<div role="list" aria-label="Other sources">' + rows + '</div>' : '')
            + kit.newRow(USE_ANOTHER, rest, { 'data-select': OTHER_FOR, 'aria-haspopup': 'listbox' }) + '</div>';
    }

    /**
     * The Model row's hint tail (hintTailFrom): while the weather model goes without a
     * precipitation amount and nothing is picked for it, the ask for a source of it, which the
     * list below it offers. A pick without its key says so in its row.
     * @param {Object} S Settings.
     * @returns {string} HTML; '' while the watch has an amount or a pick for one
     */
    function amountPickTail(S) {
        var picks = readingPicks(S);
        return !amountPicked(picks) && missingAmount(S, picks) ? 'Pick a source for it below.' : '';
    }

    /**
     * A weather model's line under its name in the Model picker: its area and grid, and what it
     * lacks ("Austria, 1 km · no precipitation amount").
     * @param {Object} model An open-meteo-models.js MODELS row.
     * @returns {string}
     */
    function modelDesc(model) {
        return model.area + ', ' + model.grid + (model.id === openMeteoModels.DEFAULT ? ' · default' : '')
            + (openMeteoModels.bringsAmount(model.id) ? '' : ' · no ' + WORDS.rainAmount);
    }

    /**
     * The Model picker's options (open-meteo-models.js MODELS): the worldwide models, then the
     * national ones, each group under its header. A list the page builds, so a stored model the
     * table no longer holds shows, and is stored, as the default once its row is drawn (engine
     * resolveRowItem), as the phone already reads it (modelOf).
     * @returns {Array<Array>} [label, value, meta] options.
     */
    function modelOptions() {
        return [['Worldwide', true], ['National', false]].reduce(function (out, group) {
            var models = openMeteoModels.MODELS.filter(function (model) { return model.worldwide === group[1]; });
            return out.concat([[group[0], '__hdr_' + group[0].toLowerCase(), { disabled: true, groupHeader: true }]],
                models.map(function (model, i) {
                    return [model.name, model.id, { desc: modelDesc(model), groupChild: true,
                        groupEnd: i === models.length - 1 }];
                }));
        }, []);
    }

    /**
     * The graphs' Bars row's hint tail (hintTailFrom): while the bars are on and the weather
     * model goes without a precipitation amount, that the bars stay empty, and where a source of
     * it is picked.
     * @param {Object} S Settings (the graph's own, in a graph style's dialog).
     * @param {Object} env Platform env (unused).
     * @param {{messageKey: string, link: string}} args The row's key, and the link to Setup ›
     *   Data sources (schema-gates.js sectionLink).
     * @returns {string} HTML; '' otherwise
     */
    function amountBarsTail(S, env, args) {
        var model = S && S[args.messageKey] === 'rain' ? missingAmount(S) : null;
        return model ? html.esc(model.name + ' brings no ' + WORDS.rainAmount + ', so there are no bars. Pick a source '
            + 'for it in ') + args.link + '.' : '';
    }

    /**
     * The calls a day the weather's choices come to while no provider fails (source-plan.js
     * callsPerDay), and each provider's share when more than one is called, in the order the
     * plan asks them: the Provider first. It counts at the update interval and the night pause
     * the budget read-outs count with (interval-budget.js readoutState and readoutInterval,
     * tomorrowio-budget.js sleepHours), so its tomorrow.io share is their figure where every
     * reading tomorrow.io brings is drawn. While a screen shows the days it counts what they ask
     * too (planInput): the providers' own requests for them and the days fill.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @returns {string} HTML; '' for a provider the page does not know
     */
    function callsLine(S, env) {
        if (!S || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return ''; }
        var state = intervalBudget.readoutState(S, env);
        var drawn = drawnReadings.drawn(S, env || {});
        var calls = sourcePlan.callsPerDay(planInput(S, env), drawn,
            intervalBudget.readoutInterval(state), tomorrowioBudget.sleepHours(state));
        var ids = Object.keys(calls).filter(function (id) { return calls[id] > 0; });
        var total = ids.reduce(function (sum, id) { return sum + calls[id]; }, 0);
        var text = 'About ' + Math.round(total) + ' weather calls a day';
        if (ids.length > 1) {
            text += ': ' + html.andList(ids.map(function (id) { return Math.round(calls[id]) + ' to ' + NAMES[id]; }));
        }
        return html.esc(text + '.');
    }

    /**
     * Where a reading comes from with the settings: its pick's provider or the Provider
     * (source-plan.js feedsOf), Open-Meteo where it fills a reading the watch draws that the other
     * sends none of (fillsOf), or none. The Provider's weather model counts (some of Open-Meteo's
     * bring no precipitation amount), and a reading that is not filled comes only from a pick
     * (that precipitation amount). A status slot that shows a reading from none shows --, so its
     * dialog says where to pick a source (schema.js sharingSlotSheets, the weatherFeed when
     * resolver).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {string} reading A provider-readings.js READINGS id.
     * @returns {?string} The provider id; '' for none; null for a Provider the page doesn't know.
     */
    function readingFeed(S, env, reading) {
        if (!S || !Object.prototype.hasOwnProperty.call(NAMES, S.provider)) { return null; }
        var input = sourcePlan.inputOf(S), drawn = drawnReadings.drawn(S, env || {});
        var feeds = sourcePlan.feedsOf(input, drawn), feed = feeds[reading];
        if (providerReadings.serves(feed, reading, feed === input.provider ? input.model : undefined)) { return feed; }
        return sourcePlan.fillsOf(feeds, drawn).indexOf(reading) !== -1 ? sourcePlan.FILL_PROVIDER : '';
    }

    /**
     * weatherFeed: a reading comes from a provider, or from none ('') (readingFeed).
     * @param {Object} S The showWhen context (the settings plus their env).
     * @param {?Object} env Platform env.
     * @param {{reading: string, provider: string}} args The reading and the provider.
     * @returns {boolean}
     */
    function feedIs(S, env, args) {
        return readingFeed(S, env, args.reading) === args.provider;
    }

    if (PConf && PConf.whenResolvers) { PConf.whenResolvers.register('weatherFeed', feedIs); }
    if (PConf && PConf.hintResolvers) {
        PConf.hintResolvers.register('weatherSourcesSummary', summary);
        PConf.hintResolvers.register('weatherAmountPickTail', amountPickTail);
        PConf.hintResolvers.register('weatherAmountBarsTail', amountBarsTail);
        PConf.hintResolvers.register('weatherCallsLine', callsLine);
        PConf.optionsResolvers.register('weatherValueSources', valueSources);
        PConf.optionsResolvers.register('weatherFreeValues', freeValues);
        PConf.optionsResolvers.register('weatherModelOptions', modelOptions);
        PConf.onChange.register('weatherProviderPicked', providerPicked);
        PConf.blocks.register('weatherOtherSources', otherSourcesBlock);
        PConf.actions[REMOVE] = removePick;
    }

    var api = { USE_ANOTHER: USE_ANOTHER, DAYS_ROW: DAYS_ROW, summary: summary, readingPicks: readingPicks,
        missingAmount: missingAmount, daysShown: daysShown, daysFillRow: daysFillRow, sourceRows: sourceRows, providerPicked: providerPicked, valueSources: valueSources, freeValues: freeValues,
        otherSourcesBlock: otherSourcesBlock, amountPickTail: amountPickTail, amountBarsTail: amountBarsTail,
        modelOptions: modelOptions, callsLine: callsLine, readingFeed: readingFeed, feedIs: feedIs };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.WeatherSourcesPage = api; }
})();
