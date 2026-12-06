/**
 * The phone-only wire half of the status-slot alert levels: the bytes the phone packs
 * from the model in status-thresholds.js.
 *  - the packed settings blob (CLAY_THRESHOLDS_UINT8, buildSettingsBlob): the 8
 *    paired kinds' highlight enable bits and warn/danger colours, the health trio's
 *    thresholds (the watch levels those kinds itself), every kind's 2-bit bold cell,
 *    the rain alert's look, the On demand Battery item, each paired kind's warn look
 *    and the On demand cells;
 *  - bars 4 to 6's On demand cells, the rain alert's After a flick and Double flick to dismiss
 *    (CLAY_OD_EXTRA_UINT8, buildExtraCells; the Pebble Time 2's alone);
 *  - the weather kinds' levels (STATUS_LEVELS_UINT8, packWeatherLevels), with the Moon phase
 *    item's moon for the day in the word's spare bits, and the weather alerts' metric entries
 *    (ALERT_ENTRIES_UINT8, bakedAlerts and packAlerts), both judged at weather-bake time.
 *
 * Phone-only: plain CommonJS, and NOT in the settings page's APP_FILES
 * (scripts/build-config-page.js). The page reads the model (status-thresholds.js,
 * on-demand.js) and never packs a byte, so none of this ships in it.
 *
 * LOCKSTEP: the blob layout mirrors src/c/appendix/status_threshold.h, the alert
 * entries alert_set.h; test/alerts/domain/status-thresholds-contract.test.js and
 * test/alerts/domain/alert-entries-contract.test.js enforce it. ES5 only (aplite PKJS).
 */
var thresholds = require('./status-thresholds.js');
var onDemand = require('../../status-bars/domain/on-demand.js');
var wireUnits = require('../../wire/domain/wire-units.js');
var rainTier = require('../../forecast-graphs/domain/rain-tier.js');

// The model this module packs, under the names its packers use.
var KINDS = thresholds.KINDS;
var WARN_LOOKS = thresholds.WARN_LOOKS;
var RAIN_DISPLAY = thresholds.RAIN_DISPLAY;
var BOLD_MODES = thresholds.BOLD_MODES;
var ALERT_NEXT_DAY_MARKS = thresholds.ALERT_NEXT_DAY_MARKS;
var ALERT_NEXT_DAY_MARK_DEFAULT = thresholds.ALERT_NEXT_DAY_MARK_DEFAULT;
var kindConfig = thresholds.kindConfig;
var rainAlert = thresholds.rainAlert;
var resolvedPair = thresholds.resolvedPair;
var computeLevel = thresholds.computeLevel;
var isWeatherKind = thresholds.isWeatherKind;
var weatherKindOf = thresholds.weatherKindOf;

// ── the settings blob (CLAY_THRESHOLDS_UINT8) ────────────────────────────────

// One widening per release that shipped a new length, each appended to the
// 29-byte pre-bold layout: 1.11.0 shipped 33 (the bold area for kinds 0..15);
// 1.12.0 shipped 34 (battery %, kind 16, opened byte 33); 1.24.0 shipped 48 (the
// rain look, the On demand Battery item, the two warn-look bytes and the ten On
// demand cells); 3.5.0 ships 49 (the Moon phase item's cell byte, the eleventh). The
// watch also accepts 48, 34, 33 and 29; the interim 31-, 35-, 36-
// and 38-byte formats never shipped — they existed only on feature branches — so
// they validate as garbage, not as legacy (see status_threshold.h). Byte 33
// holds FOUR 2-bit cells (kinds 16..19): dew point (17) and the two
// phone-battery kinds (18, 19) all appended into it for free — and it is FULL,
// with the alert bytes right behind it. The twenty-first and twenty-second kinds
// (index 20, the weather condition, and 21, the Plugin value) therefore keep their
// cells in two spare bits each of the alerts byte (boldCell). A kind past them is no
// plain append any more: it needs a sixth bold byte AND everything behind it
// relocated, a layout change on both ends (the C header's _Static_assert trips).
var SETTINGS_BYTES = 49;
var COLORS_OFFSET = 1;
var HEALTH_OFFSET = 17;    // shifted 15 -> 17 with the UV color pair (append-only kinds)
var BOLD_OFFSET = 29;      // 2 bits per kind: byte 29 + (k >> 2), bits 2 * (k & 3) — bytes 29..33
// The kinds whose cells fill the bold area; kinds BOLD_AREA_KINDS (the weather condition)
// and BOLD_AREA_KINDS + 1 (the Plugin value) are the two past it.
var BOLD_AREA_KINDS = 20;
// The alerts options byte: bits 0-1 the rain alert's look (RAIN_DISPLAY), bit 2
// RAIN_REPLACE_BIT, bits 3-4 the weather condition's bold cell (CONDITION_BOLD_SHIFT),
// bits 5-6 the Plugin value's (PLUGIN_VALUE_BOLD_SHIFT), bit 7 RAIN_BOLD_BIT.
var ALERTS_OFFSET = 34;
var CONDITION_BOLD_SHIFT = 3;
var PLUGIN_VALUE_BOLD_SHIFT = 5;
// Bit 2 of the alerts byte: the rain alert takes the place of the slot on its side while
// it shows (the Rain alert dialog's "Replaces the slot", rainAlert().replacesSlot, on by
// default; status_threshold.h THRESH_RAIN_REPLACE_BIT). Clear leaves the slot to the
// watch's make-room ladder. 3.2.0 set this bit for every weather alert (its All status
// bars option); the metric alerts now always sit beside their slot.
var RAIN_REPLACE_BIT = 4;
// Bit 7 of the alerts byte: the rain alert's text prints bold (status_threshold.h
// THRESH_RAIN_BOLD_BIT), set while every value does (status-thresholds.js boldAll). The watch
// never reads that setting: the phone sends the result.
var RAIN_BOLD_BIT = 0x80;
// The On demand Battery item: bits 0-5 its warn level in % (on-demand.js
// batteryLevel — already on the platform's step, the watch never rounds), bit 6
// its Look (BATTERY_VALUE_BIT: Icon + value), bit 7 its value's bold (BATTERY_BOLD_BIT, set
// while every value prints bold: boldAll).
var BATTERY_OFFSET = 35;
var BATTERY_VALUE_BIT = 0x40;
var BATTERY_BOLD_BIT = 0x80;
// The warn look per PAIRED kind (the box at the warn level — a goal kind's
// "close" — for its status slot and its alert icon): 2 bits per kind, kind k at
// byte WARN_LOOK_OFFSET + (k >> 2), bits 2 * (k & 3) — bytes 36..37. The 2-bit
// values are WARN_LOOKS (status-thresholds.js).
var WARN_LOOK_OFFSET = 36;
// The On demand cells: one byte per item (on-demand.js ITEMS, the watch's OdItem
// order), 2 bits per bar (on-demand.js BARS, its ThreshBar order) — bytes 38..48.
var ON_DEMAND_OFFSET = 38;

/**
 * Where kind k's 2-bit bold cell sits: the bold area for kinds 0..19 (4 per byte), then the
 * alerts byte, side by side from the weather condition's cell to the Plugin value's
 * (status_threshold.c status_threshold_bold_mode). A kind past those has no cell until the
 * layout changes.
 * @param {number} k Kind index (KINDS).
 * @returns {{byte: number, shift: number}} The cell's byte and bit offset.
 */
function boldCell(k) {
  var shift = CONDITION_BOLD_SHIFT + 2 * (k - BOLD_AREA_KINDS);
  if (k < BOLD_AREA_KINDS) { return { byte: BOLD_OFFSET + (k >> 2), shift: 2 * (k & 3) }; }
  if (shift <= PLUGIN_VALUE_BOLD_SHIFT) { return { byte: ALERTS_OFFSET, shift: shift }; }
  throw new Error('kind ' + k + ' has no bold cell: the settings blob layout must change first');
}

/**
 * Health threshold in its wire unit: steps as-is; sleep hours -> minutes;
 * distance km -> 100 m units (mi -> 100 m when distanceUnits is imperial).
 * Clamped to uint16.
 * @param {number} kindIndex 4..6
 * @param {number} v entered threshold (display units)
 * @param {Object} settings Clay settings blob (distanceUnits)
 * @returns {number} 0..65535
 */
function healthWire(kindIndex, v, settings) {
  var n;
  if (kindIndex === 4) {
    n = Math.round(v);
  } else if (kindIndex === 5) {
    n = Math.round(v * 60);
  } else {
    n = (settings && settings.distanceUnits === 'imperial')
      ? Math.round(v * 16.0934) : Math.round(v * 10);
  }
  if (!isFinite(n) || n < 0) { return 0; }
  if (n > 0xFFFF) { return 0xFFFF; }
  return n;
}

/**
 * Build the CLAY_THRESHOLDS_UINT8 settings blob (layout: status_threshold.h).
 * Every kind's bold cell holds the one mode (thresholds.boldAll): BOLD_MODES.always while
 * every value prints bold, else BOLD_MODES.warn (bold at the warn or danger level alone).
 * Enable bits, colors, and health u16s are untouched by it.
 * Byte ALERTS_OFFSET carries the rain alert's look, whether it takes the place of the
 * slot on its side (rainAlert's look and replacesSlot, RAIN_REPLACE_BIT) and whether its
 * text prints bold (RAIN_BOLD_BIT, boldAll); which METRIC
 * alerts are active never rides here — the phone
 * bakes only the active ones into their own weather tuple (bakedAlerts, packAlerts). Byte
 * BATTERY_OFFSET carries the
 * On demand Battery item: its warn level (on-demand.js batteryLevel, on the
 * watch's step — hence env.fineBattery), its Look and its value's bold (BATTERY_BOLD_BIT,
 * boldAll). Bytes WARN_LOOK_OFFSET..
 * carry each paired kind's warn look (warnLookFor), whose default depends on the
 * watch's display — hence env.color. Bytes ON_DEMAND_OFFSET.. carry the On
 * demand cells: which side of which bar shows each item.
 * @param {Object} settings Clay settings blob
 * @param {{color: boolean, fineBattery: boolean}} [env] platform env (config-ui
 *     platform.js computeEnv); absent = a colour watch with 10 % battery steps
 *     that draws On demand
 * @returns {number[]} SETTINGS_BYTES-long array (49 bytes)
 */
function buildSettingsBlob(settings, env) {
  var blob = [];
  var i;
  var allBold = thresholds.boldAll(settings);
  var boldMode = allBold ? BOLD_MODES.always : BOLD_MODES.warn;
  var isColor = !env || env.color !== false;
  for (i = 0; i < SETTINGS_BYTES; i++) { blob.push(0); }
  for (var k = 0; k < KINDS.length; k++) {
    var cfg = kindConfig(settings, k, isColor);
    var cell = boldCell(k);
    blob[cell.byte] |= boldMode << cell.shift;
    // Bold-only kinds pack ONLY their bold cell: blob[0]'s 8 enable bits and
    // the color/health offsets belong to the paired kinds (0..7) alone.
    if (KINDS[k].boldOnly) { continue; }
    if (cfg.enabled) { blob[0] |= (1 << k); }
    blob[COLORS_OFFSET + 2 * k] = cfg.warnColor === null
      ? 0 : rainTier.rgbToGColor8(cfg.warnColor);   // 0x00 = no-outline sentinel
    blob[COLORS_OFFSET + 2 * k + 1] = rainTier.rgbToGColor8(cfg.dangerColor);
    blob[WARN_LOOK_OFFSET + (k >> 2)] |= WARN_LOOKS[cfg.warnLook] << (2 * (k & 3));
    if (k >= 4 && k <= 6) {   // the health trio only — UV (7) has no blob entry
      var off = HEALTH_OFFSET + 4 * (k - 4);
      var warn = cfg.enabled ? healthWire(k, cfg.warn, settings) : 0;
      var danger = cfg.enabled ? healthWire(k, cfg.danger, settings) : 0;
      blob[off] = warn & 0xFF;
      blob[off + 1] = (warn >> 8) & 0xFF;
      blob[off + 2] = danger & 0xFF;
      blob[off + 3] = (danger >> 8) & 0xFF;
    }
  }
  var rain = rainAlert(settings);
  // OR, not assign: the weather condition's and the Plugin value's bold cells already sit
  // in this byte.
  blob[ALERTS_OFFSET] |= RAIN_DISPLAY[rain.look] | (rain.replacesSlot ? RAIN_REPLACE_BIT : 0)
    | (allBold ? RAIN_BOLD_BIT : 0);
  blob[BATTERY_OFFSET] = onDemand.batteryLevel(settings, env)
    | (onDemand.batteryShowsValue(settings) ? BATTERY_VALUE_BIT : 0)
    | (allBold ? BATTERY_BOLD_BIT : 0);
  // The On demand cells: one byte per item in ITEMS order, 2 bits per bar at bits
  // 2 * bar (BLOB_BARS order) — 0 none, 1 left, 2 right (the SIDES index + 1). Effective
  // values only (sideOf), so a bar the modes remove and a watch without On demand are
  // zeros. Bars 4 to 6 have their own cells (buildExtraCells).
  var cells = cellBytes(settings, env, onDemand.BLOB_BARS);
  for (i = 0; i < cells.length; i++) { blob[ON_DEMAND_OFFSET + i] = cells[i]; }
  return blob;
}

/**
 * The On demand cells of some bars: one byte per item in ITEMS order, 2 bits per bar at
 * bits 2 * (its index in `bars`) — 0 none, 1 left, 2 right (the SIDES index + 1).
 * Effective values only (on-demand.js sideOf).
 * @param {Object} settings Clay settings blob
 * @param {?Object} env platform env
 * @param {Array<{bar: string}>} bars at most four on-demand.js BARS entries
 * @returns {number[]} ITEMS.length bytes
 */
function cellBytes(settings, env, bars) {
  var out = [];
  // onDemand.sideOf, with whether each bar exists asked once, at its first ticked item:
  // barExists compiles the screens.
  var exists = [];
  for (var i = 0; i < onDemand.ITEMS.length; i++) {
    var cell = 0;
    for (var b = 0; b < bars.length; b++) {
      var side = onDemand.tickedSide(settings, bars[b].bar, onDemand.ITEMS[i].code, env);
      if (side === null) { continue; }
      if (exists[b] === undefined) { exists[b] = onDemand.barExists(settings, bars[b].bar, env); }
      if (exists[b]) { cell |= (onDemand.SIDES.indexOf(side) + 1) << (2 * b); }
    }
    out.push(cell);
  }
  return out;
}

// Bit 6 of the Rain item's byte in CLAY_OD_EXTRA_UINT8: the rain alert's After a flick is
// Icon (status_threshold.h THRESH_OD_EXTRA_RAIN_FLICK_ICON_BIT), set only while its look is
// Text, the look in which it is a big alert (rainAlert's flick). The tuple goes to the Pebble Time 2 alone, the
// one watch a flick shrinks or dismisses an alert on (docs/adr/0012-big-alerts-answer-a-flick.md).
var OD_EXTRA_RAIN_FLICK_ICON_BIT = 0x40;
// Bit 6 of the Battery item's byte, the first: Double flick to dismiss is off (status_threshold.h
// THRESH_OD_EXTRA_NO_DISMISS_BIT; flickDismisses), so no flick dismisses a big alert. One switch
// for every big alert, so it sits in no alert's own byte. Clear, two flicks in a row dismiss them,
// as before the switch was there (docs/adr/0012-big-alerts-answer-a-flick.md, its amendment of
// 2026-12-06).
var OD_EXTRA_NO_DISMISS_BIT = 0x40;

/**
 * Build the CLAY_OD_EXTRA_UINT8 bytes (layout: status_threshold.h THRESH_OD_EXTRA_BYTES), which
 * carry more than the name says: bars 4 to 6's On demand cells, whose bits the blob's full cell
 * bytes have no room for — one byte per item, bar 4 at bits 0-1, bar 5 at 2-3, bar 6 at 4-5 —
 * and the big alerts' flick bits, in bit 6 of two bytes: the Rain item's, the rain alert's After
 * a flick (OD_EXTRA_RAIN_FLICK_ICON_BIT), and the Battery item's, Double flick to dismiss off
 * (OD_EXTRA_NO_DISMISS_BIT). Bit 6 of the other items' bytes and bit 7 of every byte 0. A bar
 * that is not made, or that no screen shows, is zeros (sideOf). The part goes only to a watch
 * with bars 4 to 6 and thresholds (clay-payload.js), so every watch whose big alerts answer a
 * flick has both (platform.js ALERT_FLICK_PLATFORMS; test/status-bars/domain/extra-bars.test.js).
 * @param {Object} settings Clay settings blob
 * @param {?Object} env platform env (config-ui platform.js computeEnv)
 * @returns {number[]} ITEMS.length bytes
 */
function buildExtraCells(settings, env) {
  var cells = cellBytes(settings, env, onDemand.EXTRA_BARS);
  if (rainAlert(settings).flick === 'icon') {
    cells[onDemand.itemIndex('rain')] |= OD_EXTRA_RAIN_FLICK_ICON_BIT;
  }
  if (!thresholds.flickDismisses(settings)) {
    cells[onDemand.itemIndex('battery')] |= OD_EXTRA_NO_DISMISS_BIT;
  }
  return cells;
}

// ── the weather levels (STATUS_LEVELS_UINT8) ─────────────────────────────────

// Pollen reaches the phone as one of the DWD index's bands (a string,
// weather/domain/pollen-days.js BANDS; the CAMS forecast's whole levels are every
// second one), NOT a 0-3 number — Number('2-3') is NaN. pollenToday maps a band to
// its numeric level (index i -> i/2) so half-bands compare on the same
// 0 / 0.5 / 1 / 1.5 / 2 / 2.5 / 3 scale the threshold is entered on.
var POLLEN_BANDS = require('../../weather/domain/pollen-days.js').BANDS;

/**
 * A pollen reading, a POLLEN_BANDS string, with its level (the band's
 * index / 2 — 7 bands -> 0, 0.5, 1, ... 3).
 * @param {*} raw POLLEN_TODAY or POLLEN_TOMORROW
 * @returns {?{band: string, level: number}} the band as the pollen slot prints
 *     it and the number thresholds compare; null when there is no reading or it
 *     is no known band
 */
function pollenBand(raw) {
  if (raw === null || typeof raw === 'undefined') { return null; }
  var idx = POLLEN_BANDS.indexOf(String(raw));
  return idx < 0 ? null : {band: POLLEN_BANDS[idx], level: idx / 2};
}

/**
 * Today's pollen reading (POLLEN_TODAY), see pollenBand.
 * @param {Object} payload weather payload (pre-transform)
 * @returns {?{band: string, level: number}}
 */
function pollenToday(payload) {
  return pollenBand(payload.POLLEN_TODAY);
}

/**
 * Tomorrow's pollen reading (POLLEN_TOMORROW, from the same request as
 * today's), see pollenBand. Only an alert that looks ahead reads it.
 * @param {Object} payload weather payload (pre-transform)
 * @returns {?{band: string, level: number}} null when the pollen source has no
 *     band for tomorrow (or no pollen was fetched)
 */
function pollenTomorrow(payload) {
  return pollenBand(payload.POLLEN_TOMORROW);
}

/**
 * The number the user SEES for a weather kind — thresholds compare against
 * the displayed value. The readers are SHARED with status-lines.js through
 * wire-units (dayMaxShown), so the two cannot round apart or disagree on which
 * peak is shown.
 *
 * The day-max kinds (UV, wind, gusts, AQI) judge the highest of TODAY's
 * numbers shown (todaysShown). An unmarked peak is never below now by
 * construction, so "2/8" is highlighted for the 8 (and "5/5", a peak still
 * running, for 5); tomorrow's marked peak never counts until it is today's, so
 * "8/»6" is judged on the 8 and a lone "»9" not at all (null). The alert icon
 * judges tomorrow on its own (bakedAlerts); the slot's highlight never does.
 * @param {string} code 'aqi' | 'pollen' | 'wind' | 'gust' | 'uv'
 * @param {Object} payload weather payload (pre-transform, trends present)
 * @param {Object} settings Clay settings blob (windUnits, <kind>SlotDisplay)
 * @returns {number|null} displayed number, or null when unavailable
 */
function displayValue(code, payload, settings) {
  if (wireUnits.isDayMaxKind(code)) {
    return todaysShown(wireUnits.dayMaxShown(code, payload, settings));
  }
  if (code === 'pollen') {
    var pollen = pollenToday(payload);
    return pollen ? pollen.level : null;
  }
  return null;
}

/**
 * The highest of today's numbers a day-max slot shows (displayValue's policy).
 * @param {?{now: ?number, peak: ?number, nextDay: boolean}} shown wire-units' pick
 * @returns {number|null} today's peak when shown, else the current reading
 *     (null when only tomorrow's peak is on screen, or no reading at all)
 */
function todaysShown(shown) {
  if (!shown) { return null; }
  return (shown.peak === null || shown.nextDay) ? shown.now : shown.peak;
}

// Bit position of a weather kind's 2-bit level in the packed levels value:
// the original four sit at bits 2k, UV (appended as kind 7) at bits 8-9.
function weatherLevelShift(k) {
  return k <= 3 ? 2 * k : 8;
}

// Bits 10-15 of the levels value: the On demand Moon phase item's moon for the day
// (moon-item.js shownMoon; on_demand.h od_moon_of): 0 for none, else 1 + its picture + 8 x its
// day (dayCode). In the levels word because a
// tuple of its own (8 B) would leave a full weather message on the 640 B watches under the
// 10 B headroom floor (test/repo/inbox-size.test.js).
var MOON_SHIFT = 10;

/**
 * @param {?{picture: number, mark: ?string}} [shown] moon-item.js shownMoon's moon; absent or
 *     null for none.
 * @returns {number} Its 6 bits of the levels value: 0..48.
 */
function moonBits(shown) {
  return shown ? 1 + shown.picture + 8 * dayCode(shown.mark) : 0;
}

/**
 * A weather kind's level for a number, against the kind's resolved pair (seeds
 * when blank) — toggle-agnostic: the level says how high the value is, the
 * highlight toggle only says whether the watch colours it. The slot levels
 * (packWeatherLevels, on the number the slot shows) and the weather alerts
 * (bakedAlerts, on the day's) both judge here.
 * @param {*} code A status item code.
 * @param {?number} value the number in the kind's display unit
 * @param {Object} settings Clay settings blob
 * @returns {?number} 0 normal / 1 warn / 2 danger; null without a number or for
 *     a code that is no weather kind
 */
function levelOf(code, value, settings) {
  var k = weatherKindOf(code);
  if (!k || value === null) { return null; }
  var pair = resolvedPair(k.key, settings);
  return computeLevel(value, pair.warn, pair.danger);
}

/**
 * Pack the weather-kind levels into the STATUS_LEVELS_UINT8 wire bytes, LE
 * (kinds 0..3 in byte 0 at bits 2k; UV in byte 1 at bits 0-1), and the Moon phase
 * item's moon into byte 1's bits 2-7 (MOON_SHIFT). Every weather
 * kind packs its level whether or not its highlight is on — only missing data
 * stays Normal. That is watch-safe: status_threshold_slot_level checks the
 * kind's blob[0] enable bit (Clay message) BEFORE it reads this level, so an
 * un-highlighted kind still renders plain. And it keeps the highlight toggle
 * off the weather message: flipping thresh<Kind>On changes only the Clay blob
 * (sent immediately), so it needs no re-bake and stays out of renderSignature.
 * @param {Object} payload weather payload (pre-transform)
 * @param {Object} settings Clay settings blob
 * @param {?{picture: number, mark: ?string}} [moon] moon-item.js shownMoon's moon; absent or
 *     null for none
 * @returns {number[]} two-element byte array (2 wire bytes)
 */
function packWeatherLevels(payload, settings, moon) {
  var packed = moonBits(moon) << MOON_SHIFT;
  for (var k = 0; k < KINDS.length; k++) {
    if (!isWeatherKind(KINDS[k])) { continue; }
    var code = KINDS[k].code;
    var level = levelOf(code, displayValue(code, payload, settings), settings);
    if (level === null) { continue; }
    packed |= level << weatherLevelShift(k);
  }
  return [packed & 0xFF, (packed >> 8) & 0xFF];
}

// ── the weather alerts' metric entries (ALERT_ENTRIES_UINT8) ─────────────────

/**
 * What a metric alert judges and prints: the day, not the slot. A day-max kind
 * judges the highest value left TODAY, the current hour included (wire-units'
 * dayMaxToday — independent of the kind's slot display mode, so a Now-mode slot
 * or no slot at all still gets the morning "UV reaches 8 today" alert; without
 * day peaks in the payload, as for WAQI's AQI, the current reading) and prints
 * it whole, as its slot prints the number (wind and gusts in the user's wind
 * unit). Pollen, a daily band, judges the band's level and prints the band
 * ('2-3'), as the pollen slot does.
 * @param {string} code An ALERT_KINDS code.
 * @param {Object} payload weather payload (pre-transform, trends present)
 * @param {Object} settings Clay settings blob (windUnits)
 * @returns {?{value: number, text: string}} the number in display units and its
 *     text without a unit (the icon carries it); null when unavailable
 */
function alertReading(code, payload, settings) {
  if (code === 'pollen') {
    var pollen = pollenToday(payload);
    return pollen ? {value: pollen.level, text: pollen.band} : null;
  }
  var v = wireUnits.dayMaxToday(code, payload, settings);
  return v === null ? null : {value: v, text: String(Math.round(v))};
}

/**
 * What a metric alert that looks ahead judges and prints for TOMORROW: a day-max
 * kind's peak (wire-units' dayMaxTomorrow — the slot's "»8" number, in the
 * user's wind unit), pollen tomorrow's band. Never the current reading, and
 * only a value above 0 — the slot never marks a "»0" either, and a warn of 0
 * must not raise an alert about a quiet tomorrow.
 * @param {string} code An ALERT_KINDS code.
 * @param {Object} payload weather payload (pre-transform)
 * @param {Object} settings Clay settings blob (windUnits)
 * @returns {?{value: number, text: string}} null when tomorrow is unknown (a
 *     forecast that stops short of its end, WAQI's current-only AQI, a pollen
 *     band not issued yet) or not above 0
 */
function alertTomorrowReading(code, payload, settings) {
  if (code === 'pollen') {
    var pollen = pollenTomorrow(payload);
    return (pollen && pollen.level > 0) ? {value: pollen.level, text: pollen.band} : null;
  }
  var v = wireUnits.dayMaxTomorrow(code, payload, settings);
  return v === null ? null : {value: v, text: String(Math.round(v))};
}

/**
 * Whether one switched-on alert is active, and for which day — THE rule:
 *  1. Today: the highest value left today (alertReading) at warn or higher makes
 *     a today entry. Today always wins, so warn today and danger tomorrow shows
 *     today's warn until today drops below warn.
 *  2. Tomorrow: only with Days 'tomorrow' and nothing left today at warn:
 *     tomorrow's peak (alertTomorrowReading), known and above 0, at warn or
 *     higher makes a tomorrow entry — its own value, at its own level, carrying
 *     the alert's mark.
 *  3. Otherwise the alert is not active.
 * Both days level on the kind's resolved pair (levelOf); the slot's Alert
 * highlighting switch plays no part.
 * @param {{code: string, days: string, mark: string}} alert an enabledAlerts entry
 * @param {Object} payload weather payload (pre-transform, trends present)
 * @param {Object} settings Clay settings blob
 * @returns {?{text: string, level: number, nextDay: boolean}} the entry's value
 *     text and level (1 warn / 2 danger); null when the alert is not active
 */
function alertPick(alert, payload, settings) {
  var today = alertReading(alert.code, payload, settings);
  var level = levelOf(alert.code, today ? today.value : null, settings);
  if (level !== null && level >= 1) {
    return {text: today.text, level: level, nextDay: false};
  }
  if (alert.days !== 'tomorrow') { return null; }
  var next = alertTomorrowReading(alert.code, payload, settings);
  level = levelOf(alert.code, next ? next.value : null, settings);
  if (level === null || level < 1) { return null; }
  return {text: next.text, level: level, nextDay: true};
}

// ALERT_ENTRIES_UINT8 (alert_set.h): one header byte per entry, then its value
// bytes; the whole tuple at most ALERT_ENTRIES_MAX_BYTES, what the watch accepts
// and its inbox budgets for (test/repo/inbox-size.test.js).
//   header  bit 7     ALERT_HEADER, on every header — and on no value byte, which
//                     is printable ASCII (< 0x80). So the value needs no length:
//                     it runs to the next header or the end of the tuple.
//           bits 0-2  the ThreshKind (AQI 0, pollen 1, wind 2, gust 3, UV 7)
//           bit 3     ALERT_DANGER: danger when set, warn when clear — an entry
//                     is only ever baked at one of the two (alertPick)
//           bits 4-6  the day (ALERT_DAY_SHIFT): 0 today's value; else
//                     tomorrow's, as its mark's code — ALERT_NEXT_DAY_MARKS index
//                     + 1 (1 », 2 >, 3 +, 4 * after the value, 5 unmarked;
//                     6 and 7 unused). The watch draws the mark itself, so no
//                     non-ASCII byte rides.
//   value   0..ALERT_LEN_MAX printable ASCII bytes — the number printed after
//           the icon; none unless the kind's Look is 'value'
// A tomorrow entry costs no more than a today one, so all five alerts with their
// widest realistic values — UV "11", wind and gusts "255" (the byte clamp), AQI
// "500", pollen "2-3" — are 19 B on either day and nothing is dropped.
// test/alerts/domain/alert-entries-contract.test.js pins these to the C header.
var ALERT_HEADER = 0x80;
var ALERT_DANGER = 0x08;
var ALERT_DAY_SHIFT = 4;
var ALERT_LEN_MAX = 7;
var ALERT_ENTRIES_MAX_BYTES = 20;

/**
 * A day's code, as an alert entry's header and the levels word's moon carry it: 0 for today's,
 * else tomorrow's mark's code, the ALERT_NEXT_DAY_MARKS index + 1 (alert_set.h
 * STATUS_ALERT_MARK_*).
 * @param {?string} mark Tomorrow's ALERT_NEXT_DAY_MARKS key, anything else coding as the
 *     default; null for today's.
 * @returns {number} 0..ALERT_NEXT_DAY_MARKS.length
 */
function dayCode(mark) {
  var idx;
  if (mark === null) { return 0; }
  idx = ALERT_NEXT_DAY_MARKS.indexOf(mark);
  return 1 + (idx < 0 ? ALERT_NEXT_DAY_MARKS.indexOf(ALERT_NEXT_DAY_MARK_DEFAULT) : idx);
}

/**
 * The header byte of one entry.
 * @param {number} kind the entry's ThreshKind (its KINDS index)
 * @param {number} level 1 warn / 2 danger
 * @param {?string} mark tomorrow's ALERT_NEXT_DAY_MARKS key (alertNextDayMark —
 *     anything else codes as the default); null for today's entry
 * @returns {number} the byte
 */
function alertHeader(kind, level, mark) {
  return ALERT_HEADER | kind | (level >= 2 ? ALERT_DANGER : 0) | (dayCode(mark) << ALERT_DAY_SHIFT);
}

/**
 * The weather alerts' metric entries the bake sends (ALERT_ENTRIES_UINT8,
 * packAlerts): one per ACTIVE metric alert — placed on any bar (enabledAlerts, read
 * with a watch that draws On demand: the tuple only rides to one) and active today
 * or, with Days 'tomorrow', tomorrow (alertPick) — in ALERT_KINDS order: gust, UV,
 * AQI, pollen, wind. A tomorrow entry carries the alert's mark
 * (alert<Key>NextDayMark). The value text is there only when the kind's Look is
 * 'value' (alert<Key>Display) and it is printable ASCII of at most ALERT_LEN_MAX
 * bytes. Entries that would push the bytes past ALERT_ENTRIES_MAX_BYTES are dropped
 * from the TAIL (wind first) — the rule the watch applies to its pixels. The slots
 * read the same list (status-lines.js): a slot merges only an entry that rides.
 * @param {Object} payload weather payload (pre-transform, trends present)
 * @param {Object} settings Clay settings blob
 * @param {?Object} [env] platform env: an alert placed on a bar 4 to 6 alone counts only on
 *     a watch that has them (on-demand.js barExists); omitted = capable
 * @returns {Array<{code: string, kindId: number, level: number, nextDay: boolean,
 *     mark: string, text: string}>} the entries in wire order, [] when nothing is
 *     alerting
 */
function bakedAlerts(payload, settings, env) {
  var out = [];
  if (!payload || !settings) { return out; }
  var alerts = thresholds.enabledAlerts(settings, env);
  var bytes = 0;
  for (var i = 0; i < alerts.length; i++) {
    var a = alerts[i];
    var pick = alertPick(a, payload, settings);
    if (!pick) { continue; }
    var text = a.showValue ? pick.text : '';
    if (text.length > ALERT_LEN_MAX || !/^[\x20-\x7E]*$/.test(text)) { text = ''; }
    // Tail-drop: a prefix of the fixed order, never a later entry that happens
    // to be shorter — the watch fits the row by the same rule.
    bytes += 1 + text.length;
    if (bytes > ALERT_ENTRIES_MAX_BYTES) { break; }
    out.push({code: a.code, kindId: a.kindId, level: pick.level, nextDay: pick.nextDay,
      mark: a.mark, text: text});
  }
  return out;
}

/**
 * Pack the entries bakedAlerts picked into the ALERT_ENTRIES_UINT8 bytes: a header
 * per entry, then its value text.
 * @param {Array<{kindId: number, level: number, nextDay: boolean, mark: string,
 *     text: string}>} entries bakedAlerts' list
 * @returns {number[]} the entry bytes, [] when nothing is alerting
 */
function packAlerts(entries) {
  var out = [];
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    out.push(alertHeader(e.kindId, e.level, e.nextDay ? e.mark : null));
    for (var c = 0; c < e.text.length; c++) { out.push(e.text.charCodeAt(c)); }
  }
  return out;
}

module.exports = {
  SETTINGS_BYTES: SETTINGS_BYTES,
  COLORS_OFFSET: COLORS_OFFSET,
  HEALTH_OFFSET: HEALTH_OFFSET,
  BOLD_OFFSET: BOLD_OFFSET,
  BOLD_AREA_KINDS: BOLD_AREA_KINDS,
  boldCell: boldCell,
  ALERTS_OFFSET: ALERTS_OFFSET,
  CONDITION_BOLD_SHIFT: CONDITION_BOLD_SHIFT,
  PLUGIN_VALUE_BOLD_SHIFT: PLUGIN_VALUE_BOLD_SHIFT,
  RAIN_REPLACE_BIT: RAIN_REPLACE_BIT,
  RAIN_BOLD_BIT: RAIN_BOLD_BIT,
  BATTERY_OFFSET: BATTERY_OFFSET,
  BATTERY_VALUE_BIT: BATTERY_VALUE_BIT,
  BATTERY_BOLD_BIT: BATTERY_BOLD_BIT,
  WARN_LOOK_OFFSET: WARN_LOOK_OFFSET,
  ON_DEMAND_OFFSET: ON_DEMAND_OFFSET,
  buildSettingsBlob: buildSettingsBlob,
  buildExtraCells: buildExtraCells,
  OD_EXTRA_RAIN_FLICK_ICON_BIT: OD_EXTRA_RAIN_FLICK_ICON_BIT,
  OD_EXTRA_NO_DISMISS_BIT: OD_EXTRA_NO_DISMISS_BIT,
  MOON_SHIFT: MOON_SHIFT,
  packWeatherLevels: packWeatherLevels,
  ALERT_HEADER: ALERT_HEADER,
  ALERT_DANGER: ALERT_DANGER,
  ALERT_DAY_SHIFT: ALERT_DAY_SHIFT,
  ALERT_LEN_MAX: ALERT_LEN_MAX,
  ALERT_ENTRIES_MAX_BYTES: ALERT_ENTRIES_MAX_BYTES,
  bakedAlerts: bakedAlerts,
  packAlerts: packAlerts
};
