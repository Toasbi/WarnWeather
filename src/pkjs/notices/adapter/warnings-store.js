// src/pkjs/notices/adapter/warnings-store.js — ES5, watch runtime.
//
// The settings page's warnings (notices/domain/warnings.js) on the phone: as the page opens, the
// warnings that hold now, from what the phone keeps (forPage), each with the record of it the
// phone keeps (storage-keys.js WARNINGS_KEY: when it came, whether the user saw it, whether they
// hid it); and at a save, what the user did on them, as the Save return brings it
// (acknowledge: warningsAck). OK, or Don't show again, on a notice's warning takes its line off
// the watch (notices.js clearWatch), as Understood once did.
//
// What it gathers: the notices, the keys' answers, the place LocationIQ didn't find, the plugins
// this Pebble app lists (an install's list: nothing runs for it), the Plugin values' and the
// countdowns' read records, which countdowns wait for the Pebble app's OK (the caller's:
// countdown-source.js waitsForPage), and whether the user refused notifications, which the Pebble
// app answers later (checkPermissions), kept in memory. Codes and references only: never a
// plugin's name, an entry's id or name, or a value, in storage or in a log.

var storageKeys = require('../../settings/domain/storage-keys.js');
var storedJson = require('../../status-bars/adapter/stored-json.js');
var pluginReader = require('../../status-bars/adapter/plugin-reader.js');
var locationLib = require('../../weather/adapter/location.js');
var notices = require('./notices.js');
var warnings = require('../domain/warnings.js');

var KEY = storageKeys.WARNINGS_KEY;
var WHAT = 'warnings: the records';

/** ShowNotifications as the Pebble app last said it (checkPermissions), or null. */
var notificationsState = null;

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
 * @param {?Object} settings The settings.
 * @returns {boolean} Whether LocationIQ didn't find the place typed in, lately (location.js).
 */
function placeNotFound(settings) {
    var place = settings && typeof settings.location === 'string' ? settings.location.trim() : '';
    return place !== '' && locationLib.isGeocodeNotFound(place);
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
        placeNotFound: placeNotFound(settings),
        plugins: { available: available, list: available ? uuidsOf(pluginReader.plugins(options.pebble)) : [] },
        pluginReads: storedJson.mapAt(storageKeys.PLUGIN_VALUE_READS),
        countdownReads: storedJson.mapAt(storageKeys.COUNTDOWN_READS),
        countdownWaits: options.countdownWaits || {},
        notifications: notificationsState
    };
}

/**
 * The warnings for the settings page as it opens (userData.warnings), newest first; the records
 * of those that hold kept, the others' gone.
 * @param {WarningsPageOptions} options The page's options.
 * @returns {Array<Object>} warnings.js track's list.
 */
function forPage(options) {
    var held = storedJson.mapAt(KEY);
    var tracked = warnings.track(warnings.derive(factsOf(options)), held, options.now);
    storedJson.write(KEY, orNone(tracked.records), orNone(held), WHAT);
    return tracked.list;
}

/**
 * What the user did on the page's warnings, as the Save return brings it: kept in the records,
 * and the line of each notice OK'd or hidden taken off the watch.
 * @param {*} ack warningsAck (warning-texts.js formatAck).
 * @returns {{notices: string[], hadWatchLine: boolean}} The keys of the notices OK'd or hidden,
 *   and whether one of them had a line on the watch, which the caller clears there.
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
    acknowledge: acknowledge,
    checkPermissions: checkPermissions
};
