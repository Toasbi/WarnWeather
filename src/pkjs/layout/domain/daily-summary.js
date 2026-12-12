// src/pkjs/layout/domain/daily-summary.js — ES5. Daily summary's settings (Pebble Time 2,
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): a band of the screen that shows each
// day's weekday, weather icon, and high and low. Each screen places it among its rows in its
// editor, and sets its days, Weather icons, Weekdays, Bold values and Stack high and low in Daily
// summary's own editor (beside the other per-screen keys: view-cycle.js buildCustomCycle):
//
//   viewDaily<i>          'none' | '0' to '5'   how many of the screen's rows, the Watch bar aside,
//                                               stand above it; 'none' when absent ('clock', 'over'
//                                               and 'under', the first dev builds' places, still
//                                               read)
//   viewDailyDays<i>      '3' | '5'             its days, 5 when absent or unknown
//   viewDailyIcons<i>     boolean               its Weather icons, on unless stored false; while
//                                               absent, the first builds' dailySummaryIcons (one
//                                               for every screen) as it was stored
//   viewDailyWeekdays<i>  boolean               its Weekdays, on unless stored false
//   viewDailyBold<i>      boolean               its Bold values; while absent, the Bold values
//                                               switch (statusBoldAll) as it is stored, which the
//                                               settings page stores for each screen at its first
//                                               visit (screens-page.js keepDailyBold)
//   viewDailyStack<i>     boolean               its Stack high and low: each day's high over its
//                                               low; off unless stored true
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
     * Whether a screen's Daily summary draws the weather icons (view-cycle.js dailyIconsOf): on
     * unless stored false, the first builds' setting for every screen while the screen has none.
     * @param {?Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @returns {boolean}
     */
    function icons(S, i) {
        return VC.dailyIconsOf(S, i);
    }

    /**
     * Whether a screen's Daily summary draws the weekdays: on unless stored false.
     * @param {?Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @returns {boolean}
     */
    function weekdays(S, i) {
        return !(S && S[KEYS.weekdays + i] === false);
    }

    /**
     * Whether a screen's Daily summary prints its weekdays, highs and lows bold (view-cycle.js
     * dailyBoldOf): its own Bold values, else the Bold values switch as stored.
     * @param {?Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @returns {boolean}
     */
    function bold(S, i) {
        return VC.dailyBoldOf(S, i);
    }

    /**
     * Whether a screen's Daily summary prints each day's high over its low (view-cycle.js
     * dailyStackOf): its Stack high and low, off unless stored true.
     * @param {?Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @returns {boolean}
     */
    function stack(S, i) {
        return VC.dailyStackOf(S, i);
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
     * THE SETTING): each screen's 4 bits at 4i, its place and its 3 days, and for a screen that
     * shows Daily summary bit 13 + i with its Weather icons off, bit 16 + i with its Weekdays off,
     * bit 19 + i with its Bold values on and bit 22 + i with its Stack high and low on; 0 while no
     * screen shows it.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number}
     */
    function clayWord(S, env) {
        var word = 0;
        views(S, env).forEach(function (v, i) {
            var p = VC.dailyPlace(v);
            if (!p) { return; }
            var look = VC.dailyLook(v);
            var three = (look & VC.DAILY_LOOK_DAYS) === 3;
            word |= (p | (three ? WIRE.THREE_DAYS : 0)) << (WIRE.BITS * i);
            if (!(look & VC.DAILY_LOOK_ICONS)) { word |= WIRE.ICONS_OFF << i; }
            if (look & VC.DAILY_LOOK_NO_WD) { word |= WIRE.WD_OFF << i; }
            if (look & VC.DAILY_LOOK_BOLD) { word |= WIRE.BOLD << i; }
            if (look & VC.DAILY_LOOK_STACKED) { word |= WIRE.STACKED << i; }
        });
        return word;
    }

    /**
     * Each screen's Daily summary as telemetry reports it (telemetry-settings.js dailySummary0 to
     * dailySummary2), from the views the watch runs, as clayWord sends them: 0 for a screen without
     * it, else 100000 with its Stack high and low, 10000 with its Bold values, its place (THE
     * PLACES AS DRAWN, 1 to 6) times 1000, its days (3 or 5) times 100, 10 with its Weather icons
     * and 1 with its Weekdays. 2511: 5 days under one band, with both; 12511 the same in bold,
     * 112511 bold and stacked.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number[]} one per view of the cycle the watch runs
     */
    function telemetryCodes(S, env) {
        return views(S, env).map(function (v) {
            var p = VC.dailyPlace(v);
            if (!p) { return 0; }
            var look = VC.dailyLook(v);
            return (look & VC.DAILY_LOOK_STACKED ? 100000 : 0) + (look & VC.DAILY_LOOK_BOLD ? 10000 : 0)
                + p * 1000 + (look & VC.DAILY_LOOK_DAYS) * 100
                + (look & VC.DAILY_LOOK_ICONS ? 10 : 0) + (look & VC.DAILY_LOOK_NO_WD ? 0 : 1);
        });
    }

    var api = {
        KEYS: KEYS,
        WIRE: WIRE,
        DAYS: DAYS,
        DEFAULT_DAYS: DEFAULT_DAYS,
        bold: bold,
        clayWord: clayWord,
        days: days,
        icons: icons,
        places: places,
        shown: shown,
        stack: stack,
        telemetryCodes: telemetryCodes,
        weekdays: weekdays
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.DailySummary = api; }
})();
