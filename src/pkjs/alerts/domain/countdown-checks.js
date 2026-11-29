// src/pkjs/alerts/domain/countdown-checks.js
//
// Check when's waits (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md), which the
// phone's checks keep (countdown-reads.js nextCheckAt):
//   - Automatic, before a countdown shows: a quarter of the time left until the time it counts
//     down to (the canvas's "a quarter of the time left"), at most MOST_MS, and never less than
//     its interval while it shows, so checks come more often as it comes nearer and are never
//     closer before it shows than while it does.
//   - Automatic, with nothing coming: NOTHING_MS, twice a day.
//   - Automatic for a timer with none running: IDLE_MS.
//
// Pure. ES5; dual context: the settings page loads it too (window.CountdownChecks).
(function () {
    var MINUTE_MS = 60 * 1000;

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

    var api = {
        IDLE_MS: IDLE_MS,
        MOST_MS: MOST_MS,
        NOTHING_MS: NOTHING_MS,
        approachWait: approachWait
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.CountdownChecks = api;
    }
})();
