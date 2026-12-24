// src/pkjs/page/settings/setup-schema.js — ES5, PKJS-parsed. What is set once, but for the data
// sources (page/weather/data-sources-schema.js): the location, the units, this page, its help and
// credits, and the advanced settings.
var BMC_BADGE = require('./bmc-badge.js');
var PRIVACY_TEXT = 'While Share anonymous telemetry is on, WarnWeather sends: whether each '
    + 'weather update worked and how long it took, the weather provider, a rough country, the app and watch '
    + 'versions, which settings are used, and how many of each kind of warning the settings page shows. It never '
    + 'sends your location, the places you type, your API keys, '
    + 'or any health data: steps, sleep, and heart rate stay on the watch. Your account and watch are stored only '
    + 'as one-way hashes.';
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

var LOCATION = {
    id: 'location',
    title: 'Location',
    items: [{
        type: 'segmented', messageKey: 'locationMode', label: 'Location', defaultValue: 'gps', hintByValue: {
            gps: 'Finds your location automatically with the phone\'s GPS.', manual: 'Enter a city or address below.'
        }, options: [['GPS', 'gps'], ['Manual', 'manual']]
    }, {
        type: 'text',
        messageKey: 'location',
        label: 'Manual location',
        defaultValue: '',
        attributes: {placeholder: 'e.g. Manhattan'},
        hint: 'Example: "Manhattan" or "123 Oak St Plainsville KY". Search by <a target=\'_blank\' href=\'https://locationiq.com\'>LocationIQ.com</a>.',
        showWhen: {key: 'locationMode', eq: 'manual'}
    }, {
        type: 'select',
        messageKey: 'gpsCacheMin',
        label: 'GPS cache',
        defaultValue: '30',
        optionsFrom: {interval: 'fetchIntervalMin', ladder: [30, 60, 120, 360, 720, 1440]},
        more: true,
        showWhen: {key: 'locationMode', eq: 'gps'},
        hint: 'Sets how long a GPS position is reused before the phone gets a new one. Longer saves battery; shorter keeps your location up to date when you move. The shortest option matches your update interval.'
    }]
};

var UNITS = {
    id: 'units',
    title: 'Units', items: [{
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
        options: [['kph', 'kph'], ['mph', 'mph'], ['Knots', 'knots']],
        hint: 'The wind and gust slots in the status bars use this unit.'
    }, {
        type: 'segmented',
        messageKey: 'distanceUnits',
        label: 'Distance',
        defaultValue: 'metric',
        options: [['Kilometers', 'metric'], ['Miles', 'imperial']],
        hint: 'The "Walked distance" slot in the status bars uses this unit.'
    }, {
        type: 'segmented',
        messageKey: 'aqiScale',
        label: 'Air quality scale',
        defaultValue: 'european',
        options: [['European', 'european'], ['US', 'us']],
        more: true,
        showWhen: {key: 'aqiSource', eq: 'openmeteo'},
        hint: 'Sets which air quality index the Open-Meteo source reports. WAQI always uses the US EPA scale.'
    }, {
        // Phone-side only (feels-like.js resolvers; fetch-cycle.js hands it to
        // the provider per fetch) and in renderSignature, so a flip refetches.
        type: 'segmented',
        messageKey: 'feelsFormula',
        label: 'Feels-like formula',
        defaultValue: 'provider',
        options: [['Provider', 'provider'], ['Steadman', 'steadman']],
        more: true,
        hintByValue: {
            provider: 'Uses the feels-like value your weather service reports. For some services it '
                + 'equals the air temperature in mild weather. Services without one use Steadman.',
            steadman: 'Calculates feels-like from air temperature, humidity, and wind, the same '
                + 'way on every provider, so it differs from the temperature all year round.'
        }
    }]
};

var ABOUT = {
    id: 'about',
    title: 'Misc',
    items: [{
        // Page-only, like onboardingDone below: it picks the tab the
        // settings page opens on and never goes near the watch.
        type: 'toggle',
        messageKey: 'startOnWeatherTab',
        label: 'Start on the Weather tab',
        defaultValue: false,
        hint: 'Open this settings page on the Weather tab instead of Watchface.'
    }, {
        // Page-only too (the schema's infoIconsKey): how this page shows its
        // explanations. Never read by the watch-side JS.
        type: 'toggle',
        messageKey: 'hideInfoText',
        label: 'Hide info text',
        defaultValue: false,
        hint: 'Show a ? beside each setting instead of its explanation. Tap the ? to read it.'
    }, {
        type: 'button',
        label: 'Run setup again',
        action: 'startWizard',
        hint: 'Re-open the first-run setup wizard.'
    }, {
        // Config-UI-only flag: set true when onboarding is finished/skipped so the
        // wizard never auto-opens again. Rides the saved-settings blob (localStorage);
        // NOT a messageKey — never sent to the watch.
        type: 'hidden',
        messageKey: 'onboardingDone',
        defaultValue: false
    }, {
        type: 'staticText',
        text: '<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;">' + '<span style="font-size:14.5px;font-weight:600;color:var(--lbl);">Help</span>' + '<a href="https://github.com/Toasbi/WarnWeather/issues">GitHub</a></div>'
    }, {
        type: 'staticText',
        text: '<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;">' + '<span style="font-size:14.5px;font-weight:600;color:var(--lbl);">Support me <3</span>' + '<a href="https://buymeacoffee.com/toaster2"><img alt="Buy me a coffee" style="height:40px;width:auto;display:block;" src="' + BMC_BADGE + '"></a></div>'
    }]
};

var PRIVACY = {
    // What the app sends and whose data it shows: the telemetry switch and its summary, every data
    // source with the credit and licence its terms ask for (CC BY 4.0: Open-Meteo, MET
    // Norway, Copernicus; OpenWeather: a visible credit; Esri: "Powered by Esri"), and the
    // icon libraries. The store listing points here instead of listing them.
    id: 'privacy',
    title: 'Privacy & data sources', collapsible: true, items: [{
        type: 'toggle',
        messageKey: 'telemetryEnabled',
        label: 'Share anonymous telemetry',
        defaultValue: true,
        hint: 'Sends anonymous data about weather updates and how the watchface is used, to improve reliability.'
    }, {
        // Read-only rows, a label over grey text, as the switch above reads.
        type: 'readout',
        label: 'Privacy',
        hint: PRIVACY_TEXT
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
    title: 'Advanced', collapsible: true, items: [{
        type: 'select',
        messageKey: 'configTheme',
        label: 'Settings Theme',
        defaultValue: 'auto',
        options: [['Auto', 'auto'], ['Light', 'light'], ['Dark', 'dark'], ['Black', 'black']],
        hint: 'Auto follows the Pebble app\'s light or dark theme. Black matches its Black theme and has to be chosen here. The watchface is not affected.'
    }, {
        type: 'toggle',
        messageKey: 'fetch',
        label: 'Force weather fetch',
        defaultValue: false,
        hint: 'Re-fetch the weather the moment you save.',
        block: 'lastFetch'
    }, {
        type: 'toggle',
        messageKey: 'devStatsEnabled',
        label: 'Enable connection stats',
        defaultValue: false,
        hint: 'Records connection events sent to the watch, on this phone only. Events older than 7 days are deleted.'
    }, {
        type: 'toggle',
        messageKey: 'reset',
        label: 'Reset watchface',
        defaultValue: false,
        hint: 'When you save, this erases all settings and cached data and re-runs first-time setup. It keeps your API keys and saved presets. This can\'t be undone.'
    }]
};

var CONNECTION_STATS = {
    id: 'connectionStats',
    title: 'Connection stats', collapsible: true, block: 'devStats', items: [{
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
    ABOUT: ABOUT,
    PRIVACY: PRIVACY,
    ADVANCED: ADVANCED,
    CONNECTION_STATS: CONNECTION_STATS
};
