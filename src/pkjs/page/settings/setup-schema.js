// src/pkjs/page/settings/setup-schema.js — ES5, PKJS-parsed. What is set once, but for the data
// sources (page/weather/data-sources-schema.js): the location, the units, this settings page, help,
// privacy and credits, and the advanced settings.
var BMC_BADGE = require('./bmc-badge.js');
// What the usage data holds; the README's Privacy section says the same.
var USAGE_DATA_TEXT = 'Whether each weather update worked and how long it took, the weather provider, a rough '
    + 'country, the app and watch versions, which settings are used, and how many of each kind of warning the '
    + 'settings page shows. Your account and watch are stored only as one-way hashes.<br>'
    + 'Never your location, the places you type, your API keys, or any health data: steps, sleep, and heart rate '
    + 'stay on the watch.';
var CC_BY = '<a target=\'_blank\' href=\'https://creativecommons.org/licenses/by/4.0/\'>CC BY 4.0</a>';
var DATA_SOURCES_TEXT = 'Weather: Open-Meteo.com, MET Norway, Deutscher Wetterdienst (via Bright Sky), OpenWeather, Tomorrow.io, '
    + 'Weather Underground, Yandex Weather.<br>'
    + 'Rain radar: Deutscher Wetterdienst, MET Norway, Rainbow.ai, Tomorrow.io.<br>'
    + 'Air quality: Open-Meteo.com with Copernicus Atmosphere Monitoring Service data, and the World Air Quality '
    + 'Index Project with the environmental agencies of its stations.<br>'
    + 'Pollen: Deutscher Wetterdienst, and Open-Meteo.com with Copernicus Atmosphere Monitoring Service data.<br>'
    + 'Places: town names powered by Esri, place search by Open-Meteo.com (GeoNames) and LocationIQ.com.<br>'
    + 'Public holidays: Nager.Date.<br>'
    + 'Data from Open-Meteo.com, MET Norway, and the Copernicus Atmosphere Monitoring Service is licensed under '
    + CC_BY + ', GeoNames data too. Weather data &copy; OpenWeather.';
// The icon libraries many of the watch's and the page's icons are adapted from, each with its
// copyright holder and licence as scripts/pixel-icons/THIRD_PARTY.md gives them
// (page/status-bars/status-slot-icons.js).
var ICONS_TEXT = 'Many icons are adapted from Tabler Icons &copy; Paweł Kuna (MIT License) and Lucide &copy; '
    + 'Lucide Icons and Contributors (ISC License).';

/**
 * A row that leads to another site: the whole line is the link, so it is as easy to tap as the
 * page's own rows.
 * @param {string} label What the user gets there.
 * @param {string} href The address.
 * @param {string} site The site, as words or a picture (HTML), at the row's end.
 * @returns {Object} Schema item (staticText).
 */
function siteRow(label, href, site) {
    return {
        type: 'staticText',
        text: '<a href="' + href + '" style="display:flex;justify-content:space-between;align-items:center;'
            + 'min-height:24px;text-decoration:none;">'
            + '<span style="margin-right:18px;font-size:14.5px;font-weight:600;color:var(--lbl);">' + label + '</span>'
            + site + '</a>'
    };
}

var LOCATION = {
    id: 'location',
    title: 'Location',
    items: [{
        type: 'segmented',
        messageKey: 'locationMode',
        label: 'Source',
        defaultValue: 'gps',
        options: [['GPS', 'gps'], ['Manual', 'manual']],
        hintByValue: {gps: 'Your phone finds where you are.', manual: 'The weather is always for the place you enter.'}
    }, {
        type: 'text',
        messageKey: 'location',
        label: 'City or address',
        defaultValue: '',
        hint: 'For example, Manhattan or 123 Oak St, Plainsville, KY. Search by <a target=\'_blank\' href=\'https://locationiq.com\'>LocationIQ.com</a>.',
        showWhen: {key: 'locationMode', eq: 'manual'}
    }, {
        // The options start at the update interval: a position is never looked up more often than
        // the weather (onbuild.js raises a shorter one).
        type: 'select',
        messageKey: 'gpsCacheMin',
        label: 'GPS interval',
        defaultValue: '30',
        optionsFrom: {interval: 'fetchIntervalMin', ladder: [30, 60, 120, 360, 720, 1440]},
        showWhen: {key: 'locationMode', eq: 'gps'},
        hint: 'How often your phone looks for a new position. Longer intervals save its battery.'
    }]
};

var UNITS = {
    id: 'units',
    title: 'Units',
    items: [{
        type: 'segmented',
        messageKey: 'temperatureUnits',
        label: 'Temperature',
        defaultValue: 'c',
        options: [['°F', 'f'], ['°C', 'c']]
    }, {
        type: 'segmented',
        messageKey: 'windUnits',
        label: 'Wind speed',
        defaultValue: 'kph',
        options: [['kph', 'kph'], ['mph', 'mph'], ['Knots', 'knots']]
    }, {
        type: 'segmented',
        messageKey: 'distanceUnits',
        label: 'Distance',
        defaultValue: 'metric',
        options: [['Kilometers', 'metric'], ['Miles', 'imperial']],
        hint: 'For the Walked distance slot.'
    }]
};

/** How this settings page looks and behaves. Page-only: the watch-side JS reads none of these. */
var SETTINGS_PAGE = {
    id: 'settingsPage',
    title: 'Settings page',
    items: [{
        type: 'select',
        messageKey: 'configTheme',
        label: 'Theme',
        defaultValue: 'auto',
        options: [['Auto', 'auto'], ['Light', 'light'], ['Dark', 'dark'], ['Black', 'black']],
        hint: 'Auto matches the Pebble app\'s light or dark theme. For its Black theme, select Black.'
    }, {
        // The tab the page opens on (schema.js, the Weather tab's openWhen).
        type: 'toggle',
        messageKey: 'startOnWeatherTab',
        label: 'Start on the Weather tab',
        defaultValue: false
    }, {
        // The schema's infoIconsKey: how the page shows its explanations.
        type: 'toggle',
        messageKey: 'hideInfoText',
        label: 'Hide info text',
        defaultValue: false,
        hint: 'Shows a ? beside each setting instead. To read its explanation, tap the ?.'
    }]
};

var HELP = {
    id: 'help',
    title: 'Help & support',
    items: [{
        type: 'button',
        label: 'Run setup again',
        action: 'startWizard',
        hint: 'Takes you through your country and layout again, step by step.'
    }, {
        // Config-UI-only flag: set true when onboarding is finished/skipped so the
        // wizard never auto-opens again. Rides the saved-settings blob (localStorage);
        // NOT a messageKey — never sent to the watch.
        type: 'hidden',
        messageKey: 'onboardingDone',
        defaultValue: false
    }, siteRow('Get help or report a problem', 'https://github.com/Toasbi/WarnWeather/issues',
        '<span style="text-decoration:underline;">GitHub</span>'),
    siteRow('Support me', 'https://buymeacoffee.com/toaster2',
        '<img alt="Buy me a coffee" style="height:40px;width:auto;display:block;" src="' + BMC_BADGE + '">')]
};

var PRIVACY = {
    // What the app sends and whose data it shows: the usage data's switch and what it holds, every
    // data source with the credit and licence its terms ask for (CC BY 4.0: Open-Meteo, MET
    // Norway, Copernicus; OpenWeather: a visible credit; Esri: "Powered by Esri"), and the
    // icon libraries. The store listing points here instead of listing them.
    id: 'privacy',
    title: 'Privacy & credits',
    collapsible: true,
    items: [{
        type: 'toggle',
        messageKey: 'telemetryEnabled',
        label: 'Share anonymous usage data',
        defaultValue: true,
        hint: 'Helps to find failing weather updates and shows which settings are used.'
    }, {
        // Read-only rows, a label over grey text, as the switch above them reads.
        type: 'readout',
        label: 'What is sent',
        hint: USAGE_DATA_TEXT
    }, {
        type: 'readout',
        label: 'Data sources',
        hint: DATA_SOURCES_TEXT
    }, {
        type: 'readout',
        label: 'Icons',
        hint: ICONS_TEXT
    }]
};

var ADVANCED = {
    id: 'advanced',
    title: 'Advanced',
    collapsible: true,
    items: [{
        type: 'toggle',
        messageKey: 'fetch',
        label: 'Update weather on save',
        defaultValue: false,
        hint: 'Gets the weather once, as soon as you save.',
        block: 'lastFetch'
    }, {
        type: 'toggle',
        messageKey: 'devStatsEnabled',
        label: 'Connection stats',
        defaultValue: false,
        hint: 'Records what your phone sends to the watch. The records stay on your phone for 7 days.'
    }, {
        type: 'toggle',
        messageKey: 'reset',
        label: 'Reset watchface',
        defaultValue: false,
        hint: 'When you save, all settings go back to their defaults and setup starts again. Your API keys and saved presets stay. You can\'t undo this.'
    }]
};

var CONNECTION_STATS = {
    id: 'connectionStats',
    title: 'Connection stats',
    collapsible: true,
    block: 'devStats',
    items: [{
        type: 'toggle',
        messageKey: 'devStatsClear',
        label: 'Clear connection stats',
        defaultValue: false,
        showWhen: {key: 'devStatsEnabled', eq: true}
    }]
};

module.exports = {
    LOCATION: LOCATION,
    UNITS: UNITS,
    SETTINGS_PAGE: SETTINGS_PAGE,
    HELP: HELP,
    PRIVACY: PRIVACY,
    ADVANCED: ADVANCED,
    CONNECTION_STATS: CONNECTION_STATS
};
