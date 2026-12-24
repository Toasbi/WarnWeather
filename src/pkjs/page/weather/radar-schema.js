// src/pkjs/page/weather/radar-schema.js — ES5, PKJS-parsed. How the rain radar's graph looks, for
// every screen that shows it. Where its data comes from is the Data sources' (data-sources-schema.js).
// Bars from [Bottom | Top]: the values, from the module whose reading the wire packs
// (forecast-graphs/domain/graph-wire.js).
var DRAW_FROM = require('../../forecast-graphs/domain/draw-from.js');
var rainBarHints = require('../forecast-graphs/rain-bar-hints.js');
var gates = require('../settings/schema-gates.js');

var RADAR_ON = {key: 'radarEnabled', ne: false};

/** The dialog behind the Rain radar's row in Your graphs and in the screen editor. */
var RADAR = {
    sheetOnly: true,
    sheetId: 'radarGraph',
    title: 'Rain radar',
    pinBlock: 'radarGraph',
    showWhen: {env: 'radar'},
    items: [{
        type: 'staticText',
        style: 'info',
        text: 'The rain radar is off. Turn it on in ' + gates.DATA_SOURCES_LINK + '.',
        showWhen: {key: 'radarEnabled', eq: false}
    }, {
        type: 'staticText',
        style: 'info',
        text: 'No screen shows the rain radar. Add it to a screen in ' + gates.SCREENS_LINK + '.',
        showWhen: {all: [RADAR_ON, {key: 'radarMode', ne: 'graph'}]}
    }, gates.sharedByScreens(), {
        // The rain radar's Off, kept apart from its source: off, the phone fetches no radar and
        // radarProvider stays the source a turn back on restores. radarMode follows the screens
        // and this (screens.js deriveModes).
        type: 'hidden',
        messageKey: 'radarEnabled',
        defaultValue: true
    }, {
        // The rain radar's source, stored on its own: Setup's Rain radar picker
        // (radarSource, page-only) writes it, and Off leaves it as it is.
        type: 'hidden',
        messageKey: 'radarProvider',
        defaultValue: 'rainbow'
    }, {
        type: 'segmented',
        messageKey: 'radarColor',
        label: 'Radar color',
        // Dark-polarity default; light starts on Solid (resolve-ink.js's
        // barColorDefault). See rainBarColor (graphs-schema.js).
        defaultValue: 'multicolor',
        hintByValue: {multicolor: rainBarHints.MULTICOLOR_HINT, white: rainBarHints.WHITE_HINT},
        // The bar-scale note follows the color's own words (the engine hands the
        // resolver the hintByValue entry as args.staticHint).
        hintFrom: {resolver: 'radarColorHint', args: {note: rainBarHints.SCALE_NOTE}},
        capabilities: ['COLOR'],
        // VALUE stays 'white' for wire compatibility (the watch resolves it to the
        // right polarity color itself — see rain-tier.js); only the label changes.
        options: [['Multicolor', 'multicolor'], ['Solid', 'white']],
        showWhen: {all: [RADAR_ON, gates.COLOR_THEME_WHEN]}
    }, {
        // B&W watches and themes have no Radar color row: the legend stands alone.
        type: 'staticText',
        text: rainBarHints.BW_LEGEND,
        hinted: true,
        showWhen: {all: [{not: {all: [{env: 'color'}, gates.COLOR_THEME_WHEN]}}, RADAR_ON]}
    }, {
        // Bars from [Bottom | Top] (draw-from.js radarBarFrom): the radar graph's rain bars, the
        // exact spot's and DWD's nearby-area ones together, hang under the time axis (and under the
        // sky rows). LINE_STYLES_WHEN states the watch side's WW_LINE_STYLE dependency. Top for a
        // new install; an existing one keeps what it had (clay-settings.js upgradeBackfill), and a
        // Rain radar card sets Top (screen-presets.js KINDS sets).
        type: 'segmented',
        messageKey: 'radarBarFrom',
        label: 'Bars from',
        defaultValue: DRAW_FROM.TOP,
        hintByValue: {top: rainBarHints.BARS_TOP_HINT},
        options: [['Bottom', DRAW_FROM.BOTTOM], ['Top', DRAW_FROM.TOP]],
        showWhen: {all: [RADAR_ON, gates.LINE_STYLES_WHEN]}
    }, {
        // The radar's sky rows (radar-sky.js): an extra Open-Meteo request per
        // fetch, on by default (a missing key reads as on everywhere: radar-sky.js
        // skySourceIdFor, index.js, telemetry-settings.js). Only the radar GRAPH draws them;
        // fetch-cycle.js (radarSky.skySourceIdFor) clears them whenever no screen shows it.
        type: 'toggle',
        messageKey: 'radarSky',
        label: 'Clouds, sun, and lightning',
        defaultValue: true,
        hint: 'Two stripes under the time axis show the next 2 hours: clouds on top, sun below. A full stripe '
            + 'means overcast, or full sun for that time of day. A bolt marks expected thunderstorms. '
            + 'The data comes from Open-Meteo, whatever the radar source.',
        showWhen: RADAR_ON
    }, {
        // The quiet-state text the radar GRAPH draws (rain_radar_layer.c) when the nowcast finds no
        // rain in the whole window. Ships visibly with the watch's built-in default so users
        // override the actual message. The UI maxlength is a soft character cap; the phone
        // re-truncates to 24 UTF-8 BYTES at pack time. Empty/whitespace-only text shows no line.
        type: 'text',
        messageKey: 'radarNoRainText',
        label: 'No-rain message',
        defaultValue: "You're good :)",
        attributes: {maxlength: 24},
        hint: 'Shows in the graph when no rain is coming. Up to 24 characters. To show nothing, leave it empty.',
        showWhen: RADAR_ON
    }]
};

module.exports = {RADAR: RADAR};
