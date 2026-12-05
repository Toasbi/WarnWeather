// src/pkjs/alerts/adapter/countdown-source.js
//
// The countdown alerts' plugins, read (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md):
// a lane for each countdown the user keeps that may show (countdown-settings.js wanted: enabled,
// with a slot ticked), on a watch that shows countdowns, in a Pebble app that reads plugins. Each lane
// reads its plugin when its Check when says (countdown-reads.js nextCheckAt), on a read schedule
// of its own (plugin-read-schedule.js), which keeps the record of the last read and what it
// heard (countdown-reads.js heard) in storage, by the kind (KEYS.COUNTDOWN_READS,
// COUNTDOWN_VALUES): a PKJS restart sends the entries again at once, and checks only when due.
//
// The Pebble app's own Calendar pushes its changes instead (liveLane): a subscription stays while
// its countdown may show (plugin-reader.js watch), and runs no other app's script. Its last update
// is held here, so the next event shows once the one before is over, with no update between. It
// subscribes only once the Pebble app says the Calendar permission is granted (plugin-reader.js
// permissionOf, which asks the user nothing), or in a Pebble app that can't say: a subscription
// the user hasn't allowed has the Pebble app ask with a notification on the phone and the watch.
// The settings ask for it while they're open (readForPage), and a lane that waits asks the Pebble
// app again after their read, at a save and at a start, never at a tick.
//
// When what a countdown sends the watch changes, with a read or with the time, the scheduler is
// told (onChange: channel-scheduler.js onCountdownsChanged), which sends every countdown's entries
// (entriesNow) in one message once the channel is free; every close of the settings sends them too.
// A disabled countdown, one in no slot or one no longer kept reads nothing: its lane stops, and
// sends nothing. What storage keeps of a kind no longer kept goes at a start and a save (keepKept);
// a start that takes a value out tells the scheduler too, so the watch loses its entries.
//
// A check faster than the scheduler's minute tick (Timer's 30 s while one runs) runs on a timer of
// the source's own, armed only while such a lane reads (armTimer). Its reads are its own, never
// joined with a Plugin value slot's read of the same plugin. The settings page shows each
// countdown's last reading, the lanes' values handed over as it opens (forPage) with which lanes
// wait for the Pebble app's OK and why (waitsForPage), and has a countdown whose plugin asks for a
// permission read while it is open (readForPage: its lane's value where the lane holds one of the
// same read, else a read of its own, in time for the page's question). Nothing of a plugin's
// answer is logged: it is another app's data.
//
// ES5 only (aplite's JavaScriptCore): var + function, and never *construct* a Promise.

var KEYS = require('../../settings/domain/storage-keys.js');
var platform = require('../../config-ui/lib/platform.js');
var countdownSettings = require('../domain/countdown-settings.js');
var countdownReads = require('../domain/countdown-reads.js');
var countdownChecks = require('../domain/countdown-checks.js');
var countdownEntries = require('../domain/countdown-entries.js');
var pluginReadSchedule = require('../../status-bars/adapter/plugin-read-schedule.js');
var pluginReader = require('../../status-bars/adapter/plugin-reader.js');
var storedJson = require('../../status-bars/adapter/stored-json.js');

/** What the log calls the reads and their storage (never a value: it is another app's data). */
var NAME = 'countdown';

/** The scheduler's tick: a check that comes sooner needs the source's own timer. */
var TICK_MS = 60 * 1000;

/** The failures after which the Calendar's subscription reads nothing more until a save. */
var ENDS = { PLUGIN_UNAVAILABLE: true, INVALID_REQUEST: true };

/** The failure that drops what the Calendar's subscription heard while it stays. */
var REFUSED = 'PERMISSION_DENIED';

/**
 * What a lane whose source asks for a permission knows of it (liveLane): nothing yet, and a query
 * out (plugin-reader.js permissionOf). Its other words are the Pebble app's: 'granted', and
 * 'prompt' or 'denied' (WAITS), or null where the Pebble app has no query.
 */
var NOT_ASKED = 'notAsked';
var ASKING = 'asking';

/** The Pebble app's words on the permission that keep a lane waiting, unsubscribed. */
var WAITS = { prompt: true, denied: true };

/**
 * How long the settings page's read waits for the plugin (readForPage): the page's question is
 * answered "did not answer" after 30 s (page/settings/phone-messages.js), and a read answered after
 * it is lost, so it gives up first.
 */
var PAGE_READ_MS = 25 * 1000;

// init's options: the environment every lane is handed.
var deps = null;
// The lanes, by the countdown's kind: {countdown (as of the last look), schedule}.
var lanes = {};
// When this phone side started: a timer's check with none running is due then.
var startedAt = 0;
// The source's own timer (armTimer), or null while none is set.
var timer = null;

/**
 * @returns {number} Now, in epoch milliseconds (the injected clock).
 */
function nowMs() {
    return +deps.now();
}

/**
 * @returns {string[]} What this app declares, as the Pebble app keys it (plugin-reads.js
 *   declaredKeys); none where init was handed none, so a plugin that names a permission is not read.
 */
function permissions() {
    return Array.isArray(deps.permissions) ? deps.permissions : [];
}

/**
 * @returns {Array<Object>} The countdowns that may show now (countdown-settings.js wanted), in the
 *   Alerts tab's order: none on a watch that shows no countdowns, or in a Pebble app without
 *   plugins.
 */
function wanted() {
    var info = deps.getWatchInfo();
    if (!platform.isCountdownPlatform(info && info.platform) || !pluginReader.available(pluginReader.pebbleOf(deps))) {
        return [];
    }
    return countdownSettings.countdownsOf(deps.getSettings()).filter(countdownSettings.wanted);
}

/**
 * @param {{countdown: Object}} lane A lane, or a countdown in its place (readForPage).
 * @returns {{key: string, request: Object}} What it reads now (countdown-reads.js requestOf, keyOf).
 */
function wantOf(lane) {
    var request = countdownReads.requestOf(lane.countdown, permissions());
    return { key: countdownReads.keyOf(lane.countdown, request), request: request };
}

/**
 * @param {Object} envelope An answer of a countdown's plugin.
 * @param {Object} request The read it answers.
 * @returns {Array<{id: *, readings: Object}>} Its entries in the plugin's order, each with its
 *   reading of every property the read asks for (plugin-reader.js readingOf), as the plugin sent
 *   them: countdown-reads.js heard checks them.
 */
function instancesOf(envelope, request) {
    return pluginReader.instancesOf(envelope).map(function (one, i) {
        var readings = {};
        request.properties.forEach(function (property) {
            readings[property] = pluginReader.readingOf(envelope, property, i);
        });
        return { id: one.id, readings: readings };
    });
}

/**
 * What a countdown keeps of an answer of its plugin (countdown-reads.js heard), its lane's and the
 * settings page's read alike.
 * @param {Object} countdown The countdown. @param {Object} envelope The answer.
 * @param {{key: string, request: Object}} want The read it answers (wantOf).
 * @param {number} at When it was heard. @param {?Object} before The value kept before, or null.
 * @returns {?Object} The value (countdown-reads.js valueOf's); null where no entry counts.
 */
function valueHeard(countdown, envelope, want, at, before) {
    return countdownReads.heard(countdown, want.request, instancesOf(envelope, want.request), at,
        pluginReader.validUntilOf(envelope), before);
}

/**
 * @param {*} a What a countdown sent (shown). @param {*} b What it sends now.
 * @returns {boolean} Whether the two are the same.
 */
function sameShown(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Tell the scheduler the entries may have changed (init's onChange), and set the source's own
 * timer where the change starts a lane's checks sooner than a minute (a timer heard running).
 * @returns {void}
 */
function owe() {
    if (typeof deps.onChange === 'function') { deps.onChange(); }
    armTimer();
}

/**
 * A lane's rules (plugin-read-schedule.js PluginReadSpec), the countdown as of the last look.
 * @param {{countdown: Object, schedule: ?Object}} lane The lane.
 * @returns {Object} The spec.
 */
function laneSpec(lane) {
    var id = lane.countdown.kind.id;
    return {
        name: NAME,
        recordAt: storedJson.entryOf(KEYS.COUNTDOWN_READS, id),
        valueAt: storedJson.entryOf(KEYS.COUNTDOWN_VALUES, id),
        // Until when the plugin said its last answer holds; Check when goes by its own rules.
        timeField: 'validUntil',
        wanted: function () { return wantOf(lane); },
        // With the Night battery saver's hours, which a check On a schedule waits past in its own,
        // and the look's time, which it plans from after a gap.
        nextReadAt: function (record, value, at) {
            return countdownReads.nextCheckAt(lane.countdown, record, value, startedAt,
                countdownChecks.sleepWindow(deps.getSettings()), at);
        },
        heard: function (envelope, want, at) {
            return { time: pluginReader.validUntilOf(envelope),
                value: valueHeard(lane.countdown, envelope, want, at, lane.schedule ? lane.schedule.value() : null) };
        },
        valueOf: function (stored) { return countdownReads.valueOf(stored, lane.countdown); },
        // What the countdown sends the watch: its entries, ended or not (the watch drops those
        // itself), so only a read or a text that changes with the day owes a send.
        shown: function (value, settings, at) {
            var entries = countdownEntries.entriesOf(lane.countdown, value, settings, at);
            return entries.length ? entries : null;
        },
        sameShown: sameShown,
        owe: owe,
        readsInSleep: function (record, value, settings, at) {
            return countdownReads.readsInSleep(lane.countdown, record, value, at, startedAt);
        }
    };
}

/**
 * The lane of a countdown the Pebble app's own plugin pushes (its Calendar's), in
 * plugin-read-schedule.js create's shape (load, onTick, refresh, join, stop, value), with
 * askAgain and waits: a subscription that stays while the countdown may show, made again where
 * what it reads changes, and after it ended at a save only. Each update is the value
 * (countdown-reads.js heard); the last is held, and heard again when the entry kept first is over.
 * A plugin that is gone drops the value and ends the subscription; a refused permission drops the
 * value and keeps it, as the Pebble app answers once the user allows it; any other failure keeps
 * the value.
 *
 * Where its source asks for a permission (countdown-plugins.js permission), the lane first asks
 * the Pebble app what reading it would get (plugin-reader.js permissionOf), which asks the user
 * nothing: it subscribes once the answer is 'granted', or null (a Pebble app with no query, as
 * before it had one). While the Pebble app would ask the user ('prompt'), or the user refused it
 * ('denied'), it waits (WAITS): no subscription, which would have the Pebble app ask with a
 * notification on the phone and the watch, and no value, as a refused one has none. The settings
 * ask for the OK while they're open (countdown-page-read.js). The lane asks at its first look (a
 * start, or the save that made it), and while it waits, again at a save and after a read of the
 * settings page (askAgain), never at a tick; an answer comes too late once the lane stopped, reads
 * another key, or asked again since.
 * @param {{countdown: Object, schedule: ?Object}} lane The lane.
 * @returns {Object} The lane's schedule.
 */
function liveLane(lane) {
    var spec = laneSpec(lane);
    var value = null;
    var shown = null;
    var subscription = null;
    // The key the subscription was made for, and whether it reads nothing more.
    var made = null;
    var ended = false;
    // Its last update, while it stands.
    var last = null;
    var stopped = false;
    // What the lane knows of the permission its source asks for (NOT_ASKED, ASKING, or the Pebble
    // app's answer); null for a source that asks for none, as for a Pebble app with no query.
    var permission = lane.countdown.kind.permission ? NOT_ASKED : null;
    // The queries sent: only the last one's answer is heard.
    var queries = 0;

    /**
     * @param {?Object} next The value heard (countdown-reads.js valueOf's), or null for none.
     * @returns {void}
     */
    function keep(next) {
        var at = nowMs();
        var after;
        if (spec.valueAt.write(next, value, NAME + ': the value')) { value = next; }
        after = spec.shown(value, deps.getSettings(), at);
        if (sameShown(shown, after)) { return; }
        shown = after;
        console.log(NAME + ': ' + (after === null ? 'nothing to show' : 'a new value to show') + '.');
        owe();
    }

    /** @returns {void} The subscription ended, if there is one. */
    function end() {
        var held = subscription;
        subscription = null;
        if (held) { held.unsubscribe(); }
    }

    /**
     * @param {{key: string, request: Object}} want What the lane reads.
     * @returns {void}
     */
    function subscribe(want) {
        end();
        made = want.key;
        ended = false;
        last = null;
        subscription = pluginReader.watch(pluginReader.pebbleOf(deps), want.request, function (envelope) {
            if (stopped) { return; }
            last = envelope;
            keep(spec.heard(envelope, want, nowMs()).value);
        }, function (fail, held) {
            var gone = ENDS[fail.code] === true || !held.live();
            if (stopped) { return; }
            console.log(NAME + ': the plugin failed (' + fail.code + ')' + (gone ? '; read again at the next save.' : '.'));
            if (gone) {
                ended = true;
                held.unsubscribe();
            }
            if (gone || fail.code === REFUSED) {
                last = null;
                keep(null);
            }
        });
    }

    /**
     * @returns {boolean} Whether the lane may subscribe: its source asks for no permission, or the
     *   Pebble app granted it, or has no query (null).
     */
    function allowed() {
        return permission === null || permission === 'granted';
    }

    /**
     * The subscription in line with the permission: made where the lane may read and has none of
     * what it reads (or one that ended, at a save), else none; while it waits (WAITS), no value.
     * @param {{key: string, request: Object}} want What the lane reads.
     * @param {boolean} fromSave Whether the settings were just saved.
     * @returns {void}
     */
    function follow(want, fromSave) {
        if (allowed()) {
            if (made !== want.key || (ended && fromSave)) { subscribe(want); }
            return;
        }
        end();
        made = null;
        if (WAITS[permission] === true) {
            last = null;
            keep(null);
        }
    }

    /**
     * Ask the Pebble app what reading the lane's source would get (plugin-reader.js
     * permissionOf), and follow its answer, unless the lane stopped, reads another key or asked
     * again before it came.
     * @param {{key: string, request: Object}} want What the lane reads.
     * @returns {void}
     */
    function query(want) {
        var sent = ++queries;
        permission = ASKING;
        pluginReader.permissionOf(pluginReader.pebbleOf(deps), lane.countdown.kind.permission, function (state) {
            if (stopped || sent !== queries || wantOf(lane).key !== want.key) { return; }
            permission = state;
            console.log(NAME + ': the permission is ' + (state === null ? 'not known' : state) + '.');
            follow(want, false);
        });
    }

    /**
     * A look, a tick's or a save's: the subscription in line with what the lane reads and with
     * the permission (asked at the first look, and again at a save while it waits), the last
     * update heard again once the entry kept first is over, and what changed with the time owed.
     * @param {boolean} fromSave Whether the settings were just saved.
     * @returns {void}
     */
    function look(fromSave) {
        var want = wantOf(lane);
        var at;
        var now;
        if (stopped) { return; }
        if (value && value.source !== want.key) { keep(null); }
        if (permission === NOT_ASKED || (fromSave && !allowed())) { query(want); }
        follow(want, fromSave);
        at = nowMs();
        if (last && value && countdownReads.showsUntil(value.items[0]) <= at) {
            keep(spec.heard(last, want, at).value);
        }
        now = spec.shown(value, deps.getSettings(), at);
        if (!fromSave && !sameShown(shown, now)) { owe(); }
        shown = now;
    }

    return {
        // The environment is the source's own (init): nothing of it is the lane's.
        load: function () {
            value = spec.valueOf(spec.valueAt.read());
            shown = null;
            stopped = false;
        },
        onTick: function () { look(false); },
        refresh: function () { look(true); },
        join: function () {},
        stop: function () {
            stopped = true;
            end();
        },
        value: function () { return value; },
        // After a read of the settings page: a waiting lane asks the Pebble app again.
        askAgain: function () {
            if (!stopped && permission !== NOT_ASKED && !allowed()) { query(wantOf(lane)); }
        },
        // Why it waits: 'prompt' or 'denied' (WAITS); null where it doesn't.
        waits: function () { return WAITS[permission] === true ? permission : null; },
        // Whether it has yet to hear the Pebble app on the permission (NOT_ASKED, ASKING).
        unheard: function () { return permission === NOT_ASKED || permission === ASKING; }
    };
}

/**
 * Keep in storage only what the countdowns the user keeps read (countdown-settings.js listOf),
 * shown or not: one added again reads at once.
 * @param {?Object} settings Settings.
 * @returns {boolean} Whether a value went, whose entries the watch may still hold.
 */
function keepKept(settings) {
    var kept = countdownSettings.listOf(settings);
    var gone = storedJson.keepOnly(KEYS.COUNTDOWN_VALUES, kept, NAME + ': the values');
    storedJson.keepOnly(KEYS.COUNTDOWN_READS, kept, NAME + ': the times of the reads');
    return gone;
}

/**
 * Set the source's own timer where a lane reads sooner than the scheduler's tick: a lane checked
 * more often than a minute (Timer's 30 s) while it checks that often (countdown-reads.js
 * nextCheckAt: a timer with none running waits for the tick). Each firing is a look; one timer at
 * a time, so a look while it is set leaves it.
 * @returns {void}
 */
function armTimer() {
    var soonest = null;
    if (timer !== null || typeof deps.setTimeout !== 'function') { return; }
    Object.keys(lanes).forEach(function (id) {
        var c = lanes[id].countdown;
        var every = c.every * 1000;
        if (c.kind.live || every >= TICK_MS) { return; }
        if (c.check === 'auto' && c.kind.show === 'active' && !lanes[id].schedule.value()) { return; }
        soonest = soonest === null ? every : Math.min(soonest, every);
    });
    if (soonest === null) { return; }
    timer = deps.setTimeout(function () {
        timer = null;
        look(false);
    }, soonest);
}

/**
 * A look: bring the lanes in line with the countdowns that may show now. A lane whose countdown no
 * longer may stops, what storage keeps of it left (a save takes out what is no longer kept:
 * keepKept); one is made for a countdown that may show now, with what storage keeps of it; each
 * takes its countdown as the settings have it now and reads when a read is due.
 * @param {boolean} fromSave Whether the settings were just saved.
 * @returns {void}
 */
function look(fromSave) {
    var now = wanted();
    var ids = now.map(function (countdown) { return countdown.kind.id; });
    Object.keys(lanes).forEach(function (id) {
        if (ids.indexOf(id) !== -1) { return; }
        lanes[id].schedule.stop();
        delete lanes[id];
    });
    if (fromSave) { keepKept(deps.getSettings()); }
    now.forEach(function (countdown) {
        var id = countdown.kind.id;
        var lane = lanes[id];
        if (!lane) {
            lane = lanes[id] = { countdown: countdown, schedule: null };
            lane.schedule = countdown.kind.live ? liveLane(lane) : pluginReadSchedule.create(laneSpec(lane));
            lane.schedule.load(deps);
        }
        lane.countdown = countdown;
        if (fromSave) { lane.schedule.refresh(); } else { lane.schedule.onTick(); }
    });
    armTimer();
}

/**
 * Wire the source up and take the first look: a lane for each countdown that may show, with what
 * storage keeps of it. Call once, from the 'ready' handler. Re-calling starts afresh from storage,
 * which is what the tests rely on.
 * @param {Object} options plugin-read-schedule.js init's options (getSettings, getWatchInfo, now,
 *   and the Pebble object and a read's timers for the tests), with what this app declares
 *   (permissions: plugin-reads.js declaredKeys), the host's timer for the checks sooner than a
 *   minute (setTimeout), and what to tell when the entries may have changed (onChange).
 * @returns {void}
 */
function init(options) {
    var dropped;
    pluginReadSchedule.checkOptions(options, NAME);
    Object.keys(lanes).forEach(function (id) { lanes[id].schedule.stop(); });
    deps = options;
    lanes = {};
    timer = null;
    startedAt = nowMs();
    dropped = keepKept(deps.getSettings());
    look(false);
    // A countdown no longer kept (an update took it off the list) left its entries on the watch: a
    // save sends the entries, a start only where something is owed.
    if (dropped) { owe(); }
}

/**
 * The entries the watch should hold now (countdown-wire.js payloadFor): each countdown's that may
 * show (countdown-entries.js entriesOf), in the Alerts tab's order, those that have not ended.
 * @returns {Array<Object>} The entries; none before init.
 */
function entriesNow() {
    var at;
    var settings;
    var out = [];
    if (!deps) { return out; }
    at = nowMs();
    settings = deps.getSettings();
    wanted().forEach(function (countdown) {
        var lane = Object.prototype.hasOwnProperty.call(lanes, countdown.kind.id) ? lanes[countdown.kind.id] : null;
        if (!lane) { return; }
        countdownEntries.entriesOf(countdown, lane.schedule.value(), settings, at).forEach(function (entry) {
            if (entry.until * 1000 > at) { out.push(entry); }
        });
    });
    return out;
}

/**
 * The values last heard of the countdowns that may show, for the settings page as it asks for its
 * plugins (status-bars/adapter/plugin-value-page-list.js; the page keeps them as
 * userData.countdownValues and shows each countdown's last reading): each lane's value
 * (countdown-reads.js valueOf's), by the countdown's kind. Another app's data: never logged.
 * @returns {Object<string, Object>} The values; {} for none, and before init.
 */
function forPage() {
    var out = {};
    Object.keys(lanes).forEach(function (id) {
        var value = lanes[id].schedule.value();
        if (value) { out[id] = value; }
    });
    return out;
}

/**
 * Which countdowns wait for the Pebble app's OK to read their source (liveLane), for the settings
 * page as it asks for its plugins (status-bars/adapter/plugin-value-page-list.js; the page keeps
 * them as userData.countdownWaits): 'prompt' where reading would have the Pebble app ask the user,
 * 'denied' where the user refused it, by the countdown's kind.
 * @returns {Object<string, string>} The waits; {} for none, and before init.
 */
function waitsForPage() {
    var out = {};
    Object.keys(lanes).forEach(function (id) {
        var why = typeof lanes[id].schedule.waits === 'function' ? lanes[id].schedule.waits() : null;
        if (why) { out[id] = why; }
    });
    return out;
}

/**
 * Which countdowns' lanes have yet to hear the Pebble app on the permission their source asks
 * for (liveLane: not asked yet, or the query out), for the settings page's warnings: whether such
 * a countdown waits for the user's OK isn't known yet (notices/domain/warnings.js).
 * @returns {string[]} The countdowns' kinds; [] for none, and before init.
 */
function unheardForPage() {
    return Object.keys(lanes).filter(function (id) {
        return typeof lanes[id].schedule.unheard === 'function' && lanes[id].schedule.unheard();
    });
}

/**
 * After a read of the settings page, a countdown's lane that waits for the Pebble app's OK asks
 * it again (liveLane askAgain): the Pebble app may just have asked the user for it.
 * @param {string} id The countdown's kind.
 * @returns {void}
 */
function askAgain(id) {
    var lane = Object.prototype.hasOwnProperty.call(lanes, id) ? lanes[id] : null;
    if (lane && typeof lane.schedule.askAgain === 'function') { lane.schedule.askAgain(); }
}

/**
 * A countdown's value for the settings page (countdown-page-read.js): its lane's, where its lane
 * holds one of what the page's countdown reads (countdown-reads.js keyOf); else its plugin read now,
 * once (plugin-reader.js readOnce), with the read its lane makes (countdown-reads.js requestOf),
 * heard as its lane hears it, PAGE_READ_MS at most. Its lane, if it has one, is left as it is,
 * but one that waits for the Pebble app's OK asks again after the read, whatever its outcome
 * (askAgain). Another app's data: never logged.
 * @param {Object} countdown The countdown as the page has it (countdown-settings.js Countdown).
 * @param {function(?Object, ?string): void} done Called once: with its value (countdown-reads.js
 *   valueOf's; no entry where none counts) and null, or with null and the failure's code
 *   (plugin-reader.js; PLUGIN_UNAVAILABLE before init).
 * @returns {void}
 */
function readForPage(countdown, done) {
    var want;
    var held;
    if (!deps) {
        done(null, 'PLUGIN_UNAVAILABLE');
        return;
    }
    want = wantOf({ countdown: countdown });
    held = Object.prototype.hasOwnProperty.call(lanes, countdown.kind.id)
        ? lanes[countdown.kind.id].schedule.value() : null;
    if (held && held.source === want.key) {
        done(held, null);
        return;
    }
    pluginReader.readOnce(pluginReader.pebbleOf(deps), want.request, function (envelope, fail) {
        var at = nowMs();
        if (!envelope) {
            done(null, fail.code);
        } else {
            done(valueHeard(countdown, envelope, want, at, null)
                || { source: want.key, at: at, validUntil: pluginReader.validUntilOf(envelope), items: [] }, null);
        }
        askAgain(countdown.kind.id);
    }, Object.assign({}, deps.timers, { timeoutMs: PAGE_READ_MS }));
}

module.exports = {
    PAGE_READ_MS: PAGE_READ_MS,
    init: init,
    // Per-minute hook, driven by the channel scheduler's tick: reads a plugin once its check is due.
    onTick: function () { if (deps) { look(false); } },
    // The settings were saved: a countdown just enabled or changed is read at once.
    refresh: function () { if (deps) { look(true); } },
    entriesNow: entriesNow,
    forPage: forPage,
    waitsForPage: waitsForPage,
    unheardForPage: unheardForPage,
    readForPage: readForPage
};
