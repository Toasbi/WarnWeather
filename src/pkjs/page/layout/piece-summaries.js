// src/pkjs/page/layout/piece-summaries.js — ES5, WebView (+ Node for tests). How the clock and the
// calendar are set, in a line under their rows (screens-schema.js CLOCK_CALENDAR), each value called
// what its dialog calls it.
/* global PConf, INJECTED_SCHEMA */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : null;
(function () {
    var esc = ((typeof require !== 'undefined') ? require('../../config-ui/lib/html.js') : PConf.html).esc;

    /**
     * What the page calls a setting's value.
     * @param {Object} S Settings.
     * @param {string} key The setting.
     * @returns {string}
     */
    function valueName(S, key) {
        return PConf.engine.valueLabel(INJECTED_SCHEMA, S, key);
    }

    /**
     * The clock's font (hint resolver 'clockSummary').
     * @param {Object} S Settings.
     * @returns {string} HTML
     */
    function clockSummary(S) {
        return esc(valueName(S, 'timeFont')) + ' font';
    }

    /**
     * The day the calendar's weeks start on, and whose holidays it marks (hint resolver
     * 'calendarSummary').
     * @param {Object} S Settings.
     * @returns {string} HTML
     */
    function calendarSummary(S) {
        var holidays = S.holidaysEnabled !== false && S.holidayCountry !== 'none' && valueName(S, 'holidayCountry');
        return 'Week starts on ' + (S.weekStartDay === 'sun' ? 'Sunday' : 'Monday') + ' · '
            + (holidays ? 'Holidays: ' + esc(holidays) : 'No holidays');
    }

    if (PConf && PConf.hintResolvers) {
        PConf.hintResolvers.register('clockSummary', clockSummary);
        PConf.hintResolvers.register('calendarSummary', calendarSummary);
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { clockSummary: clockSummary, calendarSummary: calendarSummary };
    }
})();
