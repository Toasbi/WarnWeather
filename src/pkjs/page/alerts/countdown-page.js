// src/pkjs/page/alerts/countdown-page.js — ES5, WebView. The Alerts tab's Countdowns on the
// settings page (countdown-schema.js; docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md):
// the card's rows (what each countdown shows when and where), Add a plugin countdown's list,
// and the dialog each countdown opens for itself, naming its setting to these resolvers, blocks
// and actions (args.key: 'countdownTimer').
//
// A countdown keeps its fields packed in its one setting (countdown-settings.js formatFields).
// The dialog's rows that the engine draws (Replace slot text, Show when, While it's on, Check
// when, the interval, the time ranges' pickers) are page-only mirrors of them: every render
// fills them from the packed fields (syncMirrors), and each one's change packs the countdown
// again (fieldPicked). The rest the dialog's blocks draw from the packed fields themselves, each
// tap an action: Off for now, Show in (the bars and their slots, numbered in the order ticked),
// On a schedule's days and time ranges. A field left at its default is stored as nothing, and so
// is the list of the countdowns kept while it is the one a new install starts with.
//
// The words are written here once for every countdown: what each kind shows (SHOWS, the canvas's
// words for Add a plugin countdown), each dialog's intro (INTROS) and its hints, verb first.
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings page
// (scripts/build-config-page.js APP_FILES, after countdown-settings.js, on-demand.js, screens.js
// and alerts-page.js, which it binds while its body runs; window.CountdownPage).
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var plugins = node ? require('../../alerts/domain/countdown-plugins.js') : window.CountdownPlugins;
    var settings = node ? require('../../alerts/domain/countdown-settings.js') : window.CountdownSettings;
    var onDemand = node ? require('../../status-bars/domain/on-demand.js') : window.OnDemand;
    var screens = node ? require('../../layout/domain/screens.js') : window.Screens;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;

    var KINDS = plugins.KINDS;
    var keyOf = settings.keyOf;
    var DIALOG = 'countdown';
    var ADD_KEY = 'countdownAddKind';
    var HOURS_MAX = settings.HOURS_MAX;
    var DAY_MIN = 24 * 60;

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
        calendarEnhanced: 'Shows your next event, from your iCal links too',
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
        timer: '24\'', pomodoro: 'Focus 12\'', calendar: 'Dentist 25\'', calendarEnhanced: 'Dentist 25\'',
        countdowns: 'Party 2h10\'', flights: 'LX318 1h40\'', swissTrains: 'Bern 12\'', stroyCommute: 'M4 3\'',
        laLiga: 'BAR-RMA 45\'', tide: 'High 1h20\'', ukGrid: 'Cheap 35\'', inpostor: 'Parcel 2h05\''
    };

    // Each dialog's intro: what it shows, where and when.
    var INTROS = {
        timer: 'Shows the time left on your timer in a status bar while it’s active.',
        pomodoro: 'Shows the time left in your focus or break in a status bar while one is active.',
        calendar: 'Shows your next event and the time until it starts, in a status bar, from a time you set. '
            + 'While it’s on, the time until it ends.',
        calendarEnhanced: 'Shows your next event from Calendar Enhanced, which reads your iCal links too, and the '
            + 'time until it starts, in a status bar, from a time you set. While it’s on, the time until it ends.',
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
        calendarEnhanced: 'Before your next event starts. All-day events don’t count.',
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
        calendar: 'your next event', calendarEnhanced: 'your next event', countdowns: 'the date you set',
        'flights.departs_at': 'take-off', 'flights.arrives_at': 'landing', laLiga: 'kick-off',
        'tide.next_high': 'high water', 'tide.next_low': 'low water',
        'ukGrid.cheapest_time': 'the cheapest half-hour', 'ukGrid.greenest_time': 'the greenest half-hour',
        inpostor: 'the collection deadline'
    };
    var ACTIVE = { timer: 'a timer', pomodoro: 'a focus or a break' };

    // What a check while it shows catches, for Automatic's interval.
    var CATCHES = {
        timer: 'Catches a pause, a stop, or another timer.',
        pomodoro: 'Catches a pause, a stop, or the next phase.',
        flights: 'Catches a delay or a new gate.'
    };

    // The card's last line, and Show in's note.
    var FOOT = 'Countdowns come from plugins on your phone. Each one shows the time left until something its '
        + 'plugin tracks, like a timer ending or your next train.';
    var SHOW_IN_NOTE = 'Select the slots in the order it should use them. It shows in the first and spreads into '
        + 'the next when its text needs more room. With all 3 selected, it can fill the bar. With none selected, '
        + 'it shows nowhere and WarnWeather doesn’t read its plugin.';
    var OFF_HINT = 'Its slots and settings stay as they are. WarnWeather doesn’t read its plugin meanwhile.';
    var LIVE_NOTE = 'When you add, move, or delete an event, your watch knows within a minute. It counts the '
        + 'minutes down itself.';
    var NOT_PLACED = 'Not in any status bar';
    var PLACE = 'in the slot’s place';

    // While it's on's choices, and the hint each shows.
    var WHILE_ONS = [['Time left', 'left'], ['End time', 'end'], ['Hide', 'hide']];
    var WHILE_ON_HINTS = {
        left: 'Shows the time until it ends, like <b>Dentist 12\' left</b>.',
        end: 'Shows when it ends, like <b>Dentist to 14:30</b>.',
        hide: 'It goes when the event starts.'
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
        removeRange: 'countdownHoursRemove', remove: 'countdownRemove'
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
     * @returns {boolean} Whether it shows anywhere: on, in a slot of a bar the watch draws.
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
            + (countdown.whileOn && countdown.whileOn !== 'hide' ? ' until it ends' : '');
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
     * it shows; Off for now, or that it is in no status bar.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{id: string}} args The row's kind.
     * @returns {string} HTML.
     */
    function summary(S, env, args) {
        var countdown = settings.countdownOf(S, args.id);
        if (!countdown) { return ''; }
        if (!placedIn(S, env, countdown).length) { return NOT_PLACED; }
        if (countdown.off) { return 'Off for now · ' + whereText(S, env, countdown, false); }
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
     *   when from a time before), 'active' (while it's active), 'end' (While it's on), 'checks'
     *   (Check when and its interval), 'live' (a plugin of the Pebble app's own), 'hours' (days
     *   and time ranges: On a schedule, or a countdown that shows only in its hours).
     * @returns {boolean}
     */
    function has(S, env, args) {
        var kind = kindByKey(args.key);
        if (!kind) { return false; }
        switch (args.what) {
        case 'lead': return kind.lead !== null;
        case 'active': return kind.show === 'active';
        case 'end': return kind.end !== null;
        case 'checks': return kind.check !== null;
        case 'live': return kind.live;
        case 'hours': return kind.show === 'hours' || (kind.check !== null && countdownAt(S, args.key).check === 'schedule');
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
            for (var n = 1; n <= HOURS_MAX; n++) {
                var range = countdown.hours[n - 1];
                S[key + 'From' + n] = range ? String(range[0]) : '';
                S[key + 'To' + n] = range ? String(range[1]) : '';
            }
        });
    }

    /**
     * A change of one of a dialog's page-only rows (onChange 'countdownField'): its field, packed.
     * A value the field can't hold changes nothing.
     * @param {Object} S Settings. @param {*} oldV Before. @param {*} newV The value picked.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{key: string, field: string}} args The countdown and the field.
     * @returns {void}
     */
    function fieldPicked(S, oldV, newV, env, key, args) {
        var countdown = countdownAt(S, args.key);
        var n = Number(newV);
        if (!countdown) { return; }
        if (args.field === 'replace') {
            countdown.replace = Boolean(newV);
        } else if (args.field === 'lead' && countdown.lead !== null && n >= 1 && n <= plugins.LEAD_MAX) {
            countdown.lead = n;
        } else if (args.field === 'whileOn' && countdown.whileOn !== null && plugins.WHILE_ON.indexOf(newV) !== -1) {
            countdown.whileOn = newV;
        } else if (args.field === 'check' && countdown.check !== null && plugins.CHECKS.indexOf(newV) !== -1) {
            countdown.check = newV;
        } else if (args.field === 'every' && countdown.check !== null && n >= plugins.fastestOf(countdown.kind)
            && n <= plugins.EVERY_MAX) {
            countdown.every = n;
        } else {
            return;
        }
        store(S, countdown);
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
     * Off for now (block 'countdownOff'): a tick under the intro; ticked, the countdown shows
     * nowhere and keeps its slots and settings.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} userData Page userData.
     * @param {{key: string}} args The dialog's countdown.
     * @returns {string} HTML.
     */
    function offBlock(S, env, userData, args) {
        var countdown = countdownAt(S, args.key);
        if (!countdown) { return ''; }
        return '<div class="row chk-opt"><span class="lft"><span class="lbl">Off for now</span><span class="hint">'
            + html.esc(OFF_HINT) + '</span></span><span class="chk-ticks">' + tickButton({
                on: countdown.off, label: 'Off for now', act: ACTS.off, arg: args.key, number: 0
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
     * kind's, and its dialog closes.
     * @param {string} key The countdown's setting. @param {Object} S Settings.
     * @returns {?{back: boolean}} Step back from the dialog; null for no countdown.
     */
    function removePicked(key, S) {
        var kind = kindByKey(key);
        if (!kind) { return null; }
        storeList(S, settings.listOf(S).filter(function (id) { return id !== kind.id; }));
        S[key] = undefined;
        return { back: true };
    }

    /**
     * Off for now's tick (action 'countdownOff').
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
     * @returns {Array<Array>} [label, value, meta] options.
     */
    function checkOptions(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var every;
        var active;
        if (!countdown || countdown.check === null) { return []; }
        every = everyText(countdown.every).toLowerCase();
        active = countdown.kind.show === 'active';
        return [
            ['Automatic', 'auto', { desc: active
                ? 'While ' + ACTIVE[countdown.kind.id] + ' is active, ' + every + '. With none, when your watchface '
                    + 'comes back on screen, and every 15 min.'
                : 'More often as it comes nearer: twice a day with nothing coming, at most 6 h apart once something '
                    + 'is, and ' + every + ' while it shows. None in your Battery saver hours unless it shows then.' }],
            ['On a schedule', 'schedule', { desc: 'Only on the days and in the hours you set, ' + every + '. For a '
                + 'train or tram you take at set times.' }],
            ['All the time', 'always', { desc: html.capitalize(every) + ', all day. Uses the most phone battery.' }]
        ];
    }

    /**
     * Check when's hint (hint resolver 'countdownCheckHint'): what a check costs.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} HTML.
     */
    function checkHint(S, env, args) {
        var countdown = countdownAt(S, args.key);
        var name;
        if (!countdown || countdown.check === null) { return ''; }
        name = html.esc(countdown.kind.name);
        if (countdown.kind.show === 'active') { return 'Checking ' + name + ' uses next to no phone battery.'; }
        return 'Each check runs ' + name + ' on your phone and uses its battery'
            + (countdown.check === 'schedule' ? ', so it checks only on the days and in the hours you set.' : '.');
    }

    /**
     * The interval's label (labelFrom 'countdownEveryLabel'): Check interval, or for Automatic the
     * interval while it shows (while a timer is active).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{key: string}} args The
     *   dialog's countdown.
     * @returns {string} Plain text.
     */
    function everyLabel(S, env, args) {
        var countdown = countdownAt(S, args.key);
        if (!countdown || countdown.check !== 'auto') { return 'Check interval'; }
        return countdown.kind.show === 'active' ? 'Interval while active' : 'Interval while shown';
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
        if (!countdown || countdown.check === null) { return []; }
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
        if (!countdown || countdown.check === null) { return ''; }
        kind = countdown.kind;
        return (countdown.check === 'auto' && CATCHES[kind.id] ? CATCHES[kind.id] + ' ' : '')
            + everyText(plugins.fastestOf(kind)) + ' at most, as often as ' + html.esc(kind.name)
            + ' lets the Pebble app ask.';
    }

    if (PConf && PConf.optionsResolvers) {
        PConf.hintResolvers.register('countdownSummary', summary);
        PConf.whenResolvers.register('countdownListed', listed);
        PConf.whenResolvers.register('countdownWanted', wanted);
        PConf.whenResolvers.register('countdownHas', has);
        PConf.hintResolvers.register('countdownFoot', function () { return html.esc(FOOT); });
        PConf.hintResolvers.register('countdownShowInNote', function () { return html.esc(SHOW_IN_NOTE); });
        PConf.hintResolvers.register('countdownLiveNote', function () { return html.esc(LIVE_NOTE); });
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
    }
    if (PConf && PConf.actions) {
        PConf.actions[ACTS.off] = offPicked;
        PConf.actions[ACTS.tick] = tickPicked;
        PConf.actions[ACTS.day] = dayPicked;
        PConf.actions[ACTS.addRange] = rangeAdded;
        PConf.actions[ACTS.removeRange] = rangeRemoved;
        PConf.actions[ACTS.remove] = removePicked;
    }
    if (PConf && PConf.hooks) {
        PConf.hooks.onRender(syncMirrors);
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
        checkHint: checkHint, everyLabel: everyLabel, everyOptions: everyOptions, everyHint: everyHint
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.CountdownPage = api; }
})();
