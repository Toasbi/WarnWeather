// src/pkjs/status-bars/domain/known-values.js — ES5. The plugin values WarnWeather knows, by the
// vocabulary's 'category/item/property', which every plugin that serves a source shares (the
// weather plugins all serve weather/location): each one's name in a Plugin value slot's dialog,
// and the ones it supports (SUPPORTED), which Add values offers as presets (presetsOf), with the
// Look and the icon a slot starts on for each. plugin-value-page.js labelOf names every other
// value after its property, and Add values lists those under More options: the plugin's own, as
// it sends them.
//
// A value is supported where WarnWeather has checked what it prints, and it says something the
// watchface shows nowhere else that changes slowly enough for the slot's Updates (every 15 minutes
// at most). So not the weather WarnWeather draws itself (the forecast's temperature, condition, UV
// index, wind and sun; a weather station's own readings are not that), nor a value that changes
// by the minute (the phone's battery, the song playing), nor Muninn's days left, which the Watch
// battery slot shows. A share price is the owner's call: it shows as of the slot's last read. Nor,
// since 3.5.0, the phone's Wi-Fi and mobile data: Add value leads the Phone to its slot of its own
// (plugin-value-page.js addPlugins), so no preset of them is offered, and a slot that holds one
// keeps it under its name (RAW_NAMES).
//
// Dual-context: a CommonJS module on the phone (plugin-value-list.js keeps the values it supports
// ahead of the dialog's cap) and in the tests, a plain concatenated <script> in the settings page
// (scripts/build-config-page.js APP_FILES, after plugin-values.js, which it binds while its body
// runs, and ahead of plugin-value-page.js, which binds it; window.KnownValues).
(function () {
    var pluginValues = typeof require !== 'undefined' ? require('./plugin-values.js')
        : window.PluginValues;

    /**
     * The values WarnWeather supports, by 'category/item/property': each one's name, and the Look
     * and the icon a slot starts on for it (plugin-values.js LOOKS and ICON_FORMS) where they are
     * not where any slot starts (the text alone). One that is on or off and says it in words that
     * mean nothing beside the other slots ('On', 'Yes') starts on an icon that turns. Each is a
     * preset of its own (presetsOf), with the digits after the point it shows (decimals, As sent
     * where none is given), but one that says little alone (alone: false, a ticker), which is
     * offered in a pair only (PAIRS). A preset takes its value's name, but where it shows no place
     * beside it (preset): the calendar's take the next event and say so ('Next event'), while the
     * value's own name ('Name') goes with the event its row names ('Name, next event').
     */
    var SUPPORTED = {
        'phone/phone_state/cell': { name: 'Network type' },
        'weather/location/high': { name: 'Today\'s high' },
        'weather/location/low': { name: 'Today\'s low' },
        'weather/location/humidity': { name: 'Humidity' },
        'weather/location/precipitation': { name: 'Chance of precipitation' },
        'weather/location/cloud_cover': { name: 'Cloud cover' },
        'weather/location/precipitation_amount': { name: 'Precipitation amount' },
        'calendar/event/name': { name: 'Name', preset: 'Next event', look: 'both', icon: 'calendar' },
        'calendar/event/starts_at': { name: 'Starts', preset: 'Next event\'s start', look: 'both', icon: 'calendar' },
        'muninn/stats/batteryLife': { name: 'Days per charge' },
        'muninn/stats/lastWeekRate': { name: 'Drain per day' },
        'home/home_lights/on': { name: 'Any light on', look: 'icon', icon: 'switch' },
        'home/room_lights/on': { name: 'Room lights on', look: 'icon', icon: 'switch' },
        'home/light/on': { name: 'Light on', look: 'icon', icon: 'switch' },
        'home/device/on': { name: 'Device on', look: 'icon', icon: 'switch' },
        'home/device/locked': { name: 'Device locked', look: 'icon', icon: 'switch' },
        'home/device/ambient_temperature': { name: 'Room temperature' },
        'home/device/setpoint': { name: 'Thermostat setting' },
        'weather/netatmo/temperature': { name: 'Temperature' },
        'weather/netatmo/humidity': { name: 'Humidity' },
        'weather/netatmo/co2': { name: 'CO\u2082' },
        'weather/netatmo/pressure': { name: 'Air pressure' },
        'weather/netatmo/rain_1h': { name: 'Rain in the last hour' },
        'weather/netatmo/rain_today': { name: 'Rain today' },
        'weather/netatmo/high': { name: 'Today\'s high' },
        'weather/netatmo/low': { name: 'Today\'s low' },
        'finance/stock/ticker': { name: 'Ticker', alone: false },
        'finance/stock/price': { name: 'Share price', decimals: '0' },
        'finance/stock/day_change_percent': { name: 'Today\'s change in %', decimals: '1' },
        // Tide works its times out itself, from the spot and the date, and its own faces mark them
        // as estimates.
        'tide/spot/next_high': { name: 'Next high tide (estimate)', look: 'both', icon: 'tide' },
        'tide/spot/next_low': { name: 'Next low tide (estimate)', look: 'both', icon: 'tide' },
        'tide/spot/state': { name: 'Tide rising or falling', look: 'both', icon: 'tide' }
    };

    /**
     * The presets of two values that Add values offers for an item, by 'category/item': each one's
     * name and its values' properties, in the order the slot text shows them. Each value shows as
     * its own preset does (SUPPORTED).
     */
    var PAIRS = {
        'finance/stock': [{ name: 'Ticker and today\'s change', properties: ['ticker', 'day_change_percent'] },
            { name: 'Ticker and share price', properties: ['ticker', 'price'] }],
        'calendar/event': [{ name: 'Next event and its start', properties: ['name', 'starts_at'] }]
    };

    /**
     * The names of the raw values WarnWeather knows, by 'category/item/property', where the
     * property's own says too little, misspells it ('Wi-Fi' for wifi), or reads unlike its
     * neighbours ('Ends' beside 'Starts'; 'Calendar name' beside the event's Name, which 'Calendar'
     * alone would read as).
     */
    var RAW_NAMES = {
        'phone/phone_state/wifi': 'Wi-Fi',
        'calendar/event/ends_at': 'Ends',
        'calendar/event/calendar': 'Calendar name',
        'muninn/stats/daysRemaining': 'Days left',
        'weather/netatmo/battery': 'Module battery',
        'weather/netatmo/reachable': 'Module online',
        'weather/netatmo/updated': 'Measured at',
        'finance/stock/day_change': 'Today\'s change',
        'tide/spot/level': 'Tide level'
    };


    /**
     * @param {Object} table A table (SUPPORTED, RAW_NAMES).
     * @param {string} key A value's id (plugin-values.js valueId).
     * @returns {*} The table's entry for it, or null.
     */
    function entryIn(table, key) {
        return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
    }

    /**
     * @param {string} category A value's source's category.
     * @param {string} item Its item.
     * @param {string} property Its property.
     * @returns {?string} Its name, where WarnWeather knows it (SUPPORTED, RAW_NAMES), or null.
     */
    function nameOf(category, item, property) {
        var key = pluginValues.valueId(category, item, property);
        var value = entryIn(SUPPORTED, key);
        return value ? value.name : entryIn(RAW_NAMES, key);
    }

    /**
     * Whether a value is one WarnWeather supports, which Add value lists first.
     * @param {string} category A value's source's category.
     * @param {string} item Its item.
     * @param {string} property Its property.
     * @returns {boolean} Whether SUPPORTED holds it.
     */
    function supports(category, item, property) {
        return entryIn(SUPPORTED, pluginValues.valueId(category, item, property)) !== null;
    }

    /**
     * @param {string} category A value's source's category.
     * @param {string} item Its item.
     * @param {string} property Its property.
     * @returns {?{look: (string|undefined), icon: (string|undefined)}} The Look and the icon a
     *   slot starts on for a value WarnWeather supports, each where it is not where any slot
     *   starts; null for any other value.
     */
    function startOf(category, item, property) {
        var value = entryIn(SUPPORTED, pluginValues.valueId(category, item, property));
        return value ? { look: value.look, icon: value.icon } : null;
    }

    /**
     * A preset Add values offers (presetsOf).
     * @typedef {Object} Preset
     * @property {string} id Its properties, '+' between them: one of its item's presets alone has it.
     * @property {string} name Its name.
     * @property {Array<{property: string, decimals: string}>} values Its values, in the order the
     *   slot text shows them, each with the digits after the point it shows ('' for As sent).
     */

    /**
     * @param {string} name A preset's name. @param {string} prefix Its item's 'category/item/'.
     * @param {string[]} properties Its values' properties.
     * @returns {Preset}
     */
    function presetOf(name, prefix, properties) {
        return { id: properties.join('+'), name: name, values: properties.map(function (property) {
            return { property: property, decimals: (entryIn(SUPPORTED, prefix + property) || {}).decimals || '' };
        }) };
    }

    /**
     * The presets Add values offers for one of a plugin's items: the pairs it has both values of
     * (PAIRS), then each value WarnWeather supports that it has and that stands alone, in
     * SUPPORTED's order.
     * @param {string} category The item's category. @param {string} item The item.
     * @param {string[]} properties The properties the plugin gives it.
     * @returns {Preset[]}
     */
    function presetsOf(category, item, properties) {
        var prefix = category + '/' + item + '/';
        /** @param {string} property A property. @returns {boolean} Whether the item has it. */
        function has(property) { return properties.indexOf(property) !== -1; }
        var out = (entryIn(PAIRS, category + '/' + item) || []).filter(function (pair) {
            return pair.properties.every(has);
        }).map(function (pair) { return presetOf(pair.name, prefix, pair.properties); });
        Object.keys(SUPPORTED).forEach(function (key) {
            var property = key.slice(prefix.length);
            if (key.indexOf(prefix) === 0 && has(property) && SUPPORTED[key].alone !== false) {
                out.push(presetOf(SUPPORTED[key].preset || SUPPORTED[key].name, prefix, [property]));
            }
        });
        return out;
    }

    var api = { SUPPORTED: SUPPORTED, nameOf: nameOf, supports: supports, startOf: startOf, presetsOf: presetsOf };

    // Dual-context export, the tail of status-line-catalog.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.KnownValues = api;
    }
})();
