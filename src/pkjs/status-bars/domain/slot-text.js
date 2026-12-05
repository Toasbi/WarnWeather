// src/pkjs/status-bars/domain/slot-text.js — how a phone-baked status slot prints its numbers: the
// per-kind unit (and whether it fits), the temperature slot's three modes, the day-max
// kinds' text, the sun slot's clock, the sun and moon slots' texts, a plugin's moment, the
// countdown's days and the calendar week.
// status-lines.js formats every slot through it, and the settings page loads it too
// (window.SlotText), so the Status bars tab's preview prints a sample exactly the
// way the bake prints the real reading.
//
// Pure: settings and already-picked numbers in, text out — the payload decoding
// (which reading, '--' for none) stays in status-lines.js. ES5 only (aplite PKJS).
(function () {
    var catalog = (typeof require !== 'undefined')
        ? require('./status-line-catalog.js') : window.StatusLineCatalog;
    var utf8 = (typeof require !== 'undefined') ? require('../../lib/utf8.js') : window.Utf8;
    var statusPair = (typeof require !== 'undefined')
        ? require('./status-pair.js') : window.StatusPair;

    // The DEGREE SIGN ALONE for the temperature and dew-point slots -- never '°C' /
    // '°F'. The letter would only repeat the global temperature-unit setting, and
    // these are the two units that cost TWO UTF-8 bytes instead of one, which is what
    // makes the edge-slot cap a real constraint (see withUnit).
    var DEGREE = '°';

    /**
     * Whether one slot's per-kind "Show unit" toggle is on.
     * An ABSENT key means the look from before the toggle existed: the four slots
     * that showed a unit then (wind, gust, pressure, countdown) print it and the two
     * bare ones (temp, dew) do not, so a settings blob written before this feature
     * renders exactly as it always did — even where a fresh install's default has
     * since changed (wind and gusts ship without the unit since 2.2.0).
     * @param {Object} settings Clay settings blob
     * @param {string} key the toggle's settings key, e.g. 'windSlotUnit'
     * @returns {boolean}
     */
    function unitEnabled(settings, key) {
        var v = settings ? settings[key] : undefined;
        // The absent value comes from the catalog's UNIT_TOGGLES table — the one
        // home for key+default, shared with schema.js's rows, resetStatusSlots and
        // renderSignature, so the page's claim and the bake can never desynchronize.
        return (typeof v === 'undefined' || v === null)
            ? catalog.unitToggleAbsent(key) : Boolean(v);
    }

    /**
     * Append a unit to a slot value, but only when the result still fits the slot.
     *
     * The cap guard lives HERE rather than in packLine because the unit is part of
     * the value's presentation and this module is the only place that knows which
     * unit each kind carries. packLine's utf8Truncate would otherwise chop an
     * overlong unit back off at the code-point boundary -- the two-byte degree would
     * VANISH whole, so an over-cap slot would look untouched while silently ignoring
     * the user's setting. Dropping the unit deliberately makes that the same visible
     * outcome, arrived at on purpose and testable.
     *
     * @param {string} value the bare formatted value
     * @param {string} unit the unit to append; '' when the toggle is off
     * @param {number} [cap] the slot's byte cap; defaults to the narrow edge cap
     * @returns {string} value + unit when it fits the cap, else value alone
     */
    function withUnit(value, unit, cap) {
        if (!unit) { return value; }
        var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
        var combined = value + unit;
        return utf8.byteLength(combined) <= limit ? combined : value;
    }

    /**
     * The label of the user's wind unit. The number itself is wire-units' (dayMaxShown,
     * via kmhToDisplay), which the thresholds read too, so the two can never round apart.
     * @param {Object} settings Clay settings blob (reads windUnits)
     * @returns {string} 'kph', 'mph' or 'kn'
     */
    function windUnitLabel(settings) {
        var unit = settings && settings.windUnits;
        if (unit === 'mph') { return 'mph'; }
        if (unit === 'knots') { return 'kn'; }
        return 'kph';
    }

    // Per day-max kind, its unit label (the kinds absent here print none).
    var DAY_MAX_UNIT_LABELS = { wind: windUnitLabel, gust: windUnitLabel };

    /**
     * The unit a day-max slot appends: wind and gusts their wind-unit label while
     * their "Show unit" toggle is on; UV and AQI none (their icon carries it).
     * @param {string} code a day-max kind
     * @param {Object} settings Clay settings blob
     * @returns {string} e.g. 'kph', or ''
     */
    function dayMaxUnit(code, settings) {
        var label = DAY_MAX_UNIT_LABELS[code];
        return label && unitEnabled(settings, code + 'SlotUnit') ? label(settings) : '';
    }

    /**
     * Convert an internal °F temperature to the display unit as a bare number.
     * Shared by the actual and feels-like halves of the temp slot and by the dew
     * point slot, so all three ride the identical conversion/rounding path.
     * Rounds LAST, in both units: CURRENT_TEMP, FEELS_CURRENT and DEW_TREND all carry
     * the provider's unrounded reading (so the °C conversion rounds once rather than
     * twice — a whole-°F pre-round put 0.3 °C at "1" and could show a dew point above
     * the air temperature), and an unrounded °F would render as "53.6" — four
     * characters of nonsense in an 8-byte slot.
     * @param {number} vF temperature in °F
     * @param {Object} settings Clay settings blob (reads temperatureUnits)
     * @returns {string} e.g. "20" or "-12"
     */
    function formatTemp(vF, settings) {
        var t = vF;
        if (settings.temperatureUnits !== 'f') {
            t = (t - 32) * 5 / 9;
        }
        return String(Math.round(t));
    }

    /**
     * The temperature slot's text in its Value selection (tempSlotDisplay, absent =
     * 'actual'): the measured temperature, what it feels like, or both as a pair in
     * the user's order and separator (status-pair.js formatTempPair).
     *
     * The degree is the kind's "Show unit" toggle (tempSlotUnit, off by default: the
     * thermometer icon already says "temperature") and answers to it in every mode.
     * A single reading takes it when it fits (withUnit). A pair puts it on BOTH
     * readings ('12°|10°') — one degree on the second reading alone would read as
     * though only that one were a temperature — when that pair still fits the slot
     * in the separator form the bare pair takes; otherwise the pair prints bare
     * (status-pair.js formatTempPair). A middle slot always has the room; a left or
     * right slot (8 bytes) only for a short pair like '8°|6°', as '12°|10°' is 9.
     *
     * @param {string} actual the formatted actual temperature (formatTemp)
     * @param {?string} feels the formatted feels-like temperature; null when unknown,
     *   which every mode falls back from to the actual temperature alone -- never
     *   '--/--' or '12/--'
     * @param {Object} settings Clay settings blob
     * @param {number} [cap] the slot's byte cap; defaults to the narrow edge cap
     * @returns {string} e.g. '18', '16°', '18|16', '18°|16°'
     */
    function tempText(actual, feels, settings, cap) {
        var s = settings || {};
        var mode = s.tempSlotDisplay;
        var degree = unitEnabled(s, 'tempSlotUnit') ? DEGREE : '';
        if (feels !== null && typeof feels !== 'undefined') {
            if (mode === 'feels') { return withUnit(feels, degree, cap); }
            if (mode === 'both') { return statusPair.formatTempPair(actual, feels, s, cap, degree); }
        }
        return withUnit(actual, degree, cap);
    }

    /**
     * Today's high and low (the Today's high and low slot), high first, a degree on each while
     * the pair fits the slot ('21°/11°', 9 bytes: the middle slot's room, or an edge slot's for
     * a short pair like '8°/2°'), else bare ('21/11'). It has no Show unit toggle: the degrees
     * tell the pair from the Temperature slot's '12|10' wherever they fit.
     * Where the slot holds both, the bare pair rides after catalog.ALT_SEP as its short form,
     * which the watch swaps in where the row would cut the pair or On demand needs the room
     * (status_line.h STATUS_TEXT_ALT_SEP): '21°/11°' then '21/11', both degrees gone. Only the
     * middle slot has the bytes, and only a short form the watch has room for
     * (CAPS.ALT_TEXT_MAX: not '-5/-12'); without one the watch drops the last degree
     * (status_short_text.h): '-5°/-12'.
     * Tomorrow's pair (`nextDay`: a bake that shows until after midnight, status-lines.js
     * highLowPair) takes the day-max slots' default next-day mark, '»21°/11°', in the same
     * forms; a pair too long for the mark even bare (an edge slot's '»-12/-20') shows bare.
     * @param {string} high The formatted high (formatTemp).
     * @param {string} low The formatted low (formatTemp).
     * @param {number} [cap] The slot's byte cap; defaults to the narrow edge cap.
     * @param {boolean} [nextDay] Whether the pair is tomorrow's.
     * @returns {string} e.g. '21°/11°' + ALT_SEP + '21/11', '-12/-20', '»18°/6°'
     */
    function highLowText(high, low, cap, nextDay) {
        var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
        var bare = high + '/' + low;
        var full = high + DEGREE + '/' + low + DEGREE;
        if (nextDay) {
            bare = statusPair.markNextDay(bare);
            full = statusPair.markNextDay(full);
        }
        var both = full + catalog.ALT_SEP + bare;
        if (utf8.byteLength(bare) <= catalog.CAPS.ALT_TEXT_MAX && utf8.byteLength(both) <= limit) { return both; }
        if (utf8.byteLength(full) <= limit) { return full; }
        return utf8.byteLength(bare) <= limit ? bare : high + '/' + low;
    }

    /**
     * A percentage slot's text (Humidity, Chance of precipitation, Cloud cover): the whole
     * number and its '%', which says what the number is, as the phone battery's does. At most
     * '100%', 4 bytes, so it fits every slot.
     * @param {number} v The percentage.
     * @returns {string} e.g. '83%'
     */
    function percentText(v) {
        return String(Math.round(v)) + '%';
    }

    /**
     * The Precipitation amount slot's text: this hour's millimetres to a tenth, and 'mm', which
     * tells it from the chance beside the same rain cloud (the app has no precipitation unit).
     * Glued to the number like '12kph' and '1013hPa'. At most '25.5mm' (the byte's cap), 6 bytes.
     * @param {number} tenths Tenths of a millimetre (a RAIN_TREND_UINT8 byte).
     * @returns {string} e.g. '1.2mm', '0mm' for none
     */
    function rainAmountText(tenths) {
        var t = Math.round(tenths);
        return (t === 0 ? '0' : (t / 10).toFixed(1)) + 'mm';
    }

    /**
     * A day-max slot's text (UV, wind, gusts, AQI) for the numbers wire-units'
     * dayMaxShown picked: the reading, the peak or the pair (status-pair.js
     * formatPeak), or the pair a merged weather alert made, then the kind's unit when
     * the whole text still fits ('12/30kph'). The unit gives way to the direction
     * arrow, which packLine appends after the text into a free byte: '12/30' + arrow,
     * never '12/30kph' without one.
     * @param {string} code a day-max kind: 'uv' | 'wind' | 'gust' | 'aqi'
     * @param {?{now: ?number, peak: ?number, nextDay: boolean}} shown the picked
     *   numbers; null with no reading (then `merged` is non-null)
     * @param {?string} merged the merged alert pair (status-pair.js mergeAlert); null
     *   for none
     * @param {Object} settings Clay settings blob
     * @param {number} [cap] the slot's byte cap; defaults to the narrow edge cap
     * @param {boolean} [arrow] whether the slot draws the direction arrow (the bake's
     *   status-lines.js arrowSector); the unit then leaves its byte free
     * @returns {string} e.g. '3', '»6', '3/7', '12/30kph'
     */
    function dayMaxText(code, shown, merged, settings, cap, arrow) {
        var limit = typeof cap === 'number' ? cap : catalog.CAPS.EDGE_TEXT_MAX;
        return withUnit(merged !== null ? merged : statusPair.formatPeak(code, shown, settings, cap),
            dayMaxUnit(code, settings), limit - (arrow ? 1 : 0));
    }

    /**
     * @param {number} n
     * @returns {string} a two-digit decimal string
     */
    function pad2(n) {
        return (n < 10 ? '0' : '') + n;
    }

    /**
     * Compact clock string for the sun slot. Hour conversion and leading-zero
     * handling mirror config_format_time in src/c/appendix/config.c. The optional
     * lowercase marker is the compact equivalent of time_layer.c's AM/PM layer.
     * @param {number} h local hour, 0..23
     * @param {number} m minute, 0..59
     * @param {Object} settings Clay settings blob (axisTimeFormat, timeShowAmPm,
     *   timeLeadingZero)
     * @returns {string} e.g. "17:04", "5:04p", or "05:04p"
     */
    function clockText(h, m, settings) {
        var displayHour = h;
        var marker = '';
        if (settings.axisTimeFormat === '12h') {
            displayHour = h % 12;
            if (displayHour === 0) { displayHour = 12; }
            if (settings.timeShowAmPm) { marker = h < 12 ? 'a' : 'p'; }
        }
        var hourText = settings.timeLeadingZero ? pad2(displayHour) : String(displayHour);
        return hourText + ':' + pad2(m) + marker;
    }

    /** The months as a date names them, three letters each ('24 Nov'), January first. */
    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    /** The weekdays as a day is named, three letters each ('Sat'), Sunday first. */
    var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    /** The days ahead a weekday names a day: tomorrow up to six days on (weekdayAhead). */
    var WEEK_AHEAD = 6;

    /**
     * @param {number} deg A bearing in degrees, where the wind comes from (meteorological).
     * @returns {string} Its compass point, one of N/NE/E/SE/S/SW/W/NW.
     */
    function compassPoint(deg) {
        return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
    }

    /**
     * @param {number} day The day of the month. @param {number} month The month, 0 for January.
     * @returns {string} The date as a moment's date names it: '24 Nov'.
     */
    function dateText(day, month) {
        return day + ' ' + MONTHS[month];
    }

    /**
     * @param {Date} from A local midnight. @param {Date} to Another.
     * @returns {number} The whole days from one to the other, by the calendar: a day of 23 or
     *   25 hours, where the clocks change, counts as one.
     */
    function daysBetween(from, to) {
        return Math.round((to.getTime() - from.getTime()) / 86400000);
    }

    /**
     * @param {number} year A day's year. @param {number} month Its month, 0 for January.
     * @param {number} date Its day of the month.
     * @param {number} nowMs Now, in epoch milliseconds: its local date is today's.
     * @returns {?string} Its weekday ('Sat') where it is in the coming week, WEEK_AHEAD days on
     *   at most by the calendar, whatever the clock changes in between: it reads at a glance and
     *   names no other day of that week. Null for any other day, one gone by too, which a weekday
     *   would place in the week to come.
     */
    function weekdayAhead(year, month, date, nowMs) {
        var now = new Date(nowMs);
        var day = new Date(year, month, date);
        var ahead = daysBetween(new Date(now.getFullYear(), now.getMonth(), now.getDate()), day);
        return ahead > 0 && ahead <= WEEK_AHEAD ? WEEKDAYS[day.getDay()] : null;
    }

    /**
     * A day other than today as a slot prints it: its weekday in the coming week (weekdayAhead),
     * else its date.
     * @param {number} year The day's year. @param {number} month Its month, 0 for January.
     * @param {number} date Its day of the month.
     * @param {number} nowMs Now, in epoch milliseconds: its local date is today's.
     * @returns {string} e.g. 'Sat', '24 Nov'
     */
    function dayText(year, month, date, nowMs) {
        return weekdayAhead(year, month, date, nowMs) || dateText(date, month);
    }

    /**
     * A moment as a slot prints it (the Plugin value's, plugin-values.js textFor): its clock
     * time in the user's format (clockText) while it is on the day the slot is baked for; in the
     * coming week after its weekday ('Sat 9:15'), the weekday's first two letters where the slot
     * has no room for three ('Sa 23:10', 'Sa11:10p': an edge slot, where tomorrow's tide fits so),
     * else with its date after it ('23:10 24 Nov', dayText); the day alone ('24 Nov') where the
     * slot has no room for both, since a bare clock time would read as today's. Never a cut text.
     * @param {number} epochMs The moment, in epoch milliseconds.
     * @param {number} nowMs The instant the slot is baked for, in epoch milliseconds: its local
     *   date is today's.
     * @param {Object} settings Clay settings blob (clockText's).
     * @param {number} cap The slot's byte cap.
     * @returns {string} e.g. '17:04', '5:04p', 'Sat 9:15', 'Sa 23:10', '23:10 24 Nov', '24 Nov'
     */
    function momentText(epochMs, nowMs, settings, cap) {
        var at = new Date(epochMs);
        var clock = clockText(at.getHours(), at.getMinutes(), settings);
        var weekday;
        var day;
        var texts;
        // The local date as a text, which is the same text for the same day.
        if (at.toDateString() === new Date(nowMs).toDateString()) { return clock; }
        weekday = weekdayAhead(at.getFullYear(), at.getMonth(), at.getDate(), nowMs);
        day = weekday || dateText(at.getDate(), at.getMonth());
        texts = weekday ? [weekday + ' ' + clock, weekday.slice(0, 2) + ' ' + clock, weekday.slice(0, 2) + clock]
            : [clock + ' ' + day];
        return texts.filter(function (text) { return utf8.byteLength(text) <= cap; })[0] || day;
    }

    /** How far ahead a turn of the sun prints as its clock time alone (sunTurnText). */
    var CLOCK_AHEAD_MS = 24 * 60 * 60 * 1000;

    /** A minute, in milliseconds: the sun and moon slots print their times to it. */
    var MINUTE_MS = 60 * 1000;

    /**
     * The text of a turn of the sun the phone works out (the Sunrise/sunset slot's Shows: Dawn
     * and dusk, and Both): its clock time to the nearest minute, as the slot prints the
     * forecast's next sunrise or sunset, while it is less than a day ahead. Further ahead, which
     * only happens far north, with its day too (momentText: 'Sat 9:15'), as the clock time alone
     * would read as the next one's. '--' for none.
     * @param {?Date} at The turn's time; null with none (no place known yet, or none within two
     *   days: sun-events.js nextTwilight, nextSunTurn).
     * @param {number} nowMs Now, in epoch milliseconds.
     * @param {Object} settings Clay settings blob (clockText's).
     * @param {number} cap The slot's byte cap.
     * @returns {string} e.g. '7:11', '16:40', 'Sat 9:15', '--'
     */
    function sunTurnText(at, nowMs, settings, cap) {
        if (!at) { return '--'; }
        var shown = new Date(Math.round(at.getTime() / MINUTE_MS) * MINUTE_MS);
        return at.getTime() - nowMs < CLOCK_AHEAD_MS ? clockText(shown.getHours(), shown.getMinutes(), settings)
            : momentText(shown.getTime(), nowMs, settings, cap);
    }

    /** A day's minutes: Day length's '24h' (dayLengthText). */
    var DAY_MINUTES = 24 * 60;

    /**
     * Day length's text: how long the sun is up today, in hours and minutes.
     * @param {number} minutes From sunrise to sunset (sun-events.js dayLengthMinutes): a day's
     *   worth where the sun does not set, 0 where it does not rise.
     * @returns {string} e.g. '11h38', '8h05'; '24h' all day, '0h' none of it
     */
    function dayLengthText(minutes) {
        if (minutes >= DAY_MINUTES) { return '24h'; }
        if (minutes <= 0) { return '0h'; }
        return Math.floor(minutes / 60) + 'h' + pad2(minutes % 60);
    }

    /**
     * The moon's eight phases by their index (moon.js phaseOfDay: new moon 0, first quarter 2,
     * full moon 4, last quarter 6, the phases between them odd): the name, its short form, which
     * fits an edge slot's 8 bytes, and the phase's picture as the north sees the moon.
     */
    var MOON_PHASES = [
        { full: 'New moon', short: 'New', icon: catalog.ICONS.MOON_NEW },
        { full: 'Waxing crescent', short: 'Wax cres', icon: catalog.ICONS.MOON_WAX_CRES },
        { full: 'First quarter', short: '1st qtr', icon: catalog.ICONS.MOON_FIRST_QTR },
        { full: 'Waxing gibbous', short: 'Wax gib', icon: catalog.ICONS.MOON_WAX_GIB },
        { full: 'Full moon', short: 'Full', icon: catalog.ICONS.MOON_FULL },
        { full: 'Waning gibbous', short: 'Wan gib', icon: catalog.ICONS.MOON_WAN_GIB },
        { full: 'Last quarter', short: 'Last qtr', icon: catalog.ICONS.MOON_LAST_QTR },
        { full: 'Waning crescent', short: 'Wan cres', icon: catalog.ICONS.MOON_WAN_CRES }
    ];

    /**
     * The Moon phase slot's Look (its dialog's moonSlotLook): 'both', the moon as it looks
     * tonight and its text (the default, and what anything unknown reads as), 'text' or 'icon'.
     * @param {Object} settings Settings.
     * @returns {string} 'both', 'text' or 'icon'
     */
    function moonLook(settings) {
        var look = settings && settings.moonSlotLook;
        return look === 'text' || look === 'icon' ? look : 'both';
    }

    /**
     * What the Moon phase slot's text shows (moonSlotShows): the phase's name ('phase', the
     * default, and what anything unknown reads as), how much of the moon is lit ('lit') or the
     * day of the next full moon ('full').
     * @param {Object} settings Settings.
     * @returns {string} 'phase', 'lit' or 'full'
     */
    function moonShows(settings) {
        var shows = settings && settings.moonSlotShows;
        return shows === 'lit' || shows === 'full' ? shows : 'phase';
    }

    /**
     * The phase's name in the Moon phase slot (moonSlotName): 'short' (the default, and what
     * anything unknown reads as) or 'full'.
     * @param {Object} settings Settings.
     * @returns {string} 'short' or 'full'
     */
    function moonName(settings) {
        return settings && settings.moonSlotName === 'full' ? 'full' : 'short';
    }

    /**
     * The Moon phase slot's icon: in its Text look the text-only id, which draws none; the full
     * moon where its Icon + text look shows the next full moon's day; else tonight's moon as the
     * place sees it.
     * @param {number} picture Tonight's moon as the place sees it (moon.js seenFrom: MOON_PHASES'
     *   index).
     * @param {Object} settings Settings.
     * @returns {number} A catalog ICONS id.
     */
    function moonIcon(picture, settings) {
        var look = moonLook(settings);
        if (look === 'text') { return catalog.ICONS.MOON_TEXT; }
        if (look === 'both' && moonShows(settings) === 'full') { return catalog.ICONS.MOON_FULL; }
        return MOON_PHASES[picture].icon;
    }

    /**
     * The day of the next full moon as the Moon phase slot prints it: 'Today', its weekday in the
     * coming week or its date (dayText). Where the slot has the room it says what the day is:
     * the middle slot always ('Full Thu', 'Full today', 'Full 24 Dec'), an edge slot in the Text
     * look where it fits ('Full Thu'). Beside the full moon's picture an edge needs no more.
     * @param {Date} day The full moon's day, its local midnight (moon.js nextDayOf).
     * @param {string} look moonLook().
     * @param {number} cap The slot's byte cap.
     * @param {number} nowMs Now, in epoch milliseconds: its local date is today's.
     * @returns {string}
     */
    function fullMoonText(day, look, cap, nowMs) {
        var today = day.toDateString() === new Date(nowMs).toDateString();
        var bare = today ? 'Today' : dayText(day.getFullYear(), day.getMonth(), day.getDate(), nowMs);
        var said = 'Full ' + (today ? 'today' : bare);
        return (cap > catalog.CAPS.EDGE_TEXT_MAX || look === 'text') && utf8.byteLength(said) <= cap ? said : bare;
    }

    /**
     * The Moon phase slot's text, by its Look and what it Shows: none in the Icon look, whose
     * picture alone shows tonight's moon; the phase's name (its short form, or under Name Full the
     * name where it fits the slot: 'Waning gibbous' in the middle, 'New moon' anywhere); how much
     * of the moon is lit now ('89%', '89% lit' in the Text look); or the day of the next full
     * moon (fullMoonText).
     * @param {{phase: number, lit: number, fullDay: Date}} moon Tonight's phase (moon.js
     *   phaseOfDay), the share of the moon lit now (litShare) and the next full moon's day.
     * @param {Object} settings Settings.
     * @param {number} cap The slot's byte cap.
     * @param {number} nowMs Now, in epoch milliseconds.
     * @returns {string} e.g. 'Wan gib', 'Waning gibbous', '89%', '89% lit', 'Thu', 'Full 24 Dec', ''
     */
    function moonText(moon, settings, cap, nowMs) {
        var look = moonLook(settings);
        var shows = moonShows(settings);
        var names = MOON_PHASES[moon.phase];
        if (look === 'icon') { return ''; }
        if (shows === 'lit') {
            return withUnit(Math.round(moon.lit * 100) + '%', look === 'text' ? ' lit' : '', cap);
        }
        if (shows === 'full') { return fullMoonText(moon.fullDay, look, cap, nowMs); }
        return moonName(settings) === 'full' && utf8.byteLength(names.full) <= cap ? names.full : names.short;
    }

    /**
     * Parse YYYY-MM-DD at local midnight, returning fallback for malformed or
     * normalized-away dates such as 2028-02-31.
     * @param {*} value Stored settings value.
     * @param {Date} fallback Valid local-midnight fallback.
     * @returns {Date} Parsed local-midnight date or fallback.
     */
    function parseCountdownDate(value, fallback) {
        var parts = typeof value === 'string' ? value.split('-') : [];
        if (parts.length !== 3 || !/^\d{4}$/.test(parts[0])
                || !/^\d{2}$/.test(parts[1]) || !/^\d{2}$/.test(parts[2])) {
            return fallback;
        }
        var year = parseInt(parts[0], 10);
        var month = parseInt(parts[1], 10);
        var day = parseInt(parts[2], 10);
        var parsed = new Date(1970, 0, 1);
        parsed.setFullYear(year, month - 1, day);
        if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1
                || parsed.getDate() !== day) {
            return fallback;
        }
        return parsed;
    }

    /**
     * Format whole local calendar days until a target date.
     * 'now' and '--' never take the unit: neither is a count of days.
     * @param {*} targetValue Stored YYYY-MM-DD target.
     * @param {Date} now Current local time (the caller's clock).
     * @param {boolean} [showUnit] Whether countdownSlotUnit is on; absent = its default (on).
     * @param {number} [cap] The slot's byte cap.
     * @returns {string} Nd for future, now for today, -- for passed.
     */
    function formatCountdown(targetValue, now, showUnit, cap) {
        var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var target = parseCountdownDate(targetValue, today);
        var days = daysBetween(today, target);
        if (days < 0) { return '--'; }
        if (days === 0) { return 'now'; }
        return withUnit(String(days), showUnit === false ? '' : 'd', cap);
    }

    /**
     * ISO-8601 week number (1..53) for a local date. Mirrors the watch-side iso_week()
     * used on non-aplite so the phone-baked aplite week matches other platforms.
     * @param {Date} d local date
     * @returns {number}
     */
    function isoWeek(d) {
        var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        var day = (t.getUTCDay() + 6) % 7;               // Mon=0 .. Sun=6
        t.setUTCDate(t.getUTCDate() - day + 3);           // Thursday of this ISO week
        var firstThursday = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
        var fday = (firstThursday.getUTCDay() + 6) % 7;
        firstThursday.setUTCDate(firstThursday.getUTCDate() - fday + 3);
        return 1 + Math.round((t - firstThursday) / 604800000); // 7*24*3600*1000
    }

    /**
     * The weather condition slot's Look (its dialog's conditionSlotLook): 'both' (the glyph and
     * the name, the default, and what anything unknown reads as), 'text' or 'icon'. aplite
     * draws no condition glyph, so with its env this is 'text' there whatever is stored.
     * @param {Object} settings Settings.
     * @param {Object} [env] Platform env; without it, the stored Look.
     * @returns {string} 'both', 'text' or 'icon'
     */
    function conditionLook(settings, env) {
        if (env && env.platform === 'aplite') { return 'text'; }
        var look = settings && settings.conditionSlotLook;
        return look === 'text' || look === 'icon' ? look : 'both';
    }

    /**
     * Whether the city slot draws the current weather's icon before its name (its dialog's
     * citySlotIcon, on by default). Never on aplite, whose
     * lean row draws no weather icon.
     * @param {Object} settings Settings.
     * @param {Object} [env] Platform env.
     * @returns {boolean}
     */
    function cityIcon(settings, env) {
        if (env && env.platform === 'aplite') { return false; }
        return Boolean(settings && settings.citySlotIcon === true);
    }

    /**
     * The watch battery's Look (batterySlotLook, its dialog's first row): 'icon', the battery the
     * watch draws (the default, and what anything unknown reads as), 'text', its charge in
     * words (battery-days.js), or 'both', the battery and then its charge. Always 'icon' on
     * aplite, whose lean row has the one battery slot and prints it its own way.
     * @param {Object} settings Settings.
     * @param {Object} [env] Platform env.
     * @returns {string} 'icon', 'text' or 'both'
     */
    function batteryLook(settings, env) {
        if (env && env.platform === 'aplite') { return 'icon'; }
        var look = settings && settings.batterySlotLook;
        return look === 'text' || look === 'both' ? look : 'icon';
    }

    /**
     * The kind a slot's item packs as on this watch, under these settings: its catalog
     * kind, but for the three items whose kind follows something else. The bake packs by
     * it (status-lines.js packLine), and the page's pictures count a slot's bytes by it.
     * @param {string} code The item's catalog code.
     * @param {Object} item Its catalog entry.
     * @param {Object} settings Settings.
     * @param {Object} [env] Platform env.
     * @returns {number} A catalog KINDS value.
     */
    function wireKind(code, item, settings, env) {
        // Distance carries its unit in the wire kind (phone-only distanceUnits): the watch
        // renders km for LIVE_DISTANCE and mi for LIVE_DISTANCE_MI.
        if (code === 'distance' && settings && settings.distanceUnits === 'imperial') {
            return catalog.KINDS.LIVE_DISTANCE_MI;
        }
        // The watch battery, its Look: the battery the watch draws (the entry's kind), or
        // its charge as text, with the battery before it or without (status-lines.js iconFor).
        if (code === 'battery' && batteryLook(settings, env) !== 'icon') {
            return catalog.KINDS.LIVE_BATTERY_PCT;
        }
        // aplite has no watch-side iso_week() (reaped for image budget), so the phone
        // bakes the ISO week as an ordinary TEXT slot instead.
        if (item.kind === catalog.KINDS.LIVE_WEEK && env && env.platform === 'aplite') {
            return catalog.KINDS.TEXT;
        }
        // The Plugin value's own kind only for a watch known to count its marks: with no word
        // from the watch (PKJS started without it), plain text, its countdowns written at the bake
        // (status-lines.js formatValue), which every watch prints, aplite too.
        if (item.kind === catalog.KINDS.PLUGIN_TEXT && !countsMarks(env)) {
            return catalog.KINDS.TEXT;
        }
        return item.kind;
    }

    /**
     * @param {Object} [env] Platform env.
     * @returns {boolean} Whether the watch is known to count a Plugin value's time marks (the
     *   Plugin value's own kind, docs/adr/0011-time-until-counts-on-the-watch.md): any but aplite,
     *   whose lean row has no such kind; none while the watch did not say which it is.
     */
    function countsMarks(env) {
        return Boolean(env && env.platform) && env.platform !== 'aplite';
    }

    /**
     * The phone battery's Look in one slot (the slot's own setting, catalog
     * phoneBatteryLookKey): 'both', the phone's icon before the charge (the default, and
     * what anything unknown reads as), or 'text', the charge alone.
     * @param {Object} settings Settings.
     * @param {string} slotKey The slot's settings key, e.g. 'statusForecastLeft'.
     * @returns {string} 'both' or 'text'
     */
    function phoneBatteryLook(settings, slotKey) {
        return settings && settings[catalog.phoneBatteryLookKey(slotKey)] === 'text' ? 'text' : 'both';
    }

    /**
     * What the Sunrise/sunset slot shows in one slot (the slot's own setting, catalog
     * sunShowsKey): 'sun', the next sunrise or sunset (the default, and what anything unknown
     * reads as), 'twilight', the next civil dawn or dusk, or 'both', the next of the four. Always
     * 'sun' on aplite, whose feature set is frozen.
     * @param {Object} settings Settings.
     * @param {string} slotKey The slot's settings key, e.g. 'statusForecastLeft'.
     * @param {Object} [env] Platform env; without it, the stored Shows.
     * @returns {string} 'sun', 'twilight' or 'both'
     */
    function sunShows(settings, slotKey, env) {
        if (env && env.platform === 'aplite') { return 'sun'; }
        var shows = settings && settings[catalog.sunShowsKey(slotKey)];
        return catalog.SUN_SHOWS.indexOf(shows) !== -1 ? shows : catalog.SUN_SHOWS_DEFAULT;
    }

    // The icon of each turn of the sun: the dawn and the dusk drawn, the sunrise and the sunset as
    // the sun with the arrow the phone points (status_line.h STATUS_ICON_DRAWN_SUNRISE).
    var SUN_TURN_ICONS = {dawn: catalog.ICONS.DAWN, sunrise: catalog.ICONS.DRAWN_SUNRISE,
        sunset: catalog.ICONS.DRAWN_SUNSET, dusk: catalog.ICONS.DUSK};

    /**
     * @param {string} turn A turn of the sun: 'dawn', 'sunrise', 'sunset' or 'dusk'.
     * @returns {number} Its status icon id (catalog ICONS).
     */
    function sunTurnIcon(turn) {
        return SUN_TURN_ICONS[turn];
    }

    /**
     * The evening's turn of the sun a Shows shows: the dusk for Dawn and dusk, else the sunset. A slot
     * shows it until a place is known (sky-slots.js iconOf), and the page's samples read it.
     * @param {string} shows A Shows (sunShows).
     * @returns {string} 'sunset' or 'dusk'.
     */
    function sunEvening(shows) {
        return shows === 'twilight' ? 'dusk' : 'sunset';
    }

    /**
     * The weather condition slot's Name (its dialog's conditionSlotName): 'auto' (the full name,
     * the short form where the slot runs out of room; the default, and what anything unknown
     * reads as), 'full' or 'short'.
     * @param {Object} settings Settings.
     * @returns {string} 'auto', 'full' or 'short'
     */
    function conditionName(settings) {
        var name = settings && settings.conditionSlotName;
        return name === 'full' || name === 'short' ? name : 'auto';
    }

    /**
     * The weather condition's text for a slot of `cap` bytes, by its Name (conditionName).
     * Auto: the full name with its short form after catalog.ALT_SEP where both fit (the middle
     * slot's 19 bytes always hold both), for the watch to swap in where the row would cut the
     * name; else the full name where it fits (an edge slot's 'Cloudy'), else the short form
     * ('PCLDY'). A short form no shorter than the name ('RAIN' for 'Rain') rides with nothing.
     * Full: the full name where it fits, with no short form to swap in, else the short form (an
     * edge slot's 8 bytes hold no 'Partly cloudy'). Short: the short form, every slot. aplite's
     * lean row reads no short form: it gets the name where it fits an edge slot's 8 bytes, else
     * the short form, in every slot, and the short form alone under Short.
     * @param {{full: string, short: string}} n The condition's names (weather/domain/condition.js).
     * @param {number} cap The slot's byte cap.
     * @param {Object} [env] Platform env.
     * @param {string} [name] conditionName(); absent = 'auto'.
     * @returns {string}
     */
    function conditionText(n, cap, env, name) {
        if (name === 'short') { return n.short; }
        if (env && env.platform === 'aplite') {
            return utf8.byteLength(n.full) <= catalog.CAPS.EDGE_TEXT_MAX ? n.full : n.short;
        }
        var both = n.full + catalog.ALT_SEP + n.short;
        if (name !== 'full' && n.short.length < n.full.length && utf8.byteLength(both) <= cap) { return both; }
        return utf8.byteLength(n.full) <= cap ? n.full : n.short;
    }

    var api = {
        DEGREE: DEGREE,
        unitEnabled: unitEnabled,
        withUnit: withUnit,
        windUnitLabel: windUnitLabel,
        dayMaxUnit: dayMaxUnit,
        formatTemp: formatTemp,
        tempText: tempText,
        highLowText: highLowText,
        percentText: percentText,
        rainAmountText: rainAmountText,
        dayMaxText: dayMaxText,
        pad2: pad2,
        clockText: clockText,
        compassPoint: compassPoint,
        dateText: dateText,
        MONTHS: MONTHS,
        WEEKDAYS: WEEKDAYS,
        dayText: dayText,
        momentText: momentText,
        CLOCK_AHEAD_MS: CLOCK_AHEAD_MS,
        sunTurnText: sunTurnText,
        dayLengthText: dayLengthText,
        MOON_PHASES: MOON_PHASES,
        moonIcon: moonIcon,
        moonLook: moonLook,
        moonShows: moonShows,
        moonName: moonName,
        moonText: moonText,
        formatCountdown: formatCountdown,
        isoWeek: isoWeek,
        conditionLook: conditionLook,
        conditionName: conditionName,
        cityIcon: cityIcon,
        batteryLook: batteryLook,
        wireKind: wireKind,
        countsMarks: countsMarks,
        phoneBatteryLook: phoneBatteryLook,
        sunShows: sunShows,
        sunTurnIcon: sunTurnIcon,
        sunEvening: sunEvening,
        conditionText: conditionText
    };

    // Dual-context export, the tail of status-line-catalog.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SlotText = api;
    }
})();
