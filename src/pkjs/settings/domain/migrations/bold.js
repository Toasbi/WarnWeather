// src/pkjs/settings/domain/migrations/bold.js
//
// Bold as one setting (3.5.0): the Bold values switch (statusBoldAll, the last row of the
// Watchface tab's Screens card) in place of the Bold card's choice (Off, Each, All) and every
// slot's and alert's own Bold row. Registry body (settings/domain/migrations/registry.js): run(blob, ctx) ->
// {changed, send}, mutating the blob in place; the runner in clay-migrations.js owns the marker,
// the save and the send.

var countdownPlugins = require('../../../alerts/domain/countdown-plugins.js');   // the countdown kinds
var countdownSettings = require('../../../alerts/domain/countdown-settings.js');   // a countdown's fields

// The Bold values switch: true (a new install's default since 11 Dec) bolds every value, false a
// value at its warn or danger level alone (status-thresholds.js boldAll).
var BOLD_ALL_KEY = 'statusBoldAll';
// The Bold card's choice that bolded every value; Off and Each ('off', 'perSlot') did not.
var BOLD_CARD_ALL = 'all';
// The Bold rows' own settings: each kind's Bold mode, which its slots, its alert, and for the
// Plugin value the app slots took (thresh<Stem>BoldMode), the rain alert's and the Battery item's.
var KIND_BOLD = /^thresh[A-Za-z0-9]+BoldMode$/;
var ALERT_BOLD_KEYS = ['rainAlertBold', 'batteryLowBold'];

/**
 * The Bold card's All turns the Bold values switch on; Off and Each turn it off, so a value prints bold at
 * its warn or danger level alone, whatever its own Bold row said (the owner, 5 Dec: all bold, or
 * off). Every per-kind and per-alert Bold setting goes, and each countdown's Bold field is
 * emptied: nothing reads them any more. Asks for a send when it changed anything, so the watch
 * prints by the new settings at once (the outbox drops the send where the bytes are the same).
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function migrateToBoldAllValues(blob) {
    var changed = false;
    if (Object.prototype.hasOwnProperty.call(blob, BOLD_ALL_KEY) && typeof blob[BOLD_ALL_KEY] !== 'boolean') {
        blob[BOLD_ALL_KEY] = blob[BOLD_ALL_KEY] === BOLD_CARD_ALL;
        changed = true;
    }
    Object.keys(blob).forEach(function (key) {
        if (KIND_BOLD.test(key) || ALERT_BOLD_KEYS.indexOf(key) !== -1) {
            delete blob[key];
            changed = true;
        }
    });
    countdownPlugins.KINDS.forEach(function (kind) {
        var key = countdownSettings.keyOf(kind.id);
        var cleaned = countdownSettings.withoutBold(blob[key]);
        if (cleaned !== blob[key]) {
            blob[key] = cleaned;
            changed = true;
        }
    });
    if (changed) { console.log('Migrated Bold to Bold values'); }
    return { changed: changed, send: changed };
}

module.exports = {
    migrateToBoldAllValues: migrateToBoldAllValues
};
