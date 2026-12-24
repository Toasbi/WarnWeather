// src/pkjs/page/weather/radar-schema.js — ES5, PKJS-parsed. How the rain radar's graph looks. Where
// its data comes from is the Data sources' (data-sources-schema.js).
// Bars from [Bottom | Top]: the values, from the module whose reading the wire packs
// (forecast-graphs/domain/graph-wire.js).
var DRAW_FROM = require('../../forecast-graphs/domain/draw-from.js');
var rainBarHints = require('../forecast-graphs/rain-bar-hints.js');
var BARS_TOP_HINT = rainBarHints.BARS_TOP_HINT;
var MULTICOLOR_HINT = rainBarHints.MULTICOLOR_HINT;
var WHITE_HINT = rainBarHints.WHITE_HINT;
var SCALE_NOTE = rainBarHints.SCALE_NOTE;
var BW_LEGEND = rainBarHints.BW_LEGEND;
// The gates and copy links the schema's modules share.
var gates = require('../settings/schema-gates.js');
var COLOR_THEME_WHEN = gates.COLOR_THEME_WHEN;
var LINE_STYLES_WHEN = gates.LINE_STYLES_WHEN;
var sectionLink = gates.sectionLink;
var DATA_SOURCES_LINK = gates.DATA_SOURCES_LINK;

var RADAR = {
// ── Rain radar pane ──
pane: 'radar',
id: 'radar',
showWhen: {env: 'radar'},
items: [{
    // With the radar off there is nothing to set up here: say where it goes back
    // on (its source lives in Setup › Data sources).
    type: 'staticText',
    style: 'info',
    text: 'The rain radar is off. Turn it on in ' + DATA_SOURCES_LINK + '.',
    showWhen: {key: 'radarEnabled', eq: false}
}, {
    // On, but no screen shows the rain radar: its look has nothing to show yet. The
    // link brings the Screens card into view, where a screen is picked to add it to.
    type: 'staticText',
    style: 'info',
    text: 'No screen shows the rain radar. Add it to a screen on the '
        + sectionLink('screens', 'Watchface tab') + '.',
    showWhen: {all: [{key: 'radarEnabled', ne: false}, {key: 'radarMode', ne: 'graph'}]}
}, {
    // The rain radar's Off, kept apart from its source (2.6): off, the phone fetches
    // no radar and radarProvider stays the source a turn back on restores. radarMode
    // follows the screens and this (screens.js deriveModes); the 2.6 migration sets it
    // from the radarMode an install had (settings/domain/migrations/screens.js).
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
    // barColorDefault). See rainBarColor above.
    defaultValue: 'multicolor',
    hintByValue: {multicolor: MULTICOLOR_HINT, white: WHITE_HINT},
    // The bar-scale note follows the colour's own words (the engine hands the
    // resolver the hintByValue entry as args.staticHint).
    hintFrom: {resolver: 'radarColorHint', args: {note: SCALE_NOTE}},
    capabilities: ['COLOR'],
    // VALUE stays 'white' for wire compatibility (the watch resolves it to the
    // right polarity color itself — see rain-tier.js); only the label changes.
    options: [['Multicolor', 'multicolor'], ['Solid', 'white']],
    showWhen: {all: [{key: 'radarMode', eq: 'graph'}, COLOR_THEME_WHEN]}
}, {
    // B&W watches and themes have no Radar color row: the legend stands alone.
    type: 'staticText',
    text: BW_LEGEND,
    hinted: true,
    showWhen: {all: [
        {not: {all: [{env: 'color'}, COLOR_THEME_WHEN]}},
        {key: 'radarMode', eq: 'graph'}
    ]}
}, {
    // The radar's sky rows (radar-sky.js): an extra Open-Meteo request per
    // fetch, on by default (a missing key reads as on everywhere: radar-sky.js
    // skySourceIdFor, index.js, telemetry-settings.js). Only the radar GRAPH draws them,
    // like the no-rain text below; fetch-cycle.js (radarSky.skySourceIdFor) clears
    // them whenever the graph is not shown.
    type: 'toggle',
    messageKey: 'radarSky',
    label: 'Clouds, sun & lightning',
    defaultValue: true,
    hint: 'Two thin stripes under the radar\'s time axis show the next two hours, one cell per quarter hour.<br>The top stripe shows clouds: a full stripe means overcast. Thin high cloud, which the sun shines through, counts half.<br>The bottom stripe shows sun: a full stripe means sunshine as strong as on a clear day at that time of day, so a low morning sun can be full too.<br>Thin cloud can let the sun through, so both stripes can show at once. A bolt marks expected thunderstorms. This data comes from Open-Meteo, whatever the radar source.',
    showWhen: {key: 'radarMode', eq: 'graph'}
}, {
    // Custom quiet-state text: drawn in the radar GRAPH when the nowcast
    // finds no rain in the whole window. Ships visibly with the watch's
    // built-in default so users override the actual message. The UI
    // maxlength is a soft character cap; the phone re-truncates to 24
    // UTF-8 BYTES at pack time. Empty/whitespace-only text shows no line.
    // A 1.23.0 migration moved older empty values (which meant "default")
    // and the untouched old default "No rain ahead" to "You're good :)". Only rain_radar_layer.c
    // draws it, so the field follows the graph ('graph'), not the radar
    // as a whole — in 'status'/'countdown' there is no plot to write on.
    type: 'text',
    messageKey: 'radarNoRainText',
    label: 'No-rain message',
    defaultValue: "You're good :)",
    attributes: {maxlength: 24},
    hint: 'Shown in the radar graph when no rain is coming. The default is “You\'re good :)”. Up to 24 characters. Leave it empty to show nothing.',
    showWhen: {key: 'radarMode', eq: 'graph'}
}, {
    // Bars from [Bottom | Top] (draw-from.js radarBarFrom): the radar graph's
    // rain bars, the exact spot's and DWD's nearby-area ones together, hang
    // under the time axis (and under the sky rows). Only the graph draws bars;
    // LINE_STYLES_WHEN states the watch side's WW_LINE_STYLE dependency. Top for a
    // new install (the owner, 11 Dec: "The rain radar bars should be drawn top to
    // bottom"); an existing install keeps what it had (clay-settings.js
    // upgradeBackfill), and a Rain radar card sets Top (screen-presets.js KINDS sets).
    type: 'segmented',
    messageKey: 'radarBarFrom',
    label: 'Bars from',
    defaultValue: DRAW_FROM.TOP,
    hintByValue: {top: BARS_TOP_HINT},
    options: [['Bottom', DRAW_FROM.BOTTOM], ['Top', DRAW_FROM.TOP]],
    more: true,
    showWhen: {all: [{key: 'radarMode', eq: 'graph'}, LINE_STYLES_WHEN]}
}]
// The rain alert's time window (rainCountdownHorizon) used to close this
// section; it is set in the Rain alert dialog (Alerts › Rain) alone.
};

module.exports = {RADAR: RADAR};
