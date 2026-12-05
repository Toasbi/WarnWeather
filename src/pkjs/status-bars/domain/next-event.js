// src/pkjs/status-bars/domain/next-event.js
//
// The Next event slot (app-slots.js APPS nextEvent): the Pebble app's own Calendar's events, which
// it sends soonest first, the 30 the slot asks for at most (plugin-values.js LIST_MOST), each until
// it ends (the plugin's one instance per upcoming event), filtered by the slot's rows (canvas rounds
// 42 to 47), one setting for every Next event slot (KEYS):
//
//   Time window     How long before an event starts the slot shows it (WINDOWS: minutes, 'today'
//                   until midnight, 'any'); the slot stays empty until one is in it.
//   While it's on   What the slot shows while its event is on (WHILE_ONS): the time left to its
//                   end ("Dentist 12' left"), its end time ("Dentist to 14:30"), or the next event.
//   Calendars       The calendar it shows events from, by its name: '' for all of them.
//   All-day events  Skip, or Show: an all-day event fills the slot with its name on its day,
//                   while no other event is in the time window.
//
// The slot reads the Calendar's whole list (plugin-values.js sourceOf list: PROPERTIES of each
// event) and picks its event at each bake (drawn): so what it shows changes by the time alone, as
// a window opens, as an event starts and ends, and at midnight, which a tick's look owes the watch
// (plugin-value-source.js shownSlots). The time before an event counts on the watch (a span's mark:
// "now" while it's on, plugin-value-text.js momentMark), and so does the time left while it's on.
//
// Pure. ES5 only (aplite PKJS, though aplite never shows the slot); dual context, for the settings
// page (window.NextEvent).
(function () {
    var pluginValues = typeof require !== 'undefined' ? require('./plugin-values.js') : window.PluginValues;

    var MINUTE_MS = 60 * 1000;
    var DAY_MS = 24 * 60 * MINUTE_MS;

    /** The Pebble app's own Calendar (plugin-values.js BUILT_IN; countdown-plugins.js OWN_CALENDAR). */
    var CALENDAR = '00000000-0000-0000-0001-000000000004';

    /** Its item, and the properties the slot reads of each of its events. */
    var ITEM = 'calendar/event';
    var PROPERTIES = ['name', 'starts_at', 'ends_at', 'all_day', 'calendar'];

    /** The settings, one for every Next event slot, by their rows. */
    var KEYS = { window: 'nextEventWindow', whileOn: 'nextEventWhileOn', calendars: 'nextEventCalendars',
        allDay: 'nextEventAllDay' };

    /**
     * The rows' page-only keys of each slot, after its settings key ('statusTopMidNextEventWindow'):
     * the settings page fills them from the settings (KEYS) at every render, and a change of one sets
     * the setting (app-slots-page.js).
     */
    var PARTS = { window: 'NextEventWindow', whileOn: 'NextEventWhileOn', calendars: 'NextEventCalendars',
        allDay: 'NextEventAllDay' };

    /** Time window's choices: minutes before an event, until midnight, or any time; and its start. */
    var WINDOWS = ['30', '60', '120', '180', '360', '720', 'today', '1440', '2880', '10080', 'any'];
    var WINDOW_DEFAULT = 'today';

    /** While it's on's choices, and its start. */
    var WHILE_ONS = ['left', 'end', 'next'];
    var WHILE_ON_DEFAULT = 'left';

    /** All-day events' choices, and its start. */
    var ALL_DAYS = ['skip', 'show'];
    var ALL_DAY_DEFAULT = 'skip';

    /** Where each row starts, by its row: Calendars on all of them (''). */
    var DEFAULTS = { window: WINDOW_DEFAULT, whileOn: WHILE_ON_DEFAULT, calendars: '', allDay: ALL_DAY_DEFAULT };

    /** An event while it's on, by While it's on: its text with its name ({1}) and without, and the
     * Format its end shows in (alerts/domain/countdown-text.js ON_TEXT: the countdowns' words). */
    var ON_TEXT = {
        left: { named: '{1} {2} left', alone: '{1} left', format: 'until' },
        end: { named: '{1} to {2}', alone: 'to {1}', format: 'hm' }
    };

    /** A reading of no words, which writes nothing (empty). */
    var NOTHING = { short: '', time: null, number: null, unit: null, state: null, long: null };

    /**
     * @param {*} value A setting as stored. @param {string[]} choices Its choices.
     * @param {string} start Where it starts.
     * @returns {string} The choice, or the start for any other.
     */
    function choiceIn(value, choices, start) {
        return choices.indexOf(value) !== -1 ? value : start;
    }

    /**
     * The slot's rows as the settings hold them (KEYS), each its start where none is set.
     * @param {?Object} settings Settings.
     * @returns {{window: string, whileOn: string, calendars: string, allDay: string}} Calendars the
     *   name of the calendar the slot shows events from, '' for all of them.
     */
    function prefsOf(settings) {
        var s = settings || {};
        return {
            window: choiceIn(s[KEYS.window], WINDOWS, WINDOW_DEFAULT),
            whileOn: choiceIn(s[KEYS.whileOn], WHILE_ONS, WHILE_ON_DEFAULT),
            calendars: typeof s[KEYS.calendars] === 'string' ? s[KEYS.calendars] : '',
            allDay: choiceIn(s[KEYS.allDay], ALL_DAYS, ALL_DAY_DEFAULT)
        };
    }

    /**
     * @param {*} reading A reading, or none. @param {string} field Its field.
     * @param {string} type The field's type.
     * @returns {*} The field where it is of the type, else null.
     */
    function fieldOf(reading, field, type) {
        return reading && typeof reading === 'object' && typeof reading[field] === type ? reading[field] : null;
    }

    /**
     * An event as the slot picks among them.
     * @typedef {Object} CalendarEvent
     * @property {string} name Its name ('' for none).
     * @property {number} start When it starts, in epoch ms.
     * @property {?number} end When it ends, after its start; null for none.
     * @property {boolean} allDay Whether it is all day.
     * @property {string} calendar Its calendar's name ('' for none).
     * @property {Object<string, ?Object>} values Its reading of each property (the list's entry).
     */

    /**
     * @param {*} list A list source's entries (plugin-value-reads.js keptList, or the settings page's
     *   read of the item: its instances, each with its values).
     * @returns {Array<CalendarEvent>} The events that have a start, in the list's order (soonest
     *   first), as many as the slot reads (plugin-values.js LIST_MOST, which it asks the Calendar for).
     */
    function eventsOf(list) {
        var out = [];
        (Array.isArray(list) ? list : []).forEach(function (one) {
            var values = one && typeof one === 'object' && one.values && typeof one.values === 'object'
                ? one.values : {};
            var start = fieldOf(values.starts_at, 'time', 'number');
            var end = fieldOf(values.ends_at, 'time', 'number');
            if (end === null) { end = fieldOf(values.starts_at, 'endTime', 'number'); }
            if (start === null || out.length >= pluginValues.LIST_MOST) { return; }
            out.push({ name: fieldOf(values.name, 'short', 'string') || '', start: start,
                end: end !== null && end > start ? end : null,
                allDay: fieldOf(values.all_day, 'state', 'boolean') === true,
                calendar: fieldOf(values.calendar, 'short', 'string') || '', values: values });
        });
        return out;
    }

    /**
     * @param {number} ms A moment, in epoch ms.
     * @returns {number} Its day on the phone's calendar, in days since the epoch.
     */
    function localDay(ms) {
        var d = new Date(ms);
        return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
    }

    /**
     * @param {number} ms An all-day event's start or end.
     * @returns {number} The day it names: the date it is midnight UTC of (as the Pebble app sends an
     *   all-day event from Android), else its day on the phone's calendar.
     */
    function dayOf(ms) {
        return ms % DAY_MS === 0 ? ms / DAY_MS : localDay(ms);
    }

    /**
     * @param {CalendarEvent} event An all-day event. @param {number} nowMs Now, in epoch ms.
     * @returns {boolean} Whether today is one of its days: from its start's day to the day before
     *   its end's, its start's alone without an end.
     */
    function onItsDay(event, nowMs) {
        var first = dayOf(event.start);
        var after = event.end === null ? first + 1 : Math.max(dayOf(event.end), first + 1);
        var today = localDay(nowMs);
        return first <= today && today < after;
    }

    /**
     * @param {number} nowMs Now, in epoch ms.
     * @returns {number} The coming midnight on the phone's calendar, in epoch ms.
     */
    function midnightAfter(nowMs) {
        var d = new Date(nowMs);
        d.setHours(24, 0, 0, 0);
        return d.getTime();
    }

    /**
     * @param {number} start When an event starts, after now. @param {string} window Time window's
     *   choice. @param {number} nowMs Now, in epoch ms.
     * @returns {boolean} Whether the slot shows it now: it starts before the window ends.
     */
    function inWindow(start, window, nowMs) {
        if (window === 'any') { return true; }
        if (window === 'today') { return start < midnightAfter(nowMs); }
        return start - nowMs <= Number(window) * MINUTE_MS;
    }

    /**
     * @param {CalendarEvent} event An event that isn't all day. @param {number} nowMs Now, in epoch ms.
     * @returns {boolean} Whether it is on: from its start until its end, for its first minute where
     *   it has none.
     */
    function isOn(event, nowMs) {
        return event.start <= nowMs && nowMs < (event.end === null ? event.start + MINUTE_MS : event.end);
    }

    /**
     * The event the slot shows now, and in which part: before it starts, while it's on, or an
     * all-day event on its day; null for none (the slot stays empty). An event that isn't all day
     * comes first; in order, the first of the list that may show, all day or not.
     * @param {Array<CalendarEvent>} events The events (eventsOf), soonest first.
     * @param {{window: string, whileOn: string, calendars: string, allDay: string}} prefs The rows
     *   (prefsOf).
     * @param {number} nowMs Now, in epoch ms.
     * @param {boolean} [inOrder] Whether in order: for a slot of its own words, which shows the
     *   event the Plugin value slot it moved from showed, the list's first (drawn).
     * @returns {?{event: CalendarEvent, part: string}} part 'before', 'on' or 'allDay'.
     */
    function pick(events, prefs, nowMs, inOrder) {
        var timed = null;
        var allDay = null;
        events.forEach(function (event) {
            if (timed || (inOrder && allDay) || (prefs.calendars && event.calendar !== prefs.calendars)) { return; }
            if (event.allDay) {
                if (!allDay && prefs.allDay === 'show' && onItsDay(event, nowMs)) { allDay = event; }
                return;
            }
            if (isOn(event, nowMs)) {
                if (prefs.whileOn !== 'next') { timed = { event: event, part: 'on' }; }
                return;
            }
            if (event.start > nowMs && inWindow(event.start, prefs.window, nowMs)) {
                timed = { event: event, part: 'before' };
            }
        });
        return timed || (allDay ? { event: allDay, part: 'allDay' } : null);
    }

    /**
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null.
     * @returns {string} The property of an event it shows ('' for none).
     */
    function propertyOf(value) {
        return value && typeof value.path === 'string' ? value.path.split('/')[2] || '' : '';
    }

    /**
     * @param {?Object} value A slot's value. @param {CalendarEvent} event An event.
     * @returns {?Object} The event's reading of the value's property: its start with its end, so
     *   its Time until says "now" until the end (plugin-value-text.js momentMark); null for none.
     */
    function readingFor(value, event) {
        var property = propertyOf(value);
        var reading = Object.prototype.hasOwnProperty.call(event.values, property) ? event.values[property] : null;
        if (!reading) { return null; }
        return property === 'starts_at' && event.end !== null ? Object.assign({}, reading, { endTime: event.end })
            : reading;
    }

    /**
     * @param {Object} slot What a Next event slot shows (app-slots.js slotOf).
     * @returns {number} The place of its first value of an event's name; -1 for none.
     */
    function nameAt(slot) {
        for (var i = 0; i < slot.values.length; i++) {
            if (propertyOf(slot.values[i]) === 'name') { return i; }
        }
        return -1;
    }

    /**
     * @param {string} property An event's property. @param {string} format Its Format
     *   (value-format.js FORMATS).
     * @returns {Object} A value of the next event's property (plugin-value-slots.js SlotValue).
     */
    function eventValue(property, format) {
        return { source: CALENDAR, path: ITEM + '/' + property, position: 1, id: '', name: '', format: format,
            decimals: '', pluginName: '', valueName: '' };
    }

    /**
     * What a slot draws of an event while it's on (While it's on): its name, where the slot shows it,
     * and the time left to the end ("Dentist 12' left") or the end's time ("Dentist to 14:30").
     * @param {Object} slot The slot. @param {CalendarEvent} event The event, which has an end.
     * @param {string} whileOn While it's on's choice: 'left' or 'end'.
     * @returns {{slot: Object, readings: Array<?Object>}}
     */
    function onCard(slot, event, whileOn) {
        var on = ON_TEXT[whileOn];
        var name = nameAt(slot);
        var end = { short: null, time: event.end, number: null, unit: null, state: null, long: null };
        return {
            slot: Object.assign({}, slot, { text: name === -1 ? on.alone : on.named,
                values: name === -1 ? [eventValue('ends_at', on.format)]
                    : [slot.values[name], eventValue('ends_at', on.format)] }),
            readings: name === -1 ? [end] : [readingFor(slot.values[name], event), end]
        };
    }

    /**
     * What a Next event slot draws now (app-slots.js drawnOf): its slot text and values with the
     * event it shows (pick) before it starts; the text While it's on shows while it's on (onCard);
     * an all-day event's name alone; nothing while none is to show: no text and no icon. Where the
     * Calendar isn't read, the slot as it is with no readings ('--'). A slot of its own words (one
     * moved from a Plugin value slot) shows the first event of the list that may show, all day or
     * not (pick in order), and keeps its words while its event is on and for an all-day event, as
     * the Plugin value slot showed them.
     * @param {Object} slot What the slot shows (app-slots.js slotOf).
     * @param {?Object} reading Its list source's reading (plugin-values.js shownFrom: its list), or null.
     * @param {?Object} settings Settings: the rows (prefsOf).
     * @param {number} nowMs Now, in epoch ms.
     * @param {boolean} [own] Whether the slot's text and values are its own (app-slots.js ownWords).
     * @returns {{slot: Object, readings: Array<?Object>}}
     */
    function drawn(slot, reading, settings, nowMs, own) {
        var prefs = prefsOf(settings);
        var got = reading && Array.isArray(reading.list) ? pick(eventsOf(reading.list), prefs, nowMs, own)
            : undefined;
        if (got === undefined) { return { slot: slot, readings: slot.values.map(function () { return null; }) }; }
        if (got === null) {
            return { slot: Object.assign({}, slot, { text: '', look: 'text' }),
                readings: slot.values.map(function () { return NOTHING; }) };
        }
        if (got.part === 'allDay' && !own) {
            return { slot: Object.assign({}, slot, { text: '{1}', values: [eventValue('name', '')] }),
                readings: [got.event.values.name || null] };
        }
        if (got.part === 'on' && !own && got.event.end !== null && ON_TEXT[prefs.whileOn]) {
            return onCard(slot, got.event, prefs.whileOn);
        }
        return { slot: slot, readings: slot.values.map(function (value) { return readingFor(value, got.event); }) };
    }

    /**
     * The event a Next event slot's Show chips show each choice with (app-slots-page.js): the first
     * that isn't all day and is still to start, of the calendar it shows, whatever its time window.
     * @param {?Object} reading The list source's reading, or null.
     * @param {?Object} settings Settings. @param {number} nowMs Now, in epoch ms.
     * @returns {?CalendarEvent} The event; null for none.
     */
    function comingEvent(reading, settings, nowMs) {
        var prefs = prefsOf(settings);
        var events = reading && Array.isArray(reading.list) ? eventsOf(reading.list) : [];
        return events.filter(function (event) {
            return !event.allDay && event.start > nowMs && (!prefs.calendars || event.calendar === prefs.calendars);
        })[0] || null;
    }

    /**
     * @param {Object} slot A slot. @param {CalendarEvent} event An event.
     * @returns {Array<?Object>} The event's reading of each of the slot's values (readingFor).
     */
    function readingsFor(slot, event) {
        return slot.values.map(function (value) { return readingFor(value, event); });
    }

    /**
     * @param {?Object} reading The list source's reading, or null.
     * @returns {string[]} The names of the calendars its events come from, each once, in their order.
     */
    function calendarsOf(reading) {
        var out = [];
        (reading && Array.isArray(reading.list) ? eventsOf(reading.list) : []).forEach(function (event) {
            if (event.calendar && out.indexOf(event.calendar) === -1) { out.push(event.calendar); }
        });
        return out;
    }

    var api = {
        CALENDAR: CALENDAR,
        ITEM: ITEM,
        PROPERTIES: PROPERTIES,
        KEYS: KEYS,
        PARTS: PARTS,
        DEFAULTS: DEFAULTS,
        WINDOWS: WINDOWS,
        WINDOW_DEFAULT: WINDOW_DEFAULT,
        WHILE_ONS: WHILE_ONS,
        WHILE_ON_DEFAULT: WHILE_ON_DEFAULT,
        ALL_DAYS: ALL_DAYS,
        ALL_DAY_DEFAULT: ALL_DAY_DEFAULT,
        prefsOf: prefsOf,
        eventsOf: eventsOf,
        pick: pick,
        drawn: drawn,
        comingEvent: comingEvent,
        readingsFor: readingsFor,
        calendarsOf: calendarsOf
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.NextEvent = api;
    }
})();
