// The per-fetch knobs every weather adapter and aux fetch reads, as ONE value.
//
// The fetch cycle (fetch-cycle.js) builds it once per fetch (build(), from the
// Clay settings) and hands it to the provider as `provider.options`, BEFORE any
// request is built — day-peaks' wanted() reads dayPeakCodes at URL-build time.
// Every default lives here, in DEFAULTS; nothing downstream carries its own
// `|| 'default'` fallback.
//
// Load-time invariant: provider.js requires this module for its constructor
// default, so nothing this module loads (directly or transitively, through
// forecast-series.js and feels-like.js) may touch `Pebble` at require time or
// require provider.js / fetch-cycle.js / index.js — that would be a require cycle.
//
// The WeatherProvider constructor always sets `this.options = defaults()`, so a
// WeatherProvider method may assume `options` exists. The aux gates that take a
// bare provider-like object (day-peaks' wanted/recall, fetchUvInto,
// fetchAqiInto, fetchPollenInto) stay tolerant of a missing `options` and fall
// back to the fail-safe answer.
var forecastSeries = require('./forecast-series.js');
var feelsLike = require('./feels-like.js');
// drawn-readings.js reads line-style.js, graph-styles.js, status-line-catalog.js and
// status-thresholds.js, all dual-context leaves forecast-series.js already loads, so the
// invariant holds.
var drawnReadings = require('./drawn-readings.js');
// source-plan.js reads provider-readings.js, a leaf.
var sourcePlan = require('./source-plan.js');
// The Open-Meteo weather models: a leaf.
var openMeteoModels = require('./open-meteo-models.js');
// The pollen bands' rules: a leaf.
var pollenDays = require('./pollen-days.js');
// forecast-span.js requires hourly-window.js (a leaf), forecast-axis.js (line-style.js, as
// forecast-series.js already does) and forecast-span-hours.js (that and view-cycle.js, a
// leaf), so the invariant above holds.
var forecastSpan = require('./forecast-span.js');
var platform = require('../../config-ui/lib/platform.js');
// The graph styles' bake settings (emery): graph-wire.js, forecast-span.js and the dual-context
// graph-styles.js leaves, none of which touches Pebble or a provider, so the invariant holds.
var graphStyleWire = require('../../forecast-graphs/domain/graph-style-wire.js');
// The days graph and Daily summary (emery): which screens show them. graph-styles.js (already
// loaded above) and layout/domain/daily-summary.js (view-cycle.js, a leaf): the invariant holds.
var graphStyles = require('../../forecast-graphs/domain/graph-styles.js');
var dailySummary = require('../../layout/domain/daily-summary.js');
var dayPeaks = require('./day-peaks.js');

var DEFAULTS = {
    // Request/adopt the UV series (DWD/Open-Meteo spend a request on it; the rest
    // adopt it from a response already in hand). Opt-in: off unless a UV line or
    // slot renders it.
    fetchUv: false,
    // Spend the AQI request (air-quality.js). Opt-in: AQI is status-slot only.
    fetchAqi: false,
    // Spend the pollen request (pollen.js). Opt-in: status-slot and alert only.
    fetchPollen: false,
    // Which pollen source it asks ('dwd' | 'cams'; pollen-days.js sourceOf): the one the
    // Provider reads, the CAMS forecast for every Provider but DWD.
    pollenSource: pollenDays.sourceOf(null),
    // Whether to do the apparent-temperature work at all. Unlike fetchUv/fetchAqi/
    // fetchPollen this defaults to TRUE, because it gates no request — only
    // per-hour arithmetic on a response already in hand. Fail-safe direction: a
    // caller that forgets to set it wastes a few hundred multiplications, where
    // the fail-closed default would silently blank the feels curve.
    fetchFeels: true,
    // Which feels-like the Units tab picked ('provider' | 'steadman', the
    // FORMULA_* constants in feels-like.js). The resolvers apply it wherever a
    // provider sources humidity — WeatherProvider#adoptMapped for every adapter,
    // plus Open-Meteo's dew-point adoptFeels. Phone-side only: no wire bytes, the
    // watch just receives FEELS_TREND / FEELS_CURRENT.
    feelsFormula: feelsLike.FORMULA_PROVIDER,
    // The status slots' day max (day-peaks.js): which metric codes a slot shows a
    // peak for or an alert judges, and 'highLow' while a slot shows today's high
    // and low (forecast-series.js dayPeakCodes). null = every metric wanted — the
    // fail-safe direction, like fetchFeels.
    dayPeakCodes: null,
    // The user's wind unit ('kph' | 'mph' | 'knots') the wind/gust day records
    // judge a dip in (day-peaks' recall).
    windUnits: 'kph',
    // The AQI scale the Open-Meteo AQI feed is read in ('european' | 'us').
    aqiScale: 'european',
    // Which AQI feed air-quality.js asks ('waqi' | 'openmeteo' | 'auto').
    aqiSource: 'waqi',
    // The shared WAQI token (build-injected via package.json's waqi.token);
    // '' = none, and air-quality.js degrades a token-less WAQI to Open-Meteo US.
    aqicnToken: '',
    // The hours the forecast graph is sent (14 | 24 | 26 | 68; forecast-span.js): 24 on
    // every watch but an emery set otherwise. The adapters map hourly-window.js windowHours()
    // of this (24, or 26 or 68 past it) and getPayload sends
    // WeatherProvider#payloadEntries() hours.
    forecastHours: forecastSpan.DAY_HOURS,
    // Whether a screen shows a days graph or Daily summary (a known emery: daysWanted): the
    // adapters then map and ask through the end of the fifth local day (hourly-window.js
    // fetchHours), with an hourly condition series and the provider's own daily forecast where it
    // has one; off, every request is today's.
    days: false,
    // Which of the readings only some screens draw the watch draws (drawn-readings.js): the
    // source plan asks for one, and fills one its provider lacks, only while it is drawn
    // (source-plan.js wanted, fillSteps); fetchUv is whether it holds UV. None by default.
    // Frozen: defaults() hands every caller this one list.
    drawn: Object.freeze([]),
    // Where the weather comes from besides the Provider (Setup › Data sources;
    // source-plan.js sourcesOf): the reading picks and the providers whose key is stored.
    // Frozen like drawn.
    sources: Object.freeze({ choices: Object.freeze({}), keyed: Object.freeze([]) }),
    // The weather model Open-Meteo answers the Provider's forecast with (open-meteo-models.js
    // modelOf: the default unless Open-Meteo is the Provider). Its UV, gust and fill requests
    // keep their own models.
    openMeteoModel: openMeteoModels.DEFAULT
};
// Shared and exported: frozen so no consumer can shift every later provider's
// default by writing to it (Object.freeze is ES5).
Object.freeze(DEFAULTS);

/**
 * A fresh options object: every DEFAULTS key, then the overrides' OWN keys on
 * top. Tests and the fixture use it to state only the knobs they care about.
 *
 * @param {Object} [overrides] Knob values to apply over the defaults.
 * @returns {Object} A new options object (never DEFAULTS itself).
 */
function defaults(overrides) {
    var out = {};
    var key;
    for (key in DEFAULTS) {
        if (Object.prototype.hasOwnProperty.call(DEFAULTS, key)) {
            out[key] = DEFAULTS[key];
        }
    }
    if (overrides) {
        for (key in overrides) {
            if (Object.prototype.hasOwnProperty.call(overrides, key)) {
                out[key] = overrides[key];
            }
        }
    }
    return out;
}

/**
 * Whether a screen shows a days graph (graph-styles.js daysShown) or Daily summary
 * (layout/domain/daily-summary.js shown): both are a known emery's alone.
 *
 * @param {?Object} settings Clay settings.
 * @param {?Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @returns {boolean}
 */
function daysWanted(settings, watchInfo) {
    if (!settings) { return false; }
    var watchEnv = platform.computeEnv(watchInfo);
    if (!watchEnv.graphStyles) { return false; }
    return graphStyles.daysShown(settings, watchEnv).length > 0 || dailySummary.shown(settings, watchEnv);
}

/**
 * Build one fetch's options from the Clay settings.
 *
 * The five forecast-series predicates receive `settings` UNCHANGED: they guard
 * null themselves and answer false for it, but true for `{}` (the default
 * status-slot selection includes UV and AQI). claySettings.read() returns null
 * for a missing or malformed blob, and that must keep meaning "no UV/AQI
 * request" — so null is never normalised to `{}` before them. Only the four
 * string knobs fall back to DEFAULTS on a null or unset setting.
 *
 * Every settings input here is in renderSignature, so flipping a selection
 * forces a refetch and the options are rebuilt immediately; the forecast's time
 * span is too (forecastSpan.signature). watchInfo (an aplite watch never draws the
 * feels line, nor an On demand alert; only an emery takes a 12 h or long span) is
 * fixed per session.
 *
 * @param {?Object} settings Clay settings, or null when none are stored.
 * @param {?Object} [watchInfo] getActiveWatchInfo() result, or null/undefined.
 * @param {?{waqiToken: string}} [env] Build environment: the WAQI token from
 *   package.json's waqi.token.
 * @returns {Object} The options object for this fetch.
 */
function build(settings, watchInfo, env) {
    // The graph's series and length: with screens showing several graph styles (emery), the
    // shown styles' union and the longest one's hours (graph-style-wire.js weatherSettings).
    var graph = graphStyleWire.weatherSettings(settings, watchInfo);
    // The readings only some screens draw that this watch draws: drawn-readings.js reads the
    // shown graph styles' union from the settings themselves.
    var watchEnv = platform.computeEnv(watchInfo);
    var drawn = drawnReadings.drawn(settings, watchEnv);
    var days = daysWanted(settings, watchInfo);
    return defaults({
        // Whether UV is wanted: DWD/Open-Meteo spend a request on it; every
        // adapter adopts it only when this is on (adoptMapped).
        // A placed alert asks for its metric too, but only on a watch that draws On
        // demand: a known aplite never fetches for alerts (watchInfo).
        fetchUv: drawn.indexOf('uv') !== -1,
        drawn: drawn,
        sources: sourcePlan.sourcesOf(settings),
        fetchAqi: forecastSeries.needsAqi(settings, watchInfo),
        fetchPollen: forecastSeries.needsPollen(settings, watchInfo),
        pollenSource: pollenDays.sourceOf(settings && settings.provider),
        // Apparent temperature: no provider spends an extra REQUEST on it (it always
        // rides a response already being fetched). This is adoptMapped's semantic
        // gate on every adapter; DWD's per-hour Steadman and Open-Meteo's
        // adoptFeels also skip the arithmetic when it is off.
        fetchFeels: forecastSeries.needsFeels(graph, watchInfo),
        // The day-max kinds whose peaks are wanted (a slot shows one, or the kind's
        // alert is placed): only they keep a day record (a flash write per fetch) and
        // widen their provider requests to the end of tomorrow.
        // The days take today's hours already begun from the temperature's day record, as
        // Today's high and low does (day-peaks.js TEMP_RANGE).
        dayPeakCodes: withDayRecord(forecastSeries.dayPeakCodes(settings, watchInfo), days),
        days: days,
        // The Units tab's feels-like formula: it changes the baked FEELS_* values,
        // so it is in renderSignature too.
        feelsFormula: (settings && settings.feelsFormula) || DEFAULTS.feelsFormula,
        windUnits: (settings && settings.windUnits) || DEFAULTS.windUnits,
        aqiScale: (settings && settings.aqiScale) || DEFAULTS.aqiScale,
        aqiSource: (settings && settings.aqiSource) || DEFAULTS.aqiSource,
        aqicnToken: (env && env.waqiToken) || '',
        // The forecast's time span: the stored option's 14 | 24 | 68 hours on an emery (26 for
        // 24 h with no left axis), 24 on every other watch and an unknown one (their inboxes
        // cannot take a 68-hour bundle).
        forecastHours: forecastSpan.hours(graph, watchEnv),
        openMeteoModel: openMeteoModels.modelOf(settings)
    });
}

/**
 * The day-max codes, with today's high and low's while the days are fetched (its record gives
 * the days today's hours already begun).
 * @param {string[]} codes forecast-series.js dayPeakCodes.
 * @param {boolean} days Whether the days are fetched.
 * @returns {string[]}
 */
function withDayRecord(codes, days) {
    var code = dayPeaks.TEMP_RANGE.code;
    return days && codes.indexOf(code) === -1 ? codes.concat([code]) : codes;
}

module.exports = {
    build: build,
    daysWanted: daysWanted,
    defaults: defaults,
    DEFAULTS: DEFAULTS
};
