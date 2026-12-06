// src/pkjs/alerts/domain/countdown-wire.js
//
// The countdown alerts' entries as the watch reads them (COUNTDOWN_ENTRIES_UINT8, the countdown
// message, docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md): each entry a window and a
// text, packed back to back, at most ENTRIES_MAX_BYTES in all. An entry's head, then its text:
//
//   byte 0      the bar (bits 0-2: its line's place in status-line-catalog.js ALL_LINES, the
//               watch's StatusLineId), Replace slot text (REPLACE), Show seconds (bits 4-5,
//               SECONDS), Bold (BOLD) and ON: an event's window while it's on, whose from is the
//               event's start (countdown-entries.js part 'on')
//   byte 1      the slots in the order ticked, 2 bits each from bit 0: 1 left, 2 middle, 3 right;
//               bits 6-7 After a flick (FLICKS; 0 for a countdown that is no big alert)
//   byte 2      the icon, a StatusIconId (status-line-catalog.js ICONS)
//   bytes 3-6   from, 7-10 until: seconds since the epoch, UTC, little-endian
//   byte 11     the text's length, then the text: UTF-8 with time marks (plugin-value-text.js),
//               its elastic part (a value's Name) between two ELASTIC bytes
//
// The entries go in the Alerts tab's order, and the last ones that don't fit are left out. So is
// an entry the watch would refuse: it drops the whole tuple for one malformed entry
// (countdown.c countdown_bytes_ok), and every other countdown with it.
//
// LOCKSTEP: src/c/appendix/countdown.h, the layout and its limits (the text's: countdown-text.js).
// test/alerts/domain/countdown-wire.test.js reads the header's defines, and
// scripts/check-countdown-wire-lockstep.js has the watch's parser read what this packs.
//
// Pure. ES5 (PKJS), though only a watch that shows countdowns is sent any (payloadFor).

var catalog = require('../../status-bars/domain/status-line-catalog.js');
var pluginText = require('../../status-bars/domain/plugin-value-text.js');
var countdownText = require('./countdown-text.js');
var utf8 = require('../../lib/utf8.js');

/** The message's one tuple. */
var KEY = 'COUNTDOWN_ENTRIES_UINT8';

/** The most bytes the entries take, one persist slot's worth. */
var ENTRIES_MAX_BYTES = 256;
/** An entry's head: the 12 bytes before its text. */
var HEAD_BYTES = 12;
/** The most bytes an entry's text takes, on the wire and as the watch shows it (textRoom). */
var TEXT_MAX = countdownText.TEXT_MAX;

var REPLACE = 0x08;
var BOLD = 0x40;
var ON = 0x80;
var SECONDS_SHIFT = 4;
/** Show seconds' codes, by the setting's values (countdown.h CountdownSeconds). */
var SECONDS = { never: 0, lastMinute: 1, always: 2 };
/**
 * After a flick's codes, by the setting's values (countdown.h CountdownFlick), in byte 1's bits
 * 6-7; a countdown that is no big alert sends 0 (docs/adr/0012-big-alerts-answer-a-flick.md).
 */
var FLICK_SHIFT = 6;
var FLICKS = { keep: 1, icon: 2 };

/** The byte around a text's elastic part, and the same as a character. */
var ELASTIC = countdownText.ELASTIC;
var ELASTIC_CHAR = String.fromCharCode(ELASTIC);

/** The widest count in seconds the watch writes (countdown-text.js). */
var SECONDS_TEXT_MAX = countdownText.SECONDS_TEXT_MAX;

/** The highest icon id the watch takes (status_line.h STATUS_ICON_MAX). */
var ICON_MAX = Object.keys(catalog.ICONS).reduce(function (most, name) {
    return Math.max(most, catalog.ICONS[name]);
}, 0);

/**
 * @param {string} text An entry's text.
 * @param {string} seconds Its Show seconds: a SECONDS key.
 * @param {number} until The second it counts to, since the epoch.
 * @returns {number} The bytes its text takes as the watch shows it: each mark at the widest text
 *   it writes (plugin-value-text.js ROOM), the mark of until's minute at SECONDS_TEXT_MAX with
 *   Always, which counts that one in seconds a day long, and no byte for an ELASTIC.
 */
function textRoom(text, seconds, until) {
    var own = seconds === 'always' ? pluginText.momentMark(until * 1000) : null;
    return pluginText.roomOf(text.split(ELASTIC_CHAR).join(''), own ? function (mark) {
        var room = pluginText.ROOM[mark.charCodeAt(0)];
        return mark === own ? Math.max(room, SECONDS_TEXT_MAX) : room;
    } : null);
}

/**
 * @param {*} slots The slots ticked for an entry, in order.
 * @returns {?number} Byte 1, or null for no slot, one past the right or one twice.
 */
function slotsByte(slots) {
    if (!Array.isArray(slots) || slots.length < 1 || slots.length > 3) { return null; }
    var out = 0;
    for (var k = 0; k < slots.length; k++) {
        var s = slots[k];
        if ((s !== 0 && s !== 1 && s !== 2) || slots.indexOf(s) !== k) { return null; }
        out |= (s + 1) << (2 * k);
    }
    return out;
}

/**
 * @param {*} n A number.
 * @returns {boolean} Whether it is a second the four bytes hold.
 */
function isSecond(n) {
    return typeof n === 'number' && Math.floor(n) === n && n >= 0 && n <= 0xFFFFFFFF;
}

/**
 * @param {number} n A second since the epoch (isSecond).
 * @returns {number[]} Its four bytes, the lowest first.
 */
function le32(n) {
    return [n & 0xFF, Math.floor(n / 0x100) & 0xFF, Math.floor(n / 0x10000) & 0xFF,
        Math.floor(n / 0x1000000) & 0xFF];
}

/**
 * @param {string} text An entry's text.
 * @returns {boolean} Whether it has no elastic part or one, between two ELASTIC bytes.
 */
function elasticOk(text) {
    var count = text.split(ELASTIC_CHAR).length - 1;
    return count === 0 || count === 2;
}

/**
 * @param {*} flick An entry's After a flick: a FLICKS key, or null for a countdown that is no big
 *   alert.
 * @returns {number} Its code; -1 for anything else.
 */
function flickCode(flick) {
    if (flick === null || flick === undefined) { return 0; }
    return Object.prototype.hasOwnProperty.call(FLICKS, flick) ? FLICKS[flick] : -1;
}

/**
 * One entry's bytes.
 * @param {Object} entry An entry the phone built: `bar` (a line id of status-line-catalog.js
 *   ALL_LINES), `slots` (the slots ticked under Show in, in order: 0 left, 1 middle, 2 right),
 *   `replace` (Replace slot text), `seconds` (Show seconds, a SECONDS key), `bold`, `on` (an
 *   event's window while it's on), `flick` (After a flick, a FLICKS key, or null for no big
 *   alert), `icon` (a StatusIconId), `from` and `until` (seconds since the epoch, UTC) and `text`.
 * @returns {?number[]} Its head and its text; null for one the watch would refuse or never show:
 *   no bar or slot of the watch's, no After a flick of the watch's, a window that ends before it
 *   starts, or a text past TEXT_MAX (textRoom included) or with an ELASTIC byte left alone.
 */
function entryBytes(entry) {
    var line = catalog.ALL_LINES.indexOf(catalog.lineById(entry.bar));
    var seconds = Object.prototype.hasOwnProperty.call(SECONDS, entry.seconds) ? SECONDS[entry.seconds] : -1;
    var slots = slotsByte(entry.slots);
    var flick = flickCode(entry.flick);
    var icon = entry.icon;
    var text = typeof entry.text === 'string' ? entry.text : null;
    if (line < 0 || seconds < 0 || slots === null || flick < 0 || typeof icon !== 'number'
            || Math.floor(icon) !== icon || icon < 0 || icon > ICON_MAX || !isSecond(entry.from)
            || !isSecond(entry.until) || entry.from >= entry.until || text === null || !elasticOk(text)) {
        return null;
    }
    var bytes = utf8.encode(text);
    if (bytes.length > TEXT_MAX || textRoom(text, entry.seconds, entry.until) > TEXT_MAX) { return null; }
    return [line | (entry.replace ? REPLACE : 0) | (seconds << SECONDS_SHIFT) | (entry.bold ? BOLD : 0)
        | (entry.on ? ON : 0), slots | (flick << FLICK_SHIFT), icon].concat(le32(entry.from), le32(entry.until),
        [bytes.length], bytes);
}

/**
 * The entries' bytes: each entry the watch takes (entryBytes), in order, until one doesn't fit
 * the ENTRIES_MAX_BYTES; it and the ones after it are left out.
 * @param {Array<Object>} entries The entries, in the Alerts tab's order.
 * @returns {number[]} The tuple's bytes; none for no entry.
 */
function packEntries(entries) {
    var out = [];
    for (var i = 0; i < entries.length; i++) {
        var bytes = entryBytes(entries[i]);
        if (!bytes) { continue; }
        if (out.length + bytes.length > ENTRIES_MAX_BYTES) { break; }
        out = out.concat(bytes);
    }
    return out;
}

/**
 * The countdown message for a watch: the entries it should hold now, all of them, so a countdown
 * removed or ended on the phone leaves the watch too.
 * @param {Array<Object>} entries The entries, in the Alerts tab's order (entryBytes).
 * @param {?Object} env The watch's platform env (config-ui/lib/platform.js computeEnv).
 * @returns {?Object} The message's payload; null for a watch not known to show countdowns, which
 *   is sent none.
 */
function payloadFor(entries, env) {
    if (!env || !env.countdowns) { return null; }
    var payload = {};
    payload[KEY] = packEntries(entries);
    return payload;
}

module.exports = {
    KEY: KEY,
    ENTRIES_MAX_BYTES: ENTRIES_MAX_BYTES,
    HEAD_BYTES: HEAD_BYTES,
    TEXT_MAX: TEXT_MAX,
    REPLACE: REPLACE,
    BOLD: BOLD,
    ON: ON,
    SECONDS_SHIFT: SECONDS_SHIFT,
    SECONDS: SECONDS,
    FLICK_SHIFT: FLICK_SHIFT,
    FLICKS: FLICKS,
    ELASTIC: ELASTIC,
    SECONDS_TEXT_MAX: SECONDS_TEXT_MAX,
    ICON_MAX: ICON_MAX,
    textRoom: textRoom,
    entryBytes: entryBytes,
    packEntries: packEntries,
    payloadFor: payloadFor
};
