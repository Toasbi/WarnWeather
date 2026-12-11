// src/pkjs/settings/adapter/clay-settings.js
//
// Owner of the 'clay-settings' localStorage blob: read/save, defaults, seed,
// dev-config apply, fixture apply. localStorage is the ambient PKJS global; tests
// inject a fake before require.
//
// The marker-gated migration ledger (migrations/, run by clay-migrations.js) reads and
// writes through here. The dependency is one-way BY DESIGN — this module must never
// require it back, or the two form a cycle and the owner starts growing with the ledger
// again (which is what put this file near 1000 lines). test/settings/adapter/clay-migrations.test.js
// pins it.

var settings = require('../../page/settings');
var KEYS = require('../domain/storage-keys');
var statusCatalog = require('../../status-bars/domain/status-line-catalog.js');
var pluginSlots = require('../../status-bars/domain/plugin-value-slots.js');
var weatherTabModel = require('../../weather/domain/weather-tab-model.js');
var countdownPlugins = require('../../alerts/domain/countdown-plugins.js');
var countdownSettings = require('../../alerts/domain/countdown-settings.js');

var STORAGE_KEY = 'clay-settings';

// Credentials "Reset watchface" deliberately KEEPS (the forecast providers' keys,
// and the Rainbow own-key radar key). The reset is about the face; making someone
// dig out an API key again — one they may have paid for, or waited on an
// activation email for — is a different and far more annoying kind of reset than
// the one they asked for. The Weather Underground key is scraped rather than typed
// and already lives outside the blob (KEYS.WU_API_KEY), so it is preserved
// separately below.
var PRESERVED_SETTING_KEYS = ['owmApiKey', 'yandexApiKey', 'tomorrowioApiKey', 'rainbowApiKey'];

/**
 * The calendar the Next event slots of 3.5.0's test builds showed events from, the name the user gave
 * it. The slot went before the release (status-slots.js RETIRED_SLOT_ITEMS), and the page no longer
 * stores the setting, but a test build's blob keeps it until its next Save, and the settings log the
 * blob as stored.
 */
var RETIRED_NEXT_EVENT_CALENDARS = 'nextEventCalendars';

/**
 * The settings a log line hides (redactForLog): the credentials, each place the user typed, the
 * watch's location and the Weather tab's saved places, since a log never says where the user is,
 * and of each slot's Plugin value (status-line-catalog.js pluginValueKeys) the values, which name
 * another app's rooms, devices or places, its data, and the slot text, the user's own words; the
 * plugins' Updates (plugin-value-slots.js EVERY_KEY), which names the other apps' plugins the slots
 * read; the calendar a test build's Next event slots showed (RETIRED_NEXT_EVENT_CALENDARS); and of
 * the settings a slot kept before it had values, the instance it picks and the label. Each
 * countdown's text card is kept in the same settings, under its own key (countdown-settings.js
 * keyOf), so it hides the same way.
 */
var LOG_HIDDEN_KEYS = PRESERVED_SETTING_KEYS.concat(['location', pluginSlots.EVERY_KEY, RETIRED_NEXT_EVENT_CALENDARS],
    weatherTabModel.SLOT_KEYS, statusCatalog.everySlotKey().concat(countdownPlugins.KINDS.map(function (kind) {
        return countdownSettings.keyOf(kind.id);
    })).reduce(function (hidden, slotKey) {
        var keys = statusCatalog.pluginValueKeys(slotKey);
        return hidden.concat([keys.values, keys.text, keys.instance, keys.label]);
    }, []));

/**
 * Wipe phone-side PKJS localStorage — the settings blob and every cache /
 * migration-marker key — for a "Reset watchface" fresh start. The next boot then
 * follows the first-install path (defaults seeded, migrations run once, wizard
 * reopens), so there is nothing pre-migrated to double-apply.
 *
 * The exception is PRESERVED_SETTING_KEYS plus the scraped Weather Underground
 * key: see the note there for why credentials survive a reset.
 *
 * @param {string[]} resetSafeMarkers Migration markers to set after the wipe
 *   (clay-migrations.js RESET_SAFE_MARKERS; passed in so this module never
 *   requires the ledger). Required: a caller that drops it would silently let
 *   the next boot re-run those migrations over the page's post-reset save.
 * @returns {Object} The preserved credentials, so the caller can keep the live
 *   in-memory settings usable until the next boot re-seeds them.
 */
function resetAll(resetSafeMarkers) {
    if (!Array.isArray(resetSafeMarkers)) {
        throw new Error('resetAll needs the reset-safe migration markers');
    }
    var blob = read() || {};
    var keep = {};
    var kept = false;
    var wuKey = localStorage.getItem(KEYS.WU_API_KEY);
    var i;
    var k;
    for (i = 0; i < PRESERVED_SETTING_KEYS.length; i++) {
        k = PRESERVED_SETTING_KEYS[i];
        if (blob[k]) { keep[k] = blob[k]; kept = true; }
    }
    // Backstop, not the primary path: every wired save runs fillFromPreserved
    // first (index.js webviewclosed), which consumes any parked slot into the
    // blob — so this normally finds nothing. It stands so resetAll ALONE upholds
    // "a reset never destroys the parked keys" for any save path that skips the
    // fill: a second reset in one session would otherwise localStorage.clear()
    // the only remaining copy. Fill-only, so a key in the blob (typed, or filled
    // by the save) wins over its parked predecessor.
    if (restorePreserved(keep)) { kept = true; }
    localStorage.clear();
    // The settings blob itself must stay ABSENT: the next boot reads an absent
    // blob as a fresh install, which is what keeps onboardingDone false through
    // the onboarding migration (settings/domain/migrations/onboarding.js) and reopens the wizard.
    // Putting the kept credentials straight back would make that boot read as an
    // existing install and silently skip the first-time setup this reset
    // promises. They wait in their own entry instead, and seedDefaults folds them
    // into the fresh blob on the next boot. The WU key never lived in the blob,
    // so it just goes back.
    if (kept) { localStorage.setItem(KEYS.PRESERVED_KEYS_KEY, JSON.stringify(keep)); }
    if (wuKey) { localStorage.setItem(KEYS.WU_API_KEY, wuKey); }
    // Migrations that would misread a blob the page saves before the next boot are
    // marked done; the ledger says which (each entry's markOnReset says why).
    for (i = 0; i < resetSafeMarkers.length; i++) {
        localStorage.setItem(resetSafeMarkers[i], '1');
    }
    return keep;
}

/**
 * The credentials parked by resetAll(), or null when none/malformed. Read-only:
 * dropping the slot (good parking after a restore, malformed parking always) is
 * restorePreserved's job — every consumer of the slot goes through it.
 *
 * @returns {?Object} Parked key -> value map.
 */
function readParked() {
    var raw = localStorage.getItem(KEYS.PRESERVED_KEYS_KEY);
    var parsed;
    if (!raw) { return null; }
    try {
        parsed = JSON.parse(raw);
    } catch (ex) {
        return null;
    }
    // Only a plain object is a parking slot the app could have written; a
    // JSON-valid string/array (storage corruption) would otherwise be for-in
    // iterated into junk index keys downstream.
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { return null; }
    return parsed;
}

/**
 * Fill a settings blob's EMPTY credential fields from the parked slot — the live
 * session's counterpart to the boot-time restore below. Between a reset and the
 * next boot the page hydrates from an absent blob, so a save from it carries ''
 * for every key the user did not retype; persisting that '' would leave fetches
 * failing on an empty key until the next PKJS boot folds the parked copy back.
 * Fill-only (a typed key always wins), and the slot is CONSUMED: from this save
 * on the blob holds the keys and the reopened page shows them, so an '' arriving
 * later is the user deliberately clearing a field — a still-live slot would
 * refill it and permanently reinstate a removed credential. (A reset-save is
 * safe with that: resetAll parks from the just-filled blob afterwards.)
 *
 * @param {Object} blob Parsed settings response (mutated and returned).
 * @returns {Object} The same blob, empty credential fields filled.
 */
function fillFromPreserved(blob) {
    if (blob) { restorePreserved(blob); }
    return blob;
}

/**
 * Fold any credentials parked by resetAll() into a settings object, and drop the
 * parking slot once they are safely in — THE consumer of the slot: the boot-time
 * seedDefaults restore, the live-session fillFromPreserved, and resetAll's
 * backstop all merge through here. Missing/malformed parking restores nothing
 * (and the malformed slot is dropped).
 *
 * @param {Object} target Settings object to merge into (mutated).
 * @returns {boolean} True when something was restored.
 */
function restorePreserved(target) {
    var parked = readParked();
    var restored = false;
    var i;
    var k;
    if (parked) {
        for (i = 0; i < PRESERVED_SETTING_KEYS.length; i++) {
            k = PRESERVED_SETTING_KEYS[i];
            // FILL ONLY — never overwrite. Between the reset and this merge the user
            // may well have typed a NEW key (that is the likeliest thing to do right
            // after a reset), and clobbering it with the parked one is invisible: the
            // settings page's Test button passes against what they typed, then the
            // next boot restores the old key underneath them and every fetch is
            // rejected.
            if (parked[k] && !target[k]) {
                target[k] = parked[k];
                restored = true;
            }
        }
    }
    localStorage.removeItem(KEYS.PRESERVED_KEYS_KEY);
    return restored;
}

/**
 * A copy of a settings blob fit for console.log: each key of LOG_HIDDEN_KEYS, the user's
 * API keys (PRESERVED_SETTING_KEYS, the one list of credential keys), each place the
 * user typed and each Plugin value's instance, becomes '<set>' or ''. PKJS logs end up in bug
 * reports and pasted issues, so they must not carry a key someone may have paid for, where
 * the user is, or another app's data. Logging only -- the copy must never be saved or sent, and the
 * blob itself is left untouched (the page and providers need the real values).
 *
 * @param {?Object} blob Settings blob (may be null).
 * @returns {?Object} Shallow copy with the keys redacted, or the input when not an object.
 */
function redactForLog(blob) {
    var out;
    var i;
    var k;
    if (!blob || typeof blob !== 'object') {
        return blob;
    }
    out = Object.assign({}, blob);
    for (i = 0; i < LOG_HIDDEN_KEYS.length; i++) {
        k = LOG_HIDDEN_KEYS[i];
        if (Object.prototype.hasOwnProperty.call(out, k)) {
            out[k] = out[k] ? '<set>' : '';
        }
    }
    return out;
}

/**
 * Whether a saved-settings response should trigger a full reset. The one-shot
 * "Reset watchface" toggle wipes on Save; the blunt on-Save/undo-warning in its
 * hint is the safeguard, and onbuild.js re-zeroes it each open so it never
 * persists checked.
 *
 * @param {?Object} s Parsed settings (app.settings) from the config response.
 * @returns {boolean} True only when the reset flag is exactly true.
 */
function shouldReset(s) {
    return Boolean(s) && s.reset === true;
}

/**
 * Read and parse the stored Clay settings blob.
 *
 * @returns {Object|null} Parsed settings object, or null when nothing stored
 *   or the blob is malformed.
 */
function read() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (ex) {
        return null;
    }
}

/**
 * Persist a Clay settings object.
 *
 * @param {Object} obj Settings to store.
 * @returns {void}
 */
function save(obj) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
}

/**
 * Whether a settings blob exists in storage. Used as the "had existing install"
 * signal before defaults are seeded; a raw existence check that never parses
 * (so a malformed blob does not throw here).
 *
 * @returns {boolean} True when a clay-settings blob is present.
 */
function hasStored() {
    return localStorage.getItem(STORAGE_KEY) !== null;
}

/**
 * Build the full Clay settings defaults needed to send a complete config payload.
 *
 * @param {{white: number, folly: number, holiday: number}} colors Default color constants.
 * @returns {Object} Default Clay-compatible settings.
 */
function getDefaults(colors) {
    var d = settings.getDefaults();
    d.colorTime = colors.white;
    d.colorSunday = colors.folly;
    d.colorSaturday = colors.folly;
    // Holiday highlight is intentionally decoupled from the weekend accent:
    // weekends stay Folly (red), holidays default to Blue Moon.
    d.colorUSFederal = colors.holiday;
    return d;
}

/**
 * The value seedDefaults backfills into an EXISTING install that lacks a key whose
 * shipped default changed after the key first shipped: the look that install had
 * before the key existed, not the new default. A changed default is meant for a fresh
 * install and a reset (2.2.0: Bluetooth vibrate on; wind and gusts on the Both pair
 * without a unit), never to rearrange an upgrader's watch. The unit toggles' legacy
 * values live in the catalog's UNIT_TOGGLES (the same table the baker reads an absent
 * key by), so the two can never disagree.
 * @returns {Object} settings key -> backfill value
 */
function upgradeBackfill() {
    var out = {
        vibe: false,
        windSlotDisplay: 'current',
        gustSlotDisplay: 'current',
        // 2.6: a new install starts on the Default screen alone and the Clean graph; an
        // existing install keeps its three screens (the migration then moves them onto
        // screens, settings/domain/migrations/screens.js) and its graph: the radar graph and the health
        // views, the UV dots, the high and low beside the axis.
        radarMode: 'graph',
        healthMode: 'all',
        thirdLine: 'uv',
        forecastAxisNumbers: 'axis',
        // A new install's graph looks as far ahead as the feed reaches on emery (the long
        // span, setup's Clean look's too); an existing install keeps the 24 hours it had.
        forecastHours: '24',
        // A new install prints its values bold (Bold values on: the owner, 11 Dec, "its easier
        // to read"); an existing install keeps the regular weight it had.
        statusBoldAll: false,
        // A new install's rain radar hangs its bars from the top (Bars from Top: the owner, 11
        // Dec, "The rain radar bars should be drawn top to bottom"); an existing install keeps
        // them standing on the bottom, as an absent key reads (draw-from.js).
        radarBarFrom: 'bottom'
    };
    var toggles = statusCatalog.UNIT_TOGGLES;
    for (var i = 0; i < toggles.length; i++) {
        if (typeof toggles[i].legacy === 'boolean') { out[toggles[i].key] = toggles[i].legacy; }
    }
    return out;
}

/**
 * Seed defaults on first run and backfill any missing keys on later runs.
 * Clay only considers `defaultValue` on first startup, but we need defaults
 * set even if the user has not made a custom config.
 *
 * @param {{white: number, folly: number, holiday: number}} colors Default color constants.
 * @returns {void}
 */
function seedDefaults(colors) {
    var persistClayString = localStorage.getItem(STORAGE_KEY);
    var defaults = getDefaults(colors);
    var persistClay;
    var prop;
    if (persistClayString === null) {
        console.log('No clay settings found, setting defaults');
        // Credentials a reset deliberately kept ride back in here, on the first
        // boot after the wipe -- this is the branch that boot takes.
        restorePreserved(defaults);
        save(defaults);
        return;
    }

    try {
        persistClay = JSON.parse(persistClayString);
    }
    catch (ex) {
        console.log('Malformed clay settings found, resetting defaults');
        restorePreserved(defaults);
        save(defaults);
        return;
    }

    // An existing install backfills a changed default's old value (upgradeBackfill),
    // every other missing key the shipped default.
    var legacy = upgradeBackfill();
    for (prop in defaults) {
        if (
            Object.prototype.hasOwnProperty.call(defaults, prop) &&
            !Object.prototype.hasOwnProperty.call(persistClay, prop)
        ) {
            persistClay[prop] = Object.prototype.hasOwnProperty.call(legacy, prop)
                ? legacy[prop] : defaults[prop];
        }
    }
    // A settings save between the reset and this boot leaves a non-empty blob, so
    // the branch above never ran; the credentials are still parked and belong here.
    restorePreserved(persistClay);
    save(persistClay);
}

/**
 * Apply values from a dev-config.js file to the stored Clay settings, skipping
 * the local-only dev keys that drive boot behavior rather than watch config.
 *
 * @param {Object} devConfig Parsed dev-config exports.
 * @returns {void}
 */
function applyDevConfig(devConfig) {
    var persistClay;
    var prop;

    // Every dev-config key that is CONSUMED at boot rather than being a Clay
    // setting. A key missing here is copied into the persisted settings blob
    // and stays there forever (four had already leaked: the update-check trio
    // and the phone-battery fake). When adding a boot-only dev key, add it to
    // its consumer AND here — the drift test in clay-settings.test.js pins the
    // known consumers' keys against this list.
    var localOnlyDevConfigKeys = {
        clearPkjsStorageOnBoot: true,
        forceShowReleaseNotificationOnBoot: true,
        maxNotifiedVersion: true,
        resetV134WeekendHolidayColorMigration: true,
        resetV140HolidayRegionKeyMigration: true,
        // index.js's update-check runner (boot/tick only):
        resetUpdateNotifiedVersion: true,
        forceUpdateCheckOnBoot: true,
        overrideLatestStoreVersions: true,
        // phone-battery.js's dev fake reading:
        devPhoneBattery: true
    };

    persistClay = read();
    for (prop in devConfig) {
        if (Object.prototype.hasOwnProperty.call(devConfig, prop)) {
            if (Object.prototype.hasOwnProperty.call(localOnlyDevConfigKeys, prop)) {
                console.log('Found local-only dev setting: ' + prop);
                continue;
            }
            persistClay[prop] = devConfig[prop];
            console.log('Found dev setting: ' + prop + '=' + devConfig[prop]);
        }
    }
    save(persistClay);
}

/**
 * Apply Clay-compatible settings from the active fixture.
 *
 * @param {Object|null} fixture Active fixture, or null when fixtures are disabled.
 * @param {Object} colorMap Map of SDK color names to RGB integers (pebble-colors).
 * @returns {void}
 */
function applyFixtureSettings(fixture, colorMap) {
    var persistClay;
    var settings;
    var prop;

    if (!fixture || !fixture.claySettings || typeof fixture.claySettings !== 'object' || Array.isArray(fixture.claySettings)) {
        return;
    }

    settings = fixture.claySettings;
    persistClay = read();
    for (prop in settings) {
        if (Object.prototype.hasOwnProperty.call(settings, prop)) {
            persistClay[prop] = normalizeFixtureSetting(prop, settings[prop], colorMap);
        }
    }
    save(persistClay);
}

/**
 * Normalize a fixture setting into the same shape Clay stores locally.
 *
 * @param {string} key Clay setting key.
 * @param {*} value Fixture setting value.
 * @param {Object} colorMap Map of SDK color names to RGB integers.
 * @returns {*} Normalized setting value.
 */
function normalizeFixtureSetting(key, value, colorMap) {
    if (isColorSettingKey(key)) {
        return normalizeFixtureColor(value, colorMap);
    }

    return value;
}

/**
 * Determine whether a Clay setting is a color value.
 *
 * @param {string} key Clay setting key.
 * @returns {boolean} True for color settings.
 */
function isColorSettingKey(key) {
    return settings.isColorKey(key);
}

/**
 * Normalize fixture colors from SDK color constant names.
 *
 * @param {*} value Fixture color value.
 * @param {Object} colorMap Map of SDK color names to RGB integers.
 * @returns {number} Clay-compatible RGB integer.
 */
function normalizeFixtureColor(value, colorMap) {
    if (typeof value === 'string') {
        if (Object.prototype.hasOwnProperty.call(colorMap, value)) {
            return colorMap[value];
        }
    }

    return value;
}

module.exports = {
    read: read,
    save: save,
    resetAll: resetAll,
    fillFromPreserved: fillFromPreserved,
    shouldReset: shouldReset,
    redactForLog: redactForLog,
    hasStored: hasStored,
    getDefaults: getDefaults,
    seedDefaults: seedDefaults,
    upgradeBackfill: upgradeBackfill,
    applyDevConfig: applyDevConfig,
    applyFixtureSettings: applyFixtureSettings
};
