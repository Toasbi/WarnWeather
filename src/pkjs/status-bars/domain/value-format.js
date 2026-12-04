// src/pkjs/status-bars/domain/value-format.js
//
// How a Plugin value's reading is written in its slot's text: its Format and its Decimals, which
// the value's screen offers as chips (canvas rounds 31 and 33). A reading has a shape (shapeOf),
// and each shape offers its formats (FORMATS), Auto first:
//
//   number    Auto ('1240 ppm'), bare ('1240', without the unit) and short ('1.2k').
//   currency  Auto ('€189.84'), bare ('189.84') and short ('$6012.28' as '6k').
//   percent   Auto ('+0.39%') and bare ('+0.39').
//   time      Auto (as the slot prints it alone, plugin-values.js unfitText: '14:30',
//             'Sat 9:15'), hm ('14:30'), dhm ('Sat 14:30'), d ('28 Nov'), dmhm ('28 Nov 14:30')
//             and until (Time until: '1h20'').
//   day       Auto, d ('28 Nov') and until ('tomorrow'): a moment at 00:00 UTC beside words, as
//             the Pebble app sends an all-day event.
//   state, text  Auto alone.
//
// A number comes from the reading's short text where that is one number with its marks
// (numberIn: a sign, a currency, a unit), so its formats keep the plugin's way of writing it
// (Stocks sends '€189.84' and '+0.39%' as text); else from its number and unit. Auto writes it
// as the plugin does, its words where the short text is words beside the number; bare and short
// keep only its sign. Decimals: As sent ('') keeps the digits the plugin sends; 0 to 3 rounds to
// that many, half away from zero, with the plugin's separators. The short form writes 1,000 up in
// thousands and a million up in millions, As sent with one decimal under 100 of its unit and none
// from 100 up, a whole one without '.0' ('5k', as the Steps slot prints a count).
//
// Time until is counted on the watch, minute by minute, from the moment the phone sends:
// untilText is its text for the page's samples and the tests, and the watch writes the same
// (time_until.h): '2d', '1h20'', '25'', 'now', then 'done' until the plugin sends its next time;
// a day 'today', 'tomorrow', '3d'.
//
// valueText writes a value whole: the slot's text fits its values together (plugin-values.js
// fitText rounds a number that does not fit, then cuts). Pure. ES5 only (aplite PKJS); dual
// context, as plugin-values.js is, for the settings page (window.ValueFormat).
(function () {
    var node = typeof require !== 'undefined';
    var slotText = node ? require('./slot-text.js') : window.SlotText;
    var pluginValues = node ? require('./plugin-values.js') : window.PluginValues;

    var MINUTE_MS = 60 * 1000;
    var DAY_MS = 24 * 60 * MINUTE_MS;
    var MINUTES_PER_DAY = 24 * 60;

    /** Each shape's formats, Auto ('') first, in the order its chips show them. */
    var FORMATS = {
        number: ['', 'bare', 'short'],
        currency: ['', 'bare', 'short'],
        percent: ['', 'bare'],
        time: ['', 'hm', 'dhm', 'd', 'dmhm', 'until'],
        day: ['', 'd', 'until'],
        state: [''],
        text: ['']
    };

    /** The Decimals a number offers: As sent (''), then 0 to 3. */
    var DECIMALS = ['', '0', '1', '2', '3'];

    /** The mark after a count of minutes ('25'', '1h20'', canvas round 31). */
    var MINUTE_MARK = '\'';

    /** The widest Time until texts, the room a value that counts takes in its slot's text. */
    var WIDEST_UNTIL = {time: '23h59' + MINUTE_MARK, day: 'tomorrow'};

    /**
     * A short text that is one number with its marks: before it a sign, a currency sign or a
     * currency code and a blank, a sign ('+$23.45', '-€2.31', 'CHF 92.14'); its digits with
     * their separators; after it a unit that starts with a blank, '%' or the degree sign ('1240
     * ppm', '87%', '21.5°C', '189,84 €'). Words before it ('Days 12') or a unit stuck to it ('5G')
     * make it words.
     */
    var TEXT_NUMBER = new RegExp('^([+\\-\\u2212]?(?:[$\\u20ac\\u00a3\\u00a5\\u20b9\\u20a9]|[A-Z]{3} )?[+\\-\\u2212]?)'
        + '(\\d+(?:[.,]\\d+)*)((?: ?[%\\u00b0][^\\d\\s]{0,5}| [^\\d\\s]{1,6})?)$');

    /** A currency among a number's marks: a currency sign, or a code of three capitals. */
    var CURRENCY = /[$€£¥₹₩]|[A-Z]{3}/;

    /**
     * A number with the marks a reading writes it with.
     * @typedef {Object} MarkedNumber
     * @property {number} value The number, signed.
     * @property {string} lead What comes before its digits: its sign and a currency ('-€', 'CHF ').
     * @property {string} trail What comes after them: its unit (' ppm', '%'), '' for none.
     * @property {string} digits Its digits as sent, without the sign ('6012.28', '1,234,567').
     * @property {string} point Its decimal point, '.' or ','.
     * @property {string} group What sets off its thousands, '' for nothing.
     * @property {boolean} fromText Whether it is the reading's short text.
     */

    /**
     * @param {string} digits A number's digits with their separators (TEXT_NUMBER).
     * @param {string} before The text before them. @param {string} after The text after them.
     * @returns {?{value: number, point: string, group: string}} What they say: with no separator,
     *   a whole number; with a last one that is sure to set off decimals (plugin-values.js
     *   sureDecimals), a number with that point and the other separator between its thousands;
     *   with one separator used twice or more between groups of three, a whole number; else null
     *   ('1.234' may be 1234, '19.45' a clock time).
     */
    function digitsValue(digits, before, after) {
        var dot = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
        var point = digits.charAt(dot);
        var whole = digits.slice(0, dot);
        var group;
        if (dot < 0) { return {value: Number(digits), point: '.', group: ''}; }
        if (pluginValues.sureDecimals(digits, dot, before, after)) {
            // The point is its only separator of its kind, so any in the whole number is the other.
            group = whole.replace(/\d/g, '').charAt(0);
            if (!/^\d+$|^\d{1,3}(?:[.,]\d{3})+$/.test(whole)) { return null; }
            return {value: Number(whole.replace(/\D/g, '') + '.' + digits.slice(dot + 1)), point: point, group: group};
        }
        // A whole number in groups of three, every separator the same ('1,234,567').
        if (digits.replace(/\d/g, '').split(point).join('') !== '' || !/^\d{1,3}(?:[.,]\d{3}){2,}$/.test(digits)) {
            return null;
        }
        return {value: Number(digits.replace(/\D/g, '')), point: point === '.' ? ',' : '.', group: point};
    }

    /**
     * @param {number} n A number.
     * @returns {string} It as the plugin sent it, without a float's noise (0.1 + 0.2 is '0.3').
     */
    function sentText(n) {
        return String(Number(n.toPrecision(12)));
    }

    /**
     * @param {string} digits A number's digits with their separators, whose point digitsValue is
     *   not sure of ('21.45', '1.234'). @param {boolean} negative Whether a minus comes before them.
     * @param {*} n The reading's number beside them.
     * @returns {?{value: number, point: string, group: string}} What they say where that number
     *   settles it: read with their last separator as the point, or as a whole number in groups
     *   of three, whichever writes the number; else null.
     */
    function settledDigits(digits, negative, n) {
        var dot = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
        var point = digits.charAt(dot);
        var whole = digits.slice(0, dot);
        var readings = [];
        if (typeof n !== 'number' || !isFinite(n)) { return null; }
        if (whole.indexOf(point) < 0 && /^\d+$|^\d{1,3}(?:[.,]\d{3})+$/.test(whole)) {
            readings.push({value: Number(whole.replace(/\D/g, '') + '.' + digits.slice(dot + 1)), point: point,
                group: whole.replace(/\d/g, '').charAt(0)});
        }
        if (digits.replace(/\d/g, '').split(point).join('') === '' && /^\d{1,3}(?:[.,]\d{3})+$/.test(digits)) {
            readings.push({value: Number(digits.replace(/\D/g, '')), point: point === '.' ? ',' : '.', group: point});
        }
        return readings.filter(function (read) {
            return sentText(negative ? -read.value : read.value) === sentText(n);
        })[0] || null;
    }

    /**
     * @param {?Object} reading A reading (plugin-value-reads.js valueOf), or null for none.
     * @returns {?MarkedNumber} The number it shows, with its marks: its short text's where that
     *   is one number (TEXT_NUMBER, digitsValue, or settledDigits where the reading's number says
     *   what its separators are), else its number's with its unit (plugin-values.js unitAfter)
     *   and the digits as sent; null where it carries none.
     */
    function numberIn(reading) {
        var short = reading ? pluginValues.oneLine(reading.short) : '';
        var match = TEXT_NUMBER.exec(short);
        var n = reading ? reading.number : null;
        var parsed = match ? digitsValue(match[2], match[1], match[3])
            || settledDigits(match[2], /[\-−]/.test(match[1]), n) : null;
        if (parsed) {
            return {value: /[\-−]/.test(match[1]) ? -parsed.value : parsed.value, lead: match[1],
                trail: match[3], digits: match[2], point: parsed.point, group: parsed.group, fromText: true};
        }
        if (typeof n !== 'number' || !isFinite(n)) { return null; }
        return {value: n, lead: n < 0 ? '-' : '', trail: pluginValues.unitAfter(pluginValues.oneLine(reading.unit)),
            digits: sentText(Math.abs(n)), point: '.', group: '', fromText: false};
    }

    /**
     * @param {Object} reading A reading with a moment.
     * @returns {boolean} Whether its moment is a day's (plugin-values.js isDayMoment), as the
     *   slot's Auto reads it too.
     */
    function isDay(reading) {
        return pluginValues.isDayMoment(pluginValues.oneLine(reading.short), reading.time);
    }

    /**
     * @param {?Object} reading A reading (plugin-value-reads.js valueOf), or null for none.
     * @returns {?string} Its shape, a FORMATS key: a moment first, as the slot prints it before a
     *   number; then a number (numberIn): a percent where its unit starts with '%', a currency
     *   where its marks hold one; a state; words ('text'); null for no reading.
     */
    function shapeOf(reading) {
        var number;
        if (!reading) { return null; }
        if (typeof reading.time === 'number') { return isDay(reading) ? 'day' : 'time'; }
        number = numberIn(reading);
        if (number) {
            if (number.trail.replace(/^ /, '').charAt(0) === '%') { return 'percent'; }
            return CURRENCY.test(number.lead + number.trail) ? 'currency' : 'number';
        }
        return typeof reading.state === 'boolean' ? 'state' : 'text';
    }

    /**
     * @param {?Object} reading A reading, or null for none.
     * @returns {string[]} The formats its value's screen offers (FORMATS): a number's bare only
     *   where it has a unit; Auto alone for no reading.
     */
    function formatsOf(reading) {
        var shape = shapeOf(reading);
        if (!shape) { return ['']; }
        if (shape === 'number' && !numberIn(reading).trail) {
            return FORMATS.number.filter(function (format) { return format !== 'bare'; });
        }
        return FORMATS[shape];
    }

    /**
     * @param {?Object} reading A reading, or null for none.
     * @returns {boolean} Whether its value's screen offers Decimals: a number's of every kind.
     */
    function takesDecimals(reading) {
        var shape = shapeOf(reading);
        return shape === 'number' || shape === 'currency' || shape === 'percent';
    }

    /**
     * @param {number} n A number, 0 or more. @param {number} dec Its decimals, 0 to 3.
     * @returns {string} It with that many decimals, rounded half away from zero: (2.345, 2) is
     *   '2.35', (1.005, 2) '1.01'.
     */
    function rounded(n, dec) {
        var scale = Math.pow(10, dec);
        return (Math.round(Number((n * scale).toPrecision(12))) / scale).toFixed(dec);
    }

    /**
     * @param {string} plain A number 0 or more with '.' for its point ('1234.5').
     * @param {string} point The point to write. @param {string} group What sets off thousands.
     * @returns {string} It with that point and its thousands set off ('1,234.5').
     */
    function marked(plain, point, group) {
        var parts = plain.split('.');
        var whole = group ? parts[0].replace(/\B(?=(\d{3})+$)/g, group) : parts[0];
        return parts.length > 1 ? whole + point + parts[1] : whole;
    }

    /**
     * @param {MarkedNumber} number A number (numberIn). @param {string} dec A Decimals choice.
     * @returns {string} Its digits with those decimals, without its sign; As sent as they came.
     */
    function digitsOf(number, dec) {
        if (DECIMALS.indexOf(dec) <= 0) { return number.digits; }
        return marked(rounded(Math.abs(number.value), Number(dec)), number.point, number.group);
    }

    /** The short form's units. */
    var THOUSANDS = {size: 1e3, mark: 'k'};
    var MILLIONS = {size: 1e6, mark: 'M'};

    /**
     * A number 0 or more in the short form (canvas AltNumberValue): from 1,000 up in thousands
     * ('1.2k', '12.3k', '5k'), from a million in millions ('2.3M'), where a rounding that reaches
     * a thousand of a unit takes the next (999,950 is '1M'); below 1,000 as its decimals write it.
     * @param {number} n The number, 0 or more. @param {string} dec A Decimals choice: As sent is
     *   one decimal under 100 of the unit, none from 100 up, and no '.0'.
     * @param {string} [point] The decimal point to write, '.' by default.
     * @returns {string}
     */
    function shortNumber(n, dec, point) {
        var fixed = DECIMALS.indexOf(dec) > 0;
        var unit = n >= 1e6 ? MILLIONS : n >= 1e3 ? THOUSANDS : null;
        var scaled = unit ? n / unit.size : n;
        var text = fixed ? rounded(scaled, Number(dec))
            : unit ? rounded(scaled, scaled < 100 ? 1 : 0).replace(/\.0$/, '') : sentText(n);
        // A rounding up to a thousand writes the next unit up: 999,950 is '1M', 999.5 with no
        // decimals '1k'.
        if (Number(text) >= 1000 && unit !== MILLIONS) { return shortNumber(unit ? 1e6 : 1e3, dec, point); }
        return text.replace('.', point || '.') + (unit ? unit.mark : '');
    }

    /**
     * @param {number} minutesLeft The minutes from now's minute to a moment's (untilMinutes).
     * @param {number} [nowFor] How many minutes the moment stays 'now' (an event while it is on),
     *   1 by default: its own minute.
     * @returns {string} Time until as the watch writes it: whole days from a day ('2d'), hours and
     *   minutes from an hour ('1h20'', '23h59''), minutes ('25''), 'now', then 'done'.
     */
    function untilText(minutesLeft, nowFor) {
        var minutes = minutesLeft % 60;
        if (minutesLeft <= 0) { return minutesLeft > -(nowFor || 1) ? 'now' : 'done'; }
        if (minutesLeft >= MINUTES_PER_DAY) { return Math.floor(minutesLeft / MINUTES_PER_DAY) + 'd'; }
        if (minutesLeft < 60) { return minutesLeft + MINUTE_MARK; }
        return Math.floor(minutesLeft / 60) + 'h' + (minutes < 10 ? '0' : '') + minutes + MINUTE_MARK;
    }

    /**
     * @param {number} atMs A moment, in epoch milliseconds. @param {number} nowMs Now.
     * @returns {number} The minutes from now's minute to the moment's (untilText), as a watch that
     *   ticks each minute counts them.
     */
    function untilMinutes(atMs, nowMs) {
        return Math.floor(atMs / MINUTE_MS) - Math.floor(nowMs / MINUTE_MS);
    }

    /**
     * @param {number} daysLeft The days from today to a day, by the calendar (untilDays).
     * @returns {string} Time until for a day: 'today', 'tomorrow', '3d', 'done' once it is gone.
     */
    function dayUntilText(daysLeft) {
        if (daysLeft < 0) { return 'done'; }
        if (daysLeft === 0) { return 'today'; }
        return daysLeft === 1 ? 'tomorrow' : daysLeft + 'd';
    }

    /**
     * @param {number} dayMs A day, at 00:00 UTC on it (isDay). @param {number} nowMs Now.
     * @returns {number} The days from today, on the phone's calendar, to that day.
     */
    function untilDays(dayMs, nowMs) {
        var day = new Date(dayMs);
        var now = new Date(nowMs);
        return Math.round((Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())
            - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY_MS);
    }

    /**
     * A moment in a time format but Auto (FORMATS.time), on the phone's clock.
     * @param {number} ms The moment. @param {string} format hm, dhm, d, dmhm or until.
     * @param {Object} settings Settings: the clock's format (slot-text.js clockText).
     * @param {number} nowMs Now.
     * @returns {string}
     */
    function momentIn(ms, format, settings, nowMs) {
        var at = new Date(ms);
        var clock = slotText.clockText(at.getHours(), at.getMinutes(), settings);
        var date = slotText.dateText(at.getDate(), at.getMonth());
        if (format === 'hm') { return clock; }
        if (format === 'dhm') { return slotText.WEEKDAYS[at.getDay()] + ' ' + clock; }
        if (format === 'd') { return date; }
        if (format === 'dmhm') { return date + ' ' + clock; }
        return untilText(untilMinutes(ms, nowMs));
    }

    /**
     * A number's text in a format, in its parts, which a slot's text fits apart
     * (plugin-value-text.js: a decimal less, then the unit left off).
     * @typedef {Object} NumberParts
     * @property {string} lead What comes before its digits: its sign, and in Auto its currency.
     * @property {string} digits Its digits with its decimals and separators ('1,234.5', '1.2k').
     * @property {string} trail What comes after them: its unit in Auto, '' for none.
     * @property {string} point Its decimal point, '.' or ','.
     */

    /**
     * @param {?Object} reading A reading, or null for none.
     * @param {string} format A format code (FORMATS), '' for Auto.
     * @returns {string} The format it is written in: the one asked for where its shape offers it
     *   (formatsOf), else Auto.
     */
    function formatFor(reading, format) {
        return formatsOf(reading).indexOf(format) !== -1 ? format : '';
    }

    /**
     * @param {Object} reading A reading whose shape is a number's (takesDecimals).
     * @param {string} format '', bare or short (formatFor). @param {string} dec A Decimals choice.
     * @returns {?NumberParts} Its number in that format: Auto with its marks, bare and short with
     *   its sign alone, and no sign where its digits write a zero ('-0.3°C' with no decimals is
     *   '0°C'); null in Auto where its short text is words beside the number, which it is written
     *   as (numberText).
     */
    function numberParts(reading, format, dec) {
        var number = numberIn(reading);
        var sign = number.lead.replace(/[^+\-−]/g, '');
        var parts;
        if (format === 'short') {
            parts = {lead: sign, digits: shortNumber(Math.abs(number.value), dec, number.point), trail: '',
                point: number.point};
        } else if (format === 'bare') {
            parts = {lead: sign, digits: digitsOf(number, dec), trail: '', point: number.point};
        } else if (!number.fromText && pluginValues.oneLine(reading.short)) {
            return null;
        } else {
            parts = {lead: number.lead, digits: digitsOf(number, dec), trail: number.trail, point: number.point};
        }
        if (!/[1-9]/.test(parts.digits)) { parts.lead = parts.lead.replace(/[+\-−]/g, ''); }
        return parts;
    }

    /**
     * @param {Object} reading A reading whose shape is a number's. @param {string} format '', bare
     *   or short. @param {string} dec A Decimals choice. @param {number} cap The slot's bytes.
     * @param {?Object} settings Settings. @param {number} nowMs Now.
     * @returns {string} Its number in that format (numberParts), or the plugin's words where its
     *   short text is words beside the number.
     */
    function numberText(reading, format, dec, cap, settings, nowMs) {
        var parts = numberParts(reading, format, dec);
        return parts ? parts.lead + parts.digits + parts.trail : pluginValues.unfitText(reading, cap, settings, nowMs);
    }

    /**
     * The text a reading writes in a format and with decimals, whole: the slot's text fits its
     * values together. A format its shape does not offer (formatsOf) writes it in Auto, and Auto
     * writes it as the slot does alone (plugin-values.js unfitText), a number with the decimals.
     * @param {?Object} reading A reading (plugin-value-reads.js valueOf), or null for none.
     * @param {string} format A format code (FORMATS), '' for Auto.
     * @param {string} dec A Decimals choice (DECIMALS), '' for As sent.
     * @param {number} cap The slot's bytes: Auto's moment takes the form that fits them
     *   (slot-text.js momentText).
     * @param {?Object} settings Settings: the clock's format.
     * @param {number} nowMs Now, in epoch milliseconds.
     * @returns {string} The text; '--' for no reading.
     */
    function valueText(reading, format, dec, cap, settings, nowMs) {
        var shape = shapeOf(reading);
        var picked = formatFor(reading, format);
        var at;
        if (!shape) { return '--'; }
        if (takesDecimals(reading)) { return numberText(reading, picked, dec, cap, settings, nowMs); }
        if (shape === 'day' && picked) {
            at = new Date(reading.time);
            return picked === 'd' ? slotText.dateText(at.getUTCDate(), at.getUTCMonth())
                : dayUntilText(untilDays(reading.time, nowMs));
        }
        if (shape === 'time' && picked) { return momentIn(reading.time, picked, settings || {}, nowMs); }
        return pluginValues.unfitText(reading, cap, settings, nowMs);
    }

    var api = {
        FORMATS: FORMATS,
        DECIMALS: DECIMALS,
        WIDEST_UNTIL: WIDEST_UNTIL,
        numberIn: numberIn,
        shapeOf: shapeOf,
        formatsOf: formatsOf,
        takesDecimals: takesDecimals,
        formatFor: formatFor,
        numberParts: numberParts,
        shortNumber: shortNumber,
        untilText: untilText,
        untilMinutes: untilMinutes,
        dayUntilText: dayUntilText,
        untilDays: untilDays,
        momentIn: momentIn,
        valueText: valueText
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.ValueFormat = api;
    }
})();
