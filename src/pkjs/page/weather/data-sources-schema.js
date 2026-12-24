// src/pkjs/page/weather/data-sources-schema.js — ES5, PKJS-parsed. Where the data comes from: the
// weather's row (its dialog is weather-sources-schema.js's), the rain radar's source, the air
// quality's, how often the phone asks, and the API keys' dialogs.
// The keyed sources of the Weather and Radar provider pickers (their names, key sheets and
// key fields): the key sheets are built from it here, and the rows' key-status resolvers
// read it in the page (key-status.js).
var KEY_SOURCES = require('./keys/key-sources.js');
// Where the weather comes from: the Weather row of Setup › Data sources, the Provider's
// options and the notes under it, and the pickers of the Weather dialog's Other sources.
var weatherSources = require('./weather-sources-schema.js');
// The data sources' credits their terms ask for where their data is picked: Tomorrow.io a
// linked "Powered by Tomorrow.io" (weather-sources-schema.js, beside the Provider's rationale
// that carries it too), the air quality sources theirs (Open-Meteo's model runs on
// Copernicus data; WAQI asks for the agencies its stations belong to), LocationIQ a link. The
// rest are named by their pickers and listed in Setup › Privacy & data sources.
var TOMORROWIO_CREDIT = weatherSources.TOMORROWIO_CREDIT;
var OPENMETEO_AQI_CREDIT = 'Data from Open-Meteo.com and the Copernicus Atmosphere Monitoring Service.';
var WAQI_CREDIT = 'Data from the World Air Quality Index Project and the environmental agencies of its stations.';
// The radar picker's options in order. desc (3rd tuple slot) = the short "what it's best at"
// tag under each name in the dropdown, mirroring the weather picker. DWD/Met.no are real
// radar; Rainbow/Tomorrow.io are model nowcasts (Tomorrow.io is the precise, worldwide one).
// Scope lives in the desc + "why" note, not the label (keeps the trigger short). Rainbow
// comes twice, one option per radar source (weather/adapter/radar-factory.js): the shared proxy
// everyone splits ('rainbow') and the user's own key ('rainbowkey').
var RADAR_PROVIDER_OPTIONS = [
    ['DWD', 'dwd', {desc: 'Best radar in Germany · exact spot + nearby'}],
    ['Met.no', 'metno', {desc: 'Best radar in the Nordics · exact spot'}],
    ['Rainbow (limited)', 'rainbow', {desc: 'Worldwide satellite + radar nowcast · no key, every 30 min'}],
    ['Rainbow (own key)', 'rainbowkey', {desc: 'Worldwide satellite + radar nowcast · needs a free key'}],
    ['Tomorrow.io', 'tomorrowio', {desc: 'Precise ML rain nowcast, worldwide · uses your key'}]
];
// The Weather and Radar providers' keyed sources (page/weather/keys/key-sources.js), which their
// key sheets are built from. The key-status resolvers on the pickers' rows read the same
// tables in the page by the picker, so the rows' args name at most the picker.
var PROVIDER_KEYS = KEY_SOURCES.provider.sources;
var RADAR_KEYS = KEY_SOURCES.radarProvider.sources;
// The tomorrow.io key + budget guard live in a key sheet of whichever picker actually uses
// the key: Setup's Tomorrow.io sheet (the key row under the Weather provider) while it is
// the WEATHER provider, the Rain radar pane's Tomorrow.io sheet (the key row under the
// Radar provider) while it is radar-only, so the key never sits with the weather
// provider for a non-weather provider. Both sheets hold the same rows
// (TOMORROWIO_KEY_ROWS) under the same messageKeys, gated apart (like the theme color/B&W
// split). The radar-only gate also needs a running radar (as "Rainbow (own key)"'s sheet
// does): with radar off no Tomorrow.io radar call is made and the picker is hidden.
// The weather sheet's gate is the radar source's sharedSheet condition, and the radar-only
// sheet's its negation, so the sheet the key row under the Radar provider opens while
// Tomorrow.io is both is the one shown, and the other is gated off exactly then.
var TOMORROWIO_SHARED = RADAR_KEYS.tomorrowio.sharedSheet;
var TOMORROWIO_WEATHER_WHEN = {key: TOMORROWIO_SHARED.key, eq: TOMORROWIO_SHARED.eq};
var TOMORROWIO_RADAR_ONLY_WHEN = {all: [{key: 'radarProvider', eq: 'tomorrowio'}, {key: 'radarEnabled', ne: false},
    {key: TOMORROWIO_SHARED.key, ne: TOMORROWIO_SHARED.eq}]};
// "Rainbow (own key)" picked for a running radar: its key sheet's gate. The radarEnabled
// clause keeps the sheet closed with the radar off (Setup › Data sources); while it is on, a
// key can go in before a screen uses the radar. The Save dialog asks for the key only while a
// Rainbow call is made (screens-page.js radarKeyAttention).
var RAINBOW_OWN_KEY_WHEN = {all: [{key: 'radarProvider', eq: 'rainbowkey'}, {key: 'radarEnabled', ne: false}]};
// Setup's Rain radar picker: each source's "why", shown with the picked one. Rainbow's
// terms ask for a "Powered by Rainbow.ai" link wherever its data shows, so both Rainbow
// hints end on it. Off says nothing more than its own line ("No rain radar and no rain
// alert"), so it has none.
var RAINBOW_LINK = 'Powered by <a target=\'_blank\' href=\'https://rainbow.ai\'>Rainbow.ai</a>.';
var RADAR_SOURCE_HINTS = {
    dwd: 'Precise weather radar that shows rain at your exact spot and nearby (about 2 km). Germany only.',
    metno: 'Precise weather radar that shows rain at your exact spot. Nordics only.',
    // "Rainbow (limited)": the calls every user shares are the developer's (the
    // rainbow-nowcast proxy caps them at RAINBOW_MONTHLY_BUDGET upstream calls, DEV.md), so
    // the shared radar refreshes at most every 30 minutes. "Rainbow (own key)" lifts it.
    rainbow: 'Refreshes at most every 30 minutes. ' + RAINBOW_LINK,
    // "Rainbow (own key)": the same nowcast on the user's own Rainbow account.
    rainbowkey: 'A worldwide nowcast from satellite and radar data. It uses your own Rainbow key, so it refreshes at '
        + 'every update. A key is free: Rainbow\'s free plan covers 10,000 calls a month. ' + RAINBOW_LINK,
    // Without a key the amber note under the row says what goes missing, so the hint here
    // only says whose key and whose budget.
    tomorrowio: 'A precise rain nowcast from machine-learning models, worldwide. It uses your tomorrow.io API key '
        + 'and counts against that key\'s call budget. ' + TOMORROWIO_CREDIT
};
// The radar's on-state rows (its key row and its coverage note) and the picker itself: a
// watch with the radar (not aplite).
var RADAR_ON_WHEN = {all: [{env: 'radar'}, {key: 'radarEnabled', ne: false}]};
// A tap-to-copy button (copy icon) for use inside hint HTML: copies `url` via the engine's delegated
// [data-copy] handler and flashes a "Copied" toast. Used instead of a plain link where tapping is
// useless — e.g. a page that 404s on the mobile site, so users copy the URL and open it on desktop.
// `label` is the accessible name / tooltip; `url` is a trusted constant here (not user input).
function copyBtn(url, label) {
    return '<button type="button" class="copybtn" data-copy="' + url + '" title="' + label + '" aria-label="' + label + '">'
        + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        + '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>';
}
// The signup link opens in an external browser (target=_blank). The Development > API Keys page 404s on
// tomorrow.io's MOBILE site, so it gets a copy button instead of a (useless-on-mobile) link — users copy
// the URL and open it in desktop-site mode. See copyBtn() + the engine's [data-copy] handler.
var TOMORROWIO_KEY_HINT = '<a target=\'_blank\' href=\'https://app.tomorrow.io/signup\'>Create a free tomorrow.io account</a> (no credit card needed), then open <b>https://app.tomorrow.io/development/keys</b>' + copyBtn('https://app.tomorrow.io/development/keys', 'Copy the API-keys page link') + ', copy your key, paste it here, and tap Test. The free plan is enough. See the call budget below.<br><b>IMPORTANT: On a phone, tomorrow.io\'s mobile site shows an error (404) on the API-keys page. Tap the copy button, then open the link in your browser\'s desktop-site mode.</b>';
var TOMORROWIO_BUDGET_HINT = 'Offers only the update intervals that fit the free plan. Turn it off to pick any interval. Tomorrow.io then rejects the calls over the limit until it resets, and the watch keeps its last data.';
// The rows of both Tomorrow.io key sheets, the weather provider's (Setup › Data sources) and
// the radar-only one (Graphs › Rain radar): the key field with its Test button, then the
// budget guard with the call-budget read-out between the two (blockBefore).
// keySheetSection gives each sheet's copies that sheet's gate.
var TOMORROWIO_KEY_ROWS = [{
    type: 'text',
    messageKey: 'tomorrowioApiKey',
    label: 'API key',
    defaultValue: '',
    suffixAction: 'testTomorrowioKey',
    suffixLabel: 'Test',
    hint: TOMORROWIO_KEY_HINT
}, {
    type: 'toggle',
    messageKey: 'tomorrowioFitBudget',
    label: 'Fit update interval to rate limit',
    defaultValue: true,
    joinPrevious: 'loose',
    // blockBefore: the usage read-out sits between the API key field and this
    // toggle, joined into the same tomorrow.io group.
    blockBefore: 'tomorrowioBudget',
    hint: TOMORROWIO_BUDGET_HINT
}];
// Rainbow's terms (developer.rainbow.ai, checked 2026-12-04): the free plan needs no credit card and
// covers 10,000 calls a month, which its APIs share; at the limit it pauses until the calls renew.
var RAINBOW_KEY_HINT = '<b>How to get a key:</b><br>1. <a target=\'_blank\' href=\'https://developer.rainbow.ai/signup/\'>Sign up at developer.rainbow.ai</a>. The free plan covers 10,000 calls a month and needs no credit card.<br>2. Open your <a target=\'_blank\' href=\'https://developer.rainbow.ai/profile\'>profile page</a>' + copyBtn('https://developer.rainbow.ai/profile', 'Copy the profile page link') + ', copy the API key, and paste it here.<br>3. Tap Test.<br>Keep "Fit update interval to rate limit" on and the watch stays within the free 10,000 calls.';
var RAINBOW_BUDGET_HINT = 'Offers only the update intervals that fit the free 10,000 calls a month. Turn it off to pick any interval. At the limit, Rainbow pauses your key, and the rain radar stops updating until your calls renew.';

/**
 * A keyed source's key sheet (sheetOnly; the sheet its key-sources.js entry names for
 * it), opened by the key row under its picker ("<Name> API key", keyRow) while that source
 * is picked. It holds everything about the key — the field with its Test button and verdict
 * line, the hint with its links, any budget read-out and guard — so the picker's card
 * carries just that one key row for it. The sheet's title is the source's name, so the key
 * field's label is just "API key". The section and every item share the source's gate:
 * findShownItem picks a key's shown copy by the item's own gate, which keeps the Rain radar
 * pane's radar-only Tomorrow.io sheet apart from the weather provider's.
 * @param {{sheetId: string, name: string}} source The source's key-table entry (its name
 *   titles the sheet).
 * @param {Object} when The source's gate, set on the section and on every item.
 * @param {Object[]} items The sheet's rows, the key field first (they get `when`).
 * @returns {Object} Schema section (sheetOnly).
 */
function keySheetSection(source, when, items) {
    return {
        sheetOnly: true,
        sheetId: source.sheetId,
        showWhen: when,
        title: source.name,
        items: items.map(function (item) { return Object.assign({}, item, {showWhen: when}); })
    };
}

/**
 * The row under a source picker that opens its API key's dialog (the key-status table's
 * sheet for the picked source, page/weather/keys/key-sources.js; hidden for a source without a
 * key): "<Name> API key", the key's status as its summary ("Key ••••1234 · ✓ works", or
 * "No key"). The row has no messageKey, so its args name the picker.
 * @param {string} picker The picker's messageKey ('provider' / 'radarProvider').
 * @param {?Object} when The row's gate, or null.
 * @returns {Object} Schema item.
 */
function keyRow(picker, when) {
    var keyArgs = {picker: picker};
    var row = {
        type: 'sheet',
        label: 'API key',
        indent: true,
        editSheetFrom: {resolver: 'keySheet', args: keyArgs},
        labelFrom: {resolver: 'keyRowLabel', args: keyArgs},
        hintFrom: {resolver: 'keyRowSummary', args: keyArgs}
    };
    if (when) { row.showWhen = when; }
    return row;
}

/** The card, then the Weather dialog, its other sources' and the keys' dialogs. */
var SECTIONS = [{
    // Where the data comes from: the weather (its row opens the Weather dialog below), the
    // rain radar, the air quality, and how often the phone asks.
    id: 'dataSources',
    title: 'Data sources',
    items: [weatherSources.WEATHER_ROW, {
        // The rain radar's source, or Off (screens-page.js): a page-only picker over
        // radarEnabled and radarProvider, so Off keeps the source and turning the radar
        // on again restores it. Flags the country-matched source "(Recommended)"
        // (blocks.js recommend resolvers). A keyed source with a key missing or known
        // to be rejected puts a dot on this tab and a dialog in front of Save (its key
        // row, below the note, opens its dialog); with the radar off no call is made,
        // so it asks nothing then. A changed source forces a fetch (index.js).
        type: 'select',
        uiOnly: true,
        messageKey: 'radarSource',
        label: 'Rain radar',
        defaultValue: 'rainbow',
        initFrom: {resolver: 'radarSourceValue'},
        onChange: 'radarSourcePicked',
        recommendFrom: 'recommendedRadarProvider',
        hintByValue: RADAR_SOURCE_HINTS,
        attentionFrom: {resolver: 'radarKeyAttention'},
        options: [['Off', 'off', {desc: 'No rain radar and no rain alert'}]].concat(RADAR_PROVIDER_OPTIONS),
        showWhen: {env: 'radar'}
    }, {
        // The own key's empty field, said where it cannot be missed: an amber note
        // hugging the row while "Rainbow (own key)" or Tomorrow.io is picked with no
        // key. For DWD and Met.no the same note says when the last update's location
        // lies outside the picked source's area, or (DWD) inside it with no radar
        // data from DWD, naming one that covers it (radar-coverage.js; the phone's
        // record userData.radarCoverage). textFrom answers '' otherwise.
        type: 'staticText',
        style: 'info',
        joinPrevious: true,
        textFrom: {resolver: 'radarProviderNote', args: {picker: 'radarProvider'}},
        showWhen: RADAR_ON_WHEN
    }, keyRow('radarProvider', RADAR_ON_WHEN), {
        type: 'select',
        messageKey: 'aqiSource',
        label: 'Air quality',
        defaultValue: 'waqi',
        hintByValue: {
            auto: 'Uses WAQI, or Open-Meteo when no WAQI station is nearby. ' + WAQI_CREDIT + ' ' + OPENMETEO_AQI_CREDIT,
            waqi: 'WAQI (aqicn.org) reads real monitoring stations, which is the most accurate. Rural areas and areas with few stations may have no station nearby and show "--". ' + WAQI_CREDIT,
            openmeteo: 'Open-Meteo uses a global model, so it covers every location. ' + OPENMETEO_AQI_CREDIT
        },
        options: [['Auto', 'auto'], ['WAQI', 'waqi'], ['Open-Meteo', 'openmeteo']]
    }, {
        type: 'select',
        messageKey: 'fetchIntervalMin',
        label: 'Update interval',
        defaultValue: '15',
        hint: 'Each update sends only what changed, so short intervals like 5 min use little battery.',
        // While the Battery saver is on (Watchface › Theme & night), its hours pause
        // the updates: said here, from its hours (screens-page.js).
        hintFrom: {resolver: 'batterySaverPauseHint'},
        optionsFrom: {resolver: 'fetchIntervalBudget'}
    }, weatherSources.CALLS_LINE]
}].concat(weatherSources.dialogSections(keyRow), [
    // The keyed weather providers' key dialogs, opened by the key row under the Provider
    // (the Weather dialog) and rendered nowhere else (sheetOnly). The keys, their trimming and
    // refetch on Save (onbuild.js) and the Test actions are the ones the card's rows
    // carried.
    keySheetSection(PROVIDER_KEYS.openweathermap, {key: 'provider', eq: 'openweathermap'}, [{
        type: 'text',
        messageKey: 'owmApiKey',
        label: 'API key',
        defaultValue: '',
        suffixAction: 'testOwmKey',
        suffixLabel: 'Test',
        hint: '<a href=\'https://openweathermap.org/\'>Register an OpenWeatherMap account</a>, paste your API key here, and then tap Test. The key must be subscribed to <a href=\'https://openweathermap.org/api/one-call-3\'>One Call API 3.0</a> (it has a free allowance), or weather updates fail with error 401.'
    }]),
    // Shown only while tomorrow.io is the WEATHER provider; when it is radar-only the same key
    // + budget guard live in the Rain radar pane's Tomorrow.io dialog instead (see
    // TOMORROWIO_RADAR_ONLY_WHEN). While it is both, this is the one dialog that holds the
    // key, and the Radar provider's key row opens it too (RADAR_KEYS sharedSheet).
    keySheetSection(PROVIDER_KEYS.tomorrowio, TOMORROWIO_WEATHER_WHEN, TOMORROWIO_KEY_ROWS),
    keySheetSection(PROVIDER_KEYS.yandex, {key: 'provider', eq: 'yandex'}, [{
        type: 'text',
        messageKey: 'yandexApiKey',
        label: 'API key',
        defaultValue: '',
        hint: 'Register a Yandex Weather API key at <a href=\'https://yandex.com/dev/weather/\'>yandex.com/dev/weather</a> and paste it here.'
    }]),
    // "Rainbow (own key)"'s key dialog, opened by its key row under the Rain radar picker
    // (Data sources, above) and rendered nowhere else. The key, its trimming and refetch on Save
    // (onbuild.js), its keeping through Reset (clay-settings.js PRESERVED_SETTING_KEYS)
    // and the Test action are as before; the key never rides the watch wire.
    keySheetSection(RADAR_KEYS.rainbowkey, RAINBOW_OWN_KEY_WHEN, [{
        type: 'text',
        messageKey: 'rainbowApiKey',
        label: 'API key',
        defaultValue: '',
        suffixAction: 'testRainbowKey',
        suffixLabel: 'Test',
        hint: RAINBOW_KEY_HINT
    }, {
        type: 'toggle',
        messageKey: 'rainbowFitBudget',
        label: 'Fit update interval to rate limit',
        defaultValue: true,
        joinPrevious: 'loose',
        // The monthly-usage read-out sits between the key field and this toggle.
        blockBefore: 'rainbowBudget',
        hint: RAINBOW_BUDGET_HINT
    }]),
    // Radar-only Tomorrow.io's key dialog: Setup's Tomorrow.io dialog's rows, same
    // messageKeys, gated apart (TOMORROWIO_RADAR_ONLY_WHEN), so findShownItem keeps
    // the two copies apart. While Tomorrow.io is also the weather provider this dialog
    // is closed and Setup's holds the key.
    keySheetSection(RADAR_KEYS.tomorrowio, TOMORROWIO_RADAR_ONLY_WHEN, TOMORROWIO_KEY_ROWS)
]);

module.exports = {SECTIONS: SECTIONS};
