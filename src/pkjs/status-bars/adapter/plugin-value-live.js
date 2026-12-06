// src/pkjs/status-bars/adapter/plugin-value-live.js
//
// The values of the Pebble app's own plugins (the Phone's, the Calendar's, Music's, the watch's:
// plugin-values.js isBuiltIn) that the Plugin value slots show, read live. The Pebble app pushes
// what such a plugin serves whenever it changes, and reading it runs no other app's script, so a
// subscription stays for as long as a slot of a bar the watch is sent shows one of its values
// (plugin-reader.js watch): one for each of the plugin's items, however many of its values the
// slots show, ended when none does. Another app's plugin is read once at a time instead
// (plugin-read-schedule.js), and so is a complication: the Pebble app picks its plugin.
//
// Each live lane (plugin-value-source.js: one for each source) keeps the value an update brings
// of its source, in storage too, so a PKJS restart shows it at once. It is written only when its
// reading changed, or an hour on (KEPT_FRESH_MS), so the value a restart finds is never so old
// that it no longer shows. When what its slots show changes, the watch is owed the status that
// shows it: at the re-bake's next tick, so updates that come close together are one send, and
// after the Night battery saver's window (status-rebake.js oweStatus); the first update after a
// save a moment after it, as the user waits at the phone.
//
// While its subscription stands, a value is as new as now, however long ago its last update
// came: the plugin pushes when it changes. A plugin that is not there, or a subscription that
// could not start, drops the values and ends it; it is made again at the next save or PKJS start,
// never at a tick, so a plugin that is gone is not asked every minute. A refused permission drops
// them too, and the subscription stays: the Pebble app answers it once the user allows it. Any
// other failure keeps them. Nothing of a value is logged: it is another app's data.
//
// A refusal is kept as a fact too, in the record of the source's reads (storage-keys.js
// PLUGIN_VALUE_READS, as plugin-reads.js recordOf has it: its code and when it came, never a value),
// from the first failure that brings it until an update says the plugin may be read: the settings
// page warns of it (notices/domain/warnings.js), as it warns of another app's plugin refused.
//
// ES5 only (aplite's JavaScriptCore): var + function, and never *construct* a Promise.

var statusRebake = require('../application/status-rebake.js');
var pluginValues = require('../domain/plugin-values.js');
var pluginValueReads = require('../domain/plugin-value-reads.js');
var pluginReads = require('../domain/plugin-reads.js');
var pluginReader = require('./plugin-reader.js');

/** What the log calls the subscriptions (never a value: it is another app's data). */
var NAME = 'plugin-value';

/**
 * How long a value that its updates bring again unchanged goes before its time is written
 * again: the value a restart finds in storage is never older, and still shows
 * (plugin-values.js shownFrom keeps a value three hours at least).
 */
var KEPT_FRESH_MS = 60 * 60 * 1000;

/** The failures after which a subscription reads nothing more: no such plugin, or no such source of it. */
var ENDS = { PLUGIN_UNAVAILABLE: true, INVALID_REQUEST: true };

/** The failure that drops the values while the subscription stays: the user refused a permission. */
var REFUSED = 'PERMISSION_DENIED';

// The subscriptions, by the plugin's item they read (plugin-reader.js itemOf): {made (what it
// was made with: madeOf), subscription, lanes (the schedules each update is handed), last (the
// last update, for a lane that comes later), failed (the failure it ended with, or the refusal it
// stands with since its last update, {code, ends}: for a lane that comes later), waited (whether a
// save made it, and no update came yet), ended (it reads nothing more)}.
var watches = {};

/**
 * @param {Object} source A lane's source (plugin-values.js sourceOf).
 * @returns {boolean} Whether it is read live (plugin-values.js readsLive), as the settings page
 *   tells it: a value of one of the Pebble app's own plugins, and no complication.
 */
function isLive(source) {
    return pluginValues.readsLive(source);
}

/**
 * Call fn on each lane, on the ones after a lane it throws on too: the throw goes on once it ran
 * on them all, so an update that one lane cannot take still reaches the others.
 * @param {Array<Object>} lanes The lanes' schedules.
 * @param {function(Object): void} fn The call.
 * @returns {void}
 */
function handEach(lanes, fn) {
    if (!lanes.length) { return; }
    try {
        fn(lanes[0]);
    }
    finally {
        handEach(lanes.slice(1), fn);
    }
}

/**
 * A live lane's schedule, in plugin-read-schedule.js create's shape (load, onTick, refresh, join,
 * stop, value), with what its item's subscription hands it (hear, fail).
 * @param {Object} spec The lane's rules (plugin-value-source.js laneSpec): its name for the log,
 *   where its value is kept (valueAt) and how a stored one is checked (valueOf), where the record
 *   of its reads is kept (recordAt) and the time it keeps beside `at` (timeField), what it reads
 *   (wanted), what an update brings of it (heard), and what its slots show of it (shown,
 *   sameShown).
 * @returns {Object} The schedule.
 */
function create(spec) {
    var deps = null;
    // The value last heard (spec.valueOf's), or null for none.
    var value = null;
    // The refusal kept (a record whose code is REFUSED), or null for none.
    var refusal = null;
    // What the slots showed of it at the last look or update (spec.shown); not known at a load.
    var shown = null;
    // Heard from since its subscription was made, and not dropped since: the value is as new as now.
    var standing = false;
    // No slot shows its source any more (stop): an update still on its way goes nowhere.
    var stopped = false;

    /**
     * @returns {number} Now, in epoch milliseconds (the injected clock).
     */
    function nowMs() {
        return +deps.now();
    }

    /**
     * @param {number} at An instant, in epoch milliseconds.
     * @returns {?Object} The value at it: as new as the instant while the lane stands.
     */
    function valueAt(at) {
        return value && standing ? Object.assign({}, value, { at: at }) : value;
    }

    /**
     * Keep a value (or none), and tell the watch when that changes what its slots show. The
     * same reading again writes nothing until KEPT_FRESH_MS after the time kept with it.
     * @param {?Object} next The value an update brings (spec.valueOf's), or null for none.
     * @param {boolean} waitedFor Whether the user waits for it at the phone (a save's first
     *   update), so the status it owes is paid soon (status-rebake.js oweStatus).
     * @returns {void}
     */
    function keep(next, waitedFor) {
        var at = nowMs();
        var after;
        if (next && value && next.source === value.source && next.validUntil === value.validUntil
                && pluginValueReads.sameReading(next.reading, value.reading) && at - value.at < KEPT_FRESH_MS) {
            next = value;
        }
        if (spec.valueAt.write(next, value, spec.name + ': the value')) { value = next; }
        after = spec.shown(valueAt(at), deps.getSettings(), at);
        if (spec.sameShown(shown, after)) { return; }
        shown = after;
        console.log(spec.name + ': ' + (after === null ? 'nothing to show' : 'a new value to show') + '.');
        statusRebake.oweStatus(waitedFor);
    }

    /**
     * Keep the refusal the subscription brought, from the first failure that brings it: the Pebble
     * app may answer each subscription made again so, which changes nothing.
     * @returns {void}
     */
    function refuse() {
        var record;
        if (refusal) { return; }
        record = { source: spec.wanted().key, at: nowMs(), failures: 1, code: REFUSED };
        record[spec.timeField] = null;
        if (spec.recordAt.write(record, null, spec.name + ': the refusal')) { refusal = record; }
    }

    /**
     * An update came: the plugin may be read, and the refusal kept goes.
     * @returns {void}
     */
    function allow() {
        if (refusal && spec.recordAt.write(null, refusal, spec.name + ': the refusal')) { refusal = null; }
    }

    /**
     * A look, a tick's or a save's: a source with nothing to read under it drops its value at
     * once, and what the slots show changed with the time (a moment's day at a midnight, a value
     * no update keeps new grown too old) owes the watch the status that shows it. A save sends
     * its own.
     * @param {boolean} fromSave Whether the settings were just saved.
     * @returns {void}
     */
    function look(fromSave) {
        var at;
        var now;
        if (stopped) { return; }
        if (!spec.wanted().request) {
            standing = false;
            if (value) { keep(null, false); }
        }
        at = nowMs();
        now = spec.shown(valueAt(at), deps.getSettings(), at);
        if (!fromSave && !spec.sameShown(shown, now)) { statusRebake.oweStatus(false); }
        shown = now;
    }

    return {
        /**
         * Wire the lane up with the value storage keeps, and take no look yet.
         * @param {Object} options plugin-value-source.js init's options (getSettings, now).
         * @returns {void}
         */
        load: function (options) {
            var kept;
            deps = options;
            value = spec.valueOf(spec.valueAt.read());
            kept = pluginReads.recordOf(spec.recordAt.read(), spec.timeField);
            refusal = kept && kept.code === REFUSED ? kept : null;
            shown = null;
            standing = false;
            stopped = false;
        },
        onTick: function () { look(false); },
        refresh: function () { look(true); },
        // Its subscription runs no other app's script: nothing to read with another read.
        join: function () {},
        stop: function () {
            stopped = true;
            standing = false;
        },
        value: function () { return valueAt(nowMs()); },
        /**
         * An update of its item: the value it brings of the lane's source, which stands from now.
         * @param {Object} envelope The update. @param {boolean} waitedFor keep's.
         * @returns {void}
         */
        hear: function (envelope, waitedFor) {
            if (stopped) { return; }
            standing = true;
            allow();
            keep(spec.heard(envelope, spec.wanted(), nowMs()).value, waitedFor);
        },
        /**
         * A failure of its item's subscription: a plugin that is gone, or a refused permission,
         * drops the value, and a refusal is kept (refuse); any other keeps the value.
         * @param {string} code The failure's code. @param {boolean} ends Whether the
         *   subscription reads nothing more.
         * @returns {void}
         */
        fail: function (code, ends) {
            if (stopped || (!ends && code !== REFUSED)) { return; }
            standing = false;
            if (code === REFUSED) { refuse(); }
            keep(null, false);
        }
    };
}

/**
 * @param {Object} request A subscription's request (plugin-reader.js together).
 * @returns {string} What the Pebble app is asked with it: two requests that ask the same are one
 *   subscription, whatever order their properties come in.
 */
function madeOf(request) {
    return JSON.stringify([request.plugin || '', request.category, request.item, request.properties.slice().sort(),
        request.limit || 1]);
}

/**
 * End an item's subscription, if it has one.
 * @param {string} item The item (plugin-reader.js itemOf).
 * @returns {void}
 */
function end(item) {
    var watch = watches[item];
    if (!watch) { return; }
    delete watches[item];
    if (watch.subscription) { watch.subscription.unsubscribe(); }
}

/**
 * Subscribe to an item for its lanes: each update is handed to every lane of the item as it is
 * then, and so is each failure.
 * @param {string} item The item (plugin-reader.js itemOf).
 * @param {Object} request What its lanes read of it (plugin-reader.js together).
 * @param {Array<Object>} lanes Their schedules.
 * @param {boolean} fromSave Whether a save makes it: its first update is paid soon.
 * @param {Object} deps The environment the lanes were handed (the Pebble object among it).
 * @returns {void}
 */
function subscribe(item, request, lanes, fromSave, deps) {
    var watch = { made: madeOf(request), subscription: null, lanes: lanes, last: null, failed: null,
        waited: fromSave, ended: false };
    watches[item] = watch;
    watch.subscription = pluginReader.watch(pluginReader.pebbleOf(deps), request, function (envelope) {
        var waited = watch.waited;
        watch.waited = false;
        watch.last = envelope;
        watch.failed = null;
        handEach(watch.lanes, function (lane) { lane.hear(envelope, waited); });
    }, function (fail, held) {
        var ends = ENDS[fail.code] === true || !held.live();
        console.log(NAME + ': the plugin failed (' + fail.code + ')'
            + (ends ? '; read again at the next save.' : '.'));
        if (ends) {
            watch.ended = true;
            held.unsubscribe();
        }
        if (ends || fail.code === REFUSED) {
            watch.last = null;
            watch.failed = { code: fail.code, ends: ends };
        }
        handEach(watch.lanes, function (lane) { lane.fail(fail.code, ends); });
    });
}

/**
 * Bring the subscriptions in line with the live lanes: one for each plugin item they read, asking
 * for every property they read of it and as many instances as the furthest place they read
 * (plugin-reader.js together). It is made again where they ask for another than it was made
 * with, and, after it ended, at a save only; it ends where no lane reads its item any more. A
 * lane that comes to an item already read hears its last update at once, or the failure it ended
 * with, or the refusal it stands with.
 * @param {Array<{schedule: Object, want: {key: string, request: ?Object}}>} reads The live lanes
 *   and what each reads now (plugin-value-source.js readOf); one with no request reads nothing.
 * @param {boolean} fromSave Whether the settings were just saved.
 * @param {Object} deps The environment the lanes were handed (the Pebble object among it).
 * @returns {void}
 */
function sync(reads, fromSave, deps) {
    var byItem = {};
    reads.forEach(function (read) {
        var item = read.want.request ? pluginReader.itemOf(read.want.request) : null;
        if (item === null) { return; }
        if (!Object.prototype.hasOwnProperty.call(byItem, item)) { byItem[item] = []; }
        byItem[item].push(read);
    });
    Object.keys(watches).forEach(function (item) {
        if (!Object.prototype.hasOwnProperty.call(byItem, item)) { end(item); }
    });
    Object.keys(byItem).forEach(function (item) {
        var request = pluginReader.together(byItem[item].map(function (read) { return read.want.request; }));
        var lanes = byItem[item].map(function (read) { return read.schedule; });
        var watch = watches[item];
        var joined;
        if (!watch || watch.made !== madeOf(request) || (watch.ended && fromSave)) {
            end(item);
            subscribe(item, request, lanes, fromSave, deps);
            return;
        }
        joined = lanes.filter(function (lane) { return watch.lanes.indexOf(lane) === -1; });
        watch.lanes = lanes;
        if (watch.failed) {
            handEach(joined, function (lane) { lane.fail(watch.failed.code, watch.failed.ends); });
        } else if (watch.last) {
            handEach(joined, function (lane) { lane.hear(watch.last, fromSave); });
        }
    });
}

/**
 * End every subscription: a start afresh (plugin-value-source.js init).
 * @returns {void}
 */
function reset() {
    Object.keys(watches).forEach(end);
}

module.exports = {
    KEPT_FRESH_MS: KEPT_FRESH_MS,
    isLive: isLive,
    create: create,
    sync: sync,
    reset: reset
};
