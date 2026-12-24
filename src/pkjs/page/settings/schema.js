// src/pkjs/page/settings/schema.js — ES5, PKJS-parsed. The settings page's table of contents: its
// tabs, and the cards and dialogs on each in their order. Each area's settings are a schema module
// of its own context (page/<context>/*-schema.js); nothing is defined here. The phone reads it for the
// defaults and the page gets it as data (config-ui/index.js), so it is never concatenated into the
// page (schema-gates.js says how the modules share their gates).
var meta = require('../../../../package.json');
var gates = require('./schema-gates.js');
var weatherTab = require('../weather/weather-tab-schema.js');
var notices = require('../notices/notices-schema.js');
var presets = require('./presets-schema.js');
var screens = require('../layout/screens-schema.js');
var customLayout = require('../layout/custom-layout-schema.js');
var theme = require('../theme/theme-schema.js');
var clock = require('../layout/clock-schema.js');
var calendar = require('../calendar/calendar-schema.js');
var statusBars = require('../status-bars/status-bars-schema.js');
var alerts = require('../alerts/alerts-schema.js');
var graphs = require('../forecast-graphs/graphs-schema.js');
var radar = require('../weather/radar-schema.js');
var health = require('../health/health-schema.js');
var dataSources = require('../weather/data-sources-schema.js');
var setup = require('./setup-schema.js');

var versionLabel = 'v' + meta.version + (meta.buildProfile === 'dev' ? ' (dev)' : '');

module.exports = {
    appName: 'WarnWeather',
    themeKey: 'configTheme',
    // The Misc card's "Hide info text" (page-only): the engine draws the hints and intros
    // in view while it is off, and behind '?' buttons once it is on.
    infoIconsKey: 'hideInfoText',
    versionLabel: versionLabel + ' <a href="https://github.com/Toasbi/WarnWeather">GitHub source</a>',
    tabs: [{
        // The Weather tab is content, not configuration (weather-tab-schema.js). FIRST in the bar,
        // but not what the page opens on: that stays Watchface unless the user asks for this tab in
        // Setup › Misc.
        id: 'weather', label: 'Weather', icon: 'tab-weather', openWhen: {key: 'startOnWeatherTab', eq: true},
        sections: weatherTab.SECTIONS
    }, {
        // Watchface — what decides how the face looks: the screens and how the watch switches
        // them, the presets, the theme and what changes at night, the time and the calendar. The
        // page opens here. The watch stays pinned at the top while the Screens, Presets and Screen
        // switching cards scroll under it; past them it scrolls away with the page (owner,
        // 2026-10-04). Over the watch, the presets' switcher (section presetSwitcher) scrolls away
        // with the page, so the pinned watch shows what its arrows did (the owner, 13 Dec: "moving it
        // above the screens").
        id: 'watchface', label: 'Watchface', icon: 'tab-watchface', openDefault: true, pinBlock: 'watchPreview', pinBare: true,
        pinThrough: 'screenSwitching',
        sections: [
            notices.WARNINGS_ACK,
            notices.FEATURE_TIPS,
            presets.SWITCHER,
            presets.MY_PRESETS,
            presets.DISCOVER,
            screens.SCREENS,
            screens.LAYOUT,
            presets.PRESETS,
            screens.SCREEN_SWITCHING,
            // Custom-layout storage (sheetOnly per-view keys) — custom-layout-schema.js.
            customLayout.storageSection,
            // Daily summary's editor (Pebble Time 2), over the screen editor — custom-layout-schema.js.
            Object.assign({showWhen: gates.DAILY_SUMMARY_WHEN}, customLayout.dailySection),
            // The forecast graph's sheet (Pebble Time 2: a screen's High and low, grid lines and night
            // shading, docs/adr/0017), over the screen editor — custom-layout-schema.js.
            Object.assign({showWhen: gates.GRAPH_STYLES_WHEN}, customLayout.graphSection),
            theme.THEME_NIGHT,
            theme.BACKLIGHT_COLOR,
            clock.CLOCK,
            calendar.CALENDAR
        ]
    }, {
        // Status bars — only the bars and their slots (the id stays 'watch': links and
        // tests key on it). Where alerts sit at a bar's edges is the Alerts tab's; each
        // bar's Alerts row shows them and opens it. All active bars stay pinned at the top.
        id: 'watch', label: 'Status bars', short: 'Status', icon: 'tab-status', sections: statusBars.SECTIONS
    }, {
        // Alerts — one tab owns every alert: when it fires, how it looks, and which bar
        // edge shows it. Every row opens its alert's dialog, which leads with its Shows on
        // card (per bar, Left or Right). aplite has no Alerts (ON_DEMAND_WHEN), so the
        // whole tab is env-hidden there.
        // The tab's cards and the dialogs behind them (alerts-schema.js): About alerts
        // with its reset, System info and Weather alerts, then every bar's side lists' hidden
        // items and the alert dialogs, in the tab's order — Battery, Bluetooth, Quiet time,
        // Sleep, rain, then one per metric alert kind holding its Shows on grid, levels,
        // Look and Days (the levels' one home). Two of their keys have an earlier copy
        // on the Status bars tab: vibe and btIcons in aplite's Watch Status Bar.
        // For a key with two items the engine's findItem answers the LAST one in schema order:
        // its onChange (setValue, a text field's commit), its default for a reset
        // (defaultAsStored) and a searchSelect's options. So this tab's copies own those
        // keys. The copies agree on both today, so the order binds nothing yet; check findItem's
        // readers before moving this tab ahead of the Status bars tab.
        id: 'alerts', label: 'Alerts', icon: 'tab-alerts', showWhen: gates.ON_DEMAND_WHEN,
        sections: alerts.cardSections().concat(alerts.sheetSections())
    }, {
        // Graphs — the forecast graph, the rain radar and the health graph behind one
        // switch, the matching live preview pinned under it. Every graph dialog repeats
        // the preview at its top so colour and style edits show as they are made.
        id: 'graphs', label: 'Graphs', icon: 'tab-graphs', panes: [
            // The Forecast pane is the list of your graphs, each drawn on its row; a graph's dialog
            // pins its preview (graphDialog).
            {id: 'forecast', label: 'Forecast'},
            // aplite compiles the rain-radar view out (WW_RAIN_RADAR undefined).
            {id: 'radar', label: 'Rain radar', pinBlock: 'radarPreview', showWhen: {env: 'radar'}},
            // The health graph's one setting is the heart-rate line's scale: only the
            // heart-rate watches have one (platform.js HR_PLATFORMS).
            {id: 'health', label: 'Health', pinBlock: 'healthPreview', showWhen: {all: [{env: 'health'}, {env: 'hr'}]}}
        ], sections: graphs.SECTIONS.concat([radar.RADAR, health.HEALTH_GRAPH])
    }, {
        // Setup — what is set once: location, the data sources, units, and the Misc and
        // Advanced items.
        id: 'setup', label: 'Setup', icon: 'tab-setup', sections: [setup.LOCATION].concat(dataSources.SECTIONS, [
            setup.UNITS,
            setup.ABOUT,
            setup.PRIVACY,
            setup.ADVANCED,
            setup.CONNECTION_STATS
        ])
    }]
};

// Every row of a key the graph styles share (graph-styles.js SHARED: what the phone bakes into
// the weather data, and Larger graph fonts, a watch-wide tier) says so while more than one style
// exists (graph-styles-page.js 'graphStyleShared'), wherever the row sits, unless it says so in
// words of its own (a screen's forecast graph sheet's: "Every screen shares this."). One pass, so
// a row added later cannot miss it.
require('../../config-ui/lib/schema-walk.js').eachItem(module.exports, function (item) {
    if (require('../../forecast-graphs/domain/graph-styles.js').SHARED.indexOf(item.messageKey) !== -1
        && !item.hintTailFrom) {
        item.hintTailFrom = {resolver: 'graphStyleShared'};
    }
});
