// src/pkjs/settings/adapter/saved-presets-store.js
//
// The settings page's saved presets on the phone (settings/domain/saved-presets.js; the page's are
// page/settings/saved-presets-page.js), under storage-keys.js SETTINGS_PRESETS_KEY. They come to the
// page as userData.presets and come back with its Save, in the hidden setting presets
// (private-settings.js PRESETS_KEY), which this takes out of the settings before they are
// stored: the presets live here alone, never in the settings, so they never reach the watch, the
// Clay message, the logs or telemetry. A stored list is read as untrusted (saved-presets.js cleanList).
//
// Nothing stored and an empty list are two things: with nothing stored (a new install, or one
// whose page never saved its list) the page's list starts with the app's presets
// (settings/domain/app-presets.js startList); a list the user emptied stays empty, and All presets'
// Restore brings the app's presets back: the page gets every one of them, whole, beside the list
// (userData.appPresets, pageData).
//
// localStorage is the ambient PKJS global; tests inject a fake before require.

var KEYS = require('../domain/storage-keys.js');
var presets = require('../domain/saved-presets.js');
var appPresets = require('../domain/app-presets.js');
var PRESETS_KEY = require('../domain/private-settings.js').PRESETS_KEY;

/**
 * @returns {?Array} The stored list as JSON reads it (untrusted: pageData cleans it; [] for an
 *   emptied one), or null when none is stored, or what is stored isn't a list.
 */
function storedList() {
    var raw = localStorage.getItem(KEYS.SETTINGS_PRESETS_KEY);
    var list = null;
    if (!raw) { return null; }
    try {
        list = JSON.parse(raw);
    } catch (e) {
        list = null;
    }
    return Array.isArray(list) ? list : null;
}

/**
 * The presets for the settings page's userData from a stored list, as the phone hands them over
 * (forPage; the desktop preview and the tests hand a page theirs through it too): the list, read as
 * untrusted (saved-presets.js cleanList), or with none stored the app's presets (app-presets.js
 * startList); and beside it every one of the app's presets, whole, for Restore (app-presets.js all).
 * @param {?Array} list The stored list as JSON reads it, null for none.
 * @returns {{presets: Array<Object>, appPresets: Array<Object>}} userData.presets and
 *   userData.appPresets.
 */
function pageData(list) {
    return { presets: list === null ? appPresets.startList() : presets.cleanList(list), appPresets: appPresets.all() };
}

/**
 * The presets for the settings page's userData: the stored list's (pageData).
 * @returns {{presets: Array<Object>, appPresets: Array<Object>}} userData.presets and
 *   userData.appPresets.
 */
function forPage() {
    return pageData(storedList());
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
    if (!Array.isArray(list)) { return blob; }
    try {
        localStorage.setItem(KEYS.SETTINGS_PRESETS_KEY, JSON.stringify(presets.cleanList(list)));
    } catch (e) {
        // No preset, name or error text in the log (index.js logs the settings, never these).
        console.log('[!] Keeping the presets failed');
    }
    return blob;
}

module.exports = {
    pageData: pageData,
    forPage: forPage,
    takeFrom: takeFrom
};
