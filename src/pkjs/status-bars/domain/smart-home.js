// src/pkjs/status-bars/domain/smart-home.js
//
// The Smart home slot (app-slots.js APPS smartHome): whether the user's lights are on, from Hue's
// plugin, or a device's state, from Google Home's (the owner's Q3, 5 Dec: built like the Stock slot,
// with no board of its own). Its Show row picks what (SHOWS: the values of the two that Add values
// offers, known-values.js SUPPORTED, in its order), each a value of one plugin's item, and offers
// those the phone's plugins serve (app-slots-page.js); Select by and the places then pick which
// room, light or device, where the item lists several (all but Any light on: Hue's home_lights is
// one for the whole home). An on or off value starts on the Icon look with the Switch, which turns
// with it, and a temperature on Text (known-values.js startOf).
//
// Pure. ES5 only (aplite PKJS, though aplite never shows the slot); dual context, for the settings
// page (window.SmartHome).
(function () {
    /** Hue's plugin: the lights on the user's bridge (its manifest: home/home_lights, one for the
     * whole home; home/room_lights and home/light, one instance each). */
    var HUE = '6f9c1a44-3d1e-4b8a-9c2f-0d5e7a1b3c40';

    /** Google Home's plugin: the user's devices (its manifest: home/device, one instance each). */
    var GOOGLE_HOME = 'd93ea4f2-6bb2-4f51-a766-29dbe481c170';

    /** Each plugin's items the slot reads. */
    var HUE_ITEMS = ['home/home_lights', 'home/room_lights', 'home/light'];
    var GOOGLE_HOME_ITEMS = ['home/device'];

    /**
     * The Show row's choices, each a value of one plugin's item (plugin, item, property), with its
     * name, its hint (where it comes from) and what one entry of its item is (noun; '' for an item
     * of one entry, single).
     */
    var READS = [
        { id: 'anyLight', name: 'Any light on', plugin: HUE, item: 'home/home_lights', property: 'on', noun: '',
            single: true },
        { id: 'roomLights', name: 'Room lights on', plugin: HUE, item: 'home/room_lights', property: 'on',
            noun: 'room' },
        { id: 'light', name: 'Light on', plugin: HUE, item: 'home/light', property: 'on', noun: 'light' },
        { id: 'deviceOn', name: 'Device on', plugin: GOOGLE_HOME, item: 'home/device', property: 'on', noun: 'device' },
        { id: 'locked', name: 'Device locked', plugin: GOOGLE_HOME, item: 'home/device', property: 'locked',
            noun: 'device' },
        { id: 'roomTemperature', name: 'Room temperature', plugin: GOOGLE_HOME, item: 'home/device',
            property: 'ambient_temperature', noun: 'device' },
        { id: 'setpoint', name: 'Thermostat setting', plugin: GOOGLE_HOME, item: 'home/device', property: 'setpoint',
            noun: 'device' }
    ];
    READS.forEach(function (read) {
        read.properties = [read.property];
        read.hint = read.plugin === HUE ? 'From Hue.' : 'From Google Home.';
    });

    /** Each as an app's Show choice (app-slots.js APPS shows): the value alone, as it is sent. */
    var SHOWS = READS.map(function (read) {
        return { id: read.id, name: read.name, text: '{1}', values: [{ property: read.property }], lead: read.id,
            kind: 'value', plugin: read.plugin, item: read.item, noun: read.noun, single: read.single === true };
    });

    var api = {
        HUE: HUE,
        GOOGLE_HOME: GOOGLE_HOME,
        HUE_ITEMS: HUE_ITEMS,
        GOOGLE_HOME_ITEMS: GOOGLE_HOME_ITEMS,
        READS: READS,
        SHOWS: SHOWS
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SmartHome = api;
    }
})();
