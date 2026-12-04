// src/pkjs/alerts/domain/countdown-checks.js
//
// Check when's waits (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md), which the
// phone's checks keep (countdown-reads.js nextCheckAt), and the checks they make, which the
// settings page draws and counts in a countdown's Updates (countdown-page.js):
//   - Automatic, before a countdown shows: a quarter of the time left until the time it counts
//     down to (the canvas's "a quarter of the time left"), at most MOST_MS, and never less than
//     its interval while it shows, so checks come more often as it comes nearer and are never
//     closer before it shows than while it does.
//   - Automatic, with nothing coming: NOTHING_MS, twice a day.
//   - Automatic for a timer with none running: IDLE_MS.
//   - None in the Night battery saver's hours unless the countdown shows then: a check due in
//     them waits for their end (status-bars/adapter/plugin-read-schedule.js consider), and On a
//     schedule for the first moment of its hours outside them, or in them while it shows
//     (countdown-reads.js nextCheckAt).
//
// Pure. ES5; dual context: the settings page loads it too (window.CountdownChecks).
(function () {
    var MINUTE_MS = 60 * 1000;
    var DAY_MS = 24 * 60 * MINUTE_MS;

    /** A timer's checks with none running (the canvas, round 30). */
    var IDLE_MS = 15 * MINUTE_MS;
    /** The longest wait before a countdown shows (Automatic). */
    var MOST_MS = 6 * 60 * MINUTE_MS;
    /** The wait with nothing coming (Automatic): twice a day. */
    var NOTHING_MS = 12 * 60 * MINUTE_MS;

    /**
     * Automatic's wait before a countdown shows.
     * @param {number} left The time left until the time it counts down to, in milliseconds.
     * @param {number} every Its interval while it shows, in milliseconds.
     * @returns {number} The wait, in milliseconds: a quarter of the time left, from the interval
     *   up to MOST_MS.
     */
    function approachWait(left, every) {
        return Math.max(Math.min(left / 4, MOST_MS), every);
    }

    /**
     * @param {*} value A stored hour ('0' to '23'). @param {number} fallback The hour for one that
     *   isn't one.
     * @returns {number} The hour.
     */
    function hourOf(value, fallback) {
        var h = parseInt(value, 10);
        return isNaN(h) || h < 0 || h > 23 ? fallback : h;
    }

    /**
     * The Night battery saver's hours, read as the phone reads them (wire/domain/battery-saver.js
     * isWithinSleepWindow, which the settings page doesn't load; test/alerts/domain/
     * countdown-checks.test.js keeps the two in step).
     * @param {Object} settings The settings (sleepNightEnabled, sleepStartHour, sleepEndHour).
     * @returns {?Array<number>} From and to, as minutes of the day, to not included; null while the
     *   saver is off, or its hours start where they end.
     */
    function sleepWindow(settings) {
        var from;
        var to;
        if (!settings || !settings.sleepNightEnabled) { return null; }
        from = hourOf(settings.sleepStartHour, 22) * 60;
        to = hourOf(settings.sleepEndHour, 7) * 60;
        return from === to ? null : [from, to];
    }

    /**
     * @param {number} ms An instant as milliseconds after a midnight, of any day before or after.
     * @returns {number} Its time of the day, in milliseconds.
     */
    function ofDay(ms) {
        return ((ms % DAY_MS) + DAY_MS) % DAY_MS;
    }

    /**
     * @param {?Array<number>} sleep The saver's hours (sleepWindow), or null.
     * @param {number} ms An instant as milliseconds after a midnight.
     * @returns {number} The instant itself where it is not in the saver's hours, else their end.
     */
    function awakeAt(sleep, ms) {
        var t = ofDay(ms);
        var from = sleep ? sleep[0] * MINUTE_MS : 0;
        var to = sleep ? sleep[1] * MINUTE_MS : 0;
        var asleep = Boolean(sleep) && (from < to ? t >= from && t < to : t >= from || t < to);
        return asleep ? ms + ofDay(to - t) : ms;
    }

    /**
     * The checks Automatic makes of a countdown that shows from a time before the time it counts
     * down to, in the 24 h before that time: from checks that began two days before, each wait
     * approachWait's and then its interval while it shows, and one due in the saver's hours
     * waiting for their end, or for it to show (the page's strip, countdown-page.js planBlock).
     * @param {{every: number, lead: number, at: number, sleep: ?Array<number>}} plan Its interval
     *   while it shows and how long before its time it shows, in milliseconds, its time as
     *   minutes of its day, and the saver's hours (sleepWindow).
     * @returns {number[]} The checks, as milliseconds before its time, the earliest first.
     */
    function dayBefore(plan) {
        var clock = plan.at * MINUTE_MS;
        var t = -2 * DAY_MS;
        var out = [];
        var due;
        for (;;) {
            due = t + (t >= -plan.lead ? plan.every : approachWait(-t, plan.every));
            if (due < -plan.lead) { due = Math.min(awakeAt(plan.sleep, clock + due) - clock, -plan.lead); }
            if (due >= 0) { return out; }
            t = due;
            if (t >= -DAY_MS) { out.push(-t); }
        }
    }

    /**
     * @param {?Array<number>} sleep The saver's hours (sleepWindow), or null.
     * @returns {number} The checks Automatic makes in a day with nothing coming: each NOTHING_MS
     *   after the one before, or at the end of the saver's hours.
     */
    function quietChecks(sleep) {
        var t = sleep ? sleep[1] * MINUTE_MS : 0;
        var n = 0;
        while (t < 3 * DAY_MS) {
            t = awakeAt(sleep, t + NOTHING_MS);
            if (t >= 2 * DAY_MS && t < 3 * DAY_MS) { n++; }
        }
        return n;
    }

    /**
     * @param {?Array<number>} sleep The saver's hours (sleepWindow), or null.
     * @returns {number} The minutes of a day outside them.
     */
    function awakeMinutes(sleep) {
        return sleep ? 24 * 60 - ofDay((sleep[1] - sleep[0]) * MINUTE_MS) / MINUTE_MS : 24 * 60;
    }

    var api = {
        IDLE_MS: IDLE_MS,
        MOST_MS: MOST_MS,
        NOTHING_MS: NOTHING_MS,
        approachWait: approachWait,
        sleepWindow: sleepWindow,
        awakeAt: awakeAt,
        dayBefore: dayBefore,
        quietChecks: quietChecks,
        awakeMinutes: awakeMinutes
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.CountdownChecks = api;
    }
})();
