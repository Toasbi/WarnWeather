// src/pkjs/notices/adapter/warnings-store.js — ES5, watch runtime.
//
// The settings page's warnings (notices/domain/warnings.js) on the phone: as the page opens, the
// warnings that hold now, from what the phone keeps (forPage), each with the record of it the
// phone keeps (storage-keys.js WARNINGS_KEY: when it came, whether the user saw it, whether they
// hid it); and what the user did on them, as the page's line to the phone brings it while the
// page is open (from Pebble app 2.0.0: pageAckHandler) and the Save return again (acknowledge:
// warningsAck). OK on a notice's warning takes its line off the watch (notices.js clearWatch).
// Telemetry gets the same list, without anything kept (listNow), and counts it by kind.
//
// What it gathers: the notices, the keys' answers, the place typed in and what LocationIQ last
// said of it, the plugins this Pebble app lists (an install's list: nothing runs for it), the
// Plugin values' and the countdowns' read records, which countdowns wait for the Pebble app's OK
// and which it hasn't answered on yet (the caller's: countdown-source.js waitsForPage,
// unheardForPage), and whether the user refused notifications, which the Pebble app answers
// later (checkPermissions), kept in memory. Codes, times and fingerprints only: never a plugin's
// name, an entry's id or name, a place or a value, in the records or in a log.

var storageKeys = require('../../settings/domain/storage-keys.js');
var storedJson = require('../../status-bars/adapter/stored-json.js');
var pluginReader = require('../../status-bars/adapter/plugin-reader.js');
var locationLib = require('../../weather/adapter/location.js');
var keyFingerprint = require('../../weather/domain/keys/key-fingerprint.js');
var notices = require('./notices.js');
var warnings = require('../domain/warnings.js');

var KEY = storageKeys.WARNINGS_KEY;
var WHAT = 'warnings: the records';

/** ShowNotifications as the Pebble app last said it (checkPermissions), or null. */
var notificationsState = null;

/**
 * The keys of the notices OK'd or hidden over the page's line since the page opened
 * (pageAckHandler), for its close (takeLineNotices): the Save return finds them counted already.
 */
var lineNotices = [];

/**
 * @param {Array<Object>} list plugin-reader.js plugins'.
 * @returns {string[]} The uuids it lists, in lower case.
 */
function uuidsOf(list) {
    var out = [];
    list.forEach(function (plugin) {
        if (plugin && typeof plugin.uuid === 'string' && plugin.uuid) { out.push(plugin.uuid.toLowerCase()); }
    });
    return out;
}

/**
 * @param {Object} settings The settings.
 * @returns {?{ref: string, notFoundAt: ?number, found: boolean}} The place typed in, as
 *   LocationIQ last answered on it (warnings.js WarningFacts place); null for the phone's
 *   location or coordinates.
 */
function placeOf(settings) {
    var parsed = locationLib.parseLocationOverride(settings.location);
    if (parsed.type !== 'manual_address') { return null; }
    return { ref: keyFingerprint.fingerprint(parsed.query), notFoundAt: locationLib.geocodeNotFoundAt(parsed.query),
        found: Boolean(locationLib.readGeocodeCache(parsed.query)) };
}

/**
 * @param {Object} records The records. @returns {?Object} They, or null for none (no key kept).
 */
function orNone(records) {
    return Object.keys(records).length ? records : null;
}

/**
 * The page's options.
 * @typedef {Object} WarningsPageOptions
 * @property {?Object} settings The settings as stored (the page opens on them).
 * @property {?Object} watchInfo Pebble.getActiveWatchInfo().
 * @property {?Object} keySources page/weather/keys/key-sources.js.
 * @property {string} providerName The weather provider's name.
 * @property {Object<string, string>} countdownWaits countdown-source.js waitsForPage().
 * @property {string[]} countdownUnheard countdown-source.js unheardForPage().
 * @property {?Object} pebble The Pebble object.
 * @property {number} now Now, in epoch milliseconds.
 */

/**
 * @param {WarningsPageOptions} options The page's options.
 * @returns {Object} What the warnings are derived from (warnings.js WarningFacts).
 */
function factsOf(options) {
    var settings = options.settings || {};
    var available = pluginReader.available(options.pebble);
    return {
        settings: settings,
        watchInfo: options.watchInfo || null,
        notices: notices.list(),
        providerName: options.providerName || '',
        keyResults: localStorage.getItem(storageKeys.KEY_RESULTS_KEY),
        keySources: options.keySources || null,
        place: placeOf(settings),
        plugins: { available: available, list: available ? uuidsOf(pluginReader.plugins(options.pebble)) : [] },
        pluginReads: storedJson.mapAt(storageKeys.PLUGIN_VALUE_READS),
        countdownReads: storedJson.mapAt(storageKeys.COUNTDOWN_READS),
        countdownWaits: options.countdownWaits || {},
        countdownUnheard: options.countdownUnheard || [],
        notifications: notificationsState
    };
}

/**
 * The warnings for the settings page as it opens (userData.warnings), newest first; the records
 * of those that hold kept, and of those whose fact isn't known now, the others' gone.
 * @param {WarningsPageOptions} options The page's options.
 * @returns {Array<Object>} warnings.js track's list.
 */
function forPage(options) {
    var held = storedJson.mapAt(KEY);
    var found = warnings.assess(factsOf(options));
    var tracked = warnings.track(found.warnings, held, options.now, found.carry);
    storedJson.write(KEY, orNone(tracked.records), orNone(held), WHAT);
    // A page opens: nothing went over its line yet.
    lineNotices = [];
    return tracked.list;
}

/**
 * The warnings the settings page would list if it opened now (forPage's list), keeping nothing:
 * telemetry counts them by kind (telemetry/application/telemetry-settings.js warningsCode).
 * @param {WarningsPageOptions} options The page's options.
 * @returns {Array<Object>} warnings.js track's list.
 */
function listNow(options) {
    var found = warnings.assess(factsOf(options));
    return warnings.track(found.warnings, storedJson.mapAt(KEY), options.now, found.carry).list;
}

/**
 * What the user did on the page's warnings, as the page's line to the phone (pageAckHandler) or
 * the Save return brings it: kept in the records, and the line of each notice OK'd or hidden taken
 * off the watch. A word the records have already counts nothing (warnings.js acknowledge).
 * @param {*} ack warningsAck (warning-texts.js formatAck).
 * @returns {{notices: string[], hadWatchLine: boolean}} The keys of the notices OK'd or hidden
 *   now, and whether one of them had a line on the watch, which the caller clears there.
 */
function acknowledge(ack) {
    var held = storedJson.mapAt(KEY);
    var done = warnings.acknowledge(held, ack);
    var hadWatchLine = false;
    storedJson.write(KEY, orNone(done.records), orNone(held), WHAT);
    done.notices.forEach(function (key) {
        if (notices.clearWatch(key)) { hadWatchLine = true; }
    });
    return { notices: done.notices, hadWatchLine: hadWatchLine };
}

/**
 * The settings page's OK, Don't show again and Show as it taps them, over its line to the phone
 * (from Pebble app 2.0.0: settings/adapter/page-messages.js, type 'warningsAck', {ack}: every
 * word of the visit so far): kept at once (acknowledge), so leaving the page with Back keeps them.
 * @param {function(): void} onWatchLine Called where a notice OK'd had a line on the watch, now
 *   gone: the caller pushes the line still due.
 * @returns {function(Object, function(*): void): void} The handler: {ok: true}, or
 *   {error: 'BAD_MESSAGE'} for a message with no ack.
 */
function pageAckHandler(onWatchLine) {
    return function (message, respond) {
        var done;
        if (typeof message.ack !== 'string') {
            respond({ error: 'BAD_MESSAGE' });
            return;
        }
        done = acknowledge(message.ack);
        done.notices.forEach(function (key) {
            if (lineNotices.indexOf(key) === -1) { lineNotices.push(key); }
        });
        if (done.hadWatchLine) { onWatchLine(); }
        respond({ ok: true });
    };
}

/**
 * The notices OK'd or hidden over the page's line since the page opened (pageAckHandler), for its
 * close: the Save return finds them counted already (acknowledge), yet the close counts them as
 * OK'd at this visit all the same (settings/domain/config-close.js acked), so a pure OK forces no
 * fetch that would bring the line back. Taken: a later close counts none of them again.
 * @returns {string[]} Their keys.
 */
function takeLineNotices() {
    var keys = lineNotices;
    lineNotices = [];
    return keys;
}

/**
 * Ask the Pebble app whether the user refused notifications (plugin-reader.js permissionOf: the
 * query asks the user nothing), for the next time the page opens. Kept in memory.
 * @param {?Object} pebble The Pebble object.
 * @returns {void}
 */
function checkPermissions(pebble) {
    pluginReader.permissionOf(pebble, 'ShowNotifications', function (state) {
        notificationsState = state;
    });
}

module.exports = {
    forPage: forPage,
    listNow: listNow,
    acknowledge: acknowledge,
    pageAckHandler: pageAckHandler,
    takeLineNotices: takeLineNotices,
    checkPermissions: checkPermissions
};
