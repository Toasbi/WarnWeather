// src/pkjs/settings/domain/app-presets.js
//
// The app's presets (CONTEXT.md, App's presets): the presets WarnWeather comes with, each watch its
// own. The settings page's Discover presets shows a watch's under From WarnWeather, to try (Apply)
// and to add to My presets (Add to My presets: a copy, which counts towards saved-presets.js
// MAX_PRESETS and is the user's to rename and delete). The phone hands the page those of its watch
// (forWatch), beside the user's list (settings/adapter/saved-presets-store.js pageData). A new
// install's list starts empty.
//
// A watch's are, in the order Discover presets shows them (forWatch):
//  - the owner's own marked `first` (ENTRIES), each on the watch it was saved on: WarnWeather
//    creator's daily, on the Pebble Time 2 (the owner, 13 Dec: "Move the creator preset to the top");
//  - MADE: the presets made for it (app-presets.generated.js, which scripts/gen-app-presets.js
//    writes; never edit it by hand): the owner's Keep it simple look, with the screens of Add a
//    screen's cards, a Default of each forecast length the watch has (24 hours alone has a Default
//    without its calendar too), alone and with a Health screen, a Rain radar screen or both to
//    flick to, then a few of them again with the Bitham clock and Bold values off (Elegant), each as
//    the settings page saves it on that watch. The same idea has the same id on every watch. aplite,
//    whose Watchface tab has no screens, gets none; a watch MADE doesn't name gets those made for
//    one the page doesn't know ('');
//  - ENTRIES: the owner's others, each on the watch it was saved on (the watch its text names).
// Each is:
//  - id: a name for it that never changes, even when the preset is renamed here later. A copy in a
//    list keeps its id and the watch it was made for, and Discover presets goes by both to say the
//    list holds it, so a new id would offer the preset again beside the copy. A preset that takes
//    another's place takes a new id, so a copy of the one before isn't counted as it; the old id is
//    never used again. Lower case letters, digits and '-', at most saved-presets.js ID_MAX
//    characters.
//  - first: true for one Discover presets shows before MADE (left out for the others).
//  - text: the preset's text as its Copy gives it (saved-presets.js toText: the header line, then
//    the preset packed in letters), or as the dev builds' Copy gave it (format 1: the header line,
//    then the JSON, which reads as people can), pasted as is. In ES5 it is one string, a line of the
//    text a line here (format 2's letters in pieces a line long):
//      { id: 'rain-focus',
//        text: 'WarnWeather preset, format 1, v3.6.1 release, watch emery\n'
//          + '{\n'
//          + ' "format": 1,\n'
//          + ' ...\n'
//          + '}\n' }
// test/settings/domain/app-presets.test.js reads every one back, and
// test/page/settings/saved-presets-look.test.js checks that the settings page keeps each of its values
// on the watch it was saved on; test/settings/domain/app-presets-generated.test.js holds MADE to what
// the page makes now.
//
// The phone holds them, never the settings page's script: the page gets its watch's in its data:
// URL (settings/adapter/saved-presets-store.js forPage), packed as a list apart from the user's, in
// a room of their own (saved-presets.js APP_ROOM). The module's test holds each watch's within it;
// test/settings/adapter/settings-url-budget.test.js counts them at it.
//
// Pure. ES5 (PKJS). Every function reads api.ENTRIES and api.MADE when it is called, so a test can
// stand its own presets in.
(function () {
    var presets = require('./saved-presets.js');
    // The presets made for each watch (MADE above), by its platform: each watch's packed as a list.
    var MADE = require('./app-presets.generated.js');

    // ═════════════════════════════════════════════════════════════════════════════════════════
    // THE APP'S PRESETS: the owner's, each as { id, text } (above).
    // ═════════════════════════════════════════════════════════════════════════════════════════
    var ENTRIES = [
        { id: 'weathergraph-health',
            text: 'WarnWeather preset, format 1, v3.6.1 dev, watch emery\n'
                + '{\n'
                + ' "format": 1,\n'
                + ' "name": "Weathergraph + Health",\n'
                + ' "watch": "emery",\n'
                + ' "version": "3.6.1",\n'
                + ' "build": "dev",\n'
                + ' "values": {\n'
                + '  "layoutPreset": "custom",\n'
                + '  "viewCount": "2",\n'
                + '  "customLayoutSeeded": true,\n'
                + '  "healthMode": "all",\n'
                + '  "viewTop0": "forecast",\n'
                + '  "viewBody0": "none",\n'
                + '  "viewOrder0": "CTAB",\n'
                + '  "viewTopSize0": "fill",\n'
                + '  "viewStyle0": "6",\n'
                + '  "viewLength0": "120",\n'
                + '  "viewHighLow0": "off",\n'
                + '  "viewGridLines0": true,\n'
                + '  "viewGridValues0": "both",\n'
                + '  "viewShading0": true,\n'
                + '  "viewDaily0": "1",\n'
                + '  "viewDailyIcons0": false,\n'
                + '  "viewDailyWeekdays0": true,\n'
                + '  "viewDailyBold0": true,\n'
                + '  "viewDailyStack0": true,\n'
                + '  "viewTop1": "health",\n'
                + '  "viewBody1": "none",\n'
                + '  "viewUpper1": "health",\n'
                + '  "viewOrder1": "CTAB",\n'
                + '  "viewTopSize1": "fill",\n'
                + '  "viewLength1": "",\n'
                + '  "viewHighLow1": "",\n'
                + '  "viewGridLines1": "",\n'
                + '  "viewGridValues1": "",\n'
                + '  "viewShading1": "",\n'
                + '  "viewDailyIcons1": false,\n'
                + '  "viewDailyWeekdays1": true,\n'
                + '  "viewDailyBold1": true,\n'
                + '  "viewDailyStack1": true,\n'
                + '  "viewTop2": "none",\n'
                + '  "viewBody2": "health",\n'
                + '  "viewUpper2": "health",\n'
                + '  "viewOrder2": "TCAB",\n'
                + '  "viewLength2": "",\n'
                + '  "viewHighLow2": "",\n'
                + '  "viewGridLines2": "",\n'
                + '  "viewGridValues2": "",\n'
                + '  "viewShading2": "",\n'
                + '  "viewDailyIcons2": false,\n'
                + '  "viewDailyWeekdays2": true,\n'
                + '  "viewDailyBold2": true,\n'
                + '  "viewDailyStack2": true,\n'
                + '  "statusTopLeft": "aqi",\n'
                + '  "statusTopRight": "battery",\n'
                + '  "statusBar4Left": "temp",\n'
                + '  "statusBar4Mid": "date",\n'
                + '  "statusBar4Right": "aqi",\n'
                + '  "statusBar5Left": "temp",\n'
                + '  "statusBar5Mid": "condition",\n'
                + '  "statusBar5Right": "humidity",\n'
                + '  "statusBar4Made": true,\n'
                + '  "statusBar5Made": true,\n'
                + '  "statusBar4Name": "Second watch",\n'
                + '  "threshAqiOn": true,\n'
                + '  "moonSlotShows": "lit",\n'
                + '  "batterySlotLook": "both",\n'
                + '  "batterySlotDisplay": "days",\n'
                + '  "graphStyles": {\n'
                + '   "names": [\n'
                + '    "",\n'
                + '    "Long forecast",\n'
                + '    "",\n'
                + '    "",\n'
                + '    "Clean",\n'
                + '    ""\n'
                + '   ],\n'
                + '   "styles": [\n'
                + '    null,\n'
                + '    {\n'
                + '     "thirdLineStyle": "stripeTop",\n'
                + '     "fourthLine": "feels",\n'
                + '     "fourthLineStyle": "line",\n'
                + '     "forecastHours": "72",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "right"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "forecastHours": "120",\n'
                + '     "forecastAxisNumbers": "off",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "both",\n'
                + '     "gcPrecipLineDark": "#55FFFF",\n'
                + '     "gcPrecipFillDark": "#000055"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLine": "feels",\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "fourthLine": "gust",\n'
                + '     "fourthLineStyle": "bold",\n'
                + '     "rainBarColor": "white",\n'
                + '     "cloudLineFrom": "top",\n'
                + '     "windLineFrom": "top",\n'
                + '     "forecastHours": "24",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "off",\n'
                + '     "gustLineShow": "alert",\n'
                + '     "gcCloudLineDark": "#555555",\n'
                + '     "gcCloudFillDark": "#555555",\n'
                + '     "gcGustLineDark": "#FFFF00"\n'
                + '    },\n'
                + '    {\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    },\n'
                + '    {\n'
                + '     "rainBarColor": "white",\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    }\n'
                + '   ]\n'
                + '  },\n'
                + '  "forecastHours": "24",\n'
                + '  "gridLines": true,\n'
                + '  "gridValues": "off",\n'
                + '  "gcCloudLineDark": "#555555",\n'
                + '  "gcCloudFillDark": "#555555",\n'
                + '  "gcGustLineDark": "#FFFF00",\n'
                + '  "secondaryLine": "feels",\n'
                + '  "secondaryLineStyle": "stripeTop",\n'
                + '  "cloudLineFrom": "top",\n'
                + '  "windLineFrom": "top",\n'
                + '  "secondaryLineFill": false,\n'
                + '  "gustLineShow": "alert",\n'
                + '  "thirdLine": "cloud",\n'
                + '  "thirdLineStyle": "stripeTop",\n'
                + '  "fourthLine": "precip_prob",\n'
                + '  "fourthLineStyle": "stripeTop",\n'
                + '  "fifthLine": "gust",\n'
                + '  "fifthLineStyle": "bold",\n'
                + '  "radarNoRainText": ""\n'
                + ' }\n'
                + '}\n' },
        { id: 'basic-weather',
            text: 'WarnWeather preset, format 1, v3.6.1 dev, watch emery\n'
                + '{\n'
                + ' "format": 1,\n'
                + ' "name": "Basic weather",\n'
                + ' "watch": "emery",\n'
                + ' "version": "3.6.1",\n'
                + ' "build": "dev",\n'
                + ' "values": {\n'
                + '  "layoutPreset": "custom",\n'
                + '  "viewCount": "2",\n'
                + '  "customLayoutSeeded": true,\n'
                + '  "healthMode": "slot",\n'
                + '  "viewOrder0": "TCAB",\n'
                + '  "viewTopSize0": "2",\n'
                + '  "viewStyle0": "6",\n'
                + '  "viewLength0": "24",\n'
                + '  "viewHighLow0": "graph",\n'
                + '  "viewGridLines0": true,\n'
                + '  "viewGridValues0": "right",\n'
                + '  "viewShading0": true,\n'
                + '  "viewDailyDays0": "3",\n'
                + '  "viewDailyIcons0": true,\n'
                + '  "viewDailyWeekdays0": true,\n'
                + '  "viewDailyBold0": true,\n'
                + '  "viewTop1": "forecast",\n'
                + '  "viewBody1": "none",\n'
                + '  "viewUpper1": "health",\n'
                + '  "viewLower1": "weather",\n'
                + '  "viewOrder1": "ACTB",\n'
                + '  "viewTopSize1": "fill",\n'
                + '  "viewStyle1": "6",\n'
                + '  "viewLength1": "120",\n'
                + '  "viewHighLow1": "off",\n'
                + '  "viewGridLines1": true,\n'
                + '  "viewGridValues1": "both",\n'
                + '  "viewShading1": true,\n'
                + '  "viewDaily1": "2",\n'
                + '  "viewDailyIcons1": false,\n'
                + '  "viewDailyWeekdays1": true,\n'
                + '  "viewDailyBold1": true,\n'
                + '  "viewDailyStack1": true,\n'
                + '  "viewStripOff1": true,\n'
                + '  "viewTop2": "forecast",\n'
                + '  "viewBody2": "none",\n'
                + '  "viewUpper2": "health",\n'
                + '  "viewLower2": "weather",\n'
                + '  "viewOrder2": "ACTB",\n'
                + '  "viewTopSize2": "fill",\n'
                + '  "viewStyle2": "6",\n'
                + '  "viewLength2": "120",\n'
                + '  "viewHighLow2": "off",\n'
                + '  "viewGridLines2": true,\n'
                + '  "viewGridValues2": "both",\n'
                + '  "viewShading2": true,\n'
                + '  "viewDaily2": "2",\n'
                + '  "viewDailyIcons2": false,\n'
                + '  "viewDailyWeekdays2": true,\n'
                + '  "viewDailyBold2": true,\n'
                + '  "viewDailyStack2": true,\n'
                + '  "viewStripOff2": true,\n'
                + '  "statusBar4Left": "temp",\n'
                + '  "statusBar4Mid": "date",\n'
                + '  "statusBar4Right": "aqi",\n'
                + '  "statusBar5Left": "temp",\n'
                + '  "statusBar5Mid": "condition",\n'
                + '  "statusBar5Right": "humidity",\n'
                + '  "statusBar4Made": true,\n'
                + '  "statusBar5Made": true,\n'
                + '  "statusBar4Name": "Second watch",\n'
                + '  "threshAqiOn": true,\n'
                + '  "graphStyles": {\n'
                + '   "names": [\n'
                + '    "",\n'
                + '    "Long forecast",\n'
                + '    "",\n'
                + '    "",\n'
                + '    "Clean",\n'
                + '    ""\n'
                + '   ],\n'
                + '   "styles": [\n'
                + '    null,\n'
                + '    {\n'
                + '     "thirdLineStyle": "stripeTop",\n'
                + '     "fourthLine": "feels",\n'
                + '     "fourthLineStyle": "line",\n'
                + '     "forecastHours": "72",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "right"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "forecastHours": "120",\n'
                + '     "forecastAxisNumbers": "off",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "both",\n'
                + '     "gcPrecipLineDark": "#55FFFF",\n'
                + '     "gcPrecipFillDark": "#000055"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLine": "feels",\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "fourthLine": "gust",\n'
                + '     "fourthLineStyle": "bold",\n'
                + '     "rainBarColor": "white",\n'
                + '     "cloudLineFrom": "top",\n'
                + '     "windLineFrom": "top",\n'
                + '     "forecastHours": "24",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "off",\n'
                + '     "gustLineShow": "alert",\n'
                + '     "gcCloudLineDark": "#555555",\n'
                + '     "gcCloudFillDark": "#555555",\n'
                + '     "gcGustLineDark": "#FFFF00"\n'
                + '    },\n'
                + '    {\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    },\n'
                + '    {\n'
                + '     "rainBarColor": "white",\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    }\n'
                + '   ]\n'
                + '  },\n'
                + '  "forecastHours": "24",\n'
                + '  "gridLines": true,\n'
                + '  "gridValues": "off",\n'
                + '  "gcCloudLineDark": "#555555",\n'
                + '  "gcCloudFillDark": "#555555",\n'
                + '  "gcGustLineDark": "#FFFF00",\n'
                + '  "secondaryLine": "feels",\n'
                + '  "secondaryLineStyle": "stripeTop",\n'
                + '  "cloudLineFrom": "top",\n'
                + '  "windLineFrom": "top",\n'
                + '  "secondaryLineFill": false,\n'
                + '  "gustLineShow": "alert",\n'
                + '  "thirdLine": "cloud",\n'
                + '  "thirdLineStyle": "stripeTop",\n'
                + '  "fourthLine": "precip_prob",\n'
                + '  "fourthLineStyle": "stripeTop",\n'
                + '  "fifthLine": "gust",\n'
                + '  "fifthLineStyle": "bold",\n'
                + '  "radarNoRainText": ""\n'
                + ' }\n'
                + '}\n' },
        { id: 'compact-only',
            text: 'WarnWeather preset, format 1, v3.6.1 dev, watch emery\n'
                + '{\n'
                + ' "format": 1,\n'
                + ' "name": "Compact Only",\n'
                + ' "watch": "emery",\n'
                + ' "version": "3.6.1",\n'
                + ' "build": "dev",\n'
                + ' "values": {\n'
                + '  "layoutPreset": "custom",\n'
                + '  "viewCount": "3",\n'
                + '  "customLayoutSeeded": true,\n'
                + '  "radarMode": "graph",\n'
                + '  "healthMode": "all",\n'
                + '  "viewOrder0": "TCAB",\n'
                + '  "viewTopSize0": "2",\n'
                + '  "viewStyle0": "6",\n'
                + '  "viewLength0": "24",\n'
                + '  "viewHighLow0": "graph",\n'
                + '  "viewGridLines0": true,\n'
                + '  "viewGridValues0": "off",\n'
                + '  "viewShading0": true,\n'
                + '  "viewDailyDays0": "3",\n'
                + '  "viewDailyIcons0": true,\n'
                + '  "viewDailyWeekdays0": true,\n'
                + '  "viewDailyBold0": true,\n'
                + '  "viewBody1": "health",\n'
                + '  "viewUpper1": "health",\n'
                + '  "viewOrder1": "TCAB",\n'
                + '  "viewTopSize1": "2",\n'
                + '  "viewLength1": "",\n'
                + '  "viewHighLow1": "",\n'
                + '  "viewGridLines1": "",\n'
                + '  "viewGridValues1": "",\n'
                + '  "viewShading1": "",\n'
                + '  "viewDailyIcons1": false,\n'
                + '  "viewDailyWeekdays1": true,\n'
                + '  "viewDailyBold1": true,\n'
                + '  "viewDailyStack1": true,\n'
                + '  "viewBody2": "radar",\n'
                + '  "viewUpper2": "radar",\n'
                + '  "viewOrder2": "TCAB",\n'
                + '  "viewTopSize2": "2",\n'
                + '  "viewLength2": "",\n'
                + '  "viewHighLow2": "",\n'
                + '  "viewGridLines2": "",\n'
                + '  "viewGridValues2": "",\n'
                + '  "viewShading2": "",\n'
                + '  "viewDailyDays2": "3",\n'
                + '  "viewDailyIcons2": true,\n'
                + '  "viewDailyWeekdays2": false,\n'
                + '  "viewDailyBold2": true,\n'
                + '  "viewDailyStack2": true,\n'
                + '  "statusBar4Left": "temp",\n'
                + '  "statusBar4Mid": "date",\n'
                + '  "statusBar4Right": "aqi",\n'
                + '  "statusBar5Left": "temp",\n'
                + '  "statusBar5Mid": "condition",\n'
                + '  "statusBar5Right": "humidity",\n'
                + '  "statusBar4Made": true,\n'
                + '  "statusBar5Made": true,\n'
                + '  "statusBar4Name": "Second watch",\n'
                + '  "threshAqiOn": true,\n'
                + '  "graphStyles": {\n'
                + '   "names": [\n'
                + '    "",\n'
                + '    "Long forecast",\n'
                + '    "",\n'
                + '    "",\n'
                + '    "Clean",\n'
                + '    ""\n'
                + '   ],\n'
                + '   "styles": [\n'
                + '    null,\n'
                + '    {\n'
                + '     "thirdLineStyle": "stripeTop",\n'
                + '     "fourthLine": "feels",\n'
                + '     "fourthLineStyle": "line",\n'
                + '     "forecastHours": "72",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "right"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "forecastHours": "120",\n'
                + '     "forecastAxisNumbers": "off",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "both",\n'
                + '     "gcPrecipLineDark": "#55FFFF",\n'
                + '     "gcPrecipFillDark": "#000055"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLine": "feels",\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "fourthLine": "gust",\n'
                + '     "fourthLineStyle": "bold",\n'
                + '     "cloudLineFrom": "top",\n'
                + '     "windLineFrom": "top",\n'
                + '     "forecastHours": "24",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "off",\n'
                + '     "gustLineShow": "alert",\n'
                + '     "gcCloudLineDark": "#555555",\n'
                + '     "gcCloudFillDark": "#555555",\n'
                + '     "gcGustLineDark": "#FFFF00"\n'
                + '    },\n'
                + '    {\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    },\n'
                + '    {\n'
                + '     "rainBarColor": "white",\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    }\n'
                + '   ]\n'
                + '  },\n'
                + '  "forecastHours": "24",\n'
                + '  "gridLines": true,\n'
                + '  "gridValues": "off",\n'
                + '  "gcCloudLineDark": "#555555",\n'
                + '  "gcCloudFillDark": "#555555",\n'
                + '  "gcGustLineDark": "#FFFF00",\n'
                + '  "secondaryLine": "feels",\n'
                + '  "secondaryLineStyle": "stripeTop",\n'
                + '  "cloudLineFrom": "top",\n'
                + '  "windLineFrom": "top",\n'
                + '  "secondaryLineFill": false,\n'
                + '  "gustLineShow": "alert",\n'
                + '  "thirdLine": "cloud",\n'
                + '  "thirdLineStyle": "stripeTop",\n'
                + '  "fourthLine": "precip_prob",\n'
                + '  "fourthLineStyle": "stripeTop",\n'
                + '  "fifthLine": "gust",\n'
                + '  "fifthLineStyle": "bold",\n'
                + '  "radarNoRainText": ""\n'
                + ' }\n'
                + '}\n' },
        { id: 'keep-it-simple',
            text: 'WarnWeather preset, format 1, v3.6.1 dev, watch emery\n'
                + '{\n'
                + ' "format": 1,\n'
                + ' "name": "Keep it simple",\n'
                + ' "watch": "emery",\n'
                + ' "version": "3.6.1",\n'
                + ' "build": "dev",\n'
                + ' "values": {\n'
                + '  "layoutPreset": "custom",\n'
                + '  "customLayoutSeeded": true,\n'
                + '  "radarMode": "off",\n'
                + '  "viewTop0": "none",\n'
                + '  "viewOrder0": "TCAB",\n'
                + '  "viewStyle0": "6",\n'
                + '  "viewLength0": "24",\n'
                + '  "viewHighLow0": "graph",\n'
                + '  "viewGridLines0": true,\n'
                + '  "viewGridValues0": "off",\n'
                + '  "viewShading0": true,\n'
                + '  "viewDaily0": "0",\n'
                + '  "viewDailyIcons0": true,\n'
                + '  "viewDailyWeekdays0": true,\n'
                + '  "viewDailyBold0": true,\n'
                + '  "viewDailyStack0": true,\n'
                + '  "viewStripOff0": true,\n'
                + '  "viewBody1": "radar",\n'
                + '  "viewUpper1": "radar",\n'
                + '  "viewOrder1": "TCAB",\n'
                + '  "viewTopSize1": "2",\n'
                + '  "viewLength1": "",\n'
                + '  "viewHighLow1": "",\n'
                + '  "viewGridLines1": "",\n'
                + '  "viewGridValues1": "",\n'
                + '  "viewShading1": "",\n'
                + '  "viewDailyDays1": "3",\n'
                + '  "viewDailyIcons1": true,\n'
                + '  "viewDailyWeekdays1": false,\n'
                + '  "viewDailyBold1": true,\n'
                + '  "viewDailyStack1": true,\n'
                + '  "viewBody2": "radar",\n'
                + '  "viewUpper2": "radar",\n'
                + '  "viewOrder2": "TCAB",\n'
                + '  "viewTopSize2": "2",\n'
                + '  "viewLength2": "",\n'
                + '  "viewHighLow2": "",\n'
                + '  "viewGridLines2": "",\n'
                + '  "viewGridValues2": "",\n'
                + '  "viewShading2": "",\n'
                + '  "viewDailyDays2": "3",\n'
                + '  "viewDailyIcons2": true,\n'
                + '  "viewDailyWeekdays2": false,\n'
                + '  "viewDailyBold2": true,\n'
                + '  "viewDailyStack2": true,\n'
                + '  "statusBar4Left": "temp",\n'
                + '  "statusBar4Mid": "date",\n'
                + '  "statusBar4Right": "aqi",\n'
                + '  "statusBar5Left": "temp",\n'
                + '  "statusBar5Mid": "condition",\n'
                + '  "statusBar5Right": "humidity",\n'
                + '  "statusBar4Made": true,\n'
                + '  "statusBar5Made": true,\n'
                + '  "statusBar4Name": "Second watch",\n'
                + '  "threshAqiOn": true,\n'
                + '  "graphStyles": {\n'
                + '   "names": [\n'
                + '    "",\n'
                + '    "Long forecast",\n'
                + '    "",\n'
                + '    "",\n'
                + '    "Clean",\n'
                + '    ""\n'
                + '   ],\n'
                + '   "styles": [\n'
                + '    null,\n'
                + '    {\n'
                + '     "thirdLineStyle": "stripeTop",\n'
                + '     "fourthLine": "feels",\n'
                + '     "fourthLineStyle": "line",\n'
                + '     "forecastHours": "72",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "right"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "forecastHours": "120",\n'
                + '     "forecastAxisNumbers": "off",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "both",\n'
                + '     "gcPrecipLineDark": "#55FFFF",\n'
                + '     "gcPrecipFillDark": "#000055"\n'
                + '    },\n'
                + '    {\n'
                + '     "thirdLine": "feels",\n'
                + '     "thirdLineStyle": "line",\n'
                + '     "fourthLine": "gust",\n'
                + '     "fourthLineStyle": "bold",\n'
                + '     "cloudLineFrom": "top",\n'
                + '     "windLineFrom": "top",\n'
                + '     "forecastHours": "24",\n'
                + '     "gridLines": true,\n'
                + '     "gridValues": "off",\n'
                + '     "gustLineShow": "alert",\n'
                + '     "gcCloudLineDark": "#555555",\n'
                + '     "gcCloudFillDark": "#555555",\n'
                + '     "gcGustLineDark": "#FFFF00"\n'
                + '    },\n'
                + '    {\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    },\n'
                + '    {\n'
                + '     "rainBarColor": "white",\n'
                + '     "forecastHours": "72",\n'
                + '     "gustLineShow": "alert"\n'
                + '    }\n'
                + '   ]\n'
                + '  },\n'
                + '  "forecastHours": "24",\n'
                + '  "gridLines": true,\n'
                + '  "gridValues": "off",\n'
                + '  "gcCloudLineDark": "#555555",\n'
                + '  "gcCloudFillDark": "#555555",\n'
                + '  "gcGustLineDark": "#FFFF00",\n'
                + '  "secondaryLine": "feels",\n'
                + '  "secondaryLineStyle": "stripeTop",\n'
                + '  "cloudLineFrom": "top",\n'
                + '  "windLineFrom": "top",\n'
                + '  "secondaryLineFill": false,\n'
                + '  "gustLineShow": "alert",\n'
                + '  "thirdLine": "cloud",\n'
                + '  "thirdLineStyle": "stripeTop",\n'
                + '  "fourthLine": "precip_prob",\n'
                + '  "fourthLineStyle": "stripeTop",\n'
                + '  "fifthLine": "gust",\n'
                + '  "fifthLineStyle": "bold",\n'
                + '  "radarNoRainText": ""\n'
                + ' }\n'
                + '}\n' },
        // In the place of Tobi Daily (id tobi-daily), the owner's, 13 Dec; at the top of Discover
        // presets (first), above those made for the watch (the owner, 13 Dec).
        { id: 'creators-daily', first: true,
            text: 'WarnWeather preset, format 2, v3.6.1 dev, watch emery\n'
                + 'aakrr5seztpojwwc5bchizcyitomfwwkir2ejlwc4tok5swc5dimvzcay3swaq33se5zsazdbnfwhsirmej3wc5ddncyjlfn'
                + 'vsxffapozsxe43jn5xlargmxdmlrr2mj2ws3dewa6zdfo2kb6ylmovsxgir2pmrgyylzn52xiudsmvzwlmn4rgg5ltorxw3f'
                + 'bbnfsxoq3povxjifbtwa7cigcmtqwvgzlfmrs3cmorzhkzjmejzgczdbojgw6zeuuvtxeylqncyllimvqwy5dirmcrzwy33u'
                + 'rmkfhxezdfoiylatkrbucqwmvdpobjws6tfsqktfcyestor4wzhaqg3gjrsw4z3uncocenelasjbuwo2cmn53tbbghlfawi5'
                + 'zgszcmnfxgk4zqrut6gqkvnhhtsqxw6ztgrunbugczdjnztylqvujfktirqxthbkgmrijqkesy3pnzzyeefnlwkzllmseqxy'
                + 'nqmue33mmsc4cwz2zrwflhjsrmlfkxa4dfokducszwejaumjqxenmfko4ucnaviq4g2ozry6mocay4erryltdqvtss3b2osd'
                + 'fhuy4ee5fay4gbrykieecvjxiyldnoc4czjxi4tjobhwmzrrq3kuglk6m3fmnqxhdjhccn5shtfawnzxw4zmfk2uucoe2pik'
                + 'vvziflxrhl2cvn2kbmqkdksdnn2og22lmnscvoezmeeuceytemegk4rsqxt6r5oazmfmufvrg7dzkmllpglbamue374elabs'
                + 'ymdfquglbkmwcohqkhg5dbor2xgqtboi2eyzlgsifr2gk3lqekcuc5gwtgq53borsylqlffhsihirgc4ljqvaxgwblcggxfw'
                + 'nozdjosjdnikqny2ew2dvnvu3a6pgdep5qzeilbwk2nmcobkncorclmknszizzarckvfqrhi2fjdzuec4ljj5xi2dfhzwtx4'
                + 'juuletjfqefwivqwuy33om4qij2gisaeq3mmvqzjnbclwkg7cin23nz2wy3bmpoyx3jokpaphcqsjggkwkznzw3bqmzxxk4t'
                + 'unckb3ftvmvswy44fyfenbsnskcalepyejcyifrqsen4wczty3gnbcl3dmymp6rpwbfehqkyvejwvrucvaxq2ltjz2w2ytft'
                + 'qnytnza4ryyxnez3dvj3gg2lqsqueiylsnoygjdgu2unmaccmdrdl3hrudqylaagu2ymsvijukigex2cniftxlhmuqikqdcx'
                + 'qdevz3mn52zyrcgokvqpoq6oyi53jn2bbauq5iwtjl2bzhzrndwza44pjug654xafwgk4uusntwgq4nd4qriosqaiiqnykug'
                + 'yjqnupcyuena2svbtame5fcbjqqqjjaeufvzgc2loxqoq3pnrxxfu53inf2iggkwbhcelv6ydviyqcoua33lt7fgc4tzq3rm'
                + 'qxaxqjo54bjyeilrfzjibchjtgc3dtmwbppjqvv5trtyewxwboqbdqt4mf64dsn5rie6zgc4hbuwnb7pvdieug56m3d7jzxv'
                + 'foajkgk6eskoej6x3yhswe\n' }
    ];

    var api;

    /**
     * A preset of the app's, with its id, as a list keeps one (saved-presets.js cleanPreset).
     * @param {*} p The preset, as its text or its packed list reads.
     * @param {string} id Its id.
     * @returns {Object} A new preset, the caller's to change.
     * @throws {Error} For one that doesn't read as a preset, or whose id a list doesn't keep: a bug
     *   in the module or in the generated one (the module's tests read every one back).
     */
    function withId(p, id) {
        var preset = p ? presets.cleanPreset(Object.assign({}, p, { id: id })) : null;
        if (!preset || !preset.id) { throw new Error('The app\'s preset ' + id + ' doesn\'t read as one'); }
        return preset;
    }

    /**
     * One of the owner's presets (ENTRIES): its text read as a text is (saved-presets.js fromText),
     * with the entry's id.
     * @param {{id: string, text: string}} entry The entry.
     * @returns {Object} A new preset (saved-presets.js cleanPreset), the caller's to change.
     * @throws {Error} For an entry that doesn't read as a preset (withId).
     */
    function read(entry) {
        return withId(presets.fromText(entry.text).preset, entry.id);
    }

    /**
     * The owner's presets (ENTRIES), in their order, each read (read). Read at every call, so each
     * call hands out presets of its own.
     * @returns {Array<Object>} New presets (saved-presets.js cleanPreset), the caller's to change.
     * @throws {Error} For an entry that doesn't read as a preset (withId).
     */
    function all() {
        return api.ENTRIES.map(read);
    }

    /**
     * The owner's entries saved on a watch, in their order, unread: those whose text's header line
     * names it (saved-presets.js headerWatch; the module's test holds every header to the watch its
     * preset names). What forWatch reads and offeredOn counts.
     * @param {string} watch The watch's platform ('' for one the phone can't tell).
     * @returns {Array<{id: string, text: string}>}
     */
    function entriesOn(watch) {
        return api.ENTRIES.filter(function (entry) { return presets.headerWatch(entry.text) === watch; });
    }

    /**
     * The presets made for a watch (MADE): its own, or, for a watch MADE doesn't name, those made for
     * one the page doesn't know (''), packed as a list (saved-presets.js packList).
     * @param {string} watch The watch's platform ('emery'; '' for one the phone can't tell).
     * @returns {string} The packed list, '' for none.
     */
    function madeFor(watch) {
        var key = Object.prototype.hasOwnProperty.call(api.MADE, watch) ? watch : '';
        return api.MADE[key] || '';
    }

    /**
     * The app's presets Discover presets shows on a watch, in its order (the header): the owner's
     * saved on it that are marked first, those made for it, then the owner's others saved on it. Read
     * at every call (the phone asks at each visit of the settings page), so each call hands out
     * presets of its own.
     * @param {*} watch The watch's platform ('emery'; '' for one the phone can't tell).
     * @returns {Array<Object>} New presets (saved-presets.js cleanPreset), the caller's to change;
     *   none on aplite.
     * @throws {Error} For one that doesn't read as a preset (withId).
     */
    function forWatch(watch) {
        var w = typeof watch === 'string' ? watch : '', made = madeFor(w), first = [], rest = [];
        entriesOn(w).forEach(function (entry) { (entry.first ? first : rest).push(read(entry)); });
        return first.concat((made ? presets.unpackList(made) : []).map(function (p) {
            return withId(p, p && p.id);
        }), rest);
    }

    /**
     * Whether Discover presets has any on a watch (forWatch), told without reading any: what the new
     * features' tip asks (notices/domain/feature-tips.js).
     * @param {*} watch The watch's platform.
     * @returns {boolean}
     */
    function offeredOn(watch) {
        var w = typeof watch === 'string' ? watch : '';
        return madeFor(w) !== '' || entriesOn(w).length > 0;
    }

    api = {
        ENTRIES: ENTRIES,
        MADE: MADE,
        all: all,
        forWatch: forWatch,
        offeredOn: offeredOn,
        // The generator holds each preset it makes with its id so (scripts/gen-app-presets.js).
        withId: withId
    };

    module.exports = api;
})();
