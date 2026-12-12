// src/pkjs/weather/domain/daily-summary-wire.js — ES5, watch runtime. Daily summary's days on the
// wire, DAILY_SUMMARY_UINT8 (docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md), from
// forecast-days.js's days, which the Today's high and low slot reads too. Sent to a known emery
// only, in the weather category 'daily', while a screen shows Daily summary.
//
// THE TUPLE:
//   [0]      n, the days, 1 to 5: the most days a screen's Daily summary draws (3 or 5; each
//            screen draws its own first 3 or 5), fewer where the forecast stops first (the days
//            from today up to the first one without a high and low)
//   [1..4]   the first day's local midnight, uint32 LE epoch seconds
//   [5..]    3 bytes a day: the condition (status_line.h STATUS_ICON_COND_SUN..COND_WIND minus
//            STATUS_ICON_COND_SUN, 0..13, its day glyph; a day without one draws the cloud), the
//            high and the low, int8 in the display unit

var condition = require('./condition.js');
var statusCatalog = require('../../status-bars/domain/status-line-catalog.js');
var dailySummary = require('../../layout/domain/daily-summary.js');
var platforms = require('../../config-ui/lib/platform.js');

var ICONS = statusCatalog.ICONS;
// A day the forecast names no condition for.
var UNKNOWN_GLYPH = 'COND_CLOUD';
// THE TUPLE's header and its most days (daily_summary.h DAILY_SUMMARY_HEADER, DAILY_SUMMARY_DAYS_MAX),
// and the conditions a day may name (DAILY_SUMMARY_CONDS: COND_SUN..COND_WIND).
var HEADER = 5;
var DAYS_MAX = 5;
var CONDS = ICONS.COND_WIND - ICONS.COND_SUN + 1;

/**
 * A condition's byte: its day glyph's place after COND_SUN.
 * @param {?string} id A condition.js id.
 * @returns {number} 0..13
 */
function conditionByte(id) {
    var glyph = condition.glyph(id, false) || UNKNOWN_GLYPH;
    return ICONS[glyph] - ICONS.COND_SUN;
}

/**
 * A temperature in the display unit, as an int8 byte.
 * @param {number} f °F.
 * @param {boolean} celsius The display unit is °C.
 * @returns {number} 0..255, the int8's two's complement
 */
function tempByte(f, celsius) {
    var v = Math.round(celsius ? (f - 32) * 5 / 9 : f);
    if (v < -128) { v = -128; }
    if (v > 127) { v = 127; }
    return v & 0xFF;
}

/**
 * DAILY_SUMMARY_UINT8 for a payload (THE TUPLE): null for a watch that draws no Daily summary
 * (anything but a known emery: the key stays out), [] while no screen shows it or today has no
 * high and low.
 * @param {?Array} days forecast-days.js days(), DAYS_INPUT.days.
 * @param {Object} settings Clay settings.
 * @param {?Object} watchInfo Pebble.getActiveWatchInfo() result, or null.
 * @returns {?number[]}
 */
function build(days, settings, watchInfo) {
    var env = platforms.computeEnv(watchInfo);
    if (!env.graphStyles) { return null; }
    var want = settings ? dailySummary.days(settings, env) : 0;
    if (!want || !Array.isArray(days)) { return []; }
    // The unit the watch prints the graph's numbers in (clay-payload.js CLAY_CELSIUS): °F unless 'c'.
    var celsius = settings.temperatureUnits === 'c';
    var body = [];
    var n = 0;
    while (n < want && n < days.length && days[n] && typeof days[n].high === 'number'
        && typeof days[n].low === 'number') {
        body.push(conditionByte(days[n].condition), tempByte(days[n].high, celsius), tempByte(days[n].low, celsius));
        n += 1;
    }
    if (!n) { return []; }
    var start = days[0].start;
    return [n, start & 0xFF, (start >>> 8) & 0xFF, (start >>> 16) & 0xFF, (start >>> 24) & 0xFF].concat(body);
}

/**
 * An int8 byte's value.
 * @param {number} b 0..255.
 * @returns {number} -128..127
 */
function int8(b) {
    return b > 127 ? b - 256 : b;
}

/**
 * Daily summary's days read back from a tuple (THE TUPLE) as the watch reads them, checked as it
 * checks them (daily_summary.h daily_summary_valid): 1 to 5 days, 3 bytes each, a condition 0..13.
 * @param {*} tuple DAILY_SUMMARY_UINT8's bytes.
 * @returns {?{start: number, days: Array<{cond: number, high: number, low: number}>}} null for an
 *     empty or a malformed one
 */
function decode(tuple) {
    if (!Array.isArray(tuple) || tuple.length < HEADER) { return null; }
    var n = tuple[0], days = [], i, at;
    if (!(n >= 1 && n <= DAYS_MAX) || tuple.length !== HEADER + 3 * n) { return null; }
    for (i = 0; i < n; i++) {
        at = HEADER + 3 * i;
        if (!(tuple[at] >= 0 && tuple[at] < CONDS)) { return null; }
        days.push({ cond: tuple[at], high: int8(tuple[at + 1]), low: int8(tuple[at + 2]) });
    }
    return { start: tuple[1] + tuple[2] * 256 + tuple[3] * 65536 + tuple[4] * 16777216, days: days };
}

/**
 * Daily summary's days for the settings page's pictures (userData.dailySummary): the days the watch
 * last took, read off the outbox's last-sent 'daily' category, in the unit the phone baked them in
 * (the stored settings', which a bake reads: build), or null where it keeps none.
 * @param {?Object} sent The category's keys as the watch last ACKed them (outbox.js lastSentWeather).
 * @param {?Object} settings The stored Clay settings.
 * @returns {?{start: number, celsius: boolean, days: Array<{cond: number, high: number, low: number}>}}
 */
function forPage(sent, settings) {
    var d = decode(sent ? sent.DAILY_SUMMARY_UINT8 : null);
    return d ? { start: d.start, celsius: Boolean(settings) && settings.temperatureUnits === 'c', days: d.days }
        : null;
}

module.exports = {
    UNKNOWN_GLYPH: UNKNOWN_GLYPH,
    conditionByte: conditionByte,
    tempByte: tempByte,
    build: build,
    decode: decode,
    forPage: forPage
};
