// src/pkjs/page/alerts/countdown-page.js — ES5, WebView. The Alerts tab's Countdowns on the
// settings page (countdown-schema.js; docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md):
// the card's rows (what each countdown shows when and where), Add a plugin countdown's list,
// and the dialog each countdown opens for itself, naming its setting to these resolvers, blocks
// and actions (args.key: 'countdownTimer').
//
// A countdown keeps its fields packed in its one setting (countdown-settings.js formatFields).
// The dialog's rows that the engine draws (Replace slot text, Show when, While it's on, After a
// flick, Check when, the interval, the time ranges' pickers) are page-only mirrors of them:
// every render fills them from the packed fields (syncMirrors), and each one's change packs the
// countdown again (fieldPicked). The rest the dialog's blocks draw from the packed fields
// themselves, each tap an action: Disable, Show in (the bars and their slots, numbered in the
// order ticked), On a schedule's days and time ranges. A field left at its default is stored as
// nothing, and so is the list of the countdowns kept while it is the one a new install starts
// with.
//
// The words are written here once for every countdown: what each kind shows (SHOWS, the canvas's
// words for Add a plugin countdown), each dialog's intro (INTROS) and its hints, verb first.
//
// Its Values card: the kind's presets, a radio button each (presetsBlock), then under More
// options Count down to, the text card, Show seconds and Bold. The text card is the Plugin value
// page's (plugin-value-page.js addOwner: CARD_OWNER), kept in the Plugin value parts of the
// countdown's setting, each not set its kind's first preset's (countdown-settings.js
// storedPreset). A preset takes the card's text and values, keeping its Look and icon; one of
// another item counts down to that item's first time. Another time to count down to takes the
// card along (retarget).
//
// A countdown's last reading: the value its plugin was last heard with on the phone, handed over
// as the page opens (userData.countdownValues) or brought by the page's own read (askRead), the
// newer of the two, read at call time (heardOf), and of it the entry the countdown shows now or
// next (entryNow). Its readings are what the text card's values show, what each preset shows
// beside its name (presetShown), and the read line under Updates' head says what comes next and
// when the phone heard it, while the value is of what the countdown reads now (readLine,
// sameRead). The window the entry shows in, the reading of each value and the card the watch
// draws are countdown-text.js's (endOf, readingIn, cardOf), as the watch's entries have them:
// while the entry is an event that's on, the presets and the text card's line of what the watch
// shows read as the watch draws it, While it's on's card in their place (drawnFor; CARD_OWNER
// shownOf).
//
// A countdown whose source the Pebble app asks a permission for (countdown-plugins.js permission:
// its Calendar's) has its plugin read over the page's line while its dialog is open and it is
// enabled with a slot ticked (askRead): the Pebble app asks for the permission under the page, as
// the user enables it, and the read is the countdown's last reading. Where its lane on the phone
// waits for the Pebble app to ask the user (userData.countdownWaits), the page has it read as it
// opens, on any tab, so a countdown enabled from the start gets its OK the first time the
// settings open. Where the user refused it, the dialog says where to allow it, with no read
// (readFailed); a read that answered too late is asked again at a later render. The warnings list
// (page/notices/warnings-panel.js) reads what the page knows of the permission (permissionNow),
// and its Allow now has the plugin read again (allowNow).
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings page
// (scripts/build-config-page.js APP_FILES, after countdown-settings.js, countdown-text.js,
// value-format.js, plugin-values.js, plugin-value-text.js, on-demand.js, screens.js,
// value-cards.js, phone-messages.js, plugin-value-page.js and alerts-page.js, which it binds while its body runs;
// window.CountdownPage). INJECTED_USERDATA is the page's global, set before the scripts run (Node
// tests set global.INJECTED_USERDATA).
/* global INJECTED_USERDATA */
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var plugins = node ? require('../../alerts/domain/countdown-plugins.js') : window.CountdownPlugins;
    var checks = node ? require('../../alerts/domain/countdown-checks.js') : window.CountdownChecks;
    var settings = node ? require('../../alerts/domain/countdown-settings.js') : window.CountdownSettings;
    var onDemand = node ? require('../../status-bars/domain/on-demand.js') : window.OnDemand;
    var screens = node ? require('../../layout/domain/screens.js') : window.Screens;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var catalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var pluginSlots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;
    var countdownText = node ? require('../../alerts/domain/countdown-text.js') : window.CountdownText;
    var valueFormat = node ? require('../../status-bars/domain/value-format.js') : window.ValueFormat;
    var pluginText = node ? require('../../status-bars/domain/plugin-value-text.js') : window.PluginValueText;
    var valueCards = node ? require('../status-bars/value-cards.js') : window.ValueCards;
    var pluginValuePage = node ? require('../status-bars/plugin-value-page.js') : window.PluginValuePage;
    var phoneMessages = node ? require('../settings/phone-messages.js') : window.PhoneMessages;

    var KINDS = plugins.KINDS;
    var keyOf = settings.keyOf;
    var DIALOG = 'countdown';
    var ADD_KEY = 'countdownAddKind';
    var HOURS_MAX = settings.HOURS_MAX;
    var DAY_MIN = 24 * 60;
    var DAY_MS = DAY_MIN * 60 * 1000;

    /** The kinds by their setting ('countdownTimer'). */
    var BY_KEY = {};
    KINDS.forEach(function (kind) { BY_KEY[keyOf(kind.id)] = kind; });

    /** Add a plugin countdown's groups, in the catalog's order. */
    var GROUPS = KINDS.reduce(function (out, kind) {
        if (out.indexOf(kind.group) === -1) { out.push(kind.group); }
        return out;
    }, []);

    // What each kind shows, verb first (the canvas's words): its line in Add a plugin countdown,
    // with what the watch shows of it (SAMPLES).
    var SHOWS = {
        timer: 'Shows the time left on your timer',
        pomodoro: 'Shows the time left in your focus or break',
        calendar: 'Shows your next event and the time until it starts or ends',
        countdowns: 'Counts down to a date and time you set in the Countdowns app',
        flights: 'Shows when your flight takes off or lands, and any delay',
        swissTrains: 'Shows Swiss train departures and delays',
        stroyCommute: 'Shows the next Paris metro, RER, or tram',
        laLiga: 'Shows the next La Liga kick-off',
        tide: 'Shows the next high or low water, estimated',
        ukGrid: 'Shows the cheapest or greenest half-hour of electricity',
        inpostor: 'Shows the last hours to collect a parcel from its locker'
    };
    var SAMPLES = {
        timer: '24\'', pomodoro: 'Focus 12\'', calendar: 'Dentist 25\'', countdowns: 'Party 2h10\'',
        flights: 'LX318 1h40\'', swissTrains: 'Bern 12\'', stroyCommute: 'M4 3\'', laLiga: 'BAR-RMA 45\'',
        tide: 'High 1h20\'', ukGrid: 'Cheap 35\'', inpostor: 'Parcel 2h05\''
    };

    // Each dialog's intro: what it shows, where and when.
    var INTROS = {
        timer: 'Shows the time left on your timer in a status bar while it’s active.',
        pomodoro: 'Shows the time left in your focus or break in a status bar while one is active.',
        calendar: 'Shows your next event and the time until it starts, in a status bar, from a time you set. '
            + 'While it’s on, the time until it ends.',
        countdowns: 'Shows the time until a date you set in the Countdowns app, in a status bar, from a time you set.',
        flights: 'Shows the time until your flight takes off or lands, in a status bar, from a time you set.',
        swissTrains: 'Shows the time until your next train leaves, in a status bar, in the hours you set.',
        stroyCommute: 'Shows the time until your next metro, RER, or tram leaves, in a status bar, in the hours '
            + 'you set.',
        laLiga: 'Shows the time until the next La Liga kick-off, in a status bar, from a time you set.',
        tide: 'Shows the time until the next high or low water, in a status bar, from a time you set. Tide '
            + 'estimates the times.',
        ukGrid: 'Shows the time until the cheapest or greenest half-hour of electricity, in a status bar, from a '
            + 'time you set.',
        inpostor: 'Shows the time left to collect a parcel from its locker, in a status bar, from a time you set.'
    };

    // Show when's hint, by kind, or by kind and Count down to ('flights.arrives_at').
    var SHOW_WHEN = {
        timer: 'While it’s active: until the timer ends or you stop it. A paused timer stays, and its time stands '
            + 'still.',
        pomodoro: 'While it’s active: until the focus or the break ends, or you stop it. A paused one stays, and its '
            + 'time stands still.',
        calendar: 'Before your next event starts. All-day events don’t count.',
        countdowns: 'It goes at the date and time you set.',
        'flights.departs_at': 'It goes when the plane takes off. After a delay, it counts to the new take-off time.',
        'flights.arrives_at': 'It goes when the plane lands. After a delay, it counts to the new landing time.',
        swissTrains: 'There’s always a next train, so it shows only in the hours below.',
        stroyCommute: 'There’s always a next one, so it shows only in the hours below.',
        laLiga: 'It goes at kick-off.',
        'tide.next_high': 'It goes at high water.',
        'tide.next_low': 'It goes at low water.',
        'ukGrid.cheapest_time': 'It goes when the cheapest half-hour starts.',
        'ukGrid.greenest_time': 'It goes when the greenest half-hour starts.',
        inpostor: 'It goes when the time to collect the parcel runs out.'
    };

    // What the row's summary says a countdown shows before ('From 30 min before take-off'), and
    // what is active while a timer's shows.
    var BEFORE = {
        calendar: 'your next event', countdowns: 'the date you set',
        'flights.departs_at': 'take-off', 'flights.arrives_at': 'landing', laLiga: 'kick-off',
        'tide.next_high': 'high water', 'tide.next_low': 'low water',
        'ukGrid.cheapest_time': 'the cheapest half-hour', 'ukGrid.greenest_time': 'the greenest half-hour',
        inpostor: 'the collection deadline'
    };
    var ACTIVE = { timer: 'a timer', pomodoro: 'a focus or a break' };

    // What a check while it shows catches, for Automatic's interval.
    var CATCHES = { flights: 'Catches a delay or a new gate.' };

    // Updates: the plugins whose check reads only what they keep on the phone (the survey,
    // warnweathertools settings-mockups/notes/countdown-sources.md), what a check of the others
    // does where the survey says, and the strip's last label, by the time counted down to.
    var CHEAP = { countdowns: true, laLiga: true, tide: true };
    var DOES = {
        flights: 'At each check, Flights asks its server.',
        swissTrains: 'At each check, Swiss Trains finds your position and asks its server.',
        stroyCommute: 'At each check, StroyCommute asks its server. Its app and its plugin can make 1,000 '
            + 'requests a day between them.',
        laLiga: 'At each check, La Liga Scores reads the matches its app saved last.'
    };
    var STRIP_ENDS = {
        departs_at: 'Take-off', arrives_at: 'Landing', date: 'Your date', kickoff: 'Kick-off',
        next_high: 'High water', next_low: 'Low water', cheapest_time: 'Cheapest', greenest_time: 'Greenest',
        expires: 'Deadline'
    };
    // The time the strip counts down to, as minutes of the day: 18:00.
    var STRIP_AT = 18 * 60;
    var WATCH_COUNTS = 'Your watch counts the minutes down itself.';

    // The card's last line, and Show in's note.
    var FOOT = 'Countdowns come from plugins on your phone. Each one shows the time left until something its '
        + 'plugin tracks, like a timer ending or your next train.';
    var SHOW_IN_NOTE = 'Select the slots in the order it should use them. It shows in the first and spreads into '
        + 'the next when its text needs more room. With all 3 selected, it can fill the bar. With none selected, '
        + 'it shows nowhere and WarnWeather stops checking its app.';
    var OFF_HINT = 'Its slots and settings stay as they are. WarnWeather doesn’t check its app while it’s disabled.';
    // What the dialog says under Values' head where the user refused the permission the Pebble app
    // asks for to read the countdown's source (countdown-plugins.js permission), by that permission:
    // where to allow it, as the Pebble app labels it (the shield in the top bar of its App Settings
    // screen, which holds this page, and the permission's row there).
    var REFUSED = { Calendar: 'WarnWeather doesn’t have permission to read your calendar. To allow it, tap '
        + 'Permissions (the shield icon) at the top of the screen, select Allow next to Read your calendar, and '
        + 'then tap Save.' };
    // The page's read's failure (countdown-page-read.js) after which the dialog says so (REFUSED), and
    // the failures after which a later render may ask again: the phone side's answer came too late.
    var REFUSED_CODE = 'PERMISSION_DENIED';
    var ASK_AGAIN = { NO_ANSWER: true, TIMEOUT: true };
    var NOT_PLACED = 'Not in any status bar';
    var PLACE = 'in the slot’s place';

    // While it's on's choices, and the hint each shows.
    var WHILE_ONS = [['Time left', 'left'], ['End time', 'end'], ['Hide', 'hide']];
    var WHILE_ON_HINTS = {
        left: 'Shows the time until it ends, like <b>Dentist 12\' left</b>.',
        end: 'Shows when it ends, like <b>Dentist to 14:30</b>.',
        hide: 'It goes when the event starts.'
    };

    // Count down to's hint: which entries it skips, by kind.
    var TO_NOTES = {
        calendar: 'Skips all-day events.',
        flights: 'Skips cancelled flights.',
        inpostor: 'Counts only parcels that are ready to collect.'
    };

    // Show seconds' hint for each choice, and Bold's for Always.
    var SECONDS_HINTS = {
        never: 'Counts down in minutes only, like <b>25\'</b>.',
        lastMinute: 'Only the last minute counts down in seconds, like <b>42s</b>. Your watch wakes every second '
            + 'only then.',
        always: 'Counts down in seconds the whole time it shows, like <b>24\'30s</b>. Your watch wakes every '
            + 'second while it shows, which uses more battery.'
    };
    var BOLD_HINT = 'The alert text shows in bold.';
    // After a flick's Icon, greyed out while the text card draws no icon to shrink to (flickHint).
    var FLICK_NO_ICON_HINT = 'To shrink it to its icon, set Look to Icon + text.';
    var SECONDS_CHOICES = Object.keys(settings.SECONDS).map(function (code) { return settings.SECONDS[code]; });

    // The text card's words (plugin-value-page.js CardWords), the name of the value of the time it
    // counts down to as Time until, and what each kind's values are of, for a value's screen
    // (cardFoot).
    var CARD_WORDS = {
        label: 'Alert text',
        help: 'To insert a value at the cursor, tap Add value. To change a value\'s format, tap it above or in '
            + 'the alert text. In a narrow slot, the watch shortens a long name so that the time fits.',
        fullValues: 'An alert can show up to 4 values. To add another, remove one.',
        fullText: 'The alert text has no room for another value. To add one, shorten the text.',
        fullRoom: 'There isn\'t enough space left in the alert text. To make space, remove a value.',
        shown: 'Already in the alert text'
    };
    // How an icon that turns shows on a countdown's card, which follows the countdown, not a value
    // (countdown-entries.js): the Icon row's hint and the note under such icons in its list
    // (CardWords turns, iconsTurn). Off while it is paused, for a kind that can be (one with a
    // paused rule: Timer, Pomodoro), and always on for the others.
    var TURNS_WORDS = {
        pauses: { turns: 'The icon shows as off while the countdown is paused.',
            iconsTurn: 'These icons show as off while the countdown is paused.' },
        runs: { turns: 'This countdown can\'t be paused, so the icon always shows as on.',
            iconsTurn: 'This countdown can\'t be paused, so these icons always show as on.' }
    };
    var TIME_LEFT = 'Time left';
    var ENTRIES = {
        timer: 'timer', pomodoro: 'focus or break', calendar: 'event', countdowns: 'date', flights: 'flight',
        swissTrains: 'train', stroyCommute: 'departure', laLiga: 'match', tide: 'tide', ukGrid: 'half-hour',
        inpostor: 'parcel'
    };

    // Show when's choices (minutes before), and the intervals offered, from a kind's fastest.
    var LEADS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 720, 1440];
    var EVERIES = [30, 60, 120, 180, 300, 600, 900, 1800, 3600, 7200, 10800, 21600];

    // A time range's times, every 15 minutes.
    var TIME_STEP = 15;

    var SLOT_NAMES = ['left', 'middle', 'right'];
    var SLOT_LABELS = ['Left', 'Middle', 'Right'];
    var ORDINALS = ['first', 'second', 'third'];
    var DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    var ACTS = {
        off: 'countdownOff', tick: 'countdownTick', day: 'countdownDay', addRange: 'countdownHoursAdd',
        removeRange: 'countdownHoursRemove', remove: 'countdownRemove', preset: 'countdownPreset'
    };

    /**
     * @param {*} key A countdown's setting.
     * @returns {?Object} Its kind (countdown-plugins.js), or null for none.
     */
    function kindByKey(key) {
        return typeof key === 'string' && Object.prototype.hasOwnProperty.call(BY_KEY, key) ? BY_KEY[key] : null;
    }

    /**
     * @param {Object} S Settings. @param {*} key A countdown's setting.
     * @returns {?Object} The countdown as the settings keep it (countdown-settings.js countdownOf).
     */
    function countdownAt(S, key) {
        var kind = kindByKey(key);
        return kind ? settings.countdownOf(S, kind.id) : null;
    }

    /**
     * Pack a countdown into its setting: nothing while every field is its default.
     * @param {Object} S Settings (written). @param {Object} countdown The countdown.
     * @returns {void}
     */
    function store(S, countdown) {
        S[keyOf(countdown.kind.id)] = settings.formatFields(countdown) || undefined;
    }

    /**
     * Keep these countdowns, in the catalog's order: nothing stored while they are the ones a new
     * install starts with.
     * @param {Object} S Settings (written). @param {string[]} ids Kinds' ids.
     * @returns {void}
     */
    function storeList(S, ids) {
        var list = settings.formatList(ids);
        S[settings.LIST_KEY] = list === null ? undefined : list;
    }

    /**
     * @param {Object} countdown A countdown. @param {Object} table Words by kind, or by kind and
     *   Count down to ('flights.arrives_at').
     * @returns {string} Its words in the table ('' for none).
     */
    function wordsOf(countdown, table) {
        var id = countdown.kind.id;
        var both = id + '.' + countdown.to.id;
        return Object.prototype.hasOwnProperty.call(table, both) ? table[both]
            : Object.prototype.hasOwnProperty.call(table, id) ? table[id] : '';
    }

    /**
     * @param {number} minutes A span in minutes.
     * @returns {string} It in words: '30 min', '3 h', '1 h 30 min'.
     */
    function spanText(minutes) {
        var h = Math.floor(minutes / 60);
        var m = minutes % 60;
        if (!h) { return m + ' min'; }
        return h + ' h' + (m ? ' ' + m + ' min' : '');
    }

    /**
     * @param {number} seconds An interval.
     * @returns {string} 'Every 30 s', 'Every minute', 'Every 15 min', 'Every hour', 'Every 6 h'.
     */
    function everyText(seconds) {
        if (seconds % 60) { return 'Every ' + seconds + ' s'; }
        if (seconds === 60) { return 'Every minute'; }
        if (seconds < 3600 || seconds % 3600) { return 'Every ' + seconds / 60 + ' min'; }
        return seconds === 3600 ? 'Every hour' : 'Every ' + seconds / 3600 + ' h';
    }

    /**
     * @param {number} minutes Minutes of the day, 0 to DAY_MIN.
     * @returns {string} 'HH:MM'.
     */
    function clockText(minutes) {
        var h = Math.floor(minutes / 60);
        var m = minutes % 60;
        return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    }

    /**
     * @param {number[]} list Numbers in order. @param {number} value One to keep among them.
     * @returns {number[]} The list with the value in its place (a copy).
     */
    function withValue(list, value) {
        var out = list.slice();
        if (out.indexOf(value) === -1) { out.push(value); }
        return out.sort(function (a, b) { return a - b; });
    }

    /**
     * Where a countdown can show: its bars that the watch draws (on-demand.js barExists), each
     * with a slot ticked.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} countdown It.
     * @returns {Array<{bar: string, slots: number[]}>} Those bars, in its order.
     */
    function placedIn(S, env, countdown) {
        return countdown.showIn.filter(function (one) {
            return one.slots.length > 0 && onDemand.barExists(S, one.bar, env);
        });
    }

    /**
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} countdown It.
     * @returns {boolean} Whether it shows anywhere: enabled, in a slot of a bar the watch draws.
     */
    function shows(S, env, countdown) {
        return !countdown.off && placedIn(S, env, countdown).length > 0;
    }

    /**
     * When a countdown shows, for its row: 'While a timer is active', 'From 30 min before your next
     * event until it ends', 'In the hours you set'.
     * @param {Object} countdown A countdown.
     * @returns {string} Plain text.
     */
    function whenText(countdown) {
        var kind = countdown.kind;
        if (kind.show === 'active') { return 'While ' + (ACTIVE[kind.id] || 'it') + ' is active'; }
        if (kind.show === 'hours') { return 'In the hours you set'; }
        return 'From ' + spanText(countdown.lead) + ' before ' + wordsOf(countdown, BEFORE)
            + (countdownText.showsWhileOn(countdown) ? ' until it ends' : '');
    }

    /**
     * Where a countdown shows, for its row: each bar by its name with its slots in the order
     * ticked ('Watch bar, left, then middle; Forecast bar, right'), and that it covers the slot's
     * text.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} countdown It.
     * @param {boolean} place Whether to say that it covers the slot's text, where it does.
     * @returns {string} HTML (the bars' names are the user's).
     */
    function whereText(S, env, countdown, place) {
        var parts = placedIn(S, env, countdown).map(function (one) {
            return html.esc(screens.barName(S, one.bar)) + ', ' + one.slots.map(function (slot) {
                return SLOT_NAMES[slot];
            }).join(', then ');
        });
        return parts.join('; ') + (place && countdown.replace ? ', ' + PLACE : '');
    }

    /**
     * A countdown's row on the Countdowns card (hint resolver 'countdownSummary'): when and where
     * it shows; Disabled, or that it is in no status bar.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{id: string}} args The row's kind.
     * @returns {string} HTML.
     */
    function summary(S, env, args) {
        var countdown = settings.countdownOf(S, args.id);
        if (!countdown) { return ''; }
        if (!placedIn(S, env, countdown).length) { return NOT_PLACED; }
        if (countdown.off) { return 'Disabled · ' + whereText(S, env, countdown, false); }
        return html.esc(whenText(countdown)) + ' · ' + whereText(S, env, countdown, true);
    }

    /**
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{id: string}} args A kind.
     * @returns {boolean} Whether the user keeps it (when resolver 'countdownListed').
     */
    function listed(S, env, args) {
        return settings.listOf(S).indexOf(args.id) !== -1;
    }

    /**
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{id: string}} args A kind.
     * @returns {boolean} Whether its countdown shows anywhere (when resolver 'countdownWanted'; its
     *   row reads dimmed while it doesn't).
     */
    function wanted(S, env, args) {
        var countdown = settings.countdownOf(S, args.id);
        return Boolean(countdown) && shows(S, env, countdown);
    }

    /**
     * What a countdown's dialog has (when resolver 'countdownHas').
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{key: string, what: string}} args The dialog's countdown, and what: 'lead' (Show
     *   when from a time before), 'active' (while it's active), 'end' (While it's on), 'updates'
     *   (Updates: its read line, Check when and its interval, and how often it checks, where you
     *   choose when your phone checks it: countdown-plugins.js updates), 'plan' (Automatic's plan,
     *   for a countdown that shows from a time before), 'hours' (days and time ranges: On a
     *   schedule, or a countdown that shows only in its hours), 'tos' (more than one time to count
     *   down to), 'text' (Show seconds and Bold: a text card that prints its text), 'flick' (After
     *   a flick: a big alert, countdown-settings.js isBigAlert), 'flickIcon' (After a flick's Icon:
     *   a text card that draws the icon a flick would shrink it to).
     * @returns {boolean}
     */
    function has(S, env, args) {
        var kind = kindByKey(args.key);
        if (!kind) { return false; }
        switch (args.what) {
        case 'tos': return kind.to.length > 1;
        case 'lead': return kind.lead !== null;
        case 'active': return kind.show === 'active';
        case 'end': return kind.end !== null;
        case 'updates': return kind.updates;
        case 'plan': return kind.updates && kind.show === 'before' && countdownAt(S, args.key).check === 'auto';
        case 'hours': return kind.updates && (kind.show === 'hours' || countdownAt(S, args.key).check === 'schedule');
        case 'text': return pluginValues.printsText(countdownAt(S, args.key).text);
        case 'flick': return settings.isBigAlert(countdownAt(S, args.key));
        case 'flickIcon': return pluginValues.drawsIcon(countdownAt(S, args.key).text);
        default: return false;
        }
    }

    /**
     * Fill the dialogs' page-only rows from the countdowns' packed fields (an onRender hook), on a
     * watch that shows countdowns.
     * @param {{S: Object, env: Object}} ctx The render's settings and env.
     * @returns {void}
     */
    function syncMirrors(ctx) {
        var S = ctx.S;
        if (!ctx.env || !ctx.env.countdowns) { return; }
        KINDS.forEach(function (kind) {
            var key = keyOf(kind.id);
            var countdown = settings.countdownOf(S, kind.id);
            S[key + 'Replace'] = countdown.replace;
            S[key + 'Lead'] = countdown.lead === null ? '' : String(countdown.lead);
            S[key + 'WhileOn'] = countdown.whileOn || plugins.WHILE_ON[0];
            S[key + 'Check'] = countdown.check || '';
            S[key + 'Every'] = String(countdown.every);
            S[key + 'CountTo'] = countdown.to.id;
            S[key + 'Seconds'] = countdown.seconds;
            S[key + 'Bold'] = countdown.bold ? 'always' : 'off';
            S[key + 'Flick'] = settings.flickOf(countdown) || 'keep';
            for (var n = 1; n <= HOURS_MAX; n++) {
                var range = countdown.hours[n - 1];
                S[key + 'From' + n] = range ? String(range[0]) : '';
                S[key + 'To' + n] = range ? String(range[1]) : '';
            }
        });
    }

    /**
     * A change of one of a dialog's page-only rows (onChange 'countdownField'): its field, packed.
     * A value the field can't hold changes nothing. Another time to count down to takes the text
     * card along (retarget).
     * @param {Object} S Settings. @param {*} oldV Before. @param {*} newV The value picked.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{key: string, field: string}} args The countdown and the field.
     * @returns {void}
     */
    function fieldPicked(S, oldV, newV, env, key, args) {
        var countdown = countdownAt(S, args.key);
        var n = Number(newV);
        var to = countdown ? plugins.toOf(countdown.kind, newV) : null;
        if (!countdown) { return; }
        if (args.field === 'to' && to && to.id !== countdown.to.id) {
            retarget(S, countdown, to);
        } else if (args.field === 'seconds' && SECONDS_CHOICES.indexOf(newV) !== -1) {
            countdown.seconds = newV;
        } else if (args.field === 'bold' && (newV === 'off' || newV === 'always')) {
            countdown.bold = newV === 'always';
        } else if (args.field === 'flick' && countdown.flick !== null && (newV === 'keep' || newV === 'icon')) {
            countdown.flick = newV;
        } else if (args.field === 'replace') {
            countdown.replace = Boolean(newV);
        } else if (args.field === 'lead' && countdown.lead !== null && n >= 1 && n <= plugins.LEAD_MAX) {
            countdown.lead = n;
        } else if (args.field === 'whileOn' && countdown.whileOn !== null && plugins.WHILE_ON.indexOf(newV) !== -1) {
            countdown.whileOn = newV;
        } else if (args.field === 'check' && countdown.kind.updates && plugins.CHECKS.indexOf(newV) !== -1) {
            countdown.check = newV;
        } else if (args.field === 'every' && countdown.kind.updates && n >= plugins.fastestOf(countdown.kind)
            && n <= plugins.EVERY_MAX) {
            countdown.every = n;
        } else {
            return;
        }
        store(S, countdown);
    }

    /**
     * @param {Object} kind A kind. @param {number} i One of its presets.
     * @returns {string} The item the preset's values are of: its own, else the kind's.
     */
    function presetItem(kind, i) {
        var first = kind.presets[i].values[0];
        return (first && first[2]) || kind.item;
    }

    /**
     * @param {Object} kind A kind. @param {string} item One of the items it reads.
     * @returns {?Object} The first Count down to choice read from that item; null for none.
     */
    function firstTo(kind, item) {
        return kind.to.filter(function (to) { return plugins.itemOf(kind, to) === item; })[0] || null;
    }

    /**
     * @param {Object} kind A kind. @param {Object} to One of its Count down to choices.
     * @returns {string} The path of the time it counts down to ('category/item/property').
     */
    function timePath(kind, to) {
        return kind.category + '/' + plugins.itemOf(kind, to) + '/' + to.id;
    }

    /**
     * @param {Object} kind A kind. @param {Array<?Object>} values Values of a text card.
     * @param {Object} from A Count down to choice. @param {Object} to Another of the same item.
     * @returns {Array<?Object>} The values, each of `from`'s time now of `to`'s (and named as the
     *   phone lists it again).
     */
    function moveTime(kind, values, from, to) {
        var was = timePath(kind, from);
        return values.map(function (v) {
            return v && v.source === kind.plugin && v.path === was
                ? Object.assign({}, v, { path: timePath(kind, to), valueName: '' }) : v;
        });
    }

    /**
     * A preset as a countdown that counts down to `to` takes it: one that names no time of its own
     * (countdown-plugins.js presets `to`) and is of `to`'s item counts down to `to` too, wherever
     * it counts down to its item's first time; any other is as the kind sets it.
     * @param {Object} kind A kind. @param {number} i One of its presets.
     * @param {Object} to The countdown's Count down to.
     * @returns {Object} Its text card (plugin-value-slots.js SlotModel).
     */
    function presetOf(kind, i, to) {
        var preset = settings.presetSlot(kind, i);
        var own = firstTo(kind, presetItem(kind, i));
        if (!kind.presets[i].to && own && own !== to && plugins.itemOf(kind, own) === plugins.itemOf(kind, to)) {
            preset.values = moveTime(kind, preset.values, own, to);
        }
        return preset;
    }

    /**
     * @param {Object} kind A kind. @param {number} i One of its presets.
     * @param {Object} to The countdown's Count down to.
     * @returns {?Object} The Count down to choice picking the preset sets: the time it names, else
     *   `to` where the preset is of its item, else its item's first; null for none.
     */
    function presetTo(kind, i, to) {
        var item = presetItem(kind, i);
        if (kind.presets[i].to) { return plugins.toOf(kind, kind.presets[i].to); }
        return item === plugins.itemOf(kind, to) ? to : firstTo(kind, item);
    }

    /**
     * @param {Object} kind A kind. @param {Object} to One of its Count down to choices.
     * @returns {number} The preset a text card takes for `to` where it takes another: the first that
     *   names it, else the first that names no time and is of its item; -1 for none.
     */
    function presetFor(kind, to) {
        var named = -1;
        var first = -1;
        kind.presets.forEach(function (preset, i) {
            if (named === -1 && preset.to === to.id) { named = i; }
            if (first === -1 && !preset.to && presetItem(kind, i) === plugins.itemOf(kind, to)) { first = i; }
        });
        return named !== -1 ? named : first;
    }

    /**
     * Write a preset's text and values into a countdown's text card; its Look and icon stay.
     * @param {Object} S Settings (written). @param {Object} kind The countdown's kind.
     * @param {number} i The preset. @param {Object} to The Count down to it takes it for (presetOf).
     * @returns {void}
     */
    function writePreset(S, kind, i, to) {
        var keys = catalog.pluginValueKeys(keyOf(kind.id));
        var preset = presetOf(kind, i, to);
        S[keys.text] = preset.text;
        S[keys.values] = pluginSlots.formatValues(preset.values);
    }

    /**
     * Count down to another time, the text card along: a card that is a preset naming the time it
     * counted down to, or one of another item, takes the new time's preset (presetFor); any other
     * keeps its text, its values of the old time now of the new, where it shows the new time
     * nowhere yet.
     * @param {Object} S Settings (written). @param {Object} countdown The countdown (its `to` moves).
     * @param {Object} to One of its kind's times.
     * @returns {void}
     */
    function retarget(S, countdown, to) {
        var kind = countdown.kind;
        var at = presetAt(countdown);
        var fresh;
        var shows = countdown.text.values.some(function (v) {
            return v && v.source === kind.plugin && v.path === timePath(kind, to);
        });
        if ((at !== -1 && kind.presets[at].to) || plugins.itemOf(kind, to) !== plugins.itemOf(kind, countdown.to)) {
            fresh = presetFor(kind, to);
            if (fresh !== -1) { writePreset(S, kind, fresh, to); }
        } else if (!shows) {
            S[catalog.pluginValueKeys(keyOf(kind.id)).values] = pluginSlots.formatValues(
                moveTime(kind, countdown.text.values, countdown.to, to));
        }
        countdown.to = to;
    }

    /**
     * @param {Object} card A text card (plugin-value-slots.js SlotModel).
     * @param {Object} preset A preset's (presetOf).
     * @returns {boolean} Whether the card is the preset: the same text, and the same values, each
     *   read the same way (its source, path, Format and Decimals).
     */
    function samePreset(card, preset) {
        return card.text === preset.text && card.values.length === preset.values.length
            && card.values.every(function (v, i) {
                var p = preset.values[i];
                return Boolean(v) && v.source === p.source && v.path === p.path && v.format === p.format
                    && v.decimals === p.decimals;
            });
    }

    /**
     * @param {Object} countdown A countdown.
     * @returns {Array<Object>} Its kind's presets as it takes them (presetOf its Count down to).
     */
    function presetSlots(countdown) {
        return countdown.kind.presets.map(function (preset, i) { return presetOf(countdown.kind, i, countdown.to); });
    }

    /**
     * @param {Object} card A text card. @param {Array<Object>} slots A countdown's presets as it
     *   takes them (presetSlots).
     * @returns {number} The preset the card is (samePreset), -1 for none.
     */
    function presetIn(card, slots) {
        var at = -1;
        slots.forEach(function (slot, i) {
            if (at === -1 && samePreset(card, slot)) { at = i; }
        });
        return at;
    }

    /**
     * @param {Object} countdown A countdown.
     * @returns {number} The preset its text card is (presetIn), -1 for none.
     */
    function presetAt(countdown) {
        return presetIn(countdown.text, presetSlots(countdown));
    }

    /**
     * What a preset shows of the countdown's entry shown now or next, as the watch writes it: the
     * preset as the countdown takes it (presetSlots), as the watch draws it for the entry
     * (drawnFor, plugin-value-text.js bakeSlot): the preset with the entry's readings, or for an
     * event that's on, the card While it's on shows in its place; nothing while one of its values
     * has no reading.
     * @param {Object} S Settings. @param {Object} countdown The countdown.
     * @param {?Object} entry Its entry shown now or next (entryNow), or null for none.
     * @param {Object} slot The preset, as the countdown takes it. @param {number} now Now, in epoch
     *   milliseconds.
     * @returns {string} Plain text; '' for nothing.
     */
    function presetShown(S, countdown, entry, slot, now) {
        var drawn = entry && readingsFor(countdown, entry, slot, now).every(Boolean)
            ? drawnFor(countdown, entry, slot, now) : null;
        return drawn ? pluginText.expandMarks(pluginText.bakeSlot(drawn.slot, drawn.readings,
            countdownText.capOf(countdown.seconds), S, now).text, now) : '';
    }

    /**
     * The Values card's presets (block 'countdownPresets'): a radio button for each of the kind's,
     * the one the text card is selected (none for a card of the user's own), each with what it
     * shows of the countdown's last reading (presetShown).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function presetsBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        var now = Date.now();
        var slots;
        var entry;
        var on;
        if (!countdown) { return ''; }
        slots = presetSlots(countdown);
        on = presetIn(countdown.text, slots);
        entry = entryNow(countdown, heardOf(countdown.kind), now);
        return valueCards.ticksHtml({ arg: args.key, act: { tick: ACTS.preset }, radio: 'Presets', foot: '',
            rows: countdown.kind.presets.map(function (preset, i) {
                return { kind: 'tick', name: preset.name, shown: presetShown(S, countdown, entry, slots[i], now),
                    on: i === on, note: '', off: false, under: false, pick: String(i), format: null, decimals: null };
            }) });
    }

    /**
     * A preset picked (action 'countdownPreset'): the text card takes it (presetOf), and Count down
     * to the time it counts down to (presetTo).
     * @param {string} arg 'key/n', the first preset 0. @param {Object} S Settings.
     * @returns {?{focus: string[]}} The preset to focus again; null for none.
     */
    function presetPicked(arg, S) {
        var parts = String(arg).split('/');
        var countdown = countdownAt(S, parts[0]);
        var i = Number(parts[1]);
        var kind = countdown ? countdown.kind : null;
        var to;
        if (!kind || !(i >= 0 && i < kind.presets.length) || i % 1) { return null; }
        to = presetTo(kind, i, countdown.to);
        if (!to) { return null; }
        writePreset(S, kind, i, to);
        countdown.to = to;
        store(S, countdown);
        return { focus: ['[data-action="' + ACTS.preset + '"][data-action-arg="' + arg + '"]'] };
    }

    /**
     * A part of a countdown's text card not set (defaults resolver 'countdownCard'): its kind's
     * first preset's (countdown-settings.js storedPreset).
     * @param {Object} env Platform env. @param {{key: string, part: string}} args The countdown and
     *   the part (countdown-settings.js CARD_PARTS).
     * @returns {(string|undefined)} The part; undefined for no countdown.
     */
    function cardDefault(env, args) {
        var kind = kindByKey(args.key);
        return kind ? settings.storedPreset(kind, 0)[args.part] : undefined;
    }

    /**
     * Whether a card of a countdown's dialog opens with its More options out (when resolver
     * 'countdownOwn'): Values while the text card is none of the kind's presets, its Look or icon
     * is not the kind's, or it counts down to another time, or shows seconds or bold, otherwise
     * than the kind starts; Show in while Replace slot text is off.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{key: string, card: string}} args The countdown, and the card: 'values' or 'showIn'.
     * @returns {boolean}
     */
    function own(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var start;
        if (!countdown) { return false; }
        if (args.card === 'showIn') { return !countdown.replace; }
        start = settings.storedPreset(countdown.kind, 0);
        return presetAt(countdown) === -1 || countdown.text.look !== start.look || countdown.text.icon !== start.icon
            || countdown.to.id !== countdown.kind.to[0].id || countdown.seconds !== settings.SECONDS_DEFAULT
            || countdown.bold;
    }

    /**
     * Count down to's list (options resolver 'countdownTos'): the kind's times.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {Array<Array>} [label, value] options.
     */
    function toOptions(S, env, args) {
        var kind = kindByKey(args.key);
        return kind ? kind.to.map(function (to) { return [to.name, to.id]; }) : [];
    }

    /**
     * Count down to's hint (hint resolver 'countdownToHint'): which entries it skips (TO_NOTES);
     * where the kind has one time, which, first.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {?string} HTML, or null for none.
     */
    function toHint(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var note;
        if (!countdown) { return null; }
        note = TO_NOTES[countdown.kind.id] || '';
        if (countdown.kind.to.length > 1) { return note ? html.esc(note) : null; }
        return html.esc(countdown.to.name + (note ? '. ' + note : ''));
    }

    /**
     * Show seconds' hint for the choice it shows (hint resolver 'countdownSecondsHint').
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{value: string}} args The row's value.
     * @returns {?string} HTML, or null for none.
     */
    function secondsHint(S, env, args) {
        return Object.prototype.hasOwnProperty.call(SECONDS_HINTS, args.value) ? SECONDS_HINTS[args.value] : null;
    }

    /**
     * Bold's hint for the choice it shows (hint resolver 'countdownBoldHint'): Always's.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{value: string}} args The row's value.
     * @returns {?string} HTML, or null for none.
     */
    function boldHint(S, env, args) {
        return args.value === 'always' ? BOLD_HINT : null;
    }

    /**
     * After a flick's hint in a countdown's dialog (hint resolver 'countdownFlickHint'): the alerts'
     * own (alerts-page.js alertFlickHint), and how to get Icon while the text card draws no icon,
     * which greys Icon out (has 'flickIcon').
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{key: string, value: string}} args The dialog's countdown and the row's value.
     * @returns {string} HTML.
     */
    function flickHint(S, env, args) {
        var hint = PConf.hintResolvers.get('alertFlickHint')(S, env, args);
        return has(S, env, { key: args.key, what: 'flickIcon' }) ? hint : hint + ' ' + FLICK_NO_ICON_HINT;
    }

    /**
     * The bytes the watch fits a countdown's text to (CardOwner capOf): countdown-text.js capOf, by
     * its Show seconds.
     * @param {Object} S Settings. @param {string} key The countdown's setting.
     * @returns {number}
     */
    function cardCap(S, key) {
        return countdownText.capOf(countdownAt(S, key).seconds);
    }

    /**
     * The item a countdown's text card's values are of (CardOwner itemOf): its Count down to's.
     * @param {Object} S Settings. @param {string} key The countdown's setting.
     * @returns {{plugin: string, category: string, item: string, name: string}}
     */
    function cardItem(S, key) {
        var countdown = countdownAt(S, key);
        var kind = countdown.kind;
        return { plugin: kind.plugin, category: kind.category, item: plugins.itemOf(kind, countdown.to),
            name: kind.name };
    }

    /**
     * A countdown's value as its text card names it (CardOwner nameOf): the time it counts down to,
     * as Time until, is Time left (TIME_LEFT); any other by its name.
     * @param {Object} S Settings. @param {string} key The countdown's setting.
     * @param {?Object} value The value. @param {string} name Its name as a slot's card gives it.
     * @returns {string}
     */
    function cardName(S, key, value, name) {
        var countdown = countdownAt(S, key);
        var kind = countdown.kind;
        var path = kind.category + '/' + plugins.itemOf(kind, countdown.to) + '/' + countdown.to.id;
        return value && value.source === kind.plugin && value.path === path && value.format === 'until' ? TIME_LEFT : name;
    }

    /**
     * A countdown's value's screen's foot (CardOwner footOf): which entry the value is of.
     * @param {Object} S Settings. @param {string} key The countdown's setting.
     * @returns {string} HTML.
     */
    function cardFoot(S, key) {
        var kind = countdownAt(S, key).kind;
        var entry = ENTRIES[kind.id] || 'entry';
        return html.esc('The countdown shows this value for ' + (kind.show === 'active' ? 'the active ' + entry
            : 'the ' + entry + ' it counts down to') + '.');
    }

    /**
     * @returns {?Object} The page's userData (INJECTED_USERDATA), read at call time; null for none.
     */
    function pageUserData() {
        return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || null;
    }

    // The page's reads of a countdown's plugin (askRead), for the userData they came beside: the
    // kinds asked, so each is read once a page visit, the values the reads brought, and the kinds
    // whose read the user refused the permission for (readFailed), by kind.
    var asks = { ud: null, kinds: {}, values: {}, refused: {} };

    /**
     * @returns {{ud: ?Object, kinds: Object, values: Object, refused: Object}} The page's reads
     *   (asks), for the userData now.
     */
    function pageAsks() {
        var ud = pageUserData();
        if (asks.ud !== ud) { asks = { ud: ud, kinds: {}, values: {}, refused: {} }; }
        return asks;
    }

    /**
     * @param {*} v A countdown's value as the page got it.
     * @returns {boolean} Whether it is one (countdown-reads.js valueOf's {source, at, validUntil,
     *   items}): an instant it was heard at, and its entries.
     */
    function heardIn(v) {
        return Boolean(v) && typeof v === 'object' && typeof v.at === 'number' && Array.isArray(v.items);
    }

    /**
     * A countdown's value as its plugin was last heard on the phone (countdown-reads.js valueOf's),
     * read at call time: the newer of the one handed over as the page opened (userData.
     * countdownValues: plugin-value-page.js loadPlugins, countdown-source.js forPage) and the one
     * the page's own read brought (askRead).
     * @param {Object} kind The countdown's kind.
     * @returns {?Object} The value; null for none.
     */
    function heardOf(kind) {
        var values = (pageUserData() || {}).countdownValues;
        var own = pageAsks().values;
        var listed = values && typeof values === 'object' && Object.prototype.hasOwnProperty.call(values, kind.id)
            ? values[kind.id] : null;
        var read = Object.prototype.hasOwnProperty.call(own, kind.id) ? own[kind.id] : null;
        listed = heardIn(listed) ? listed : null;
        read = heardIn(read) ? read : null;
        return read && (!listed || read.at >= listed.at) ? read : listed;
    }

    /**
     * @param {Object} countdown A countdown.
     * @param {?Object} value Its value last heard (heardOf), or null.
     * @param {number} now Now, in epoch milliseconds.
     * @returns {?Object} Its entry shown now or next: the first kept that hasn't ended, by its end
     *   while it's on where the countdown shows it then (countdown-text.js endOf: not Hide, even
     *   with an end heard before Hide was picked), else its time; a paused one never does
     *   (countdown-reads.js showsUntil). Null for none.
     */
    function entryNow(countdown, value, now) {
        return (value ? value.items : []).filter(function (item) {
            var end;
            if (!item || typeof item !== 'object') { return false; }
            end = countdownText.endOf(countdown, item);
            return item.to === null || (end !== null ? end : item.to) > now;
        })[0] || null;
    }

    /**
     * @param {Object} countdown A countdown. @param {Object} entry Its entry shown now or next
     *   (entryNow). @param {number} now Now, in epoch milliseconds.
     * @returns {boolean} Whether the entry is an event that's on, which the countdown shows while
     *   it's on (countdown-text.js endOf; countdown-entries.js windowsOf: from its start to its end).
     */
    function isOn(countdown, entry, now) {
        var end = countdownText.endOf(countdown, entry);
        return end !== null && entry.to <= now && now < end;
    }

    /**
     * @param {Object} countdown A countdown. @param {Object} entry Its entry shown now or next.
     * @param {number} now Now, in epoch milliseconds.
     * @returns {string} The window the entry shows in now, or shows in next (countdown-entries.js
     *   partsOf): 'paused', 'on' for an event that's on (isOn), else 'before'.
     */
    function partOf(countdown, entry, now) {
        if (entry.to === null) { return 'paused'; }
        return isOn(countdown, entry, now) ? 'on' : 'before';
    }

    /**
     * @param {Object} countdown A countdown. @param {?Object} entry Its entry shown now or next, or
     *   null for none.
     * @param {Object} card A text card of its (plugin-value-slots.js SlotModel).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {Array<?Object>} The entry's reading of each of the card's values, as the phone kept it
     *   (countdown-text.js readingIn, in the window it shows in: partOf); none for no entry.
     */
    function readingsFor(countdown, entry, card, now) {
        var part = entry ? partOf(countdown, entry, now) : null;
        return card.values.map(function (value) {
            return entry ? countdownText.readingIn(countdown, entry, value, part) : null;
        });
    }

    /**
     * What the watch shows of a text card of a countdown's for its entry now (countdown-text.js
     * cardOf, as countdown-entries.js bakes it): the card with the entry's readings, or for an event
     * that's on, While it's on's card in its place.
     * @param {Object} countdown A countdown. @param {Object} entry Its entry shown now or next.
     * @param {Object} card A text card of its (plugin-value-slots.js SlotModel).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {{slot: Object, readings: Array<?Object>}} That card and the reading of each of its
     *   values.
     */
    function drawnFor(countdown, entry, card, now) {
        return countdownText.cardOf(countdown, card, entry, partOf(countdown, entry, now));
    }

    /**
     * What a countdown's text card shows now (CardOwner shownOf), of the entry it shows now or next
     * as its plugin was last heard on the phone (entryNow): the reading of each of its values
     * (readingsFor), and what the watch shows in its place (drawnFor): for an event that's on,
     * While it's on's card, "Dentist 12' left".
     * @param {Object} S Settings. @param {string} key The countdown's setting.
     * @param {Object} card Its text card, or one like it. @param {number} now Now, in epoch
     *   milliseconds.
     * @returns {{readings: Array<?Object>, drawn: {slot: Object, readings: Array<?Object>}}}
     */
    function cardShown(S, key, card, now) {
        var countdown = countdownAt(S, key);
        var entry = entryNow(countdown, heardOf(countdown.kind), now);
        var readings = readingsFor(countdown, entry, card, now);
        return { readings: readings,
            drawn: entry ? drawnFor(countdown, entry, card, now) : { slot: card, readings: readings } };
    }

    /**
     * Every countdown's text card (plugin-value-page.js addOwner), whose icon that turns follows the
     * countdown, not a value: every Look and icon is offered whatever its values are.
     */
    var CARD_OWNER = { words: CARD_WORDS, capOf: cardCap, itemOf: cardItem, nameOf: cardName, footOf: cardFoot,
        shownOf: cardShown, iconFollowsOwner: true };
    // Each kind's card says how such an icon shows for it: off while it is paused, or always on.
    KINDS.forEach(function (kind) {
        pluginValuePage.addOwner(keyOf(kind.id), Object.assign({}, CARD_OWNER, {
            words: Object.assign({}, CARD_WORDS, kind.paused ? TURNS_WORDS.pauses : TURNS_WORDS.runs) }));
    });

    /**
     * @param {Object} kind A countdown's kind.
     * @returns {?string} Why its lane on the phone waits for the Pebble app's OK to read its source,
     *   as the page's ask for the plugins brought it (userData.countdownWaits: plugin-value-page.js
     *   loadPlugins, countdown-source.js waitsForPage): 'prompt' where reading would have the Pebble
     *   app ask the user, 'denied' where the user refused it; null where it doesn't wait.
     */
    function waitOf(kind) {
        var waits = (pageUserData() || {}).countdownWaits;
        var why = waits && typeof waits === 'object' && Object.prototype.hasOwnProperty.call(waits, kind.id)
            ? waits[kind.id] : null;
        return why === 'prompt' || why === 'denied' ? why : null;
    }

    /**
     * Have the phone read a countdown's plugin now (page-messages.js countdownRead,
     * countdown-page-read.js), where the Pebble app asks the user for a permission to read its
     * source (countdown-plugins.js permission: its Calendar's): it asks at that read, under this
     * page, not with a notification on the phone and the watch. At a render while the countdown is
     * enabled with a slot ticked (countdown-settings.js wanted) and its dialog is open: as its
     * dialog opens, and as the user enables it there (its first slot ticked, Disable cleared, or as
     * it is added). And at the first render on any tab once the page knows the countdown's lane
     * waits for the Pebble app to ask the user (waitOf 'prompt'), so a countdown enabled from the
     * start gets its OK the first time the settings open. Never where the user refused it (waitOf
     * 'denied'): the dialog says where to allow it (readFailed). Once a page visit for each kind,
     * only where the page has a line to the phone, but asked again at a later render where the
     * answer came too late (ASK_AGAIN). The answer is the countdown's last reading (heardOf) and the
     * page draws again, as it does for a refused permission, with where to allow it (readFailed);
     * any failure leaves the reading it had.
     * @param {{S: Object, env: Object, dialog: ?string}} ctx The render (PConf.hooks.onRender):
     *   dialog, the root of the dialogs open ('countdown:countdownCalendar').
     * @returns {void}
     */
    function askRead(ctx) {
        var key = typeof ctx.dialog === 'string' && ctx.dialog.indexOf(DIALOG + ':') === 0
            ? ctx.dialog.slice(DIALOG.length + 1) : null;
        var open = kindByKey(key);
        if (!pageUserData()) { return; }
        KINDS.forEach(function (kind) {
            var why = waitOf(kind);
            if (!kind.permission || why === 'denied' || (kind !== open && why !== 'prompt')
                || !settings.wanted(settings.countdownOf(ctx.S, kind.id))) {
                return;
            }
            readNow(ctx.S, kind);
        });
    }

    /**
     * Have the phone read a countdown's plugin now (askRead), once a page visit: the value it brings
     * is kept (asks) and the page draws again, as it does for a refused permission, which is marked;
     * an answer that came too late (ASK_AGAIN) lets a later render ask again.
     * @param {Object} S Settings: the countdown as the page has it.
     * @param {Object} kind Its kind.
     * @returns {void}
     */
    function readNow(S, kind) {
        var record = pageAsks();
        var line = phoneMessages.shared();
        if (record.kinds[kind.id] || !line.available()) { return; }
        record.kinds[kind.id] = true;
        line.ask({ type: 'countdownRead', kind: kind.id, settings: settings.ownSettings(S, kind.id) },
            function (answer) {
                var code = answer && typeof answer === 'object' ? answer.error : null;
                if (typeof code === 'string' && Object.prototype.hasOwnProperty.call(ASK_AGAIN, code)) {
                    delete record.kinds[kind.id];
                    return;
                }
                if (code === REFUSED_CODE) {
                    record.refused[kind.id] = true;
                    pluginValuePage.drawAgain();
                    return;
                }
                if (!heardIn(answer)) { return; }
                delete record.refused[kind.id];
                record.values[kind.id] = answer;
                pluginValuePage.drawAgain();
            });
    }

    /**
     * @param {Object} kind A countdown's kind.
     * @returns {boolean} Whether the user refused the permission the Pebble app asks for to read its
     *   source, as the page's read found (askRead), or as its lane on the phone waits for (waitOf
     *   'denied') while the page's read brought nothing.
     */
    function refusedNow(kind) {
        var record = pageAsks();
        return Object.prototype.hasOwnProperty.call(record.refused, kind.id)
            || (waitOf(kind) === 'denied' && !Object.prototype.hasOwnProperty.call(record.values, kind.id));
    }

    /**
     * What the page knows now of the permission the Pebble app asks for to read a countdown's
     * source (the warnings list, page/notices/warnings-panel.js): 'granted' once the page's own
     * read brought its value (askRead), 'denied' where the user refused it (refusedNow), 'prompt'
     * where its lane on the phone waits for the Pebble app to ask the user (waitOf).
     * @param {string} id A countdown's kind.
     * @returns {?string} That, or null where the page knows none of it, or the kind asks for none.
     */
    function permissionNow(id) {
        var kind = plugins.kindOf(id);
        if (!kind || !kind.permission) { return null; }
        if (Object.prototype.hasOwnProperty.call(pageAsks().values, kind.id)) { return 'granted'; }
        return refusedNow(kind) ? 'denied' : waitOf(kind);
    }

    /**
     * Allow now, in the warnings list: have the phone read a countdown's plugin again (readNow),
     * though the page read it once this visit, so the Pebble app asks the user for its permission
     * under this page.
     * @param {Object} S Settings: the countdown as the page has it.
     * @param {string} id Its kind.
     * @returns {boolean} Whether the read went out: a kind that asks for a permission, and a line
     *   to the phone.
     */
    function allowNow(S, id) {
        var kind = plugins.kindOf(id);
        if (!kind || !kind.permission || !phoneMessages.shared().available()) { return false; }
        delete pageAsks().kinds[kind.id];
        readNow(S, kind);
        return true;
    }

    /**
     * Where the user refused the permission the Pebble app asks for to read a countdown's source
     * (refusedNow), what its dialog says under Values' head (hint resolver 'countdownReadFailed'):
     * where to allow it (REFUSED), while the countdown is enabled with a slot ticked
     * (countdown-settings.js wanted).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML; '' for none.
     */
    function readFailed(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var kind = countdown ? countdown.kind : null;
        if (!kind || !kind.permission || !settings.wanted(countdown) || !refusedNow(kind)) { return ''; }
        return html.esc(Object.prototype.hasOwnProperty.call(REFUSED, kind.permission) ? REFUSED[kind.permission] : '');
    }

    /**
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} Its title (display resolver 'countdownTitle'): the kind's name.
     */
    function title(S, env, args) {
        var kind = kindByKey(args.key);
        return kind ? kind.name : '';
    }

    /**
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} Its intro (display resolver 'countdownIntro'), HTML.
     */
    function intro(S, env, args) {
        var kind = kindByKey(args.key);
        return kind ? html.esc(INTROS[kind.id] || '') : '';
    }

    /**
     * Disable (block 'countdownOff'): a tick under the intro; ticked, the countdown is disabled: it
     * shows nowhere and keeps its slots and settings (its stored field 'off').
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function offBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        if (!countdown) { return ''; }
        return '<div class="row chk-opt"><span class="lft"><span class="lbl">Disable</span><span class="hint">'
            + html.esc(OFF_HINT) + '</span></span><span class="chk-ticks">' + tickButton({
                on: countdown.off, label: 'Disable', act: ACTS.off, arg: args.key, number: 0
            }) + '</span></div>';
    }

    /**
     * @param {{on: boolean, label: string, act: string, arg: string, number: number}} o Whether it is
     *   ticked, its accessible name, its action and argument, and the number it shows (0 for the
     *   check mark).
     * @returns {string} A tick (shell.html .chk-tick).
     */
    function tickButton(o) {
        return '<button type="button" class="chk-tick' + (o.on ? ' on' : '') + (o.on && o.number ? ' num' : '')
            + '" role="checkbox" aria-checked="' + (o.on ? 'true' : 'false') + '" aria-label="' + html.esc(o.label)
            + '"' + kit.attrs({ 'data-action': o.act, 'data-action-arg': o.arg }) + '><span class="chk-box" aria-hidden="true">'
            + (o.on && o.number ? o.number : '') + '</span></button>';
    }

    /**
     * Show in (block 'countdownShowIn'): a row for each bar the watch draws, by its name, with a
     * Left, a Middle and a Right tick, each ticked slot numbered in the order ticked; the page's
     * checklist look (config-ui/lib/checklist.js), its captions over the ticks.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function showInBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        var bars;
        if (!countdown) { return ''; }
        bars = onDemand.PAGE_BARS.filter(function (b) { return onDemand.barExists(S, b.bar, env); });
        return '<div class="row stack chk-row"><div><div class="chk-list" role="group" aria-label="Show in">'
            + '<div class="subhdr grp chk-hdr caps-only"><span></span><span class="chk-caps" aria-hidden="true">'
            + SLOT_LABELS.map(function (label) { return '<span>' + label + '</span>'; }).join('') + '</span></div>'
            + bars.map(function (b, i) {
                var name = screens.barName(S, b.bar);
                var held = countdown.showIn.filter(function (one) { return one.bar === b.bar; })[0];
                var slots = held ? held.slots : [];
                return '<div class="row chk-opt' + html.nbClass(i < bars.length - 1 ? 'tight' : '') + '"><span class="lft">'
                    + '<span class="lbl">' + html.esc(name) + '</span></span><span class="chk-ticks">'
                    + SLOT_LABELS.map(function (label, slot) {
                        var at = slots.indexOf(slot);
                        return tickButton({ on: at !== -1, act: ACTS.tick, arg: args.key + '/' + b.bar + '/' + slot,
                            number: at + 1, label: name + ', ' + label + (at !== -1 ? ', ' + ORDINALS[at] : '') });
                    }).join('') + '</span></div>';
            }).join('') + '</div></div></div>';
    }

    /**
     * On a schedule's days (block 'countdownDays'): a chip for each, Monday first.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function daysBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        if (!countdown) { return ''; }
        return '<div class="row stack vfmt nbl"><div class="lbl">Days</div><div class="ui-chips" role="group" '
            + 'aria-label="Days">' + DAY_LABELS.map(function (label, day) {
                return kit.chip(label, { 'data-action': ACTS.day, 'data-action-arg': args.key + '/' + day,
                    'aria-pressed': countdown.days[day] ? 'true' : 'false' }, { on: countdown.days[day] });
            }).join('') + '</div></div>';
    }

    /**
     * The time ranges (block 'countdownHours'): a row for each, its two times opening their
     * pickers and an × that takes it out while another is left, then Add time range while there
     * is room for one more.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function hoursBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        var key = args.key;
        var many;
        if (!countdown) { return ''; }
        many = countdown.hours.length > 1;
        return '<div role="list" aria-label="Time ranges">' + countdown.hours.map(function (range, i) {
            var n = i + 1;
            var words = clockText(range[0]) + ' to ' + clockText(range[1]);
            return '<div class="row cd-range nbl" role="listitem">'
                + kit.dropdown(clockText(range[0]), { 'data-select': key + 'From' + n, 'aria-haspopup': 'listbox',
                    'aria-label': 'From, ' + clockText(range[0]) })
                + '<span class="cd-to">to</span>'
                + kit.dropdown(clockText(range[1]), { 'data-select': key + 'To' + n, 'aria-haspopup': 'listbox',
                    'aria-label': 'To, ' + clockText(range[1]) })
                + (many ? kit.xButton({ 'data-action': ACTS.removeRange, 'data-action-arg': key + '/' + n,
                    'aria-label': 'Remove ' + words }) : '') + '</div>';
        }).join('') + '</div>'
            + (countdown.hours.length < HOURS_MAX ? kit.newRow('Add time range', '', { 'data-action': ACTS.addRange,
                'data-action-arg': key }) : '');
    }

    /**
     * Add a plugin countdown's row (block 'countdownAddRow'): it opens the list of the kinds.
     * @returns {string} HTML.
     */
    function addRowBlock() {
        return kit.newRow('Add a plugin countdown', '', { 'data-select': ADD_KEY, 'aria-haspopup': 'listbox' });
    }

    /**
     * Add a plugin countdown's list (options resolver 'countdownAddKinds'): every kind under its
     * group, with what it shows and what the watch shows of it, those already kept saying so; a
     * pick opens the kind's dialog (meta.sheet).
     * @param {Object} S Settings.
     * @returns {Array<Array>} [label, value, meta] options.
     */
    function addOptions(S) {
        var kept = settings.listOf(S);
        var out = [];
        GROUPS.forEach(function (group) {
            var kinds = KINDS.filter(function (kind) { return kind.group === group; });
            out.push([group, 'group:' + group, { disabled: true, groupHeader: true }]);
            kinds.forEach(function (kind, i) {
                out.push([kind.name, kind.id, {
                    desc: (kept.indexOf(kind.id) !== -1 ? 'Added · ' : '') + SHOWS[kind.id] + ', as ' + SAMPLES[kind.id],
                    sheet: DIALOG + ':' + keyOf(kind.id), groupChild: true, groupEnd: i === kinds.length - 1
                }]);
            });
        });
        return out;
    }

    /**
     * A kind picked in Add a plugin countdown (onChange 'countdownAdded'): kept, in the catalog's
     * order (its dialog then opens), and the list picks nothing again.
     * @param {Object} S Settings. @param {*} oldV Before. @param {*} newV The kind picked.
     * @returns {void}
     */
    function addPicked(S, oldV, newV) {
        var kind = plugins.kindOf(newV);
        var list = settings.listOf(S);
        S[ADD_KEY] = '';
        if (!kind || list.indexOf(kind.id) !== -1) { return; }
        storeList(S, list.concat([kind.id]));
    }

    /**
     * Remove countdown (action 'countdownRemove'): out of the list, its settings back to its
     * kind's, its text card too, and its dialog closes.
     * @param {string} key The countdown's setting. @param {Object} S Settings.
     * @returns {?{back: boolean}} Step back from the dialog; null for no countdown.
     */
    function removePicked(key, S) {
        var kind = kindByKey(key);
        var keys = catalog.pluginValueKeys(key);
        var start;
        if (!kind) { return null; }
        start = settings.storedPreset(kind, 0);
        storeList(S, settings.listOf(S).filter(function (id) { return id !== kind.id; }));
        S[key] = undefined;
        settings.CARD_PARTS.forEach(function (part) { S[keys[part]] = start[part]; });
        return { back: true };
    }

    /**
     * Disable's tick (action 'countdownOff').
     * @param {string} key The countdown's setting. @param {Object} S Settings.
     * @returns {?{focus: string[]}} The tick to focus again; null for no countdown.
     */
    function offPicked(key, S) {
        var countdown = countdownAt(S, key);
        if (!countdown) { return null; }
        countdown.off = !countdown.off;
        store(S, countdown);
        return { focus: ['[data-action="' + ACTS.off + '"]'] };
    }

    /**
     * A tick of Show in (action 'countdownTick'): a slot not ticked joins the bar's slots at their
     * end, a ticked one leaves them and the rest move up.
     * @param {string} arg 'key/bar/slot'. @param {Object} S Settings.
     * @returns {?{focus: string[]}} The tick to focus again; null for none.
     */
    function tickPicked(arg, S) {
        var parts = String(arg).split('/');
        var countdown = countdownAt(S, parts[0]);
        var slot = Number(parts[2]);
        var held;
        var at;
        if (!countdown || !onDemand.PAGE_BARS.some(function (b) { return b.bar === parts[1]; })
            || SLOT_NAMES[slot] === undefined) { return null; }
        held = countdown.showIn.filter(function (one) { return one.bar === parts[1]; })[0];
        if (!held) {
            held = { bar: parts[1], slots: [] };
            countdown.showIn.push(held);
        }
        at = held.slots.indexOf(slot);
        if (at === -1) { held.slots.push(slot); } else { held.slots.splice(at, 1); }
        store(S, countdown);
        return { focus: ['[data-action="' + ACTS.tick + '"][data-action-arg="' + arg + '"]'] };
    }

    /**
     * A day's chip (action 'countdownDay'): on or off; the last day on stays on.
     * @param {string} arg 'key/day', Monday 0. @param {Object} S Settings.
     * @returns {?{focus: string[]}} The chip to focus again; null for none.
     */
    function dayPicked(arg, S) {
        var parts = String(arg).split('/');
        var countdown = countdownAt(S, parts[0]);
        var day = Number(parts[1]);
        if (!countdown || DAY_LABELS[day] === undefined) { return null; }
        if (countdown.days[day] && countdown.days.filter(Boolean).length === 1) { return null; }
        countdown.days[day] = !countdown.days[day];
        store(S, countdown);
        return { focus: ['[data-action="' + ACTS.day + '"][data-action-arg="' + arg + '"]'] };
    }

    /**
     * Add time range (action 'countdownHoursAdd'): an hour from where the last one ends.
     * @param {string} key The countdown's setting. @param {Object} S Settings.
     * @returns {?{focus: string[]}} Its start's picker to focus; null for no room.
     */
    function rangeAdded(key, S) {
        var countdown = countdownAt(S, key);
        var last;
        var from;
        if (!countdown || countdown.hours.length >= HOURS_MAX) { return null; }
        last = countdown.hours[countdown.hours.length - 1];
        from = last[1] % DAY_MIN;
        countdown.hours.push([from, from + 60 > DAY_MIN ? from + 60 - DAY_MIN : from + 60]);
        store(S, countdown);
        return { focus: ['[data-select="' + key + 'From' + countdown.hours.length + '"]'] };
    }

    /**
     * A time range's × (action 'countdownHoursRemove'): out, while another is left.
     * @param {string} arg 'key/n', the first 1. @param {Object} S Settings.
     * @returns {?{focus: string[]}} Where focus goes; null for none.
     */
    function rangeRemoved(arg, S) {
        var parts = String(arg).split('/');
        var countdown = countdownAt(S, parts[0]);
        var n = Number(parts[1]);
        if (!countdown || countdown.hours.length < 2 || !countdown.hours[n - 1]) { return null; }
        countdown.hours.splice(n - 1, 1);
        store(S, countdown);
        return { focus: ['[data-action="' + ACTS.removeRange + '"][data-action-arg="' + parts[0] + '/'
            + Math.min(n, countdown.hours.length) + '"]', '[data-action="' + ACTS.addRange + '"]'] };
    }

    /**
     * A time range's start's or end's list (options resolver 'countdownTimes'): every 15 minutes,
     * an end up to 24:00, the time it holds among them; the range's other time can't be picked.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{key: string, n: number, end: boolean}} args The range's time.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function timeOptions(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var range = countdown ? countdown.hours[args.n - 1] : null;
        var times = [];
        var t;
        if (!range) { return []; }
        for (t = args.end ? TIME_STEP : 0; t <= (args.end ? DAY_MIN : DAY_MIN - TIME_STEP); t += TIME_STEP) {
            times.push(t);
        }
        return withValue(times, range[args.end ? 1 : 0]).map(function (minutes) {
            var other = range[args.end ? 0 : 1] % DAY_MIN === minutes % DAY_MIN;
            return [clockText(minutes), String(minutes)].concat(other ? [{ disabled: true }] : []);
        });
    }

    /**
     * A time range's start or end picked (onChange 'countdownTimePicked').
     * @param {Object} S Settings. @param {*} oldV Before. @param {*} newV The time picked.
     * @param {Object} env Platform env. @param {string} key The picker's key.
     * @param {{key: string, n: number, end: boolean}} args The range's time.
     * @returns {void}
     */
    function timePicked(S, oldV, newV, env, key, args) {
        var countdown = countdownAt(S, args.key);
        var range = countdown ? countdown.hours[args.n - 1] : null;
        var minutes = Number(newV);
        if (!range || !(minutes >= (args.end ? 1 : 0) && minutes <= (args.end ? DAY_MIN : DAY_MIN - 1))
            || minutes % DAY_MIN === range[args.end ? 0 : 1] % DAY_MIN) { return; }
        range[args.end ? 1 : 0] = minutes;
        store(S, countdown);
    }

    /**
     * Show when's list (options resolver 'countdownLeads'): from 5 min to 24 h before, the one it
     * holds among them.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {Array<Array>} [label, value] options.
     */
    function leadOptions(S, env, args) {
        var countdown = countdownAt(S, args.key);
        if (!countdown || countdown.lead === null) { return []; }
        return withValue(LEADS, countdown.lead).map(function (m) {
            return ['From ' + spanText(m) + ' before', String(m)];
        });
    }

    /**
     * Show when's hint (hint resolver 'countdownShowWhenHint'), by kind and Count down to.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML.
     */
    function showWhenHint(S, env, args) {
        var countdown = countdownAt(S, args.key);
        return countdown ? html.esc(wordsOf(countdown, SHOW_WHEN)) : '';
    }

    /**
     * While it's on's hint for the choice it shows (hint resolver 'countdownWhileOnHint').
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{value: string}} args The row's value.
     * @returns {?string} HTML, or null for none.
     */
    function whileOnHint(S, env, args) {
        return Object.prototype.hasOwnProperty.call(WHILE_ON_HINTS, args.value) ? WHILE_ON_HINTS[args.value] : null;
    }

    /**
     * Check when's list (options resolver 'countdownChecks'), each with what it does for the kind.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {Array<Array>} [label, value, meta] options; none for a countdown without Updates.
     */
    function checkOptions(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var every;
        if (!countdown || !countdown.kind.updates) { return []; }
        every = everyText(countdown.every).toLowerCase();
        return [
            ['Automatic', 'auto', { desc: 'More often as it comes nearer: twice a day with nothing coming, at most 6 h '
                + 'apart once something is, and ' + every + ' while it shows. None in your Battery saver hours unless it '
                + 'shows then.' }],
            ['On a schedule', 'schedule', { desc: 'Only on the days and in the hours you set, ' + every + '. For a '
                + 'train or tram you take at set times.' }],
            ['All the time', 'always', { desc: html.capitalize(every) + ', all day. Uses the most phone battery.' }]
        ];
    }

    /**
     * Check when's hint (hint resolver 'countdownCheckHint'): what a check costs, next to nothing
     * for a plugin that reads only what it keeps on the phone (CHEAP).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML.
     */
    function checkHint(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var name;
        if (!countdown || !countdown.kind.updates) { return ''; }
        name = html.esc(countdown.kind.name);
        if (CHEAP[countdown.kind.id]) { return 'Checking ' + name + ' uses next to no phone battery.'; }
        return 'Each check runs ' + name + ' on your phone and uses its battery'
            + (countdown.check === 'schedule' ? ', so it checks only on the days and in the hours you set.' : '.');
    }

    /**
     * The interval's label (labelFrom 'countdownEveryLabel'): Check interval, or for Automatic the
     * interval while it shows.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} Plain text.
     */
    function everyLabel(S, env, args) {
        var countdown = countdownAt(S, args.key);
        return countdown && countdown.check === 'auto' ? 'Interval while shown' : 'Check interval';
    }

    /**
     * The interval's list (options resolver 'countdownEveries'): from the kind's fastest to every
     * 6 h, the one it holds among them.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {Array<Array>} [label, value] options.
     */
    function everyOptions(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var fastest;
        if (!countdown || !countdown.kind.updates) { return []; }
        fastest = plugins.fastestOf(countdown.kind);
        return withValue(EVERIES.filter(function (s) { return s >= fastest && s <= plugins.EVERY_MAX; }), countdown.every)
            .map(function (s) { return [everyText(s), String(s)]; });
    }

    /**
     * The interval's hint (hint resolver 'countdownEveryHint'): what a check while it shows
     * catches (Automatic), and the fastest the plugin allows.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML.
     */
    function everyHint(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var kind;
        if (!countdown || !countdown.kind.updates) { return ''; }
        kind = countdown.kind;
        return (countdown.check === 'auto' && CATCHES[kind.id] ? CATCHES[kind.id] + ' ' : '')
            + everyText(plugins.fastestOf(kind)) + ' at most, as often as ' + html.esc(kind.name)
            + ' lets the Pebble app ask.';
    }

    /**
     * @param {number} n A number of checks.
     * @returns {string} 'once', 'twice', 'about 17 times'.
     */
    function timesText(n) {
        return n === 1 ? 'once' : n === 2 ? 'twice' : 'about ' + n + ' times';
    }

    /**
     * @param {number} minutes Minutes before the strip's time, 0 to DAY_MIN.
     * @returns {string} The strip's x for them, from 8 (24 h before) to 340 (the time).
     */
    function stripX(minutes) {
        return (340 - minutes * 332 / DAY_MIN).toFixed(1);
    }

    /**
     * The Battery saver's hours on the strip, as minutes before its time: one span, or two where
     * they hold its time.
     * @param {Array<number>} sleep The saver's hours (countdown-checks.js sleepWindow).
     * @returns {Array<Array<number>>} The spans, each [from, to] minutes before the time, from > to.
     */
    function sleepSpans(sleep) {
        var len = (sleep[1] - sleep[0] + DAY_MIN) % DAY_MIN;
        var start = (STRIP_AT - sleep[0] + DAY_MIN) % DAY_MIN || DAY_MIN;
        var spans = [[start, Math.max(start - len, 0)]];
        if (start - len < 0) { spans.push([DAY_MIN, DAY_MIN + start - len]); }
        return spans;
    }

    /**
     * The strip of Automatic's checks in the 24 h before a countdown's time (countdown-checks.js
     * dayBefore), as the canvas draws it: the day on a line from 24 h before to the time, the
     * Battery saver's hours and the time it shows as boxes, each check a dot.
     * @param {Object} countdown A countdown that shows from a time before (its lead and Count down to).
     * @param {number[]} list Its checks, milliseconds before the time (dayBefore).
     * @param {?Array<number>} sleep The saver's hours (sleepWindow), or null.
     * @param {string} label What the picture shows, for a screen reader (plain text).
     * @returns {string} SVG.
     */
    function stripSvg(countdown, list, sleep, label) {
        var out = '<svg class="cd-strip" viewBox="0 0 348 58" role="img" aria-label="' + html.esc(label) + '">';
        var widest = null;
        if (sleep) {
            sleepSpans(sleep).forEach(function (span) {
                var x = Number(stripX(span[0]));
                var w = Number(stripX(span[1])) - x;
                out += '<rect class="cd-saver" x="' + x.toFixed(1) + '" y="14" width="' + w.toFixed(1)
                    + '" height="24" rx="5"/>';
                if (!widest || w > widest.w) { widest = { x: x, w: w }; }
            });
            // Its name over the wider box, where it fits and keeps clear of the time it shows's.
            if (widest.w >= 74 && widest.x + widest.w / 2 + 37 < 245) {
                out += '<text class="cd-saver-t" x="' + (widest.x + widest.w / 2).toFixed(1)
                    + '" y="10" text-anchor="middle">Battery saver</text>';
            }
        }
        out += '<rect class="cd-shows" x="' + stripX(Math.min(countdown.lead, DAY_MIN)) + '" y="14" width="'
            + (346 - Number(stripX(Math.min(countdown.lead, DAY_MIN)))).toFixed(1) + '" height="24" rx="5"/>'
            + '<text class="cd-shows-t" x="346" y="10" text-anchor="end">Shows on the watch</text>'
            + '<line class="cd-axis" x1="8" y1="26" x2="340" y2="26"/><line class="cd-axis" x1="340" y1="18" x2="340" y2="34"/>';
        list.forEach(function (ms) {
            out += '<circle class="cd-check" cx="' + stripX(ms / 60000) + '" cy="26" r="2.6"/>';
        });
        return out + '<g class="cd-ticks"><text x="8" y="52">24 h before</text>'
            + '<text x="' + stripX(720) + '" y="52" text-anchor="middle">12 h</text>'
            + '<text x="' + stripX(360) + '" y="52" text-anchor="middle">6 h</text>'
            + '<text x="340" y="52" text-anchor="end">' + html.esc(STRIP_ENDS[countdown.to.id] || 'Its time') + '</text>'
            + '</g></svg>';
    }

    /**
     * Automatic's plan (block 'countdownPlan'), for a countdown that shows from a time before:
     * its checks in the 24 h before such a time at 18:00 (stripSvg), and how often it checks with
     * nothing coming, before it shows and in the Battery saver's hours.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function planBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        var sleep;
        var list;
        var every;
        var rows;
        var cap;
        if (!countdown || countdown.kind.show !== 'before' || countdown.check !== 'auto') { return ''; }
        sleep = checks.sleepWindow(S);
        list = checks.dayBefore({ every: countdown.every * 1000, lead: countdown.lead * 60000, at: STRIP_AT,
            sleep: sleep });
        // Each number stays with its unit: 'every 15 min', not 'every 15' and 'min' a line below.
        every = everyText(countdown.every).toLowerCase().replace(/ (?=\S+$)/, '\u00a0');
        cap = 'Checks in the 24 h before ' + wordsOf(countdown, BEFORE) + ' at ' + clockText(STRIP_AT);
        rows = [['Nothing coming', html.capitalize(timesText(checks.quietChecks(sleep))) + ' a day'],
            ['Before it shows', countdown.every * 1000 >= checks.MOST_MS ? html.capitalize(every)
                : 'More often as it comes nearer, from every ' + spanText(checks.MOST_MS / 60000).replace(' ', '\u00a0')
                    + ' down to ' + every]];
        if (sleep) {
            rows.push(['Battery saver hours', 'None from ' + clockText(sleep[0]) + ' to ' + clockText(sleep[1])
                + ' unless it shows then']);
        }
        return '<div class="cd-plan"><div class="cd-cap">' + html.esc(cap) + '</div>'
            + stripSvg(countdown, list, sleep, cap + ': ' + list.length + ' checks') + '<dl>'
            + rows.map(function (row) { return '<dt>' + row[0] + '</dt><dd>' + row[1] + '</dd>'; }).join('')
            + '</dl></div>';
    }

    /**
     * @param {Object} countdown A countdown on a schedule (its hours, its interval).
     * @param {?Array<number>} sleep The saver's hours (countdown-checks.js sleepWindow), or null.
     * @returns {number} The checks it makes on one of its days: its interval through each run of
     *   its hours outside the saver's, from the run's start (countdown-reads.js nextInHours and
     *   nextAwakeInHours); 0 where the saver holds all its hours, where the phone checks
     *   countdown-checks.js quietChecks' times a day at other times instead, and in its hours only
     *   while the countdown shows.
     */
    function scheduleChecks(countdown, sleep) {
        var held = [];
        var n = 0;
        var run = 0;
        var start = -1;
        var m;
        var k;
        countdown.hours.forEach(function (range) {
            var len = (range[1] - range[0] + DAY_MIN) % DAY_MIN || DAY_MIN;
            for (k = 0; k < len; k++) { held[(range[0] + k) % DAY_MIN] = true; }
        });
        if (sleep) {
            for (k = 0; k < (sleep[1] - sleep[0] + DAY_MIN) % DAY_MIN; k++) { held[(sleep[0] + k) % DAY_MIN] = false; }
        }
        for (m = 0; m < DAY_MIN && start === -1; m++) {
            if (!held[m]) { start = m; }
        }
        if (start === -1) { return Math.ceil(DAY_MIN * 60 / countdown.every); }
        // From a minute out of its hours round the day, so a run past midnight is one run.
        for (k = 1; k <= DAY_MIN; k++) {
            m = (start + k) % DAY_MIN;
            if (held[m]) {
                run++;
            } else if (run) {
                n += Math.ceil(run * 60 / countdown.every);
                run = 0;
            }
        }
        return n;
    }

    /**
     * The line under a countdown's Updates (hint resolver 'countdownUpdatesFoot'): what a check of
     * its plugin does (DOES), how many it makes with its Check when, and that the watch counts down
     * by itself.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML; '' for a countdown without Updates.
     */
    function updatesFoot(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var kind;
        var sleep;
        var allDay;
        var words;
        var n;
        if (!countdown || !countdown.kind.updates) { return ''; }
        kind = countdown.kind;
        sleep = checks.sleepWindow(S);
        allDay = Math.ceil(checks.awakeMinutes(sleep) * 60 / countdown.every);
        if (countdown.check === 'schedule') {
            n = scheduleChecks(countdown, sleep);
            words = !countdown.days.some(Boolean) ? 'To check on a schedule, select at least 1 day. Until then, it '
                + 'checks ' + timesText(checks.quietChecks(sleep)) + ' a day.'
                : n === 0 ? 'These hours are all in your Battery saver hours, so your phone checks '
                    + timesText(checks.quietChecks(sleep)) + ' a day at other times, and in these hours only while '
                    + 'the countdown shows. To check in these hours, change your Battery saver hours (Watchface › '
                    + 'Theme &amp; night).'
                : 'It checks ' + timesText(n) + (countdown.days.every(Boolean) ? ' a day' : ' on each day you set')
                    + ', only in these hours' + (n !== scheduleChecks(countdown, null)
                        ? ' and not in your Battery saver hours unless it shows then.' : '.');
        } else if (countdown.check === 'always') {
            words = 'It checks ' + timesText(allDay) + ' a day'
                + (sleep ? ', and not in your Battery saver hours unless it shows then.' : '.');
        } else if (kind.show === 'hours') {
            words = 'There’s always a next one, so Automatic checks all day: ' + timesText(allDay) + ' a day. To '
                + 'check only on the days and in the hours you set, select On a schedule.';
        } else {
            words = 'It checks ' + timesText(checks.quietChecks(sleep)) + ' a day with nothing coming, and '
                + timesText(checks.dayBefore({ every: countdown.every * 1000, lead: countdown.lead * 60000,
                    at: STRIP_AT, sleep: sleep }).length) + ' in the 24 h before ' + wordsOf(countdown, BEFORE) + '.';
        }
        return [DOES[kind.id] || '', words, WATCH_COUNTS].filter(Boolean).join(' ');
    }

    /**
     * @param {number} ms A moment. @param {Object} S Settings: the clock's format.
     * @param {number} now Now, in epoch milliseconds.
     * @returns {string} Its time as the watch writes it, with its date where it isn't today
     *   (value-format.js momentIn): '18:40', '5 Dec 18:40'.
     */
    function momentText(ms, S, now) {
        return valueFormat.momentIn(ms, new Date(ms).toDateString() === new Date(now).toDateString() ? 'hm' : 'dmhm',
            S, now);
    }

    /**
     * @param {Object} countdown A countdown. @param {Object} entry Its entry shown now or next.
     * @param {Object} S Settings. @param {number} now Now, in epoch milliseconds.
     * @returns {string} The entry's name in the read line: the first value its kind's first preset
     *   writes as it is (a flight, a train's destination), where the entry keeps its reading (while
     *   the text card shows it); '' for none.
     */
    function nameIn(countdown, entry, S, now) {
        var plain = settings.presetSlot(countdown.kind, 0).values.filter(function (v) { return !v.format; })[0];
        var reading = plain ? countdownText.readingIn(countdown, entry, plain, partOf(countdown, entry, now)) : null;
        return reading ? valueFormat.valueText(reading, '', '', catalog.CAPS.LINE_MAX, S, now) : '';
    }

    /**
     * @param {Object} countdown A countdown, as the page has it now.
     * @param {Object} value Its value last heard (heardOf).
     * @returns {boolean} Whether the value is of what the countdown reads now: its source
     *   (countdown-reads.js keyOf: the kind, the item and the properties read, the time counted to
     *   first) names the item and the time of its Count down to. Not after a change to them that
     *   isn't saved yet: the phone heard another read.
     */
    function sameRead(countdown, value) {
        var parts = typeof value.source === 'string' ? value.source.split('/') : [];
        return parts.length === 3 && parts[0] === countdown.kind.id
            && parts[1] === plugins.itemOf(countdown.kind, countdown.to) && parts[2].split(',')[0] === countdown.to.id;
    }

    /**
     * The read line under Updates' head (hint resolver 'countdownReadLine'): the entry the countdown
     * shows next, as its plugin was last heard on the phone (heardOf, entryNow), and when: 'Next:
     * LX318 at 18:40, read on your phone 12 min ago', with its name where the entry keeps it
     * (nameIn), and without one 'Next at 18:40'. How long ago under a day (plugin-value-page.js
     * agoText), else when, its times all in the watch's clock (momentText). Nothing while the phone
     * has heard of nothing still to come, nor of what the countdown reads now (sameRead), nor for a
     * countdown without Updates (the timers, Calendar). A kind with Updates never pauses and has no
     * end (countdown-plugins.js), so its entry is always one still to come.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML; '' for none.
     */
    function readLine(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var value = countdown && countdown.kind.updates ? heardOf(countdown.kind) : null;
        var now = Date.now();
        var entry = value && sameRead(countdown, value) ? entryNow(countdown, value, now) : null;
        var name;
        if (!entry) { return ''; }
        name = nameIn(countdown, entry, S, now);
        return html.esc((name ? 'Next: ' + name + ' at ' : 'Next at ') + momentText(entry.to, S, now)
            + ', read on your phone ' + (now - value.at < DAY_MS
                ? pluginValuePage.agoText(value.at, now) : momentText(value.at, S, now)));
    }

    if (PConf && PConf.optionsResolvers) {
        PConf.hintResolvers.register('countdownSummary', summary);
        PConf.whenResolvers.register('countdownListed', listed);
        PConf.whenResolvers.register('countdownWanted', wanted);
        PConf.whenResolvers.register('countdownHas', has);
        PConf.hintResolvers.register('countdownFoot', function () { return html.esc(FOOT); });
        PConf.hintResolvers.register('countdownShowInNote', function () { return html.esc(SHOW_IN_NOTE); });
        PConf.displayResolvers.register('countdownTitle', title);
        PConf.displayResolvers.register('countdownIntro', intro);
        PConf.optionsResolvers.register('countdownLeads', leadOptions);
        PConf.hintResolvers.register('countdownShowWhenHint', showWhenHint);
        PConf.optionsResolvers.register('countdownWhileOns', function () { return WHILE_ONS; });
        PConf.hintResolvers.register('countdownWhileOnHint', whileOnHint);
        PConf.optionsResolvers.register('countdownChecks', checkOptions);
        PConf.hintResolvers.register('countdownCheckHint', checkHint);
        PConf.hintResolvers.register('countdownEveryLabel', everyLabel);
        PConf.optionsResolvers.register('countdownEveries', everyOptions);
        PConf.hintResolvers.register('countdownEveryHint', everyHint);
        PConf.optionsResolvers.register('countdownTimes', timeOptions);
        PConf.optionsResolvers.register('countdownAddKinds', addOptions);
        PConf.optionsResolvers.register('countdownTos', toOptions);
        PConf.hintResolvers.register('countdownToHint', toHint);
        PConf.hintResolvers.register('countdownSecondsHint', secondsHint);
        PConf.hintResolvers.register('countdownBoldHint', boldHint);
        PConf.hintResolvers.register('countdownFlickHint', flickHint);
        PConf.hintResolvers.register('countdownUpdatesFoot', updatesFoot);
        PConf.hintResolvers.register('countdownReadLine', readLine);
        PConf.hintResolvers.register('countdownReadFailed', readFailed);
        PConf.whenResolvers.register('countdownOwn', own);
        PConf.defaultsResolvers.register('countdownCard', cardDefault);
        PConf.onChange.register('countdownField', fieldPicked);
        PConf.onChange.register('countdownTimePicked', timePicked);
        PConf.onChange.register('countdownAdded', addPicked);
    }
    if (PConf && PConf.blocks) {
        PConf.blocks.register('countdownOff', offBlock);
        PConf.blocks.register('countdownShowIn', showInBlock);
        PConf.blocks.register('countdownDays', daysBlock);
        PConf.blocks.register('countdownHours', hoursBlock);
        PConf.blocks.register('countdownAddRow', addRowBlock);
        PConf.blocks.register('countdownPresets', presetsBlock);
        PConf.blocks.register('countdownPlan', planBlock);
    }
    if (PConf && PConf.actions) {
        PConf.actions[ACTS.off] = offPicked;
        PConf.actions[ACTS.tick] = tickPicked;
        PConf.actions[ACTS.day] = dayPicked;
        PConf.actions[ACTS.addRange] = rangeAdded;
        PConf.actions[ACTS.removeRange] = rangeRemoved;
        PConf.actions[ACTS.remove] = removePicked;
        PConf.actions[ACTS.preset] = presetPicked;
    }
    if (PConf && PConf.hooks) {
        PConf.hooks.onRender(syncMirrors);
        PConf.hooks.onRender(askRead);
    }

    var api = {
        ACTS: ACTS, ADD_KEY: ADD_KEY, SHOWS: SHOWS, INTROS: INTROS, SHOW_WHEN: SHOW_WHEN,
        spanText: spanText, everyText: everyText, clockText: clockText,
        summary: summary, listed: listed, wanted: wanted, has: has, syncMirrors: syncMirrors, fieldPicked: fieldPicked,
        title: title, intro: intro, offBlock: offBlock, showInBlock: showInBlock, daysBlock: daysBlock,
        hoursBlock: hoursBlock, addRowBlock: addRowBlock, addOptions: addOptions, addPicked: addPicked,
        removePicked: removePicked, offPicked: offPicked, tickPicked: tickPicked, dayPicked: dayPicked,
        rangeAdded: rangeAdded, rangeRemoved: rangeRemoved, timeOptions: timeOptions, timePicked: timePicked,
        leadOptions: leadOptions, showWhenHint: showWhenHint, whileOnHint: whileOnHint, checkOptions: checkOptions,
        checkHint: checkHint, everyLabel: everyLabel, everyOptions: everyOptions, everyHint: everyHint,
        CARD_WORDS: CARD_WORDS, TIME_LEFT: TIME_LEFT, SECONDS_HINTS: SECONDS_HINTS, presetsBlock: presetsBlock,
        presetPicked: presetPicked, presetAt: presetAt, cardDefault: cardDefault, own: own, toOptions: toOptions,
        toHint: toHint, secondsHint: secondsHint, boldHint: boldHint, flickHint: flickHint, cardCap: cardCap,
        cardName: cardName,
        cardFoot: cardFoot, timesText: timesText, planBlock: planBlock, scheduleChecks: scheduleChecks,
        updatesFoot: updatesFoot, readLine: readLine, permissionNow: permissionNow, allowNow: allowNow
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.CountdownPage = api; }
})();
