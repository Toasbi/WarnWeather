// src/pkjs/alerts/domain/countdown-plugins.js
//
// The plugins a countdown alert counts down from (docs/adr/0010-countdown-alerts-show-by-the-watch-
// clock.md): one kind for each, in the order Add a plugin countdown lists them. Each kind names
// the plugin (its uuid and the source it reads, from the plugin's own manifest), the times it can
// count down to (Count down to: a timestamp property of the item, the first the default), which of
// the item's entries counts (need: the entry's properties that must hold; the next to come of
// those), how it shows (Show when: While it's active, From before, or In the hours set), how often
// it is checked (Check when), where it starts and what its text starts as (its presets).
//
//   show     'active': for as long as the entry is there (a timer, a focus); 'before': from
//            `lead` minutes before the time; 'hours': as 'before', only in the hours its
//            schedule sets (a train: there is always a next one).
//   end      The property the time's span ends at (a calendar event's end), for While it's on.
//   paused   An entry that is paused: the property that says so and its value, and the time left
//            then (`left`, in `unit`: 's' or 'min'), which stands still.
//   check    Check when's mode and interval to start on (seconds), and the fastest the plugin's
//            own refresh allows (its manifest's suggestedRefreshIntervalSec).
//   live     The Pebble app's own plugin, which pushes its changes (plugin-reader.js watch): no
//            Check when.
//   updates  Its dialog has Updates, where you choose when your phone checks its plugin (Check
//            when) and see what it was last heard with. Not the timers', which always check by
//            themselves (Automatic, as `check` starts), nor Calendar's, which is always up to date
//            (`live`): the canvas, v60. Every other kind has it, which it doesn't set.
//   permission
//            The permission the Pebble app asks the user for when its source is read, until they
//            answer, as this app declares it (package.template.json usesPermissions: Calendar's);
//            null for none, which a kind that needs none doesn't set. The settings page has such a
//            plugin read while it is open (countdown-page-read.js), so the Pebble app asks there as
//            the user enables the countdown, not with a notification later.
//   flick    Whether it is a big alert, whose text takes a lot of room (an event's name, a
//            train's destination, a parcel's sender): on the Pebble Time 2, its After a flick
//            row lets a flick shrink it to its icon, and two flicks in a row dismiss it until the
//            next one (docs/adr/0012-big-alerts-answer-a-flick.md). Not the timers, nor Tide and
//            UK Grid, whose texts name nothing. Set where it is one; the others don't set it.
//   starts   The countdown a new install starts with: the Pebble app's own Calendar alone (the
//            owner, 2026-12-04: "By default only the Pebble calendar is enabled"). The others wait
//            under Add a plugin countdown until the user adds them.
//   showIn   The slots it starts in: a bar and its slots in order (0 left, 1 middle, 2 right).
//   icon     The icon its text card starts on, an Icon row's choice (plugin-values.js ICON_FORMS;
//            countdown-settings.js presetSlot), which its row on the Alerts tab shows too. An icon
//            that turns follows the countdown, whichever the card holds: on while it runs, off
//            while it is paused (countdown-entries.js). The Timer starts on the Stopwatch, whose off
//            form is the paused stopwatch.
//   presets  Its text card's presets (the Values card), each a slot text and its values (a
//            property, its Format, value-format.js FORMATS, and its item where it is not the
//            kind's), the first the default. A countdown reads one item, its Count down to's, so
//            a value of another item shows -- (propertyOf); the page offers the values of the item
//            read. A preset whose words name a time it counts down to (High water, take-off) names
//            its Count down to choice (`to`), which picking it sets; the others count down to
//            whatever Count down to holds.
//
// Pure. ES5; dual context: the settings page loads it too (window.CountdownPlugins).
(function () {
    var MINUTE_S = 60;

    /** The Pebble app's own Calendar (plugin-values.js BUILT_IN). */
    var OWN_CALENDAR = '00000000-0000-0000-0001-000000000004';

    /** Count down to's choices of an event that starts and ends. */
    var EVENT_TO = [{ id: 'starts_at', name: 'Next event starts' }];

    /** An all-day event is stamped at midnight UTC, so it never counts (the survey). */
    var NO_ALL_DAY = [{ property: 'all_day', not: [true] }];

    /** A calendar's presets: the name and the time left, the name and the start, the time left. */
    var EVENT_PRESETS = [
        { name: 'Name and time left', text: '{1} {2}', values: [['name', ''], ['starts_at', 'until']] },
        { name: 'Name and start time', text: '{1} {2}', values: [['name', ''], ['starts_at', 'hm']] },
        { name: 'Time left', text: '{1}', values: [['starts_at', 'until']] }
    ];

    /** The Watch bar's left slot and then its middle; its middle and then its left. */
    var LEFT_FIRST = [{ bar: 'top', slots: [0, 1] }];
    var MIDDLE_FIRST = [{ bar: 'top', slots: [1, 0] }];
    /**
     * Calendar's: the Watch bar's middle, its left and then its right (the owner, 2026-12-06: the
     * right slot as its third place). It takes the right while other countdowns hold the middle
     * and the left, and a long event name can take the room of both edges before it shortens.
     */
    var MIDDLE_LEFT_RIGHT = [{ bar: 'top', slots: [1, 0, 2] }];

    /**
     * The kinds, in Add a plugin countdown's order (and the default list's: countdown-settings.js).
     * Calendar Enhanced's is out until a later release (the owner, 2026-12-04): a stored list or
     * setting that names it reads as if it weren't there (kindOf).
     * @type {Array<Object>}
     */
    var KINDS = [
        {
            id: 'timer', name: 'Timer', group: 'Timers', plugin: '50e9ef12-a5ab-4369-a3b5-3447bfba5151',
            category: 'activity', item: 'session', to: [{ id: 'deadline', name: 'Timer ends' }],
            need: [{ property: 'state', is: ['active', 'paused'] }],
            paused: { property: 'state', is: 'paused', left: 'duration', unit: 's' },
            show: 'active', lead: null, end: null,
            check: { mode: 'auto', every: 30, fastest: 30 }, live: false, starts: false, showIn: LEFT_FIRST,
            icon: 'timer', updates: false,
            presets: [
                { name: 'Time left', text: '{1}', values: [['deadline', 'until']] },
                { name: 'End time', text: '{1}', values: [['deadline', 'hm']] },
                { name: 'Time left and end time', text: '{1} {2}', values: [['deadline', 'until'], ['deadline', 'hm']] }
            ]
        },
        {
            id: 'pomodoro', name: 'Pomodoro', group: 'Timers', plugin: 'f4a2c8e6-3b7d-4e9f-a1c5-8d6e2f0b4a7c',
            category: 'focus', item: 'pomodoro', to: [{ id: 'ends_at', name: 'Focus or break ends' }],
            need: [], paused: { property: 'paused', is: true, left: 'remaining', unit: 'min' },
            show: 'active', lead: null, end: null,
            check: { mode: 'auto', every: 60, fastest: 60 }, live: false, starts: false, showIn: LEFT_FIRST,
            icon: 'pomodoro', updates: false,
            presets: [
                { name: 'Phase and time left', text: '{1} {2}', values: [['phase', ''], ['ends_at', 'until']] },
                { name: 'Time left', text: '{1}', values: [['ends_at', 'until']] },
                { name: 'End time', text: '{1}', values: [['ends_at', 'hm']] }
            ]
        },
        {
            id: 'calendar', name: 'Calendar', group: 'Events', plugin: OWN_CALENDAR,
            category: 'calendar', item: 'event', to: EVENT_TO, need: NO_ALL_DAY, paused: null,
            show: 'before', lead: 30, end: 'ends_at',
            check: null, live: true, starts: true, showIn: MIDDLE_LEFT_RIGHT, icon: 'calendar',
            updates: false, permission: 'Calendar', flick: true, presets: EVENT_PRESETS
        },
        {
            id: 'countdowns', name: 'Countdowns', group: 'Events', plugin: 'f12931ba-f160-4367-9753-89d9361ce564',
            category: 'calendar', item: 'countdown', to: [{ id: 'date', name: 'The date you set' }],
            need: [], paused: null, show: 'before', lead: 60, end: null,
            check: { mode: 'always', every: 900, fastest: 900 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'flag', flick: true,
            presets: [
                { name: 'Name and time left', text: '{1} {2}', values: [['name', ''], ['date', 'until']] },
                { name: 'Time left', text: '{1}', values: [['date', 'until']] }
            ]
        },
        {
            id: 'flights', name: 'Flights', group: 'Travel', plugin: 'd4e5f6a7-8b9c-0d1e-2f3a-4b5c6d7e8f90',
            category: 'travel', item: 'flight',
            to: [{ id: 'departs_at', name: 'Take-off' }, { id: 'arrives_at', name: 'Landing' }],
            need: [{ property: 'status', notLike: 'cancel' }], paused: null, show: 'before', lead: 180, end: null,
            check: { mode: 'auto', every: 900, fastest: 300 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'plane', flick: true,
            presets: [
                { name: 'Flight and time left', text: '{1} {2}', values: [['name', ''], ['departs_at', 'until']] },
                { name: 'Flight and take-off time', text: '{1} {2}', values: [['name', ''], ['departs_at', 'hm']],
                    to: 'departs_at' },
                { name: 'Flight and delay', text: '{1} +{2}', values: [['name', ''], ['delay', '']] },
                { name: 'Gate and time left', text: '{1} {2}', values: [['gate', ''], ['departs_at', 'until']] }
            ]
        },
        {
            id: 'swissTrains', name: 'Swiss Trains', group: 'Travel', plugin: '2b1934b4-1eb9-4966-8b8f-9497f09a8916',
            category: 'travel', item: 'train', to: [{ id: 'departs_at', name: 'Next train leaves' }],
            need: [], paused: null, show: 'hours', lead: 30, end: null,
            check: { mode: 'schedule', every: 300, fastest: 180 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'train', flick: true,
            presets: [
                { name: 'Destination and time left', text: '{1} {2}', values: [['destination', ''], ['departs_at', 'until']] },
                { name: 'Destination and departure', text: '{1} {2}', values: [['destination', ''], ['departs_at', 'hm']] },
                { name: 'Time left', text: '{1}', values: [['departs_at', 'until']] }
            ]
        },
        {
            id: 'stroyCommute', name: 'StroyCommute', group: 'Travel', plugin: '1536ae22-1710-418b-9ddb-e43eda1842aa',
            category: 'transit', item: 'departure', to: [{ id: 'next_time', name: 'Next one leaves' }],
            need: [], paused: null, show: 'hours', lead: 20, end: null,
            check: { mode: 'schedule', every: 300, fastest: 120 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'train', flick: true,
            presets: [
                { name: 'Line and time left', text: '{1} {2}', values: [['line', ''], ['next_time', 'until']] },
                { name: 'Line and departure', text: '{1} {2}', values: [['line', ''], ['next_time', 'hm']] },
                { name: 'Time left', text: '{1}', values: [['next_time', 'until']] }
            ]
        },
        {
            id: 'laLiga', name: 'La Liga Scores', group: 'Sport', plugin: '1c44f1a7-7f1a-4aee-abcc-160d0b8dc385',
            category: 'sports', item: 'match', to: [{ id: 'kickoff', name: 'Next kick-off' }],
            need: [{ property: 'status', is: ['NEXT'] }], paused: null, show: 'before', lead: 60, end: null,
            check: { mode: 'auto', every: 900, fastest: 120 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'ball', flick: true,
            presets: [
                { name: 'Match and time left', text: '{1} {2}', values: [['name', ''], ['kickoff', 'until']] },
                { name: 'Match and kick-off time', text: '{1} {2}', values: [['name', ''], ['kickoff', 'hm']] }
            ]
        },
        {
            id: 'tide', name: 'Tide', group: 'Other', plugin: 'a3b7c9d1-4e5f-6a8b-9c0d-1e2f3a4b5c6d',
            category: 'tide', item: 'spot',
            to: [{ id: 'next_high', name: 'High water' }, { id: 'next_low', name: 'Low water' }],
            need: [], paused: null, show: 'before', lead: 60, end: null,
            check: { mode: 'always', every: 900, fastest: 300 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'tide',
            presets: [
                { name: 'High water and time left', text: 'High {1}', values: [['next_high', 'until']], to: 'next_high' },
                { name: 'Low water and time left', text: 'Low {1}', values: [['next_low', 'until']], to: 'next_low' },
                { name: 'Time left', text: '{1}', values: [['next_high', 'until']] }
            ]
        },
        {
            id: 'ukGrid', name: 'UK Grid', group: 'Other', plugin: 'a9fcc50b-93ed-491e-a8ed-adddd66e84d0',
            category: 'home', item: 'tariff',
            to: [{ id: 'cheapest_time', name: 'Cheapest half-hour' },
                { id: 'greenest_time', item: 'grid', name: 'Greenest half-hour' }],
            need: [], paused: null, show: 'before', lead: 60, end: null,
            check: { mode: 'auto', every: 1800, fastest: 1800 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'plug',
            presets: [
                { name: 'Cheapest and time left', text: 'Cheap {1}', values: [['cheapest_time', 'until']],
                    to: 'cheapest_time' },
                { name: 'Greenest and time left', text: 'Green {1}', values: [['greenest_time', 'until', 'grid']],
                    to: 'greenest_time' },
                { name: 'Time left', text: '{1}', values: [['cheapest_time', 'until']] }
            ]
        },
        {
            id: 'inpostor', name: 'Inpostor', group: 'Other', plugin: '4078952d-77a4-4479-bdbc-7ee2783d5526',
            category: 'parcels', item: 'parcel', to: [{ id: 'expires', name: 'Collect by' }],
            need: [{ property: 'ready', is: [true] }], paused: null, show: 'before', lead: 180, end: null,
            check: { mode: 'auto', every: 900, fastest: 900 }, live: false, starts: false, showIn: MIDDLE_FIRST,
            icon: 'parcel', flick: true,
            presets: [
                { name: 'Parcel and time left', text: 'Parcel {1}', values: [['expires', 'until']] },
                { name: 'Sender and time left', text: '{1} {2}', values: [['sender', ''], ['expires', 'until']] }
            ]
        }
    ];

    // Each kind's Updates, permission and flick, where it sets none: Updates, no permission, and
    // no big alert. The kinds by id, and by their plugin's uuid (each a plugin of its own, in lower
    // case).
    var BY_ID = {};
    var BY_PLUGIN = {};
    KINDS.forEach(function (kind) {
        if (kind.updates === undefined) { kind.updates = true; }
        if (kind.permission === undefined) { kind.permission = null; }
        if (kind.flick === undefined) { kind.flick = false; }
        BY_ID[kind.id] = kind;
        BY_PLUGIN[kind.plugin] = kind;
    });

    /** The longest a countdown shows before its time (Show when), and the longest a check waits. */
    var LEAD_MAX = 24 * 60;
    var EVERY_MAX = 6 * 60 * MINUTE_S;

    /** Check when's modes. */
    var CHECKS = ['auto', 'schedule', 'always'];

    /** While it's on (a kind with an end): Time left, End time, Hide. */
    var WHILE_ON = ['left', 'end', 'hide'];

    /**
     * @param {*} id A kind's id.
     * @returns {?Object} The kind, or null for none of the catalog's.
     */
    function kindOf(id) {
        return typeof id === 'string' && Object.prototype.hasOwnProperty.call(BY_ID, id) ? BY_ID[id] : null;
    }

    /**
     * @param {*} uuid A plugin's uuid, in either case.
     * @returns {?Object} The kind that counts down from it, or null for a plugin no kind reads.
     */
    function kindOfPlugin(uuid) {
        var low = typeof uuid === 'string' ? uuid.toLowerCase() : '';
        return Object.prototype.hasOwnProperty.call(BY_PLUGIN, low) ? BY_PLUGIN[low] : null;
    }

    /**
     * @param {Object} kind A kind. @param {*} id A Count down to choice's id.
     * @returns {?Object} The choice ({id, item, name}), or null for none of the kind's.
     */
    function toOf(kind, id) {
        for (var i = 0; i < kind.to.length; i++) {
            if (kind.to[i].id === id) { return kind.to[i]; }
        }
        return null;
    }

    /**
     * @param {Object} kind A kind. @param {Object} to One of its Count down to choices.
     * @returns {string} The item the choice is read from: its own, else the kind's.
     */
    function itemOf(kind, to) {
        return to.item || kind.item;
    }

    /**
     * @param {{kind: Object, to: Object}} countdown A countdown (countdown-settings.js Countdown):
     *   its kind and its Count down to.
     * @param {?Object} value One of its text card's values (plugin-value-slots.js SlotValue), or null.
     * @returns {?string} The property of its item the value reads; null for one of another plugin or
     *   item, which shows --, and for a name every Object has (__proto__, toString), under which no
     *   reading is asked for or kept.
     */
    function propertyOf(countdown, value) {
        var kind = countdown.kind;
        var prefix = kind.category + '/' + itemOf(kind, countdown.to) + '/';
        var property = value && value.source === kind.plugin && value.path.indexOf(prefix) === 0
            ? value.path.slice(prefix.length) : '';
        return property && property.indexOf('/') === -1 && !(property in Object.prototype) ? property : null;
    }

    /**
     * @param {Object} kind A kind.
     * @returns {number} The fastest it may be checked, in seconds: its plugin's own refresh, or a
     *   minute for one the Pebble app pushes.
     */
    function fastestOf(kind) {
        return kind.check ? kind.check.fastest : MINUTE_S;
    }

    /**
     * @returns {string[]} The ids of the kinds a new install starts with (starts), in order.
     */
    function startingIds() {
        return KINDS.filter(function (kind) { return kind.starts; }).map(function (kind) { return kind.id; });
    }

    var api = {
        OWN_CALENDAR: OWN_CALENDAR,
        KINDS: KINDS,
        LEAD_MAX: LEAD_MAX,
        EVERY_MAX: EVERY_MAX,
        CHECKS: CHECKS,
        WHILE_ON: WHILE_ON,
        kindOf: kindOf,
        kindOfPlugin: kindOfPlugin,
        toOf: toOf,
        itemOf: itemOf,
        propertyOf: propertyOf,
        fastestOf: fastestOf,
        startingIds: startingIds
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.CountdownPlugins = api;
    }
})();
