// src/pkjs/alerts/domain/countdown-settings.js
//
// The countdown alerts the user keeps (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md):
// one for each plugin kind (countdown-plugins.js), in the Alerts tab's order. The settings:
//
//   countdownList       The kinds in order, '~' between them. Not set: the kinds a new install
//                       starts with (countdown-plugins.js startingIds); '' for none.
//   countdown<Kind>     Each kind's own fields, '!' between them, each '' for its default:
//                         off!showIn!replace!seconds!bold!to!lead!whileOn!check!every!days!hours!flick
//                       off       '1': disabled (Disable ticked).
//                       showIn    Show in: '<bar>.<slots>' for each bar, ',' between them, the
//                                 slots as digits in the order ticked ('top.01': the Watch bar's
//                                 left and then its middle); '-' for none ticked.
//                       replace   '0' or '1': Replace slot text (on by default).
//                       seconds   Show seconds: 'n' Never, 'm' Last minute, 'a' Always.
//                       bold      Retired: Bold is one setting (status-thresholds.js boldAll).
//                                 Kept empty: a '1' an earlier build stored reads nothing, and the
//                                 settings migration empties it (withoutBold).
//                       to        Count down to: the property counted to (the kind's `to`).
//                       lead      Show when: the minutes before the time it shows from.
//                       whileOn   While it's on, for a kind with an end: 'left', 'end', 'hide'.
//                       check     Check when: 'auto', 'schedule', 'always'. Read only for a
//                                 kind with Updates: the others always check as they start.
//                       every     The interval (Interval while shown for Automatic), in seconds;
//                                 as check, read only for a kind with Updates.
//                       days      On a schedule's days: seven '0' or '1', Monday first.
//                       hours     Its hours: 'HHMM-HHMM' for each range, '.' between them.
//                       flick     After a flick, for a kind that can be a big alert
//                                 (countdown-plugins.js flick): 'i' Icon; '' Keep, the default.
//                                 The watch gets it while the countdown is one (flickOf).
//   countdown<Kind>PluginValueText, …Values, …Look, …Icon
//                       Its text card, in the Plugin value slot's own settings for the pseudo slot
//                       countdown<Kind> (plugin-value-slots.js slotOf), so the page's text card,
//                       values and formats edit both. Each one not set: the kind's first
//                       preset's (storedPreset), which the page's rows start on too.
//
// A field that is not well-formed reads as its default, so one bad field costs the countdown
// nothing else.
//
// Pure. ES5; dual context: the settings page loads it too (window.CountdownSettings).
(function () {
    var node = typeof require !== 'undefined';
    var plugins = node ? require('./countdown-plugins.js') : window.CountdownPlugins;
    var catalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var slots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;

    var LIST_KEY = 'countdownList';
    var LIST_SEP = '~';
    var FIELD_SEP = '!';
    var FIELDS = ['off', 'showIn', 'replace', 'seconds', 'bold', 'to', 'lead', 'whileOn', 'check', 'every', 'days',
        'hours', 'flick'];
    /** The retired Bold field's place among them (withoutBold). */
    var BOLD_AT = FIELDS.indexOf('bold');

    /** After a flick, as the field keeps it: Icon's code; anything else reads as Keep. */
    var FLICK_ICON = 'i';

    /** Show seconds, as the field keeps it and as countdown-wire.js SECONDS names it. */
    var SECONDS = { n: 'never', m: 'lastMinute', a: 'always' };
    var SECONDS_DEFAULT = 'lastMinute';
    var SECONDS_CODES = Object.keys(SECONDS).reduce(function (out, code) {
        out[SECONDS[code]] = code;
        return out;
    }, {});

    /** Show in with no slot ticked (the field's '-'). */
    var NONE = '-';

    /** On a schedule's days to start on, Monday first: the working week. */
    var DAYS_DEFAULT = [true, true, true, true, true, false, false];

    /** Its hours to start on, in minutes of the day: 07:00 to 08:30 and 17:00 to 18:30. */
    var HOURS_DEFAULT = [[7 * 60, 8 * 60 + 30], [17 * 60, 18 * 60 + 30]];
    var HOURS_MAX = 4;
    var DAY_MIN = 24 * 60;

    /**
     * @param {string} id A kind's id, e.g. 'timer'.
     * @returns {string} The setting its own fields are kept in, and the pseudo slot its text card
     *   hangs off (status-line-catalog.js pluginValueKeys): 'countdownTimer'.
     */
    function keyOf(id) {
        return 'countdown' + id.charAt(0).toUpperCase() + id.slice(1);
    }

    /**
     * @param {?Object} settings Settings.
     * @returns {string[]} The kinds the user keeps, in the Alerts tab's order: each a kind of the
     *   catalog's, once.
     */
    function listOf(settings) {
        var stored = settings ? settings[LIST_KEY] : undefined;
        var ids = typeof stored === 'string' ? (stored ? stored.split(LIST_SEP) : []) : plugins.startingIds();
        return ids.filter(function (id, at) { return plugins.kindOf(id) !== null && ids.indexOf(id) === at; });
    }

    /**
     * @param {string[]} ids Kinds' ids.
     * @returns {?string} countdownList for those of them in the catalog, in its order, each once
     *   ('' for none); null while they are the kinds a new install starts with, which the setting
     *   not set stands for.
     */
    function formatList(ids) {
        var list = plugins.KINDS.map(function (kind) { return kind.id; })
            .filter(function (id) { return ids.indexOf(id) !== -1; }).join(LIST_SEP);
        return list === plugins.startingIds().join(LIST_SEP) ? null : list;
    }

    /**
     * @param {string} text Show in as stored (not '' nor NONE).
     * @returns {?Array<{bar: string, slots: number[]}>} The bars and their slots in the order
     *   ticked, each bar once; null where it is not well-formed.
     */
    function showInOf(text) {
        var out = [];
        var ok = text.split(',').every(function (part) {
            var at = part.indexOf('.');
            var bar = at > 0 ? part.slice(0, at) : '';
            var digits = at > 0 ? part.slice(at + 1) : '';
            var picks = digits.split('').map(Number);
            var line = catalog.lineById(bar);
            var fine = Boolean(line) && catalog.ALL_LINES.indexOf(line) !== -1 && /^[0-2]{1,3}$/.test(digits)
                && picks.every(function (slot, k) { return picks.indexOf(slot) === k; })
                && !out.some(function (one) { return one.bar === bar; });
            if (fine) { out.push({ bar: bar, slots: picks }); }
            return fine;
        });
        return ok ? out : null;
    }

    /**
     * @param {Array<{bar: string, slots: number[]}>} showIn The bars and their slots.
     * @returns {string} Show in as the field keeps it; NONE for no slot ticked.
     */
    function formatShowIn(showIn) {
        var parts = showIn.filter(function (one) { return one.slots.length > 0; })
            .map(function (one) { return one.bar + '.' + one.slots.join(''); });
        return parts.length ? parts.join(',') : NONE;
    }

    /**
     * @param {string} text An 'HHMM' time.
     * @param {boolean} end Whether it ends a range, which 2400 may.
     * @returns {?number} Its minutes of the day; null where it is none.
     */
    function minutesOf(text, end) {
        var m = /^([0-2]\d)([0-5]\d)$/.exec(text);
        var minutes = m ? Number(m[1]) * 60 + Number(m[2]) : -1;
        return minutes >= 0 && (minutes < DAY_MIN || (end && minutes === DAY_MIN)) ? minutes : null;
    }

    /**
     * @param {string} text The hours as stored (not '').
     * @returns {?Array<number[]>} The ranges, each [from, to] in minutes of the day (one that ends
     *   before it starts runs past midnight); null where it is not well-formed.
     */
    function hoursOf(text) {
        var ranges = text.split('.').map(function (part) {
            var m = /^(\d{4})-(\d{4})$/.exec(part);
            var from = m ? minutesOf(m[1], false) : null;
            var to = m ? minutesOf(m[2], true) : null;
            return from !== null && to !== null && from !== to ? [from, to] : null;
        });
        return ranges.length <= HOURS_MAX && ranges.every(Boolean) ? ranges : null;
    }

    /**
     * @param {number} minutes Minutes of the day, 0 to DAY_MIN.
     * @returns {string} 'HHMM'.
     */
    function hhmm(minutes) {
        var h = Math.floor(minutes / 60);
        var m = minutes % 60;
        return (h < 10 ? '0' : '') + h + (m < 10 ? '0' : '') + m;
    }

    /**
     * @param {string} text Digits. @param {number} lo The least. @param {number} hi The most.
     * @returns {?number} Their number where it is from lo to hi; null for any other.
     */
    function numberIn(text, lo, hi) {
        var n = /^\d{1,6}$/.test(text) ? Number(text) : -1;
        return n >= lo && n <= hi ? n : null;
    }

    /**
     * The text card a kind starts with: one of its presets.
     * @param {Object} kind A kind (countdown-plugins.js).
     * @param {number} [index] Which preset (0 for the first, where none is given).
     * @returns {{text: string, values: Array<Object>, look: string, icon: string}} The slot model
     *   (plugin-value-slots.js SlotModel) the preset sets: its text, its values of the kind's
     *   plugin, and the kind's icon where the watch draws it (else the Text look).
     */
    function presetSlot(kind, index) {
        var preset = kind.presets[index || 0];
        var drawn = Object.prototype.hasOwnProperty.call(pluginValues.ICON_FORMS, kind.icon);
        return {
            text: preset.text,
            values: preset.values.map(function (v) {
                return { source: kind.plugin, path: kind.category + '/' + (v[2] || kind.item) + '/' + v[0], position: 1,
                    id: '', name: '', format: v[1], decimals: '', pluginName: kind.name, valueName: '' };
            }),
            look: drawn ? 'both' : 'text',
            icon: drawn ? kind.icon : ''
        };
    }

    /** A text card's settings, by their part of status-line-catalog.js pluginValueKeys. */
    var CARD_PARTS = ['text', 'values', 'look', 'icon'];

    /**
     * A preset's text card as its settings keep it, which the settings page's rows start on.
     * @param {Object} kind A kind (countdown-plugins.js).
     * @param {number} [index] Which preset (0 for the first, where none is given).
     * @returns {{text: string, values: string, look: string, icon: string}} By CARD_PARTS: its
     *   text, its values as plugin-value-slots.js formatValues writes them, its Look, and its icon
     *   (the Switch, plugin-values.js ICON_DEFAULT, for a kind whose icon the watch doesn't draw).
     */
    function storedPreset(kind, index) {
        var preset = presetSlot(kind, index);
        return { text: preset.text, values: slots.formatValues(preset.values), look: preset.look,
            icon: preset.icon || pluginValues.ICON_DEFAULT };
    }

    /**
     * @param {?Object} settings Settings. @param {Object} kind A kind.
     * @returns {Object} Its countdown's text card (plugin-value-slots.js SlotModel): each of its
     *   settings that is not set the first preset's (storedPreset).
     */
    function cardOf(settings, kind) {
        var key = keyOf(kind.id);
        var keys = catalog.pluginValueKeys(key);
        var start = storedPreset(kind, 0);
        var card = {};
        CARD_PARTS.forEach(function (part) {
            var stored = settings ? settings[keys[part]] : undefined;
            card[keys[part]] = stored === undefined ? start[part] : stored;
        });
        return slots.slotOf(card, key);
    }

    /**
     * A countdown the user keeps, its defaults filled in.
     * @typedef {Object} Countdown
     * @property {Object} kind Its kind (countdown-plugins.js).
     * @property {boolean} off Disabled (Disable ticked): it shows nowhere, and its plugin isn't read.
     * @property {Array<{bar: string, slots: number[]}>} showIn Show in: the bars and their slots in
     *   the order ticked; none for no slot ticked.
     * @property {boolean} replace Replace slot text.
     * @property {string} seconds Show seconds (countdown-wire.js SECONDS key).
     * @property {Object} to Count down to: one of the kind's `to`.
     * @property {?number} lead Show when's minutes before; null for While it's active.
     * @property {?string} whileOn While it's on, for a kind with an end; null for none.
     * @property {?string} check Check when; null for a kind the Pebble app pushes (live). A kind
     *   without Updates (countdown-plugins.js updates: the timers) always its kind's own,
     *   whatever is stored: it has no row to change it.
     * @property {number} every Its interval, in seconds: as Check when, its kind's own for a kind
     *   without Updates.
     * @property {boolean[]} days On a schedule's days, Monday first.
     * @property {Array<number[]>} hours Its hours: [from, to] in minutes of the day.
     * @property {?string} flick After a flick, 'keep' or 'icon', for a big alert
     *   (countdown-plugins.js flick); null for any other kind, which a flick never touches.
     * @property {Object} text Its text card (plugin-value-slots.js SlotModel).
     */

    /**
     * @param {?Object} settings Settings.
     * @param {string} id A kind's id.
     * @returns {?Countdown} The countdown of that kind as the settings keep it; null for no kind of
     *   the catalog's.
     */
    function countdownOf(settings, id) {
        var kind = plugins.kindOf(id);
        var stored = kind && settings ? settings[keyOf(id)] : undefined;
        var f = {};
        var check = kind && kind.check;
        var chosen = Boolean(kind && kind.updates);
        var showIn;
        var hours;
        if (!kind) { return null; }
        (typeof stored === 'string' ? stored.split(FIELD_SEP) : []).forEach(function (field, at) {
            if (at < FIELDS.length) { f[FIELDS[at]] = field; }
        });
        showIn = f.showIn === NONE ? [] : f.showIn ? showInOf(f.showIn) : null;
        hours = f.hours ? hoursOf(f.hours) : null;
        return {
            kind: kind,
            off: f.off === '1',
            showIn: showIn || kind.showIn.map(function (one) { return { bar: one.bar, slots: one.slots.slice() }; }),
            replace: f.replace !== '0',
            seconds: Object.prototype.hasOwnProperty.call(SECONDS, f.seconds) ? SECONDS[f.seconds] : SECONDS_DEFAULT,
            to: plugins.toOf(kind, f.to) || kind.to[0],
            lead: kind.lead === null ? null : f.lead ? numberIn(f.lead, 1, plugins.LEAD_MAX) || kind.lead : kind.lead,
            whileOn: kind.end ? (plugins.WHILE_ON.indexOf(f.whileOn) !== -1 ? f.whileOn : plugins.WHILE_ON[0]) : null,
            check: check ? (chosen && plugins.CHECKS.indexOf(f.check) !== -1 ? f.check : check.mode) : null,
            every: check ? (chosen && f.every ? numberIn(f.every, check.fastest, plugins.EVERY_MAX) || check.every
                : check.every) : plugins.fastestOf(kind),
            days: /^[01]{7}$/.test(f.days || '') ? f.days.split('').map(function (d) { return d === '1'; })
                : DAYS_DEFAULT.slice(),
            hours: hours || HOURS_DEFAULT.map(function (range) { return range.slice(); }),
            flick: kind.flick ? (f.flick === FLICK_ICON ? 'icon' : 'keep') : null,
            text: cardOf(settings, kind)
        };
    }

    /**
     * @param {?Object} settings Settings. @param {string} id A kind's id.
     * @returns {Object} Of them, those its countdown is read from (countdownOf): its own setting
     *   and its text card's, each that is set. The settings page sends the phone these, for a read
     *   of the countdown as the page has it (countdown-page-read.js).
     */
    function ownSettings(settings, id) {
        var key = keyOf(id);
        var keys = catalog.pluginValueKeys(key);
        var out = {};
        [key].concat(CARD_PARTS.map(function (part) { return keys[part]; })).forEach(function (one) {
            if (settings && Object.prototype.hasOwnProperty.call(settings, one) && typeof settings[one] === 'string') {
                out[one] = settings[one];
            }
        });
        return out;
    }

    /**
     * @param {?Object} settings Settings.
     * @returns {Countdown[]} The countdowns the user keeps, in the Alerts tab's order (listOf).
     */
    function countdownsOf(settings) {
        return listOf(settings).map(function (id) { return countdownOf(settings, id); });
    }

    /**
     * @param {Countdown} countdown A countdown.
     * @returns {string} Its own fields as countdown<Kind> keeps them (the header), each that is its
     *   kind's default left empty, and the empty ones at the end left out.
     */
    function formatFields(countdown) {
        var kind = countdown.kind;
        var defaults = countdownOf(null, kind.id);
        var fields = [
            countdown.off ? '1' : '',
            formatShowIn(countdown.showIn) === formatShowIn(defaults.showIn) ? '' : formatShowIn(countdown.showIn),
            countdown.replace ? '' : '0',
            countdown.seconds === SECONDS_DEFAULT ? '' : SECONDS_CODES[countdown.seconds],
            '',
            countdown.to.id === defaults.to.id ? '' : countdown.to.id,
            countdown.lead === defaults.lead ? '' : String(countdown.lead),
            countdown.whileOn === defaults.whileOn ? '' : countdown.whileOn,
            countdown.check === defaults.check ? '' : countdown.check,
            countdown.every === defaults.every ? '' : String(countdown.every),
            countdown.days.join() === defaults.days.join() ? '' : countdown.days.map(function (d) { return d ? '1' : '0'; }).join(''),
            JSON.stringify(countdown.hours) === JSON.stringify(defaults.hours) ? ''
                : countdown.hours.map(function (r) { return hhmm(r[0]) + '-' + hhmm(r[1]); }).join('.'),
            countdown.flick === 'icon' && kind.flick ? FLICK_ICON : ''
        ];
        while (fields.length && fields[fields.length - 1] === '') { fields.pop(); }
        return fields.join(FIELD_SEP);
    }

    /**
     * A countdown's setting without the Bold of its own an earlier build kept (the retired 'bold'
     * field emptied, the empty fields at the end left out, as formatFields writes it).
     * @param {*} stored Its setting (countdown<Kind>) as stored.
     * @returns {*} The setting without it: the same string where it holds none, and anything but a
     *   string as it is.
     */
    function withoutBold(stored) {
        var fields = typeof stored === 'string' ? stored.split(FIELD_SEP) : [];
        if (!fields[BOLD_AT]) { return stored; }
        fields[BOLD_AT] = '';
        while (fields.length && fields[fields.length - 1] === '') { fields.pop(); }
        return fields.join(FIELD_SEP);
    }

    /**
     * @param {Countdown} countdown A countdown.
     * @returns {boolean} Whether it may show anywhere: enabled, with a slot ticked. Only then is its
     *   plugin read (the canvas, round 36 and 38).
     */
    function wanted(countdown) {
        return !countdown.off && countdown.showIn.some(function (one) { return one.slots.length > 0; });
    }

    /**
     * @param {Countdown} countdown A countdown.
     * @returns {boolean} Whether it is a big alert (docs/adr/0012-big-alerts-answer-a-flick.md),
     *   whose text takes a lot of room: a kind whose text can name something (countdown-plugins.js
     *   flick), with a text card that prints a value that does, one of its item's besides the
     *   times it counts down to and ends at. A card of the time alone ("25'") is small already, and
     *   so is a card of its icon alone.
     */
    function isBigAlert(countdown) {
        var kind = countdown.kind;
        return countdown.flick !== null && pluginValues.printsText(countdown.text)
            && countdown.text.values.some(function (value) {
                var property = plugins.propertyOf(countdown, value);
                return property !== null && property !== kind.end && !plugins.toOf(kind, property);
            });
    }

    /**
     * @param {Countdown} countdown A countdown.
     * @returns {?string} Its After a flick as the watch gets it (countdown-wire.js FLICKS): Icon
     *   only while its text card draws the icon it would shrink to, else Keep; null for a
     *   countdown that is no big alert (isBigAlert), which a flick never touches.
     */
    function flickOf(countdown) {
        if (!isBigAlert(countdown)) { return null; }
        return countdown.flick === 'icon' && pluginValues.drawsIcon(countdown.text) ? 'icon' : 'keep';
    }

    var api = {
        LIST_KEY: LIST_KEY,
        SECONDS: SECONDS,
        SECONDS_DEFAULT: SECONDS_DEFAULT,
        DAYS_DEFAULT: DAYS_DEFAULT,
        HOURS_DEFAULT: HOURS_DEFAULT,
        HOURS_MAX: HOURS_MAX,
        CARD_PARTS: CARD_PARTS,
        keyOf: keyOf,
        listOf: listOf,
        formatList: formatList,
        presetSlot: presetSlot,
        storedPreset: storedPreset,
        countdownOf: countdownOf,
        countdownsOf: countdownsOf,
        ownSettings: ownSettings,
        formatFields: formatFields,
        withoutBold: withoutBold,
        wanted: wanted,
        isBigAlert: isBigAlert,
        flickOf: flickOf
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.CountdownSettings = api;
    }
})();
