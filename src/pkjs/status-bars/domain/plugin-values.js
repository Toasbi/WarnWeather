// src/pkjs/status-bars/domain/plugin-values.js
//
// The Plugin value status slot ('pluginValue', status-line-catalog.js): a value another app's
// plugin serves, which the user picks in the slot's dialog. The source is the item's, so every
// slot that holds it shows the same value. Here: the source the settings pick, how often it is
// read, how long a value read from it shows, and the text the slot prints.
//
// The settings page loads this file too (window.PluginValues): the dialog's last value and the
// bars' pictures print the text the bake prints, and the dialog's rows store the ids valueId
// makes. Every byte of it rides the page's URL, so what only one side needs is elsewhere: the
// reading is plugin-reader.js' (readingOf), when it is read again and the value a read keeps
// plugin-value-reads.js', the dialog's list plugin-value-list.js', and its labels
// page/status-bars/plugin-value-page.js'.
//
// Pure. ES5 only (aplite PKJS).
(function () {
    var node = typeof require !== 'undefined';
    var slotText = node ? require('./slot-text.js') : window.SlotText;
    var utf8 = node ? require('../../lib/utf8.js') : window.Utf8;

    var MINUTE_MS = 60 * 1000;
    var HOUR_MS = 60 * MINUTE_MS;

    /** The Updates row's choices, in minutes, and the one a slot starts on. */
    var EVERY_CHOICES = ['1', '5', '15', '30', '60', '180', '360'];
    var EVERY_DEFAULT = '60';

    /** A value shows for three Updates intervals after it was read, and at least this long. */
    var SHOWN_AT_LEAST_MS = 3 * HOUR_MS;

    /**
     * The longest the plugin's own word on when it has something new (validUntilMs) keeps the
     * next read away, and keeps its value shown.
     */
    var LONGEST_WAIT_MS = 12 * HOUR_MS;

    /**
     * A value's id, as the settings keep it (pluginValueId) and sourceOf takes it apart.
     * @param {string} category Its source's category. @param {string} item Its item.
     * @param {string} property Its property.
     * @returns {string} 'category/item/property'.
     */
    function valueId(category, item, property) {
        return category + '/' + item + '/' + property;
    }

    /**
     * The source the settings pick (pluginValuePlugin, pluginValueId: valueId's).
     * @param {?Object} settings Settings.
     * @returns {?{plugin: string, id: string, category: string, item: string, property: string,
     *   key: string}} The source, or null while none is picked. `key` names it whole, plugin
     *   and value, for the records kept of it.
     */
    function sourceOf(settings) {
        var plugin = settings && settings.pluginValuePlugin;
        var id = settings && settings.pluginValueId;
        var parts = typeof id === 'string' ? id.split('/') : [];
        if (typeof plugin !== 'string' || !plugin || parts.length !== 3
                || !parts[0] || !parts[1] || !parts[2]) {
            return null;
        }
        return { plugin: plugin, id: id, category: parts[0], item: parts[1], property: parts[2],
            key: plugin + '/' + id };
    }

    /**
     * @param {?Object} settings Settings.
     * @returns {number} How often the value is read (the Updates row, pluginValueEvery), in ms.
     */
    function everyMs(settings) {
        var every = settings && settings.pluginValueEvery;
        return Number(EVERY_CHOICES.indexOf(every) !== -1 ? every : EVERY_DEFAULT) * MINUTE_MS;
    }

    /**
     * @param {*} text A text as a plugin sent it.
     * @returns {string} The text on one line: control characters (the short form's separator
     *   among them, status_line.h STATUS_TEXT_ALT_SEP) and runs of spaces as one space,
     *   trimmed; '' for none.
     */
    function oneLine(text) {
        return typeof text === 'string'
            ? text.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').replace(/^ | $/g, '') : '';
    }

    /**
     * A number as the slot prints it: one decimal under 10, none from 10 up.
     * @param {number} n The number.
     * @returns {string}
     */
    function numberText(n) {
        var tenths = Math.round(n * 10) / 10;
        return String(Math.abs(tenths) < 10 ? tenths : Math.round(n));
    }

    /**
     * Format a target epoch timestamp (in seconds) as a compact countdown/overdue string
     * relative to nowMs (e.g. '1h 42m', '42m', '0m', '+5m', '2d 3h').
     * @param {number} tsSeconds Target timestamp in epoch seconds.
     * @param {number} nowMs Current time in epoch milliseconds.
     * @returns {string}
     */
    function countdownText(tsSeconds, nowMs) {
        var diff = tsSeconds - Math.floor(nowMs / 1000);
        var overdue = diff < 0;
        var abs = Math.abs(diff);
        var minsTotal = overdue ? Math.floor(abs / 60) : Math.ceil(abs / 60);
        var days = Math.floor(minsTotal / (24 * 60));
        var hours = Math.floor(minsTotal / 60) % 24;
        var mins = minsTotal % 60;
        var str;
        if (days > 0) {
            str = days + 'd ' + hours + 'h';
        } else {
            str = (hours > 0 ? hours + 'h ' : '') + mins + 'm';
        }
        return (overdue ? '+' : '') + str;
    }

    /**
     * The text the slot prints of a reading: its short text; else its number, with its unit
     * where the slot has the room ('%' and a unit that starts with the degree sign attach, any
     * other follows a space); else its timestamp formatted as a countdown relative to nowMs;
     * else its long text. Cut to the slot's cap at a character's edge, as the bake cuts any
     * text, so the settings page prints what the watch does.
     * @param {?{short: ?string, number: ?number, unit: ?string, long: ?string,
     *   timestamp: ?number}} reading The reading of a value kept (plugin-value-reads.js valueOf),
     *   or null for none.
     * @param {number} cap The slot's byte cap.
     * @param {number} [nowMs] Reference time in epoch milliseconds for timestamp countdowns
     *   (defaults to Date.now()).
     * @returns {string} The text; '--' for none.
     */
    function textFor(reading, cap, nowMs) {
        var short = oneLine(reading && reading.short);
        var unit;
        var text;
        if (short) {
            text = short;
        } else if (reading && reading.number !== null) {
            unit = oneLine(reading.unit);
            text = slotText.withUnit(numberText(reading.number),
                unit && unit !== '%' && unit.charAt(0) !== '\u00b0' ? ' ' + unit : unit, cap);
        } else if (reading && typeof reading.timestamp === 'number' && isFinite(reading.timestamp)
                && typeof nowMs === 'number' && isFinite(nowMs)) {
            text = countdownText(reading.timestamp, nowMs);
        } else {
            text = oneLine(reading && reading.long) || '--';
        }
        return utf8.truncateToByteCap(text, cap).str;
    }

    /**
     * Until when something read at an instant holds: a wait after it, or until the plugin said
     * it holds, whichever is later, but no more than LONGEST_WAIT_MS on. The rule both of when a
     * value is read again (plugin-value-reads.js nextReadAt) and of how long it shows.
     * @param {number} at When it was read, in epoch milliseconds.
     * @param {number} waitMs The wait.
     * @param {?number} validUntil Until when the plugin said it holds, or null.
     * @returns {number} The instant, in epoch milliseconds.
     */
    function heldUntil(at, waitMs, validUntil) {
        var until = at + waitMs;
        return validUntil === null ? until : Math.max(until, Math.min(validUntil, at + LONGEST_WAIT_MS));
    }

    /**
     * The reading the slot shows of a value at an instant: the value of the source the settings
     * pick, until three Updates intervals (at least SHOWN_AT_LEAST_MS) after it was read, or
     * until the plugin said it holds, whichever is later, but no more than LONGEST_WAIT_MS on.
     * @param {?Object} value The value kept (plugin-value-reads.js valueOf), or null.
     * @param {?Object} settings Settings.
     * @param {number} nowMs The instant, in epoch milliseconds.
     * @returns {?Object} The reading, or null: none kept, another source's, or too old.
     */
    function shownReading(value, settings, nowMs) {
        var source = sourceOf(settings);
        if (!value || !source || value.source !== source.key) { return null; }
        return nowMs < heldUntil(value.at, Math.max(3 * everyMs(settings), SHOWN_AT_LEAST_MS),
            value.validUntil) ? value.reading : null;
    }

    /**
     * Whether a reading formats as a live timestamp countdown (no shortText or numericValue,
     * with a finite timestamp).
     * @param {?Object} reading The reading (plugin-value-reads.js valueOf), or null.
     * @returns {boolean}
     */
    function isTimestampOnly(reading) {
        return Boolean(reading) && !oneLine(reading.short) && reading.number === null
            && typeof reading.timestamp === 'number' && isFinite(reading.timestamp);
    }

    /**
     * Encode an epoch-seconds timestamp as 8 lowercase hex characters for SLOT_LIVE_PLUGIN_DUE
     * (fits within STATUS_TEXT_EDGE_MAX = 8 bytes).
     * @param {number} tsSeconds Target timestamp in epoch seconds.
     * @returns {string}
     */
    function dueHex(tsSeconds) {
        var u = (Math.round(tsSeconds) >>> 0).toString(16);
        while (u.length < 8) { u = '0' + u; }
        return u;
    }

    var api = {
        EVERY_CHOICES: EVERY_CHOICES,
        EVERY_DEFAULT: EVERY_DEFAULT,
        valueId: valueId,
        sourceOf: sourceOf,
        everyMs: everyMs,
        oneLine: oneLine,
        isTimestampOnly: isTimestampOnly,
        dueHex: dueHex,
        textFor: textFor,
        heldUntil: heldUntil,
        shownReading: shownReading
    };

    // Dual-context export, the tail of status-line-catalog.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PluginValues = api;
    }
})();
