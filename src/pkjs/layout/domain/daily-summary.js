// src/pkjs/layout/domain/daily-summary.js — ES5. Daily summary's settings (Pebble Time 2,
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): a piece of the screen that shows each
// day's weekday, weather icon, and high and low. Its own card sets the days and Weather icons, and
// each screen sets where it stands (viewDaily<i>, beside the other per-screen keys: view-cycle.js
// buildCustomCycle):
//
//   dailySummaryDays   '3' | '5'                          the days, 5 when absent or unknown
//   dailySummaryIcons  boolean                            Weather icons, on unless stored false
//   viewDaily<i>       'none' | 'clock' | 'over' | 'under' over the clock, right over the graph or
//                                                         right under it; 'none' when absent
//
// THE PLACES AS DRAWN (places): only on a known emery (env.graphStyles, which names emery alone and
// fails closed on an unknown watch), only on a custom layout's screens (the presets have no
// viewDaily), and 'over' / 'under' only on a screen whose body is a forecast graph: over or under
// anything else the place reads as none (ADR 0015).
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain <script> on the settings
// page once it lists it (window.DailySummary), after view-cycle.js, which it reads at load.
(function () {
    var VC = typeof require !== 'undefined' ? require('./view-cycle.js') : window.VIEW_CYCLE;

    var KEYS = { days: 'dailySummaryDays', icons: 'dailySummaryIcons', place: 'viewDaily' };
    var DAYS = [3, 5];
    var DEFAULT_DAYS = 5;
    // The places, in the order of the view ext word's code (ADR 0015: bits 13-14).
    var PLACES = ['none', 'clock', 'over', 'under'];
    var NONE = 'none';

    /**
     * The days Daily summary shows: 3 or 5, 5 when absent or unknown.
     * @param {?Object} S Settings.
     * @returns {number}
     */
    function days(S) {
        var v = parseInt(S && S[KEYS.days], 10);
        return DAYS.indexOf(v) !== -1 ? v : DEFAULT_DAYS;
    }

    /**
     * Whether Daily summary draws the weather icons: on unless stored false.
     * @param {?Object} S Settings.
     * @returns {boolean}
     */
    function icons(S) {
        return !(S && S[KEYS.icons] === false);
    }

    /**
     * A screen's stored place: one of PLACES, 'none' when absent or unknown.
     * @param {?Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @returns {string}
     */
    function storedPlace(S, i) {
        var v = S && S[KEYS.place + i];
        return PLACES.indexOf(v) !== -1 ? v : NONE;
    }

    /**
     * Each screen's place as the watch draws it (THE PLACES AS DRAWN above), one per view of the
     * cycle the watch runs (view-cycle.js resolveViewCycle); a screen the watch skips reads none.
     * @param {?Object} S Settings.
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {string[]}
     */
    function places(S, env) {
        var cycle = VC.resolveViewCycle(S || {}, env);
        var custom = Boolean(env && env.graphStyles) && Boolean(S) && S.layoutPreset === 'custom';
        return cycle.map(function (v, i) {
            if (!custom || !v) { return NONE; }
            var place = storedPlace(S, i);
            if ((place === 'over' || place === 'under') && v.body !== VC.BODY_FC) { return NONE; }
            return place;
        });
    }

    /**
     * Whether a screen shows Daily summary (places).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function shown(S, env) {
        return places(S, env).some(function (place) { return place !== NONE; });
    }

    // CLAY_DAILY_SUMMARY's bits (ADR 0015): 0-2 the days, 3 Weather icons on.
    var ICONS_BIT = 0x08;

    /**
     * CLAY_DAILY_SUMMARY, the Clay message's word for a known emery (clay-payload.js): the days in
     * bits 0-2 and Weather icons in bit 3, 0 while no screen shows Daily summary.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number}
     */
    function clayWord(S, env) {
        if (!shown(S, env)) { return 0; }
        return days(S) | (icons(S) ? ICONS_BIT : 0);
    }

    var api = {
        KEYS: KEYS,
        ICONS_BIT: ICONS_BIT,
        clayWord: clayWord,
        DAYS: DAYS,
        DEFAULT_DAYS: DEFAULT_DAYS,
        PLACES: PLACES,
        days: days,
        icons: icons,
        storedPlace: storedPlace,
        places: places,
        shown: shown
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.DailySummary = api; }
})();
