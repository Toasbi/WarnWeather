// src/pkjs/page/settings/wizard/wizard-screens.js — ES5, WebView. The setup wizard's Screens step, as data: the
// flick screens setup offers (a second forecast, Health and Rain radar, each where the watch draws it),
// their rows on the calendar the Layout step picked (the owner's ask, 2026-11-09: a screen setup
// adds shows the Default screen's calendar, none, two or three rows), which of them a watch's
// screens already hold, where one goes in, what the step calls each one it offers, and the layout
// a Default screen reads as: a calendar's, none, or on a 3- or 5-day graph Daily summary's (the
// owner's, 11 Dec: "the 5 day with the daily summary or with a calendar"). The DOM half (the
// pictures, the flick, the second forecast screen's length, the writes through screens-page.js) is
// wizard.js'.
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings-page
// webview (scripts/build-config-page.js' APP_FILES, after screens.js and screen-presets.js, which it
// reads at load as window.Screens and window.ScreenPresets, and ahead of wizard.js), which has no
// require().
(function () {
    var M = (typeof require !== 'undefined') ? require('../../../layout/domain/screens.js') : window.Screens;
    var PRESETS = (typeof require !== 'undefined') ? require('../../layout/screen-presets.js') : window.ScreenPresets;

    // A stored layout the Layout picker doesn't offer -> the nearest one it does (aplite, whose
    // Layout is still a preset): Compact for the dense two-row calendar, No calendar for Weather
    // only (no calendar either, a big forecast). Neither has a screenshot of its own.
    var NEAREST_LAYOUT = { compactDense: 'compactCal', weatherOnly: 'noCal' };

    // The flick screens setup offers, in the order they go in: the second forecast screen (Pebble
    // Time 2: the Default's graph over the other length, the owner's asks, 2026-11-09 and
    // 2026-11-15, the length its own: docs/adr/0016; wizard.js sets both; beside 24 hours the 5-day
    // graph with Daily summary over it, the owner's, 11 Dec), the Health screen, then the Rain
    // radar screen (today's Flick 1 and Flick 2): Add a screen's screens (screen-presets.js listOf,
    // dailyListOf). `env` names the watch's fact each needs, `graph` the graph it shows, `name` what
    // the step calls it while it offers it (the second forecast's is its length's: forecastName).
    // One that goes in is called by its place, as every screen is (screens.js nameOf).
    var TEMPLATES = [
        { id: 'forecast2', env: 'graphStyles', graph: 'fc' },
        { id: 'health', name: 'Health', env: 'health', graph: 'health' },
        { id: 'radar', name: 'Rain radar', env: 'radar', graph: 'radar' }
    ];
    // The long span's stored option (forecast-span-hours.js CHOICES), the day's, and the days a days
    // graph's stored options draw (forecast-span-hours.js DAYS_CHOICES).
    var LONG_SPAN = '48';
    var DAY_SPAN = '24';
    var DAYS = { '72': '3', '120': '5' };
    // The second forecast's length beside an hourly Default: 5 days (the owner's, 11 Dec).
    var FIVE_DAYS = '120';
    // What the step calls the second forecast screen it offers, at a length (forecastName).
    var FORECAST_NAMES = { '24': '24 h forecast', '72': '3-day forecast', '120': '5-day forecast' };

    /**
     * The days a length draws: a days graph's 3 or 5, '' for an hourly one.
     * @param {string} span A length (graph-styles.js LENGTHS).
     * @returns {string} '3' | '5' | ''
     */
    function daysOf(span) {
        return DAYS[String(span)] || '';
    }

    /**
     * The second forecast's length beside a Default graph of `span`: 5 days beside an hourly
     * graph (the owner's, 11 Dec, in place of the long span), 24 hours beside 3 or 5 days.
     * @param {string} span The Default graph's length (graph-styles.js LENGTHS).
     * @returns {string} '24' | '120'
     */
    function otherSpan(span) {
        return daysOf(span) ? DAY_SPAN : FIVE_DAYS;
    }

    /**
     * What the step calls the second forecast screen it offers, over a length (FORECAST_NAMES), the
     * long span's Long forecast.
     * @param {string} span Its graph's length.
     * @returns {string}
     */
    function forecastName(span) {
        return String(span) === LONG_SPAN ? 'Long forecast' : FORECAST_NAMES[String(span)] || FORECAST_NAMES[DAY_SPAN];
    }

    /**
     * The templates this watch can show.
     * @param {?Object} env Platform env.
     * @returns {Array<Object>}
     */
    function offered(env) {
        return TEMPLATES.filter(function (t) { return Boolean(env && env[t.env]); });
    }

    /**
     * A template by its id.
     * @param {string} id 'forecast2' | 'health' | 'radar'.
     * @returns {?Object}
     */
    function byId(id) {
        for (var i = 0; i < TEMPLATES.length; i += 1) { if (TEMPLATES[i].id === id) { return TEMPLATES[i]; } }
        return null;
    }

    /**
     * A template's screen on a calendar (screen-presets.js listOf); the second forecast screen's at
     * a days length its days graph with Daily summary beside it, no calendar (screen-presets.js
     * dailyListOf, NEAR: over a 5-day graph). The second forecast screen's graph is put on it as it
     * goes in (wizard.js).
     * @param {Object} t A TEMPLATES entry.
     * @param {string} cal The calendar's rows: '' (none), '2' or '3'.
     * @param {string} [span] Its graph's length; an hourly one without.
     * @returns {Array<Object>} a new list
     */
    function listOf(t, cal, span) {
        var days = t.graph === 'fc' ? daysOf(span) : '';
        return days ? PRESETS.dailyListOf(PRESETS.NEAR[days], days) : PRESETS.listOf(t.graph, cal);
    }

    /**
     * The template a screen is, its calendar aside (screen-presets.js graphOf): the Health and
     * Rain radar screens by their rows, the second forecast screen by its rows (a forecast screen's,
     * or one with Daily summary: screen-presets.js placeOf) and a Forecast length of its own
     * (docs/adr/0016) or a graph other than the first (setup made one before the length was the
     * screen's). A forecast screen on the first graph at the length it stores is the user's own.
     * Null for a screen of the user's own.
     * @param {Array<Object>} list A screen.
     * @returns {?Object}
     */
    function templateOf(list) {
        var graph = PRESETS.placeOf(list) ? 'fc' : PRESETS.graphOf(list);
        if (graph === 'fc') {
            var fc = list[M.idxOf(list, 'fc')];
            return fc && (fc.len || (fc.style && fc.style !== '1')) ? byId('forecast2') : null;
        }
        for (var i = 0; i < TEMPLATES.length; i += 1) {
            if (graph && TEMPLATES[i].graph === graph) { return TEMPLATES[i]; }
        }
        return null;
    }

    /**
     * Where a template goes in among the screens: before the first screen of a template that comes
     * after it (TEMPLATES' order: the second forecast, Health, Rain radar), so they keep that order;
     * else after the others.
     * @param {Array<Array<Object>>} screens The screens, the Default first.
     * @param {string} id The template.
     * @returns {number} Its slot.
     */
    function insertAt(screens, id) {
        var mine = TEMPLATES.indexOf(byId(id));
        for (var i = 1; i < screens.length; i += 1) {
            var t = templateOf(screens[i]);
            if (t && TEMPLATES.indexOf(t) > mine) { return i; }
        }
        return screens.length;
    }

    /**
     * The slot a template is on, or -1.
     * @param {Array<Array<Object>>} screens The screens.
     * @param {string} id The template.
     * @returns {number}
     */
    function slotOf(screens, id) {
        for (var i = 1; i < screens.length; i += 1) {
            var t = templateOf(screens[i]);
            if (t && t.id === id) { return i; }
        }
        return -1;
    }

    /**
     * The layout a Default screen reads as, for the Layout picker: Daily summary above the clock is
     * dailyTop, beside the graph (screen-presets.js placeOf: under or over it) daily; a three-row
     * calendar is Full calendar, a two-row one Compact, none No calendar.
     * @param {Array<Object>} list The Default screen.
     * @returns {string} 'fullCal' | 'compactCal' | 'noCal' | 'daily' | 'dailyTop'
     */
    function layoutOf(list) {
        var place = PRESETS.placeOf(list);
        if (place) { return place === 'top' ? 'dailyTop' : 'daily'; }
        var c = M.idxOf(list || [], 'cal');
        if (c < 0) { return 'noCal'; }
        return list[c].rows === '3' ? 'fullCal' : 'compactCal';
    }

    var api = {
        NEAREST_LAYOUT: NEAREST_LAYOUT,
        TEMPLATES: TEMPLATES,
        LONG_SPAN: LONG_SPAN,
        daysOf: daysOf,
        otherSpan: otherSpan,
        forecastName: forecastName,
        offered: offered,
        byId: byId,
        listOf: listOf,
        templateOf: templateOf,
        insertAt: insertAt,
        slotOf: slotOf,
        layoutOf: layoutOf
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.WizardScreens = api;
    }
})();
