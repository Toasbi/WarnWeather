// src/pkjs/page/settings/saved-presets-on.js — config UI (phone webview) + Node-testable. ES5.
//
// Which preset is on, for the presets' switcher and window (saved-presets-page.js,
// saved-presets-window.js; CONTEXT.md, Saved preset). A preset is on when an Apply of it would
// change none of the page's settings, each side settled as an Apply leaves the page (settle). The
// check is worked out once for each state of the settings (onState, kept for their string with the
// list left out, sigOf): the settings as Save stores them, those settled, and an entry for each
// preset, found again by its look (saved-presets-look.js samePreset: a renamed preset is the same),
// and one for Your settings (entryOf). An entry holds whether the preset is on, the settings its
// Apply leaves, and the window's pictures of them, which the window draws into it.
//
// Where the switcher is (currentOf): the preset an arrow, an Apply or New preset went to (wentTo)
// while the settings are as it left them or it is on, so a look two presets share shows the one
// picked; else the first preset on, in the list's order; else Your settings, the first stop while
// no preset is on or their look is kept (stopsOf). How many screens the watch draws at each stop
// (screensAt), and the fewest of them (fewestScreens), which the pinned watch keeps room for.
//
// create takes what the check reads (the engine, the screens' page, the hooks, the page's state of the
// switcher and its count of the list's room), so a test runs it in Node with no page
// (test/page/settings/saved-presets-on.test.js).
(function () {
    var node = typeof require !== 'undefined';
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var look = node ? require('./saved-presets-look.js') : window.SavedPresetsLook;
    var VC = node ? require('../../layout/domain/view-cycle.js') : window.VIEW_CYCLE;

    var PRESETS_KEY = privateSettings.PRESETS_KEY;
    /**
     * The settings the number of screens follows (view-cycle.js resolveViewCycle: a custom layout's
     * count, or a built-in layout's cycle, which its modes decide); the rest of the look only fills
     * them.
     */
    var COUNT_KEYS = ['layoutPreset', 'viewCount', 'topViewMode', 'healthMode', 'radarMode'];

    /**
     * @param {Object} o An object. @param {string} k A key.
     * @returns {boolean} Whether o holds k itself.
     */
    function has(o, k) {
        return Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
    }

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
            version: preset ? preset.version : '', on: null, next: null, screens: 0, tag: '', html: null, ground: '' };
    }

    /**
     * The on check of one page.
     * @param {{engine: Object, screens: Object, hooks: Object, ui: Object,
     *   roomToAdd: function(Array<Object>, Object): string, version: function(): string}} deps What it
     *   reads: the engine's functions (PConf.engine: heal), the screens' page (screens-page.js:
     *   applyModes and MODE_KEYS), the page's hooks (PConf.hooks: runNormalize and healKeys), where the
     *   switcher is (saved-presets-page.js UI: went, the preset an arrow, an Apply or New preset went
     *   to with the settings it left, which wentTo writes; kept, the settings Your settings' look comes
     *   back from), whether a preset fits the list (saved-presets-page.js roomToAdd: '', 'full' or
     *   'room') and the app's version a new preset is saved by.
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
         * leaves (next, null until worked out: appliedOf), how many screens they make (screens, 0
         * until asked: screensAt), and the window's pictures of them (saved-presets-window.js
         * rowPictures): their tag on the page ('' until the window gives it one), their HTML once
         * drawn (null till then) and the ground they are drawn on.
         * @param {Object} st onState's.
         * @param {?Object} preset The preset, null for Your settings.
         * @returns {{values: ?Object, watch: string, version: string, on: ?boolean, next: ?Object,
         *   screens: number, tag: string, html: ?string, ground: string}}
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
         * for their state (entryOf): the on check's and the window's pictures'. Shared: read them,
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
         * settled (settle). A setting an Apply puts back to its default that is off it rules a preset
         * out at once (but those settle may move, settles); else the Apply is worked out.
         * @param {Object} st onState's.
         * @param {Object} preset The preset.
         * @returns {boolean}
         */
        function presetIsOn(st, preset) {
            var parts = look.planParts(st.schema, preset, st.env), i, k, d;
            for (i = 0; i < parts.keys.length; i++) {
                k = parts.keys[i];
                if (has(parts.given, k) || settles(k)) { continue; }
                d = parts.defaults[k];
                if (d === undefined ? st.base[k] !== undefined : st.base[k] !== d) { return false; }
            }
            return sameSettings(appliedOf(st, preset), st.base);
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
         * The switcher's stops: Your settings (-1) first while no preset is on or their look is kept
         * (ui.kept), then every preset's place.
         * @param {Array<Object>} list The presets.
         * @param {number} cur Where the switcher is (currentOf).
         * @returns {number[]}
         */
        function stopsOf(list, cur) {
            var out = cur === -1 || ui.kept ? [-1] : [], i;
            for (i = 0; i < list.length; i++) { out.push(i); }
            return out;
        }

        /**
         * How many screens the watch draws at a stop of the switcher (view-cycle.js
         * resolveViewCycle, as the pinned watch reads it): at a preset, those its Apply leaves (the
         * settings the count follows as Apply writes them, COUNT_KEYS: a screen edit and the heals
         * after it keep the count), kept in its entry for the settings' state (entryOf); at Your
         * settings, the page's while the switcher is there, else those of the look the arrows keep
         * (ui.kept).
         * @param {Object} st onState's.
         * @param {number} stop The stop: a preset's place, -1 for Your settings.
         * @param {Array<Object>} list The presets.
         * @param {number} cur Where the switcher is (currentOf).
         * @returns {number}
         */
        function screensAt(st, stop, list, cur) {
            var e;
            if (stop === -1) { return VC.resolveViewCycle(cur === -1 || !ui.kept ? st.stored : ui.kept, st.env).length; }
            e = entryOf(st, list[stop]);
            if (!e.screens) {
                e.screens = VC.resolveViewCycle(e.next
                    || look.applyPlan(st.schema, st.stored, list[stop], st.env, COUNT_KEYS).next, st.env).length;
            }
            return e.screens;
        }

        /**
         * The fewest screens the watch draws at a stop of the switcher (screensAt): the widest
         * pictures, so the tallest row, which the pinned watch keeps room for while the arrows step
         * (saved-presets-page.js, preview-watch.js keepRoom).
         * @param {Object} st onState's.
         * @param {Array<Object>} list The presets.
         * @param {number} cur Where the switcher is (currentOf).
         * @returns {number}
         */
        function fewestScreens(st, list, cur) {
            var fewest = 0;
            stopsOf(list, cur).forEach(function (stop) {
                var n = screensAt(st, stop, list, cur);
                if (!fewest || n < fewest) { fewest = n; }
            });
            return fewest;
        }

        /**
         * Keep the preset an arrow, an Apply or New preset went to, with the settings it left
         * (ui.went). Your settings keep none: their look shows as a preset once one holds it.
         * @param {Object} S Settings (as it left them).
         * @param {?Object} preset The preset, null for Your settings.
         * @returns {void}
         */
        function wentTo(S, preset) {
            ui.went = preset ? { sig: sigOf(S), preset: preset } : null;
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
            stopsOf: stopsOf,
            screensAt: screensAt,
            fewestScreens: fewestScreens,
            wentTo: wentTo,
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
