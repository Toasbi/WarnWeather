// src/pkjs/page/settings/saved-presets-look.js — config UI (phone webview) + Node-testable. ES5.
//
// What a saved preset holds, and what it makes of the settings (CONTEXT.md, Saved preset): the
// model the Watchface tab's presets (page/settings/saved-presets-page.js: the switcher over the
// watch, the Presets card, and the My presets and Discover presets windows, saved-presets-window.js)
// save, apply and add presets through, and which preset is on is worked out from
// (saved-presets-on.js). It reads the page's schema and settings, and draws nothing.
//
// WHAT A PRESET HOLDS (lookKeys, the one place that says it): how the watch looks, and nothing
// else (the owner, 12 Dec: "just the looks"). That is the settings of the rows on the Watchface,
// Status bars and Graphs tabs, and of the dialog of each bar's On demand items (Alerts,
// odLists), as each watch has them: the screens and their order, Daily summary, the graphs, the
// status bars and their slots, the theme and colors, Bold values, the fonts, and the radar's and
// the rain bars' looks. Left out:
//  - every private setting (settings/domain/private-settings.js HIDDEN_KEYS: the API keys, the
//    location and saved places, a Plugin value slot's values, text, instance and label, the
//    plugins' Updates, each countdown's text card, the presets themselves);
//  - what isn't the look (NOT_LOOK): the warnings' and tips' answers, which ride a Save once;
//    where the user lives and how they read the time (the holidays' Country and Region, the
//    week's first day, the graphs' 12h or 24h); the radar's source (radarEnabled,
//    radarProvider), a data source; how the watch behaves (Vibrate on bluetooth disconnect,
//    Double flick to switch, Back to Default after, the battery saver and the dim backlight with
//    their hours, and the night theme's hours: the night theme itself is the look); and the
//    user's own values: each slot's Countdown date, which says when the user's own event is, as
//    a countdown's text card does, the goals and whether a slot shows them (their look is the
//    look), and the heart-rate scale, which fits the user's own heart rate. Import keeps none of
//    a text's, and Apply leaves the user's;
//  - every page-only row (uiOnly) and text.
// The rest of the page (units, data sources, location, alerts that aren't a bar's) never changes
// with a preset. A watch has a setting when the rows that show it can show on it
// (watchHas: their tab's, pane's, section's and own gates, the env facts read as the page reads
// them and a setting's value as maybe), and layoutPreset on every watch (EVERY_WATCH).
//
// A PRESET'S VALUES are the settings it holds that were off their default when it was saved
// (snapshot), as the page holds them (colors '#RRGGBB'), held as a preset holds them (holdValues):
// the graphs' item, graphStyles, as the object its JSON text is (saved-presets.js cleanValues), each
// graph with only its values off their default on the preset's watch, as of every other setting
// (forecast-graphs/domain/graph-style-forms.js leanItem). A preset of five graphs then holds a few
// dozen of their values, not every one of 340, and the list packs a hundred such presets in its room. Apply and
// Import take them back as the settings hold them (givenValues): each graph's values it leaves
// out at the watch's default, the item as its JSON text, as the page stores it. A list stored
// before, each graph whole, the page holds so as it opens (holdList).
//
// Apply (applyPlan) goes through the settings both its watch and this one have: one the preset
// holds takes its value where one of its rows takes the value (fits: config-ui accepts-value.js,
// the rules each control reads a stored value by; a hidden row, which no control reads, checks
// only that the value is of its default's kind), and one it doesn't hold goes back to this
// watch's default, since the preset left it out for being at its default. A setting only one of
// the two watches has keeps its value, and so does every setting outside the look. Import
// (fromText) keeps of a text only the values that fit, as untrusted. Both read a preset's values
// as this app holds the look, before they ask a row (givenValues, through
// settings/domain/migrations/saved-presets.js migrate): a migration that re-tuned a stored look
// value after the preset was saved (a built-in colour moved) runs over a copy of them, so a preset
// never brings back what the stored settings left behind.
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var migrations = node ? require('../../settings/domain/migrations/saved-presets.js') : window.SavedPresetMigrations;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var catalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var thresholds = node ? require('../../alerts/domain/status-thresholds.js') : window.StatusThresholds;
    var walk = node ? require('../../config-ui/lib/schema-walk.js') : PConf.schemaWalk;
    var showWhen = node ? require('../../config-ui/lib/show-when.js') : PConf.showWhen;
    var platform = node ? require('../../config-ui/lib/platform.js') : PConf.platform;
    var acceptsValue = node ? require('../../config-ui/lib/accepts-value.js').acceptsValue : PConf.acceptsValue;
    // Whether a row's answer follows the settings (applyChanges asks only those with them in place).
    var readsSettings = node ? require('../../config-ui/lib/accepts-value.js').readsSettings
        : PConf.acceptsValueReadsSettings;
    var forms = node ? require('../../forecast-graphs/domain/graph-style-forms.js') : window.GraphStyleForms;

    /** The setting that holds the graphs beyond the first (graph-styles.js): its JSON text. */
    var GRAPHS_KEY = 'graphStyles';

    /** The tabs whose rows' settings a preset holds: Watchface, Status bars and Graphs. */
    var LOOK_TABS = ['watchface', 'watch', 'graphs'];
    /** The dialogs elsewhere whose settings it holds: each bar's On demand items (Alerts). */
    var LOOK_SHEETS = ['odLists'];
    /** A goal's settings, after 'thresh' and its kind's key: whether a slot shows it, and its values. */
    var GOAL_PARTS = ['On', 'Warn', 'Danger', 'Max'];
    /** Settings on those tabs that aren't the look (the header). */
    var NOT_LOOK = [
        // Answers that ride one Save.
        'warningsAck', 'featureTipsAck',
        // Where the user lives, and how they read the time.
        'holidayCountry', 'holidayRegion', 'weekStartDay', 'axisTimeFormat',
        // A data source.
        'radarEnabled', 'radarProvider',
        // How the watch behaves: a buzz, screen switching, the battery saver and the dim backlight
        // with their hours, and the night theme's hours.
        'vibe', 'doubleFlick', 'viewResetMin', 'sleepNightEnabled', 'sleepStartHour', 'sleepEndHour',
        'backlightDim', 'backlightDimStartHour', 'backlightDimEndHour', 'backlightDimColor',
        'themeAutoMode', 'themeAutoStartHour', 'themeAutoEndHour',
        // The user's own values: the heart-rate scale, the goals (goalKeys) and each slot's
        // countdown date, the day of the user's own event (status-line-catalog.js countdownKey).
        'hrScale'
    ].concat(goalKeys(), catalog.everySlotKey().map(catalog.countdownKey));
    /**
     * Settings every watch has, whatever rows show them: the layout, which only aplite's Layout
     * card shows, but every watch's screens are built from (view-cycle.js resolveViewCycle).
     */
    var EVERY_WATCH = ['layoutPreset'];

    /**
     * The goals' settings (status-thresholds.js KINDS, goal): whether a slot shows each kind's
     * goals, and the goals, the user's own (the header). Their look, colors and icon are the look.
     * @returns {string[]}
     */
    function goalKeys() {
        var out = [];
        thresholds.KINDS.forEach(function (kind) {
            if (!kind.goal) { return; }
            GOAL_PARTS.forEach(function (part) { out.push('thresh' + kind.key + part); });
        });
        return out;
    }

    /**
     * @param {Object} o An object. @param {string} k A key.
     * @returns {boolean} Whether o holds k itself.
     */
    function has(o, k) {
        return Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
    }

    /** @returns {Object} The engine's functions (PConf.engine), read when needed. */
    function engine() {
        return PConf.engine;
    }

    /**
     * A gate's leaf for a watch alone (show-when.js decide): an env fact as the page reads it
     * (show-when.js evaluate), a setting's value or a named rule as maybe (null).
     * @param {Object} pred The leaf.
     * @param {Object} env The watch's env.
     * @returns {?boolean} true or false where the watch decides it, null where a setting may.
     */
    function envLeaf(pred, env) {
        return has(pred, 'env') ? showWhen.evaluate(pred, { env: env }) : null;
    }

    var itemsCache = { schema: null, map: null };

    /**
     * Every setting a preset may hold (the module's header), with the rows that show it, each with
     * the gates it sits under.
     * @param {Object} schema The settings page's schema.
     * @returns {Object<string, Array<{item: Object, gates: Array<Object>}>>} key -> its rows.
     */
    function lookItems(schema) {
        if (itemsCache.schema === schema) { return itemsCache.map; }
        var map = {};
        walk.eachItem(schema, function (it, sec, tab, pane) {
            var k = it.messageKey;
            if (LOOK_TABS.indexOf(tab.id) === -1 && LOOK_SHEETS.indexOf(sec.sheetId) === -1) { return; }
            if (!k || it.uiOnly || it.type === 'staticText' || privateSettings.isHidden(k)
                || NOT_LOOK.indexOf(k) !== -1) { return; }
            if (!has(map, k)) { map[k] = []; }
            map[k].push({ item: it, gates: [tab, pane, sec, it].filter(Boolean) });
        });
        itemsCache.schema = schema;
        itemsCache.map = map;
        return map;
    }

    /**
     * Whether a watch has a row: none of its gates (watchHas' tab, pane, section and own, each
     * with its COLOR capability) rules it out there.
     * @param {{gates: Array<Object>}} row A row of lookItems.
     * @param {Object} env The watch's env.
     * @returns {boolean}
     */
    function watchHas(row, env) {
        return row.gates.every(function (o) {
            return showWhen.decide(showWhen.itemPredicate(o), envLeaf, env) !== false;
        });
    }

    /**
     * An answer kept in a small cache, the newest first: the entry isHit finds, else make's, put
     * first, the cache cut to max entries.
     * @param {Array<Object>} cache The cache (changed in place).
     * @param {number} max How many entries it keeps.
     * @param {function(Object): boolean} isHit Whether an entry is the one asked for.
     * @param {function(): Object} make The entry, made when the cache holds none.
     * @returns {Object} The entry.
     */
    function kept(cache, max, isHit, make) {
        var i, hit;
        for (i = 0; i < cache.length; i++) {
            if (isHit(cache[i])) { return cache[i]; }
        }
        hit = make();
        cache.unshift(hit);
        if (cache.length > max) { cache.length = max; }
        return hit;
    }

    /**
     * How many watches' answers lookOf and sourceEnv keep: this watch's, and those of the watches the
     * presets were saved on.
     */
    var WATCHES_KEPT = 8;
    var keysCache = [];
    var envCache = [];

    /**
     * The settings a preset holds on a watch: every setting of lookItems a row of which the watch
     * has, and EVERY_WATCH's. Worked out once a schema and an env (an env is never changed in
     * place), as a list and as a map.
     * @param {Object} schema The settings page's schema.
     * @param {Object} env The watch's env.
     * @returns {{keys: string[], set: Object<string, boolean>}} The keys, in the schema's order, and
     *   key -> true. Shared: read them, never change them.
     */
    function lookOf(schema, env) {
        return kept(keysCache, WATCHES_KEPT, function (hit) {
            return hit.schema === schema && hit.env === env;
        }, function () {
            var map = lookItems(schema), set = {};
            var keys = Object.keys(map).filter(function (k) {
                return EVERY_WATCH.indexOf(k) !== -1 || map[k].some(function (row) { return watchHas(row, env); });
            });
            keys.forEach(function (k) { set[k] = true; });
            return { schema: schema, env: env, keys: keys, set: set };
        });
    }

    /**
     * The settings a preset holds on a watch (lookOf).
     * @param {Object} schema The settings page's schema.
     * @param {Object} env The watch's env.
     * @returns {string[]} The keys, in the schema's order. Shared: read them, never change them.
     */
    function lookKeys(schema, env) {
        return lookOf(schema, env).keys;
    }

    /**
     * The env of the watch a preset was saved on: its platform's facts (platform.js computeEnv)
     * over this phone's (whether it reads plugins, the build), or this watch's for a preset that
     * names none. One env a watch and this one (envCache), so lookOf keeps its answer for it.
     * @param {{watch: string}} preset The preset.
     * @param {Object} env This watch's env.
     * @returns {Object} Shared: read it, never change it.
     */
    function sourceEnv(preset, env) {
        if (!preset.watch) { return env; }
        return kept(envCache, WATCHES_KEPT, function (hit) {
            return hit.env === env && hit.watch === preset.watch;
        }, function () {
            return { env: env, watch: preset.watch,
                from: Object.assign({}, env, platform.computeEnv({ platform: preset.watch })) };
        }).from;
    }

    var rowsCache = { schema: null, map: null };

    /**
     * A setting's default on a watch, as the page holds it, for any setting of the schema (a
     * graph's values are the Graphs tab's, which a watch may not hold as its own settings): its
     * first row's (engine storedDefault).
     * @param {Object} schema The schema. @param {string} k The setting. @param {Object} env The env.
     * @returns {*} The default, undefined for a setting the schema doesn't have.
     */
    function settingDefault(schema, k, env) {
        var map;
        if (rowsCache.schema !== schema) {
            map = {};
            walk.eachItem(schema, function (it) {
                if (it.messageKey && !has(map, it.messageKey)) { map[it.messageKey] = it; }
            });
            rowsCache.schema = schema;
            rowsCache.map = map;
        }
        return has(rowsCache.map, k) ? engine().storedDefault(rowsCache.map[k], env) : undefined;
    }

    /**
     * Whether values hold the graphs as the object a preset holds them as (saved-presets.js
     * cleanValues), not as their JSON text.
     * @param {Object} values Values.
     * @returns {boolean}
     */
    function graphsObject(values) {
        return has(values, GRAPHS_KEY) && values[GRAPHS_KEY] !== null && typeof values[GRAPHS_KEY] === 'object';
    }

    /**
     * Settings' values as a preset holds them (the header): each as saved-presets.js cleanValues keeps
     * it (the graphs' JSON text as the object it is), and each graph with only its values off
     * their default on the watch (graph-style-forms.js leanItem).
     * @param {Object} schema The schema.
     * @param {Object} values Values as the settings hold them, or as a preset does.
     * @param {Object} env The watch's env: the preset's own.
     * @returns {Object} key -> value
     */
    function holdValues(schema, values, env) {
        var out = presets.cleanValues(values);
        if (graphsObject(out)) {
            out[GRAPHS_KEY] = forms.leanItem(out[GRAPHS_KEY], function (k, v) {
                return v === settingDefault(schema, k, env);
            });
        }
        return out;
    }

    /**
     * A preset's values as Apply and Import take them on a watch (the header): as the settings hold
     * them, each graph's values it leaves out at the watch's default (graph-style-forms.js fullItem:
     * on the watch it was saved on, the graphs as they were stored) and the graphs as their JSON text
     * (saved-presets.js settingsValues); and as this app holds the look
     * (settings/domain/migrations/saved-presets.js migrate): a colour re-tuned since the preset was
     * saved is the new one.
     * @param {Object} schema The schema.
     * @param {{version: string, values: Object}} preset The preset, its values as a preset holds them
     *   (holdValues).
     * @param {Object} env The watch's env.
     * @returns {Object} key -> value (a copy: the preset's stay as they were)
     */
    function givenValues(schema, preset, env) {
        var out = Object.assign({}, preset.values);
        if (graphsObject(out)) {
            out[GRAPHS_KEY] = forms.fullItem(out[GRAPHS_KEY], function (k) {
                return settingDefault(schema, k, env);
            });
        }
        return migrations.migrate({ version: preset.version, values: presets.settingsValues(out) });
    }

    /**
     * Whether a setting takes a value: one of its rows does (config-ui accepts-value.js).
     * @param {Object} schema The schema. @param {string} k The setting. @param {*} v The value.
     * @param {Object} state The settings it lands in. @param {Object} env The watch's env.
     * @returns {boolean}
     */
    function fits(schema, k, v, state, env) {
        var rows = lookItems(schema)[k];
        return Boolean(rows) && rows.some(function (row) { return acceptsValue(row.item, v, state, env); });
    }

    /**
     * Whether fits' answer for a setting may follow the other settings: one of its rows takes its
     * choices or its bounds from them (accepts-value.js readsSettings).
     * @param {Object} schema The settings page's schema. @param {string} k The setting.
     * @returns {boolean}
     */
    function fitFollows(schema, k) {
        var rows = lookItems(schema)[k];
        return Boolean(rows) && rows.some(function (row) { return readsSettings(row.item); });
    }

    /**
     * The values a preset of these settings holds (the header): each setting of lookKeys that is
     * off its default, as a preset holds values (holdValues).
     * @param {Object} schema The settings page's schema.
     * @param {Object} stored The settings as Save stores them (PConf.hooks.runNormalize).
     * @param {Object} env The watch's env.
     * @returns {Object} key -> value
     */
    function snapshot(schema, stored, env) {
        var out = {};
        lookKeys(schema, env).forEach(function (k) {
            var v = stored[k];
            if (v === undefined || v === null || v === settingDefault(schema, k, env)) { return; }
            out[k] = v;
        });
        return holdValues(schema, out, env);
    }

    /**
     * A new preset of the settings now (snapshot), saved on this watch by this app.
     * @param {Object} schema The schema. @param {Object} stored The settings as Save stores them.
     * @param {Object} env The watch's env. @param {string} name Its name.
     * @param {?string} version The app's version (userData.appVersion).
     * @returns {Object} The preset (saved-presets.js cleanPreset).
     */
    function makePreset(schema, stored, env, name, version) {
        return presets.cleanPreset({ name: name, watch: env.platform || '', version: version || '',
            build: env.buildProfile || '', values: snapshot(schema, stored, env) });
    }

    /**
     * A list of presets as the page holds them: each preset's values held as a preset holds them on
     * its own watch (holdValues), as New preset and Import make one. A list stored before held
     * each graph whole: its presets then cost the list's room, and their Copy's text, what New
     * preset's do.
     * @param {Object} schema The schema.
     * @param {Array<Object>} list The presets (saved-presets.js cleanList).
     * @param {Object} env This watch's env.
     * @returns {Array<Object>} The list, each preset a copy.
     */
    function holdList(schema, list, env) {
        return list.map(function (preset) {
            return Object.assign({}, preset, { values: holdValues(schema, preset.values, sourceEnv(preset, env)) });
        });
    }

    /**
     * A preset from a text as the page keeps it (fromText): of its values only those of settings a
     * preset holds on its watch, each fitting its row there; it is untrusted.
     * @param {Object} schema The schema. @param {*} text The text.
     * @param {Object} env This watch's env.
     * @returns {{preset: ?Object, error: string}} As saved-presets.js fromText.
     */
    function fromText(schema, text, env) {
        var read = presets.fromText(text);
        var preset = read.preset, from, keys, given, state, values = {};
        if (!preset) { return read; }
        from = sourceEnv(preset, env);
        keys = lookOf(schema, from).set;
        given = givenValues(schema, preset, from);
        // The settings as the preset's watch would hold them: a row's choices may follow another
        // setting the preset sets.
        state = engine().hydrate(schema, given, from);
        Object.keys(given).forEach(function (k) {
            var v = given[k];
            if (has(keys, k) && fits(schema, k, v, state, from)) { values[k] = v; }
        });
        preset.values = holdValues(schema, values, from);
        return { preset: preset, error: '' };
    }

    /**
     * Whether two presets apply the same: the same values (a preset's values are never changed in
     * place: an edited preset is a new one), saved on the same watch by the same app. A renamed
     * preset is the same. What a cache of a preset keeps its answer for (planParts, and the page's).
     * @param {{values: Object, watch: string, version: string}} a A preset, or a cache's entry of one.
     * @param {{values: Object, watch: string, version: string}} b Another.
     * @returns {boolean}
     */
    function samePreset(a, b) {
        return a.values === b.values && a.watch === b.watch && a.version === b.version;
    }

    /**
     * The plans planParts keeps beside those of the presets a page shows (keepPlans): room for those an
     * edit replaced (a deleted preset's, an imported one's).
     */
    var PARTS_SPARE = 8;
    /** How many presets' plans planParts keeps: the list's at its longest, and keepPlans' count. */
    var partsKept = presets.MAX_PRESETS + PARTS_SPARE;
    var partsCache = [];

    /**
     * Keep the plans of every preset a page shows (planParts), each asked for again at every change of
     * the settings (saved-presets-on.js): the list's at its longest (MAX_PRESETS), the app's presets,
     * as many as the phone handed over, and PARTS_SPARE. A cache that holds fewer than a pass asks for
     * would work every plan out anew at each pass.
     * @param {number} appCount How many of the app's presets the page shows (Discover presets).
     * @returns {void}
     */
    function keepPlans(appCount) {
        partsKept = presets.MAX_PRESETS + appCount + PARTS_SPARE;
    }

    /**
     * What Apply of a preset writes on a watch, whatever the settings it lands on (applyPlan): the
     * settings both watches have, the preset's values as this watch's settings hold them, and this
     * watch's default of each setting the preset holds no value for. Worked out once a preset, a
     * watch and a schema (samePreset), so the page can ask often which preset its settings are
     * (saved-presets-on.js).
     * @param {Object} schema The settings page's schema.
     * @param {{watch: string, version: string, values: Object}} preset The preset.
     * @param {Object} env This watch's env.
     * @returns {{keys: string[], given: Object, defaults: Object, own: string[], rest: string[],
     *   over: Object, gone: string[]}} The settings Apply writes, in the schema's order; the preset's
     *   values (key -> value); the default each of the others takes (key -> value, undefined for a
     *   setting Apply takes out); the settings of each, in the same order (own: the preset's, rest:
     *   the others); and what Apply lays over the settings before it asks whether each value fits
     *   (over: key -> value, in the same order) and the settings it takes out (gone). Shared: read
     *   them, never change them.
     */
    function planParts(schema, preset, env) {
        return kept(partsCache, partsKept, function (hit) {
            return hit.schema === schema && hit.env === env && samePreset(hit, preset);
        }, function () {
            var theirs = lookOf(schema, sourceEnv(preset, env)).set, defaults = {};
            var keys = lookKeys(schema, env).filter(function (k) { return has(theirs, k); });
            var given = givenValues(schema, preset, env), own = [], rest = [], over = {}, gone = [];
            keys.forEach(function (k) {
                if (has(given, k)) {
                    own.push(k);
                    over[k] = given[k];
                    return;
                }
                rest.push(k);
                defaults[k] = settingDefault(schema, k, env);
                if (defaults[k] === undefined) { gone.push(k); } else { over[k] = defaults[k]; }
            });
            return { schema: schema, env: env, values: preset.values, watch: preset.watch, version: preset.version,
                parts: { keys: keys, given: given, defaults: defaults, own: own, rest: rest, over: over, gone: gone } };
        }).parts;
    }

    /**
     * What Apply makes of the settings (the header): the settings both the preset's watch and this
     * one have each take the preset's value where it fits, or this watch's default where the
     * preset holds none; every other setting stays. The preset's values are taken as the
     * settings hold them on this watch and as this app holds the look (givenValues): a colour
     * re-tuned since the preset was saved is the new one.
     * @param {Object} schema The settings page's schema.
     * @param {Object} stored The settings as Save stores them.
     * @param {{watch: string, version: string, values: Object}} preset The preset.
     * @param {Object} env This watch's env.
     * @returns {{next: Object, set: string[], skipped: string[]}} The settings after (a copy), the
     *   settings Apply wrote, and the preset's values that didn't fit and were left as they were.
     */
    function applyPlan(schema, stored, preset, env) {
        var parts = planParts(schema, preset, env), given = parts.given;
        var next = placed(stored, parts), set = [], skipped = [];
        // A value's row is asked once every value is in place: a row's choices may follow another
        // setting the preset sets.
        parts.keys.forEach(function (k) {
            if (!has(given, k)) { set.push(k); return; }
            if (fits(schema, k, next[k], next, env)) { set.push(k); return; }
            skipped.push(k);
            putBack(next, stored, k);
        });
        return { next: next, set: set, skipped: skipped };
    }

    /**
     * The settings with every value of a plan in place, before any is asked whether it fits
     * (applyPlan): the preset's values, and the defaults of the settings it holds none of.
     * @param {Object} stored The settings as Save stores them.
     * @param {{over: Object, gone: string[]}} parts planParts'.
     * @returns {Object} A copy.
     */
    function placed(stored, parts) {
        var next = Object.assign({}, stored, parts.over), i;
        for (i = 0; i < parts.gone.length; i++) { delete next[parts.gone[i]]; }
        return next;
    }

    /**
     * Put a setting back as it was stored, where a preset's value for it doesn't fit (applyPlan).
     * @param {Object} next The settings being worked out (changed in place).
     * @param {Object} stored The settings as Save stores them. @param {string} k The setting.
     * @returns {void}
     */
    function putBack(next, stored, k) {
        if (has(stored, k)) { next[k] = stored[k]; } else { delete next[k]; }
    }

    /**
     * What an Apply of a preset would change of the settings (applyPlan), looked at no further than
     * the first change that ends the look (saved-presets-on.js presetIsOn): each setting whose value
     * after would be another than the stored one, in applyPlan's order, those it puts back to their
     * default first, then the preset's values as applyPlan takes them (fits). A value equal to the
     * stored one is taken as it is, unasked: one that didn't fit would be put back to that same value.
     * @param {Object} schema The settings page's schema.
     * @param {Object} stored The settings as Save stores them.
     * @param {{watch: string, version: string, values: Object}} preset The preset.
     * @param {Object} env This watch's env.
     * @param {function(string): boolean} ends Whether a change of a setting ends the look.
     * @returns {string} 'none' when the Apply would change no setting, 'ends' at the first change
     *   `ends` says so of, else 'some'.
     */
    function applyChanges(schema, stored, preset, env, ends) {
        var parts = planParts(schema, preset, env), given = parts.given;
        // The settings as applyPlan works them out, laid out only for a row whose answer follows
        // them (fitFollows): till then, the settings put back so far (back).
        var next = null, back = [], some = false, i, k;
        for (i = 0; i < parts.rest.length; i++) {
            k = parts.rest[i];
            if (stored[k] === parts.defaults[k]) { continue; }
            if (ends(k)) { return 'ends'; }
            some = true;
        }
        for (i = 0; i < parts.own.length; i++) {
            k = parts.own[i];
            if (given[k] === stored[k]) { continue; }
            if (!next && fitFollows(schema, k)) {
                next = placed(stored, parts);
                back.forEach(function (b) { putBack(next, stored, b); });
            }
            if (!fits(schema, k, given[k], next || stored, env)) {
                if (next) { putBack(next, stored, k); } else { back.push(k); }
            } else if (ends(k)) {
                return 'ends';
            } else {
                some = true;
            }
        }
        return some ? 'some' : 'none';
    }

    var api = {
        lookKeys: lookKeys,
        holdValues: holdValues,
        givenValues: givenValues,
        snapshot: snapshot,
        makePreset: makePreset,
        holdList: holdList,
        fromText: fromText,
        samePreset: samePreset,
        PARTS_SPARE: PARTS_SPARE,
        keepPlans: keepPlans,
        planParts: planParts,
        applyPlan: applyPlan,
        applyChanges: applyChanges
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsLook = api;
    }
})();
