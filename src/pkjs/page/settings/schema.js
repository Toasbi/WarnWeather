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

/**
 * The sections of one of a tab's panes: each shows there alone. A dialog names its pane too, so what
 * leads to it (the Save dialog's fix) brings that pane up first.
 * @param {string} pane The pane's id.
 * @param {Object[]} sections The sections.
 * @returns {Object[]} The sections in that pane.
 */
function inPane(pane, sections) {
    return sections.map(function (section) { return Object.assign({pane: pane}, section); });
}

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
        // Watchface — everything that decides how the watch looks, and what a preset keeps
        // (saved-presets-look.js), in four panes: the screens, the two things they are built from
        // and share (docs/adr/0019), and what every screen has in common. The page opens here.
        id: 'watchface', label: 'Watchface', icon: 'tab-watchface', openDefault: true, panes: [
            // The watch stays pinned while the pane's cards scroll under it. Over it, the presets'
            // switcher scrolls away with the page, so the pinned watch shows what its arrows did
            // (the owner, 13 Dec: "moving it above the screens").
            {id: 'screens', label: 'Screens', pinBlock: 'watchPreview', pinBare: true},
            {id: 'bars', label: 'Status bars'},
            {id: 'graphs', label: 'Graphs'},
            // The pictures of the screens alone, small, over the cards that change them all.
            {id: 'style', label: 'Style', pinBlock: 'stylePreview', pinBare: true, pinThrough: 'theme'}
        ],
        sections: inPane('screens', [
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
            Object.assign({showWhen: gates.GRAPH_STYLES_WHEN}, customLayout.graphSection)
        ]).concat(
            // The bars and their slots. Where alerts sit at a bar's edges is the Alerts tab's; each
            // bar's Alerts row shows them and opens it.
            inPane('bars', statusBars.SECTIONS),
            // The forecast graphs, the rain radar and the health graph.
            inPane('graphs', graphs.SECTIONS.concat([radar.RADAR, health.HEALTH_GRAPH])),
            inPane('style', [
                theme.THEME,
                screens.CLOCK_CALENDAR,
                clock.CLOCK,
                calendar.CALENDAR,
                theme.NIGHT,
                theme.BACKLIGHT_COLOR
            ]))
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
        // in the bars' dialogs: vibe and btIcons in aplite's Watch bar.
        // For a key with two items the engine's findItem answers the LAST one in schema order:
        // its onChange (setValue, a text field's commit), its default for a reset
        // (defaultAsStored) and a searchSelect's options. So this tab's copies own those
        // keys. The copies agree on both today, so the order binds nothing yet; check findItem's
        // readers before moving this tab ahead of the Watchface tab.
        id: 'alerts', label: 'Alerts', icon: 'tab-alerts', showWhen: gates.ON_DEMAND_WHEN,
        sections: alerts.cardSections().concat(alerts.sheetSections())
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
