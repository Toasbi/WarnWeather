// src/pkjs/page/settings/saved-presets-on.js — config UI (phone webview) + Node-testable. ES5.
//
// Which preset is on, for the presets' switcher and windows (saved-presets-page.js,
// saved-presets-window.js; CONTEXT.md, Saved preset). A preset is on when an Apply of it would
// change none of the page's settings, each side settled as an Apply leaves the page (settle). The
// check is worked out once for each state of the settings (onState, kept for their string with the
// list left out, sigOf): the settings as Save stores them, those settled, and an entry for each
// preset, found again by its look (saved-presets-look.js samePreset: a renamed preset is the same, and
// so is the copy Add to My presets makes of one of the app's), and one for Your settings (entryOf).
// An entry holds whether the preset is on, the settings its Apply leaves, and the windows' pictures
// of them, which the windows draw into it.
//
// Where the switcher is (currentOf): the preset an arrow, an Apply or New preset went to (wentTo)
// while the settings are as it left them or it is on, so a look two presets share shows the one
// picked; else the first preset on, in the list's order; else Your settings, the first stop while no
// preset is on and none is tried, or while their look is kept (stopsOf). A preset tried from Discover
// presets (triedTo) shows while no preset of the list is on and the settings are as its Apply left
// them or it is on (triedOf); it is no stop.
//
// create takes what the check reads (the engine, the screens' page, the hooks, the page's state of the
// switcher and its count of the list's room), so a test runs it in Node with no page
// (test/page/settings/saved-presets-on.test.js).
(function () {
    var node = typeof require !== 'undefined';
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var look = node ? require('./saved-presets-look.js') : window.SavedPresetsLook;

    var PRESETS_KEY = privateSettings.PRESETS_KEY;

    /**
     * @param {Object} o An object. @param {string} k A key.
     * @returns {boolean} Whether o holds k itself.
     */
    function has(o, k) {
        return Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
    }

    /**
     * The settings' state as a string, the list left out: what the on check and the pictures are
     * kept for. Asked a few times a render, of some 900 settings: the list is left out as they are
     * written, with no copy of them made.
     * @param {Object} S Settings.
     * @returns {string}
     */
    function sigOf(S) {
        return JSON.stringify(S, function (k, v) {
            return this === S && k === PRESETS_KEY ? undefined : v;
        });
    }

    /**
     * Whether two states hold the same settings, the list aside. Each side settled (settle): the
     * graphs' item in one form (graph-style-forms.js healItem).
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

    /**
     * A row's entry, empty (entryOf).
     * @param {?Object} preset The preset, null for Your settings.
     * @returns {Object}
     */
    function newEntry(preset) {
        return { values: preset ? preset.values : null, watch: preset ? preset.watch : '',
            version: preset ? preset.version : '', on: null, next: null, tag: '', html: null, ground: '' };
    }

    /**
     * The on check of one page.
     * @param {{engine: Object, screens: Object, hooks: Object, ui: Object,
     *   roomToAdd: function(Array<Object>, Object): string, version: function(): string}} deps What it
     *   reads: the engine's functions (PConf.engine: heal), the screens' page (screens-page.js:
     *   applyModes and MODE_KEYS), the page's hooks (PConf.hooks: runNormalize and healKeys), where the
     *   switcher is (saved-presets-page.js UI: went, the preset an arrow, an Apply or New preset went
     *   to with the settings it left, which wentTo writes; tried, the preset an Apply in Discover
     *   presets tried with the settings it left, which triedTo writes; kept, the settings Your
     *   settings' look comes back from), whether a preset fits the list (saved-presets-page.js
     *   roomToAdd: '', 'full' or 'room') and the app's version a new preset is saved by.
     * @returns {Object} The check's functions, each below.
     */
    function create(deps) {
        var engine = deps.engine, screens = deps.screens, hooks = deps.hooks, ui = deps.ui;
        // The settings settle may move (settles), gathered at the first ask: the page's files have
        // registered every heal by then.
        var settledKeys = null;
        // What the check worked out for one state of the settings (sig), on the page's env and
        // schema: the settings as Save stores them, those settled as an Apply leaves them (base), each
        // preset's entry (of) and Your settings' (yours: entryOf), and whether the look has room in the
        // list (room).
        var ON = { sig: null, env: null, schema: null, stored: null, base: null, of: [], yours: null, room: null };

        /**
         * Whether settle may move a setting: one applyModes may write (screens-page.js MODE_KEYS), or
         * one a heal names (PConf.hooks.healKeys).
         * @param {string} k A setting.
         * @returns {boolean}
         */
        function settles(k) {
            if (!settledKeys) {
                settledKeys = {};
                screens.MODE_KEYS.concat(hooks.healKeys()).forEach(function (h) { settledKeys[h] = true; });
            }
            return has(settledKeys, k);
        }

        /**
         * Settle a state of the settings as an Apply leaves them on the page: its screens and their
         * modes as a screen edit writes them (screens-page.js applyModes: a built-in layout made
         * custom on a watch known to have screens, ensureCustom, then the modes the screens need; Save
         * writes only those two modes), then the heals and the page-only rows read off them again
         * (engine heal), as the page opens. The on check settles both sides alike.
         * @param {Object} state The settings (changed in place).
         * @param {Object} env This watch's env.
         * @param {Object} schema The schema.
         * @returns {void}
         */
        function settle(state, env, schema) {
            screens.applyModes(state, env);
            engine.heal(schema, state, env);
        }

        /**
         * The settings a preset's Apply leaves on the page (saved-presets-page.js applyToPage), worked
         * out on a state of them: the preset's look (saved-presets-look.js applyPlan), settled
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

        /**
         * The check's state for the settings now (ON), worked out anew when they changed: what a
         * render or a tap works out once and hands on (currentOf, roomNow, the window's pictures).
         * @param {Object} S Settings.
         * @param {Object} env This watch's env.
         * @param {Object} schema The schema.
         * @returns {Object} ON.
         */
        function onState(S, env, schema) {
            var sig = sigOf(S);
            if (ON.sig === sig) { return ON; }
            ON.sig = sig;
            ON.env = env;
            ON.schema = schema;
            ON.stored = Object.assign({}, hooks.runNormalize(S, env));
            ON.base = Object.assign({}, ON.stored);
            settle(ON.base, env, schema);
            ON.of = [];
            ON.yours = null;
            ON.room = null;
            return ON;
        }

        /**
         * A row's entry for the settings' state, made on first ask: a preset's, found again by its
         * look (saved-presets-look.js samePreset: a renamed preset is the same), or Your settings'.
         * It holds whether the preset is on (on, null until asked: onFlag), the settings its Apply
         * leaves (next, null until worked out: appliedOf), and the windows' pictures of them
         * (saved-presets-window.js rowPictures): their tag on the page ('' until a window gives it
         * one), their HTML once drawn (null till then) and the ground they are drawn on.
         * @param {Object} st onState's.
         * @param {?Object} preset The preset, null for Your settings.
         * @returns {{values: ?Object, watch: string, version: string, on: ?boolean, next: ?Object,
         *   tag: string, html: ?string, ground: string}}
         */
        function entryOf(st, preset) {
            var i, e;
            if (!preset) {
                if (!st.yours) { st.yours = newEntry(null); }
                return st.yours;
            }
            for (i = 0; i < st.of.length; i++) {
                if (look.samePreset(st.of[i], preset)) { return st.of[i]; }
            }
            e = newEntry(preset);
            st.of.push(e);
            return e;
        }

        /**
         * The settings a preset's Apply leaves on the settings now (appliedSettings), worked out once
         * for their state (entryOf): the on check's and the windows' pictures'. Shared: read them,
         * never change them.
         * @param {Object} st onState's.
         * @param {Object} preset The preset.
         * @returns {Object}
         */
        function appliedOf(st, preset) {
            var e = entryOf(st, preset);
            if (!e.next) { e.next = appliedSettings(st.stored, preset, st.env, st.schema).next; }
            return e.next;
        }

        /**
         * Whether a preset is on: an Apply of it would change none of the page's settings, each side
         * settled (settle). What the Apply would change of the stored settings (saved-presets-look.js
         * applyChanges) answers at once where it can: a setting settle can't move (settles) that it
         * would change rules the preset out, and an Apply that would change none leaves the settings
         * as settled already. Only where it would change settings settle may move is the Apply worked
         * out and settled.
         * @param {Object} st onState's.
         * @param {Object} preset The preset.
         * @returns {boolean}
         */
        function presetIsOn(st, preset) {
            var changes = look.applyChanges(st.schema, st.stored, preset, st.env, function (k) { return !settles(k); });
            return changes === 'some' ? sameSettings(appliedOf(st, preset), st.base) : changes === 'none';
        }

        /**
         * presetIsOn, kept for the settings' state: once a preset (entryOf).
         * @param {Object} st onState's.
         * @param {Object} preset The preset.
         * @returns {boolean}
         */
        function onFlag(st, preset) {
            var e = entryOf(st, preset);
            if (e.on === null) { e.on = presetIsOn(st, preset); }
            return e.on;
        }

        /**
         * Where the switcher is: the preset an arrow, an Apply or New preset went to (ui.went) while
         * the settings are as it left them or it is on, else the first preset on, in the list's order,
         * else -1, Your settings.
         * @param {Object} st onState's.
         * @param {Array<Object>} list The presets.
         * @returns {number} The preset's place, -1 for Your settings.
         */
        function currentOf(st, list) {
            var at = ui.went ? list.indexOf(ui.went.preset) : -1, i;
            if (at !== -1 && (ui.went.sig === st.sig || onFlag(st, ui.went.preset))) { return at; }
            for (i = 0; i < list.length; i++) {
                if (onFlag(st, list[i])) { return i; }
            }
            return -1;
        }

        /**
         * The preset a Discover presets' Apply tried (ui.tried), while the settings are as it left them
         * or it is on: what the switcher shows where currentOf finds no preset of the list.
         * @param {Object} st onState's.
         * @returns {?Object} The preset, null for none.
         */
        function triedOf(st) {
            var t = ui.tried;
            return t && (t.sig === st.sig || onFlag(st, t.preset)) ? t.preset : null;
        }

        /**
         * The switcher's stops: Your settings (-1) first while no preset is on and none is tried, or
         * while their look is kept (ui.kept), then every preset's place. A tried preset is no stop.
         * @param {Array<Object>} list The presets.
         * @param {number} cur Where the switcher is (currentOf).
         * @param {?Object} tried The preset tried (triedOf), null for none.
         * @returns {number[]}
         */
        function stopsOf(list, cur, tried) {
            var out = (cur === -1 && !tried) || ui.kept ? [-1] : [], i;
            for (i = 0; i < list.length; i++) { out.push(i); }
            return out;
        }

        /**
         * Keep the preset an arrow, an Apply or New preset went to, with the settings it left
         * (ui.went); a preset tried before shows no more. Your settings keep none: their look shows as
         * a preset once one holds it.
         * @param {Object} S Settings (as it left them).
         * @param {?Object} preset The preset, null for Your settings.
         * @returns {void}
         */
        function wentTo(S, preset) {
            ui.went = preset ? { sig: sigOf(S), preset: preset } : null;
            ui.tried = null;
        }

        /**
         * Keep the preset a Discover presets' Apply tried, with the settings it left (ui.tried); the
         * preset the switcher went to before shows no more.
         * @param {Object} S Settings (as it left them).
         * @param {Object} preset The preset.
         * @returns {void}
         */
        function triedTo(S, preset) {
            ui.went = null;
            ui.tried = { sig: sigOf(S), preset: preset };
        }

        /**
         * Whether New preset can add the look now, and if not why: the preset it would save
         * (saved-presets-look.js makePreset, under the name it starts with) beside the list
         * (deps.roomToAdd), kept for the settings' state and the list.
         * @param {Object} st onState's.
         * @param {Array<Object>} list The presets.
         * @returns {string} '', 'full' or 'room'.
         */
        function roomNow(st, list) {
            if (list.length >= presets.MAX_PRESETS) { return 'full'; }
            if (!st.room || st.room.list !== list) {
                st.room = { list: list, why: deps.roomToAdd(list, look.makePreset(st.schema, st.stored, st.env,
                    presets.nextName(list), deps.version())) };
            }
            return st.room.why;
        }

        return {
            appliedSettings: appliedSettings,
            onState: onState,
            entryOf: entryOf,
            appliedOf: appliedOf,
            onFlag: onFlag,
            currentOf: currentOf,
            triedOf: triedOf,
            stopsOf: stopsOf,
            wentTo: wentTo,
            triedTo: triedTo,
            roomNow: roomNow
        };
    }

    var api = {
        sigOf: sigOf,
        sameSettings: sameSettings,
        create: create
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsOn = api;
    }
})();
