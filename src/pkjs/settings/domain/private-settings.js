// src/pkjs/settings/domain/private-settings.js
//
// The settings that stay private: the one list the phone's settings logs hide
// (settings/adapter/clay-settings.js redactForLog) and that a preset never holds or takes from a
// text (page/settings/presets-page.js), so the two can't drift apart. It names the user's API
// keys, where the user is, the user's own words and another app's data.
//
// Pure. ES5; dual context: the settings page loads it too (window.PrivateSettings, after the
// modules it reads while its body runs: scripts/build-config-page.js APP_FILES).
(function () {
    var node = typeof require !== 'undefined';
    var statusCatalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var pluginSlots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;
    var weatherTabModel = node ? require('../../weather/domain/weather-tab-model.js') : window.WeatherTabModel;
    var countdownPlugins = node ? require('../../alerts/domain/countdown-plugins.js') : window.CountdownPlugins;
    var countdownSettings = node ? require('../../alerts/domain/countdown-settings.js') : window.CountdownSettings;

    // Credentials "Reset watchface" deliberately KEEPS (the forecast providers' keys,
    // and the Rainbow own-key radar key). The reset is about the face; making someone
    // dig out an API key again — one they may have paid for, or waited on an
    // activation email for — is a different and far more annoying kind of reset than
    // the one they asked for. The Weather Underground key is scraped rather than typed
    // and already lives outside the blob (storage-keys.js WU_API_KEY), so clay-settings.js
    // preserves it separately.
    var CREDENTIAL_KEYS = ['owmApiKey', 'yandexApiKey', 'tomorrowioApiKey', 'rainbowApiKey'];

    /**
     * The calendar the Next event slots of 3.5.0's test builds showed events from, the name the user
     * gave it. The slot went before the release (status-slots.js RETIRED_SLOT_ITEMS), and the page no
     * longer stores the setting, but a test build's blob keeps it until its next Save, and the settings
     * log the blob as stored.
     */
    var RETIRED_NEXT_EVENT_CALENDARS = 'nextEventCalendars';

    /**
     * The settings page's saved presets as its Save hands them back (presets-page.js): their names
     * are the user's own words. The phone takes them out of the settings before it stores those
     * (settings/adapter/presets-store.js), so the logs never meet them; hidden all the same.
     */
    var PRESETS_KEY = 'presets';

    /**
     * The settings a log line hides and a preset leaves out: the credentials, each place the user
     * typed, the watch's location and the Weather tab's saved places, since neither says where the
     * user is, and of each slot's Plugin value (status-line-catalog.js pluginValueKeys) the values,
     * which name another app's rooms, devices or places, its data, and the slot text, the user's own
     * words; the plugins' Updates (plugin-value-slots.js EVERY_KEY), which names the other apps'
     * plugins the slots read; the calendar a test build's Next event slots showed
     * (RETIRED_NEXT_EVENT_CALENDARS); of the settings a slot kept before it had values, the instance
     * it picks and the label; and the saved presets (PRESETS_KEY). Each countdown's text card is kept
     * in the same settings, under its own key (countdown-settings.js keyOf), so it hides the same way.
     */
    var HIDDEN_KEYS = CREDENTIAL_KEYS.concat(['location', pluginSlots.EVERY_KEY, RETIRED_NEXT_EVENT_CALENDARS,
        PRESETS_KEY], weatherTabModel.SLOT_KEYS, statusCatalog.everySlotKey().concat(countdownPlugins.KINDS.map(function (kind) {
            return countdownSettings.keyOf(kind.id);
        })).reduce(function (hidden, slotKey) {
            var keys = statusCatalog.pluginValueKeys(slotKey);
            return hidden.concat([keys.values, keys.text, keys.instance, keys.label]);
        }, []));

    var HIDDEN = {};
    HIDDEN_KEYS.forEach(function (key) { HIDDEN[key] = true; });

    /**
     * @param {string} key A settings key.
     * @returns {boolean} Whether it is one of HIDDEN_KEYS: kept out of the logs and the presets.
     */
    function isHidden(key) {
        return Object.prototype.hasOwnProperty.call(HIDDEN, key);
    }

    var api = {
        CREDENTIAL_KEYS: CREDENTIAL_KEYS,
        RETIRED_NEXT_EVENT_CALENDARS: RETIRED_NEXT_EVENT_CALENDARS,
        PRESETS_KEY: PRESETS_KEY,
        HIDDEN_KEYS: HIDDEN_KEYS,
        isHidden: isHidden
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PrivateSettings = api;
    }
})();
