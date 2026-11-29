// src/pkjs/alerts/domain/countdown-entries.js
//
// The entries a countdown sends the watch (countdown-wire.js, docs/adr/0010-countdown-alerts-
// show-by-the-watch-clock.md): for each of its windows (when it shows), one entry for each bar its
// Show in ticks slots of, the window's from and until, and its text baked from its text card.
//
// Its windows come from the entries its last read kept (countdown-reads.js heard), the soonest
// first, at most WINDOWS, each starting no earlier than the one before ends, so a countdown never
// fills two slots of a bar at once:
//   - before  Show when's minutes before the time it counts to, until that time; for one that
//             shows While it's active (a timer), from since when it is heard. In the hours set
//             only, for one that shows so (Swiss Trains): the window ends with them.
//   - on      An event while it's on (Calendar's While it's on, not Hide), from its start to its
//             end: the name and Time left to the end ("Dentist 12' left") or the End time
//             ("Dentist to 14:30").
//   - paused  A timer that is paused: the time left as words, from since when it is heard, held a
//             quarter hour at a time past two of its checks (HOLD_MS), so it is sent again only
//             that often, and goes when the phone side no longer checks it.
//
// The text: the text card baked as a Plugin value slot's (plugin-value-text.js bakePieces), at
// countdown-wire.js TEXT_MAX less the two ELASTIC bytes, and less what Always takes more for the
// count to until (textRoom); its first value of words (a name, never a paused timer's time left) between the ELASTIC bytes, the
// part the watch shortens where the slot is narrow. Show seconds goes only with a text that
// counts to until: a paused timer, an End time or a text that counts to nothing else never wakes
// the watch each second.
//
// Pure. ES5 (PKJS).

var reads = require('./countdown-reads.js');
var wire = require('./countdown-wire.js');
var pluginText = require('../../status-bars/domain/plugin-value-text.js');
var pluginValues = require('../../status-bars/domain/plugin-values.js');
var catalog = require('../../status-bars/domain/status-line-catalog.js');
var valueFormat = require('../../status-bars/domain/value-format.js');

var SECOND_MS = 1000;
var MINUTE_MS = 60 * SECOND_MS;

/** The most windows a countdown sends. */
var WINDOWS = 2;

/** A paused timer's window grows by this much at a time. */
var HOLD_MS = 15 * MINUTE_MS;

var ELASTIC_CHAR = String.fromCharCode(wire.ELASTIC);

/** What Always takes more for the count to until than the slot's own room for it. */
var ALWAYS_ROOM = Math.max(0, wire.SECONDS_TEXT_MAX - pluginText.ROOM[pluginText.MARK]);

/**
 * @param {Object} countdown A countdown.
 * @returns {number} The bytes its text is fit to: TEXT_MAX less the ELASTIC pair, and less
 *   ALWAYS_ROOM with Always.
 */
function capOf(countdown) {
    return wire.TEXT_MAX - 2 - (countdown.seconds === 'always' ? ALWAYS_ROOM : 0);
}

/**
 * @param {Object} countdown A countdown (its Check interval).
 * @param {number} at When its last read was heard.
 * @returns {number} Until when a paused timer shows: past two of its checks, to the next HOLD_MS.
 */
function holdUntil(countdown, at) {
    return (Math.floor((at + 2 * countdown.every * SECOND_MS) / HOLD_MS) + 1) * HOLD_MS;
}

/**
 * @param {Object} countdown A countdown.
 * @param {Object} item One of its entries kept (countdown-reads.js heard).
 * @param {number} at When it was heard.
 * @returns {Array<{from: number, until: number, part: string}>} The windows it shows in, in order.
 */
function partsOf(countdown, item, at) {
    var out;
    if (item.to === null) { return [{ from: item.since, until: holdUntil(countdown, at), part: 'paused' }]; }
    out = [{ from: reads.showsFrom(countdown, item), until: item.to, part: 'before' }];
    if (item.end !== null && countdown.whileOn !== null && countdown.whileOn !== 'hide') {
        out.push({ from: item.to, until: item.end, part: 'on' });
    }
    return out;
}

/**
 * @param {Object} countdown A countdown that shows only in its hours.
 * @param {number} from A window's start. @param {number} until Its end.
 * @returns {?{from: number, until: number}} The part of it in the countdown's hours: from the
 *   first instant in them, to the end of their range; null for none.
 */
function inItsHours(countdown, from, until) {
    var start = reads.nextInHours(countdown, from);
    var end = start === null || start >= until ? null : reads.hoursEndAt(countdown, start);
    return end === null ? null : { from: start, until: Math.min(until, end) };
}

/**
 * A countdown's windows (the header).
 * @param {Object} countdown A countdown.
 * @param {?Object} value Its value kept (countdown-reads.js valueOf), or null.
 * @returns {Array<{from: number, until: number, part: string, item: Object}>} At most WINDOWS, in
 *   order, none starting before the one before it ends; none for no value.
 */
function windowsOf(countdown, value) {
    var out = [];
    var last = -Infinity;
    (value ? value.items : []).forEach(function (item) {
        partsOf(countdown, item, value.at).forEach(function (part) {
            var from = Math.max(part.from, last);
            var span = countdown.kind.show === 'hours' ? inItsHours(countdown, from, part.until)
                : { from: from, until: part.until };
            if (!span || span.from >= span.until || out.length >= WINDOWS) { return; }
            out.push({ from: span.from, until: span.until, part: part.part, item: item });
            last = span.until;
        });
    });
    return out;
}

/**
 * @param {string} text Words.
 * @returns {Object} A reading of them alone (plugin-value-reads.js FIELDS), which a token prints
 *   as they are.
 */
function wordsReading(text) {
    return { short: text, time: null, number: null, unit: null, state: null, long: null };
}

/**
 * @param {number} ms An instant.
 * @returns {Object} A reading of it alone.
 */
function momentReading(ms) {
    return { short: null, time: ms, number: null, unit: null, state: null, long: null };
}

/**
 * @param {Object} item An entry kept.
 * @param {?string} property A property (countdown-reads.js propertyOf), or null.
 * @returns {?Object} The entry's reading of it; null for none.
 */
function readingIn(item, property) {
    return property !== null ? item.readings[property] || null : null;
}

/** An event while it's on: its text, with its name ({1}) and without, by While it's on. */
var ON_TEXT = {
    left: { named: '{1} {2} left', alone: '{1} left', format: 'until' },
    end: { named: '{1} to {2}', alone: 'to {1}', format: 'hm' }
};

/**
 * The text card a window shows, the reading of each of its values, and its name.
 * @param {Object} countdown A countdown.
 * @param {{part: string, item: Object}} w One of its windows.
 * @returns {{slot: Object, readings: Array<?Object>, name: number}} The card (plugin-value-slots.js
 *   SlotModel) and its readings: the countdown's own card, the time counted to as the time left
 *   in words while paused; for an event while it's on, its name and its end (the header). Its
 *   name is the place of its first value of words, a paused time left aside; -1 for none.
 */
function cardOf(countdown, w) {
    var card = countdown.text;
    var item = w.item;
    var kind = countdown.kind;
    var on = w.part === 'on' ? ON_TEXT[countdown.whileOn] : null;
    var name = -1;
    var readings = card.values.map(function (value, i) {
        var property = reads.propertyOf(countdown, value);
        var reading;
        if (w.part === 'paused' && property === countdown.to.id) {
            return wordsReading(valueFormat.untilText(Math.ceil(item.left / MINUTE_MS)));
        }
        reading = readingIn(item, property);
        if (name === -1 && valueFormat.shapeOf(reading) === 'text') { name = i; }
        return reading;
    });
    var end;
    if (!on) { return { slot: card, readings: readings, name: name }; }
    end = { source: kind.plugin, path: kind.category + '/' + reads.itemOf(countdown) + '/' + kind.end,
        position: 1, id: '', name: '', format: on.format, decimals: '', pluginName: kind.name, valueName: '' };
    return {
        slot: { text: name === -1 ? on.alone : on.named, values: name === -1 ? [end] : [card.values[name], end],
            look: card.look, icon: card.icon },
        readings: name === -1 ? [momentReading(item.end)] : [readings[name], momentReading(item.end)],
        name: name === -1 ? -1 : 0
    };
}

/**
 * @param {Array<Object>} pieces A text's pieces as fit (plugin-value-text.js bakePieces).
 * @param {number} name The place of the value that is its name (cardOf), or -1.
 * @returns {string} The text, the name's first piece between the ELASTIC bytes.
 */
function joinWithName(pieces, name) {
    var named = false;
    return pieces.map(function (piece) {
        if (named || piece.at !== name || name === -1 || !piece.text) { return piece.text; }
        named = true;
        return ELASTIC_CHAR + piece.text + ELASTIC_CHAR;
    }).join('');
}

/**
 * @param {Object} countdown A countdown (its kind's paused icon).
 * @param {number} icon The icon its card draws.
 * @returns {number} The paused form where the card draws an icon and the watch draws that form,
 *   else the card's.
 */
function pausedIcon(countdown, icon) {
    var name = countdown.kind.pausedIcon;
    return name && icon !== catalog.ICONS.PLUGIN_TEXT && Object.prototype.hasOwnProperty.call(pluginValues.ICON_FORMS, name)
        ? pluginValues.ICON_FORMS[name][0] : icon;
}

/**
 * The entries a countdown sends (the header), all of its windows, ended or not: the source sends
 * those still to come (countdown-source.js entries).
 * @param {Object} countdown A countdown (countdown-settings.js Countdown).
 * @param {?Object} value Its value kept (countdown-reads.js valueOf), or null.
 * @param {?Object} settings Settings: the clock's format.
 * @param {number} nowMs The instant the texts are baked for.
 * @returns {Array<Object>} The entries (countdown-wire.js entryBytes), each window's in its bars'
 *   order, the windows in time order.
 */
function entriesOf(countdown, value, settings, nowMs) {
    var out = [];
    windowsOf(countdown, value).forEach(function (w) {
        var card = cardOf(countdown, w);
        var baked = pluginText.bakePieces(card.slot, card.readings, capOf(countdown), settings, nowMs);
        var text = joinWithName(baked.pieces, card.name);
        var from = Math.floor(w.from / SECOND_MS);
        var until = Math.floor(w.until / SECOND_MS);
        var mark = pluginText.momentMark(until * SECOND_MS);
        var counts = mark !== null && text.indexOf(mark) !== -1;
        var icon = w.part === 'paused' ? pausedIcon(countdown, baked.icon) : baked.icon;
        countdown.showIn.forEach(function (one) {
            if (!one.slots.length) { return; }
            out.push({ bar: one.bar, slots: one.slots.slice(), replace: countdown.replace,
                seconds: counts ? countdown.seconds : 'never', bold: countdown.bold, icon: icon, from: from,
                until: until, text: text });
        });
    });
    return out;
}

module.exports = {
    WINDOWS: WINDOWS,
    HOLD_MS: HOLD_MS,
    capOf: capOf,
    holdUntil: holdUntil,
    windowsOf: windowsOf,
    entriesOf: entriesOf
};
