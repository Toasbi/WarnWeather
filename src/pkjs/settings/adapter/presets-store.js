// src/pkjs/settings/adapter/presets-store.js
//
// The settings page's saved presets on the phone (settings/domain/presets.js; the page's card is
// page/settings/presets-page.js), under storage-keys.js SETTINGS_PRESETS_KEY. They come to the
// page as userData.presets and come back with its Save, in the hidden setting presets
// (private-settings.js PRESETS_KEY), which this takes out of the settings before they are
// stored: the presets live here alone, never in the settings, so they never reach the watch, the
// Clay message, the logs or telemetry. A stored list is read as untrusted (presets.js cleanList).
//
// Nothing stored and an empty list are two things: with nothing stored (a new install, or one
// whose page never saved its list) the page starts the list with the app's presets
// (settings/domain/app-presets.js); a list the user emptied stays empty, and the card's Restore
// brings the app's presets back.
//
// localStorage is the ambient PKJS global; tests inject a fake before require.

var KEYS = require('../domain/storage-keys.js');
var presets = require('../domain/presets.js');
var PRESETS_KEY = require('../domain/private-settings.js').PRESETS_KEY;

/**
 * The stored presets.
 * @returns {?Array<Object>} The list (presets.js cleanList; [] for an emptied one), or null when
 *   none is stored, or what is stored isn't a list.
 */
function read() {
    var raw = localStorage.getItem(KEYS.SETTINGS_PRESETS_KEY);
    var list = null;
    if (!raw) { return null; }
    try {
        list = JSON.parse(raw);
    } catch (e) {
        list = null;
    }
    return Object.prototype.toString.call(list) === '[object Array]' ? presets.cleanList(list) : null;
}

/**
 * The presets for the settings page's userData.
 * @returns {?Array<Object>} The stored list, or null when none is stored: the page then starts
 *   with the app's presets.
 */
function forPage() {
    return read();
}

/**
 * Take the presets out of the settings the page saved, and store them when the page edited them
 * (the setting holds a list, [] for an emptied one; it is absent, or '', when the list was not
 * touched). A list that can't be stored leaves the stored one: the settings are saved anyway.
 * @param {?Object} blob The saved settings (settings.parseResponse), changed in place.
 * @returns {?Object} The same settings, without the presets.
 */
function takeFrom(blob) {
    var list;
    if (!blob || typeof blob !== 'object' || !Object.prototype.hasOwnProperty.call(blob, PRESETS_KEY)) { return blob; }
    list = blob[PRESETS_KEY];
    delete blob[PRESETS_KEY];
    if (Object.prototype.toString.call(list) !== '[object Array]') { return blob; }
    try {
        localStorage.setItem(KEYS.SETTINGS_PRESETS_KEY, JSON.stringify(presets.cleanList(list)));
    } catch (e) {
        // No preset, name or error text in the log (index.js logs the settings, never these).
        console.log('[!] Keeping the presets failed');
    }
    return blob;
}

module.exports = {
    read: read,
    forPage: forPage,
    takeFrom: takeFrom
};
