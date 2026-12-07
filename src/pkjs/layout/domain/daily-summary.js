// src/pkjs/layout/domain/daily-summary.js — ES5. Daily summary's settings (Pebble Time 2,
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): a band of the screen that shows each
// day's weekday, weather icon, and high and low. Each screen places it among its rows and picks its
// days in its editor (beside the other per-screen keys: view-cycle.js buildCustomCycle); its own
// card on the Watchface tab sets Weather icons for every screen:
//
//   viewDaily<i>       'none' | '0' to '5'   how many of the screen's rows, the Watch bar aside,
//                                            stand above it; 'none' when absent ('clock', 'over'
//                                            and 'under', the first dev builds' places, still read)
//   viewDailyDays<i>   '3' | '5'             its days, 5 when absent or unknown
//   dailySummaryIcons  boolean               Weather icons, on unless stored false
//
// THE PLACES AS DRAWN (places): the places the view cycle compiles (view-cycle.js
// buildCustomCycle, which reads the keys through its DAILY_KEYS): only on a known emery
// (env.graphStyles, which names emery alone and fails closed on an unknown watch) and only on a
// custom layout's screens (the presets have no viewDaily), as CLAY_DAILY_SUMMARY sends each one:
// 1 + how many of the view's bands stand above it (view-cycle.js dailyPlace), 0 for none.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain <script> on the settings
// page once it lists it (window.DailySummary), after view-cycle.js, which it reads at load.
(function () {
    var VC = typeof require !== 'undefined' ? require('./view-cycle.js') : window.VIEW_CYCLE;

    var KEYS = VC.DAILY_KEYS;
    var DAYS = [3, 5];
    var DEFAULT_DAYS = 5;
    var WIRE = VC.DAILY_WIRE;

    /**
     * Whether Daily summary draws the weather icons: on unless stored false.
     * @param {?Object} S Settings.
     * @returns {boolean}
     */
    function icons(S) {
        return !(S && S[KEYS.icons] === false);
    }

    /**
     * The views of the cycle the watch runs (view-cycle.js resolveViewCycle); null for a screen
     * the watch skips.
     * @param {?Object} S Settings.
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {Array<?Object>}
     */
    function views(S, env) {
        return VC.resolveViewCycle(S || {}, env);
    }

    /**
     * Each screen's place as the watch draws it (THE PLACES AS DRAWN above), one per view of the
     * cycle the watch runs; a screen the watch skips reads 0.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number[]} 0 to 6 each
     */
    function places(S, env) {
        return views(S, env).map(VC.dailyPlace);
    }

    /**
     * Whether a screen shows Daily summary (places).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function shown(S, env) {
        return places(S, env).some(function (p) { return p > 0; });
    }

    /**
     * The days the phone bakes into DAILY_SUMMARY_UINT8: the most a screen that shows Daily
     * summary draws (5 when any draws 5, ADR 0015), 0 while none shows it. Each screen draws its
     * own first 3 or 5.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number} 0, 3 or 5
     */
    function days(S, env) {
        return views(S, env).reduce(function (most, v) {
            var d = v && v.daily ? VC.dailyLook(v) & VC.DAILY_LOOK_DAYS : 0;
            return d > most ? d : most;
        }, 0);
    }

    /**
     * CLAY_DAILY_SUMMARY, the Clay message's word for a known emery (clay-payload.js; daily_summary.h
     * THE SETTING): each screen's 4 bits at 4i, its place and its 3 days, and Weather icons in bit
     * 12; 0 while no screen shows Daily summary.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number}
     */
    function clayWord(S, env) {
        var word = 0;
        views(S, env).forEach(function (v, i) {
            var p = VC.dailyPlace(v);
            if (!p) { return; }
            var three = (VC.dailyLook(v) & VC.DAILY_LOOK_DAYS) === 3;
            word |= (p | (three ? WIRE.THREE_DAYS : 0)) << (WIRE.BITS * i);
        });
        return word && icons(S) ? word | WIRE.ICONS : word;
    }

    var api = {
        KEYS: KEYS,
        WIRE: WIRE,
        DAYS: DAYS,
        DEFAULT_DAYS: DEFAULT_DAYS,
        clayWord: clayWord,
        days: days,
        icons: icons,
        places: places,
        shown: shown
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.DailySummary = api; }
})();
