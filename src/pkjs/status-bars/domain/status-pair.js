// src/pkjs/status-bars/domain/status-pair.js — how a two-value status slot presents its pair.
//
// Four kinds of slot can show two readings at once: Temperature in 'both' mode
// (actual and feels-like), the day-max kinds -- UV, wind, gusts and AQI -- in
// 'both' mode (now and the day's peak: today's while it is still ahead or
// running, then tomorrow's), the watch battery in 'both' mode (its percentage and
// the days it has left), and Today's high and low, always (Pebble Time 2).
// Which reading comes first, what stands between the two (and whether spaces flank
// it), and how UV marks a peak that is tomorrow's are per-kind settings (each
// kind's Edit sheet); this module turns them into the text status-lines.js bakes. Phone-side only: the watch
// receives finished slot text, so no wire field or C change rides with it.
//
// An ABSENT setting means its default: '12|10' for temperature (its separator
// default became the bar in 1.24.0, see DEFAULT_SEPARATOR), and for the day-max
// kinds what the slot baked before these settings existed, byte for byte: '3/7',
// '5/»6'.
// The numbers themselves are not decided here -- wire-units' dayMaxShown picks them,
// and status-thresholds judges those same numbers, so no presentation choice can
// move a highlight. ES5 only (aplite PKJS); the settings page loads it too
// (window.StatusPair, the status bars preview).

(function () {
    var catalog = (typeof require !== 'undefined')
        ? require('./status-line-catalog.js') : window.StatusLineCatalog;
    var utf8 = (typeof require !== 'undefined') ? require('../../lib/utf8.js') : window.Utf8;

    // Marks the UV slot's peak as tomorrow's (Latin-1, like status-lines' DEGREE: the
    // watch's system fonts carry it) -- the default next-day mark. Worst case
    // '11/»12' is 7 of the edge slot's 8 bytes.
    var UV_NEXT_DAY = '»';

    // The separator presets, tight: what stands between the two readings (`mid`) and
    // what closes the pair (`end` -- only the brackets need one). Spacing is not a
    // preset but its own per-kind toggle over every one of them (see spaceAround):
    // '12/10' or '12 / 10', '12(10)' or '12 (10)'. A kind's default separator
    // (defaultSeparator) is also its fit rule's last resort (see joinPair). U+00B7 is
    // the middle dot: Latin-1, two UTF-8 bytes. 'custom' is not a row here: its `mid`
    // is the user's own text.
    var SEPARATORS = {
        slash: { mid: '/', end: '' },
        brackets: { mid: '(', end: ')' },
        dot: { mid: '·', end: '' },
        bar: { mid: '|', end: '' }
    };

    // The separator a kind's pair takes when its setting is absent, unknown or an
    // empty custom, and the last resort of its fit rule. Temperature's is the bar
    // ('12|10'): the owner's call for 1.24.0, with a one-time move of every stored
    // 'slash' (settings/domain/migrations/v1_24.js). Every other pair keeps the slash ('3/7'). Both
    // are one byte, so the last resort fits wherever the slash did: '-12|-10' is 7
    // bytes, like '-12/-10'. The watch battery's pair reads like temperature's ('83%|5d'), and so
    // does Today's high and low's (the owner: "by default its |"), which narrows by a rule of
    // its own (formatHighLow).
    var DEFAULT_SEPARATOR = { temp: 'bar', battery: 'bar', highLow: 'bar' };

    // A custom separator keeps at most this many characters.
    var CUSTOM_MAX_CHARS = 2;

    // The UV peak's next-day marks: a prefix or a suffix around the number.
    // 'raquo' is the default and reproduces the '»6' the slot always baked.
    var NEXT_DAY_MARKS = {
        raquo: { pre: UV_NEXT_DAY, post: '' },
        gt: { pre: '>', post: '' },
        plus: { pre: '+', post: '' },
        star: { pre: '', post: '*' },
        none: { pre: '', post: '' }
    };

    /**
     * Own-property lookup, so a stored value like 'constructor' can never resolve
     * to something off Object.prototype.
     * @param {Object} table SEPARATORS or NEXT_DAY_MARKS
     * @param {*} key stored setting value
     * @returns {boolean}
     */
    function has(table, key) {
        return typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);
    }

    /**
     * Reduce a user-typed custom separator to what the watch can draw.
     *
     * Keeps printable ASCII (U+0020..U+007E) and printable Latin-1 (U+00A1..U+00FF)
     * -- what the watch's Gothic system fonts carry, and the range the slot already
     * relies on for '°' and '»' -- and drops everything else: control characters (a
     * NUL would end the watch's C string mid-slot), DEL, the C1 block, the no-break
     * space, and anything past Latin-1, emoji included (each half of a surrogate
     * pair falls outside the range on its own). Then the first CUSTOM_MAX_CHARS
     * survivors. Never trimmed: spaces are meaningful, ', ' is a valid separator.
     *
     * @param {*} value stored custom separator text
     * @returns {string} the drawable prefix; '' for a non-string or nothing drawable
     */
    function sanitizeCustom(value) {
        if (typeof value !== 'string') { return ''; }
        var out = '';
        for (var i = 0; i < value.length && out.length < CUSTOM_MAX_CHARS; i++) {
            var c = value.charCodeAt(i);
            if ((c >= 0x20 && c <= 0x7E) || (c >= 0xA1 && c <= 0xFF)) {
                out += value.charAt(i);
            }
        }
        return out;
    }

    /**
     * A kind's default separator (DEFAULT_SEPARATOR): the preset its pair takes when
     * the setting is absent, unknown or an empty custom, and its fit rule's last
     * resort. The settings page reads it for the Separator row's default.
     * @param {*} prefix the kind's settings prefix: 'temp' | 'battery' | 'highLow' | 'uv' |
     *   'wind' | 'gust' | 'aqi'
     * @returns {string} a SEPARATORS key: 'bar' for temp, battery and highLow, 'slash' for
     *   every other kind
     */
    function defaultSeparator(prefix) {
        return has(DEFAULT_SEPARATOR, prefix) ? DEFAULT_SEPARATOR[prefix] : 'slash';
    }

    /**
     * The preset a default-separator key names; anything else reads as the slash.
     * @param {*} fallback a SEPARATORS key (defaultSeparator's answer); absent = 'slash'
     * @returns {{mid: string, end: string}}
     */
    function fallbackPreset(fallback) {
        return has(SEPARATORS, fallback) ? SEPARATORS[fallback] : SEPARATORS.slash;
    }

    /**
     * Resolve a stored separator setting to its preset. Absent, unknown, or a
     * 'custom' whose text sanitizes to nothing all read as the kind's default.
     * @param {*} separator stored separator setting, e.g. 'brackets'
     * @param {*} custom stored custom separator text (read only for 'custom')
     * @param {*} [fallback] the kind's default preset key (defaultSeparator);
     *   absent = 'slash'
     * @returns {{mid: string, end: string}}
     */
    function presetFor(separator, custom, fallback) {
        if (separator === 'custom') {
            var text = sanitizeCustom(custom);
            return text ? { mid: text, end: '' } : fallbackPreset(fallback);
        }
        return has(SEPARATORS, separator) ? SEPARATORS[separator] : fallbackPreset(fallback);
    }

    /**
     * The spaced form of a preset: one space before the separator and one after it,
     * except where the preset already has one there (a custom ', ' keeps its own
     * trailing space rather than growing a second) and after an opening bracket,
     * whose reading sits inside it: '12 (10)', never '12 ( 10 )'.
     * @param {{mid: string, end: string}} preset a resolved preset
     * @returns {{mid: string, end: string}}
     */
    function spaceAround(preset) {
        var mid = preset.mid;
        var lead = mid.charAt(0) === ' ' ? '' : ' ';
        var trail = (preset.end || mid.charAt(mid.length - 1) === ' ') ? '' : ' ';
        return { mid: lead + mid + trail, end: preset.end };
    }

    /**
     * Join two readings with the chosen separator -- spaced when asked, and
     * narrowed step by step when the styled pair would not fit the slot.
     *
     * The fit rule narrows rather than letting packLine's utf8Truncate have the
     * overflow, because truncation would chop the SECOND READING: '-12 / -10' on an
     * 8-byte edge slot would ship as '-12 / -1', a wrong number that looks like a
     * right one. So a pair too wide for its slot first drops the spaces (keeping the
     * user's separator: '-12 (-10)' -> '-12(-10)'), and one still too wide takes the
     * kind's default separator (defaultSeparator: the bar for temperature, the slash
     * for every other kind), one byte, the narrowest form there is, which fits every
     * realistic pair ('-12|-10', '11/»12': 7 bytes). Each step applies to that
     * reading only. Order and next-day mark are already in `first`/`second`, so every
     * step keeps both.
     *
     * @param {string} first the reading shown first
     * @param {string} second the reading shown second
     * @param {*} separator stored separator setting (absent = the kind's default)
     * @param {*} custom stored custom separator text
     * @param {*} spaced stored spacing toggle (absent = tight)
     * @param {number} [cap] the slot's byte cap; defaults to the narrow edge cap
     * @param {*} [fallback] the kind's default preset key (defaultSeparator);
     *   absent = 'slash'
     * @returns {string} e.g. '12/10', '12 / 10', '12 (10)'
     */
    function joinPair(first, second, separator, custom, spaced, cap, fallback) {
        var form = pairForm(first, second, separator, custom, spaced, cap, fallback);
        return first + form.mid + second + form.end;
    }

    /**
     * The separator form joinPair settles on for two readings: the first of the
     * user's forms (spaced, then tight) whose pair fits the cap, else the kind's
     * default separator. Same arguments as joinPair.
     * @param {string} first the reading shown first
     * @param {string} second the reading shown second
     * @param {*} separator stored separator setting
     * @param {*} custom stored custom separator text
     * @param {*} spaced stored spacing toggle
     * @param {number} [cap] the slot's byte cap; defaults to the narrow edge cap
     * @param {*} [fallback] the kind's default preset key
     * @returns {{mid: string, end: string}} the form
     */
    function pairForm(first, second, separator, custom, spaced, cap, fallback) {
        var preset = presetFor(separator, custom, fallback);
        var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
        var forms = Boolean(spaced) ? [spaceAround(preset), preset] : [preset];
        for (var i = 0; i < forms.length; i++) {
            var text = first + forms[i].mid + second + forms[i].end;
            if (utf8.byteLength(text) <= limit) { return forms[i]; }
        }
        return fallbackPreset(fallback);
    }

    /**
     * Mark a UV peak as tomorrow's. Absent or unknown = the default '»' prefix.
     * @param {string} value the formatted peak
     * @param {*} mark stored uvSlotNextDayMark
     * @returns {string} e.g. '»6', '>6', '+6', '6*', or '6' for 'none'
     */
    function markNextDay(value, mark) {
        var m = has(NEXT_DAY_MARKS, mark) ? NEXT_DAY_MARKS[mark] : NEXT_DAY_MARKS.raquo;
        return m.pre + value + m.post;
    }

    /**
     * The temperature slot's 'both' text: actual and feels-like in the user's order
     * (tempSlotOrder, absent = actual first), joined by the user's separator (absent =
     * the bar, defaultSeparator), spaced or tight (tempSlotSeparatorSpaced, absent =
     * tight). The separator form is settled on the bare readings, exactly as without
     * a unit; the unit (the degree, while Show unit is on) then marks both readings
     * when the pair still fits the cap in that same form, and the pair prints bare
     * when it doesn't -- a unit never costs the user's separator or its spaces.
     * @param {string} actual the formatted actual temperature
     * @param {string} feels the formatted feels-like temperature
     * @param {Object} settings Clay settings blob (tempSlotSeparator,
     *   tempSlotSeparatorCustom, tempSlotSeparatorSpaced, tempSlotOrder)
     * @param {number} [cap] the slot's byte cap
     * @param {string} [unit] the unit each reading takes ('°'); absent or '' = none
     * @returns {string} e.g. '12|10', '12°|10°', or '10 (12)' feels-first in spaced
     *   brackets
     */
    function formatTempPair(actual, feels, settings, cap, unit) {
        var s = settings || {};
        var feelsFirst = s.tempSlotOrder === 'feels';
        var first = feelsFirst ? feels : actual;
        var second = feelsFirst ? actual : feels;
        var form = pairForm(first, second, s.tempSlotSeparator, s.tempSlotSeparatorCustom,
            s.tempSlotSeparatorSpaced, cap, defaultSeparator('temp'));
        if (unit) {
            var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
            var marked = first + unit + form.mid + second + unit + form.end;
            if (utf8.byteLength(marked) <= limit) { return marked; }
        }
        return first + form.mid + second + form.end;
    }

    /**
     * The watch battery slot's 'both' text: its percentage and the days it has left in the
     * user's order (batterySlotOrder, absent = the percentage first), joined by the user's
     * separator (absent = the bar, defaultSeparator), spaced or tight
     * (batterySlotSeparatorSpaced, absent = tight), narrowed like any pair where it would
     * not fit the cap (joinPair).
     *
     * The percentage is the watch's to print, so the bake passes its one-byte place
     * (battery-days.js PCT_MARK) and the cap judges the bytes on the wire; the settings
     * page passes a sample ('80%').
     * @param {string} percent the percentage, or its place on the wire
     * @param {string} days the days left ('5d')
     * @param {Object} settings Clay settings blob (batterySlotOrder, batterySlotSeparator,
     *   batterySlotSeparatorCustom, batterySlotSeparatorSpaced)
     * @param {number} [cap] the slot's byte cap
     * @returns {string} e.g. '80%|5d', or '5d (80%)' days first in spaced brackets
     */
    function formatBatteryPair(percent, days, settings, cap) {
        var s = settings || {};
        var daysFirst = s.batterySlotOrder === 'days';
        return joinPair(daysFirst ? days : percent, daysFirst ? percent : days,
            s.batterySlotSeparator, s.batterySlotSeparatorCustom,
            s.batterySlotSeparatorSpaced, cap, defaultSeparator('battery'));
    }

    // No separator: Today's high and low's narrowest form, its marks alone telling the two
    // values apart ('▲-12▼-20').
    var NO_SEPARATOR = { mid: '', end: '' };

    /**
     * Today's high and low's text: the high after its mark and the low after its own
     * (catalog.MARK_HIGH and MARK_LOW, which the watch draws as triangles pointing up and down,
     * status_text_marks.h), joined by the user's separator (highLowSlotSeparator, absent = the
     * bar), spaced or tight (highLowSlotSeparatorSpaced, absent = tight), the unit after each
     * value. Tomorrow's pair (`nextDay`) takes the default next-day mark before it ('»').
     *
     * A pair too long for the slot narrows step by step, the owner's order: it drops the
     * spaces, then the units, then the separator, keeping the '»': '▲21 | ▼11' is 9 bytes, so
     * an edge slot (8) prints '▲21|▼11', and '▲-12|▼-20' (9) prints '▲-12▼-20'. Only a pair
     * too long for the '»' even with no separator (an edge slot's '»▲-12▼-20', 10 bytes) goes
     * without it, its separator back where it fits ('▲-5|▼-12'). The units never fit an edge
     * slot: the shortest pair with them, '▲8°|▼2°', is 9 bytes. A slot too short for the pair
     * in any form gets its high alone, as the watch shows a pair it has no room for
     * (highAloneForm): '▲-12' of '-12' and '-20' in 6 bytes, '»▲-12' where the '»' fits too.
     * @param {string} high the formatted high
     * @param {string} low the formatted low
     * @param {Object} settings Clay settings blob (highLowSlotSeparator,
     *   highLowSlotSeparatorCustom, highLowSlotSeparatorSpaced)
     * @param {number} [cap] the slot's byte cap; defaults to the narrow edge cap
     * @param {string} [unit] the unit each value takes ('°'); absent or '' = none
     * @param {boolean} [nextDay] whether the pair is tomorrow's
     * @returns {string} e.g. '▲21|▼11' (marks as the bytes the watch reads), '»▲18°|▼6°'
     */
    function formatHighLow(high, low, settings, cap, unit, nextDay) {
        var s = settings || {};
        var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
        var preset = presetFor(s.highLowSlotSeparator, s.highLowSlotSeparatorCustom, defaultSeparator('highLow'));
        var u = unit || '';
        // Each step a [separator, unit] form, widest first.
        var forms = Boolean(s.highLowSlotSeparatorSpaced) ? [[spaceAround(preset), u]] : [];
        forms.push([preset, u]);
        if (u) { forms.push([preset, '']); }
        forms.push([NO_SEPARATOR, '']);
        var marks = nextDay ? [true, false] : [false];
        for (var m = 0; m < marks.length; m++) {
            for (var i = 0; i < forms.length; i++) {
                var sep = forms[i][0], v = forms[i][1];
                var text = catalog.MARK_HIGH + high + v + sep.mid + catalog.MARK_LOW + low + v + sep.end;
                if (marks[m]) { text = markNextDay(text); }
                if (utf8.byteLength(text) <= limit) { return text; }
            }
        }
        var alone = catalog.MARK_HIGH + high;
        return nextDay && utf8.byteLength(markNextDay(alone)) <= limit ? markNextDay(alone) : alone;
    }

    // The longest high alone a slot brings as its short form (status_text_marks.h
    // STATUS_TEXT_HIGH_MAX): tomorrow's '»▲-12°' is 8 bytes.
    var HIGH_ALONE_MAX = 8;

    /**
     * Today's high and low's high alone, as the watch reads it off the pair (status_text_marks.h
     * status_text_high_len, LOCKSTEP): the next-day mark before it if any, the high's mark, its
     * value (a '-' and its digits, as the phone formats a temperature) and its degree where the
     * pair has one. The separator, the spaces around it and the low stay out; a custom separator
     * that starts with a digit reads as part of the high, as it does in the pair itself.
     * @param {string} text A slot's text.
     * @returns {string} e.g. '▲21' of '▲21|▼11'; '' for a text without the high's mark.
     */
    function highAlone(text) {
        var at = text.indexOf(catalog.MARK_HIGH);
        if (at < 0) { return ''; }
        return text.slice(0, at + 1) + /^-?[0-9]*°?/.exec(text.slice(at + 1))[0];
    }

    /**
     * The short form Today's high and low brings (status_text_marks.h status_text_high_alt,
     * LOCKSTEP): its high alone, where the text holds more than that and it is no longer than
     * HIGH_ALONE_MAX bytes. The watch swaps it in where the bar would cut the pair's own text
     * (status_row_layout.h status_row_swap_short_forms, as the date's: preview-watch.js
     * swapShortForms) and its room holds none of the pair's steps (highLowSteps), and On demand
     * takes it as the pair's last short member.
     * @param {string} text A slot's text.
     * @returns {string} '' for none.
     */
    function highAloneForm(text) {
        var high = highAlone(text);
        return high && high.length < text.length && utf8.byteLength(high) <= HIGH_ALONE_MAX ? high : '';
    }

    /**
     * Today's high and low's steps before its high alone, as the watch takes them where a bar
     * would cut the pair (status_short_text.h status_short_step, LOCKSTEP): the pair without its
     * spaces, then without its last unit too (the trailing letters or degree after a number),
     * each only where it changes the text. The watch's row tries them at the pair's turn, widest
     * first, and swaps in the high alone only where its room holds neither (preview-watch.js
     * swapShortForms); On demand takes them as the pair's first short members.
     * @param {string} text Today's high and low's text.
     * @returns {!Array<string>} Widest first: '▲21°|▼11°' and '▲21°|▼11' of '▲21° | ▼11°'; [] for
     *     a pair with neither.
     */
    function highLowSteps(text) {
        var steps = [], tight = text.replace(/ /g, '');
        if (tight !== text) { steps.push(tight); }
        var unit = /[A-Za-z°]+$/.exec(tight);
        if (unit && /[0-9]/.test(tight.slice(0, unit.index))) { steps.push(tight.slice(0, unit.index)); }
        return steps;
    }

    /**
     * A day-max slot's text for the numbers wire-units' dayMaxShown picked, in every
     * mode. The next-day mark goes on the peak wherever it shows
     * -- alone in 'max' mode, paired in 'both' -- and the pair takes the kind's own
     * order (<prefix>SlotOrder, absent = now first), separator and spacing. No peak
     * known renders the current reading alone, never '3/--'.
     * @param {string} prefix the kind's settings prefix: 'uv' | 'wind' | 'gust' | 'aqi'
     * @param {{now: ?number, peak: ?number, nextDay: boolean}} shown the picked numbers
     *   (non-null: the caller renders '--' for no reading at all)
     * @param {Object} settings Clay settings blob (<prefix>SlotSeparator,
     *   <prefix>SlotSeparatorCustom, <prefix>SlotSeparatorSpaced, <prefix>SlotOrder,
     *   <prefix>SlotNextDayMark)
     * @param {number} [cap] the slot's byte cap
     * @returns {string} e.g. '3', '7', '»6', '3/7', '5/»6'
     */
    function formatPeak(prefix, shown, settings, cap) {
        var s = settings || {};
        if (shown.peak === null) { return String(shown.now); }
        var text = pairText(prefix, shown, s, cap, s[prefix + 'SlotNextDayMark']);
        // Three-digit readings (gusts, AQI) can outgrow even the plain slash with a
        // mark: '152/»178' is 9 bytes, and truncation would print the false peak
        // '152/»17'. The current reading alone is the honest fallback -- the same
        // one every mode takes when no peak is known.
        return text === null ? String(shown.now) : text;
    }

    /**
     * The text of a peak (shown.peak non-null), alone or paired with shown.now in the
     * kind's own order, separator and spacing; the peak inside `mark` when it is
     * tomorrow's.
     * @param {string} prefix the kind's settings prefix
     * @param {{now: ?(number|string), peak: (number|string), nextDay: boolean}} shown
     * @param {Object} s Clay settings blob (non-null)
     * @param {number} [cap] the slot's byte cap
     * @param {*} mark the next-day mark key (NEXT_DAY_MARKS; absent = '»')
     * @returns {?string} e.g. '»6', '3/7'; null when the pair outgrows the cap
     */
    function pairText(prefix, shown, s, cap, mark) {
        var peak = shown.nextDay ? markNextDay(String(shown.peak), mark) : String(shown.peak);
        if (shown.now === null) { return peak; }
        var now = String(shown.now);
        var maxFirst = s[prefix + 'SlotOrder'] === 'max';
        var text = joinPair(maxFirst ? peak : now, maxFirst ? now : peak,
            s[prefix + 'SlotSeparator'], s[prefix + 'SlotSeparatorCustom'],
            s[prefix + 'SlotSeparatorSpaced'], cap, defaultSeparator(prefix));
        var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
        return utf8.byteLength(text) <= limit ? text : null;
    }

    /**
     * A slot's text once it merged the weather alert of its own metric on its side of
     * the bar (the owner, 2026-10-01: "the icon showing more info wins"): what the slot
     * shows and the alert's value, each value once. A value the slot already shows
     * (the same number on the same day) adds nothing, nor does an alert with the Icon
     * look, which has no value. Otherwise the slot's first value (its current reading,
     * or with Day max alone its peak) and the alert's make the pair, today's first,
     * joined like a Both pair in the slot's own order, separator and spacing — so Both,
     * whose pair would grow to three values, keeps its current reading and the alert's
     * value ('3/4' and tomorrow's 9: '3/»9'). A pair that outgrows the cap, or a slot
     * with no reading, shows the alert's value alone.
     * @param {string} prefix the slot kind's settings prefix: 'uv' | 'wind' | 'gust' |
     *     'aqi' | 'pollen'
     * @param {?{now: ?(number|string), peak: ?(number|string), nextDay: boolean}} shown
     *     what the slot shows (wire-units' dayMaxShown; pollen its band as `now`); null
     *     without a reading
     * @param {{text: string, nextDay: boolean, mark: *}} alert the alert as the bake
     *     sends it: its value text ('' for the Icon look), whether it is tomorrow's, and
     *     the mark a tomorrow value takes in this slot
     * @param {Object} settings Clay settings blob
     * @param {number} [cap] the slot's byte cap
     * @returns {?string} the merged text, e.g. '3/8', '4/»9'; null where the slot's own
     *     text already says it all
     */
    function mergeAlert(prefix, shown, alert, settings, cap) {
        if (!alert.text) { return null; }
        var mine = { v: alert.text, next: alert.nextDay };
        var first = null;
        if (shown) {
            var now = shown.now === null ? null : String(shown.now);
            var peak = shown.peak === null ? null : String(shown.peak);
            if ((!mine.next && mine.v === now)
                    || (peak !== null && mine.next === shown.nextDay && mine.v === peak)) {
                return null;
            }
            first = now !== null ? { v: now, next: false } : { v: peak, next: shown.nextDay };
        }
        var alone = mine.next ? markNextDay(mine.v, alert.mark) : mine.v;
        if (!first) { return alone; }
        var second = mine;
        if (first.next && !mine.next) {
            second = first;
            first = mine;
        }
        var text = pairText(prefix, { now: first.v, peak: second.v, nextDay: second.next },
            settings || {}, cap, alert.mark);
        return text === null ? alone : text;
    }


    var api = {
        UV_NEXT_DAY: UV_NEXT_DAY,
        SEPARATORS: SEPARATORS,
        DEFAULT_SEPARATOR: DEFAULT_SEPARATOR,
        defaultSeparator: defaultSeparator,
        NEXT_DAY_MARKS: NEXT_DAY_MARKS,
        CUSTOM_MAX_CHARS: CUSTOM_MAX_CHARS,
        sanitizeCustom: sanitizeCustom,
        spaceAround: spaceAround,
        joinPair: joinPair,
        markNextDay: markNextDay,
        formatTempPair: formatTempPair,
        formatBatteryPair: formatBatteryPair,
        formatHighLow: formatHighLow,
        HIGH_ALONE_MAX: HIGH_ALONE_MAX,
        highAlone: highAlone,
        highAloneForm: highAloneForm,
        highLowSteps: highLowSteps,
        formatPeak: formatPeak,
        mergeAlert: mergeAlert
    };

    // Dual-context export, the tail of status-line-catalog.js: the settings page loads
    // this file too (window.StatusPair), so the status bars preview joins a pair exactly
    // as the bake does.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.StatusPair = api;
    }
})();
