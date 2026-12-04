// src/pkjs/alerts/domain/countdown-text.js
//
// The room a countdown alert's text has on the watch (docs/adr/0010-countdown-alerts-show-by-the-
// watch-clock.md): the most bytes it takes (TEXT_MAX), the byte around its elastic part (ELASTIC:
// a value's Name, which the watch shortens where the slot is narrow) and the widest count in
// seconds the watch writes (SECONDS_TEXT_MAX). countdown-wire.js packs the entries with them, and
// the settings page's Alert text measures its text with capOf as countdown-entries.js bakes it.
//
// And the text an event shows while it's on (onCard: While it's on's Time left or End time), which
// countdown-entries.js bakes for the watch and the settings page's previews show in its place.
//
// LOCKSTEP: src/c/appendix/countdown.h (COUNTDOWN_TEXT_MAX, COUNTDOWN_ELASTIC,
// COUNTDOWN_SECONDS_TEXT_MAX), which test/alerts/domain/countdown-wire.test.js reads through
// countdown-wire.js.
//
// Pure. ES5; dual context: the settings page loads it too (window.CountdownText).
(function () {
    var node = typeof require !== 'undefined';
    var pluginText = node ? require('../../status-bars/domain/plugin-value-text.js') : window.PluginValueText;
    var valueFormat = node ? require('../../status-bars/domain/value-format.js') : window.ValueFormat;
    var plugins = node ? require('./countdown-plugins.js') : window.CountdownPlugins;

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

    /** An event while it's on, by While it's on: its text with its name ({1}) and without. */
    var ON_TEXT = {
        left: { named: '{1} {2} left', alone: '{1} left', format: 'until' },
        end: { named: '{1} to {2}', alone: 'to {1}', format: 'hm' }
    };

    /**
     * @param {Object} countdown A countdown (its While it's on).
     * @returns {boolean} Whether its events show while they're on: While it's on's Time left or End
     *   time. Not with Hide, nor for a kind without an end, which has no While it's on.
     */
    function showsWhileOn(countdown) {
        return Object.prototype.hasOwnProperty.call(ON_TEXT, countdown.whileOn);
    }

    /**
     * The text card an event shows while it's on: its name, the card's first value of words, and
     * the time left to its end (Time left: "Dentist 12' left") or its end's time (End time:
     * "Dentist to 14:30"); without a name, that alone ("12' left").
     * @param {Object} countdown A countdown that shows its events while they're on (showsWhileOn):
     *   its kind, Count down to and While it's on.
     * @param {Object} card A text card of its (plugin-value-slots.js SlotModel).
     * @param {Array<?Object>} readings The event's reading of each of the card's values.
     * @param {number} end When the event ends, in epoch milliseconds.
     * @returns {{slot: Object, readings: Array<?Object>, name: number}} The card it shows, with the
     *   card's Look and icon, the reading of each of its values, and the place of its name (0; -1
     *   for none).
     */
    function onCard(countdown, card, readings, end) {
        var on = ON_TEXT[countdown.whileOn];
        var kind = countdown.kind;
        var path = kind.category + '/' + plugins.itemOf(kind, countdown.to) + '/' + kind.end;
        var endValue = { source: kind.plugin, path: path, position: 1, id: '', name: '', format: on.format,
            decimals: '', pluginName: kind.name, valueName: '' };
        var endReading = { short: null, time: end, number: null, unit: null, state: null, long: null };
        var name = -1;
        readings.forEach(function (reading, i) {
            if (name === -1 && valueFormat.shapeOf(reading) === 'text') { name = i; }
        });
        return {
            slot: { text: name === -1 ? on.alone : on.named,
                values: name === -1 ? [endValue] : [card.values[name], endValue], look: card.look, icon: card.icon },
            readings: name === -1 ? [endReading] : [readings[name], endReading],
            name: name === -1 ? -1 : 0
        };
    }

    var api = {
        TEXT_MAX: TEXT_MAX,
        ELASTIC: ELASTIC,
        SECONDS_TEXT_MAX: SECONDS_TEXT_MAX,
        ALWAYS_ROOM: ALWAYS_ROOM,
        capOf: capOf,
        showsWhileOn: showsWhileOn,
        onCard: onCard
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.CountdownText = api;
    }
})();
