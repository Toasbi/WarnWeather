// src/pkjs/settings/adapter/presets-store.js
//
// The settings page's saved presets on the phone (settings/domain/presets.js; the page's card is
// page/settings/presets-page.js), under storage-keys.js SETTINGS_PRESETS_KEY. They come to the
// page as userData.presets and come back with its Save, in the hidden setting presets
// (private-settings.js PRESETS_KEY), which this takes out of the settings before they are
// stored: the presets live here alone, never in the settings, so they never reach the watch, the
// Clay message, the logs or telemetry. A stored list is read as untrusted (presets.js cleanList).
//
// localStorage is the ambient PKJS global; tests inject a fake before require.

var KEYS = require('../domain/storage-keys.js');
var presets = require('../domain/presets.js');
var PRESETS_KEY = require('../domain/private-settings.js').PRESETS_KEY;

/**
 * The stored presets.
 * @returns {Array<Object>} The list (presets.js cleanList), [] for none or an unreadable one.
 */
function read() {
    var raw = localStorage.getItem(KEYS.SETTINGS_PRESETS_KEY);
    var list = null;
    if (!raw) { return []; }
    try {
        list = JSON.parse(raw);
    } catch (e) {
        list = null;
    }
    return presets.cleanList(list);
}

/**
 * The presets for the settings page's userData.
 * @returns {?Array<Object>} The list, or null for none (nothing rides the page's URL).
 */
function forPage() {
    var list = read();
    return list.length ? list : null;
}

/**
 * Take the presets out of the settings the page saved, and store them when the page edited them
 * (the setting holds a list; it is absent, or '', when the list was not touched).
 * @param {?Object} blob The saved settings (settings.parseResponse), changed in place.
 * @returns {?Object} The same settings, without the presets.
 */
function takeFrom(blob) {
    var list;
    if (!blob || typeof blob !== 'object' || !Object.prototype.hasOwnProperty.call(blob, PRESETS_KEY)) { return blob; }
    list = blob[PRESETS_KEY];
    delete blob[PRESETS_KEY];
    if (Object.prototype.toString.call(list) !== '[object Array]') { return blob; }
    list = presets.cleanList(list);
    if (list.length) {
        localStorage.setItem(KEYS.SETTINGS_PRESETS_KEY, JSON.stringify(list));
    } else {
        localStorage.removeItem(KEYS.SETTINGS_PRESETS_KEY);
    }
    return blob;
}

module.exports = {
    read: read,
    forPage: forPage,
    takeFrom: takeFrom
};
