// src/pkjs/settings/adapter/saved-presets-store.js
//
// The settings page's saved presets on the phone (settings/domain/saved-presets.js; the page's are
// page/settings/saved-presets-page.js), under storage-keys.js SETTINGS_PRESETS_KEY, packed
// (saved-presets.js packList). They come to the page as userData.presets and come back with its
// Save, packed, in the hidden setting presets (private-settings.js PRESETS_KEY), which this takes
// out of the settings before they are stored: the presets live here alone, never in the settings,
// so they never reach the watch, the Clay message, the logs or telemetry. A stored list is read as
// untrusted (saved-presets.js cleanList), and so is the list a Save hands back. A list the dev builds
// stored before it was packed, its JSON, reads too.
//
// Nothing stored and an empty list are two things: with nothing stored (a new install, or one
// whose page never saved its list) the page's list starts with the app's presets
// (settings/domain/app-presets.js startList); a list the user emptied stays empty, and All presets'
// Restore brings the app's presets back: the page gets every one of them, whole, packed with the
// list (saved-presets.js pageText).
//
// localStorage is the ambient PKJS global; tests inject a fake before require.

var KEYS = require('../domain/storage-keys.js');
var presets = require('../domain/saved-presets.js');
var appPresets = require('../domain/app-presets.js');
var PRESETS_KEY = require('../domain/private-settings.js').PRESETS_KEY;

/**
 * @returns {?Array} The stored list as JSON reads it (untrusted: pageData cleans it; [] for an
 *   emptied one), or null when none is stored, or what is stored holds no list: packed
 *   (saved-presets.js unpackList), or as the dev builds stored it before it was packed, its JSON.
 */
function storedList() {
    var raw = localStorage.getItem(KEYS.SETTINGS_PRESETS_KEY);
    var list = null;
    if (!raw) { return null; }
    try {
        list = raw.charAt(0) === '[' ? JSON.parse(raw) : presets.unpackList(raw);
    } catch (e) {
        // A broken store: no list, as for none.
        list = null;
    }
    return Array.isArray(list) ? list : null;
}

/**
 * The presets for the settings page's userData from a stored list, as the phone hands them over
 * (forPage; the desktop preview and the tests hand a page theirs through it too): the list, read as
 * untrusted (saved-presets.js cleanList), or with none stored the app's presets (app-presets.js
 * startList), and every one of the app's presets, whole, for Restore (app-presets.js all), packed
 * together (saved-presets.js pageText).
 * @param {?Array} list The stored list as JSON reads it, null for none.
 * @returns {{presets: string}} userData.presets.
 */
function pageData(list) {
    return { presets: presets.pageText(list === null ? appPresets.startList() : list, appPresets.all()) };
}

/**
 * The presets for the settings page's userData: the stored list's (pageData).
 * @returns {{presets: string}} userData.presets.
 */
function forPage() {
    return pageData(storedList());
}

/**
 * Take the presets out of the settings the page saved, and store them when the page edited them
 * (the setting holds the list packed, saved-presets.js packList, an emptied one too; it is absent,
 * or '', when the list was not touched). The list is read as untrusted and kept as the page could
 * show it next time (saved-presets.js cleanList, beside the app's presets). Anything else, a list
 * that doesn't read, or one storage can't take, leaves the stored one: the settings are saved anyway.
 * @param {?Object} blob The saved settings (settings.parseResponse), changed in place.
 * @returns {?Object} The same settings, without the presets.
 */
function takeFrom(blob) {
    var packed;
    if (!blob || typeof blob !== 'object' || !Object.prototype.hasOwnProperty.call(blob, PRESETS_KEY)) { return blob; }
    packed = blob[PRESETS_KEY];
    delete blob[PRESETS_KEY];
    if (packed === '' || packed === undefined || packed === null) { return blob; }
    try {
        localStorage.setItem(KEYS.SETTINGS_PRESETS_KEY,
            presets.packList(presets.cleanList(presets.unpackList(packed), appPresets.all())));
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
