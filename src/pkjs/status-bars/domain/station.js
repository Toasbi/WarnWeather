// src/pkjs/status-bars/domain/station.js
//
// The Weather station slot (app-slots.js APPS station): a reading of the user's Netatmo station,
// from Netatmo Weather's plugin (weather/netatmo: one instance for each module, the outdoor ones
// first, each reading in the user's units). The slot's Reading row picks which (READINGS), each
// from the first module that measures it (plugin-reader.js instanceFor: the outdoor module's
// temperature, the indoor module's CO₂); its Show row how (KINDS): with its unit as the plugin
// sends it, without it, or, for a reading that reaches 1,000, short ('CO2 1.2k', value-format.js
// 'short'), with the Decimals row's digits (canvas round 45, the Weather station board). Each pair
// writes the slot's text and values (SHOWS), as the Stock slot's Show does.
//
// A slot starts on CO₂ shown short, as the board draws it (START); a reading picked starts on its
// own way (READINGS start): air pressure reads better whole, like 1013 hPa.
//
// Pure. ES5 only (aplite PKJS, though aplite never shows the slot); dual context, for the settings
// page (window.Station).
(function () {
    /** Netatmo Weather's plugin. */
    var NETATMO = 'e85a04a2-6c15-4486-8ae3-2808fb447e3a';

    /** Its item. */
    var ITEM = 'weather/netatmo';

    /** Where a reading comes from, the Reading row's hint. */
    var OUTDOOR = 'From your station\'s outdoor module, where it has one.';
    var INDOOR = 'From your station\'s indoor module.';
    var GAUGE = 'From your station\'s rain gauge.';

    /**
     * The Reading row's choices, in the order Add value lists them (known-values.js SUPPORTED): each
     * its property (id, properties), its name and hint, the word the slot writes before it ('' for
     * none: its unit says it), whether it reaches 1,000 and so can show short (big), and the Show
     * choice a slot that picks it starts on (start: a KINDS id).
     */
    var READINGS = [
        { id: 'temperature', name: 'Temperature', hint: OUTDOOR, word: '', big: false, start: 'unit' },
        { id: 'humidity', name: 'Humidity', hint: OUTDOOR, word: '', big: false, start: 'unit' },
        { id: 'co2', name: 'CO₂', hint: INDOOR, word: 'CO2', big: true, start: 'short' },
        { id: 'pressure', name: 'Air pressure', hint: INDOOR, word: '', big: true, start: 'unit' },
        { id: 'rain_1h', name: 'Rain in the last hour', hint: GAUGE, word: '', big: false, start: 'unit' },
        { id: 'rain_today', name: 'Rain today', hint: GAUGE, word: '', big: false, start: 'unit' },
        { id: 'high', name: 'Today\'s high', hint: OUTDOOR, word: '', big: false, start: 'unit' },
        { id: 'low', name: 'Today\'s low', hint: OUTDOOR, word: '', big: false, start: 'unit' }
    ];
    READINGS.forEach(function (reading) { reading.properties = [reading.id]; });

    /**
     * The Show row's choices, by their names while Netatmo Weather is not read: each the format its
     * reading shows in (value-format.js FORMATS) and its digits (`true` for the Decimals row's), and
     * whether only a reading that reaches 1,000 offers it.
     */
    var KINDS = [
        { id: 'unit', name: 'With its unit', format: '', decimals: '', big: false },
        { id: 'bare', name: 'Without its unit', format: 'bare', decimals: '', big: false },
        { id: 'short', name: 'Short', format: 'short', decimals: true, big: true }
    ];

    /** Every pair of reading and kind it offers, as an app's Show choices (app-slots.js APPS shows). */
    var SHOWS = [];
    READINGS.forEach(function (reading) {
        KINDS.forEach(function (kind) {
            if (kind.big && !reading.big) { return; }
            SHOWS.push({ id: reading.id + kind.id.charAt(0).toUpperCase() + kind.id.slice(1), name: kind.name,
                text: reading.word ? reading.word + ' {1}' : '{1}',
                values: [{ property: reading.id, format: kind.format, decimals: kind.decimals }],
                lead: reading.id, kind: kind.id });
        });
    });

    /** Where a slot starts: CO₂ shown short. */
    var START = 'co2Short';

    var api = {
        NETATMO: NETATMO,
        ITEM: ITEM,
        READINGS: READINGS,
        KINDS: KINDS,
        SHOWS: SHOWS,
        START: START
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.Station = api;
    }
})();
