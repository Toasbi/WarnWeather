// src/pkjs/page/settings/saved-presets-page.js — config UI (phone webview) + Node-testable. ES5.
//
// Presets (CONTEXT.md, Saved preset) on the Watchface tab: the switcher under the pinned watch,
// and the All presets window. What a preset holds, and what New preset, Apply and Import make of
// the settings, is saved-presets-look.js's; this draws them and keeps the list.
//
// THE SWITCHER (block 'presetSwitcher', the section 'presets': the first card under the watch,
// scrolling with the page, on every watch; the owner, 13 Dec): the name of the preset the page's
// settings are, ‹ and › on either side, a dot for each preset under it, the one on filled; New
// preset and All presets under them. A preset is on when an Apply of it would change none of the
// page's settings, each side settled as the page would hold it after a Save and a new visit
// (onFlag, settle). The arrows step through the list, round from the last to the first, and apply each preset at once,
// as its Apply does: the watch above shows it, and nothing reaches the watch until Save; Back
// discards it all, as any change. With no preset on, the switcher says Your settings and that they
// aren't saved as a preset, and Your settings (◇) is the first stop before the dots. An arrow away
// from them keeps the settings (UI.kept), so the arrows come back to their look for as long as the
// page is open (restoreKept); the next arrow away from a look that is no preset replaces them.
// The preset an arrow, an Apply or New preset went to stays the one shown while the settings are as
// it left them or it is on (UI.went), so a look two presets share shows the one picked; Your settings'
// look shows as a preset once one holds it. A screen reader hears where the switcher went (the live
// region, announce).
//
// NEW PRESET keeps how the watch looks under a name: its name field takes the button's place, on
// the next free "Preset <n>". Where the list is full, or has no room for the look, the switcher
// says so in its place (roomToSave).
//
// THE WINDOW (the dialog 'presetsAll', block 'presetsWindow'; All presets opens it): New preset,
// Import preset (a pasted text) and how many there are, then a row per preset, the one on first and
// marked On, or with none on a row of Your settings that offers only New preset; the rest in the
// list's order. Each row shows the screens the preset makes (up to 3, as the screen editor draws
// them, drawn over the page's settings), its name and where it was saved, Apply (a tap on its
// pictures too), Copy (its text to the clipboard and in a box to select), a pencil and a × with an
// Undo. Apply closes the window. Its × closes it keeping what it changed, as Done does elsewhere
// (schema.js closeKeeps). The pictures are drawn only while the window is open: those of the first
// ROWS_NOW rows as it opens, the others a row a frame after it (fillLater), each kept for the
// settings it was drawn over (PICS), so the window opens at once and opens again at once.
//
// The list rides the hidden setting presets (private-settings.js PRESETS_KEY): '' while untouched,
// the list as the page edited it after (copy on write, so Revert puts it back); the phone takes it
// out of the settings on Save and stores it (settings/adapter/saved-presets-store.js), and hands it
// back as userData.presets, cleaned as it read it (saved-presets-store.js forPage: the stored list
// is untrusted), so the page takes it as it comes. On the page the list is that setting's, or else
// userData's: the stored list, or with none stored (a new install, or one that never saved its list)
// the app's presets (settings/domain/app-presets.js startList), which are presets like any other from
// then on, shown with no label of their own.
//
// RESTORE, in the window's header (the section's labelAction), puts back each of the app's presets
// the list lacks by id (saved-presets.js restore): one renamed is still there. It shows while one is
// missing (the when resolver presetsToRestore). Where the list has no room for one (MAX_PRESETS, or
// ROOM), it stays missing and the window says so, naming it: Restore puts back the ones that fit,
// in the app's order. Like every change in the window, it reaches the phone with Save. The phone
// hands the page the app's presets the list lacks, and those it holds by id and name
// (userData.appPresets, app-presets.js forRestore): the page puts one of those back from the copy it
// opened with (appList).
/* global INJECTED_USERDATA, INJECTED_SCHEMA, INJECTED_ENV */
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var look = node ? require('./saved-presets-look.js') : window.SavedPresetsLook;
    var VC = node ? require('../../layout/domain/view-cycle.js') : window.VIEW_CYCLE;
    var M = node ? require('../../layout/domain/screens.js') : window.Screens;
    var SF = node ? require('../layout/screen-frame.js') : window.ScreenFrame;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var esc = html.esc;

    var PRESETS_KEY = privateSettings.PRESETS_KEY;
    /** The All presets window's dialog (schema.js sheetId). */
    var WINDOW = 'presetsAll';
    /** The watches' names, as a preset's row says where it was saved. */
    var WATCH_NAMES = { aplite: 'Pebble Classic', basalt: 'Pebble Time', chalk: 'Pebble Time Round',
        diorite: 'Pebble 2', emery: 'Pebble Time 2', flint: 'Pebble 2 Duo' };
    /**
     * The settings screens-page.js applyModes may move as an Apply settles (settle): the screens' own
     * keys, the layout and its seed flag, and the modes the screens need.
     */
    var MODE_KEYS = /^(view|layoutPreset$|customLayoutSeeded$|radarMode$|healthMode$)/;
    /** How many screens a row of the window shows: every screen a watch can have (screens.js). */
    var ROW_SCREENS = 3;
    /** The window's rows whose pictures draw as it opens; the others draw a row a frame after. */
    var ROWS_NOW = 2, FILL_GAP = 16;

    var YOURS = 'Your settings';
    var NOT_SAVED = 'Not saved as a preset';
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
     * What the window says when Restore found no room for some of the app's presets.
     * @param {string[]} names Their names.
     * @returns {string}
     */
    function restoreError(names) {
        return 'There\'s no room to restore ' + html.andList(names) + '. To make room, delete a preset, and then tap '
            + 'Restore.';
    }
    var FULL_FOOT = 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To save or add '
        + 'another, delete one first.';
    var ROOM_FOOT = 'There\'s no room to save how the watch looks as a preset. To make room, delete a preset.';
    var COPY_NOTE = 'The preset is copied. To share it, paste it where you want it. If it didn\'t copy, '
        + 'select the text in the box and copy it.';
    var IMPORT_HINT = 'Paste the text of a preset that you copied, and then tap Add.';

    /**
     * What the switcher and the window show beside the list: mode '' (just the list), 'save' (a
     * new preset's name being typed, in the place `from` names: 'switcher', 'window' or 'yours', the
     * window's row of Your settings), 'rename' (preset `at`'s), 'import' (a text being pasted); the
     * preset whose text shows (copyAt, -1 for none); what's typed (name, text); the last error's
     * code ('restore': Restore found no room for some of the app's presets, those the list still
     * lacks); the Undo of the last Delete or Restore (toast: `at`, the window's row it shows at, -1
     * for its top); the engine's ready context (ctx); the list the page opened on, worked out once
     * (initial); the settings Your settings' look comes back from (kept); the preset an arrow, an Apply
     * or New preset went to, with
     * the settings it left (went); whether the switcher's next words are for a screen reader (say: it
     * moved); whether the window is open (open); the app's presets for Restore, worked out once (app).
     */
    var UI = { ctx: null, mode: '', from: '', at: -1, copyAt: -1, name: '', text: '', error: '',
        toast: { v: null, t: null }, initial: null, listening: false, kept: null, went: null, say: false,
        open: false, app: null };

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

    /**
     * @param {Object} o An object. @param {string} k A key.
     * @returns {boolean} Whether o holds k itself.
     */
    function has(o, k) {
        return Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
    }

    // ── The list ───────────────────────────────────────────────────────────

    /**
     * @returns {?Object} The page's userData (INJECTED_USERDATA, a page global set before the
     *   scripts run), read when the list is first asked for.
     */
    function pageUserData() {
        return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || null;
    }

    /** @returns {?Object} The page's schema (INJECTED_SCHEMA, the engine's), from the first render on. */
    function pageSchema() {
        return (typeof INJECTED_SCHEMA !== 'undefined' && INJECTED_SCHEMA) || null;
    }

    /** @returns {?Object} The schema: the engine's, before its ready context too. */
    function schemaOf() {
        return UI.ctx ? UI.ctx.schema : pageSchema();
    }

    /** @returns {string} The app's version (userData.appVersion), '' for none. */
    function appVersion() {
        var u = UI.ctx ? UI.ctx.USERDATA : pageUserData();
        return (u && u.appVersion) || '';
    }

    /**
     * The list the page opened on, as the page holds presets (saved-presets-look.js holdList).
     * @param {Array<Object>} list The presets.
     * @returns {Array<Object>}
     */
    function heldList(list) {
        var env = (typeof INJECTED_ENV !== 'undefined' && INJECTED_ENV) || null;
        return pageSchema() && env ? look.holdList(pageSchema(), list, env) : list;
    }

    /**
     * The presets the page shows: the list as edited (the presets setting), else the list the
     * page opened on, userData's: the stored list as the phone cleaned it ([] for an emptied one),
     * or with none stored the app's presets (saved-presets-store.js forPage).
     * @param {?Object} S Settings (null: the list the page opened on).
     * @returns {Array<Object>}
     */
    function listOf(S) {
        var stored;
        if (S && Array.isArray(S[PRESETS_KEY])) { return S[PRESETS_KEY]; }
        if (!UI.initial) {
            stored = (pageUserData() || {}).presets;
            UI.initial = heldList(Array.isArray(stored) ? stored : []);
        }
        return UI.initial;
    }

    /**
     * The app's presets for Restore, in their order, worked out once (UI.app) from what the phone
     * handed over (userData.appPresets: app-presets.js forRestore): each the list lacked as the
     * page holds presets (heldList), and each it held, which came by its id and name alone, as the
     * copy the page opened with, under that name: so one deleted during the visit can be restored.
     * @returns {Array<Object>}
     */
    function appList() {
        var handed, opened;
        if (!UI.app) {
            handed = (pageUserData() || {}).appPresets;
            opened = listOf(null);
            UI.app = [];
            (Array.isArray(handed) ? handed : []).forEach(function (p) {
                var copy;
                if (!p) { return; }
                copy = p.values ? heldList([p])[0] : opened.filter(function (q) { return q.id === p.id; })[0];
                if (copy) { UI.app.push(p.values ? copy : Object.assign({}, copy, { name: p.name })); }
            });
        }
        return UI.app;
    }

    /**
     * Whether the window's Restore has something to put back: one of the app's presets the list
     * lacks (the when resolver presetsToRestore, the section's labelAction gate).
     * @param {Object} S The settings (the showWhen context).
     * @returns {boolean}
     */
    function toRestore(S) {
        return presets.missing(listOf(S), appList()).length > 0;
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

    /**
     * @param {Array<Object>} list Presets.
     * @returns {string[]} Their names.
     */
    function namesOf(list) {
        return list.map(function (p) { return p.name; });
    }

    // ── Which preset is on ─────────────────────────────────────────────────

    /**
     * The settings' state as a string, the list left out: what the on check and the pictures are
     * kept for.
     * @param {Object} S Settings.
     * @returns {string}
     */
    function sigOf(S) {
        var copy = Object.assign({}, S);
        delete copy[PRESETS_KEY];
        return JSON.stringify(copy);
    }

    /**
     * Whether two states hold the same settings, the list aside. Each side settled (settle): the
     * graphs' item in one form (graph-styles.js healItem).
     * @param {Object} a A state. @param {Object} b Another.
     * @returns {boolean}
     */
    function sameSettings(a, b) {
        var k;
        for (k in a) {
            if (has(a, k) && k !== PRESETS_KEY && a[k] !== b[k]) { return false; }
        }
        for (k in b) {
            if (has(b, k) && !has(a, k) && k !== PRESETS_KEY && b[k] !== undefined) { return false; }
        }
        return true;
    }

    var settledKeys = null;

    /**
     * Whether settle may move a setting: one of applyModes' (MODE_KEYS), or one a heal names
     * (PConf.hooks.healKeys, every heal registered as the page's files loaded).
     * @param {string} k A setting.
     * @returns {boolean}
     */
    function settles(k) {
        if (!settledKeys) {
            settledKeys = {};
            PConf.hooks.healKeys().forEach(function (h) { settledKeys[h] = true; });
        }
        return MODE_KEYS.test(k) || has(settledKeys, k);
    }

    /**
     * Settle a state of the settings as the page would hold them after a Save and a new visit: the
     * modes the screens need (screens-page.js applyModes, as Save writes them), then the heals and
     * the page-only rows read off them again (engine heal), as the page opens.
     * @param {Object} state The settings (changed in place).
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {void}
     */
    function settle(state, env, schema) {
        var sp = screensPage();
        if (sp) { sp.applyModes(state, env); }
        engine().heal(schema, state, env);
    }

    /**
     * The settings a preset's Apply leaves on the page (applyToPage), worked out on a state of
     * them: the preset's look (saved-presets-look.js applyPlan), settled as the page would hold it
     * (settle).
     * @param {Object} stored The settings as Save stores them.
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {{next: Object, set: string[], skipped: string[]}} As saved-presets-look.js applyPlan.
     */
    function appliedSettings(stored, preset, env, schema) {
        var plan = look.applyPlan(schema, stored, preset, env);
        settle(plan.next, env, schema);
        return plan;
    }

    // What the on check worked out for one state of the settings (sig): the settings as Save
    // stores them, those settled as an Apply leaves them (base), each preset's entry (of: entryOf),
    // and whether the look has room in the list (room).
    var ON = { sig: null, stored: null, base: null, of: [], room: null };

    /**
     * The on check's state for the settings now (ON), worked out anew when they changed: what a
     * render or a tap works out once and hands on (currentOf, roomNow, the window's pictures).
     * @param {Object} S Settings.
     * @param {Object} env This watch's env.
     * @returns {?Object} ON; null while the page has no schema or env.
     */
    function onState(S, env) {
        var schema = schemaOf(), sig;
        if (!schema || !env) { return null; }
        sig = sigOf(S);
        if (ON.sig === sig) { return ON; }
        ON.sig = sig;
        ON.stored = Object.assign({}, PConf.hooks.runNormalize(S, env));
        ON.base = Object.assign({}, ON.stored);
        settle(ON.base, env, schema);
        ON.of = [];
        ON.room = null;
        return ON;
    }

    /**
     * A preset's entry for the settings' state, made on first ask: the preset's values, watch and
     * version (saved-presets-look.js samePreset: a renamed preset is the same), whether it is on
     * (on, null until asked) and the settings its Apply leaves (next, null until worked out).
     * @param {Object} st onState's.
     * @param {Object} preset The preset.
     * @returns {{values: Object, watch: string, version: string, on: ?boolean, next: ?Object}}
     */
    function entryOf(st, preset) {
        var i, e;
        for (i = 0; i < st.of.length; i++) {
            if (look.samePreset(st.of[i], preset)) { return st.of[i]; }
        }
        e = { values: preset.values, watch: preset.watch, version: preset.version, on: null, next: null };
        st.of.push(e);
        return e;
    }

    /**
     * The settings a preset's Apply leaves on the settings now (appliedSettings), worked out once
     * for their state (entryOf): the on check's and the window's pictures'. Shared: read them, never
     * change them.
     * @param {Object} st onState's.
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {Object}
     */
    function appliedOf(st, preset, env, schema) {
        var e = entryOf(st, preset);
        if (!e.next) { e.next = appliedSettings(st.stored, preset, env, schema).next; }
        return e.next;
    }

    /**
     * Whether a preset is on: an Apply of it would change none of the page's settings, each side
     * settled as the page would hold it (settle). A setting an Apply puts back to its default that is
     * off it rules a preset out at once (but those settle may move, settles); else the Apply is
     * worked out.
     * @param {Object} st onState's.
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {boolean}
     */
    function presetIsOn(st, preset, env, schema) {
        var parts = look.planParts(schema, preset, env), i, k, d;
        for (i = 0; i < parts.keys.length; i++) {
            k = parts.keys[i];
            if (has(parts.given, k) || settles(k)) { continue; }
            d = parts.defaults[k];
            if (d === undefined ? st.base[k] !== undefined : st.base[k] !== d) { return false; }
        }
        return sameSettings(appliedOf(st, preset, env, schema), st.base);
    }

    /**
     * presetIsOn, kept for the settings' state: once a preset (entryOf).
     * @param {Object} st onState's. @param {Object} preset The preset.
     * @param {Object} env This watch's env. @param {Object} schema The schema.
     * @returns {boolean}
     */
    function onFlag(st, preset, env, schema) {
        var e = entryOf(st, preset);
        if (e.on === null) { e.on = presetIsOn(st, preset, env, schema); }
        return e.on;
    }

    /**
     * Where the switcher is: the preset an arrow, an Apply or New preset went to (UI.went) while the
     * settings are as it left them or it is on, else the first preset on, in the list's order, else
     * -1, Your settings.
     * @param {?Object} st onState's (null: Your settings).
     * @param {Object} env This watch's env.
     * @param {Array<Object>} list The presets.
     * @returns {number} The preset's place, -1 for Your settings.
     */
    function currentOf(st, env, list) {
        var schema = schemaOf(), at, i;
        if (!st) { return -1; }
        at = UI.went ? list.indexOf(UI.went.preset) : -1;
        if (at !== -1 && (UI.went.sig === st.sig || onFlag(st, UI.went.preset, env, schema))) { return at; }
        for (i = 0; i < list.length; i++) {
            if (onFlag(st, list[i], env, schema)) { return i; }
        }
        return -1;
    }

    /**
     * The switcher's stops: Your settings (-1) first while no preset is on or its look is kept,
     * then every preset's place.
     * @param {Array<Object>} list The presets.
     * @param {number} cur Where the switcher is (currentOf).
     * @returns {number[]}
     */
    function stopsOf(list, cur) {
        var out = cur === -1 || UI.kept ? [-1] : [], i;
        for (i = 0; i < list.length; i++) { out.push(i); }
        return out;
    }

    /**
     * Keep the preset an arrow, an Apply or New preset went to, with the settings it left (UI.went).
     * Your settings keep none: their look shows as a preset once one holds it.
     * @param {Object} S Settings (as it left them).
     * @param {?Object} preset The preset, null for Your settings.
     * @returns {void}
     */
    function wentTo(S, preset) {
        UI.went = preset ? { sig: sigOf(S), preset: preset } : null;
    }

    // What the presets cost the URL between them (saved-presets.js usedRoom), kept for the list
    // (each edit of it is a new array: writeList).
    var USED = { list: null, used: 0 };

    /**
     * Whether New preset can add the look now, and if not why (saved-presets-look.js roomToSave),
     * kept for the settings' state and the list; the list sized once (USED).
     * @param {?Object} st onState's (null: it can, as far as the page knows yet).
     * @param {Object} env This watch's env.
     * @param {Array<Object>} list The presets.
     * @returns {string} '', 'full' or 'room'.
     */
    function roomNow(st, env, list) {
        if (list.length >= presets.MAX_PRESETS) { return 'full'; }
        if (!st) { return ''; }
        if (USED.list !== list) { USED.list = list; USED.used = presets.usedRoom(list); }
        if (!st.room || st.room.list !== list) {
            st.room = { list: list, why: look.roomToSave(schemaOf(), st.stored, env, list.length, USED.used) };
        }
        return st.room.why;
    }

    // ── The parts the switcher and the window share ────────────────────────

    /**
     * An error under what it is about.
     * @param {string} code The error's code (ERRORS, or 'restore': only ever with no form open,
     *   closeForms), '' for none.
     * @param {Array<Object>} [list] The presets: 'restore' names the app's presets it lacks.
     * @returns {string} HTML, '' for none.
     * @throws {Error} For a code the page has no words for: an error it would say nothing about.
     */
    function errorHtml(code, list) {
        var text;
        if (!code) { return ''; }
        text = code === 'restore' ? restoreError(namesOf(presets.missing(list, appList()))) : ERRORS[code];
        if (!text) { throw new Error('The presets have no words for the error ' + code); }
        return '<div class="pr-err" role="alert">' + esc(text) + '</div>';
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
     * New preset, its name field while it is named in the place it was tapped (UI.from), or why it
     * can't save the look.
     * @param {string} from Where it is: 'switcher', 'window' or 'yours'.
     * @param {string} why roomNow's answer.
     * @param {Array<Object>} list The presets.
     * @returns {string} HTML ('' where it can't: the window says why at its top)
     */
    function newPreset(from, why, list) {
        if (UI.mode === 'save' && UI.from === from) { return nameForm('Preset name', presets.nextName(list)); }
        if (why) { return from === 'switcher' ? '<div class="prs-note">' + esc(why === 'full' ? FULL_FOOT : ROOM_FOOT)
            + '</div>' : ''; }
        return kit.chip('New preset', { 'data-action': 'presetSave', 'data-action-arg': from }, { icon: 'plus' });
    }

    /**
     * Say where the switcher went to a screen reader, once an arrow or an Apply moved it
     * (UI.say): the page's live region, made once outside the parts a render draws anew (a
     * region drawn anew is not read out).
     * @param {string} text What to say.
     * @returns {void}
     */
    function announce(text) {
        var el;
        if (!UI.say) { return; }
        UI.say = false;
        if (typeof document === 'undefined' || !document.getElementById) { return; }
        el = document.getElementById('pr-live');
        if (!el && document.body && document.createElement) {
            el = document.createElement('div');
            el.id = 'pr-live';
            el.className = 'sr-only';
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            document.body.appendChild(el);
        }
        if (el) { el.textContent = text; }
    }

    // ── The switcher ───────────────────────────────────────────────────────

    /**
     * One of the switcher's arrows.
     * @param {string} action presetPrev or presetNext.
     * @param {string} label Its accessible name.
     * @param {string} glyph Its line icon (ui.js icon): 'prev' or 'next'.
     * @param {boolean} live Whether there is another stop to go to.
     * @returns {string} HTML
     */
    function arrow(action, label, glyph, live) {
        return '<button type="button" class="prs-arrow" data-action="' + action + '" aria-label="' + label + '"'
            + (live ? '' : ' disabled') + '>' + kit.icon(glyph) + '</button>';
    }

    /**
     * The switcher (block 'presetSwitcher'): the preset on, or Your settings and that they aren't
     * saved as one, between ‹ and ›; a dot for each stop (Your settings' a diamond), the one on
     * filled; New preset (its name field while it is named, or why it can't) and All presets.
     * @param {Object} S Settings.
     * @param {Object} ENV The watch's env.
     * @returns {string} HTML
     */
    function switcher(S, ENV) {
        if (!S) { return ''; }
        ensureStyle();
        var list = listOf(S), st = onState(S, ENV), cur = currentOf(st, ENV, list), stops = stopsOf(list, cur);
        var yours = cur === -1, name = yours ? YOURS : list[cur].name, live = stops.length > 1;
        announce(yours ? YOURS + ', not saved as a preset' : name + ', preset ' + (cur + 1) + ' of ' + list.length);
        var dots = stops.map(function (s) {
            return '<span class="prs-dot' + (s === -1 ? ' yours' : '') + (s === cur ? ' on' : '') + '"></span>';
        }).join('');
        var acts = UI.mode === 'save' && UI.from === 'switcher' ? newPreset('switcher', '', list)
            : newPreset('switcher', roomNow(st, ENV, list), list)
                + kit.chip('All presets', { 'data-action': 'presetsAll' }, { nav: true });
        return '<div class="prs" role="group" aria-label="Presets"><div class="prs-top">'
            + arrow('presetPrev', 'Previous preset', 'prev', live)
            + '<div class="prs-mid"><div class="prs-name">' + esc(name) + '</div>'
            + (yours ? '<div class="prs-sub">' + NOT_SAVED + '</div>'
                : '<span class="sr-only">Preset ' + (cur + 1) + ' of ' + list.length + '</span>')
            + '<div class="prs-dots" aria-hidden="true">' + dots + '</div></div>'
            + arrow('presetNext', 'Next preset', 'next', live)
            + '</div><div class="prs-acts">' + acts + '</div></div>';
    }

    // ── The window ─────────────────────────────────────────────────────────

    // The window's pictures, kept for the settings they were drawn over (sig): a row's entry for each
    // preset (its values, watch and version) and for Your settings, its tag on the page, and its
    // pictures once drawn (html); a new tag for each (serial); the window's render they were last
    // asked for, so a step of an earlier one stops (gen).
    var PICS = { sig: null, rows: [], serial: 0, gen: 0 };

    /**
     * A row's entry in PICS, made on first ask.
     * @param {?Object} preset The preset, null for Your settings.
     * @param {string} sig The settings' state.
     * @returns {{tag: string, html: ?string}}
     */
    function picEntry(preset, sig) {
        var i, e;
        if (PICS.sig !== sig) { PICS.sig = sig; PICS.rows = []; }
        for (i = 0; i < PICS.rows.length; i++) {
            e = PICS.rows[i];
            if (preset ? look.samePreset(e, preset) : e.yours) { return e; }
        }
        PICS.serial += 1;
        e = { yours: !preset, values: preset ? preset.values : null, watch: preset ? preset.watch : '',
            version: preset ? preset.version : '', tag: 'pr' + PICS.serial, html: null, ground: '' };
        PICS.rows.push(e);
        return e;
    }

    /**
     * A row's pictures: each screen of the settings a preset's Apply leaves (Your settings': the
     * page's), as the screen editor draws it (screens-page.js screenPicture), up to ROW_SCREENS,
     * over its place's name (screens.js NAMES).
     * @param {{tag: string}} entry The row's entry (picEntry): its pictures' ids start with its tag.
     * @param {?Object} preset The preset, null for Your settings.
     * @param {Object} st onState's.
     * @param {Object} env This watch's env.
     * @param {Object} userData The page's userData (the palette).
     * @returns {string} HTML
     */
    function drawPictures(entry, preset, st, env, userData) {
        var sp = screensPage(), out = '', i, pic;
        var next = preset ? appliedOf(st, preset, env, schemaOf()) : st.base;
        var cycle = VC.screensCycle(next, env);
        for (i = 0; i < cycle.length && i < ROW_SCREENS; i++) {
            pic = sp.screenPicture(next, i, env, userData || {}, entry.tag + 's' + i + '-', cycle);
            if (!entry.ground) { entry.ground = SF.ground(pic.svg); }
            out += '<span class="pr-pic"><span class="pr-card">' + pic.svg + '</span><span class="pr-cap">'
                + esc(M.NAMES[i] || '') + '</span></span>';
        }
        return out;
    }

    /**
     * Draw the pictures left to draw (the window's rows after its first ROWS_NOW), a row a frame,
     * each into its place on the page (data-pr-pics) and into PICS. A step for a render since, or a
     * window closed since, does nothing: the next render asks for what is still to draw.
     * @param {Array<{entry: Object, draw: function(): string}>} later Each row's entry and what draws
     *   it, in the order to draw them.
     * @returns {void}
     */
    function fillLater(later) {
        var gen = PICS.gen;
        /** One step: the next row's pictures into their place, then the next step. */
        function step() {
            var job, modal, el;
            if (gen !== PICS.gen || !UI.open) { return; }
            job = later.shift();
            if (job.entry.html === null) {
                job.entry.html = job.draw();
                modal = typeof document !== 'undefined' && document.getElementById ? document.getElementById('modal') : null;
                el = modal && modal.querySelector ? modal.querySelector('[data-pr-pics="' + job.entry.tag + '"]') : null;
                if (el) { el.innerHTML = job.entry.html; }
            }
            if (later.length) { setTimeout(step, FILL_GAP); }
        }
        if (later.length) { setTimeout(step, FILL_GAP); }
    }

    /**
     * A row's pictures for the window's render: drawn (kept in PICS), drawn now for one of its
     * first ROWS_NOW rows, else the ground of a picture drawn already in their place until
     * fillLater draws them.
     * @param {?Object} preset The preset, null for Your settings.
     * @param {number} d The row's place in the window.
     * @param {Object} cx {st, env, userData, later, ground}: the render's.
     * @returns {{tag: string, html: string}}
     */
    function rowPictures(preset, d, cx) {
        var entry = picEntry(preset, cx.st.sig), draw;
        draw = function () { return drawPictures(entry, preset, cx.st, cx.env, cx.userData); };
        if (entry.html === null && (d < ROWS_NOW || !cx.ground)) { entry.html = draw(); }
        if (entry.ground && !cx.ground) { cx.ground = entry.ground; }
        if (entry.html !== null) { return { tag: entry.tag, html: entry.html }; }
        cx.later.push({ entry: entry, draw: draw });
        return { tag: entry.tag, html: '<span class="pr-pic"><span class="pr-card">' + cx.ground
            + '</span><span class="pr-cap">&#160;</span></span>' };
    }

    /**
     * One preset's row: its name (or its name field while renamed) and On when it is on, the
     * screens it makes (a tap applies it), the line under them, Apply and Copy, its pencil and ×,
     * and its text while Copy shows it.
     * @param {Object} preset The preset. @param {number} i Its place in the list.
     * @param {boolean} on Whether it is on. @param {{tag: string, html: string}} pics Its pictures.
     * @returns {string} HTML
     */
    function rowHtml(preset, i, on, pics) {
        var line = lineOf(preset);
        var head = UI.mode === 'rename' && UI.at === i ? nameForm('Rename ' + preset.name, preset.name)
            : '<div class="pr-head"><span class="ui-n">' + esc(preset.name) + '</span>'
                + (on ? '<span class="pr-on">On</span>' : '') + '</div>';
        var box = UI.copyAt === i
            ? '<div class="pr-copy"><textarea class="pr-box" readonly rows="6" aria-label="Text of ' + esc(preset.name)
                + '">' + esc(presets.toText(preset)) + '</textarea><div class="ui-d">' + esc(COPY_NOTE) + '</div>'
                + '<button type="button" class="txt-act-btn" data-action="presetCopyClose">Close</button></div>'
            : '';
        // The pictures are a shortcut for Apply, which says the same to a screen reader.
        return '<div class="ui-row pr-row' + (on ? ' on' : '') + '" role="listitem">' + head
            + '<div class="pr-pics" data-action="presetApply" data-action-arg="' + i + '" data-pr-pics="' + pics.tag
            + '" aria-hidden="true">' + pics.html + '</div>'
            + (line ? '<div class="ui-d pr-line">' + esc(line) + '</div>' : '')
            + '<div class="pr-acts"><span class="pr-chips">'
            + kit.chip('Apply', { 'data-action': 'presetApply', 'data-action-arg': i, 'aria-label': 'Apply ' + preset.name })
            + kit.chip('Copy', { 'data-action': 'presetCopy', 'data-action-arg': i, 'aria-label': 'Copy ' + preset.name })
            + '</span>' + kit.penButton(preset.name, { 'data-action': 'presetRename', 'data-action-arg': i })
            + kit.xButton({ 'data-action': 'presetDelete', 'data-action-arg': i, 'aria-label': 'Delete ' + preset.name })
            + '</div>' + box + '</div>';
    }

    /**
     * The row of Your settings, with no preset on: its pictures, that they aren't saved as a
     * preset, and New preset (its name field while it is named).
     * @param {{tag: string, html: string}} pics Its pictures.
     * @param {string} why roomNow's answer.
     * @param {Array<Object>} list The presets.
     * @returns {string} HTML
     */
    function yoursHtml(pics, why, list) {
        var add = newPreset('yours', why, list);
        return '<div class="ui-row pr-row" role="listitem"><div class="pr-head"><span class="ui-n">' + YOURS
            + '</span></div><div class="pr-pics" data-pr-pics="' + pics.tag + '" aria-hidden="true">' + pics.html + '</div>'
            + '<div class="ui-d pr-line">' + NOT_SAVED + '</div>' + (add ? '<div class="pr-acts">' + add + '</div>' : '')
            + '</div>';
    }

    /**
     * The window's top: New preset and Import preset with how many there are, or the name field or
     * the import box in their place, or why the list takes no more.
     * @param {string} why roomNow's answer.
     * @param {Array<Object>} list The presets.
     * @returns {string} HTML
     */
    function addsHtml(why, list) {
        if (UI.mode === 'save' && UI.from === 'window') {
            return '<div class="ui-row pr-row">' + nameForm('Preset name', presets.nextName(list)) + '</div>';
        }
        if (UI.mode === 'import') {
            return '<div class="ui-row pr-row"><label class="ui-n" for="pr-import">Preset text</label>'
                + '<div class="ui-d">' + esc(IMPORT_HINT) + '</div>'
                + '<textarea id="pr-import" class="pr-box" rows="6" data-preset-field="text" autocomplete="off" '
                + 'spellcheck="false" placeholder="WarnWeather preset, format ' + presets.FORMAT + ' …">' + esc(UI.text)
                + '</textarea>' + errorHtml(UI.error)
                + '<div class="pr-btns"><button type="button" class="txt-act-btn pr-add" data-action="presetImportAdd">Add'
                + '</button><button type="button" class="txt-act-btn" data-action="presetCancel">Cancel</button></div></div>';
        }
        if (why === 'full') { return '<div class="ui-row ui-foot">' + esc(FULL_FOOT) + '</div>'; }
        return '<div class="ui-row pr-adds"><span class="pr-chips">' + (why ? '' : newPreset('window', '', list))
            + kit.chip('Import preset', { 'data-action': 'presetImport' }, { icon: 'plus' }) + '</span>'
            + '<span class="ui-d pr-count">' + list.length + ' of ' + presets.MAX_PRESETS + ' presets</span></div>'
            + (why ? '<div class="ui-row ui-foot">' + esc(ROOM_FOOT) + '</div>' : '');
    }

    /**
     * The window (block 'presetsWindow'): what Restore couldn't put back, its top (addsHtml), then
     * a row for the preset on, or for Your settings with none on, and one for each other preset, in
     * the list's order; the Undo of the last Delete where its row was, of the last Restore at the
     * top.
     * @param {Object} S Settings.
     * @param {Object} ENV The watch's env.
     * @param {Object} USERDATA The page's userData (the palette).
     * @returns {string} HTML
     */
    function windowHtml(S, ENV, USERDATA) {
        if (!S || !schemaOf() || !ENV) { return ''; }
        ensureStyle();
        var list = listOf(S), st = onState(S, ENV), cur = currentOf(st, ENV, list), why = roomNow(st, ENV, list);
        var cx = { st: st, env: ENV, userData: USERDATA, later: [], ground: '' };
        var order = [cur], rows = [], h = '', i;
        for (i = 0; i < list.length; i++) { if (i !== cur) { order.push(i); } }
        PICS.gen += 1;
        order.forEach(function (at, d) {
            var pics = rowPictures(at === -1 ? null : list[at], d, cx);
            rows.push(at === -1 ? yoursHtml(pics, why, list) : rowHtml(list[at], at, at === cur, pics));
        });
        // What Restore couldn't put back, at the top, in line with the rows.
        if (!UI.mode && UI.error) { h += '<div class="pr-note">' + errorHtml(UI.error, list) + '</div>'; }
        h += addsHtml(why, list);
        if (UI.toast.v && UI.toast.v.at === -1) { h += kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }); }
        if (UI.toast.v && UI.toast.v.at >= 0) {
            rows.splice(Math.min(UI.toast.v.at, rows.length), 0,
                kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }));
        }
        fillLater(cx.later);
        return '<div class="ui-list pr-list">' + h + '<div role="list" aria-label="Presets">' + rows.join('')
            + '</div></div>';
    }

    var CSS = '.prs{text-align:center}'
        // Flex boxes are spaced with margins: gap in a flex box is lost on WebViews before Chrome 84
        // and iOS 14.5 (test/repo/config-css-compat.test.js).
        + '.prs-top{display:flex;align-items:center}'
        + '.prs-arrow{flex:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;'
        + 'margin:0;padding:0;border:none;border-radius:12px;background:none;color:var(--link);cursor:pointer;'
        + '-webkit-appearance:none;appearance:none}'
        + '.prs-arrow .ui-ic{width:26px;height:26px;stroke-width:2.6}'
        + '.prs-arrow[disabled]{color:var(--faint);cursor:default}'
        + '.prs-mid{flex:1 1 auto;min-width:0;padding:0 4px}'
        + '.prs-name{font:800 17px/1.25 Inter,-apple-system,system-ui,sans-serif;color:var(--lbl);word-wrap:break-word;'
        + 'overflow-wrap:anywhere}'
        + '.prs-sub{margin-top:2px;font:700 12.5px/1.35 Inter,-apple-system,system-ui,sans-serif;color:var(--link)}'
        + '.prs-dots{margin-top:9px;line-height:7px}'
        + '.prs-dot{display:inline-block;box-sizing:border-box;width:7px;height:7px;margin:0 3px;border:1.5px solid var(--hint);'
        + 'border-radius:50%;vertical-align:top}'
        + '.prs-dot.yours{border-radius:1px;-webkit-transform:rotate(45deg);transform:rotate(45deg)}'
        + '.prs-dot.on{border-color:var(--link);background:var(--link)}'
        + '.prs-acts{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;margin:8px -4px -4px}'
        + '.prs-acts>*{margin:4px}'
        + '.prs-acts .ui-chip{padding:8px 14px;font-size:13.5px}'
        + '.prs-acts .ui-chip .chev{margin-left:2px;font-size:19px;line-height:14px}'
        + '.prs-note{flex:1 1 100%;font-size:12.5px;line-height:1.45;color:var(--hint)}'
        + '.prs-acts .pr-form{flex:1 1 100%;text-align:left}'
        + '.pr-row{padding:12px 16px}'
        + '.pr-head{display:flex;align-items:center;min-height:24px}'
        + '.pr-head .ui-n{flex:1 1 auto;min-width:0}'
        + '.pr-on{flex:none;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(250,74,53,.14);'
        + 'color:var(--link);font:800 11px/1.4 Inter,-apple-system,system-ui,sans-serif}'
        + '.pr-pics{display:flex;align-items:flex-start;margin-top:10px;cursor:pointer}'
        + '.pr-pic{flex:0 0 auto;width:30%;text-align:center}'
        + '.pr-pic+.pr-pic{margin-left:5%}'
        + '.pr-card{display:block;border-radius:8px;overflow:hidden;box-shadow:0 0 0 1px var(--card-line)}'
        + '.pr-card svg{display:block;width:100%;height:auto}'
        + '.pr-cap{display:block;margin-top:5px;font:700 10.5px/1.3 Inter,-apple-system,system-ui,sans-serif;color:var(--muted)}'
        + '.pr-line{margin-top:8px}'
        + '.pr-acts{display:flex;align-items:center;margin-top:6px}'
        + '.pr-chips{display:flex;flex-wrap:wrap;align-items:center;flex:1 1 auto;min-width:0}'
        + '.pr-chips>*{margin:2px 6px 2px 0}'
        + '.pr-acts .ui-x{margin-right:-10px}'
        // New preset and Import preset keep to one line: the count goes under them where they leave no room.
        + '.pr-adds{display:flex;flex-wrap:wrap;align-items:center;padding:12px 16px}'
        + '.pr-adds .pr-chips{flex:0 1 auto}'
        + '.pr-count{flex:none;margin-left:auto;padding-left:10px}'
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
        + '.pr-note{padding:12px 16px 0}'
        + '.pr-note .pr-err{margin-top:0}'
        + '.pr-row .txt-act-btn,.prs .txt-act-btn{padding:6px 14px;font-size:13px}';
    /** Put the styles on the page once (ui.js style). @returns {void} */
    function ensureStyle() {
        kit.style('pr-style', CSS);
    }

    // ── The taps ───────────────────────────────────────────────────────────

    /** @returns {void} Draw the page again, after a timer's change. */
    function repaint() {
        if (UI.ctx) { UI.ctx.render(); }
    }

    /**
     * Show what a tap did, with an Undo for as long as it shows.
     * @param {string} text What happened. @param {function(): void} undo Puts it back.
     * @param {number} at The window's row it shows at, -1 for its top.
     * @returns {void}
     */
    function toast(text, undo, at) {
        kit.flash(UI.toast, { text: text, undo: undo, at: at }, 8000, repaint);
    }

    /** Close the name field and the import box, and forget the last error. @returns {void} */
    function closeForms() {
        UI.mode = '';
        UI.from = '';
        UI.at = -1;
        UI.error = '';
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
     * Apply a preset to the page's settings (appliedSettings, worked out on the settings as Save
     * stores them). The page's settings are written once, last, so a throw on the way leaves them as
     * they were. Then what page modules hold for a later tap goes (the onRevert hooks: the Undo of
     * a deleted screen would write the screens back over it).
     * @param {Object} S Settings (changed in place).
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {{set: string[], skipped: string[]}} As saved-presets-look.js applyPlan.
     */
    function applyToPage(S, preset, env, schema) {
        var plan = appliedSettings(PConf.hooks.runNormalize(S, env), preset, env, schema);
        engine().restoreState(S, plan.next);
        PConf.hooks.runRevert({ S: S, env: env });
        return { set: plan.set, skipped: plan.skipped };
    }

    /**
     * Your settings' look back on the page: each setting of the look (saved-presets-look.js
     * lookKeys) as the settings kept as the arrows left them held it (UI.kept), its screens as they
     * were, healed as the page holds them (engine heal); every other setting as it is now. Put in
     * place as the engine's Revert does (restoreState, then the onRevert hooks).
     * @param {Object} S Settings (changed in place).
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {void}
     */
    function restoreKept(S, env, schema) {
        var next = Object.assign({}, PConf.hooks.runNormalize(S, env));
        look.lookKeys(schema, env).forEach(function (k) {
            if (has(UI.kept, k)) { next[k] = UI.kept[k]; } else { delete next[k]; }
        });
        engine().heal(schema, next, env);
        engine().restoreState(S, next);
        PConf.hooks.runRevert({ S: S, env: env });
    }

    /**
     * Go to a stop: its look on the page (applyToPage, or restoreKept for Your settings), and the stop
     * kept as the one shown. Going from a look that is no preset keeps the settings first (UI.kept).
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @param {number} from Where the switcher is (currentOf). @param {number} to The stop.
     * @returns {void}
     */
    function goTo(S, env, from, to) {
        var schema = schemaOf(), list = listOf(S);
        if (from === -1 && to !== -1) { UI.kept = Object.assign({}, PConf.hooks.runNormalize(S, env)); }
        closeForms();
        if (to === -1) { restoreKept(S, env, schema); } else { applyToPage(S, list[to], env, schema); }
        wentTo(S, to === -1 ? null : list[to]);
        UI.say = true;
    }

    /**
     * An arrow: the next stop (or the one before), round from the last to the first.
     * @param {number} dir 1 for ›, -1 for ‹.
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @returns {(boolean|Object)} The engine's answer: render, with focus on the arrow.
     */
    function stepBy(dir, S, env) {
        var list = listOf(S), cur = currentOf(onState(S, env), env, list), stops = stopsOf(list, cur), at;
        if (stops.length < 2 || !schemaOf()) { return true; }
        at = stops.indexOf(cur);
        goTo(S, env, cur, stops[(at + dir + stops.length) % stops.length]);
        return { focus: ['[data-action="' + (dir < 0 ? 'presetPrev' : 'presetNext') + '"]'] };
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

    /** Where focus goes once a name field or the import box closes: what opened it, else the way on. */
    var AFTER_FORM = ['[data-action="presetSave"]', '[data-action="presetImport"]', '[data-action="presetsAll"]'];

    var ACTIONS = {
        /** ‹: the stop before. */
        presetPrev: function (arg, S, env) {
            return stepBy(-1, S, env);
        },
        /** ›: the next stop. */
        presetNext: function (arg, S, env) {
            return stepBy(1, S, env);
        },
        /** All presets: the window, focus back on All presets once it closes. */
        presetsAll: function () {
            if (!UI.ctx) { return true; }
            closeForms();
            UI.copyAt = -1;
            UI.ctx.openDialog(WINDOW, { focusBack: '[data-action="presetsAll"]' });
            return false;
        },
        /** New preset: its name field where it was tapped, on the next free "Preset <n>". */
        presetSave: function (arg, S) {
            closeForms();
            UI.mode = 'save';
            UI.from = arg === 'window' || arg === 'yours' ? arg : 'switcher';
            UI.name = presets.nextName(listOf(S));
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** OK in the name field: save the new preset, the one on from now on, or rename one. */
        presetNameOk: function (arg, S, env) {
            var list = listOf(S), name = presets.cleanName(UI.name), schema = schemaOf(), preset, why, next;
            if (UI.mode === 'rename' && UI.at >= 0 && UI.at < list.length) {
                next = list.slice();
                next[UI.at] = Object.assign({}, list[UI.at],
                    { name: presets.freeName(list, name || list[UI.at].name, UI.at) });
                writeList(S, next);
                closeForms();
                return true;
            }
            if (UI.mode !== 'save' || !schema) { closeForms(); return true; }
            preset = look.makePreset(schema, PConf.hooks.runNormalize(S, env), env,
                presets.freeName(list, name || presets.nextName(list)), appVersion());
            why = presets.roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            wentTo(S, preset);
            // Your settings' look, saved now: the arrows need it no more.
            if (UI.kept && JSON.stringify(look.snapshot(schema, UI.kept, env)) === JSON.stringify(preset.values)) {
                UI.kept = null;
            }
            closeForms();
            UI.say = true;
            return { focus: AFTER_FORM };
        },
        /** Cancel: close the name field or the import box. */
        presetCancel: function () {
            closeForms();
            return { focus: AFTER_FORM };
        },
        /** A row's pencil: its name field. */
        presetRename: function (arg, S) {
            var list = listOf(S), i = indexOf(arg, list);
            closeForms();
            if (i < 0) { return true; }
            UI.mode = 'rename';
            UI.at = i;
            UI.name = list[i].name;
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** A row's ×: the preset goes, with an Undo where its row was. */
        presetDelete: function (arg, S, env) {
            var list = listOf(S), i = indexOf(arg, list), before = S[PRESETS_KEY], cur;
            if (i < 0) { return true; }
            cur = currentOf(onState(S, env), env, list);
            closeForms();
            UI.copyAt = -1;
            writeList(S, list.slice(0, i).concat(list.slice(i + 1)));
            // Its row's place in the window: the preset on is first.
            toast(list[i].name + ' deleted.', function () { S[PRESETS_KEY] = before; },
                i === cur ? 0 : (cur > i || cur === -1 ? i + 1 : i));
            return { focus: ['.ui-undo'] };
        },
        /** A row's Apply (or a tap on its pictures): the preset's look on the page; the window closes. */
        presetApply: function (arg, S, env) {
            var list = listOf(S), i = indexOf(arg, list);
            if (i < 0 || !schemaOf()) { return true; }
            goTo(S, env, currentOf(onState(S, env), env, list), i);
            return UI.open ? { back: true } : true;
        },
        /** A row's Copy: its text to the clipboard, and in a box to select. */
        presetCopy: function (arg, S) {
            var list = listOf(S), i = indexOf(arg, list);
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
            var list = listOf(S), schema = schemaOf(), read, preset, why;
            if (!schema) { return true; }
            read = look.fromText(schema, UI.text, env);
            if (read.error) { UI.error = read.error; return true; }
            preset = read.preset;
            preset.name = presets.freeName(list, preset.name || presets.nextName(list));
            why = presets.roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            closeForms();
            UI.text = '';
            return { focus: AFTER_FORM };
        },
        /**
         * Restore (the window's header): the app's presets the list lacks back in it, those that
         * fit, with an Undo; the window names any that found no room.
         */
        presetRestore: function (arg, S) {
            var list = listOf(S), before = S[PRESETS_KEY], r = presets.restore(list, appList());
            closeForms();
            UI.copyAt = -1;
            if (r.restored.length) {
                writeList(S, r.list);
                toast(html.andList(namesOf(r.restored)) + ' restored.', function () { S[PRESETS_KEY] = before; }, -1);
            }
            // Those that found no room: the window names them (errorHtml).
            if (presets.missing(r.list, appList()).length) { UI.error = 'restore'; }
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
     * Focus the first of what a re-render drew anew, as the engine's refocus does: in the window
     * while it is open, else in the tab.
     * @param {string[]} selectors Most wanted first.
     * @returns {void}
     */
    function focusFirst(selectors) {
        var hosts = [UI.open ? document.getElementById('modal') : null, document.getElementById('scroll')], i, j, el;
        for (i = 0; i < hosts.length; i++) {
            for (j = 0; hosts[i] && hosts[i].querySelector && j < selectors.length; j++) {
                el = hosts[i].querySelector(selectors[j]);
                if (el && el.focus) { el.focus(); return; }
            }
        }
    }

    /**
     * Keep what's typed in the fields (the engine's own inputs carry a setting, these don't), and
     * take Enter in the name field as OK.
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
            var f = e.target && e.target.getAttribute ? e.target.getAttribute('data-preset-field') : null, done;
            if (f !== 'name' || !(e.key === 'Enter' || e.keyCode === 13) || !UI.ctx) { return; }
            e.preventDefault();
            done = ACTIONS.presetNameOk(null, UI.ctx.S, UI.ctx.ENV);
            UI.ctx.render();
            if (done && done.focus) { focusFirst(done.focus); }
        }, true);
    }

    if (PConf && PConf.whenResolvers) {
        PConf.whenResolvers.register('presetsToRestore', toRestore);
    }
    if (PConf && PConf.blocks && typeof PConf.blocks.register === 'function') {
        PConf.blocks.register('presetSwitcher', switcher);
        PConf.blocks.register('presetsWindow', windowHtml);
        PConf.actions = PConf.actions || {};
        Object.keys(ACTIONS).forEach(function (id) { PConf.actions[id] = ACTIONS[id]; });
        if (PConf.hooks) {
            // The list as the phone handed it over: the setting starts untouched each visit.
            PConf.hooks.onLoad(function (ctx) { ctx.set(PRESETS_KEY, ''); });
            PConf.hooks.onReady(function (ctx) { UI.ctx = ctx; listen(); });
            // Whether the window is open, before anything draws (its pictures draw only while it
            // is: fillLater). The Undo of what was done in it goes with it.
            PConf.hooks.onRender(function (c) {
                var open = Boolean(c && c.dialogs && c.dialogs.indexOf(WINDOW) !== -1);
                if (UI.open && !open) { kit.unflash(UI.toast); }
                UI.open = open;
            });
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
        ERRORS: ERRORS,
        applyToPage: applyToPage
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsPage = api;
    }
})();
