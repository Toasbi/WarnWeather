// src/pkjs/page/settings/saved-presets-page.js — config UI (phone webview) + Node-testable. ES5.
//
// Presets (CONTEXT.md, Saved preset) on the Watchface tab: the switcher under the pinned watch,
// and the All presets window (saved-presets-window.js). What a preset holds, and what New preset,
// Apply and Import make of the settings, is saved-presets-look.js's; which preset is on
// saved-presets-on.js's. This keeps the list, draws the switcher and takes the taps of both.
//
// THE SWITCHER (block 'presetSwitcher', the section 'presets': the first card under the watch,
// scrolling with the page, on every watch; the owner, 13 Dec): the name of the preset the page's
// settings are, ‹ and › on either side, a dot for each preset under it, the one on filled, or where
// more stops than DOTS_MAX would make the dots run past a line, where it is in words ("7 of 22") in
// the dots' place, as high; New preset and All presets under them. A preset is on when an Apply of it would change none of the
// page's settings (saved-presets-on.js). The arrows step through the list, round from the last to
// the first, and apply each preset at once, as its Apply does: the watch above shows it, and
// nothing reaches the watch until Save; Back discards it all, as any change. With no preset on, the
// switcher says Your settings and that they aren't saved as a preset, and Your settings (◇) is the
// first stop before the dots. An arrow away from them keeps the settings (UI.kept), so the arrows
// come back to their look for as long as the page is open (restoreKept); the next arrow away from a
// look that is no preset replaces them. The preset an arrow, an Apply or New preset went to stays
// the one shown while the settings are as it left them or it is on (UI.went), so a look two presets
// share shows the one picked; Your settings' look shows as a preset once one holds it. A screen
// reader hears where the switcher went (the live region, announce).
//
// A SWIPE to the left on the pinned watch or on the switcher steps as › does, one to the right as ‹
// does (swipeEnd; the owner, 13 Dec).
//
// NEW PRESET keeps how the watch looks under a name: its name field takes the button's place, on
// the next free "Preset <n>". Where the list is full, or has no room for the look, the switcher
// says so in its place (saved-presets-on.js roomNow).
//
// The list rides the hidden setting presets (private-settings.js PRESETS_KEY): '' while untouched,
// the list as the page edited it after (copy on write, so Revert puts it back), packed as Save
// hands it back (the onSubmit hook: saved-presets.js packList); the phone takes it out of the
// settings on Save and stores it (settings/adapter/saved-presets-store.js), and hands it back as
// userData.presets, cleaned as it read it (saved-presets-store.js forPage: the stored list is
// untrusted), packed with the app's presets into one text (saved-presets.js pageText), which the page
// unpacks once, before anything reads the list (handed), and takes as it comes. On the page the list
// is that setting's, or else userData's: the stored list, or with none stored (a new install, or one
// that never saved its list) the app's presets (settings/domain/app-presets.js startList), which are
// presets like any other from then on, shown with no label of their own.
//
// ROOM: New preset, Import, Restore and a rename each count the list as the phone would hand it
// next time, beside the app's presets as it handed them, packed (saved-presets.js roomFor, restore,
// fits), and say no where it wouldn't fit saved-presets.js ROOM (an addition leaving SPARE of it
// free), so no list the page saves can take the page's URL past Android's cap, or lose a preset to
// the phone's cut.
//
// RESTORE, in the window's header (the section's labelAction), puts back each of the app's presets
// the list lacks by id (saved-presets.js restore): one renamed is still there. It shows while one is
// missing (the when resolver presetsToRestore). Where the list has no room for one (MAX_PRESETS, or
// ROOM), it stays missing and the window says so, naming it: Restore puts back the ones that fit,
// in the app's order. Like every change in the window, it reaches the phone with Save. The phone
// hands the page every one of the app's presets, whole, beside the list (handed); one the list the
// page opened on held comes back as the page opened it (appList).
/* global INJECTED_USERDATA, INJECTED_SCHEMA, INJECTED_ENV */
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var look = node ? require('./saved-presets-look.js') : window.SavedPresetsLook;
    var presetsOn = node ? require('./saved-presets-on.js') : window.SavedPresetsOn;
    var presetsWindow = node ? require('./saved-presets-window.js') : window.SavedPresetsWindow;
    var SP = node ? require('../layout/screens-page.js') : window.ScreensPage;
    var PW = node ? require('../layout/preview-watch.js') : window.PreviewWatch;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var esc = html.esc;

    var PRESETS_KEY = privateSettings.PRESETS_KEY;
    /** The All presets window's dialog (schema.js sheetId). */
    var WINDOW = 'presetsAll';
    /**
     * The most stops the switcher shows a dot for: more would run past a line on a narrow phone
     * (the dots of 13 px each beside the arrows), so it says where it is in words instead.
     */
    var DOTS_MAX = 12;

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
        room: 'There\'s no room for this preset. To make room, delete a preset first.',
        renameRoom: 'There\'s no room for this name. To make room, delete a preset, or enter a shorter name.'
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

    /**
     * What the switcher and the window show beside the list: mode '' (just the list), 'save' (a
     * new preset's name being typed, in the place `from` names: 'switcher', 'window' or 'yours', the
     * window's row of Your settings), 'rename' (preset `at`'s), 'import' (a text being pasted); the
     * preset whose text shows (copyAt, -1 for none); what's typed (name, text); the last error's
     * code ('restore': Restore found no room for some of the app's presets, those the list still
     * lacks); the Undo of the last Delete or Restore (toast: `at`, the window's row it shows at, -1
     * for its top); the engine's ready context (ctx); the list the page opened on, worked out once
     * (initial); the settings Your settings' look comes back from (kept); the preset an arrow, an
     * Apply or New preset went to, with the settings it left (went: saved-presets-on.js wentTo);
     * whether the switcher's next words are for a screen reader (say: it moved); whether the window
     * is open (open); the app's presets for Restore, worked out once (app); what the phone handed
     * over, unpacked once (handed); what a list costs the phone's text, kept for the list it was
     * counted for (used).
     */
    var UI = { ctx: null, mode: '', from: '', at: -1, copyAt: -1, name: '', text: '', error: '',
        toast: { v: null, t: null }, initial: null, listening: false, kept: null, went: null, say: false,
        open: false, app: null, handed: null, used: { list: null, size: 0 } };

    /** @returns {Object} The engine's functions (PConf.engine), read when needed. */
    function engine() {
        return PConf.engine;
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

    /**
     * @returns {?Object} The page's schema (INJECTED_SCHEMA, a page global set before the scripts
     *   run: the engine's).
     */
    function pageSchema() {
        return (typeof INJECTED_SCHEMA !== 'undefined' && INJECTED_SCHEMA) || null;
    }

    /** @returns {string} The app's version (userData.appVersion), '' for none. */
    function appVersion() {
        var u = pageUserData();
        return (u && u.appVersion) || '';
    }

    /**
     * A list the phone handed over, as the page holds presets (saved-presets-look.js holdList), on
     * this watch (INJECTED_ENV, set before the page's scripts run, as the schema is).
     * @param {Array<Object>} list The presets.
     * @returns {Array<Object>}
     */
    function heldList(list) {
        return look.holdList(pageSchema(), list, INJECTED_ENV);
    }

    /**
     * What the phone handed over (userData.presets: the list and every one of the app's presets,
     * whole, packed together, saved-presets.js pageText), unpacked once, at the first ask: the list
     * the page opened on, as the phone cleaned it ([] for an emptied one), or with none stored the
     * app's presets (saved-presets-store.js forPage); the app's presets, as the room counts them
     * beside the list (saved-presets.js fits); and the text's length, what that list costs. A page
     * handed none (a desktop tool's) has none.
     * @returns {{list: Array<Object>, app: Array<Object>, size: number}}
     */
    function handed() {
        var text, both;
        if (!UI.handed) {
            text = (pageUserData() || {}).presets;
            both = typeof text === 'string' && text ? presets.pageLists(text) : { list: [], app: [] };
            UI.handed = { list: both.list, app: both.app, size: typeof text === 'string' ? text.length : 0 };
        }
        return UI.handed;
    }

    /**
     * The presets the page shows: the list as edited (the presets setting), else the list the
     * page opened on (handed), as the page holds presets (heldList).
     * @param {?Object} S Settings (null: the list the page opened on).
     * @returns {Array<Object>}
     */
    function listOf(S) {
        if (S && Array.isArray(S[PRESETS_KEY])) { return S[PRESETS_KEY]; }
        if (!UI.initial) { UI.initial = heldList(handed().list); }
        return UI.initial;
    }

    /**
     * The app's presets for Restore, in their order, worked out once (UI.app) from what the phone
     * handed over (handed: every one, whole), as the page holds presets (heldList); one the list the
     * page opened on held by its id as the copy the page opened with, under the app's name: so one
     * deleted during the visit comes back as it was.
     * @returns {Array<Object>}
     */
    function appList() {
        var opened;
        if (!UI.app) {
            opened = listOf(null);
            UI.app = handed().app.map(function (p) {
                var copy = opened.filter(function (q) { return q.id === p.id; })[0];
                return copy ? Object.assign({}, copy, { name: p.name }) : heldList([p])[0];
            });
        }
        return UI.app;
    }

    /**
     * Whether one more preset fits the list (saved-presets.js roomFor), counted as the phone would
     * hand them over next time, beside the app's presets as it handed them.
     * @param {Array<Object>} list The presets. @param {Object} preset The one to add.
     * @returns {string} '', 'full' or 'room'.
     */
    function roomFor(list, preset) {
        return presets.roomFor(list, preset, handed().app);
    }

    /**
     * Whether New preset can add a preset to the list (saved-presets.js roomBeside), from what the
     * list costs the phone's text, counted once for each list (UI.used: each edit of it is a new
     * array, writeList), the list the page opened on at the length of the text it came in.
     * @param {Array<Object>} list The presets. @param {Object} preset The one to add.
     * @returns {string} '', 'full' or 'room'.
     */
    function roomToAdd(list, preset) {
        if (UI.used.list !== list) {
            UI.used.list = list;
            UI.used.size = list === UI.initial ? handed().size : presets.packedSize(list, handed().app);
        }
        return presets.roomBeside(list, UI.used.size, preset, handed().app);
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
     * @param {Array<Object>} list Presets.
     * @returns {string[]} Their names.
     */
    function namesOf(list) {
        return list.map(function (p) { return p.name; });
    }

    // ── Which preset is on (saved-presets-on.js) ───────────────────────────

    var check = null;

    /**
     * @returns {Object} The page's on check (saved-presets-on.js create), made at its first use:
     *   over the engine, the screens' page, the hooks, where the switcher is (UI), the room New
     *   preset has (roomToAdd) and the app's version.
     */
    function onCheck() {
        if (!check) {
            check = presetsOn.create({ engine: PConf.engine, screens: SP, hooks: PConf.hooks, ui: UI,
                roomToAdd: roomToAdd, version: appVersion });
        }
        return check;
    }

    /**
     * The on check's state for the settings now (saved-presets-on.js onState), on the page's schema.
     * @param {Object} S Settings.
     * @param {Object} env This watch's env.
     * @returns {Object}
     */
    function stateOf(S, env) {
        return onCheck().onState(S, env, pageSchema());
    }

    /**
     * Where the switcher is for the settings now (saved-presets-on.js currentOf).
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @param {Array<Object>} list The presets.
     * @returns {number} The preset's place, -1 for Your settings.
     */
    function currentNow(S, env, list) {
        return onCheck().currentOf(stateOf(S, env), list);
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
            + errorHtml(UI.mode === 'save' || UI.mode === 'rename' ? UI.error : '') + '</div>';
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
     * Where the switcher is, under its name: a dot for each stop (Your settings' a diamond), the one
     * on filled; past DOTS_MAX stops, in words in the dots' place ("7 of 22", or how many presets
     * there are on Your settings). A screen reader hears it from the name's line (switcher).
     * @param {Array<number>} stops The stops (saved-presets-on.js stopsOf).
     * @param {number} cur Where the switcher is. @param {number} count How many presets there are.
     * @returns {string} HTML
     */
    function stopMarks(stops, cur, count) {
        if (stops.length > DOTS_MAX) {
            return '<span class="prs-at">' + (cur === -1 ? count + ' presets' : (cur + 1) + ' of ' + count) + '</span>';
        }
        return stops.map(function (s) {
            return '<span class="prs-dot' + (s === -1 ? ' yours' : '') + (s === cur ? ' on' : '') + '"></span>';
        }).join('');
    }

    /**
     * The switcher (block 'presetSwitcher'): the preset on, or Your settings and that they aren't
     * saved as one, between ‹ and ›; where it is under them (stopMarks); New preset (its name field
     * while it is named, or why it can't) and All presets. Every other stop's name, and Your settings'
     * line under theirs, sit hidden in the place of the one shown, which keeps the tallest's height: a
     * name of two lines, or a stop without that line, moves neither the arrows nor what is under them
     * as the arrows step.
     * @param {Object} S Settings.
     * @param {Object} ENV The watch's env.
     * @returns {string} HTML
     */
    function switcher(S, ENV) {
        if (!S) { return ''; }
        presetsWindow.ensureStyle();
        var list = listOf(S), st = stateOf(S, ENV), cur = onCheck().currentOf(st, list);
        var stops = onCheck().stopsOf(list, cur);
        var yours = cur === -1, name = yours ? YOURS : list[cur].name, live = stops.length > 1;
        announce(yours ? YOURS + ', not saved as a preset' : name + ', preset ' + (cur + 1) + ' of ' + list.length);
        var others = stops.filter(function (s) { return s !== cur; }).map(function (s) {
            return '<div class="prs-ghost" aria-hidden="true"><div class="prs-gn">' + esc(s === -1 ? YOURS : list[s].name)
                + '</div>' + (s === -1 ? '<div class="prs-gs">' + NOT_SAVED + '</div>' : '') + '</div>';
        }).join('');
        var acts = UI.mode === 'save' && UI.from === 'switcher' ? nameForm('Preset name', presets.nextName(list))
            : newPreset('switcher', onCheck().roomNow(st, list), list)
                + kit.chip('All presets', { 'data-action': 'presetsAll' }, { nav: true });
        return '<div class="prs" role="group" aria-label="Presets"><div class="prs-top">'
            + arrow('presetPrev', 'Previous preset', 'prev', live)
            + '<div class="prs-mid"><div class="prs-head"><div class="prs-now"><div class="prs-name">' + esc(name) + '</div>'
            + (yours ? '<div class="prs-sub">' + NOT_SAVED + '</div>'
                : '<span class="sr-only">Preset ' + (cur + 1) + ' of ' + list.length + '</span>')
            + '</div>' + others + '</div><div class="prs-dots" aria-hidden="true">' + stopMarks(stops, cur, list.length)
            + '</div></div>'
            + arrow('presetNext', 'Next preset', 'next', live)
            + '</div><div class="prs-acts">' + acts + '</div></div>';
    }

    /**
     * The fewest screens the watch draws at a stop of the switcher (saved-presets-on.js
     * fewestScreens): the pinned watch keeps room for them (preview-watch.js keepRoom), so a step
     * of the arrows never moves the switcher under it.
     * @param {Object} S Settings.
     * @param {Object} env This watch's env.
     * @returns {number}
     */
    function roomOf(S, env) {
        var list = listOf(S), st = stateOf(S, env);
        return onCheck().fewestScreens(st, list, onCheck().currentOf(st, list));
    }

    // ── The window (saved-presets-window.js) ───────────────────────────────

    var win = presetsWindow.create({ ui: UI, onCheck: onCheck, stateOf: stateOf, listOf: listOf,
        errorHtml: errorHtml, nameForm: nameForm, newPreset: newPreset,
        YOURS: YOURS, NOT_SAVED: NOT_SAVED, FULL_FOOT: FULL_FOOT, ROOM_FOOT: ROOM_FOOT });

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
     * Apply a preset to the page's settings (saved-presets-on.js appliedSettings, worked out on the
     * settings as Save stores them). The page's settings are written once, last, so a throw on the
     * way leaves them as they were. Then what page modules hold for a later tap goes (the onReplaced
     * hooks: the Undo of a deleted screen would write the screens back over it).
     * @param {Object} S Settings (changed in place).
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {{set: string[], skipped: string[]}} As saved-presets-look.js applyPlan.
     */
    function applyToPage(S, preset, env, schema) {
        var plan = onCheck().appliedSettings(PConf.hooks.runNormalize(S, env), preset, env, schema);
        engine().restoreState(S, plan.next);
        PConf.hooks.runReplaced({ S: S, env: env });
        return { set: plan.set, skipped: plan.skipped };
    }

    /**
     * Your settings' look back on the page: each setting of the look (saved-presets-look.js
     * lookKeys) as the settings kept as the arrows left them held it (UI.kept), its screens as they
     * were, healed as the page holds them (engine heal); every other setting as it is now. Put in
     * place as the engine's Revert does (restoreState, then the onReplaced hooks).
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
        PConf.hooks.runReplaced({ S: S, env: env });
    }

    /**
     * Go to a stop: its look on the page (applyToPage, or restoreKept for Your settings), and the stop
     * kept as the one shown. Going from a look that is no preset keeps the settings first (UI.kept).
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @param {number} from Where the switcher is (currentNow). @param {number} to The stop.
     * @returns {void}
     */
    function goTo(S, env, from, to) {
        var schema = pageSchema(), list = listOf(S);
        if (from === -1 && to !== -1) { UI.kept = Object.assign({}, PConf.hooks.runNormalize(S, env)); }
        closeForms();
        if (to === -1) { restoreKept(S, env, schema); } else { applyToPage(S, list[to], env, schema); }
        onCheck().wentTo(S, to === -1 ? null : list[to]);
        UI.say = true;
    }

    /**
     * An arrow: the next stop (or the one before), round from the last to the first.
     * @param {number} dir 1 for ›, -1 for ‹.
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @returns {(boolean|Object)} The engine's answer: render, with focus on the arrow.
     */
    function stepBy(dir, S, env) {
        var list = listOf(S), cur = currentNow(S, env, list), stops = onCheck().stopsOf(list, cur), at;
        if (stops.length < 2) { return true; }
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
            var list = listOf(S), name = presets.cleanName(UI.name), schema = pageSchema(), preset, why, next;
            if (UI.mode === 'rename' && UI.at >= 0 && UI.at < list.length) {
                next = list.slice();
                next[UI.at] = Object.assign({}, list[UI.at],
                    { name: presets.freeName(list, name || list[UI.at].name, UI.at) });
                // A name may cost the phone's text more (a longer one, or one of wider characters): one
                // that would take the list past ROOM, where the phone would cut it, isn't taken.
                if (next[UI.at].name !== list[UI.at].name && presets.packedSize(next, handed().app) > presets.ROOM) {
                    UI.error = 'renameRoom';
                    return true;
                }
                // The switcher's preset, renamed, is the one it shows still: currentOf finds it by
                // itself, as a look two presets share tells them apart by nothing else.
                if (UI.went && UI.went.preset === list[UI.at]) { UI.went.preset = next[UI.at]; }
                writeList(S, next);
                closeForms();
                return true;
            }
            if (UI.mode !== 'save') { closeForms(); return true; }
            preset = look.makePreset(schema, PConf.hooks.runNormalize(S, env), env,
                presets.freeName(list, name || presets.nextName(list)), appVersion());
            why = roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            onCheck().wentTo(S, preset);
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
            cur = currentNow(S, env, list);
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
            if (i < 0) { return true; }
            goTo(S, env, currentNow(S, env, list), i);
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
            var list = listOf(S), read = look.fromText(pageSchema(), UI.text, env), preset, why;
            if (read.error) { UI.error = read.error; return true; }
            preset = read.preset;
            preset.name = presets.freeName(list, preset.name || presets.nextName(list));
            why = roomFor(list, preset);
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
            var list = listOf(S), before = S[PRESETS_KEY], r = presets.restore(list, appList(), handed().app);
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

    // ── Swiping ────────────────────────────────────────────────────────────

    // A sideways swipe on the pinned watch's pictures or on the switcher's card steps as the arrows
    // do (the owner, 13 Dec: "I also want to be able to swipe through the presets"): to the left the
    // next stop, to the right the one before. A swipe is the setup's (wizard.js): 40 px at least, and
    // half again as far sideways as up or down. An up or down move scrolls the page (pan-y,
    // saved-presets-window.js); a shorter move or a tap is no swipe, so a tap on a screen opens its
    // editor. A touch in a field (the name field) is none either.
    var SWIPE_PX = 40;
    /** Where a swipe starts: the pinned watch's pictures (preview-watch.js) and the switcher's card. */
    var SWIPE_ON = ['.wpv-room', '.wpv', '[data-sec="presets"]'];
    /** Where the touch that may be a swipe went down ({x, y}), null while none may be. */
    var swipeFrom = null;

    /**
     * A touch goes down: one finger on the pinned watch or on the switcher may be a swipe. Each
     * touch starts here, so one cancelled or a second finger leaves none behind.
     * @param {Object} e The touchstart.
     * @returns {void}
     */
    function swipeStart(e) {
        var t = e.target, on = false, i;
        swipeFrom = null;
        if (!e.touches || e.touches.length !== 1 || !t || !t.closest || !t.closest('#scroll')
            || t.closest('input,textarea')) { return; }
        for (i = 0; i < SWIPE_ON.length && !on; i++) { on = Boolean(t.closest(SWIPE_ON[i])); }
        if (on) { swipeFrom = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }
    }

    /**
     * The touch lifts: a swipe is a tap on › or ‹ (ACTIONS), the page drawn again with the focus where
     * it was (a tap puts it on the arrow). With one stop the arrows are off, and nothing happens.
     * @param {Object} e The touchend.
     * @returns {void}
     */
    function swipeEnd(e) {
        var from = swipeFrom, to = e.changedTouches && e.changedTouches[0], dx, dy, step;
        swipeFrom = null;
        if (!from || !to || !UI.ctx) { return; }
        dx = to.clientX - from.x;
        dy = to.clientY - from.y;
        if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(dy)) { return; }
        step = dx < 0 ? ACTIONS.presetNext : ACTIONS.presetPrev;
        if (step(null, UI.ctx.S, UI.ctx.ENV) !== true) { UI.ctx.render(); }
    }

    /**
     * Keep what's typed in the fields (the engine's own inputs carry a setting, these don't), and
     * take Enter in the name field as a tap on its OK (ui.js renameField), as the engine takes Enter
     * on a nav row (navRowKey): the engine runs it, draws the page again and moves the focus. Take a
     * sideways swipe on the pinned watch or the switcher as a tap on an arrow (swipeStart, swipeEnd).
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
            var t = e.target, ok;
            if (!t || !t.getAttribute || t.getAttribute('data-preset-field') !== 'name'
                || !(e.key === 'Enter' || e.keyCode === 13)) { return; }
            ok = t.parentNode && t.parentNode.querySelector
                ? t.parentNode.querySelector('[data-action="presetNameOk"]') : null;
            if (!ok) { return; }
            e.preventDefault();
            ok.click();
        }, true);
        // Passive: no touch on the page waits for them (test/page/layout/config-screen-presets.test.js).
        document.addEventListener('touchstart', swipeStart, { passive: true });
        document.addEventListener('touchend', swipeEnd, { passive: true });
    }

    if (PConf && PConf.whenResolvers) {
        PConf.whenResolvers.register('presetsToRestore', toRestore);
    }
    if (PConf && PConf.blocks && typeof PConf.blocks.register === 'function') {
        PConf.blocks.register('presetSwitcher', switcher);
        PConf.blocks.register('presetsWindow', win.windowHtml);
        PW.keepRoom(roomOf);
        PConf.actions = PConf.actions || {};
        Object.keys(ACTIONS).forEach(function (id) { PConf.actions[id] = ACTIONS[id]; });
        if (PConf.hooks) {
            // The list as the phone handed it over: the setting starts untouched each visit.
            PConf.hooks.onLoad(function (ctx) { ctx.set(PRESETS_KEY, ''); });
            // An edited list rides the Save packed (saved-presets.js packList): as JSON, each of its
            // '"' would cost the URL back to the phone three characters.
            PConf.hooks.onSubmit(function (ctx) {
                var list = ctx.get(PRESETS_KEY);
                if (Array.isArray(list)) { ctx.set(PRESETS_KEY, presets.packList(list)); }
            });
            PConf.hooks.onReady(function (ctx) { UI.ctx = ctx; listen(); });
            // Whether the window is open, before anything draws (its pictures draw only while it
            // is: saved-presets-window.js fillLater). The Undo of what was done in it goes with it.
            PConf.hooks.onRender(function (c) {
                var open = Boolean(c && c.dialogs && c.dialogs.indexOf(WINDOW) !== -1);
                if (UI.open && !open) { kit.unflash(UI.toast); }
                UI.open = open;
            });
            // Revert put every setting back (and so does an Apply, applyToPage): an Undo would
            // write back what came before it, and the forms speak of a list no longer there.
            PConf.hooks.onReplaced(function () {
                kit.unflash(UI.toast);
                closeForms();
                UI.copyAt = -1;
            });
        }
    }

    var api = {
        ERRORS: ERRORS,
        DOTS_MAX: DOTS_MAX,
        applyToPage: applyToPage
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsPage = api;
    }
})();
