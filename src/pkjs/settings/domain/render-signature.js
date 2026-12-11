// src/pkjs/settings/domain/render-signature.js — the render-affecting-settings change signature.
//
// THE FORCE-FETCH RULE (see AGENTS.md and the schema comments that point here): any
// setting that changes what the phone BAKES into the weather payload — slot text,
// series encoding, status levels — MUST join this signature, or flipping it sits
// invisible until the next scheduled fetch. index.js compares the signature across a
// settings save and forces a refetch on change. Extracted from index.js so the rule
// is testable against real module resolution (index.js registers Pebble listeners at
// load and exports nothing).
//
// The one exception: a setting the phone bakes from the clock, the place or itself alone, with
// nothing a fetch brings, stays out. The status re-bake on every settings close
// (channel-scheduler.js onConfigClosed, status-rebake.js resendStatus) brings it to the
// watch without a fetch. Those are the Moon phase slot's Look, Shows and Name, the On demand
// Moon phase item's Show, Days and Tomorrow's mark (sky-slots.js, moon-item.js), each slot's
// Sunrise/sunset Shows, whose default prints the forecast's sun events, which every bake has
// (status-line-catalog.js slotCompanions), and each item's Icon pick, which the bake packs from the
// settings alone (slot-icons.js).

var statusCatalog = require('../../status-bars/domain/status-line-catalog.js');
var statusThresholds = require('../../alerts/domain/status-thresholds.js');
var lineStyle = require('../../forecast-graphs/domain/line-style.js');
var onDemand = require('../../status-bars/domain/on-demand.js');
var lineAlert = require('../../alerts/domain/line-alert.js');
var forecastSpan = require('../../weather/domain/forecast-span.js');
var forecastAxis = require('../../forecast-graphs/domain/forecast-axis.js');
// Graph styles (emery): the bake's settings while screens show several styles.
var graphStyleWire = require('../../forecast-graphs/domain/graph-style-wire.js');
var platformLib = require('../../config-ui/lib/platform.js');
var sourcePlan = require('../../weather/domain/source-plan.js');
var openMeteoModels = require('../../weather/domain/open-meteo-models.js');
// The days (emery): the days graph's series and Daily summary's days.
var daysSeries = require('../../weather/domain/days-series.js');
var dailySummary = require('../../layout/domain/daily-summary.js');

/**
 * The drawn metrics whose line is a stripe: a stripe line's bytes are level bytes on the
 * metric's own scale (forecast-series.js stripeBytes, stripe-levels.js), so moving a
 * line between a stripe and a curve, dots or marks re-bakes it. Signed as the metrics
 * (each line's effective metric, line-style.js effectiveLineMetric, with its effective
 * style, lineStyleValue — never a stripe on a metric that cannot be one), so a stripe
 * moved between the top and the bottom edge, or a stored stripe on a line that is off
 * or draws no stripe, signs nothing new. Platform-free: the bake's watch gate (aplite
 * draws no stripes) at worst costs aplite one redundant fetch.
 * @param {Object} settings Clay settings.
 * @returns {string} e.g. 'cloud,uv'; '' for none.
 */
function stripeMetrics(settings) {
    var out = [];
    for (var i = 0; i < lineStyle.FORECAST_LINES.length; i++) {
        var line = lineStyle.FORECAST_LINES[i];
        var metric = lineStyle.effectiveLineMetric(settings, line.key);
        if (metric && lineStyle.isStripeStyle(settings, line.styleKey)) { out.push(metric); }
    }
    return out.join(',');
}

/**
 * The graph styles' spare row as the bake draws it (emery): the union's fifth series, which
 * the bake's settings name as line-style.js SPARE_LINE and keep in graphStyleSlots with its
 * stripe flag. A stripe's bytes are level bytes (stripeMetrics above), so the flag signs too.
 * @param {Object} settings The bake's settings (forecast-graphs/domain/graph-style-wire.js weatherSettings).
 * @returns {string} e.g. 'cloud' or 'cloud stripe'; '' while the union has no fifth series
 */
function spareSignature(settings) {
    var metric = settings[lineStyle.SPARE_LINE.key];
    if (!metric) { return ''; }
    var slot = (settings.graphStyleSlots || [])[lineStyle.FORECAST_LINES.length];
    return metric + (slot && slot.stripe ? ' stripe' : '');
}

/**
 * Which of the graph styles' rows draw their metric Show: Alert (emery; graphStyleSlots, the
 * union's rows): one metric can take a row with all its values and one with Show: Alert, and
 * which is which sets the bytes each row bakes, so two rows trading places re-bake.
 * @param {Object} settings The bake's settings (forecast-graphs/domain/graph-style-wire.js weatherSettings).
 * @returns {string} e.g. '0,1,0,0,'; '' while no record rides
 */
function alertRows(settings) {
    return (settings.graphStyleSlots || []).map(function (row) { return row ? (row.alert ? '1' : '0') : ''; }).join(',');
}

/**
 * @param {*} code A status item code.
 * @returns {boolean} whether a metric weather alert has that code (ALERT_KINDS)
 */
function isAlertCode(code) {
    return statusThresholds.ALERT_KINDS.some(function (a) { return a.code === code; });
}

/**
 * The edge slots that merge the weather alert of their metric (status-lines.js
 * mergedAlert): each baked bar's left or right slot whose selection (stored, else its
 * default) is an alert's code while that alert is ticked on the slot's side of the
 * bar. Such a slot bakes the alert's value into its text, so moving the alert onto
 * or off that side re-bakes it; moving it anywhere else does not.
 * @param {Object} settings Clay settings.
 * @param {Object} env Platform env of the watch the data is baked for.
 * @returns {string} e.g. 'radar.left.uv', comma-joined; '' for none
 */
function mergedSlots(settings, env) {
    var out = [];
    // The lines the bake sends (catalog bakedLines): a bar no screen shows bakes nothing.
    var lines = statusCatalog.bakedLines(settings, env);
    for (var l = 0; l < lines.length; l++) {
        var line = lines[l];
        for (var s = 0; s < 3; s += 2) {
            var key = line.slots[s];
            var code = settings[key] || statusCatalog.slotDefault(key);
            var side = s ? 'right' : 'left';
            if (isAlertCode(code) && onDemand.sideOf(settings, line.id, code) === side) {
                out.push(line.id + '.' + side + '.' + code);
            }
        }
    }
    return out.join(',');
}

/**
 * Sign slot selections: each slot's code, then each of its signed companions (the catalog's
 * slotCompanions: its countdown date, its phone battery's Look) while the slot holds the
 * companion's item, '' otherwise (renderSignature says why).
 * @param {Array} parts The signature's parts; pushed to.
 * @param {Object} settings Clay settings.
 * @param {string[]} keys Slot settings keys.
 * @returns {void}
 */
function signSlots(parts, settings, keys) {
    keys.forEach(function (slotKey) {
        parts.push(settings[slotKey]);
        statusCatalog.slotCompanions(slotKey).forEach(function (companion) {
            if (!companion.signed) { return; }
            parts.push(settings[slotKey] === companion.code ? settings[companion.key] : '');
        });
    });
}

/**
 * Join the render-affecting settings into a change-detection signature.
 *
 * @param {Object} settings Clay settings.
 * @param {?Object} [watchInfo] The watch the data is baked for: while its screens show several
 *   graph styles (emery), the graph's part signs the bake's settings, the shown styles' union
 *   (forecast-graphs/domain/graph-style-wire.js weatherSettings), so another style's metric, line or length
 *   re-fetches as the first style's does. Omitted: the settings as they are.
 * @returns {string} Pipe-joined signature, or '' when settings is falsy.
 */
function renderSignature(settings, watchInfo) {
    if (!settings) { return ''; }
    var days = daysSignature(settings, watchInfo || null);
    settings = graphStyleWire.weatherSettings(settings, watchInfo || null);
    var env = platformLib.computeEnv(watchInfo || null);
    // Series selection and encoding — fourthLine/fifthLine change which series the phone
    // bakes (and fetches — UV), so it joins. NOT the theme or the area-fill toggle:
    // the line colours, the fill flag, the ...LineStyle keys and the
    // threshold auto-colours all ride the Clay message now (line-style.js,
    // forecast-graphs/domain/graph-wire.js, status-wire.js' buildSettingsBlob), and the auto theme
    // switch already flips with a Clay-only resend. The one style fact the bake does
    // read — which lines are stripes at all (their level bytes) — joins as a derived
    // value, so a style edit that bakes nothing forces no fetch. (The edge a stripe sits
    // on bakes nothing: the temperature band is padded alike under a top stripe.)...
    var parts = [settings.secondaryLine, settings.thirdLine, settings.fourthLine, settings.fifthLine,
        stripeMetrics(settings),
        // ...the wind, gust and UV lines' Show: Alert (line-alert.js: gaps below the
        // warn level, the line scaled from it), signed as the drawn metrics set to it, so
        // the page hydrating an absent key to 'all', or picking Alert for a metric no line
        // draws, forces no fetch. The band's other inputs (the lines, windScale,
        // windUnits, the resolved pairs below) are signed on their own...
        lineAlert.signature(settings),
        settings.barSource, settings.windScale, settings.pressureScale,
        // ...the left axis's 'High/low includes feels-like & dew point' (forecast-axis.js): it
        // changes what TEMP_MIN/TEMP_MAX hold, so it signs while a feels-like or dew point
        // line is drawn. The numbers' place is Clay-only, but at 24 h it sets the hours sent
        // (forecast-span.js signature, below)...
        forecastAxis.signature(settings),
        // Status-line bake inputs: value formatting...
        settings.temperatureUnits, settings.tempSlotDisplay,
        settings.axisTimeFormat,
        settings.timeShowAmPm, settings.timeLeadingZero, settings.healthMode,
        // ...the temp slot's two-value presentation (status-pair.js: separator,
        // spacing, order, and the custom separator text -- editing that re-bakes the
        // pair while the separator itself stays 'custom'; the day-max kinds' own
        // mode and pair settings join from the catalog's table below)...
        settings.tempSlotSeparator, settings.tempSlotSeparatorCustom,
        settings.tempSlotSeparatorSpaced, settings.tempSlotOrder,
        // ...the unit pickers (change baked/fetched values: wind & distance rebake,
        // AQI source/scale refetch)...
        settings.windUnits, settings.distanceUnits, settings.aqiScale, settings.aqiSource,
        // ...where the readings come from (the reading picks: the source plan asks
        // again), and Open-Meteo's weather model while it is the Provider (index.js sees a new
        // Provider by its id, not a new model)...
        JSON.stringify(sourcePlan.choicesOf(settings)), openMeteoModels.modelOf(settings),
        // ...the feels-like formula (swaps the provider's value for Steadman in
        // FEELS_TREND / FEELS_CURRENT, so it re-bakes the series AND the temp slot)...
        settings.feelsFormula,
        // ...the per-kind wind-direction arrows (baked into the wind/gust slot text as a
        // trailing sentinel byte, so a flip only shows after a re-bake)...
        settings.windSlotDirection, settings.gustSlotDirection,
        // ...the weather condition slot's Look and Name (its glyph and text are baked, so a
        // new look or name only shows after a re-bake)...
        settings.conditionSlotLook, settings.conditionSlotName,
        // ...the city slot's weather icon (baked into its icon byte)...
        settings.citySlotIcon,
        // ...and the night weather-pause window (a change flips whether fetching pauses
        // and the IS_SLEEPING glyph the forced fetch pushes). The battery saver's own
        // toggle and hour pair — battery-saver.js reads no others — or an edit sits
        // invisible until the next scheduled fetch, which, inside a pause, is the very
        // thing being edited. The Nighttime card's other two features ride the Clay
        // message (the backlight tint) or need no fetch at all (the theme flip), so
        // neither belongs here...
        settings.sleepNightEnabled, settings.sleepStartHour, settings.sleepEndHour,
        // ...the forecast's time span (emery): how many hours are fetched and baked
        // ('' for 24 h and an absent key alike; '26' for 24 h with the hi/lo numbers On
        // graph or Off)...
        forecastSpan.signature(settings)];
    // ...the per-kind "Show unit" toggles (whether the phone bakes the unit
    // into the slot text at all — kph/hPa/d/°; same rule: without them here a
    // flip sits invisible until the next scheduled fetch), derived from the
    // catalog's table so a new unit-bearing kind can never be omitted...
    var unitToggles = statusCatalog.UNIT_TOGGLES;
    for (var u = 0; u < unitToggles.length; u++) {
        parts.push(settings[unitToggles[u].key]);
    }
    // ...the day-max slots' display modes and pair presentation (UV, wind, gusts,
    // AQI — status-pair.js), from the catalog's table for the same reason...
    var dayMaxKeys = statusCatalog.dayMaxSettingKeys();
    for (var d = 0; d < dayMaxKeys.length; d++) {
        parts.push(settings[dayMaxKeys[d]]);
    }
    // ...the watch battery's Look, and what its text shows and how its pair reads (the kind
    // and the days left are baked into the line; the percentage is the watch's own), from
    // the catalog's list for the same reason. The phone battery's Look is each slot's own
    // and signed with the slot (signSlots)...
    var batteryKeys = statusCatalog.batterySettingKeys();
    for (var b = 0; b < batteryKeys.length; b++) {
        parts.push(settings[batteryKeys[b]]);
    }
    // ...Today's high and low's separator, its custom text and its spaces (its Show unit is
    // among the toggles above), from the catalog's list for the same reason...
    var highLowKeys = statusCatalog.highLowSettingKeys();
    for (var hl = 0; hl < highLowKeys.length; hl++) {
        parts.push(settings[highLowKeys[hl]]);
    }
    // ...and the slot selections of every line the bake sends (catalog bakedLines: the
    // Watch bar's and each bar a screen shows), each line's id and then its slots, each
    // slot followed by its countdown target date (status-lines.js bakes the day count
    // from '<slot>Countdown') — but only while that slot shows the countdown — and its
    // phone battery's Look (baked into the slot's icon), only while it shows that. The page
    // hydrates every slot's date to today whether it is used or not, so signing the
    // inert ones would force a needless fetch on the first save that writes them. The ''
    // keeps the position fixed, so no two keys can ever share a signature slot. A bar a
    // screen starts showing joins the list, so its save fetches what its slots need
    // (UV, AQI, pollen, a day's peaks); a slot on a bar no screen shows bakes and
    // fetches nothing, so editing it signs nothing.
    statusCatalog.bakedLines(settings, env).forEach(function (line) {
        parts.push(line.id);
        signSlots(parts, settings, line.slots);
    });
    // The WEATHER threshold kinds are evaluated phone-side at weather-bake
    // time (STATUS_LEVELS_UINT8 and the alert entries), so a pair edit only
    // shows up after a refetch — without this the new level would first
    // appear on the next scheduled fetch (15 min default,
    // or after the overnight pause). The highlight toggle thresh<Kind>On does NOT
    // join: levels pack whatever it says and it only flips the Clay blob's enable
    // bit, which is already immediate. Selected by the SAME
    // predicate status-wire.js packWeatherLevels packs by (isWeatherKind), so a
    // kind the phone levels can never be omitted here — KINDS.slice(0, 4)
    // silently dropped UV when it joined as kind 7.
    // Deliberately NOT the health kinds (goal: true — evaluated watch-side from
    // the Clay-delivered blob, already immediate) and NOT the threshold colours
    // (Clay-delivered, applied on the next paint): a refetch there is pure waste.
    // Signed as the RESOLVED pair — the numbers the bake reads (resolvedPair:
    // the stored pair when it is ordered, else the kind's seed) — not the raw
    // strings: a pair dragged onto the seed and a blank one bake the same
    // numbers, and a unit or AQI-scale change moves a blank pair's numbers with
    // no stored string changing. The seed's own inputs (windUnits, aqiSource,
    // aqiScale) are signed above.
    var kinds = statusThresholds.KINDS;
    for (var w = 0; w < kinds.length; w++) {
        if (!statusThresholds.isWeatherKind(kinds[w])) { continue; }
        var held = statusThresholds.resolvedPair(kinds[w].key, settings);
        parts.push(held.warn, held.danger);
    }
    // The metric alerts (On demand's weather alerts): whether an alert is on — its
    // item ticked on a side of any bar — changes both the bake (the
    // ALERT_ENTRIES_UINT8 entries, status-wire.js bakedAlerts) and the fetch set (a
    // placed alert fetches its metric and day peaks with no slot showing it), and
    // alert<Kind>Display changes the baked bytes (a value after the icon), as do
    // alert<Kind>Days (whether tomorrow's peak may raise the alert) and
    // alert<Kind>NextDayMark (the mark code a tomorrow entry carries). Signed as
    // what the bake reads, through the bake's own list (enabledAlerts), with a watch
    // that draws On demand: one entry per placed alert (the union over every bar and
    // side), its code, '+v' while its Look shows the value, and '>' + its mark while
    // it looks ahead to tomorrow — so the page hydrating an absent key to its default
    // forces no fetch, and moving an item between sides or bars, or disabling one of
    // two sides that both carry it, signs nothing new.
    // NOT signed: the side keys as such, the Battery, Bluetooth, Quiet time and Sleep
    // items, the rain alert's placement, window and look, the warn looks and the
    // colours — all ride the Clay message (the cells, the Battery byte, the horizon,
    // byte 34), already immediate.
    parts.push(statusThresholds.enabledAlerts(settings).map(function (a) {
        return a.code + (a.showValue ? '+v' : '') + (a.days === 'tomorrow' ? '>' + a.mark : '');
    }).join(','));
    // The one placement that does bake: an alert on the side whose slot shows its
    // metric, which merges into that slot's text (mergedSlots).
    parts.push(mergedSlots(settings, env));
    // The graph styles' spare row (emery): the union's fifth series, which no line key holds.
    // Signed only while there is one, so every other bake signs as it did before the spare.
    var spare = spareSignature(settings);
    if (spare) { parts.push(spare); }
    // Which of the union's rows draw Show: Alert (alertRows), signed only while one does, so a
    // bake without one signs as it did before each graph had its own Visible values.
    var alerts = alertRows(settings);
    if (alerts.indexOf('1') !== -1) { parts.push(alerts); }
    // The days (daysSignature), signed only while a screen shows them.
    if (days) { parts.push(days); }
    return parts.join('|');
}

/**
 * The days a fetch bakes (Pebble Time 2): the days graph's days and trends (days-series.js
 * wanted) and Daily summary's days (layout/domain/daily-summary.js), which decide what the phone
 * fetches and bakes into DAYS_SERIES_UINT8 and DAILY_SUMMARY_UINT8. Its icons, weekdays, Bold values
 * and places are Clay-only and sign nothing.
 * @param {Object} settings Clay settings (the stored ones, not the bake's union).
 * @param {?Object} watchInfo getActiveWatchInfo() result, or null.
 * @returns {string} e.g. 'days 5 67 daily 3'; '' while no screen shows either
 */
function daysSignature(settings, watchInfo) {
    var out = [];
    var want = daysSeries.wanted(settings, watchInfo);
    if (want) { out.push('days', want.days, want.mask); }
    var daily = dailySummary.days(settings, platformLib.computeEnv(watchInfo));
    if (daily) { out.push('daily', daily); }
    return out.join(' ');
}

module.exports = { renderSignature: renderSignature };
