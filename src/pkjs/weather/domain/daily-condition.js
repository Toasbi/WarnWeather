// src/pkjs/weather/domain/daily-condition.js — ES5. The one condition that stands for a day: the
// worst of its daytime hours, 6:00 to 20:00 local, else its first known hour (ADR 0015). Two
// vocabularies read it: the Weather tab's tile icons (weather-tab-model.js, pickDailyIcon) and the
// watch's conditions (condition.js ids: forecast-days.js, for Daily summary), each with its own
// severity table.
//
// Dual-context: a CommonJS module on the phone and in the tests, and a plain <script> on the
// settings page (window.DailyCondition), listed before weather-tab-model.js, which reads it at load.
(function () {
    // The daytime hours that judge the day, local, both ends included.
    var FIRST_HOUR = 6;
    var LAST_HOUR = 20;

    // The Weather tab's icons, worst last.
    var ICON_SEVERITY = {
        thunder: 9, snow: 8, sleet: 7, showers: 6, rain: 5,
        drizzle: 4, fog: 3, cloudy: 2, partly: 1, clear: 0
    };

    // condition.js's ids, in the tab's order where they meet: storms, then snow, ice, rain and
    // drizzle, then wind and the murk, then cloud, worst last.
    var CONDITION_SEVERITY = {
        thunder: 20, hail: 19, heavysnow: 18, snow: 17, snowshowers: 16, lightsnow: 15,
        freezing: 14, sleet: 13, heavyrain: 12, showers: 11, rain: 10, lightrain: 9, drizzle: 8,
        windy: 7, fog: 6, haze: 5, cloudy: 4, mostly: 3, partly: 2, fair: 1, clear: 0
    };

    /**
     * The value that stands for a day: the worst of its daytime hours by `severity`, else the
     * first value it has.
     * @param {Array<?string>} values One value an hour, index 0 the hour from 00:00 local; null or
     *   absent for an hour with none.
     * @param {Object<string, number>} severity value -> rank, worst highest; an unknown value ranks 0.
     * @returns {?string} null when the day has none
     */
    function pickDaily(values, severity) {
        var best = null;
        var bestRank = -1;
        var h, rank;
        for (h = FIRST_HOUR; h <= LAST_HOUR && h < values.length; h += 1) {
            if (!values[h]) { continue; }
            rank = Object.prototype.hasOwnProperty.call(severity, values[h]) ? severity[values[h]] : 0;
            if (rank > bestRank) { bestRank = rank; best = values[h]; }
        }
        if (best) { return best; }
        for (h = 0; h < values.length; h += 1) {
            if (values[h]) { return values[h]; }
        }
        return null;
    }

    /**
     * The Weather tab's icon for a day (pickDaily over ICON_SEVERITY).
     * @param {Array<?string>} icons Hour icons for the day (index 0 = 00:00 local).
     * @returns {?string} Icon id, or null when nothing usable.
     */
    function pickDailyIcon(icons) {
        return pickDaily(icons, ICON_SEVERITY);
    }

    /**
     * The condition for a day (pickDaily over CONDITION_SEVERITY).
     * @param {Array<?string>} conditions condition.js ids, one an hour (index 0 = 00:00 local).
     * @returns {?string} a condition.js id, or null when nothing usable.
     */
    function pickDailyCondition(conditions) {
        return pickDaily(conditions, CONDITION_SEVERITY);
    }

    var api = {
        FIRST_HOUR: FIRST_HOUR,
        LAST_HOUR: LAST_HOUR,
        ICON_SEVERITY: ICON_SEVERITY,
        CONDITION_SEVERITY: CONDITION_SEVERITY,
        pickDaily: pickDaily,
        pickDailyIcon: pickDailyIcon,
        pickDailyCondition: pickDailyCondition
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.DailyCondition = api; }
})();
