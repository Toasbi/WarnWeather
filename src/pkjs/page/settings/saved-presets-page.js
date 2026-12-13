// src/pkjs/page/settings/saved-presets-page.js — config UI (phone webview) + Node-testable. ES5.
//
// Presets (CONTEXT.md, Saved preset) on the Watchface tab: the switcher over the pinned watch, the
// Presets card, and the My presets and Discover presets windows (saved-presets-window.js). What a
// preset holds, and what New preset, Apply and Import make of the settings, is
// saved-presets-look.js's; which preset is on saved-presets-on.js's. This keeps the list, draws the
// switcher and the card's New preset, and takes the taps of all of them.
//
// THE SWITCHER (block 'presetSwitcher', the tab's abovePin: over the pinned watch, scrolling away
// with the page, on every watch; the owner's pick, 13 Dec): the name of the preset the page's
// settings are, on one line, and under it where it is in My presets ("2 of 6"), between ‹ and ›. A
// preset is on when an Apply of it would change none of the page's settings (saved-presets-on.js).
// The arrows step through the list, round from the last to the first, and apply each preset at
// once, as its Apply does: the watch under them shows it, and nothing reaches the watch until Save;
// Back discards it all, as any change. With no preset on, the switcher says Your settings and that
// they aren't saved as a preset, and Your settings is the first stop. An arrow away from them keeps
// the settings (UI.kept), so the arrows come back to their look for as long as the page is open
// (restoreKept); the next arrow away from a look that is no preset replaces them. The preset an
// arrow, an Apply or New preset went to stays the one shown while the settings are as it left them
// or it is on (UI.went), so a look two presets share shows the one picked; Your settings' look shows
// as a preset once one holds it. A preset Discover presets' Apply tried (UI.tried) shows its name and
// that it isn't in My presets while no preset of the list is on; it is no stop: the next arrow goes
// on from Your settings' place. With My presets empty and nothing tried, the switcher draws nothing.
// A screen reader hears where the switcher went (the live region, announce).
//
// A SWIPE to the left on the pinned watch or on the switcher steps as › does, one to the right as ‹
// does (swipeEnd; the owner, 13 Dec). The hint under the watch says so while a swipe goes somewhere
// (preview-watch.js swipeHint).
//
// THE PRESETS CARD (schema.js, section 'presets'): My presets with how many there are and Discover
// presets, which open their windows, and New preset (block 'presetsNew'), which keeps how the watch
// looks under a name: its name field takes the row's place, on the next free "Preset <n>". Where the
// list is full, or has no room for the look, the card says so in its place (roomNow). My presets' top
// has New preset too.
//
// DISCOVER PRESETS shows presets to try in sections (sections: From WarnWeather, the app's presets of
// this watch, settings/domain/app-presets.js forWatch). Its Apply tries one (UI.tried) as an arrow
// does, nothing saved; Add to My presets adds a copy under the same name (one no preset has:
// saved-presets.js freeName), which keeps the app's preset's id and the watch it was made for (this
// one, or none on a watch the page doesn't know, which gets the presets made for none: app-presets.js
// forWatch), so Discover presets on that watch says it is in My presets (saved-presets.js holdsCopy);
// a copy saved on another watch is that watch's. On a watch with none (aplite) the card has no
// Discover presets row (discoverHas).
//
// The list rides the hidden setting presets (private-settings.js PRESETS_KEY): '' while untouched,
// the list as the page edited it after (copy on write, so Revert puts it back), packed as Save
// hands it back (the onSubmit hook: saved-presets.js packList); the phone takes it out of the
// settings on Save and stores it (settings/adapter/saved-presets-store.js), and hands it back as
// userData.presets, cleaned as it read it (saved-presets-store.js forPage: the stored list is
// untrusted), packed (saved-presets.js listText), and the app's presets apart from it, packed too
// (userData.appPresets), which the page unpacks once, before anything reads them (handed), and takes
// as they come. On the page the list is that setting's, or else userData's: the stored list, or with
// none stored (a new install) none.
//
// ROOM: New preset, Import, Add to My presets and a rename each count the list as the phone would
// hand it next time, packed (saved-presets.js withPreset, editFits), and say no where it wouldn't
// fit saved-presets.js ROOM with SPARE of it free, but a rename whose text is no longer than before;
// so no list the page saves can take the page's URL past Android's cap, or lose a preset to the
// phone's cut. The list's room is the same on every watch, whatever app's presets each has. The
// count of the list a tap stores is kept (writeList), and so is that of the list the page opened on
// (usedOf): a list is packed once.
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
    /** The windows' dialogs (schema.js sheetId). */
    var MINE = 'myPresets', DISCOVER = 'discoverPresets';

    var YOURS = 'Your settings';
    var NOT_SAVED = 'Not saved as a preset';
    var NOT_MINE = 'Not in My presets';
    /** Discover presets' section of the app's presets: its heading. */
    var FROM_APP = 'From WarnWeather';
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
    var FULL_FOOT = 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To save or add '
        + 'another, delete one first.';
    var ROOM_FOOT = 'There\'s no room to save how the watch looks as a preset. To make room, delete a preset.';

    /**
     * What the switcher, the card and the windows show beside the list: mode '' (just the list),
     * 'save' (a new preset's name being typed, in the place `from` names: 'card' or 'window'),
     * 'rename' (preset `at`'s), 'import' (a text being pasted), 'add' (Add to My presets of Discover
     * presets' row `at` found no room); the preset whose text shows (copyAt, -1 for none); what's
     * typed (name, text); the last error's code; the Undo of the last Delete (toast: `at`, the
     * window's row it shows at); the engine's ready context (ctx); the list the page opened on, worked
     * out once (initial); the settings Your settings' look comes back from (kept); the preset an
     * arrow, an Apply or New preset went to, with the settings it left (went), and the one Discover
     * presets' Apply tried (tried: saved-presets-on.js wentTo, triedTo); whether the switcher's next
     * words are for a screen reader (say: it moved); which window is open (open: its dialog, '' for
     * none); the app's presets as the page holds them, worked out once (app); what the phone handed
     * over, unpacked once (handed); what a list costs the phone's text, kept for the list it was
     * counted for (used); whether New preset has room, kept for the settings' state and the list it
     * was asked for (room); the text Copy gave, kept for its preset while its box shows it (copied).
     */
    var UI = { ctx: null, mode: '', from: '', at: -1, copyAt: -1, name: '', text: '', error: '',
        toast: { v: null, t: null }, initial: null, listening: false, kept: null, went: null, tried: null,
        say: false, open: '', app: null, handed: null, used: { list: null, size: 0 },
        room: { sig: null, list: null, why: '' }, copied: { preset: null, text: '' } };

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
     * What the phone handed over, unpacked once, at the first ask: the list the page opened on
     * (userData.presets, packed: saved-presets.js listText), as the phone cleaned it ([] with none
     * stored, or an emptied one), and its text's length, what that list costs; and every one of the
     * app's presets of this watch, whole (userData.appPresets, packed as a list), which Discover
     * presets shows. The phone made both, so the page trusts them (docs/adr/0005). A page handed none
     * (a desktop tool's) has none. The look's plans are kept for the list at its longest and these
     * (saved-presets-look.js keepPlans).
     * @returns {{list: Array<Object>, app: Array<Object>, size: number}}
     */
    function handed() {
        var u, text, app;
        if (!UI.handed) {
            u = pageUserData() || {};
            text = typeof u.presets === 'string' ? u.presets : '';
            app = typeof u.appPresets === 'string' ? u.appPresets : '';
            UI.handed = { list: text ? presets.unpackList(text) : [], app: app ? presets.unpackList(app) : [],
                size: text.length };
            look.keepPlans(UI.handed.app.length);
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
     * The app's presets as the page holds presets (heldList), in their order, worked out once
     * (UI.app) from what the phone handed over (handed).
     * @returns {Array<Object>}
     */
    function appList() {
        if (!UI.app) { UI.app = heldList(handed().app); }
        return UI.app;
    }

    /**
     * Discover presets' sections, each a heading over presets to try, with an id their rows' taps
     * name them by: the app's presets of this watch (From WarnWeather) now; others may join them. A
     * section with none isn't one: aplite's app's presets are none.
     * @returns {Array<{id: string, heading: string, presets: Array<Object>}>}
     */
    function sections() {
        return [{ id: 'app', heading: FROM_APP, presets: appList() }].filter(function (sec) {
            return sec.presets.length > 0;
        });
    }

    /**
     * Whether Discover presets has presets to try (when resolver discoverHas): its row on the
     * Presets card shows on a watch whose app's presets the phone handed over, not on aplite, which
     * has none. Asked of what was handed over, as it came: the presets are held (appList) only once
     * the window shows them.
     * @returns {boolean}
     */
    function discoverHas() {
        return handed().app.length > 0;
    }

    /**
     * A preset of Discover presets by the place its row's tap names ('<section id>/<place>').
     * @param {*} arg The row's action argument.
     * @returns {?Object} The preset, null for none.
     */
    function discoverOf(arg) {
        var m = /^([a-z]+)\/(\d+)$/.exec(String(arg)), sec;
        if (!m) { return null; }
        sec = sections().filter(function (s) { return s.id === m[1]; })[0];
        return sec && sec.presets[Number(m[2])] || null;
    }

    /**
     * What a list costs the phone's text (saved-presets.js packedSize), counted once for each list
     * (UI.used: each edit of it is a new array, which writeList keeps the tap's count of), the list
     * the page opened on at the length of the text it came in.
     * @param {Array<Object>} list The presets.
     * @returns {number} Characters, of saved-presets.js ROOM.
     */
    function usedOf(list) {
        if (UI.used.list !== list) {
            UI.used.list = list;
            UI.used.size = list === UI.initial ? handed().size : presets.packedSize(list);
        }
        return UI.used.size;
    }

    /**
     * A preset's text, as Copy gives it (saved-presets.js toText), packed at the tap and kept for the
     * preset (UI.copied), which the box under its row shows at every render while it is open.
     * @param {Object} preset The preset.
     * @returns {string}
     */
    function textOf(preset) {
        if (UI.copied.preset !== preset) {
            UI.copied.preset = preset;
            UI.copied.text = presets.toText(preset);
        }
        return UI.copied.text;
    }

    // ── Which preset is on (saved-presets-on.js) ───────────────────────────

    var check = null;

    /**
     * @returns {Object} The page's on check (saved-presets-on.js create), made at its first use:
     *   over the engine, the screens' page, the hooks and where the switcher is (UI).
     */
    function onCheck() {
        if (!check) {
            check = presetsOn.create({ engine: PConf.engine, screens: SP, hooks: PConf.hooks, ui: UI });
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
     * Whether New preset can add the look now, and if not why: the preset it would save
     * (saved-presets-look.js makePreset, under the name it starts with) beside the list, from what
     * the list costs the phone's text (saved-presets.js roomBeside, usedOf), kept for the settings'
     * state and the list (UI.room).
     * @param {Object} st The on check's state for the settings now (stateOf).
     * @param {Array<Object>} list The presets.
     * @returns {string} '', 'full' or 'room'.
     */
    function roomNow(st, list) {
        if (list.length >= presets.MAX_PRESETS) { return 'full'; }
        if (UI.room.sig !== st.sig || UI.room.list !== list) {
            UI.room.sig = st.sig;
            UI.room.list = list;
            UI.room.why = presets.roomBeside(list, usedOf(list), look.makePreset(st.schema, st.stored, st.env,
                presets.nextName(list), appVersion()));
        }
        return UI.room.why;
    }

    /**
     * Where the switcher is for the settings now: the preset of the list (saved-presets-on.js
     * currentOf: -1 for none), the preset tried while none of the list is on (triedOf), the stops its
     * arrows go to (stopsOf), and whether an arrow goes anywhere (live: from a tried preset, which is
     * no stop, any stop will do).
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @returns {{list: Array<Object>, cur: number, tried: ?Object, stops: number[], live: boolean}}
     */
    function whereNow(S, env) {
        var list = listOf(S), st = stateOf(S, env), cur = onCheck().currentOf(st, list);
        var tried = cur === -1 ? onCheck().triedOf(st) : null, stops = onCheck().stopsOf(list, cur, tried);
        return { list: list, cur: cur, tried: tried, stops: stops, live: tried ? stops.length > 0 : stops.length > 1 };
    }

    /**
     * Whether a swipe on the pinned watch changes the preset (preview-watch.js swipeHint): the
     * switcher shows, and its arrows go somewhere.
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @returns {boolean}
     */
    function swipes(S, env) {
        var w = whereNow(S, env);
        return (w.list.length > 0 || Boolean(w.tried)) && w.live;
    }

    // ── The parts the card and the windows share ───────────────────────────

    /**
     * An error under what it is about.
     * @param {string} code The error's code (ERRORS), '' for none.
     * @returns {string} HTML, '' for none.
     * @throws {Error} For a code the page has no words for: an error it would say nothing about.
     */
    function errorHtml(code) {
        if (!code) { return ''; }
        if (!ERRORS[code]) { throw new Error('The presets have no words for the error ' + code); }
        return '<div class="pr-err" role="alert">' + esc(ERRORS[code]) + '</div>';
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
     * The switcher (block 'presetSwitcher', the Watchface tab's abovePin): the preset on, or the
     * one tried, or Your settings, on one line between ‹ and ›, and under it where it is in My
     * presets ("2 of 6"), that it isn't in My presets, or that Your settings aren't saved as a
     * preset. Nothing while My presets is empty and nothing is tried.
     * @param {Object} S Settings.
     * @param {Object} ENV The watch's env.
     * @returns {string} HTML
     */
    function switcher(S, ENV) {
        if (!S) { return ''; }
        presetsWindow.ensureStyle();
        var w = whereNow(S, ENV), name, sub;
        if (w.tried) {
            name = w.tried.name;
            sub = NOT_MINE;
        } else if (w.cur === -1) {
            name = YOURS;
            sub = NOT_SAVED;
        } else {
            name = w.list[w.cur].name;
            sub = (w.cur + 1) + ' of ' + w.list.length;
        }
        announce(name + ', ' + (w.tried ? 'not in My presets' : w.cur === -1 ? 'not saved as a preset'
            : 'preset ' + sub));
        if (!w.list.length && !w.tried) { return ''; }
        return '<div class="prs" role="group" aria-label="Presets">'
            + arrow('presetPrev', 'Previous preset', 'prev', w.live)
            + '<div class="prs-mid"><div class="prs-name">' + esc(name) + '</div><div class="prs-sub">' + esc(sub)
            + '</div></div>' + arrow('presetNext', 'Next preset', 'next', w.live) + '</div>';
    }

    // ── The Presets card's New preset ──────────────────────────────────────

    /**
     * The Presets card's New preset (block 'presetsNew'): a list's New row, its name field while it is
     * named, or why the list takes no more, in a list of the card's own (as the Screens card's Add
     * screen).
     * @param {Object} S Settings.
     * @param {Object} ENV The watch's env.
     * @returns {string} HTML
     */
    function cardNew(S, ENV) {
        if (!S) { return ''; }
        presetsWindow.ensureStyle();
        var list = listOf(S), why = roomNow(stateOf(S, ENV), list), row;
        if (UI.mode === 'save' && UI.from === 'card') {
            row = '<div class="ui-row pr-form-row">' + nameForm('Preset name', presets.nextName(list)) + '</div>';
        } else if (why) {
            row = '<div class="ui-row ui-foot">' + esc(why === 'full' ? FULL_FOOT : ROOM_FOOT) + '</div>';
        } else {
            row = kit.newRow('New preset', '', { 'data-action': 'presetSave', 'data-action-arg': 'card' });
        }
        return '<div class="blockrow"><div class="ui-list">' + row + '</div></div>';
    }

    /**
     * My presets' count, on its row of the Presets card (hint resolver presetsCount).
     * @param {Object} S Settings.
     * @returns {string}
     */
    function countOf(S) {
        return String(listOf(S).length);
    }

    // ── The windows (saved-presets-window.js) ──────────────────────────────

    var win = presetsWindow.create({ ui: UI, onCheck: onCheck, stateOf: stateOf, listOf: listOf,
        sections: sections, roomNow: roomNow, textOf: textOf, errorHtml: errorHtml, nameForm: nameForm,
        FULL_FOOT: FULL_FOOT, ROOM_FOOT: ROOM_FOOT });

    // ── The taps ───────────────────────────────────────────────────────────

    /** @returns {void} Draw the page again, after a timer's change. */
    function repaint() {
        if (UI.ctx) { UI.ctx.render(); }
    }

    /**
     * Show what a tap did, with an Undo for as long as it shows.
     * @param {string} text What happened. @param {function(): void} undo Puts it back.
     * @param {number} at The window's row it shows at.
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
     * Store an edited list (copy on write: the setting takes a new array each time), with what it
     * costs where the tap counted it (UI.used: usedOf), so the render after doesn't count it again.
     * @param {Object} S Settings. @param {Array<Object>} list The list.
     * @param {number} [size] What it costs (saved-presets.js packedSize), where the tap counted it.
     * @returns {void}
     */
    function writeList(S, list, size) {
        S[PRESETS_KEY] = list.slice();
        if (typeof size === 'number') {
            UI.used.list = S[PRESETS_KEY];
            UI.used.size = size;
        }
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
     * Keep the settings as Your settings' look (UI.kept), as an arrow or an Apply leaves them for a
     * preset: only from Your settings, so a look that is a preset, or one tried, is never kept.
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @param {Object} w Where the switcher is (whereNow).
     * @returns {void}
     */
    function keepYours(S, env, w) {
        if (w.cur === -1 && !w.tried) { UI.kept = Object.assign({}, PConf.hooks.runNormalize(S, env)); }
    }

    /**
     * Go to a stop: its look on the page (applyToPage, or restoreKept for Your settings), and the stop
     * kept as the one shown. Going from Your settings keeps them first (keepYours).
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @param {Object} w Where the switcher is (whereNow). @param {number} to The stop.
     * @returns {void}
     */
    function goTo(S, env, w, to) {
        var schema = pageSchema();
        if (to !== -1) { keepYours(S, env, w); }
        closeForms();
        if (to === -1) { restoreKept(S, env, schema); } else { applyToPage(S, w.list[to], env, schema); }
        onCheck().wentTo(S, to === -1 ? null : w.list[to]);
        UI.say = true;
    }

    /**
     * An arrow: the next stop (or the one before), round from the last to the first. From a preset
     * tried, which is no stop, it goes on from Your settings' place: › to the stop after it, ‹ to the
     * last.
     * @param {number} dir 1 for ›, -1 for ‹.
     * @param {Object} S Settings. @param {Object} env This watch's env.
     * @returns {(boolean|Object)} The engine's answer: render, with focus on the arrow.
     */
    function stepBy(dir, S, env) {
        var w = whereNow(S, env), n = w.stops.length, to;
        if (!w.live) { return true; }
        if (w.tried) {
            to = dir > 0 ? w.stops[w.stops[0] === -1 && n > 1 ? 1 : 0] : w.stops[n - 1];
        } else {
            to = w.stops[(w.stops.indexOf(w.cur) + dir + n) % n];
        }
        goTo(S, env, w, to);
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

    /**
     * The Undo of a Delete after something else was done in the list (a rename, a preset added): the
     * deleted preset back at its place in the list as it is now, so what was done stays; unless the
     * list holds it again (saved-presets.js holdsCopy), or has no room for it now: MAX_PRESETS, or a
     * text past what an addition may fill and longer than before the Delete (saved-presets.js
     * editFits).
     * @param {Object} S Settings.
     * @param {Array<Object>} old The list before the Delete.
     * @param {number} at The deleted preset's place in it.
     * @returns {void}
     */
    function putBack(S, old, at) {
        var list = listOf(S), gone = old[at], next, size;
        if (list.indexOf(gone) !== -1 || presets.holdsCopy(list, gone) || list.length >= presets.MAX_PRESETS) { return; }
        at = Math.min(at, list.length);
        next = list.slice(0, at).concat([gone], list.slice(at));
        size = presets.packedSize(next);
        if (presets.editFits(size, usedOf(old))) { writeList(S, next, size); }
    }

    /** Where focus goes once a name field or the import box closes: what opened it, else the way on. */
    var AFTER_FORM = ['[data-action="presetSave"]', '[data-action="presetImport"]', '[data-edit-sheet="' + MINE + '"]'];

    var ACTIONS = {
        /** ‹: the stop before. */
        presetPrev: function (arg, S, env) {
            return stepBy(-1, S, env);
        },
        /** ›: the next stop. */
        presetNext: function (arg, S, env) {
            return stepBy(1, S, env);
        },
        /** New preset: its name field where it was tapped, on the next free "Preset <n>". */
        presetSave: function (arg, S) {
            closeForms();
            UI.mode = 'save';
            UI.from = arg === 'window' ? 'window' : 'card';
            UI.name = presets.nextName(listOf(S));
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** OK in the name field: save the new preset, the one on from now on, or rename one. */
        presetNameOk: function (arg, S, env) {
            var list = listOf(S), name = presets.cleanName(UI.name), schema = pageSchema(), preset, add, next, size;
            if (UI.mode === 'rename' && UI.at >= 0 && UI.at < list.length) {
                next = list.slice();
                next[UI.at] = Object.assign({}, list[UI.at],
                    { name: presets.freeName(list, name || list[UI.at].name, UI.at) });
                // A name may cost the phone's text more (a longer one, or one of wider characters): one
                // that would take the list past what an addition may fill isn't taken, unless the text
                // gets no longer (saved-presets.js editFits), so no Delete after it can take the list
                // past ROOM, where the phone would cut it. The same name costs what it did.
                size = next[UI.at].name === list[UI.at].name ? usedOf(list) : presets.packedSize(next);
                if (!presets.editFits(size, usedOf(list))) {
                    UI.error = 'renameRoom';
                    return true;
                }
                // The switcher's preset, renamed, is the one it shows still: currentOf finds it by
                // itself, as a look two presets share tells them apart by nothing else.
                if (UI.went && UI.went.preset === list[UI.at]) { UI.went.preset = next[UI.at]; }
                writeList(S, next, size);
                closeForms();
                return true;
            }
            if (UI.mode !== 'save') { closeForms(); return true; }
            preset = look.makePreset(schema, PConf.hooks.runNormalize(S, env), env,
                presets.freeName(list, name || presets.nextName(list)), appVersion());
            add = presets.withPreset(list, preset);
            if (add.why) { UI.error = add.why; return true; }
            writeList(S, add.list, add.size);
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
        /**
         * A row's ×: the preset goes, with an Undo where its row was. The Undo puts the list back as it
         * was, the setting untouched if it was, while nothing else was done in it; else the preset
         * alone (putBack).
         */
        presetDelete: function (arg, S, env) {
            var list = listOf(S), i = indexOf(arg, list), before = S[PRESETS_KEY], cur, left;
            if (i < 0) { return true; }
            cur = whereNow(S, env).cur;
            closeForms();
            UI.copyAt = -1;
            writeList(S, list.slice(0, i).concat(list.slice(i + 1)));
            left = S[PRESETS_KEY];
            toast(list[i].name + ' deleted.', function () {
                if (S[PRESETS_KEY] === left) { S[PRESETS_KEY] = before; } else { putBack(S, list, i); }
            }, presetsWindow.rowOrder(list.length, cur).indexOf(i));
            return { focus: ['.ui-undo'] };
        },
        /** My presets' Apply (or a tap on a row's pictures): the preset's look on the page; the window closes. */
        presetApply: function (arg, S, env) {
            var w = whereNow(S, env), i = indexOf(arg, w.list);
            if (i < 0) { return true; }
            goTo(S, env, w, i);
            return UI.open ? { back: true } : true;
        },
        /**
         * Discover presets' Apply (or a tap on a row's pictures): the preset tried on the page, as an
         * arrow puts one there, nothing saved; the window closes.
         */
        presetTry: function (arg, S, env) {
            var preset = discoverOf(arg), w;
            if (!preset) { return true; }
            w = whereNow(S, env);
            keepYours(S, env, w);
            closeForms();
            applyToPage(S, preset, env, pageSchema());
            onCheck().triedTo(S, preset);
            UI.say = true;
            return UI.open ? { back: true } : true;
        },
        /** Discover presets' Add to My presets: a copy at the list's end, or the row says why not. */
        presetAdd: function (arg, S) {
            var list = listOf(S), preset = discoverOf(arg), add;
            closeForms();
            if (!preset || presets.holdsCopy(list, preset)) { return true; }
            add = presets.withPreset(list, Object.assign({}, preset, { name: presets.freeName(list, preset.name) }));
            if (add.why) {
                UI.mode = 'add';
                UI.at = String(arg);
                UI.error = add.why;
                return true;
            }
            writeList(S, add.list, add.size);
            return { focus: ['[data-pr-in="' + String(arg) + '"]'] };
        },
        /** A row's Copy: its text to the clipboard, and in a box to select. */
        presetCopy: function (arg, S) {
            var list = listOf(S), i = indexOf(arg, list), text;
            if (i < 0) { return true; }
            closeForms();
            UI.copyAt = i;
            text = textOf(list[i]);
            if (typeof PConf.copyText === 'function') { PConf.copyText(text); }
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
            var list = listOf(S), read = look.fromText(pageSchema(), UI.text, env), preset, add;
            if (read.error) { UI.error = read.error; return true; }
            preset = read.preset;
            preset.name = presets.freeName(list, preset.name || presets.nextName(list));
            add = presets.withPreset(list, preset);
            if (add.why) { UI.error = add.why; return true; }
            writeList(S, add.list, add.size);
            closeForms();
            UI.text = '';
            return { focus: AFTER_FORM };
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

    // A sideways swipe on the pinned watch's pictures or on the switcher steps as the arrows do (the
    // owner, 13 Dec: "I also want to be able to swipe through the presets"): to the left the next
    // stop, to the right the one before. A swipe is the setup's (wizard.js): 40 px at least, and half
    // again as far sideways as up or down. An up or down move scrolls the page (pan-y,
    // saved-presets-window.js); a shorter move or a tap is no swipe, so a tap on a screen opens its
    // editor. A touch in a field is none either.
    var SWIPE_PX = 40;
    /** Where a swipe starts: the pinned watch's pictures (preview-watch.js) and the switcher. */
    var SWIPE_ON = ['.wpv', '.prs'];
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
     * it was (a tap puts it on the arrow). With nowhere to go the arrows are off, and nothing happens.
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

    if (PConf && PConf.hintResolvers) {
        PConf.hintResolvers.register('presetsCount', countOf);
    }
    if (PConf && PConf.whenResolvers) {
        PConf.whenResolvers.register('discoverHas', discoverHas);
    }
    if (PConf && PConf.blocks && typeof PConf.blocks.register === 'function') {
        PConf.blocks.register('presetSwitcher', switcher);
        PConf.blocks.register('presetsNew', cardNew);
        PConf.blocks.register('myPresets', win.myHtml);
        PConf.blocks.register('discoverPresets', win.discoverHtml);
        PW.swipeHint(swipes);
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
            // Which window is open, before anything draws (its pictures draw only while it is:
            // saved-presets-window.js fillLater). One that opens does so with no form open and no
            // text shown; the Undo of what was done in one goes as it closes.
            PConf.hooks.onRender(function (c) {
                var dialogs = (c && c.dialogs) || [];
                var open = dialogs.indexOf(MINE) !== -1 ? MINE : dialogs.indexOf(DISCOVER) !== -1 ? DISCOVER : '';
                if (open && open !== UI.open) {
                    closeForms();
                    UI.copyAt = -1;
                }
                if (UI.open && open !== UI.open) { kit.unflash(UI.toast); }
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
        applyToPage: applyToPage
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsPage = api;
    }
})();
