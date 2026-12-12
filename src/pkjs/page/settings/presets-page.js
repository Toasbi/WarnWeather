// src/pkjs/page/settings/presets-page.js — config UI (phone webview) + Node-testable. ES5.
//
// Presets (CONTEXT.md, Saved preset): the Watchface tab's Presets card, under the Screens card
// while the watch stays pinned above it. Save as preset keeps how the watch looks under a name;
// each preset's Apply puts that look back on the page, its Copy hands its text to the clipboard
// (settings/domain/presets.js toText) and shows it in a box to select; Import preset adds one
// from a text. Nothing reaches the watch until Save, and Back discards it all, as any change.
//
// WHAT A PRESET HOLDS (lookKeys, the one place that says it): the settings of the rows on the
// Watchface, Status bars and Graphs tabs, and of the dialog of each bar's On demand items
// (Alerts, odLists), as each watch has them: the screens and their order, Daily summary, the
// graphs, the status bars and their slots, the theme and colors, Bold values, the fonts, and the
// radar's and the rain bars' looks. Left out:
//  - every private setting (settings/domain/private-settings.js HIDDEN_KEYS: the API keys, the
//    location and saved places, a Plugin value slot's values, text, instance and label, the
//    plugins' Updates, each countdown's text card, the presets themselves);
//  - what isn't the look (NOT_LOOK): the warnings' and tips' answers, which ride a Save once;
//    the holidays' Country and Region, which say where the user lives; Vibrate on bluetooth
//    disconnect; and the radar's source (radarEnabled, radarProvider), a data source;
//  - every page-only row (uiOnly) and text.
// The rest of the page (units, data sources, location, alerts that aren't a bar's) never changes
// with a preset. A watch has a setting when the rows that show it can show on it
// (watchHas: their tab's, pane's, section's and own gates, the env facts read as the page reads
// them and a setting's value as maybe), and layoutPreset on every watch (EVERY_WATCH).
//
// A PRESET'S VALUES are the settings it holds that were off their default when it was saved
// (snapshot), as the page holds them (colors '#RRGGBB'). Apply (applyPlan) goes through the
// settings both its watch and this one have: one the preset holds takes its value where the value
// fits the row (fits: its kind, its choices, its range), and one it doesn't hold goes back to this
// watch's default, since the preset left it out for being at its default. A setting only one of
// the two watches has keeps its value, and so does every setting outside the look. Import
// (fromText) keeps of a text only the values that fit, as untrusted.
//
// The list rides the hidden setting presets (private-settings.js PRESETS_KEY): '' while
// untouched, the list as the page edited it after (copy on write, so Revert puts it back); the
// phone takes it out of the settings on Save and stores it (settings/adapter/presets-store.js),
// and hands it back as userData.presets. On the page the list is that setting's, or else
// userData's, or with none stored (userData.presets null: a new install, or one that never saved
// its list) the app's presets (settings/domain/app-presets.js startList), which are presets like
// any other from then on, shown with no label of their own.
//
// RESTORE, the link at the card's top (the section's labelAction), puts back each of the app's
// presets the list lacks by id (app-presets.js restore): one renamed is still there. It shows
// while one is missing (the when resolver presetsToRestore). Where the list has no room for one
// (MAX_PRESETS, or ROOM), it stays missing and the card says so, naming it: Restore puts back
// the ones that fit, in the app's order. Like every change on the card, it reaches the phone
// with Save, and Back discards it.
//
// The card shows on every build and every watch (schema-gates.js PRESETS_WHEN is null).
/* global INJECTED_USERDATA */
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var presets = node ? require('../../settings/domain/presets.js') : window.Presets;
    var appPresets = node ? require('../../settings/domain/app-presets.js') : window.AppPresets;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var walk = node ? require('../../config-ui/lib/schema-walk.js') : PConf.schemaWalk;
    var showWhen = node ? require('../../config-ui/lib/show-when.js') : PConf.showWhen;
    var platform = node ? require('../../config-ui/lib/platform.js') : PConf.platform;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var esc = html.esc;

    var PRESETS_KEY = privateSettings.PRESETS_KEY;
    /** The tabs whose rows' settings a preset holds: Watchface, Status bars and Graphs. */
    var LOOK_TABS = ['watchface', 'watch', 'graphs'];
    /** The dialogs elsewhere whose settings it holds: each bar's On demand items (Alerts). */
    var LOOK_SHEETS = ['odLists'];
    /**
     * Settings on those tabs that aren't the look (the header): answers that ride one Save, where
     * the user lives, a buzz, and the radar's data source.
     */
    var NOT_LOOK = ['warningsAck', 'featureTipsAck', 'holidayCountry', 'holidayRegion', 'vibe',
        'radarEnabled', 'radarProvider'];
    /**
     * Settings every watch has, whatever rows show them: the layout, which only aplite's Layout
     * card shows, but every watch's screens are built from (view-cycle.js resolveViewCycle).
     */
    var EVERY_WATCH = ['layoutPreset'];
    /** The watches' names, as a preset's row says where it was saved. */
    var WATCH_NAMES = { aplite: 'Pebble Classic', basalt: 'Pebble Time', chalk: 'Pebble Time Round',
        diorite: 'Pebble 2', emery: 'Pebble Time 2', flint: 'Pebble 2 Duo' };
    /** The longest text a text row keeps, where it names none. */
    var TEXT_ROW_MAX = 64;

    var LEAD = 'A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
        + 'It leaves out your location, data sources, and API keys.';
    var ERRORS = {
        empty: 'There\'s no text to add. Paste the text of a preset, and then tap Add.',
        unreadable: 'WarnWeather couldn\'t read this preset. Copy the whole text of the preset, '
            + 'including its first line, and paste it again.',
        newer: 'This preset is from a newer version of WarnWeather. To add it, update WarnWeather, '
            + 'and then try again.',
        full: 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To add another, '
            + 'delete one first.',
        room: 'There\'s no room for this preset. To make room, delete a preset first.'
    };
    /**
     * What the card says when Restore found no room for some of the app's presets.
     * @param {string[]} names Their names.
     * @returns {string}
     */
    function restoreError(names) {
        return 'There\'s no room to restore ' + html.andList(names) + '. To make room, delete a preset, and then tap '
            + 'Restore.';
    }
    var FULL_FOOT = 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To save or add '
        + 'another, delete one first.';
    var COPY_NOTE = 'The preset is copied. To share it, paste it where you want it. If it didn\'t copy, '
        + 'select the text in the box and copy it.';
    var IMPORT_HINT = 'Paste the text of a preset that you copied, and then tap Add.';

    /**
     * What the card shows beside the list: mode '' (just the list), 'save' (a new preset's name
     * being typed), 'rename' (preset `at`'s), 'import' (a text being pasted); the preset whose text
     * shows (copyAt, -1 for none); what's typed (name, text); the last error's code ('restore':
     * the names of the app's presets Restore found no room for, in `left`); the Undo of the last
     * Apply, Delete or Restore (toast); the engine's ready context (ctx); the list the page opened
     * on, worked out once (initial).
     */
    var UI = { ctx: null, mode: '', at: -1, copyAt: -1, name: '', text: '', error: '', left: [],
        toast: { v: null, t: null }, initial: null, listening: false };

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
     * @returns {?Object} The screens' page module (window.ScreensPage), read when needed: it
     *   loads before this one on the page.
     */
    function screensPage() {
        if (node) { return require('../layout/screens-page.js'); }
        return typeof window !== 'undefined' ? window.ScreensPage || null : null;
    }

    // ── What a preset holds ────────────────────────────────────────────────

    /**
     * Answer a gate (a showWhen predicate) for a watch alone: its env facts as the page reads
     * them (show-when.js), a setting's value or a named rule as maybe (null).
     * @param {*} pred The predicate (null for none).
     * @param {Object} env The watch's env.
     * @returns {?boolean} true or false where the watch decides it, null where a setting may.
     */
    function answer(pred, env) {
        var i, a, r;
        if (!pred) { return true; }
        if (Object.prototype.toString.call(pred) === '[object Array]') { return answer({ all: pred }, env); }
        if (pred.all) {
            r = true;
            for (i = 0; i < pred.all.length; i++) {
                a = answer(pred.all[i], env);
                if (a === false) { return false; }
                if (a === null) { r = null; }
            }
            return r;
        }
        if (pred.any) {
            r = false;
            for (i = 0; i < pred.any.length; i++) {
                a = answer(pred.any[i], env);
                if (a === true) { return true; }
                if (a === null) { r = null; }
            }
            return r;
        }
        if (has(pred, 'not')) {
            a = answer(pred.not, env);
            return a === null ? null : !a;
        }
        if (has(pred, 'env')) { return showWhen.evaluate(pred, { env: env }); }
        return null;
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
        schema.tabs.forEach(function (tab) {
            walk.sectionsOf(tab).forEach(function (sec) {
                if (LOOK_TABS.indexOf(tab.id) === -1 && LOOK_SHEETS.indexOf(sec.sheetId) === -1) { return; }
                var pane = null;
                (tab.panes || []).forEach(function (p) { if (p.id === sec.pane) { pane = p; } });
                (sec.items || []).forEach(function (it) {
                    var k = it.messageKey;
                    if (!k || it.uiOnly || it.type === 'staticText' || privateSettings.isHidden(k)
                        || NOT_LOOK.indexOf(k) !== -1) { return; }
                    if (!has(map, k)) { map[k] = []; }
                    map[k].push({ item: it, gates: [tab, pane, sec, it].filter(Boolean) });
                });
            });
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
        return row.gates.every(function (o) { return answer(showWhen.itemPredicate(o), env) !== false; });
    }

    /**
     * The settings a preset holds on a watch: every setting of lookItems a row of which the watch
     * has, and EVERY_WATCH's.
     * @param {Object} schema The settings page's schema.
     * @param {Object} env The watch's env.
     * @returns {string[]} The keys, in the schema's order.
     */
    function lookKeys(schema, env) {
        var map = lookItems(schema);
        return Object.keys(map).filter(function (k) {
            return EVERY_WATCH.indexOf(k) !== -1 || map[k].some(function (row) { return watchHas(row, env); });
        });
    }

    /**
     * The env of the watch a preset was saved on: its platform's facts (platform.js computeEnv)
     * over this phone's (whether it reads plugins, the build), or this watch's for a preset that
     * names none.
     * @param {{watch: string}} preset The preset.
     * @param {Object} env This watch's env.
     * @returns {Object}
     */
    function sourceEnv(preset, env) {
        if (!preset.watch) { return env; }
        return Object.assign({}, env, platform.computeEnv({ platform: preset.watch }));
    }

    /**
     * A setting's default on a watch, as the page holds it (engine storedDefault).
     * @param {Object} schema The schema. @param {string} k The setting. @param {Object} env The env.
     * @returns {*} The default, undefined for none.
     */
    function defaultOf(schema, k, env) {
        return engine().storedDefault(lookItems(schema)[k][0].item, env);
    }

    /**
     * Whether two values are of one kind (a string, a number or a boolean), for a setting whose
     * row says nothing more about its values; with no default, any of the three.
     * @param {*} v The value. @param {*} d The default.
     * @returns {boolean}
     */
    function sameKind(v, d) {
        var kinds = ['string', 'number', 'boolean'];
        if (kinds.indexOf(typeof v) === -1) { return false; }
        return d === undefined || d === null || typeof v === typeof d;
    }

    /**
     * Whether a range row takes a value: '' (its own default's "none"), a number, or "lo-hi",
     * inside the row's bounds where it names them.
     * @param {Object} item The row. @param {*} v The value.
     * @returns {boolean}
     */
    function rangeFits(item, v) {
        var s = typeof v === 'number' ? String(v) : v;
        var m = typeof s === 'string' ? /^(-?\d+)(?:-(-?\d+))?$/.exec(s) : null;
        var min = Number(item.min), max = Number(item.max);
        var lo, hi;
        if (s === '') { return true; }
        if (!m) { return false; }
        lo = parseInt(m[1], 10);
        hi = m[2] === undefined ? lo : parseInt(m[2], 10);
        if (hi < lo) { return false; }
        if (!isNaN(min) && item.min !== undefined && lo < min) { return false; }
        if (!isNaN(max) && item.max !== undefined && hi > max) { return false; }
        return true;
    }

    /**
     * Whether a row takes a value: its default always, else by its kind (a toggle a boolean, a
     * color one of the watch's 64, an RGB "r,g,b", a range rangeFits, a date "YYYY-MM-DD", a
     * text a short string), one of its choices for a row of choices (or a value it keeps
     * without offering it: dormantValues), else a value of its default's kind (sameKind).
     * @param {Object} item The row.
     * @param {*} v The value.
     * @param {Object} state The settings the value lands in (a row's choices may follow them).
     * @param {Object} env The watch's env.
     * @returns {boolean}
     */
    function fitsItem(item, v, state, env) {
        var d = engine().storedDefault(item, env);
        var options, rgb;
        if (v === d) { return true; }
        switch (item.type) {
            case 'toggle':
                return typeof v === 'boolean';
            case 'color':
                return typeof v === 'string' && /^#(00|55|AA|FF){3}$/.test(v);
            case 'rgb':
                rgb = typeof v === 'string' ? /^(\d{1,3}),(\d{1,3}),(\d{1,3})$/.exec(v) : null;
                return Boolean(rgb) && [rgb[1], rgb[2], rgb[3]].every(function (c) { return parseInt(c, 10) <= 255; });
            case 'range':
                return rangeFits(item, v);
            case 'date':
                return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
            case 'text':
                return typeof v === 'string' && v.length <= (Number(item.maxlength) || TEXT_ROW_MAX);
            case 'hidden':
                return sameKind(v, d);
            default:
                options = (item.options || item.optionsFrom) ? engine().resolveOptionsFrom(item, state, env) : null;
                if (options && options.length) {
                    return options.some(function (o) { return o[1] === v && !(o[2] && o[2].groupHeader); })
                        || (item.dormantValues || []).indexOf(v) !== -1;
                }
                return sameKind(v, d);
        }
    }

    /**
     * Whether a setting takes a value: one of its rows does (fitsItem).
     * @param {Object} schema The schema. @param {string} k The setting. @param {*} v The value.
     * @param {Object} state The settings it lands in. @param {Object} env The watch's env.
     * @returns {boolean}
     */
    function fits(schema, k, v, state, env) {
        var rows = lookItems(schema)[k];
        return Boolean(rows) && rows.some(function (row) { return fitsItem(row.item, v, state, env); });
    }

    /**
     * The values a preset of these settings holds (the header): each setting of lookKeys that is
     * off its default, as a preset keeps values (presets.js cleanValues).
     * @param {Object} schema The settings page's schema.
     * @param {Object} stored The settings as Save stores them (PConf.hooks.runNormalize).
     * @param {Object} env The watch's env.
     * @returns {Object} key -> value
     */
    function snapshot(schema, stored, env) {
        var out = {};
        lookKeys(schema, env).forEach(function (k) {
            var v = stored[k];
            if (v === undefined || v === null || v === defaultOf(schema, k, env)) { return; }
            out[k] = v;
        });
        return presets.cleanValues(out);
    }

    /**
     * A new preset of the settings now (snapshot), saved on this watch by this app.
     * @param {Object} schema The schema. @param {Object} stored The settings as Save stores them.
     * @param {Object} env The watch's env. @param {string} name Its name.
     * @param {?string} version The app's version (userData.appVersion).
     * @returns {Object} The preset (presets.js cleanPreset).
     */
    function makePreset(schema, stored, env, name, version) {
        return presets.cleanPreset({ name: name, watch: env.platform || '', version: version || '',
            build: env.buildProfile || '', values: snapshot(schema, stored, env) });
    }

    /**
     * A preset from a text as the page keeps it (fromText): of its values only those of settings a
     * preset holds on its watch, each fitting its row there; it is untrusted.
     * @param {Object} schema The schema. @param {*} text The text.
     * @param {Object} env This watch's env.
     * @returns {{preset: ?Object, error: string}} As presets.js fromText.
     */
    function fromText(schema, text, env) {
        var read = presets.fromText(text);
        var preset = read.preset, from, keys, state, values = {};
        if (!preset) { return read; }
        from = sourceEnv(preset, env);
        keys = lookKeys(schema, from);
        // The settings as the preset's watch would hold them: a row's choices may follow another
        // setting the preset sets.
        state = engine().hydrate(schema, preset.values, from);
        Object.keys(preset.values).forEach(function (k) {
            var v = preset.values[k];
            if (keys.indexOf(k) !== -1 && fits(schema, k, v, state, from)) { values[k] = v; }
        });
        preset.values = values;
        return { preset: preset, error: '' };
    }

    /**
     * What Apply makes of the settings (the header): the settings both the preset's watch and this
     * one have each take the preset's value where it fits, or this watch's default where the
     * preset holds none; every other setting stays.
     * @param {Object} schema The settings page's schema.
     * @param {Object} stored The settings as Save stores them.
     * @param {{watch: string, values: Object}} preset The preset.
     * @param {Object} env This watch's env.
     * @returns {{next: Object, set: string[], skipped: string[]}} The settings after (a copy), the
     *   settings Apply wrote, and the preset's values that didn't fit and were left as they were.
     */
    function applyPlan(schema, stored, preset, env) {
        var theirs = lookKeys(schema, sourceEnv(preset, env));
        var keys = lookKeys(schema, env).filter(function (k) { return theirs.indexOf(k) !== -1; });
        var next = Object.assign({}, stored), set = [], skipped = [];
        keys.forEach(function (k) {
            var d;
            if (has(preset.values, k)) {
                next[k] = preset.values[k];
            } else {
                d = defaultOf(schema, k, env);
                if (d === undefined) { delete next[k]; } else { next[k] = d; }
            }
        });
        // A value's row is asked once every value is in place: a row's choices may follow another
        // setting the preset sets.
        keys.forEach(function (k) {
            if (!has(preset.values, k)) { set.push(k); return; }
            if (fits(schema, k, next[k], next, env)) { set.push(k); return; }
            skipped.push(k);
            if (has(stored, k)) { next[k] = stored[k]; } else { delete next[k]; }
        });
        return { next: next, set: set, skipped: skipped };
    }

    // ── The list ───────────────────────────────────────────────────────────

    /**
     * @param {*} v A value.
     * @returns {boolean} Whether it is an array.
     */
    function isArray(v) {
        return Object.prototype.toString.call(v) === '[object Array]';
    }

    /**
     * @returns {?Object} The page's userData (INJECTED_USERDATA, a page global set before the
     *   scripts run), read when needed: the when resolver below has no other way to it.
     */
    function pageUserData() {
        return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || null;
    }

    /**
     * The presets the page shows: the list as edited (the presets setting), else the list the
     * page opened on: userData's (the stored list, [] for an emptied one), or with none stored the
     * app's presets (app-presets.js startList).
     * @param {Object} S Settings. @param {?Object} userData Page userData.
     * @returns {Array<Object>}
     */
    function listOf(S, userData) {
        var stored;
        if (S && isArray(S[PRESETS_KEY])) { return S[PRESETS_KEY]; }
        if (!UI.initial) {
            stored = (userData || pageUserData() || {}).presets;
            UI.initial = isArray(stored) ? presets.cleanList(stored) : appPresets.startList();
        }
        return UI.initial;
    }

    /**
     * Whether the card's Restore has something to put back: one of the app's presets the list
     * lacks (the when resolver presetsToRestore, the section's labelAction gate).
     * @param {Object} S The settings (the showWhen context).
     * @returns {boolean}
     */
    function toRestore(S) {
        return appPresets.missing(listOf(S, null)).length > 0;
    }

    /**
     * The line under a preset's name: the watch it was saved on, and its screens where it holds
     * the screens' own layout (custom; a built-in layout's flicks follow other settings).
     * @param {Object} preset The preset.
     * @returns {string}
     */
    function lineOf(preset) {
        var watch = WATCH_NAMES[preset.watch] || preset.watch || '';
        var n = parseInt(preset.values.viewCount, 10) || 1;
        var screens = preset.values.layoutPreset === 'custom' && preset.watch !== 'aplite'
            ? n + (n === 1 ? ' screen' : ' screens') : '';
        return [watch, screens].filter(Boolean).join(' · ');
    }

    // ── The card ───────────────────────────────────────────────────────────

    /**
     * An error under what it is about.
     * @param {string} code The error's code (ERRORS).
     * @returns {string} HTML, '' for none.
     */
    function errorHtml(code) {
        var text = code === 'restore' ? restoreError(UI.left) : ERRORS[code];
        return code && text ? '<div class="pr-err" role="alert">' + esc(text) + '</div>' : '';
    }

    /**
     * The name field of a new preset or of one being renamed: the field, OK and Cancel.
     * @param {string} label What the field is for (said to a screen reader).
     * @param {string} placeholder What it says empty.
     * @returns {string} HTML
     */
    function nameForm(label, placeholder) {
        return '<div class="pr-form"><div class="pr-name">' + kit.renameField({
            at: { 'data-preset-field': 'name' },
            okAt: { 'data-action': 'presetNameOk' },
            label: label, maxlength: presets.NAME_MAX, placeholder: placeholder, value: UI.name
        }) + '</div><button type="button" class="txt-act-btn pr-cancel" data-action="presetCancel">Cancel</button>'
            + errorHtml(UI.mode === 'save' ? UI.error : '') + '</div>';
    }

    /**
     * One preset's row: its name (or its name field while renamed) and the line under it, its
     * pencil and ×, then Apply and Copy, and its text while Copy shows it.
     * @param {Object} preset The preset. @param {number} i Its place.
     * @returns {string} HTML
     */
    function rowHtml(preset, i) {
        var head = UI.mode === 'rename' && UI.at === i
            ? nameForm('Rename ' + preset.name, preset.name)
            : '<div class="pr-head"><span class="pr-txt"><span class="ui-n">' + esc(preset.name) + '</span>'
                + '<span class="ui-d">' + esc(lineOf(preset)) + '</span></span>'
                + kit.penButton(preset.name, { 'data-action': 'presetRename', 'data-action-arg': i })
                + kit.xButton({ 'data-action': 'presetDelete', 'data-action-arg': i, 'aria-label': 'Delete ' + preset.name })
                + '</div>';
        var box = UI.copyAt === i
            ? '<div class="pr-copy"><textarea class="pr-box" readonly rows="6" aria-label="Text of ' + esc(preset.name)
                + '">' + esc(presets.toText(preset)) + '</textarea><div class="ui-d">' + esc(COPY_NOTE) + '</div>'
                + '<button type="button" class="txt-act-btn" data-action="presetCopyClose">Close</button></div>'
            : '';
        return '<div class="ui-row pr-row" role="listitem">' + head
            + '<div class="ui-chips pr-acts">'
            + kit.chip('Apply', { 'data-action': 'presetApply', 'data-action-arg': i, 'aria-label': 'Apply ' + preset.name })
            + kit.chip('Copy', { 'data-action': 'presetCopy', 'data-action-arg': i, 'aria-label': 'Copy ' + preset.name })
            + '</div>' + box + '</div>';
    }

    /**
     * The Presets card (block 'presetsCard'): what a preset saves, a row per preset, Save as preset
     * with how many there are (its name field while it is named), Import preset (its box while a
     * text is pasted), or why neither can add one, and the Undo of the last Apply or Delete.
     * @param {Object} S Settings. @param {?Object} env Platform env. @param {?Object} userData userData.
     * @returns {string} HTML
     */
    function card(S, env, userData) {
        if (!S) { return ''; }
        ensureStyle();
        var list = listOf(S, userData);
        var h = '<div class="pr-lead">' + esc(LEAD) + '</div>';
        // What Restore (the card's head) couldn't put back, under the lead and in line with it.
        if (!UI.mode && UI.error) { h += '<div class="pr-note">' + errorHtml(UI.error) + '</div>'; }
        if (list.length) {
            h += '<div role="list" aria-label="Presets">' + list.map(rowHtml).join('') + '</div>';
        }
        if (UI.toast.v) { h += kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }); }
        if (list.length >= presets.MAX_PRESETS) {
            h += '<div class="ui-row ui-foot">' + esc(FULL_FOOT) + '</div>';
        } else if (UI.mode === 'save') {
            h += '<div class="ui-row pr-row">' + nameForm('Preset name', presets.nextName(list)) + '</div>';
        } else {
            h += kit.newRow('Save as preset', list.length + ' of ' + presets.MAX_PRESETS + ' presets',
                { 'data-action': 'presetSave' });
        }
        if (UI.mode === 'import') {
            h += '<div class="ui-row pr-row"><label class="ui-n" for="pr-import">Preset text</label>'
                + '<div class="ui-d">' + esc(IMPORT_HINT) + '</div>'
                + '<textarea id="pr-import" class="pr-box" rows="6" data-preset-field="text" autocomplete="off" '
                + 'spellcheck="false" placeholder="WarnWeather preset, format ' + presets.FORMAT + ' …">' + esc(UI.text)
                + '</textarea>' + errorHtml(UI.error)
                + '<div class="pr-btns"><button type="button" class="txt-act-btn pr-add" data-action="presetImportAdd">Add'
                + '</button><button type="button" class="txt-act-btn" data-action="presetCancel">Cancel</button></div></div>';
        } else if (list.length < presets.MAX_PRESETS) {
            h += kit.newRow('Import preset', '', { 'data-action': 'presetImport' });
        }
        return '<div class="ui-list pr-list">' + h + '</div>';
    }

    var CSS = '.pr-lead{padding:2px 16px 12px;font-size:12.5px;line-height:1.45;color:var(--hint)}'
        + '.pr-row{padding:12px 16px}'
        // Flex boxes are spaced with margins: gap in a flex box is lost on WebViews before Chrome 84
        // and iOS 14.5 (test/repo/config-css-compat.test.js).
        + '.pr-head{display:flex;align-items:center}'
        + '.pr-head>*+*{margin-left:4px}'
        + '.pr-txt{flex:1 1 auto;min-width:0;display:grid;gap:3px}'
        + '.pr-head .ui-x{margin-right:-10px}'
        + '.pr-acts{margin-top:8px}'
        + '.pr-copy{margin-top:10px;display:grid;gap:8px}'
        + '.pr-box{box-sizing:border-box;width:100%;min-height:96px;padding:8px 10px;border:1px solid var(--line-strong);'
        + 'border-radius:10px;background:var(--bg);color:var(--lbl);font:500 12px/1.4 ui-monospace,Menlo,monospace;resize:vertical}'
        + '.pr-row .pr-box{margin-top:8px}'
        + '.pr-form{display:grid;gap:8px}'
        + '.pr-name{display:flex;align-items:center}'
        + '.pr-name>*+*{margin-left:8px}'
        + '.pr-cancel{justify-self:start}'
        + '.pr-btns{display:flex;margin-top:10px}'
        + '.pr-btns>*+*{margin-left:8px}'
        + '.pr-err{margin-top:8px;border-left:3px solid var(--link);padding:6px 10px;font-size:12.5px;line-height:1.45;color:var(--lbl)}'
        + '.pr-note{padding:0 16px 12px}'
        + '.pr-note .pr-err{margin-top:0}'
        + '.pr-row .txt-act-btn{padding:6px 14px;font-size:13px}';
    /** Inject the card's styles once (the webview). @returns {void} */
    function ensureStyle() {
        if (typeof document === 'undefined' || !document.getElementById || document.getElementById('pr-style')) { return; }
        var el = document.createElement('style');
        el.id = 'pr-style';
        el.textContent = CSS;
        document.head.appendChild(el);
    }

    // ── The card's taps ────────────────────────────────────────────────────

    /** @returns {void} Draw the page again, after a timer's change. */
    function repaint() {
        if (UI.ctx) { UI.ctx.render(); }
    }

    /**
     * Show what a tap did, with an Undo for as long as it shows.
     * @param {string} text What happened. @param {function(): void} undo Puts it back.
     * @returns {void}
     */
    function toast(text, undo) {
        kit.flash(UI.toast, { text: text, undo: undo }, 8000, repaint);
    }

    /** Close the name field and the import box, and forget the last error. @returns {void} */
    function closeForms() {
        UI.mode = '';
        UI.at = -1;
        UI.error = '';
        UI.left = [];
    }

    /**
     * Store an edited list (copy on write: the setting takes a new array each time).
     * @param {Object} S Settings. @param {Array<Object>} list The list.
     * @returns {void}
     */
    function writeList(S, list) {
        S[PRESETS_KEY] = list.slice();
    }

    /**
     * Put a state's settings back (the Undo of an Apply): S becomes the copy.
     * @param {Object} S Settings. @param {Object} copy What they were.
     * @returns {void}
     */
    function restore(S, copy) {
        Object.keys(S).forEach(function (k) { if (!has(copy, k)) { delete S[k]; } });
        Object.keys(copy).forEach(function (k) { S[k] = copy[k]; });
    }

    /**
     * Apply a preset to the page's settings (applyPlan), then work out again what the page keeps
     * beside them: the page-only rows read off the settings (engine hydrate's initFrom), the modes
     * the screens need (screens-page.js applyModes), and what page modules hold for a later tap
     * (the onRevert hooks: the Undo of a deleted screen would write the screens back over it).
     * @param {Object} S Settings (changed in place).
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {{set: string[], skipped: string[]}} As applyPlan.
     */
    function applyToPage(S, preset, env, schema) {
        var stored = PConf.hooks.runNormalize(S, env);
        var plan = applyPlan(schema, stored, preset, env);
        var fresh = engine().hydrate(schema, plan.next, env);
        walk.eachItem(schema, function (it) {
            if (it.uiOnly && it.initFrom && it.messageKey) { plan.next[it.messageKey] = fresh[it.messageKey]; }
        });
        restore(S, plan.next);
        var sp = screensPage();
        if (sp && sp.hasScreens(env)) { sp.applyModes(S, env); }
        PConf.hooks.runRevert({ S: S, env: env });
        return { set: plan.set, skipped: plan.skipped };
    }

    /**
     * @param {*} arg A row's action argument.
     * @param {Array<Object>} list The presets.
     * @returns {number} The preset's place, -1 for none.
     */
    function indexOf(arg, list) {
        var i = parseInt(arg, 10);
        return i >= 0 && i < list.length ? i : -1;
    }

    var ACTIONS = {
        /** Save as preset: its name field, on the next free "Preset <n>". */
        presetSave: function (arg, S) {
            closeForms();
            UI.mode = 'save';
            UI.name = presets.nextName(listOf(S, UI.ctx && UI.ctx.USERDATA));
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** OK in the name field: save the new preset, or rename one. */
        presetNameOk: function (arg, S, env) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), name = presets.cleanName(UI.name), preset, why, next;
            if (UI.mode === 'rename' && UI.at >= 0 && UI.at < list.length) {
                next = list.slice();
                next[UI.at] = Object.assign({}, list[UI.at],
                    { name: presets.freeName(list, name || list[UI.at].name, UI.at) });
                writeList(S, next);
                closeForms();
                return true;
            }
            if (UI.mode !== 'save' || !UI.ctx) { closeForms(); return true; }
            preset = makePreset(UI.ctx.schema, PConf.hooks.runNormalize(S, env), env,
                presets.freeName(list, name || presets.nextName(list)), UI.ctx.USERDATA && UI.ctx.USERDATA.appVersion);
            why = presets.roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            closeForms();
            return true;
        },
        /** Cancel: close the name field or the import box. */
        presetCancel: function () {
            closeForms();
            return true;
        },
        /** A row's pencil: its name field. */
        presetRename: function (arg, S) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), i = indexOf(arg, list);
            closeForms();
            if (i < 0) { return true; }
            UI.mode = 'rename';
            UI.at = i;
            UI.name = list[i].name;
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** A row's ×: the preset goes, with an Undo. */
        presetDelete: function (arg, S) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), i = indexOf(arg, list), before = S[PRESETS_KEY];
            if (i < 0) { return true; }
            closeForms();
            UI.copyAt = -1;
            writeList(S, list.slice(0, i).concat(list.slice(i + 1)));
            toast(list[i].name + ' deleted.', function () { S[PRESETS_KEY] = before; });
            return true;
        },
        /** A row's Apply: the preset's look on the page, with an Undo. */
        presetApply: function (arg, S, env) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), i = indexOf(arg, list), before;
            if (i < 0 || !UI.ctx) { return true; }
            before = Object.assign({}, S);
            closeForms();
            applyToPage(S, list[i], env, UI.ctx.schema);
            toast('Applied ' + list[i].name + '. To keep it, tap Save.', function () {
                restore(S, before);
                PConf.hooks.runRevert({ S: S, env: env });
            });
            return true;
        },
        /** A row's Copy: its text to the clipboard, and in a box to select. */
        presetCopy: function (arg, S) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), i = indexOf(arg, list);
            if (i < 0) { return true; }
            closeForms();
            UI.copyAt = i;
            if (typeof PConf.copyText === 'function') { PConf.copyText(presets.toText(list[i])); }
            return true;
        },
        /** Close under a preset's text. */
        presetCopyClose: function () {
            UI.copyAt = -1;
            return true;
        },
        /** Import preset: its box. */
        presetImport: function () {
            closeForms();
            UI.mode = 'import';
            UI.text = '';
            return { focus: ['[data-preset-field="text"]'] };
        },
        /** Add in the import box: the text's preset joins the list, or the box says why not. */
        presetImportAdd: function (arg, S, env) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), read, preset, why;
            if (!UI.ctx) { return true; }
            read = fromText(UI.ctx.schema, UI.text, env);
            if (read.error) { UI.error = read.error; return true; }
            preset = read.preset;
            preset.name = presets.freeName(list, preset.name || presets.nextName(list));
            why = presets.roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            closeForms();
            UI.text = '';
            return true;
        },
        /**
         * Restore (the card's head): the app's presets the list lacks back in it, those that fit,
         * with an Undo; the card names any that found no room.
         */
        presetRestore: function (arg, S) {
            var list = listOf(S, UI.ctx && UI.ctx.USERDATA), before = S[PRESETS_KEY], r = appPresets.restore(list);
            var names = function (ps) { return ps.map(function (p) { return p.name; }); };
            closeForms();
            UI.copyAt = -1;
            if (r.restored.length) {
                writeList(S, r.list);
                toast(html.andList(names(r.restored)) + ' restored.', function () { S[PRESETS_KEY] = before; });
            }
            if (r.left.length) {
                UI.error = 'restore';
                UI.left = names(r.left);
            }
            return true;
        },
        /** The toast's Undo. */
        presetUndo: function () {
            var v = UI.toast.v;
            kit.unflash(UI.toast);
            if (!UI.mode) { UI.error = ''; }
            if (v && v.undo) { v.undo(); }
            return true;
        }
    };

    /**
     * Keep what's typed in the card's fields (the engine's own inputs carry a setting, these
     * don't), and take Enter in the name field as OK.
     * @returns {void}
     */
    function listen() {
        if (UI.listening || typeof document === 'undefined' || !document.addEventListener) { return; }
        UI.listening = true;
        document.addEventListener('input', function (e) {
            var f = e.target && e.target.getAttribute ? e.target.getAttribute('data-preset-field') : null;
            if (f === 'name') { UI.name = e.target.value; }
            if (f === 'text') { UI.text = e.target.value; }
        }, true);
        document.addEventListener('keydown', function (e) {
            var f = e.target && e.target.getAttribute ? e.target.getAttribute('data-preset-field') : null;
            if (f !== 'name' || !(e.key === 'Enter' || e.keyCode === 13) || !UI.ctx) { return; }
            e.preventDefault();
            ACTIONS.presetNameOk(null, UI.ctx.S, UI.ctx.ENV);
            UI.ctx.render();
        }, true);
    }

    if (PConf && PConf.whenResolvers) {
        PConf.whenResolvers.register('presetsToRestore', toRestore);
    }
    if (PConf && PConf.blocks && typeof PConf.blocks.register === 'function') {
        PConf.blocks.register('presetsCard', card);
        PConf.actions = PConf.actions || {};
        Object.keys(ACTIONS).forEach(function (id) { PConf.actions[id] = ACTIONS[id]; });
        if (PConf.hooks) {
            // The list as the phone handed it over: the setting starts untouched each visit.
            PConf.hooks.onLoad(function (ctx) { ctx.set(PRESETS_KEY, ''); });
            PConf.hooks.onReady(function (ctx) { UI.ctx = ctx; listen(); });
            // Revert put every setting back (and so does an Apply, applyToPage): an Undo would
            // write back what came before it, and the forms speak of a list no longer there.
            PConf.hooks.onRevert(function () {
                kit.unflash(UI.toast);
                closeForms();
                UI.copyAt = -1;
            });
        }
    }

    var api = {
        LOOK_TABS: LOOK_TABS,
        LOOK_SHEETS: LOOK_SHEETS,
        NOT_LOOK: NOT_LOOK,
        EVERY_WATCH: EVERY_WATCH,
        ERRORS: ERRORS,
        UI: UI,
        ACTIONS: ACTIONS,
        lookItems: lookItems,
        lookKeys: lookKeys,
        sourceEnv: sourceEnv,
        fits: fits,
        snapshot: snapshot,
        makePreset: makePreset,
        fromText: fromText,
        applyPlan: applyPlan,
        applyToPage: applyToPage,
        listOf: listOf,
        toRestore: toRestore,
        lineOf: lineOf,
        card: card
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PresetsPage = api;
    }
})();
