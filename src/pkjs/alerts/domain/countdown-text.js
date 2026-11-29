// src/pkjs/alerts/domain/countdown-text.js
//
// The room a countdown alert's text has on the watch (docs/adr/0010-countdown-alerts-show-by-the-
// watch-clock.md): the most bytes it takes (TEXT_MAX), the byte around its elastic part (ELASTIC:
// a value's Name, which the watch shortens where the slot is narrow) and the widest count in
// seconds the watch writes (SECONDS_TEXT_MAX). countdown-wire.js packs the entries with them, and
// the settings page's Alert text measures its text with capOf as countdown-entries.js bakes it.
//
// LOCKSTEP: src/c/appendix/countdown.h (COUNTDOWN_TEXT_MAX, COUNTDOWN_ELASTIC,
// COUNTDOWN_SECONDS_TEXT_MAX), which test/alerts/domain/countdown-wire.test.js reads through
// countdown-wire.js.
//
// Pure. ES5; dual context: the settings page loads it too (window.CountdownText).
(function () {
    var node = typeof require !== 'undefined';
    var pluginText = node ? require('../../status-bars/domain/plugin-value-text.js') : window.PluginValueText;

    /** The most bytes a countdown's text takes, on the wire and as the watch shows it. */
    var TEXT_MAX = 32;

    /** The byte on either side of a text's elastic part. */
    var ELASTIC = 0x1F;

    /** The widest count in seconds the watch writes: "23h59'59s", Always' a day before until. */
    var SECONDS_TEXT_MAX = 9;

    /** What Always takes more for the count to until than the slot's own room for it. */
    var ALWAYS_ROOM = Math.max(0, SECONDS_TEXT_MAX - pluginText.ROOM[pluginText.MARK]);

    /**
     * @param {string} seconds A countdown's Show seconds (countdown-settings.js SECONDS values).
     * @returns {number} The bytes its text is fit to: TEXT_MAX less the ELASTIC pair, and less
     *   ALWAYS_ROOM with Always.
     */
    function capOf(seconds) {
        return TEXT_MAX - 2 - (seconds === 'always' ? ALWAYS_ROOM : 0);
    }

    var api = {
        TEXT_MAX: TEXT_MAX,
        ELASTIC: ELASTIC,
        SECONDS_TEXT_MAX: SECONDS_TEXT_MAX,
        ALWAYS_ROOM: ALWAYS_ROOM,
        capOf: capOf
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.CountdownText = api;
    }
})();
