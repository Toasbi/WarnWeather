// src/pkjs/status-bars/domain/plugin-value-text.js
//
// The text and the icon a Plugin value slot sends the watch (bakeSlot): its slot text with each
// value's token written in the value's Format and Decimals (value-format.js valueText), fit to
// the slot's bytes (fitPieces), and the icon its Look draws (plugin-values.js iconId). A value in
// Time until goes as a time mark, which the watch writes as its countdown each minute
// (src/c/appendix/time_until.h, docs/adr/0011-time-until-counts-on-the-watch.md):
//
//   MARK       then DIGITS digits: a moment, its minute since the epoch (UTC).
//   SPAN_MARK  then DIGITS digits and SPAN_DIGITS more: a start, and the minutes it stays "now"
//              (an event while it is on).
//   DAY_MARK   then DIGITS digits: a day, its days since the epoch on the phone's calendar.
//
// Each digit is base BASE, a printable ASCII byte from DIGIT0 (' ', 0) to '~' (94), the most
// significant first. A mark counts in the slot's bytes as the larger of its own bytes and the
// widest text the watch writes for it (ROOM), so the text the watch writes always fits: the fit
// never cuts a mark, and drops it only with its token. expandMarks writes the marks as the watch
// does, for the settings page's pictures and the tests.
//
// LOCKSTEP: src/c/appendix/time_until.h, the marks and their digits, and through value-format.js
// untilText and dayUntilText their texts; test/status-bars/domain/plugin-value-text.test.js reads
// the header's defines.
//
// Pure. ES5 only (aplite PKJS, though aplite never shows the slot); dual context, for the
// settings page (window.PluginValueText).
(function () {
    var node = typeof require !== 'undefined';
    var pluginValues = node ? require('./plugin-values.js') : window.PluginValues;
    var valueFormat = node ? require('./value-format.js') : window.ValueFormat;
    var slots = node ? require('./plugin-value-slots.js') : window.PluginValueSlots;
    var utf8 = node ? require('../../lib/utf8.js') : window.Utf8;

    var MARK = 0x1D;
    var SPAN_MARK = 0x1C;
    var DAY_MARK = 0x1B;
    var DIGITS = 4;
    var SPAN_DIGITS = 2;
    var DIGIT0 = 0x20;
    var BASE = 95;

    var MINUTE_MS = 60 * 1000;
    var DAY_MS = 24 * 60 * MINUTE_MS;

    /** The bytes each mark takes on the wire, its byte and its digits. */
    var MARK_BYTES = {};
    MARK_BYTES[MARK] = 1 + DIGITS;
    MARK_BYTES[SPAN_MARK] = 1 + DIGITS + SPAN_DIGITS;
    MARK_BYTES[DAY_MARK] = 1 + DIGITS;

    /**
     * The bytes each mark counts as in its slot: its own, or the widest text the watch writes for
     * it ("23h59'" for a moment, "tomorrow" for a day), whichever is more.
     */
    var ROOM = {};
    ROOM[MARK] = Math.max(MARK_BYTES[MARK], utf8.byteLength(valueFormat.WIDEST_UNTIL.time));
    ROOM[SPAN_MARK] = Math.max(MARK_BYTES[SPAN_MARK], utf8.byteLength(valueFormat.WIDEST_UNTIL.time));
    ROOM[DAY_MARK] = Math.max(MARK_BYTES[DAY_MARK], utf8.byteLength(valueFormat.WIDEST_UNTIL.day));

    /** Every mark in a text, with its digits. */
    var MARKS = new RegExp('\\x1d[\\x20-\\x7e]{' + DIGITS + '}|\\x1c[\\x20-\\x7e]{' + (DIGITS + SPAN_DIGITS)
        + '}|\\x1b[\\x20-\\x7e]{' + DIGITS + '}', 'g');

    /** The fewest bytes a cut text value keeps: a character and the ellipsis. */
    var CUT_KEEPS = 4;

    /**
     * @param {number} n A number from 0 to BASE^count - 1.
     * @param {number} count Its digits.
     * @returns {string} Its digits, the most significant first.
     */
    function digitsOf(n, count) {
        var out = '';
        for (var i = 0; i < count; i++) {
            out = String.fromCharCode(DIGIT0 + n % BASE) + out;
            n = Math.floor(n / BASE);
        }
        return out;
    }

    /**
     * @param {string} text A text. @param {number} at Where its digits start.
     * @param {number} count How many.
     * @returns {number} Their number, or -1 where one is no digit.
     */
    function numberAt(text, at, count) {
        var n = 0;
        for (var i = 0; i < count; i++) {
            var d = text.charCodeAt(at + i) - DIGIT0;
            if (!(d >= 0 && d < BASE)) { return -1; }
            n = n * BASE + d;
        }
        return n;
    }

    /**
     * @param {number} n A number. @param {number} count Its digits.
     * @returns {boolean} Whether that many digits hold it.
     */
    function fits(n, count) {
        return n >= 0 && n < Math.pow(BASE, count);
    }

    /** The most minutes a span's digits hold (6 days 6 hours), and the stretch it moves on by. */
    var SPAN_MOST = Math.pow(BASE, SPAN_DIGITS) - 1;
    var SPAN_STEP = Math.floor(SPAN_MOST / 2);

    /**
     * The mark for a moment, or for a start and the minutes it stays now. A span longer than its
     * digits hold starts again a stretch (SPAN_STEP) later each time one has passed while it is
     * on, to at most its end less SPAN_MOST: the mark changes then, so the slot is baked again
     * (plugin-read-schedule.js, what it shows), half a span before the watch would read done.
     * @param {number} ms The moment, in epoch milliseconds.
     * @param {number} [endMs] When it stops being now (an event's end), for a span.
     * @param {number} [nowMs] The instant the mark is baked for; none counts from the start.
     * @returns {?string} A MARK, or a SPAN_MARK where it stays now for more than its own minute (at
     *   most as long as its digits hold); null where its minute is out of the digits' reach.
     */
    function momentMark(ms, endMs, nowMs) {
        var at = Math.floor(ms / MINUTE_MS);
        var end = typeof endMs === 'number' ? Math.floor(endMs / MINUTE_MS) : at + 1;
        var now = typeof nowMs === 'number' ? Math.floor(nowMs / MINUTE_MS) : at;
        if (end - at > SPAN_MOST && now > at) {
            at += Math.min(Math.floor((now - at) / SPAN_STEP) * SPAN_STEP, end - SPAN_MOST - at);
        }
        if (!fits(at, DIGITS)) { return null; }
        if (end - at > 1) {
            return String.fromCharCode(SPAN_MARK) + digitsOf(at, DIGITS) + digitsOf(Math.min(end - at, SPAN_MOST), SPAN_DIGITS);
        }
        return String.fromCharCode(MARK) + digitsOf(at, DIGITS);
    }

    /**
     * @param {number} dayMs A day, at 00:00 UTC on it (value-format.js shapeOf's 'day').
     * @returns {?string} Its DAY_MARK; null where it is out of the digits' reach.
     */
    function dayMark(dayMs) {
        var day = Math.floor(dayMs / DAY_MS);
        return fits(day, DIGITS) ? String.fromCharCode(DAY_MARK) + digitsOf(day, DIGITS) : null;
    }

    /**
     * @param {string} mark A mark with its digits.
     * @param {number} nowMin Now's minute since the epoch.
     * @param {number} today Today's days since the epoch, on the local calendar.
     * @returns {string} Its text as the watch writes it at that minute (time_until.h
     *   time_until_mark_text): '--' where a digit is none.
     */
    function markText(mark, nowMin, today) {
        var at = numberAt(mark, 1, DIGITS);
        var lasts = mark.length > 1 + DIGITS ? numberAt(mark, 1 + DIGITS, SPAN_DIGITS) : 1;
        if (at < 0 || lasts < 0) { return '--'; }
        if (mark.charCodeAt(0) === DAY_MARK) { return valueFormat.dayUntilText(at - today); }
        return valueFormat.untilText(at - nowMin, lasts > 0 ? lasts : 1);
    }

    /**
     * A slot's text as the watch shows it at an instant: each mark written as its countdown
     * (time_until.h time_until_expand). A mark cut short ends the text.
     * @param {string} text A slot's text, as bakeSlot writes it.
     * @param {number} nowMs The instant, in epoch milliseconds.
     * @returns {string}
     */
    function expandMarks(text, nowMs) {
        var now = new Date(nowMs);
        var nowMin = Math.floor(nowMs / MINUTE_MS);
        var today = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
        var out = '';
        var i = 0;
        var len;
        while (i < text.length) {
            len = MARK_BYTES[text.charCodeAt(i)] || 0;
            if (!len) {
                out += text.charAt(i);
                i += 1;
                continue;
            }
            if (i + len > text.length) { break; }
            out += markText(text.substr(i, len), nowMin, today);
            i += len;
        }
        return out;
    }

    /**
     * @param {string} text A text that may hold marks.
     * @param {function(string): number} [markRoom] The bytes a mark, with its digits, counts as:
     *   its ROOM where this is omitted (a countdown alert's seconds take more, countdown-wire.js).
     * @returns {number} Its bytes in its slot: each mark at its ROOM.
     */
    function roomOf(text, markRoom) {
        var marks = 0;
        var plain = text.replace(MARKS, function (mark) {
            marks += markRoom ? markRoom(mark) : ROOM[mark.charCodeAt(0)];
            return '';
        });
        return utf8.byteLength(plain) + marks;
    }

    /**
     * @param {Object} reading A reading whose value is in Time until (value-format.js formatFor).
     * @param {number} nowMs The instant the slot is baked for.
     * @returns {?string} Its mark: a day's for a day, a moment's (or its span's, while it stays
     *   now till its endTime) for a time; null where its digits do not reach it.
     */
    function untilMark(reading, nowMs) {
        return valueFormat.shapeOf(reading) === 'day' ? dayMark(reading.time)
            : momentMark(reading.time, reading.endTime, nowMs);
    }

    /**
     * @param {Object} parts A number's parts (value-format.js numberParts).
     * @returns {number} The decimals its digits write.
     */
    function decimalsIn(parts) {
        var at = parts.digits.lastIndexOf(parts.point);
        var match = at < 0 ? null : /^\d+/.exec(parts.digits.slice(at + 1));
        return match ? match[0].length : 0;
    }

    /**
     * A piece of a slot's text as it is fit: the user's words, or a value's token written out.
     * @typedef {Object} TextPiece
     * @property {string} text Its text.
     * @property {boolean} token Whether it is a value's.
     * @property {number} at The value's place among the slot's values (token {1} is 0); -1 for
     *   the user's words.
     * @property {boolean} mark Whether its text is a time mark, which is never cut.
     * @property {?Object} number A number's: its reading, format, parts and whether its unit is
     *   kept; null for any other.
     */

    /**
     * @param {string} words The user's words.
     * @returns {TextPiece} Them, without a control byte: the marks are the only ones the slot sends.
     */
    function wordsPiece(words) {
        return { text: words.replace(/[\u0000-\u001f\u007f]/g, ''), token: false, at: -1, mark: false, number: null };
    }

    /**
     * A value's token as its slot text writes it.
     * @param {?Object} value Its value (plugin-value-slots.js SlotValue), or null for none.
     * @param {?Object} reading The reading it shows, or null for none.
     * @param {number} at The value's place among the slot's values.
     * @param {number} cap The slot's bytes. @param {?Object} settings Settings: the clock's format.
     * @param {number} nowMs The instant the slot is baked for.
     * @returns {TextPiece} '--' for no reading; a mark for Time until; else the value's text in its
     *   Format and Decimals, a number in its parts.
     */
    function tokenPiece(value, reading, at, cap, settings, nowMs) {
        var piece = { text: '--', token: true, at: at, mark: false, number: null };
        var format = value && reading ? valueFormat.formatFor(reading, value.format) : '';
        var mark = format === 'until' ? untilMark(reading, nowMs) : null;
        var parts = value && reading && valueFormat.takesDecimals(reading)
            ? valueFormat.numberParts(reading, format, value.decimals) : null;
        if (!value || !reading) { return piece; }
        if (mark) {
            piece.text = mark;
            piece.mark = true;
        } else if (parts) {
            piece.number = { reading: reading, format: format, parts: parts, unit: true };
            piece.text = parts.lead + parts.digits + parts.trail;
        } else {
            piece.text = valueFormat.valueText(reading, format, value.decimals, cap, settings, nowMs);
        }
        return piece;
    }

    /**
     * @param {TextPiece[]} pieces A text's pieces.
     * @returns {number} Its bytes in its slot (roomOf).
     */
    function piecesRoom(pieces) {
        return pieces.reduce(function (sum, piece) { return sum + roomOf(piece.text); }, 0);
    }

    /**
     * @param {TextPiece[]} pieces A text's pieces (mutated).
     * @returns {TextPiece[]} Them without a blank at either end of the text (only the user's words
     *   can have one: a mark's digit may be a blank, and a value's text has none), nor words that
     *   are left empty.
     */
    function trimmed(pieces) {
        var first = pieces[0];
        var last = pieces[pieces.length - 1];
        if (first && !first.token) { first.text = first.text.replace(/^\s+/, ''); }
        if (last && !last.token) { last.text = last.text.replace(/\s+$/, ''); }
        return pieces.filter(function (piece) { return piece.token || piece.text; });
    }

    /**
     * @param {TextPiece} piece A number's piece. @param {string} dec Its Decimals now.
     * @returns {void} Its number written again with those decimals.
     */
    function renumber(piece, dec) {
        var n = piece.number;
        n.parts = valueFormat.numberParts(n.reading, n.format, dec);
        piece.text = n.parts.lead + n.parts.digits + (n.unit ? n.parts.trail : '');
    }

    /**
     * The numbers' rules of the fit, each only while the text is still over: a decimal less, each
     * number in turn from the last, until none has one left; then their units, from the last.
     * @param {TextPiece[]} pieces A text's pieces (mutated). @param {number} cap The slot's bytes.
     * @returns {void}
     */
    function fitNumbers(pieces, cap) {
        var numbers = pieces.filter(function (piece) { return piece.number; }).reverse();
        var dropped = true;
        while (piecesRoom(pieces) > cap && dropped) {
            dropped = false;
            numbers.forEach(function (piece) {
                var decimals = decimalsIn(piece.number.parts);
                if (piecesRoom(pieces) > cap && decimals > 0) {
                    renumber(piece, String(Math.min(decimals - 1, 3)));
                    dropped = true;
                }
            });
        }
        numbers.forEach(function (piece) {
            if (piecesRoom(pieces) > cap && piece.number.parts.trail) {
                piece.number.unit = false;
                piece.text = piece.number.parts.lead + piece.number.parts.digits;
            }
        });
    }

    /**
     * Cut the longest text value of a text, an ellipsis after it (plugin-values.js fitText), as
     * far as the text must lose: only where that leaves it at least CUT_KEEPS bytes.
     * @param {TextPiece[]} pieces A text's pieces (mutated). @param {number} cap The slot's bytes.
     * @returns {boolean} Whether the text fits now.
     */
    function cutLongest(pieces, cap) {
        var longest = pieces.filter(function (piece) { return piece.token && !piece.mark && !piece.number; })
            .reduce(function (best, piece) {
                return !best || utf8.byteLength(piece.text) > utf8.byteLength(best.text) ? piece : best;
            }, null);
        var room = longest ? utf8.byteLength(longest.text) - (piecesRoom(pieces) - cap) : 0;
        if (room < CUT_KEEPS) { return false; }
        longest.text = pluginValues.fitText(longest.text, room);
        return piecesRoom(pieces) <= cap;
    }

    /**
     * Cut the user's words from the end of a text, as far as it must lose: only where they hold
     * that many bytes. Words that end on a blank before a value keep one there, so a cut never
     * runs them into the value, nor two values into one.
     * @param {TextPiece[]} pieces A text's pieces (mutated). @param {number} cap The slot's bytes.
     * @param {boolean} [all] Whether to cut them even where that leaves the text over.
     * @returns {boolean} Whether the text fits now.
     */
    function cutWords(pieces, cap, all) {
        var words = pieces.filter(function (piece) { return !piece.token; });
        var held = words.reduce(function (sum, piece) { return sum + utf8.byteLength(piece.text); }, 0);
        var over = piecesRoom(pieces) - cap;
        if (over <= 0) { return true; }
        if (held < over && !all) { return false; }
        for (var i = words.length - 1; i >= 0 && over > 0; i--) {
            var bytes = utf8.byteLength(words[i].text);
            var blank = /\s$/.test(words[i].text) && pieces.indexOf(words[i]) < pieces.length - 1 ? ' ' : '';
            words[i].text = utf8.truncateToByteCap(words[i].text, Math.max(0, bytes - over - blank.length)).str
                .replace(/\s+$/, '') + blank;
            over -= bytes - utf8.byteLength(words[i].text);
        }
        return piecesRoom(pieces) <= cap;
    }

    /**
     * @param {Array<Object>} all A slot text's pieces (plugin-value-slots.js piecesOf).
     * @param {number} keep How many of its tokens to keep, the first ones.
     * @returns {Array<Object>} The pieces up to the last one kept, and the words after it where it
     *   keeps them all: the words before a token that drops drop with it.
     */
    function firstTokens(all, keep) {
        var tokens = 0;
        var out = [];
        for (var i = 0; i < all.length; i++) {
            if (all[i].token) { tokens += 1; }
            if (tokens > keep || (tokens === keep && !all[i].token && keep < countTokens(all))) { break; }
            out.push(all[i]);
        }
        return out;
    }

    /**
     * @param {Array<Object>} pieces A slot text's pieces.
     * @returns {number} How many of them are tokens.
     */
    function countTokens(pieces) {
        return pieces.filter(function (piece) { return piece.token; }).length;
    }

    /**
     * Fit a slot text to its bytes, with all of its tokens where it can, else with the first ones,
     * one fewer at a time (the words before a token that drops drop with it), down to the first.
     * With each set, one rule after another, each only while the text is still over: the numbers
     * drop decimals, then their units (fitNumbers); the longest text value is cut (cutLongest);
     * the user's words are cut from the end (cutWords). With the first token alone and still over,
     * the words go, and the token is cut as the slot cuts one value alone (plugin-values.js
     * fitText). A mark is never cut.
     * @param {Array<Object>} all The slot text's pieces (plugin-value-slots.js piecesOf).
     * @param {function(Object): TextPiece} pieceOf Writes a piece (tokenPiece, wordsPiece).
     * @param {number} cap The slot's bytes.
     * @returns {TextPiece[]} The pieces that are left, in their order.
     */
    function fitPieces(all, pieceOf, cap) {
        var pieces;
        for (var keep = countTokens(all); keep >= 1; keep--) {
            pieces = trimmed(firstTokens(all, keep).map(pieceOf));
            fitNumbers(pieces, cap);
            if (piecesRoom(pieces) <= cap || cutLongest(pieces, cap) || cutWords(pieces, cap)) { return trimmed(pieces); }
        }
        pieces = trimmed((countTokens(all) ? firstTokens(all, 1) : all).map(pieceOf));
        fitNumbers(pieces, cap);
        cutWords(pieces, cap, true);
        pieces = trimmed(pieces);
        pieces.forEach(function (piece) {
            if (piece.token && !piece.mark && piecesRoom(pieces) > cap) {
                piece.text = pluginValues.fitText(piece.text, Math.max(0, roomOf(piece.text) - (piecesRoom(pieces) - cap)));
            }
        });
        return pieces;
    }

    /**
     * @param {Array<?Object>} readings The reading each value shows, or null.
     * @returns {number} The value whose icon a slot draws: the first whose reading is on or off,
     *   else the first.
     */
    function iconValue(readings) {
        for (var i = 0; i < readings.length; i++) {
            if (readings[i] && typeof readings[i].state === 'boolean') { return i; }
        }
        return 0;
    }

    /**
     * @param {string} text A text that is no value's.
     * @returns {TextPiece} It as a piece of its own: no token, nothing to fit.
     */
    function plainPiece(text) {
        return { text: text, token: false, at: -1, mark: false, number: null };
    }

    /**
     * The pieces and the icon a Plugin value slot sends the watch (bakeSlot), each piece as it is
     * fit: a countdown marks one of them as the part the watch may shorten (countdown-entries.js).
     *   - The icon its Look draws (plugin-values.js iconId): one that turns, in the form of the
     *     first value that is on or off (iconValue); the text-only id in the Text look.
     *   - In the Icon look no text while the icon's value has a reading, '--' while it has none,
     *     so an icon in its off form never passes for a value that is off.
     *   - Else its slot text with each token written (tokenPiece) and fit to its bytes
     *     (fitPieces); '--' while none of its values has a reading.
     * @param {Object} slot What the slot shows (plugin-value-slots.js slotOf).
     * @param {Array<?Object>} readings The reading each of its values shows (plugin-values.js
     *   shownFrom), or null.
     * @param {number} cap The slot's bytes.
     * @param {?Object} settings Settings: the clock's format.
     * @param {number} nowMs The instant the slot is baked for, in epoch milliseconds.
     * @returns {{pieces: TextPiece[], icon: number}} The pieces in their order, the time marks in
     *   them, and the icon id.
     */
    function bakePieces(slot, readings, cap, settings, nowMs) {
        var shown = slot.values.map(function (value, i) { return value ? readings[i] || null : null; });
        var at = iconValue(shown);
        var icon = pluginValues.iconId(slot, shown[at] || null);
        if (!pluginValues.printsText(slot)) { return { pieces: [plainPiece(shown[at] ? '' : '--')], icon: icon }; }
        if (!shown.some(Boolean)) { return { pieces: [plainPiece('--')], icon: icon }; }
        return {
            pieces: fitPieces(slots.piecesOf(slot.text), function (piece) {
                var place = piece.token ? piece.token - 1 : -1;
                return place >= 0 ? tokenPiece(slot.values[place] || null, shown[place] || null, place, cap, settings,
                    nowMs) : wordsPiece(piece.words);
            }, cap),
            icon: icon
        };
    }

    /**
     * The text and the icon a Plugin value slot sends the watch: its pieces (bakePieces) joined.
     * @param {Object} slot bakePieces'. @param {Array<?Object>} readings bakePieces'.
     * @param {number} cap bakePieces'. @param {?Object} settings bakePieces'.
     * @param {number} nowMs bakePieces'.
     * @returns {{text: string, icon: number}} The text, with its time marks, and the icon id.
     */
    function bakeSlot(slot, readings, cap, settings, nowMs) {
        var baked = bakePieces(slot, readings, cap, settings, nowMs);
        return { text: baked.pieces.map(function (piece) { return piece.text; }).join(''), icon: baked.icon };
    }

    var api = {
        MARK: MARK,
        SPAN_MARK: SPAN_MARK,
        DAY_MARK: DAY_MARK,
        DIGITS: DIGITS,
        SPAN_DIGITS: SPAN_DIGITS,
        DIGIT0: DIGIT0,
        BASE: BASE,
        ROOM: ROOM,
        momentMark: momentMark,
        dayMark: dayMark,
        expandMarks: expandMarks,
        roomOf: roomOf,
        bakePieces: bakePieces,
        bakeSlot: bakeSlot
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PluginValueText = api;
    }
})();
