const test = require('node:test');
const { bakeEnv } = require('../../src/pkjs/status-bars/domain/status-lines.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// The time every bake in this file runs at, where the test does not care which it is.
const NOW = new Date(2026, 5, 15, 12, 0, 0);

// holiday-mask → nager-source touches localStorage; install the mock before
// any watch module loads (see change-detector.test.js for the pattern).
global.localStorage = {
  getItem: function(k) { return null; },
  setItem: function(k, v) {},
  removeItem: function(k) {}
};

const { toRenderPayload } = require('../../src/pkjs/weather/application/render-payload');
const { buildClayPayload } = require('../../src/pkjs/settings/domain/clay-payload');
const { WEATHER_CATEGORIES } = require('../../src/pkjs/wire/adapter/outbox');
const forecastSpan = require('../../src/pkjs/weather/domain/forecast-span');
const platformLib = require('../../src/pkjs/config-ui/lib/platform');
const radarWire = require('../../src/pkjs/weather/domain/radar/radar-wire');

// Regression guard for the AppMessage inbox size.
//
// All changed payload categories ride in ONE sendAppMessage (the channel is
// half-duplex — see outbox.js), so the watch's inbox must hold the heaviest
// bundle the phone can emit in a single fetch. The worst realistic case is the
// DWD provider with all four metric lines active: four forecast-hour trends + rain
// bars + radar — so forecast + status + sun + radar all bundle together. (The
// lines' colours and styles are settings-derived and ride the Clay message.)
// Every forecast trend carries the most hours that watch is ever sent
// (forecast-span.js maxHours: 68 on emery for its long span, 24 everywhere else),
// so each platform's bundle is sized against its own inbox.
//
// This guard caught the gust-third-line overflow: the inbox was sized for
// bundled forecast+radar before the 24-byte gust series existed, so DWD+wind
// silently overflowed (APP_MSG_BUFFER_OVERFLOW → "Message dropped!").

/**
 * The forecast hours a platform's heaviest bundle carries (NUM_ENTRIES).
 * @param {string} [platform] Watch platform; emery by default.
 * @returns {number} 68 on the emery class (emery and gabbro), 24 everywhere else.
 */
function forecastEntries(platform) {
  return forecastSpan.maxHours(platformLib.computeEnv({ platform: platform || 'emery' }));
}
// The radar's slots: 24 five-minute frames on every platform, whatever the forecast span.
const RADAR_SLOTS = radarWire.NUM_BARS;

/**
 * The inbox size a platform's watch actually opens, read from the C source:
 * aplite keeps its own (tiny-heap) value in the PBL_PLATFORM_APLITE arm, emery its
 * own (the forecast span's long bundle) in the PBL_PLATFORM_EMERY arm, which gabbro opens too
 * (wscript builds it with the macro), every other platform opens the #else arm's. The three
 * arms must stay in that order.
 * @param {string} [platform] Watch platform; emery by default.
 * @returns {number} inbox_size in bytes.
 */
function readInboxSize(platform) {
  const src = fs.readFileSync(
    path.join(__dirname, '..', '../src/c/appendix/app_message.c'), 'utf8');
  const arm = '[\\s\\S]*?const\\s+int\\s+inbox_size\\s*=\\s*(\\d+)\\s*;';
  const m = src.match(new RegExp('#if defined\\(PBL_PLATFORM_APLITE\\)' + arm
    + '\\s*#elif defined\\(PBL_PLATFORM_EMERY\\)' + arm + '\\s*#else' + arm + '\\s*#endif'));
  assert.ok(m, 'could not find the aplite / emery / other inbox_size arms in app_message.c');
  const p = platform || 'emery';
  return parseInt(p === 'aplite' ? m[1] : (platformLib.isEmeryClass(p) ? m[2] : m[3]), 10);
}

/**
 * Wire size of a single tuple's value, mirroring how PebbleKit JS packs it.
 * Conservative on purpose (an inbox guard should over- not under-estimate).
 * @param {*} v Tuple value.
 * @returns {number} Byte length of the packed value.
 */
function valueBytes(v) {
  if (Array.isArray(v)) { return v.length; }          // byte arrays: 1 byte/elem
  if (typeof v === 'string') { return Buffer.byteLength(v) + 1; } // + NUL
  if (typeof v === 'boolean') { return 4; }           // packed as int
  if (typeof v === 'number') { return 4; }            // int32
  throw new Error('unexpected tuple value type: ' + typeof v);
}

/**
 * Pebble dictionary wire size: 1 count byte + per tuple a 7-byte header
 * (4-byte key + 1-byte type + 2-byte length) plus the value bytes.
 * @param {Object} payload AppMessage key→value map.
 * @returns {number} Total dictionary byte size.
 */
function dictSize(payload) {
  return Object.keys(payload).reduce(function(sum, key) {
    return sum + 7 + valueBytes(payload[key]);
  }, 1);
}

/**
 * Project a full transformed payload through the weather outbox categories.
 * This mirrors the first send, where every present category has changed.
 * @param {Object} payload Full transformed weather payload.
 * @returns {Object} AppMessage payload after outbox category filtering.
 */
function buildWeatherOutboxPayload(payload) {
  const outgoing = {};
  WEATHER_CATEGORIES.forEach(function(category) {
    category.keys.forEach(function(key) {
      if (Object.prototype.hasOwnProperty.call(payload, key)) {
        outgoing[key] = payload[key];
      }
    });
  });
  return outgoing;
}

// The weather alerts' entry tuple cap (status-wire.js and alert_set.h
// ALERT_ENTRIES_MAX_BYTES): the bundle budgets the tuple at it.
const ALERT_ENTRIES_CAP = require('../../src/pkjs/alerts/domain/status-wire').ALERT_ENTRIES_MAX_BYTES;

// Emery's graph styles at their heaviest on the weather message: three screens, each on a style
// of its own, drawing six series between them. The first style's four lines take their rows,
// style 2 adds the rain chance as a stripe (a fifth series: the spare row,
// SPARE_LINE_TREND_UINT8) and style 3 cloud cover (a sixth, which no row is left for: dropped,
// never sent). graph-styles.js assign. Styles 2 and 3 are days graphs (ADR 0014: 5 days and 3
// days), which count as no hourly length, so the hourly series is the first style's long span,
// and between them they read every row and the rain bars: the days series' seven trends at 41
// steps. The first screen shows Daily summary under its graph, five days (ADR 0015).
const HEAVIEST_GRAPHS = {
  layoutPreset: 'custom', radarMode: 'graph', viewCount: '3',
  viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1', viewDaily0: 'under',
  viewTop1: 'none', viewBody1: 'forecast', viewStyle1: '2',
  viewTop2: 'none', viewBody2: 'forecast', viewStyle2: '3',
  forecastHours: '48',
  graphStyles: JSON.stringify({ names: ['', '', ''], styles: [null,
    { secondaryLine: 'gust', thirdLine: 'wind', fourthLine: 'precip_prob', fourthLineStyle: 'stripeTop',
      fifthLine: 'uv', barSource: 'off', forecastHours: '120' },
    { secondaryLine: 'precip_prob', thirdLine: 'cloud', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
      forecastHours: '72' }] }),
};

/**
 * The days' inputs a fetch with the days hands render-payload (forecast-model.js addDaysInput),
 * the hours from NOW's through the sixth day's 03:00 and five days with their high, low and
 * condition.
 * @returns {Object} DAYS_INPUT
 */
function heaviestDaysInput() {
  const hourlyWindow = require('../../src/pkjs/weather/domain/hourly-window.js');
  const now = NOW.getTime() / 1000;
  const start = Math.floor(now / 3600) * 3600;
  const n = hourlyWindow.fetchHours({ forecastHours: 68, days: true }, now);
  const fill = (v) => new Array(n).fill(v);
  return {
    startEpoch: start,
    series: { tempTrend: fill(60), precipTrend: fill(1), rainTrend: fill(5), windTrend: fill(60), gustTrend: fill(90),
      uvTrend: fill(8), cloudTrend: fill(80), pressureTrend: fill(1013), feelsTrend: [], dewTrend: [], aqiTrend: [] },
    earlierTemps: null,
    days: [0, 1, 2, 3, 4].map((d) => ({ start: hourlyWindow.localDayStart(start, now, d), high: 90, low: -10,
      condition: 'thunder' }))
  };
}

// Emery's bars 4 to 6 at their heaviest: all three made (the New status bar button), every slot a
// full city like the other bars' below, and HEAVIEST_GRAPHS' three screens showing all six
// bars between them: the bake sends only the lines of bars a screen shows
// (status-line-catalog.js bakedLines). On another watch the rows mean nothing (no custom
// layout there) and bars 4 to 6 do not exist.
const HEAVIEST_EXTRA_BARS = {
  viewUpper0: 'weather', viewLower0: 'radar', viewUpper1: 'health', viewLower1: 'bar4',
  viewUpper2: 'bar5', viewLower2: 'bar6'
};
['statusBar4', 'statusBar5', 'statusBar6'].forEach(function(prefix) {
  HEAVIEST_EXTRA_BARS[prefix + 'Made'] = true;
  ['Left', 'Mid', 'Right'].forEach(function(slot) { HEAVIEST_EXTRA_BARS[prefix + slot] = 'city'; });
});

/**
 * Build the heaviest single AppMessage the phone can emit (DWD + wind).
 * @param {string} [platform] Watch platform; emery by default. aplite's bundle drops the
 *   lines it cannot draw (FOURTH/FIFTH), and emery's carries 68 forecast hours, its graph
 *   styles' spare row (HEAVIEST_GRAPHS) and bars 4 to 6's lines (HEAVIEST_EXTRA_BARS), so each
 *   is sized against its own inbox.
 * @param {Object} [over] Settings laid over the heaviest ones.
 * @returns {Object} The outgoing AppMessage payload.
 */
function buildHeaviestBundle(platform, over) {
  const N = forecastEntries(platform);
  const range = Array.from({ length: N }, function(_, i) { return i; });
  const radarRange = Array.from({ length: RADAR_SLOTS }, function(_, i) { return i; });

  // Base forecast payload as provider.getPayload emits it (pre-series): raw
  // whole-degree temps; toRenderPayload (applyForecastSeries) encodes them to the N wire bytes.
  const payload = {
    TEMP_RAW_TREND: range.map(function() { return 25; }), // -> N TEMP_TREND_UINT8 bytes
    TEMP_MIN: -10,
    TEMP_MAX: 35,
    PRECIP_TREND_UINT8: range.map(function() { return 100; }),
    RAIN_TREND_UINT8: range.map(function() { return 50; }),
    WIND_TREND_UINT8: range.map(function() { return 60; }),
    GUST_TREND_UINT8: range.map(function() { return 90; }), // non-zero → gust line ON
    UV_TREND_UINT8: range.map(function() { return 80; }),   // non-zero → uv fourth line ON
    FORECAST_START: 1700000000,
    NUM_ENTRIES: N,
    CURRENT_TEMP: 20,
    // A long real-world city name (UTF-8), so the guard keeps headroom for them.
    CITY: 'Mönchengladbach-Ost',
    // start-type byte + two int32 epoch timestamps (handle_sun_events reads two).
    SUN_EVENTS: [0].concat(
      Array.prototype.slice.call(new Uint8Array(new Int32Array([1700000000, 1700040000]).buffer))),
  };

  // PKJS resolves the render-ready series; worst case = secondary line + a
  // distinct third, fourth and fifth line (four N-byte trends) + rain bars, on a
  // platform that carries the extra lines (aplite's bundle omits the FOURTH and
  // FIFTH keys entirely).
  // The weather alerts' entries at their heaviest: every metric alert placed on a bar,
  // every one printing its value, and every one alerting (UV 8, wind 60, gusts 90,
  // AQI 152, pollen 2-3 — at or past each seed pair). The AQI and pollen readings are
  // transient bake inputs.
  const alertSettings = require('../helpers/on-demand.js').placedOnly(['gust', 'uv', 'aqi', 'pollen', 'wind'], {
    provider: 'dwd',
    alertUvDisplay: 'value', alertWindDisplay: 'value', alertGustDisplay: 'value',
    alertAqiDisplay: 'value', alertPollenDisplay: 'value'
  });
  payload.AQI_TREND = range.map(function() { return 152; });
  payload.POLLEN_TODAY = '2-3';
  // The days (the emery class): a fetch with the days carries their inputs (forecast-model.js addDaysInput).
  if (platformLib.isEmeryClass(platform || 'emery')) { payload.DAYS_INPUT = heaviestDaysInput(); }
  toRenderPayload(payload, Object.assign({
    secondaryLine: 'wind', thirdLine: 'gust', fourthLine: 'uv', fifthLine: 'precip_prob',
    secondaryLineFill: false, barSource: 'rain', windScale: 'high',
    temperatureUnits: 'c', axisTimeFormat: '12h', timeShowAmPm: true,
    healthMode: 'all', radarProvider: 'rainbow',
    // Heaviest realistic selections: 'city' truncates payload.CITY to each
    // slot's text cap, so every edge slot packs its full 8-byte EDGE_TEXT_MAX
    // (wind/gust top out around 7 bytes -- "255km/h" -- and would under-model
    // the true worst case) and every mid slot packs its full 19-byte
    // MID_TEXT_MAX off the long real-world city name above. statusTopMid
    // became selectable in the top-strip polish, so the top line's mid also
    // models a full 19-byte city. The weather condition's middle packs a byte
    // more (its 20-byte COND_TEXT_MAX), and a side slot's condition up to the
    // line's cap: the line-cap test below holds every line at 48 B.
    statusForecastLeft: 'city', statusForecastRight: 'city',
    statusRadarLeft: 'city', statusRadarMid: 'city', statusRadarRight: 'city',
    statusTopLeft: 'city', statusTopMid: 'city', statusTopRight: 'city',
    statusHealthLeft: 'city', statusHealthMid: 'city', statusHealthRight: 'city'
  }, alertSettings, platformLib.isEmeryClass(platform || 'emery') ? HEAVIEST_GRAPHS : {},
  platformLib.isEmeryClass(platform || 'emery') ? HEAVIEST_EXTRA_BARS : {}, over || {}),
  { platform: platform || 'emery' }, NOW);

  // The entry tuple (off aplite: the bake skips it there, like the levels). The
  // realistic heaviest bake — all five with values — stays under the cap; the
  // bundle budgets the tuple AT the cap, the most the watch accepts, so a wider
  // value (a 3-digit wind in mph, a 2-digit UV) can never tip the inbox.
  if (Object.prototype.hasOwnProperty.call(payload, 'ALERT_ENTRIES_UINT8')) {
    assert.ok(payload.ALERT_ENTRIES_UINT8.length > 0 &&
      payload.ALERT_ENTRIES_UINT8.length <= ALERT_ENTRIES_CAP, 'the real bake stays under the cap');
    payload.ALERT_ENTRIES_UINT8 = new Array(ALERT_ENTRIES_CAP).fill(0);
  }

  // Radar (DWD supplies it) — two 24-slot trends + a start epoch. The radar keeps its
  // 24 frames on every forecast span.
  payload.RAIN_RADAR_TREND_UINT8 = radarRange.map(function() { return 7; });
  payload.RAIN_RADAR_TREND_AREA_UINT8 = radarRange.map(function() { return 7; });
  payload.RAIN_RADAR_START = 1700000000;
  // The radar's sky rows (radar-sky.js packSky: 5 B header + 10 cloud + 10 sun +
  // 2 B lightning mask: the window's nine quarter hours and the one that carries the
  // sky to the next half-hour request). Never sent to aplite: index.js skips the whole
  // radar step there (no WW_RAIN_RADAR).
  if ((platform || 'emery') !== 'aplite') {
    const radarSky = require('../../src/pkjs/weather/domain/radar/radar-sky.js');
    payload.RADAR_SKY_UINT8 = radarSky.packSky({
      start: 1700000000, clouds: Array(radarSky.NUM_SLOTS).fill(250), suns: Array(radarSky.NUM_SLOTS).fill(250),
      bolts: Array(radarSky.NUM_SLOTS).fill(true)
    });
  }

  // Sleep state rides in the same bundle.
  payload.IS_SLEEPING = false;

  // The transformed payload has baked all four packed lines and removed the
  // legacy temp/city transients before the outbox projects transmitted keys.
  return buildWeatherOutboxPayload(payload);
}

// A cleared notice can ride the weather message as an empty string; a real
// notice never coexists with a full bundle (it's a failure-time signal), but
// model the conservative "full bundle + cleared notice" combination against the
// hard inbox ceiling so the NOTICE_TEXT key is proven to still fit.
function buildHeaviestBundleWithNotice(platform) {
  const bundle = buildHeaviestBundle(platform);
  bundle.NOTICE_TEXT = '';
  return bundle;
}

// Every platform's heaviest bundle, recorded exactly (bytes), against that platform's inbox:
// the one place the sizes are asserted. Update a figure here when its wire contract changes
// (the git log of this file holds how each grew). aplite's is basalt's less both extra line
// trends (2 × 31 B), the STATUS_LEVELS_UINT8 threshold tuple aplite compiles out, the alert
// entries, the radar sky rows and the Radar and Health bars' lines (2 × 51 B), which aplite
// cannot draw; emery's carries its long span's 68 hours, the graph styles' spare row, bars
// 4 to 6's lines, the days series and Daily summary (below), and gabbro's is the same.
const WEATHER_BUNDLES = { emery: 1429, gabbro: 1429, basalt: 605, diorite: 605, flint: 605, aplite: 371 };
const INBOXES = { emery: 1536, gabbro: 1536, basalt: 640, diorite: 640, flint: 640, aplite: 536 };
// One of bars 4 to 6's lines with a full city in every slot, as the other bars' lines carry
// it: a 7 B tuple header and three slots' packed bytes (status-lines.js).
const EXTRA_LINE_BYTES = 51;
// The days series' and Daily summary's largest tuples, each with its 7 B header, and the days
// series' bytes past an empty tuple's.
const DAYS_SERIES_BYTES = 7 + 11 + 7 * 41;
const DAILY_SUMMARY_BYTES = 7 + 5 + 3 * 5;
const DAYS_SERIES_LONGEST = DAYS_SERIES_BYTES - 7;

test('heaviest bundled payload (DWD + wind) fits the watch inbox, per platform', function() {
  Object.keys(WEATHER_BUNDLES).forEach(function(platform) {
    const inbox = readInboxSize(platform);
    const size = dictSize(buildHeaviestBundleWithNotice(platform));
    assert.ok(
      size <= inbox,
      platform + ': bundled DWD+wind payload is ' + size + ' B but inbox_size is only ' + inbox +
      ' B — the message would be dropped (APP_MSG_BUFFER_OVERFLOW). Bump inbox_size.');
  });
});

// Graph styles (emery, 3.0.0): the shown styles' series share the weather message's five metric
// rows (graph-styles.js assign). A fifth series rides the spare row's trend, one more 68-hour
// tuple (75 B); a sixth is dropped, never sent. One graph, or a union of four, sends no spare.
test('graph styles: a fifth series rides the spare row, a sixth is never sent', () => {
  const styled = buildHeaviestBundle('emery');
  assert.equal(dictSize(styled), WEATHER_BUNDLES.emery);
  ['SECONDARY_LINE_TREND_UINT8', 'THIRD_LINE_TREND_UINT8', 'FOURTH_LINE_TREND_UINT8',
    'FIFTH_LINE_TREND_UINT8', 'SPARE_LINE_TREND_UINT8', 'BAR_TREND_UINT8'].forEach((key) =>
    assert.equal(styled[key].length, forecastEntries('emery'), key));
  const plain = buildHeaviestBundle('emery', { viewStyle1: '1', viewStyle2: '1' });
  assert.equal(Object.prototype.hasOwnProperty.call(plain, 'SPARE_LINE_TREND_UINT8'), false,
    'every screen on the first graph: no spare');
  // Every screen on the first graph: no days graph either, so the days series is its empty tuple.
  assert.deepEqual(plain.DAYS_SERIES_UINT8, []);
  assert.equal(dictSize(plain), WEATHER_BUNDLES.emery - (7 + forecastEntries('emery')) - DAYS_SERIES_LONGEST,
    'the spare\'s 75 B and the days\' 298 B');
});

// Bars 4 to 6 (emery, 3.0.0): the line of each one a screen shows rides the status category
// like the other four, a whole line apiece at its heaviest; a bar that is not made, or on no
// screen, sends none, and no other watch is ever sent one. The inbox grew 1024 -> 1280 B for
// them.
test('bars 4 to 6: a shown bar\'s line rides the status category, one on no screen sends none', () => {
  const EXTRA = ['STATUS_LINE_5_UINT8', 'STATUS_LINE_6_UINT8', 'STATUS_LINE_7_UINT8'];
  const made = buildHeaviestBundle('emery');
  EXTRA.forEach((key) => assert.equal(dictSize({ [key]: made[key] }) - 1, EXTRA_LINE_BYTES, key));
  const one = buildHeaviestBundle('emery', { statusBar5Made: false, statusBar6Made: false });
  assert.deepEqual(EXTRA.filter((key) => key in one), ['STATUS_LINE_5_UINT8'], 'bar 4 alone is made');
  assert.equal(dictSize(one), WEATHER_BUNDLES.emery - 2 * EXTRA_LINE_BYTES);
  const offScreen = buildHeaviestBundle('emery', { viewUpper2: 'off', viewLower2: 'off' });
  assert.deepEqual(EXTRA.filter((key) => key in offScreen), ['STATUS_LINE_5_UINT8'],
    'bars 5 and 6 are made but on no screen');
  assert.equal(dictSize(offScreen), WEATHER_BUNDLES.emery - 2 * EXTRA_LINE_BYTES);
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((platform) => {
    const bundle = buildHeaviestBundle(platform, HEAVIEST_EXTRA_BARS);
    assert.deepEqual(EXTRA.filter((key) => key in bundle), [], platform + ' has no bars 4 to 6');
  });
});

// A side slot's weather condition takes the middle's room while its line still fits the line's
// 48 bytes (status-line-catalog.js widenEdges; the owner's, 2026-11-14), so a line can grow
// past the heaviest bundle's (City in every slot: 44 B) up to that cap; and the condition's
// middle slot carries a byte more than City's, its 20 bytes (status_line.h STATUS_TEXT_COND_MAX).
// Every line at the cap still fits every inbox with the 10 B headroom floor (the tightest: 629 B
// of 640 B on basalt, diorite and flint). aplite never widens: its edges keep their 8 bytes, and
// its condition is one form of at most 8 bytes in every slot.
test('every status line at its 48-byte cap still fits the inbox, with the headroom floor', () => {
  const LINE_MAX = require('../../src/pkjs/status-bars/domain/status-line-catalog.js').CAPS.LINE_MAX;
  Object.keys(WEATHER_BUNDLES).forEach(function(platform) {
    const bundle = buildHeaviestBundleWithNotice(platform);
    const keys = Object.keys(bundle).filter((k) => /^STATUS_LINE_\d_UINT8$/.test(k));
    assert.ok(keys.length > 0, platform + ': premise, the bundle carries status lines');
    keys.forEach((k) => assert.ok(bundle[k].length <= LINE_MAX, platform + ' ' + k + ' within the cap'));
    const grown = dictSize(bundle) + keys.reduce((sum, k) => sum + LINE_MAX - bundle[k].length, 0);
    const headroom = readInboxSize(platform) - grown;
    assert.ok(headroom >= 10, platform + ': ' + grown + ' B with every line at the cap, headroom '
      + headroom + ' B is below the 10 B floor');
  });
  // The heaviest bakes of a line with the condition: a side slot's whole name beside a full middle
  // reaches the cap (23 + 22 + 3 B), and the condition's own middle between two full edges takes
  // 45 B (11 + 23 + 11). Both side slots' names beside an empty middle would take 49 B: the left
  // one takes its name, the right its short form (35 B).
  const lines = require('../../src/pkjs/status-bars/domain/status-lines.js');
  const catalog = require('../../src/pkjs/status-bars/domain/status-line-catalog.js');
  const pack = (left, mid, right) => lines.packLine(catalog.lineById('forecast'),
    { CURRENT_CONDITION: 'partly', CITY: 'Mönchengladbach-Ost' },
    { statusForecastLeft: left, statusForecastMid: mid, statusForecastRight: right },
    { platform: 'basalt', color: true }, null, bakeEnv(NOW));
  assert.equal(pack('condition', 'city', 'empty').length, 48);
  assert.equal(pack('city', 'condition', 'city').length, 45);
  assert.equal(pack('condition', 'empty', 'condition').length, 35);
});

test('aplite keeps its 536 B inbox and a bundle without the extra metric lines', () => {
  assert.equal(readInboxSize('aplite'), 536, 'aplite\'s inbox comes out of its tiny heap — do not grow it');
  // aplite draws neither extra metric line, nor the Radar or Health bar, and has no On demand
  // (WW_ON_DEMAND) and no handler for the weather alerts' entries. Its size is
  // WEATHER_BUNDLES.aplite's.
  const bundle = buildHeaviestBundle('aplite');
  ['FOURTH_LINE_TREND_UINT8', 'FIFTH_LINE_TREND_UINT8', 'ALERT_ENTRIES_UINT8',
    'STATUS_LINE_2_UINT8', 'STATUS_LINE_4_UINT8'].forEach(function(key) {
    assert.equal(Object.prototype.hasOwnProperty.call(bundle, key), false, 'aplite never receives ' + key);
  });
});

test('each platform\'s heaviest weather bundle and inbox, recorded', () => {
  Object.keys(WEATHER_BUNDLES).forEach((platform) => {
    const bundle = buildHeaviestBundle(platform);
    const size = dictSize(bundle);
    const inbox = readInboxSize(platform);
    console.log(`heaviest ${platform} weather bundle: ${size} B of ${inbox} B (headroom ${inbox - size})`);
    assert.equal(inbox, INBOXES[platform], platform + ' inbox_size');
    assert.equal(size, WEATHER_BUNDLES[platform], platform + ': update the recorded bundle size');
    assert.ok(inbox - size >= 10, `${platform}: headroom ${inbox - size} B is below the 10 B floor`);
    const hours = forecastEntries(platform);
    assert.equal(bundle.NUM_ENTRIES, hours, platform + ' NUM_ENTRIES');
    assert.equal(bundle.TEMP_TREND_UINT8.length, hours, platform + ' forecast hours');
    assert.equal(bundle.RAIN_RADAR_TREND_UINT8.length, RADAR_SLOTS, platform + ': the radar keeps 24 slots');
  });
  // emery's long span: six forecast trends (the temperature, four metric lines, the rain
  // bars) grow by one byte an hour, 68 - 24 each, over the 24 h bundle, the graph styles'
  // spare row adds a seventh trend, a whole 68-hour tuple (7 B header + 68 B), and bars 4 to
  // 6 three status lines; the days series (ADR 0014) and Daily summary (ADR 0015) a tuple each.
  assert.equal(WEATHER_BUNDLES.emery, WEATHER_BUNDLES.basalt + 6 * (68 - 24) + 7 + 68 + 3 * EXTRA_LINE_BYTES
    + DAYS_SERIES_BYTES + DAILY_SUMMARY_BYTES);
  // With a cleared notice riding along (the inbox ceiling test above): +8 B.
  assert.equal(dictSize(buildHeaviestBundleWithNotice('emery')), 1437);
  assert.ok(INBOXES.emery - 1437 >= 10, 'the cleared-notice bundle keeps the 10 B floor');
});

// The days graph and Daily summary (emery; docs/adr/0014, docs/adr/0015) ride the heaviest
// bundle, the inbox grown 1280 -> 1536 B for them: the days series at 5 days, seven trends of 41
// steps behind an 11 B head, and five days of the summary at 3 B a day behind a 5 B head, each
// with its 7 B tuple header. No other watch is sent either.
test('the heaviest emery bundle carries the days series\' seven trends and five days of Daily summary', () => {
  assert.equal(DAYS_SERIES_BYTES, 305);
  assert.equal(DAILY_SUMMARY_BYTES, 27);
  const bundle = buildHeaviestBundle('emery');
  assert.equal(bundle.DAYS_SERIES_UINT8.length + 7, DAYS_SERIES_BYTES);
  assert.equal(bundle.DAYS_SERIES_UINT8[2], 0x7F, 'the temperature, every row and the rain bars');
  assert.equal(bundle.DAILY_SUMMARY_UINT8.length + 7, DAILY_SUMMARY_BYTES);
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((platform) => {
    const other = buildHeaviestBundle(platform, HEAVIEST_GRAPHS);
    assert.equal('DAYS_SERIES_UINT8' in other || 'DAILY_SUMMARY_UINT8' in other, false, platform);
  });
});

// The entries ride the status category, so the heaviest bundle carries them
// whenever the status lines change — and they are the tuple the inbox grew for.
test('the heaviest bundle carries the weather alerts\' entries at their cap', () => {
  const bundle = buildHeaviestBundle();
  assert.equal(bundle.ALERT_ENTRIES_UINT8.length, 20);
  const status = WEATHER_CATEGORIES.filter(function(c) { return c.name === 'status'; })[0];
  assert.ok(status.keys.indexOf('ALERT_ENTRIES_UINT8') !== -1, 'in the status category');
});

// The radar limit notice (RAIN_RADAR_LIMITED, radar-wire.js limitedRadarTuples) is
// sent INSTEAD of the three radar tuples, never beside them: a 7 B header + its line
// ("Radar limit reached" + NUL, 20 B) replaces 7 + 24 + 7 + 24 + 7 + 4 = 73 B. So the
// recorded heaviest bundles above stay the worst case; this pins both halves.
test('the radar limit notice rides alone, so a limited bundle is lighter than the heaviest', () => {
  const radarWire = require('../../src/pkjs/weather/domain/radar/radar-wire.js');
  const limited = radarWire.limitedRadarTuples();
  const RADAR_KEYS = ['RAIN_RADAR_TREND_UINT8', 'RAIN_RADAR_TREND_AREA_UINT8', 'RAIN_RADAR_START'];
  RADAR_KEYS.forEach(function(k) {
    assert.equal(Object.prototype.hasOwnProperty.call(limited, k), false, k + ' never rides with the notice');
  });
  const radarCategory = WEATHER_CATEGORIES.filter(function(c) { return c.name === 'radar'; })[0];
  assert.ok(radarCategory.keys.indexOf('RAIN_RADAR_LIMITED') !== -1, 'the notice is in the radar category');
  ['emery', 'aplite'].forEach(function(platform) {
    const heaviest = buildHeaviestBundle(platform);
    const withNotice = Object.assign({}, heaviest);
    RADAR_KEYS.forEach(function(k) { delete withNotice[k]; });
    Object.assign(withNotice, limited);
    const size = dictSize(buildWeatherOutboxPayload(withNotice));
    assert.equal(size, dictSize(heaviest) - 73 + 27, platform + ': the notice costs 27 B in place of 73 B');
    assert.ok(size <= dictSize(heaviest), platform + ': a limited bundle is at most the heaviest');
  });
});

// The out-of-coverage answer (radar-wire.js outOfCoverageRadarTuples) is the clear plus
// the source's line: 7 + 0 + 7 + 0 + 7 + 4 = 25 B of empty arrays and a zero start, and
// a 7 B header + at most 31 B of line + NUL, so at most 64 B in place of the window's
// 73 B: an out-of-coverage bundle is never heavier than the heaviest. The same shape
// carries DWD's no-data line (its second 404 in a row from inside its area).
test('the out-of-coverage and no-data answers are lighter than the radar window they replace', () => {
  const radarWire = require('../../src/pkjs/weather/domain/radar/radar-wire.js');
  const radarCoverage = require('../../src/pkjs/weather/domain/radar/radar-coverage.js');
  const lines = [];
  Object.keys(radarCoverage.COVERAGE).forEach(function(id) {
    lines.push([id, radarCoverage.watchText(id)]);
    if (radarCoverage.noDataText(id)) { lines.push([id + ' no data', radarCoverage.noDataText(id)]); }
  });
  assert.deepEqual(lines.map(function(l) { return l[1]; }),
    ['DWD radar: Germany only', 'DWD: no radar data', 'Met.no radar: Nordics only']);
  lines.forEach(function(entry) {
    const label = entry[0];
    const line = entry[1];
    assert.ok(Buffer.byteLength(line) <= 31, label + ': within the watch\'s 32 B notice buffer');
    ['emery', 'aplite'].forEach(function(platform) {
      const heaviest = buildHeaviestBundle(platform);
      const outside = Object.assign({}, heaviest, radarWire.outOfCoverageRadarTuples(line));
      const size = dictSize(buildWeatherOutboxPayload(outside));
      assert.equal(size, dictSize(heaviest) - 73 + 25 + 7 + Buffer.byteLength(line) + 1, platform + ' ' + label);
      assert.ok(size < dictSize(heaviest), platform + ' ' + label + ': lighter than the heaviest');
    });
  });
});

// The graph styles at their heaviest (emery only): three screens, each on a style of its own,
// every style with rain bars in multicolor (a 5-stop palette), so all three records ride at
// their 42 B (src/c/appendix/graph_style.h GRAPH_STYLE_MAX_BYTES; 41 B until the grid byte,
// ADR 0013, which every record carries, its grid lines on or off).
const HEAVIEST_STYLES = {
  layoutPreset: 'custom', radarMode: 'graph', viewCount: '3',
  viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1',
  viewTop1: 'none', viewBody1: 'forecast', viewStyle1: '2',
  viewTop2: 'none', viewBody2: 'forecast', viewStyle2: '3',
  barSource: 'rain', gridLines: true, gridValues: 'both',
  graphStyles: JSON.stringify({ names: ['', 'Long', 'Short'], styles: [null,
    { barSource: 'rain', rainBarColor: 'multicolor', forecastHours: '48' },
    { barSource: 'rain', rainBarColor: 'multicolor', forecastHours: '12' }] }),
};

/**
 * The heaviest Clay settings message (the palette tuples included).
 * @param {?Object} [watchInfo] The watch it is packed for; emery by default.
 * @param {Object} [over] Settings laid over the heaviest ones (HEAVIEST_STYLES for emery's).
 * @returns {Object} The payload.
 */
function buildHeaviestClayMessage(watchInfo, over) {
  const payload = buildClayPayload(Object.assign({
    temperatureUnits: 'c', timeLeadingZero: true, axisTimeFormat: '12h',
    weekStartDay: 'mon', firstWeek: 'prev', timeFont: 'bitham', showQt: true,
    btIcons: 'both', vibe: true, timeShowAmPm: true, dayNightShading: true,
    fetchIntervalMin: '30', holidayCountry: 'US', holidaysEnabled: true,
    rainBarColor: 'multicolor', radarColor: 'multicolor', rainCountdownHorizon: '120',
    // The theme must stay COLOUR-capable: a bw theme collapses the bar and radar
    // palettes to a single stop and understates the worst case.
    healthMode: 'all', theme: 'dark', largeGraphFont: true,
    // Worst-case custom no-rain text: the full 24-byte UTF-8 cap (CLAY_NORAIN_TEXT
    // packs it + NUL; clay-payload truncates anything longer at pack time).
    radarNoRainText: 'Kein Regen in Sichtweite',
    // The low-battery takeover switched on: its tuple rides aplite's bundle only.
    batteryLowOnly: true,
    // Draw from / Bars from on Top: their flags are bits of the line-style bytes and the
    // two palettes (draw-from.js), no byte of their own, so the recorded sizes hold
    // whatever they say.
    precipLineFrom: 'top', cloudLineFrom: 'top', windLineFrom: 'top', uvLineFrom: 'top',
    rainBarFrom: 'top', radarBarFrom: 'top',
    // Double flick on: bit 8 of CLAY_VIEW_RESET_MIN's int (clay-payload.js
    // packViewReset), no byte of its own, so the recorded sizes hold.
    viewResetMin: '10', doubleFlick: true,
    // The forecast's left axis options (emery) at their busiest: bits 2 and 5 of the
    // CLAY_LARGE_GRAPH_FONT int (forecast-axis.js), no byte of their own, so the recorded
    // sizes hold.
    forecastAxisNumbers: 'graph', forecastAxisScale: true, secondaryLine: 'dew',
  }, over || {}), watchInfo === undefined ? { platform: 'emery' } : watchInfo, new Date('2026-06-26T00:00:00Z'));

  // The Dim backlight tuple (CLAY_NIGHT_LIGHT_UINT8 = [r, g, b, startHour, endHour])
  // is REAL now: buildClayPayload packs it for every platform (night-light.js), so it
  // is already in the payload above rather than reserved by hand here. The budget it
  // was reserved with is unchanged, because the byte count never depended on the
  // values:
  //
  //   tuple  = 7 B header (4 B key + 1 B type + 2 B length) + 5 B data = 12 B
  //   message 499 B -> 511 B of the 536 B inbox, headroom 37 -> 25 B
  //   spendable above the 10 B floor: 27 B before, 15 B after
  //
  // A 5-byte array, not five scalars: an array tuple costs 7 + N while each scalar
  // costs 7 + 4, so the five would be 55 B instead of 12 B.
  assert.equal(payload.CLAY_NIGHT_LIGHT_UINT8.length, 5,
    'the Dim backlight tuple must stay 5 bytes — the budget below is recorded with it');
  return payload;
}

test('Clay settings message (with palette) fits the watch inbox', function() {
  // Each watch against its own inbox, emery and gabbro with their graph styles at their heaviest; an
  // unknown platform (the capable shape) against the smallest inbox, aplite's.
  ['emery', 'gabbro', 'basalt', 'diorite', 'flint', 'aplite', null].forEach((platform) => {
    const inbox = readInboxSize(platform || 'aplite');
    const size = dictSize(buildHeaviestClayMessage(platform ? { platform } : null,
      platformLib.isEmeryClass(platform) ? HEAVIEST_STYLES : null));
    assert.ok(size <= inbox, (platform || 'unknown') + ': the Clay message is ' + size
      + ' B but inbox_size is only ' + inbox + ' B — bump inbox_size.');
  });
});

test('Clay settings message keeps its recorded size (and headroom)', () => {
  // The capable shape: an unknown platform, which every watch but a known aplite or emery
  // matches byte for byte (the per-platform test below), sized against the smallest inbox.
  const size = dictSize(buildHeaviestClayMessage(null));
  const inbox = readInboxSize('aplite');
  console.log(`heaviest Clay message: ${size} B of ${inbox} B (headroom ${inbox - size})`);
  // Recorded exactly, like the weather bundle above: the Clay message grows key by key
  // (the palette, then the threshold blob), so the next task that adds one has to see the
  // running total move instead of silently eating the remaining headroom.
  // 389 -> 391 when the threshold blob widened 27 -> 29 (UV color pair).
  // 391 -> 395 when it widened 29 -> 33 (the four per-kind bold-mode bytes:
  // 16 kinds x 2 bits, bold-only kinds 8..15 included).
  // 395 -> 427 when the custom radar no-rain text joined (CLAY_NORAIN_TEXT:
  // 7 B tuple header + 24 B text cap + 1 B NUL = 32 B).
  // 427 -> 428 when the threshold blob widened 33 -> 34 (the battery-% bold
  // cell, kind 16, opened byte 33).
  // 428 -> 438 when the per-series curve insets joined (CLAY_CURVE_INSET_UINT8:
  // 7 B tuple header + 3 B data).
  // 438 -> 449 when the graph line styling joined (CLAY_LINE_STYLE_UINT8:
  // 7 B tuple header + 4 B data). It replaces 44 B on the weather message.
  // 449 -> 460 when the emery "Larger graph fonts" toggle joined
  // (CLAY_LARGE_GRAPH_FONT: 7 B tuple header + 4 B boolean-packed-as-int).
  // 460 -> 484 when the fixture theme moved bw -> dark: bw collapsed the bar and
  // radar palettes and understated the worst case (MEASURED, not arithmetic).
  // 484 -> 489 when CLAY_LINE_STYLE_UINT8 grew 4 -> 9 bytes for the user-selectable
  // graph colours (the 7 B tuple header was already paid).
  // 489 -> 490 when that tuple grew 9 -> 10: the night-fill-explicit bit moved out of the
  // line flag byte [3] into a night flag byte [9] of its own, so wire bytes [4..9] are
  // byte-for-byte the watch's NIGHT_COLORS persist blob (NIGHT_COLOR_BYTES = 6) and
  // app_message.c stores the tail straight through instead of translating one bit between
  // two positions under two names. One byte for that.
  // 490 -> 499 when the date-slot formats joined (CLAY_DATE_FORMAT_UINT8:
  // 7 B tuple header + 2 B [monthYear, fullDate]). Threshold-gated like the
  // threshold blob, so an aplite bundle stays without it.
  // 499 -> 511 when the Nighttime card's Dim backlight tuple joined
  // (CLAY_NIGHT_LIGHT_UINT8: 7 B tuple header + 5 B [r, g, b, startHour, endHour]).
  // The number was recorded while the tuple was still a hand-written reservation in
  // buildHeaviestClayMessage; clay-payload.js packs it for real now, at the same size.
  // 511 -> 515 when CLAY_LINE_STYLE_UINT8 grew 10 -> 14: the third-metric line
  // colour (byte [10]) and the three per-line marker style bytes ([11..13], the
  // watch's LINE_STYLES persist blob — kind | width << 2). The 7 B tuple header
  // was already paid. Headroom 25 -> 21 B.
  // 515 -> 517 when it grew 14 -> 16: the fourth-metric line's colour and style
  // ([14..15], FIFTH_LINE_COLOR / FIFTH_LINE_STYLE). Headroom (vs aplite's 536 B,
  // the smallest inbox) 21 -> 19 B.
  // 517 -> 519 when CLAY_CURVE_INSET_UINT8 grew 3 -> 5: feels-like and dew point
  // allowed on the third and fourth metric lines (headroom 19 -> 17 B).
  // 519 -> 522 in 1.24.0 when the threshold blob widened 34 -> 48 (+14 B: the alerts
  // byte with the rain look in bits 0-1 and bits 2-7 reserved, the On demand Battery
  // item byte, the two warn-look bytes at 2 bits per paired kind (none / outline /
  // fill, the box at the warn level) and the ten On demand cells) and
  // CLAY_BATTERY_LOW_ONLY (7 B tuple header + 4 B int = 11 B) left every bundle but a
  // known aplite's: the low-battery takeover is aplite's alone, every other watch
  // shows the battery as the On demand Battery item. The metric alerts themselves ride
  // the weather message (ALERT_ENTRIES_UINT8, recorded above). Headroom 17 -> 14 B.
  // 522 unchanged when Double flick joined: bit 8 of CLAY_VIEW_RESET_MIN, 0 B (a tuple
  // of its own would be 11 B -> 533 B, under the 10 B floor).
  // 522 -> 520 when CLAY_LINE_STYLE_UINT8 shrank 16 -> 14: the filled area's night line
  // went with the dusk/dawn lines, and the night-fill flag had no reader.
  // 520 unchanged when the graph styles joined (3.0.0): their records ride a known emery's
  // bundle alone (below).
  // 520 -> 521 in 3.5.0 when the threshold blob widened 48 -> 49: the Moon phase item's cell
  // byte. The moon it shows rides the weather message's levels word (0 B). Headroom (vs
  // aplite's 536 B) 16 -> 15 B.
  assert.equal(size, 521,'update the recorded Clay message size when its wire contract changes');
  assert.ok(inbox - size >= 10, `headroom ${inbox - size} B is below the 10 B floor`);
});

// The graph styles' records (CLAY_GRAPH_STYLE_1..3_UINT8, 3.0.0) ride a known emery's Clay bundle
// alone, measured against its own 1536 B inbox: three empty tuples (3 x 7 B) while the first style
// alone is shown, which clear the watch's records, and at their heaviest three records of 7 B
// header + 42 B (HEAVIEST_STYLES). Beside them bars 4 to 6's On demand cells (CLAY_OD_EXTRA_UINT8:
// 7 B header + 11 B, one per item), sent on every known emery. The grid byte (ADR 0013) grew each
// record by 1 B: 683 B -> 686 B. CLAY_DAILY_SUMMARY (ADR 0015: 7 B header + 4 B int), sent on every
// known emery: 686 B -> 697 B. Each screen's Weather icons and Weekdays ride bits 13 to 18 of the
// same int, its Bold values bits 19 to 21 and its Stack high and low bits 22 to 24 (0x1FFEFFF at
// most, a positive int32): 0 B more. A lone first style with grid lines sends one record (49 B)
// where it sent an empty tuple (7 B): lighter than three. Since the Forecast length is each
// screen's (docs/adr/0016) a record is a graph at a length, so one graph on three screens at three
// lengths sends three records too: the same three slots, never a fourth.
test('the graph styles\' records ride emery\'s Clay bundle, at most 697 B of its 1536 B', () => {
  const inbox = readInboxSize('emery');
  const plain = buildHeaviestClayMessage({ platform: 'emery' });
  assert.deepEqual([plain.CLAY_GRAPH_STYLE_1_UINT8, plain.CLAY_GRAPH_STYLE_2_UINT8,
    plain.CLAY_GRAPH_STYLE_3_UINT8], [[], [], []], 'the first style alone: three empty tuples');
  assert.equal(plain.CLAY_OD_EXTRA_UINT8.length, 11, 'bars 4 to 6\'s cells, one byte per item');
  assert.equal(plain.CLAY_DAILY_SUMMARY, 0, 'no screen shows Daily summary');
  assert.equal(dictSize(plain), 521 + 3 * 7 + 7 + 11 + 7 + 4);
  const styled = buildHeaviestClayMessage({ platform: 'emery' }, HEAVIEST_STYLES);
  ['CLAY_GRAPH_STYLE_1_UINT8', 'CLAY_GRAPH_STYLE_2_UINT8', 'CLAY_GRAPH_STYLE_3_UINT8'].forEach((k) =>
    assert.equal(styled[k].length, 42, k + ': a whole record with a 5-stop palette and the grid byte'));
  const size = dictSize(styled);
  console.log(`heaviest emery Clay message: ${size} B of ${inbox} B (headroom ${inbox - size})`);
  assert.equal(size, 697, 'update the recorded size when the records change');
  assert.equal(dictSize(buildHeaviestClayMessage({ platform: 'gabbro' }, HEAVIEST_STYLES)), size, 'gabbro\'s is the same');
  // A lone first style with grid lines: its record alone, well under the heaviest.
  const lone = buildHeaviestClayMessage({ platform: 'emery' }, { gridLines: true, barSource: 'rain' });
  assert.equal(lone.CLAY_GRAPH_STYLE_1_UINT8.length, 42, 'the first style\'s record, grid lines on');
  assert.deepEqual([lone.CLAY_GRAPH_STYLE_2_UINT8, lone.CLAY_GRAPH_STYLE_3_UINT8], [[], []]);
  assert.equal(dictSize(lone), dictSize(plain) + 42);
  assert.ok(dictSize(lone) < size, 'lighter than three records');
  // One graph at a length per screen: three records, as heavy as three graphs.
  const lengths = buildHeaviestClayMessage({ platform: 'emery' }, Object.assign({}, HEAVIEST_STYLES,
    { viewStyle1: '1', viewStyle2: '1', viewLength0: '24', viewLength1: '48', viewLength2: '12' }));
  // Each length its record, its hours in byte [0] (24 h sends 26 with the high and low off the axis).
  const records = ['CLAY_GRAPH_STYLE_1_UINT8', 'CLAY_GRAPH_STYLE_2_UINT8', 'CLAY_GRAPH_STYLE_3_UINT8'];
  assert.deepEqual(records.map((k) => [lengths[k].length, lengths[k][0]]), [[42, 26], [42, 68], [42, 14]]);
  assert.equal(dictSize(lengths), size, 'as heavy as three graphs');
  assert.ok(inbox - size >= 10, 'emery: the 10 B floor');
  // Every other watch, and an unknown one, is never sent them.
  ['basalt', 'diorite', 'flint', 'aplite', null].forEach((platform) => {
    const payload = buildHeaviestClayMessage(platform ? { platform } : null, HEAVIEST_STYLES);
    assert.equal(Object.keys(payload).some((k) => /^CLAY_GRAPH_STYLE_|^CLAY_OD_EXTRA_|^CLAY_DAILY_SUMMARY$/.test(k)), false,
      String(platform));
  });
});

// The tuple split that pays for the On demand cells: CLAY_BATTERY_LOW_ONLY rides a known
// aplite's Clay bundle alone. An unknown platform is treated as capable and goes without
// it (an aplite whose platform the phone cannot read reads the takeover as off for that
// session — the accepted trade-off), so the capable bundles all stay at their recorded
// size, and aplite's is unchanged by On demand.
test('CLAY_BATTERY_LOW_ONLY rides aplite\'s Clay bundle only; the per-platform sizes', () => {
  // emery's and gabbro's 50 B more: the graph styles' three empty record tuples, bars 4 to 6's
  // cells and CLAY_DAILY_SUMMARY (the test above).
  const sizes = { emery: 571, gabbro: 571, basalt: 521, diorite: 497, flint: 497, aplite: 399 };
  Object.keys(sizes).forEach((platform) => {
    const payload = buildHeaviestClayMessage({ platform });
    assert.equal(dictSize(payload), sizes[platform], platform);
    assert.equal(Object.prototype.hasOwnProperty.call(payload, 'CLAY_BATTERY_LOW_ONLY'), platform === 'aplite',
      platform + ': the takeover tuple rides aplite alone');
    assert.ok(readInboxSize(platform) - dictSize(payload) >= 10, platform + ': the 10 B floor');
  });
  const unknown = buildHeaviestClayMessage(null);
  assert.equal(dictSize(unknown), 521, 'an unknown platform: the capable shape');
  assert.equal(Object.prototype.hasOwnProperty.call(unknown, 'CLAY_BATTERY_LOW_ONLY'), false);
  // Measured against the smallest inbox, aplite's 536 B, as the conservative floor.
  assert.ok(readInboxSize('aplite') - dictSize(unknown) >= 10, 'unknown: the 10 B floor against 536 B');
});

// The custom-layout ext word rides the HIGH half of the CLAY_VIEW_0-2 int32 tuples, so
// a custom layout using every v2 field costs exactly what a preset does: 0 B. And every
// view word must stay a non-negative int32 (bit 31 clear) — pypkjs throws on larger
// values and libpebble3 retypes them to UInt.
test('a custom layout with a non-zero ext word costs no Clay bytes and keeps bit 31 clear', () => {
  const presetSize = dictSize(buildHeaviestClayMessage());
  const payload = buildClayPayload({
    temperatureUnits: 'c', timeLeadingZero: true, axisTimeFormat: '12h',
    weekStartDay: 'mon', firstWeek: 'prev', timeFont: 'bitham', showQt: true,
    btIcons: 'both', vibe: true, timeShowAmPm: true, dayNightShading: true,
    fetchIntervalMin: '30', holidayCountry: 'US', holidaysEnabled: true,
    rainBarColor: 'multicolor', radarColor: 'multicolor', rainCountdownHorizon: '120',
    healthMode: 'all', theme: 'dark', largeGraphFont: true,
    radarNoRainText: 'Kein Regen in Sichtweite',
    layoutPreset: 'custom', radarMode: 'graph', viewCount: '3',
    viewTop0: 'cal2', viewBody0: 'none', viewUpper0: 'weather', viewLower0: 'off',
    viewOrder0: 'ABCT', viewAlign0: 'bottom',
    viewTop1: 'none', viewBody1: 'none', viewUpper1: 'weather', viewLower1: 'radar',
    viewOrder1: 'TACB', viewClockOff1: false, viewStripOff1: true, viewAlign1: 'center',
    viewTop2: 'radar', viewBody2: 'none', viewUpper2: 'off', viewLower2: 'off',
    viewOrder2: 'CTAB', viewClockOff2: true, viewStripOff2: true, viewAlign2: 'top',
  }, { platform: 'emery' }, new Date('2026-06-26T00:00:00Z'));
  assert.equal(dictSize(payload), presetSize, 'the ext word is free');
  ['CLAY_VIEW_0', 'CLAY_VIEW_1', 'CLAY_VIEW_2'].forEach((k) => {
    const v = payload[k];
    assert.ok(Number.isInteger(v) && v >= 0, k + ' is a non-negative integer');
    assert.equal(v >>> 31, 0, k + ' keeps bit 31 clear');
    assert.notEqual(v >>> 16, 0, k + ' carries a non-zero ext word here');
  });
});

// ── The countdown alerts' message (docs/adr/0010) ─────────────────────────────────
// It rides alone, a message of its own (outbox.sendCountdowns): one tuple, the entries packed
// to at most countdown-wire.js ENTRIES_MAX_BYTES, so its heaviest form is 1 + 7 + 256 = 264 B.
// Only a watch env.countdowns names is sent it (emery and gabbro).
const countdownWire = require('../../src/pkjs/alerts/domain/countdown-wire');
const statusCatalog = require('../../src/pkjs/status-bars/domain/status-line-catalog');

/**
 * Entries that fill the countdown tuple to its cap: five with a full text (44 B each), then
 * one of 36 B.
 * @returns {Array<Object>} The entries.
 */
function heaviestCountdownEntries() {
  const entry = (n) => ({
    bar: statusCatalog.ALL_LINES[0].id, slots: [0, 1, 2], replace: true, seconds: 'always',
    bold: true, icon: countdownWire.ICON_MAX, from: 1, until: 0xFFFFFFFF, text: 'x'.repeat(n)
  });
  return [32, 32, 32, 32, 32, 24].map(entry);
}

test('the countdown message at its cap fits every inbox it is sent to, with the 10 B floor', () => {
  const entries = heaviestCountdownEntries();
  assert.equal(countdownWire.packEntries(entries).length, countdownWire.ENTRIES_MAX_BYTES, 'the entries fill the cap');
  let sent = 0;
  ['emery', 'gabbro', 'basalt', 'diorite', 'flint', 'aplite', null].forEach((platform) => {
    const env = platformLib.computeEnv(platform ? { platform } : null);
    const payload = countdownWire.payloadFor(entries, env);
    if (!env.countdowns) {
      assert.equal(payload, null, (platform || 'unknown') + ': sent no countdowns');
      return;
    }
    sent++;
    assert.equal(dictSize(payload), 264, platform + ': the heaviest countdown message');
    assert.ok(readInboxSize(platform) - dictSize(payload) >= 10, platform + ': the 10 B floor');
  });
  assert.equal(sent, 2, 'emery and gabbro are sent countdowns');
});

test('the countdown tuple rides no weather category and no Clay message', () => {
  WEATHER_CATEGORIES.forEach((category) => {
    assert.equal(category.keys.indexOf(countdownWire.KEY), -1, category.name + ' leaves the countdowns out');
  });
  ['emery', 'gabbro', 'basalt', 'diorite', 'flint', 'aplite', null].forEach((platform) => {
    const payload = buildHeaviestClayMessage(platform ? { platform } : null);
    assert.equal(Object.prototype.hasOwnProperty.call(payload, countdownWire.KEY), false,
      (platform || 'unknown') + ': no countdowns on the Clay message');
  });
});
