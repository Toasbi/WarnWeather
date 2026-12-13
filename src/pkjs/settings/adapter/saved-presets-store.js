// src/pkjs/settings/adapter/saved-presets-store.js
//
// The settings page's saved presets on the phone (settings/domain/saved-presets.js; the page's are
// page/settings/saved-presets-page.js), under storage-keys.js SETTINGS_PRESETS_KEY, packed
// (saved-presets.js listText). They come to the page as userData.presets and come back with its
// Save, packed, in the hidden setting presets (private-settings.js PRESETS_KEY), which this takes
// out of the settings before they are stored: the presets live here alone, never in the settings,
// so they never reach the watch, the Clay message, the logs or telemetry. A stored list is read as
// untrusted, and so is the list a Save hands back (saved-presets.js keptText: a text that holds a
// list as clean as the phone keeps one goes on as it is, read but not packed again). A list the dev
// builds stored before it was packed, its JSON, reads too.
//
// With nothing stored (a new install, or one whose page never saved its list) the list is empty.
// Apart from it the page gets the app's presets of its watch (settings/domain/app-presets.js
// forWatch), whole, packed as a list (userData.appPresets): Discover presets shows them. The list
// is one for every watch, and its room is the same on every watch (saved-presets.js ROOM), whatever
// app's presets the watch has. A list the dev builds stored keeps what it holds, the app's presets
// they started it with among them.
//
// localStorage is the ambient PKJS global; tests inject a fake before require.

var KEYS = require('../domain/storage-keys.js');
var presets = require('../domain/saved-presets.js');
var appPresets = require('../domain/app-presets.js');
var PRESETS_KEY = require('../domain/private-settings.js').PRESETS_KEY;

/**
 * The stored list's text as the page gets it (saved-presets.js keptText): the stored text as it is
 * where it holds a list as clean as the phone keeps one, else what it holds cleaned and packed; a
 * list the dev builds stored before it was packed, its JSON, cleaned and packed; with nothing
 * stored, or nothing readable, an empty list's.
 * @returns {string}
 */
function storedText() {
    var raw = localStorage.getItem(KEYS.SETTINGS_PRESETS_KEY);
    if (raw) {
        try {
            return raw.charAt(0) === '[' ? presets.listText(JSON.parse(raw)) : presets.keptText(raw);
        } catch (e) {
            // A broken store: no list, as for none.
        }
    }
    return presets.listText([]);
}

/**
 * The app's presets of a watch as the page gets them (userData.appPresets): every one of Discover
 * presets' (app-presets.js forWatch), whole, packed as a list (saved-presets.js packList), within
 * saved-presets.js APP_ROOM (test/settings/domain/app-presets.test.js).
 * @param {string} watch The watch's platform ('' for one the phone can't tell: index.js offerEnv).
 * @returns {string}
 */
function appText(watch) {
    return presets.packList(appPresets.forWatch(watch));
}

/**
 * The presets for the settings page's userData from a list, as the phone hands them over (the
 * desktop preview and the tests hand a page theirs through it): the list, read as untrusted
 * (saved-presets.js listText; none for null), and apart from it the app's presets of the watch
 * (appText).
 * @param {?Array} list A list as JSON reads it, null for none.
 * @param {string} watch The watch's platform ('' for one the phone can't tell).
 * @returns {{presets: string, appPresets: string}} userData.presets and userData.appPresets.
 */
function pageData(list, watch) {
    return { presets: presets.listText(list), appPresets: appText(watch) };
}

/**
 * The presets for the settings page's userData: the stored list's (storedText), and the app's
 * presets of the watch (appText).
 * @param {string} watch The watch's platform.
 * @returns {{presets: string, appPresets: string}} userData.presets and userData.appPresets.
 */
function forPage(watch) {
    return { presets: storedText(), appPresets: appText(watch) };
}

/**
 * Take the presets out of the settings the page saved, and store them when the page edited them
 * (the setting holds the list packed, saved-presets.js packList, an emptied one too; it is absent,
 * or '', when the list was not touched). The list is read as untrusted and kept as the page could
 * show it next time, on any watch (saved-presets.js keptText: the text as it came where it is
 * clean already). Anything else, a list that doesn't read, or one storage can't take, leaves the
 * stored one: the settings are saved anyway.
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
        localStorage.setItem(KEYS.SETTINGS_PRESETS_KEY, presets.keptText(packed));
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
