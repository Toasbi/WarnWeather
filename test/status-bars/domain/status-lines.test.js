const test = require('node:test');
const { bakeEnv } = require('../../../src/pkjs/status-bars/domain/status-lines.js');
const assert = require('node:assert');
// The time every bake in this file runs at, where the test does not care which it is.
const NOW = new Date(2026, 5, 15, 12, 0, 0);

const statusLines = require('../../../src/pkjs/status-bars/domain/status-lines.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { NOTHING_PLACED, placedOnly } = require('../../helpers/on-demand.js');

// The phone's battery facts the bake is handed (phone-battery.js bakeFacts' shape): whether
// this host can read the battery at all, and its cached reading. Set by the helpers below.
let phone = { supported: false, reading: null };

/**
 * Hand the bake a phone-battery reading, or "no reading yet" on a phone that can report one.
 *
 * The cached level is the phone's EXACT percentage — phone-battery.js's 5-point
 * bucket is its send trigger and never reaches the bake — so the values here
 * are deliberately not multiples of 5.
 *
 * @param {number|null} pct Exact charge percentage 0..100, or null for "no reading".
 * @returns {void}
 */
function setPhoneBattery(pct) {
  const reading = pct === null
    ? { available: false, level: null }
    : { available: true, level: pct };
  phone = { supported: true, reading: () => reading };
}

/**
 * Forget both the reading and the detector verdict (an iPhone, or the emulator).
 * @returns {void}
 */
function clearPhoneBattery() {
  phone = { supported: false, reading: null };
}

/**
 * The bake's time and the phone's battery as the helpers above set it.
 * @returns {Object} status-lines.js bakeEnv
 */
function bakeNow() {
  return bakeEnv(NOW, phone.supported && phone.reading ? phone.reading() : null);
}

/**
 * A phone-battery item's slot text, baked with the phone's facts set above.
 * @param {string} look The phone battery's Look: 'both' (icon + text) or 'text'
 * @returns {string}
 */
function batteryText(look) {
  return statusLines.formatValue('phoneBattery', {}, { statusForecastLeftPhoneBatteryLook: look },
    'statusForecastLeft', undefined, undefined, undefined, undefined, bakeNow());
}

const K = catalog.KINDS, I = catalog.ICONS;
const WATCH_BASALT = { platform: 'basalt' };
const WATCH_EMERY = { platform: 'emery' };
const WATCH_APLITE = { platform: 'aplite' };

function sunEvents(startType, epochs) {
  const bytes = [startType];
  epochs.forEach(e => {
    bytes.push(e & 0xFF, (e >> 8) & 0xFF, (e >> 16) & 0xFF, (e >> 24) & 0xFF);
  });
  return bytes;
}

function basePayload() {
  return {
    CURRENT_TEMP: 68, // degrees F
    CITY: 'Saarbrücken',
    SUN_EVENTS: sunEvents(1, [1767258000]), // 2026-01-01T09:00:00Z
    UV_TREND_UINT8: [64],
    WIND_TREND_UINT8: [17],
    GUST_TREND_UINT8: [48]
  };
}

function baseSettings(extra) {
  return Object.assign({
    temperatureUnits: 'c', axisTimeFormat: '24h', timeShowAmPm: false,
    timeLeadingZero: false, healthMode: 'all', radarProvider: 'disabled'
  }, extra || {});
}

// Decode one packed line back into [{kind, icon, text}] for assertions.
function decodeLine(bytes) {
  const slots = [];
  let off = 0;
  for (let i = 0; i < 3; i++) {
    const kind = bytes[off], icon = bytes[off + 1], len = bytes[off + 2];
    off += 3;
    const text = Buffer.from(bytes.slice(off, off + len)).toString('utf8');
    off += len;
    slots.push({ kind, icon, len, text });
  }
  assert.equal(off, bytes.length, 'no trailing bytes');
  return slots;
}

// packLine() test helpers (Task 3: forecast middle is now a configurable slot).
function forecastLine() {
  return catalog.LINES.filter(l => l.id === 'forecast')[0];
}

function basaltEnv() {
  return { color: true, platform: 'basalt', health: true, radar: true };
}

function decodeMidText(bytes) {
  return decodeLine(bytes)[1].text;
}

test('utf8 encode + boundary-safe truncate', () => {
  assert.deepEqual(statusLines.utf8Encode('a°'), [0x61, 0xC2, 0xB0]);
  // cap in the middle of degree symbol backs off to the code-point boundary
  assert.deepEqual(statusLines.utf8Truncate(statusLines.utf8Encode('a°'), 2), [0x61]);
  assert.deepEqual(statusLines.utf8Truncate(statusLines.utf8Encode('ab'), 2), [0x61, 0x62]);
});

test('utf8 encode replaces unpaired UTF-16 surrogates', () => {
  assert.deepEqual(statusLines.utf8Encode('\uD800'), [0xEF, 0xBF, 0xBD]);
  assert.deepEqual(statusLines.utf8Encode('\uDC00'), [0xEF, 0xBF, 0xBD]);
});

test('utf8 encode and truncate preserve astral code-point boundaries', () => {
  const encoded = statusLines.utf8Encode('a\uD83D\uDE00b');
  assert.deepEqual(encoded, [0x61, 0xF0, 0x9F, 0x98, 0x80, 0x62]);
  assert.deepEqual(statusLines.utf8Truncate(encoded, 4), [0x61]);
  assert.deepEqual(statusLines.utf8Truncate(encoded, 5),
    [0x61, 0xF0, 0x9F, 0x98, 0x80]);
});

test('value formatting', () => {
  const p = basePayload();
  assert.equal(statusLines.formatValue('temp', p, baseSettings()), '20'); // 68F → 20C, bare number
  assert.equal(statusLines.formatValue('temp', p, baseSettings({ temperatureUnits: 'f' })), '68');
  assert.equal(statusLines.formatValue('uv', p, baseSettings()), '6'); // 64 tenths
  assert.equal(statusLines.formatValue('wind', p, baseSettings()), '17kph');
  assert.equal(statusLines.formatValue('gust', p, baseSettings()), '48kph');
  assert.equal(statusLines.formatValue('city', p, baseSettings()), 'Saarbrücken');
});

test('temp slot display modes: actual, feels, and bar-separated both (the default)', () => {
  const p = Object.assign(basePayload(), { FEELS_CURRENT: 50 }); // 68F/50F = 20C/10C
  assert.equal(statusLines.formatValue('temp', p, baseSettings()), '20',
    'absent tempSlotDisplay defaults to actual');
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'actual' })), '20');
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'feels' })), '10');
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'both' })), '20|10', 'actual first, the bar by default');
});

test('°C temp and feels slots round the provider reading once, like the dew slot', () => {
  // End to end through getPayload: a whole-°F round there, then the °C round in
  // formatTemp, put ~16% of °C readings one degree off and could show a dew
  // point above the air temperature (DEW_TREND was already single-rounded).
  const WeatherProvider = require('../../../src/pkjs/weather/adapter/provider.js');
  const c2f = require('../../../src/pkjs/wire/domain/wire-units.js').celsiusToFahrenheit;
  function payloadAt(tempF) {
    const p = new WeatherProvider();
    p.tempTrend = new Array(24).fill(tempF);
    p.precipTrend = new Array(24).fill(0);
    p.startTime = 1767258000;
    p.currentTemp = tempF;
    p.currentFeels = tempF;
    p.dewTrend = [tempF];
    p.cityName = 'X';
    p.sunEvents = [{ type: 'sunrise', date: new Date(1767258000 * 1000) }];
    return p.getPayload();
  }
  const c = baseSettings({ temperatureUnits: 'c' });
  // Open-Meteo's 0.1 °F feed in fog: T = Td = 31.46 °F (-0.3 °C).
  const fog = payloadAt(31.46);
  assert.equal(statusLines.formatValue('temp', fog, c), '0', 'was "-1" via whole °F 31');
  assert.equal(statusLines.formatValue('dew', fog, c), '0');
  assert.equal(statusLines.formatValue('temp', fog, baseSettings({ tempSlotDisplay: 'feels' })), '0');
  assert.equal(statusLines.formatValue('temp', fog, baseSettings({ tempSlotDisplay: 'both' })), '0|0');
  // °C-native providers (DWD/met.no/Tomorrow.io convert °C → °F).
  [[0.3, '0'], [-29.7, '-30'], [20.3, '20'], [-5.3, '-5']].forEach(([celsius, shown]) => {
    assert.equal(statusLines.formatValue('temp', payloadAt(c2f(celsius)), c), shown, celsius + ' °C');
  });
  // °F users see exactly what the whole-°F round gave them.
  assert.equal(statusLines.formatValue('temp', fog, baseSettings({ temperatureUnits: 'f' })), '31');
});

test('temp display modes convert both halves with temperatureUnits', () => {
  const p = Object.assign(basePayload(), { FEELS_CURRENT: 50 });
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'both', temperatureUnits: 'f' })), '68|50');
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'feels', temperatureUnits: 'f' })), '50');
});

test('missing or null FEELS_CURRENT renders the actual temp alone in every mode', () => {
  const missing = basePayload(); // no FEELS_CURRENT at all (stale pre-upgrade cache)
  const nulled = Object.assign(basePayload(), { FEELS_CURRENT: null });
  ['actual', 'feels', 'both'].forEach((mode) => {
    assert.equal(statusLines.formatValue('temp', missing,
      baseSettings({ tempSlotDisplay: mode })), '20', mode + ': never --/-- or 12/--');
    assert.equal(statusLines.formatValue('temp', nulled,
      baseSettings({ tempSlotDisplay: mode })), '20', mode + ': null feels = absent');
  });
  // And a missing actual temp still bakes as -- regardless of mode.
  const noTemp = basePayload(); delete noTemp.CURRENT_TEMP;
  assert.equal(statusLines.formatValue('temp', noTemp,
    baseSettings({ tempSlotDisplay: 'both' })), '--');
});

// --- the UV slot's display modes (uvSlotDisplay: current / max / both) ---
// UV_DAY_PEAKS is [rest of today, tomorrow] in tenths, computed phone-side by
// getPayload off the 48 h UV series (see test/weather/domain/hourly-window.test.js); the slot
// only formats it.
function uvDayPayload(overrides) {
  return Object.assign(basePayload(), {
    UV_TREND_UINT8: [20, 35, 52, 64, 71, 68, 55, 40],
    UV_DAY_PEAKS: [71, 95]
  }, overrides);
}

test('uv slot display modes: current, the peak ahead, and slash-separated both', () => {
  const p = uvDayPayload();
  assert.equal(statusLines.formatValue('uv', p, baseSettings()), '2',
    'absent uvSlotDisplay defaults to the current reading');
  assert.equal(statusLines.formatValue('uv', p, baseSettings({ uvSlotDisplay: 'current' })), '2');
  assert.equal(statusLines.formatValue('uv', p, baseSettings({ uvSlotDisplay: 'max' })), '7',
    'today\'s peak (7.1) is still ahead: no marker');
  assert.equal(statusLines.formatValue('uv', p, baseSettings({ uvSlotDisplay: 'both' })), '2/7',
    'current first, like the temp slot\'s actual/feels');
});

test('uv peak rolls to tomorrow\'s, marked », once today\'s is reached', () => {
  // At the peak: nothing later today prints above the 7 now.
  const atPeak = uvDayPayload({ UV_TREND_UINT8: [71, 68, 55], UV_DAY_PEAKS: [71, 95] });
  assert.equal(statusLines.formatValue('uv', atPeak, baseSettings({ uvSlotDisplay: 'both' })),
    '7/\u00BB10', 'never "7/7": the max half is tomorrow\'s 9.5 -> 10, marked');
  assert.equal(statusLines.formatValue('uv', atPeak, baseSettings({ uvSlotDisplay: 'max' })),
    '\u00BB10');
  // Late evening: today is spent, tomorrow's midday is the next peak.
  const late = uvDayPayload({ UV_TREND_UINT8: [0, 0], UV_DAY_PEAKS: [0, 60] });
  assert.equal(statusLines.formatValue('uv', late, baseSettings({ uvSlotDisplay: 'both' })),
    '0/\u00BB6');
});

test('uv modes fall back to the current reading when no peak ahead is known', () => {
  // A payload without day peaks (defensive: v1 snapshots are dropped on restore),
  // or today's peak reached with tomorrow beyond the feed: every mode renders the
  // current value alone — never '2/--' — the temp slot's missing-feels rule.
  const noPeaks = uvDayPayload(); delete noPeaks.UV_DAY_PEAKS;
  const noTomorrow = uvDayPayload({ UV_TREND_UINT8: [20], UV_DAY_PEAKS: [20, null] });
  ['current', 'max', 'both'].forEach((mode) => {
    assert.equal(statusLines.formatValue('uv', noPeaks, baseSettings({ uvSlotDisplay: mode })), '2',
      mode + ': no day peaks, current alone');
    assert.equal(statusLines.formatValue('uv', noTomorrow, baseSettings({ uvSlotDisplay: mode })), '2',
      mode + ': today\'s peak reached, tomorrow unknown, current alone');
  });
  // ...and no UV at all is '--' whatever the mode.
  const none = uvDayPayload({ UV_TREND_UINT8: [] });
  ['current', 'max', 'both'].forEach((mode) => {
    assert.equal(statusLines.formatValue('uv', none, baseSettings({ uvSlotDisplay: mode })), '--');
  });
});

test('worst realistic uv both-mode text fits the edge-slot byte cap untruncated', () => {
  // UV 11 now and at today's peak, 12 tomorrow: "11/»12" — » is 2 UTF-8 bytes.
  const p = uvDayPayload({ UV_TREND_UINT8: [110], UV_DAY_PEAKS: [110, 120] });
  const text = statusLines.formatValue('uv', p, baseSettings({ uvSlotDisplay: 'both' }));
  assert.equal(text, '11/\u00BB12');
  assert.equal(statusLines.utf8Encode(text).length, 7);
  assert.ok(statusLines.utf8Encode(text).length <= catalog.CAPS.EDGE_TEXT_MAX);
});

test('worst realistic both-mode text fits the edge-slot byte cap untruncated', () => {
  // 10F = -12C, 14F = -10C -> "-12|-10", 7 bytes vs EDGE_TEXT_MAX = 8.
  const p = Object.assign(basePayload(), { CURRENT_TEMP: 10, FEELS_CURRENT: 14 });
  const text = statusLines.formatValue('temp', p, baseSettings({ tempSlotDisplay: 'both' }));
  assert.equal(text, '-12|-10');
  assert.ok(statusLines.utf8Encode(text).length <= catalog.CAPS.EDGE_TEXT_MAX,
    'both-mode worst case must survive the edge slot without truncation');
});

test('countdown formats future, today, passed, missing, malformed, and leap dates', () => {
  const now = new Date(2028, 1, 28, 17, 45);
  assert.equal(statusLines.formatCountdown('2028-03-01', now), '2d');
  assert.equal(statusLines.formatCountdown('2028-02-28', now), 'now');
  assert.equal(statusLines.formatCountdown('2028-02-27', now), '--');
  assert.equal(statusLines.formatCountdown('0099-01-01', now), '--',
    'four-digit years below 100 remain valid local calendar years');
  assert.equal(statusLines.formatCountdown(undefined, now), 'now');
  assert.equal(statusLines.formatCountdown('2028-02-31', now), 'now');
  assert.equal(statusLines.formatCountdown('2028-02-29', now), '1d',
    'leap day is a real local calendar day');
});

test('each countdown slot reads its own target-date key and packs as TEXT', () => {
  const line = forecastLine();
  const settings = baseSettings({
    statusForecastLeft: 'countdown',
    statusForecastMid: 'countdown',
    statusForecastRight: 'countdown',
    statusForecastLeftCountdown: '2099-01-01',
    statusForecastMidCountdown: '2000-01-01'
  });
  const slots = decodeLine(statusLines.packLine(line, basePayload(), settings, basaltEnv(), null, bakeEnv(NOW)));
  assert.deepEqual(slots.map((s) => s.kind), [K.TEXT, K.TEXT, K.TEXT]);
  assert.deepEqual(slots.map((s) => s.icon),
    [I.COUNTDOWN, I.COUNTDOWN, I.COUNTDOWN]);
  assert.match(slots[0].text, /^\d+d$/);
  assert.equal(slots[1].text, '--');
  assert.equal(slots[2].text, 'now', 'missing date falls back to today');
  slots.forEach((slot) => assert.ok(slot.len <= catalog.CAPS.EDGE_TEXT_MAX,
    'every countdown output fits even the narrow edge cap'));
});

test('wind + gust format in the selected wind unit (default kph)', () => {
  const p = Object.assign(basePayload(), { WIND_TREND_UINT8: [50], GUST_TREND_UINT8: [50] });
  assert.equal(statusLines.formatValue('wind', p, baseSettings()), '50kph'); // default = kph
  assert.equal(statusLines.formatValue('wind', p, baseSettings({ windUnits: 'kph' })), '50kph');
  assert.equal(statusLines.formatValue('wind', p, baseSettings({ windUnits: 'mph' })), '31mph');
  assert.equal(statusLines.formatValue('wind', p, baseSettings({ windUnits: 'knots' })), '27kn');
  assert.equal(statusLines.formatValue('gust', p, baseSettings({ windUnits: 'mph' })), '31mph');
  const absent = basePayload(); delete absent.WIND_TREND_UINT8;
  assert.equal(statusLines.formatValue('wind', absent, baseSettings({ windUnits: 'mph' })), '--');
});

test('missing weather values bake as --', () => {
  const p = basePayload();
  delete p.CURRENT_TEMP;
  p.UV_TREND_UINT8 = [];
  delete p.WIND_TREND_UINT8;
  assert.equal(statusLines.formatValue('temp', p, baseSettings()), '--');
  assert.equal(statusLines.formatValue('uv', p, baseSettings()), '--');
  assert.equal(statusLines.formatValue('wind', p, baseSettings()), '--');
});

test('buildStatusLines packs four lines with defaults', () => {
  const p = basePayload();
  statusLines.buildStatusLines(p, baseSettings(), WATCH_BASALT, NOW);

  const forecast = decodeLine(p.STATUS_LINE_1_UINT8);
  assert.equal(forecast[0].kind, K.TEXT);
  assert.equal(forecast[0].icon, I.TEMP);
  assert.equal(forecast[0].text, '20'); // bare number; thermometer icon carries context
  assert.equal(forecast[1].icon, I.NONE);
  assert.equal(forecast[1].text, 'Saarbrücken'); // default mid = city
  assert.equal(forecast[2].icon, I.DRAWN_SUN); // default right = sunrise/sunset

  const radar = decodeLine(p.STATUS_LINE_2_UINT8);
  assert.equal(radar[1].icon, I.WIND);
  assert.equal(radar[2].icon, I.GUST);

  // basalt is not emery, so the top strip is the narrow one: air quality on the left,
  // the date in the middle, the battery in the corner.
  const top = decodeLine(p.STATUS_LINE_3_UINT8);
  assert.equal(top[0].kind, K.TEXT);
  assert.equal(top[0].icon, I.AQI);
  assert.equal(top[1].kind, K.LIVE_DATE); // mid slot is selectable; defaults to date
  assert.equal(top[2].kind, K.LIVE_BATTERY);

  const health = decodeLine(p.STATUS_LINE_4_UINT8);
  // non-HR default (basalt): steps / empty / sleep
  assert.deepEqual(health.map(s => s.kind), [K.LIVE_STEPS, K.EMPTY, K.LIVE_SLEEP]);
  assert.deepEqual(health.map(s => s.len), [0, 0, 0]); // LIVE/empty = no value bytes
});

test('user selections and availability resolution', () => {
  const p = basePayload();
  const s = baseSettings({
    statusForecastLeft: 'uv', statusForecastRight: 'wind',
    statusHealthRight: 'hr' // hr on basalt -> resolves to empty
  });
  statusLines.buildStatusLines(p, s, WATCH_BASALT, NOW);
  const forecast = decodeLine(p.STATUS_LINE_1_UINT8);
  assert.equal(forecast[0].icon, I.UV);
  assert.equal(forecast[0].text, '6');
  assert.equal(forecast[2].icon, I.WIND);
  const health = decodeLine(p.STATUS_LINE_4_UINT8);
  assert.equal(health[2].kind, K.EMPTY);

  statusLines.buildStatusLines(p, s, WATCH_EMERY, NOW);
  const healthEmery = decodeLine(p.STATUS_LINE_4_UINT8);
  assert.equal(healthEmery[2].kind, K.LIVE_HR); // same stored choice, capable watch
});

test('forecast line sources its middle from statusForecastMid', () => {
  const payload = { CURRENT_TEMP: 50, CITY: 'Berlin' };  // 50F -> 10C
  // default (unset) -> city
  const def = statusLines.packLine(forecastLine(), payload, {}, basaltEnv(), null, bakeEnv(NOW));
  assert.ok(decodeMidText(def).indexOf('Berlin') === 0);
  // explicit selection -> UV (a TEXT item), city no longer forced
  const uv = statusLines.packLine(forecastLine(),
    { UV_TREND_UINT8: [30] }, { statusForecastMid: 'uv' }, basaltEnv(), null, bakeEnv(NOW));
  assert.equal(decodeMidText(uv), '3');
});

test('distance slot packs km vs mi kind from distanceUnits', () => {
  const env = basaltEnv(); // health: true
  const sel = (u) => Object.assign(
    { statusForecastLeft: 'distance', healthMode: 'all' },
    u === undefined ? {} : { distanceUnits: u });
  const metric = statusLines.packLine(forecastLine(), {}, sel('metric'), env, null, bakeEnv(NOW));
  assert.equal(decodeLine(metric)[0].kind, catalog.KINDS.LIVE_DISTANCE);
  const imperial = statusLines.packLine(forecastLine(), {}, sel('imperial'), env, null, bakeEnv(NOW));
  assert.equal(decodeLine(imperial)[0].kind, catalog.KINDS.LIVE_DISTANCE_MI);
  const unset = statusLines.packLine(forecastLine(), {}, sel(undefined), env, null, bakeEnv(NOW));
  assert.equal(decodeLine(unset)[0].kind, catalog.KINDS.LIVE_DISTANCE); // defaults to km
  // Icon is the distance icon in both units.
  assert.equal(decodeLine(imperial)[0].icon, catalog.ICONS.DISTANCE);
  assert.equal(decodeLine(metric)[0].icon, catalog.ICONS.DISTANCE);
});

test('top line: mid defaults to live date; stored mid packs; date packs at edges too', () => {
  const topLine = catalog.LINES.filter(l => l.id === 'top')[0];
  const env = basaltEnv();
  const p = basePayload();
  // default (narrow): air quality / date / battery
  let slots = decodeLine(statusLines.packLine(topLine, p, baseSettings(), env, null, bakeEnv(NOW)));
  assert.deepEqual(slots.map(s => s.kind), [K.TEXT, K.LIVE_DATE, K.LIVE_BATTERY]);
  assert.equal(slots[0].icon, I.AQI);
  // and the emery flavor, which packLine has to take from the env rather than from
  // the flat table — an install that never opened the settings page has nothing
  // stored here, so this fallback IS what such a watch renders.
  const emeryEnv = Object.assign({}, env, { platform: 'emery', hr: true });
  slots = decodeLine(statusLines.packLine(topLine, p, baseSettings(), emeryEnv, null, bakeEnv(NOW)));
  assert.deepEqual(slots.map(s => s.kind), [K.LIVE_WEEK, K.LIVE_DATE, K.TEXT]);
  assert.equal(slots[2].icon, I.AQI);
  // stored mid selection packs as TEXT
  slots = decodeLine(statusLines.packLine(topLine, p,
    baseSettings({ statusTopMid: 'city' }), env, null, bakeEnv(NOW)));
  assert.equal(slots[1].kind, K.TEXT);
  assert.equal(slots[1].text, 'Saarbrücken');
  // 'date' in an edge slot packs like any slot — the middle-only gate fell with
  // custom layouts (the calendar can sit anywhere or be absent now).
  slots = decodeLine(statusLines.packLine(topLine, p,
    baseSettings({ statusTopLeft: 'date' }), env, null, bakeEnv(NOW)));
  assert.equal(slots[0].kind, K.LIVE_DATE);
});

test('city cap: 19 bytes in mid, 8 in edge, code-point safe', () => {
  const p = basePayload();
  p.CITY = 'Mönchengladbach-Ost'; // 20 UTF-8 bytes (o-umlaut = 2)
  const s = baseSettings({ statusRadarLeft: 'city' });
  statusLines.buildStatusLines(p, s, WATCH_BASALT, NOW);
  const forecast = decodeLine(p.STATUS_LINE_1_UINT8);
  assert.ok(forecast[1].len <= 19);
  assert.ok(forecast[1].text.length > 0);
  const radar = decodeLine(p.STATUS_LINE_2_UINT8);
  assert.ok(radar[0].len <= 8); // city in an edge slot
});

test('sun time formats 24h and 12h', () => {
  const p = basePayload();
  const t24 = statusLines.formatValue('sun', p, baseSettings());
  assert.match(t24, /^\d{1,2}:\d{2}$/);
  const t12 = statusLines.formatValue('sun', p,
    baseSettings({ axisTimeFormat: '12h', timeShowAmPm: true }));
  assert.match(t12, /^\d{1,2}:\d{2}[ap]$/);
  assert.ok(statusLines.utf8Encode(t12).length <= 7);
});

test('sun time mirrors leading-zero and AM/PM settings', () => {
  const p = basePayload();
  const localDate = new Date(1767258000 * 1000);
  const hour24 = localDate.getHours();
  const hour12 = hour24 % 12 || 12;
  const minute = String(localDate.getMinutes()).padStart(2, '0');
  const marker = hour24 < 12 ? 'a' : 'p';
  assert.equal(statusLines.formatValue('sun', p,
    baseSettings({ timeLeadingZero: true })), String(hour24).padStart(2, '0') + ':' + minute);
  assert.equal(statusLines.formatValue('sun', p,
    baseSettings({ axisTimeFormat: '12h', timeLeadingZero: true })),
    String(hour12).padStart(2, '0') + ':' + minute);
  assert.equal(statusLines.formatValue('sun', p,
    baseSettings({ axisTimeFormat: '12h', timeShowAmPm: true })),
    hour12 + ':' + minute + marker);
});

// Midnight sun / polar night: sun-events.js sends a pair five days apart that
// only tells the watch how to shade the chart. Neither event is a real sunrise
// or sunset, so the slot reads '--' rather than a made-up clock time.
test('sun slot reads -- for the polar day/night pair', () => {
  const sunEventsLib = require('../../../src/pkjs/weather/domain/sun-events.js');
  [new Date('2026-06-21T12:00:00Z'), new Date('2026-12-15T12:00:00Z')].forEach((now) => {
    const pair = sunEventsLib.nextSunEvents(now, 69.65, 18.96);
    const epochs = pair.map((e) => Math.round(e.date.getTime() / 1000));
    const p = Object.assign(basePayload(),
      { SUN_EVENTS: sunEvents(pair[0].type === 'sunrise' ? 0 : 1, epochs) });
    assert.equal(statusLines.formatValue('sun', p, baseSettings()), '--', now.toISOString());
  });
});

test('sun slot keeps a real pair\'s time, even one nearly a day apart', () => {
  // Tromso's last sunset before polar night (2026-11-27T10:56Z) and the
  // mirrored sunrise after it: 23 h 13 min apart, still a real next event.
  const p = Object.assign(basePayload(),
    { SUN_EVENTS: sunEvents(1, [1795777010, 1795860572]) });
  assert.match(statusLines.formatValue('sun', p, baseSettings()), /^\d{1,2}:\d{2}$/);
});

test('aqi slot renders the bare index from AQI_TREND head (leaf icon carries context)', () => {
  const payload = Object.assign(basePayload(), { AQI_TREND: [42, 50] });
  const settings = baseSettings({ statusForecastLeft: 'aqi' });
  statusLines.buildStatusLines(payload, settings, WATCH_BASALT, NOW);
  const slots = decodeLine(payload.STATUS_LINE_1_UINT8);
  assert.equal(slots[0].kind, K.TEXT);
  assert.equal(slots[0].icon, I.AQI);
  assert.equal(slots[0].text, '42');
});

test('aqi slot shows -- when AQI_TREND head is null or absent', () => {
  const nulls = Object.assign(basePayload(), { AQI_TREND: [null] });
  statusLines.buildStatusLines(nulls, baseSettings({ statusForecastLeft: 'aqi' }), WATCH_BASALT, NOW);
  assert.equal(decodeLine(nulls.STATUS_LINE_1_UINT8)[0].text, '--');

  const absent = basePayload(); // no AQI_TREND at all
  statusLines.buildStatusLines(absent, baseSettings({ statusForecastLeft: 'aqi' }), WATCH_BASALT, NOW);
  assert.equal(decodeLine(absent.STATUS_LINE_1_UINT8)[0].text, '--');
});

test('pollen slot emits POLLEN_TODAY verbatim with the pollen icon', () => {
  const payload = Object.assign(basePayload(), { POLLEN_TODAY: '2-3' });
  const settings = baseSettings({ provider: 'dwd', statusForecastLeft: 'pollen' });
  statusLines.buildStatusLines(payload, settings, WATCH_BASALT, NOW);
  const slot = decodeLine(payload.STATUS_LINE_1_UINT8)[0];
  assert.equal(statusLines.formatValue('pollen', payload, settings), '2-3');
  assert.equal(slot.kind, K.TEXT);
  assert.equal(slot.icon, I.POLLEN);
  assert.equal(slot.text, '2-3');
});

test('pollen slot shows -- when POLLEN_TODAY is null or absent', () => {
  const settings = baseSettings({ provider: 'dwd', statusForecastLeft: 'pollen' });
  const missing = basePayload();
  statusLines.buildStatusLines(missing, settings, WATCH_BASALT, NOW);
  assert.equal(decodeLine(missing.STATUS_LINE_1_UINT8)[0].text, '--');

  const nullValue = Object.assign(basePayload(), { POLLEN_TODAY: null });
  statusLines.buildStatusLines(nullValue, settings, WATCH_BASALT, NOW);
  assert.equal(decodeLine(nullValue.STATUS_LINE_1_UINT8)[0].text, '--');
});

test('every baked line validates against the caps', () => {
  const p = basePayload();
  statusLines.buildStatusLines(p, baseSettings(), WATCH_EMERY, NOW);
  ['STATUS_LINE_1_UINT8', 'STATUS_LINE_2_UINT8',
   'STATUS_LINE_3_UINT8', 'STATUS_LINE_4_UINT8'].forEach(k => {
    assert.ok(Array.isArray(p[k]), k + ' present');
    assert.ok(p[k].length >= 9 && p[k].length <= catalog.CAPS.LINE_MAX, k + ' size');
  });
});

test('week slot bakes as a LIVE_WEEK kind (watch renders it live, no baked text)', () => {
  const payload = basePayload();
  statusLines.buildStatusLines(payload, baseSettings({ statusForecastLeft: 'week' }), WATCH_BASALT, NOW);
  const slots = decodeLine(payload.STATUS_LINE_1_UINT8);
  assert.equal(slots[0].kind, K.LIVE_WEEK);
  assert.equal(slots[0].icon, I.NONE);
  assert.equal(slots[0].len, 0);
});

test('week slot bakes as phone-baked TEXT on aplite', () => {
  const payload = basePayload();
  statusLines.buildStatusLines(payload, baseSettings({ statusForecastLeft: 'week' }), WATCH_APLITE, NOW);
  const slots = decodeLine(payload.STATUS_LINE_1_UINT8);
  assert.equal(slots[0].kind, K.TEXT);
  assert.equal(slots[0].icon, I.NONE);
  // value is "W" + 1..53
  assert.match(slots[0].text, /^W([1-9]|[1-4][0-9]|5[0-3])$/);
});

test('isoWeek matches known ISO-8601 week numbers', () => {
  assert.equal(statusLines.isoWeek(new Date(2021, 0, 4)), 1);
  assert.equal(statusLines.isoWeek(new Date(2021, 0, 1)), 53); // belongs to 2020 (leap, Jan1=Wed)
  assert.equal(statusLines.isoWeek(new Date(2023, 0, 1)), 52); // Sun, belongs to 2022
  assert.equal(statusLines.isoWeek(new Date(2024, 0, 1)), 1);
  assert.equal(statusLines.isoWeek(new Date(2020, 11, 31)), 53);
});

test('pressure slot renders the rounded value with its unit (text-only icon id)', () => {
  const bytes = statusLines.packLine(
    catalog.LINES[1],
    { PRESSURE_TREND: [1013.4, 1014] },
    { statusRadarLeft: 'pressure', statusRadarMid: 'empty', statusRadarRight: 'empty' },
    { platform: 'basalt', color: true, health: true }, null, bakeEnv(NOW));
  assert.equal(bytes[0], catalog.KINDS.TEXT);
  // PRESSURE discriminates the slot from city on the wire (per-kind bold mode);
  // the watch never loads a glyph for it, so the slot still renders text-only.
  assert.equal(bytes[1], catalog.ICONS.PRESSURE);
  assert.equal(bytes[2], 7);
  assert.equal(Buffer.from(bytes.slice(3, 10)).toString('utf8'), '1013hPa');
});

test('pressure slot shows -- when PRESSURE_TREND is empty or absent', () => {
  for (const payload of [{ PRESSURE_TREND: [] }, {}]) {
    const bytes = statusLines.packLine(
      catalog.LINES[1], payload,
      { statusRadarLeft: 'pressure', statusRadarMid: 'empty', statusRadarRight: 'empty' },
      { platform: 'basalt', color: true, health: true }, null, bakeEnv(NOW));
    assert.equal(Buffer.from(bytes.slice(3, 3 + bytes[2])).toString('utf8'), '--');
  }
});

test('pressure text fits the 8-byte edge cap at every plausible value', () => {
  for (const hpa of [870, 999.6, 1013, 1050]) {
    const text = statusLines.formatValue('pressure', { PRESSURE_TREND: [hpa] }, {}, 'statusRadarLeft');
    assert.ok(statusLines.utf8Encode(text).length <= catalog.CAPS.EDGE_TEXT_MAX,
      `"${text}" exceeds EDGE_TEXT_MAX`);
  }
});

// Five of six providers (dwd/metno/openweathermap/tomorrowio/wunderground) zero-fill an
// unreported hour rather than null-filling it, so PRESSURE_TREND[0] === 0 is a common
// real-world case, not a hypothetical. The graph line already rejects 0 as implausible
// (forecast-series.pressurePermille) and turns itself off; the status slot must agree,
// not print a bogus "0hPa" as though it were a real reading.
test('pressure slot shows -- for an implausible current-hour value (provider zero-fill), not "0hPa"', () => {
  const text = statusLines.formatValue('pressure', { PRESSURE_TREND: [0, 1013] }, {}, 'statusRadarLeft');
  assert.equal(text, '--');
});

// DEW_TREND carries the provider's UNROUNDED °F value (Part 1 keeps full precision
// so the °C conversion rounds once, not twice), so the °F path has to round too --
// a raw 53.6 would otherwise render as the nonsense "53.6" in an 8-byte slot.
test('dew point renders as a bare rounded number in both units', () => {
  const p = { DEW_TREND: [53.6] }; // 53.6F = 12.0C
  assert.equal(statusLines.formatValue('dew', p, { temperatureUnits: 'c' }, 'statusRadarLeft'), '12');
  assert.equal(statusLines.formatValue('dew', p, { temperatureUnits: 'f' }, 'statusRadarLeft'), '54');
  // Negative readings keep their sign and stay bare (the droplets icon carries context).
  const cold = { DEW_TREND: [-4.3] }; // -4.3F = -20.2C
  assert.equal(statusLines.formatValue('dew', cold, { temperatureUnits: 'c' }, 'statusRadarLeft'), '-20');
  assert.equal(statusLines.formatValue('dew', cold, { temperatureUnits: 'f' }, 'statusRadarLeft'), '-4');
});

test('dew point degrades to -- when unsourced', () => {
  for (const payload of [{}, { DEW_TREND: [] }, { DEW_TREND: [null] }]) {
    assert.equal(statusLines.formatValue('dew', payload, { temperatureUnits: 'c' },
      'statusRadarLeft'), '--', JSON.stringify(payload));
    assert.equal(statusLines.formatValue('dew', payload, { temperatureUnits: 'f' },
      'statusRadarLeft'), '--', JSON.stringify(payload));
  }
});

test('dew point text fits the 8-byte edge cap at every plausible value', () => {
  // -60..100 °F spans every dew point the planet produces, in both units.
  for (let f = -60; f <= 100; f += 1) {
    for (const units of ['c', 'f']) {
      const text = statusLines.formatValue('dew', { DEW_TREND: [f] },
        { temperatureUnits: units }, 'statusRadarLeft');
      assert.ok(statusLines.utf8Encode(text).length <= catalog.CAPS.EDGE_TEXT_MAX,
        `"${text}" exceeds EDGE_TEXT_MAX (${f}F as ${units})`);
      assert.match(text, /^-?\d+$/, `"${text}" is not a bare number (${f}F as ${units})`);
    }
  }
});

test('dew point packs as TEXT under its own icon id, on aplite too', () => {
  const settings = {
    statusRadarLeft: 'dew', statusRadarMid: 'empty', statusRadarRight: 'empty',
    temperatureUnits: 'c'
  };
  for (const env of [{ platform: 'basalt', color: true, health: true },
                     { platform: 'aplite', color: false, health: false }]) {
    const bytes = statusLines.packLine(catalog.LINES[1], { DEW_TREND: [53.6] }, settings, env, null, bakeEnv(NOW));
    assert.equal(bytes[0], K.TEXT, env.platform + ' kind');
    // Its own icon id even though the glyph is optional: a TEXT slot with
    // ICON_NONE would inherit City's bold mode (status_threshold.h).
    assert.equal(bytes[1], I.DEWPOINT, env.platform + ' icon');
    assert.notEqual(bytes[1], I.NONE, env.platform + ' must not share City\'s id');
    assert.equal(Buffer.from(bytes.slice(3, 3 + bytes[2])).toString('utf8'), '12',
      env.platform + ' text');
  }
});

// --- The three weather slots from the Provider's other readings --------------
// Today's high and low (day-peaks.js TEMP_DAY_RANGE, °F), the humidity now, and this hour's
// amount of precipitation: '--' wherever the Provider sends none.
const WX_DEG = '\u00B0';
const WX_C = { temperatureUnits: 'c' };
// A TEMP_DAY_RANGE fetched on NOW's day: its pairs and the midnights that end them.
const wxDays = (today, tomorrow) => ({ today: today, tomorrow: tomorrow || null,
  ends: [new Date(2026, 5, 16).getTime() / 1000, new Date(2026, 5, 17).getTime() / 1000] });

test('Today\'s high and low: a mark before the high and one before the low, its own separator and Show unit', () => {
  const p = { TEMP_DAY_RANGE: wxDays([69.8, 51.8]) }; // 21 / 11 °C, 70 / 52 °F
  const H = catalog.MARK_HIGH, L = catalog.MARK_LOW;
  const mid = (payload, settings) => statusLines.formatValue('highLow', payload, settings, 'statusForecastMid', 19,
    undefined, undefined, undefined, bakeEnv(NOW));
  const edge = (payload, settings) => statusLines.formatValue('highLow', payload, settings, 'statusForecastLeft', 8,
    undefined, undefined, undefined, bakeEnv(NOW));
  const c = (settings) => Object.assign({}, WX_C, settings);
  assert.equal(mid(p, WX_C), H + '21|' + L + '11', 'the bar, tight and bare by default; no short form');
  assert.equal(mid(p, { temperatureUnits: 'f' }), H + '70|' + L + '52');
  assert.equal(mid(p, c({ highLowSlotUnit: true })), H + '21' + WX_DEG + '|' + L + '11' + WX_DEG,
    'Show unit: a degree on each');
  assert.equal(mid(p, c({ highLowSlotSeparator: 'slash', highLowSlotSeparatorSpaced: true })), H + '21 / ' + L + '11',
    'the separator selected, spaced');
  assert.equal(mid(p, c({ tempSlotUnit: true, tempSlotSeparator: 'slash', tempSlotSeparatorSpaced: true })),
    H + '21|' + L + '11', 'never the Temperature\'s settings');
  assert.equal(edge(p, c({ highLowSlotUnit: true })), H + '21|' + L + '11', 'an edge slot\'s 8 bytes hold no degrees');
  assert.equal(edge({ TEMP_DAY_RANGE: wxDays([10.4, -4]) }, WX_C), H + '-12' + L + '-20',
    'rounded once, in the display unit; the separator gives way at an edge');
  [{}, { TEMP_DAY_RANGE: null }, { TEMP_DAY_RANGE: wxDays([70]) }, { TEMP_DAY_RANGE: wxDays([70, null]) },
    { TEMP_DAY_RANGE: wxDays(null, [70, 50]) }, { TEMP_DAY_RANGE: [70, 50] }]
    .forEach((payload) => assert.equal(mid(payload, WX_C), '--', JSON.stringify(payload)));
});

test('Today\'s high and low shows the pair of the bake\'s own day, tomorrow\'s marked inside a night past midnight', () => {
  const p = { TEMP_DAY_RANGE: wxDays([69.8, 51.8], [64.4, 42.8]) }; // today 21 / 11 °C, tomorrow 18 / 6
  const at = (when, settings, cap) => statusLines.formatValue('highLow', p, Object.assign({}, WX_C, settings),
    'statusForecastMid', cap || 19, undefined, undefined, undefined, bakeEnv(when));
  const d = (day, hour) => new Date(2026, 5, day, hour, 0, 0);
  const pair = (high, low) => catalog.MARK_HIGH + high + '|' + catalog.MARK_LOW + low;
  assert.equal(at(new Date(2026, 5, 15, 23, 59, 59)), pair(21, 11), 'today\'s until midnight');
  assert.equal(at(d(16, 0)), pair(18, 6), 'then tomorrow\'s, the new today\'s');
  assert.equal(at(d(17, 0)), '--', 'the day after has none');
  // Battery saver from 22:00 to 07:00: nothing goes out from 22:00, so the bake then shows the night.
  const saver = { sleepNightEnabled: true, sleepStartHour: '22', sleepEndHour: '7' };
  assert.equal(at(d(15, 21), saver), pair(21, 11), 'before the window');
  assert.equal(at(d(15, 22), saver), '»' + pair(18, 6), 'inside it before midnight: tomorrow\'s, marked');
  assert.equal(at(d(15, 22), saver, 8), '»' + pair(18, 6), 'at an edge too: 8 bytes');
  assert.equal(at(d(16, 3), saver), pair(18, 6), 'after midnight: the new today\'s');
  assert.equal(at(d(15, 22), Object.assign({}, saver, { sleepEndHour: '0' })), pair(21, 11),
    'a window that closes at midnight lets the midnight bake out');
  assert.equal(at(d(15, 23), Object.assign({}, saver, { sleepStartHour: '0' })), pair(21, 11),
    'nor one from midnight on: the fetch that opens it brings the new day');
  assert.equal(at(d(15, 22), Object.assign({}, saver, { sleepNightEnabled: false })), pair(21, 11), 'saver off');
  assert.equal(statusLines.formatValue('highLow', { TEMP_DAY_RANGE: wxDays([69.8, 51.8]) }, Object.assign({}, WX_C, saver),
    'statusForecastMid', 19, undefined, undefined, undefined, bakeEnv(d(15, 22))),
    pair(21, 11), 'without tomorrow\'s pair, today\'s');
  assert.equal(statusLines.formatValue('highLow', { TEMP_DAY_RANGE: wxDays([69.8, 51.8], [10.4, -4]) },
    Object.assign({}, WX_C, saver), 'statusForecastLeft', 8, undefined, undefined, undefined, bakeEnv(d(15, 22))),
    catalog.MARK_HIGH + '-12' + catalog.MARK_LOW + '-20', 'a pair too long for the mark even with no separator: without it');
});

test('Humidity prints a whole percentage; -- without one', () => {
  const at = (code, payload) => statusLines.formatValue(code, payload, WX_C, 'statusForecastLeft', 8);
  assert.equal(at('humidity', { CURRENT_HUMIDITY: 83.4 }), '83%');
  assert.equal(at('humidity', { CURRENT_HUMIDITY: 100 }), '100%');
  [{}, { CURRENT_HUMIDITY: null }, { CURRENT_HUMIDITY: NaN }].forEach((payload) => {
    assert.equal(at('humidity', payload), '--', 'Yandex sends none');
  });
  // The Chance of precipitation and the Cloud cover are no slots: their codes have no text of
  // their own, whatever a payload holds.
  assert.equal(at('rainChance', { CURRENT_RAIN_CHANCE: 40, PRECIP_TREND_UINT8: [90] }), '--');
  assert.equal(at('cloud', { CURRENT_CLOUD: 74.6, CLOUD_TREND: [10] }), '--');
  assert.deepEqual(['CURRENT_RAIN_CHANCE', 'CURRENT_CLOUD'].filter((key) => statusLines.SOURCE_KEYS.indexOf(key) !== -1),
    [], 'nor does the status snapshot keep them');
});

test('Precipitation amount prints this hour\'s mm to a tenth; -- for a weather model with none', () => {
  const at = (payload) => statusLines.formatValue('rainAmount', payload, WX_C, 'statusForecastLeft', 8);
  assert.equal(at({ CURRENT_RAIN_AMOUNT: 12 }), '1.2mm', 'tenths of a mm');
  assert.equal(at({ CURRENT_RAIN_AMOUNT: 3 }), '0.3mm');
  assert.equal(at({ CURRENT_RAIN_AMOUNT: 0 }), '0mm', 'a dry hour');
  assert.equal(at({ CURRENT_RAIN_AMOUNT: 100 }), '10.0mm');
  assert.equal(at({ CURRENT_RAIN_AMOUNT: 255 }), '25.5mm', 'the byte\'s cap, 6 bytes');
  assert.equal(at({ CURRENT_RAIN_AMOUNT: null, RAIN_TREND_UINT8: [] }), '--',
    'an Open-Meteo weather model without an amount');
  assert.equal(at({}), '--');
});

/**
 * One slot of a packed line, walked as status_line.c walks it.
 * @param {number[]} bytes A packed line. @param {number} index The slot, 0..2.
 * @returns {{kind: number, icon: number, text: string}}
 */
function slotOfLine(bytes, index) {
  let off = 0;
  for (let i = 0; i < index; i++) { off += 3 + bytes[off + 2]; }
  return { kind: bytes[off], icon: bytes[off + 1],
    text: Buffer.from(bytes.slice(off + 3, off + 3 + bytes[off + 2])).toString('utf8') };
}

test('the three weather slots pack as TEXT under the glyph whose Bold they take; none on aplite', () => {
  const settings = { statusRadarLeft: 'highLow', statusRadarMid: 'humidity', statusRadarRight: 'rainAmount',
    temperatureUnits: 'c' };
  const payload = { TEMP_DAY_RANGE: wxDays([69.8, 51.8]), CURRENT_HUMIDITY: 56, CURRENT_RAIN_AMOUNT: 2 };
  const env = { platform: 'emery', color: true, health: true, radar: true, highLow: true };
  const line = (s, onWatch) => {
    const bytes = statusLines.packLine(catalog.LINES[1], payload, s, onWatch || env, null, bakeEnv(NOW));
    return [0, 1, 2].map((i) => slotOfLine(bytes, i));
  };
  const pair = catalog.MARK_HIGH + '21|' + catalog.MARK_LOW + '11';
  assert.deepEqual(line(settings), [{ kind: K.TEXT, icon: I.TEMP, text: pair },
    { kind: K.TEXT, icon: I.DEWPOINT, text: '56%' }, { kind: K.TEXT, icon: I.COND_RAIN, text: '0.2mm' }]);
  assert.deepEqual(line(Object.assign({}, settings, { statusRadarLeft: 'rainAmount', statusRadarMid: 'humidity',
    statusRadarRight: 'highLow' })), [{ kind: K.TEXT, icon: I.COND_RAIN, text: '0.2mm' },
    { kind: K.TEXT, icon: I.DEWPOINT, text: '56%' }, { kind: K.TEXT, icon: I.TEMP, text: pair }]);
  // The Chance of precipitation and the Cloud cover are no slots: a slot that still holds one packs
  // Empty, as the watch showed it before the migration emptied it.
  assert.deepEqual(line(Object.assign({}, settings, { statusRadarLeft: 'rainChance', statusRadarMid: 'cloud' })),
    [{ kind: K.EMPTY, icon: I.NONE, text: '' }, { kind: K.EMPTY, icon: I.NONE, text: '' },
      { kind: K.TEXT, icon: I.COND_RAIN, text: '0.2mm' }]);
  // Today's high and low only on the Pebble Time 2: elsewhere its slot packs empty.
  const basalt = line(settings, { platform: 'basalt', color: true, health: true, radar: true, highLow: false });
  assert.deepEqual(basalt[0], { kind: K.EMPTY, icon: I.NONE, text: '' });
  assert.deepEqual(basalt.slice(1), [{ kind: K.TEXT, icon: I.DEWPOINT, text: '56%' },
    { kind: K.TEXT, icon: I.COND_RAIN, text: '0.2mm' }]);
  const aplite = statusLines.packLine(catalog.LINES[1], payload, settings,
    { platform: 'aplite', color: false, health: false }, null, bakeEnv(NOW));
  assert.deepEqual(aplite, [K.EMPTY, I.NONE, 0, K.EMPTY, I.NONE, 0, K.EMPTY, I.NONE, 0]);
});

// --- Wind-direction sentinel -------------------------------------------------
// Wire contract: ONE trailing byte, 0x01 + sector, sector 0..15 = 16 compass
// points of 22.5°, sector 0 = the arrow points NORTH (screen up), counted
// CLOCKWISE, and ALREADY flipped downwind by the phone -- the watch never sees
// the meteorological "comes from" convention. Bytes < 0x80 are valid UTF-8, so
// the arrow rides inside the slot's already-paid-for text bytes for 0 wire cost.
const SENTINEL_BASE = 0x01;

// The raw value bytes of one slot, walking the [kind, icon, len, ...value]
// triples the way status_line.c does. decodeLine() cannot serve here: the
// sentinel is a control byte, not text.
function sliceSlot(bytes, index) {
  let off = 0;
  for (let i = 0; i < index; i++) { off += 3 + bytes[off + 2]; }
  return bytes.slice(off + 3, off + 3 + bytes[off + 2]);
}

function tailByte(slotBytes) { return slotBytes[slotBytes.length - 1]; }

function radarLine() {
  return catalog.LINES.filter(l => l.id === 'radar')[0];
}

// Pack the radar line with one item in the LEFT slot and read that slot back raw.
function slotBytesFor(code, payload, settings, env) {
  const s = Object.assign({
    statusRadarLeft: code, statusRadarMid: 'empty', statusRadarRight: 'empty',
    windUnits: 'kph', temperatureUnits: 'c'
  }, settings || {});
  return sliceSlot(statusLines.packLine(radarLine(), payload, s, env || basaltEnv(), null, bakeEnv(NOW)), 0);
}

// The same, in the MID slot — the roomy 19-byte cap rather than the 8-byte edge.
function midSlotBytesFor(code, payload, settings, env) {
  const s = Object.assign({
    statusRadarLeft: 'empty', statusRadarMid: code, statusRadarRight: 'empty',
    windUnits: 'kph', temperatureUnits: 'c'
  }, settings || {});
  return sliceSlot(statusLines.packLine(radarLine(), payload, s, env || basaltEnv(), null, bakeEnv(NOW)), 1);
}

function assertPlainText(slotBytes, expected, message) {
  assert.equal(Buffer.from(slotBytes).toString('utf8'), expected, message);
  slotBytes.forEach((b) => assert.ok(b >= 0x20,
    (message || '') + ' — unexpected control byte ' + b));
}

test('a westerly (from 270) points east: sector 4', () => {
  const slot = slotBytesFor('wind', { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [270] },
    { windSlotDirection: true });
  assert.equal(Buffer.from(slot.slice(0, slot.length - 1)).toString('utf8'), '17kph');
  assert.equal(tailByte(slot), SENTINEL_BASE + 4);
});

test('a north wind (from 0) points south: sector 8', () => {
  const slot = slotBytesFor('wind', { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [0] },
    { windSlotDirection: true });
  assert.equal(tailByte(slot), SENTINEL_BASE + 8);
});

test('every bearing yields a byte inside 0x01..0x10 — round() never wraps to 16', () => {
  // 350 is the case the reviewer flagged: it must not round out of the sector
  // range. The real wrap lives at downwind >= 348.75, i.e. a "from" in
  // [168.75, 180) -- 170 flips to 350 and must come back as sector 0, not 16.
  assert.equal(tailByte(slotBytesFor('wind',
    { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [350] }, { windSlotDirection: true })),
    SENTINEL_BASE + 8, 'from 350 flips to 170 -> sector 8');
  assert.equal(tailByte(slotBytesFor('wind',
    { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [170] }, { windSlotDirection: true })),
    SENTINEL_BASE, 'from 170 flips to 350 -> sector 0, never 16');
  // Met.no reports one decimal, so non-integer bearings are real traffic.
  for (let from = 0; from < 360; from += 0.1) {
    const b = tailByte(slotBytesFor('wind',
      { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [Math.round(from * 10) / 10] },
      { windSlotDirection: true }));
    assert.ok(b >= 0x01 && b <= 0x10, `bearing ${from} produced byte ${b}`);
  }
});

test('no sentinel when the toggle is off', () => {
  assertPlainText(slotBytesFor('wind',
    { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [270] }, {}), '17kph', 'absent toggle');
  assertPlainText(slotBytesFor('wind',
    { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [270] }, { windSlotDirection: false }),
    '17kph', 'toggle off');
});

test('no sentinel when the bearing is unsourced', () => {
  for (const trend of [undefined, [], [null]]) {
    const payload = { WIND_TREND_UINT8: [17] };
    if (trend !== undefined) { payload.WIND_DIR_TREND = trend; }
    assertPlainText(slotBytesFor('wind', payload, { windSlotDirection: true }),
      '17kph', JSON.stringify(trend));
  }
});

// The speed and the bearing fail INDEPENDENTLY: a provider can report a bearing
// for an hour whose speed is missing. An arrow beside a dead reading would read
// as live data next to nothing.
test('no sentinel when the slot text is --', () => {
  assertPlainText(slotBytesFor('wind', { WIND_DIR_TREND: [270] },
    { windSlotDirection: true }), '--', 'speed missing, bearing present');
  assertPlainText(slotBytesFor('gust', { WIND_DIR_TREND: [270] },
    { gustSlotDirection: true }), '--', 'gust speed missing');
});

test('never sent to aplite (its lean status-row twin would draw a glyph box)', () => {
  assertPlainText(slotBytesFor('wind',
    { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [270] }, { windSlotDirection: true },
    { platform: 'aplite', color: false, health: false }), '17kph');
});

test('the gust slot obeys gustSlotDirection, not windSlotDirection', () => {
  const payload = { GUST_TREND_UINT8: [48], WIND_DIR_TREND: [270] };
  assert.equal(tailByte(slotBytesFor('gust', payload, { gustSlotDirection: true })),
    SENTINEL_BASE + 4, 'own toggle on');
  assertPlainText(slotBytesFor('gust', payload,
    { windSlotDirection: true, gustSlotDirection: false }), '48kph',
    'the wind toggle must not reach the gust slot');
  // ...and the reverse: the gust toggle must not reach the wind slot.
  assertPlainText(slotBytesFor('wind',
    { WIND_TREND_UINT8: [17], WIND_DIR_TREND: [270] },
    { gustSlotDirection: true, windSlotDirection: false }), '17kph');
});

test('no other slot kind ever gets a sentinel', () => {
  const both = { windSlotDirection: true, gustSlotDirection: true };
  const payload = {
    CURRENT_TEMP: 68, CITY: 'Berlin', UV_TREND_UINT8: [64],
    PRESSURE_TREND: [1013], DEW_TREND: [53.6], AQI_TREND: [42],
    WIND_DIR_TREND: [270]
  };
  const expected = {
    temp: '20', city: 'Berlin', uv: '6', pressure: '1013hPa', dew: '12', aqi: '42'
  };
  Object.keys(expected).forEach((code) => {
    assertPlainText(slotBytesFor(code, payload, both), expected[code], code);
  });
});

test('the sentinel never pushes a slot past its 8-byte edge cap', () => {
  for (const unit of ['kph', 'mph', 'knots']) {
    for (let v = 0; v <= 255; v += 1) {
      const slot = slotBytesFor('wind', { WIND_TREND_UINT8: [v], WIND_DIR_TREND: [180] },
        { windUnits: unit, windSlotDirection: true });
      assert.ok(slot.length <= catalog.CAPS.EDGE_TEXT_MAX,
        `${v} ${unit} overflows the 8-byte edge cap (${slot.length} B)`);
      // from 180 flips to downwind 0 -> sector 0 -> 0x01, and it must survive
      // every speed: the guard only drops it if the text already fills the cap.
      assert.equal(tailByte(slot), SENTINEL_BASE, `${v} ${unit} lost its arrow`);
    }
  }
});

// --- Per-kind "Show unit" toggles --------------------------------------------
// Six slots whose text the PHONE bakes each carry their own unit switch. The
// four watch-formatted slots (distance, heart rate, sleep, battery %) are out of
// scope: their flag would have to ride the wire.
//
// The DEFAULTS are chosen so nothing changes appearance until a user flips a
// switch — the four slots that show a unit today default ON, the two bare ones
// default OFF — and the "absent setting" test below is what pins that.
//
// Temperature and dew point get the DEGREE SIGN ALONE (U+00B0, TWO UTF-8 bytes),
// never '°C'/'°F': the letter would duplicate the global temperature-unit
// setting, and those two bytes are what makes the 8-byte edge cap interesting.
const DEG = '°';

// A YYYY-MM-DD target n whole local days from NOW, the time these bakes run at.
function daysAheadDate(n) {
  const d = new Date(NOW.getTime());
  d.setDate(d.getDate() + n);
  const p2 = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

const UNIT_CASES = [
  { code: 'wind', key: 'windSlotUnit', on: true,
    payload: { WIND_TREND_UINT8: [12] }, withUnit: '12kph', bare: '12' },
  { code: 'gust', key: 'gustSlotUnit', on: true,
    payload: { GUST_TREND_UINT8: [24] }, withUnit: '24kph', bare: '24' },
  { code: 'pressure', key: 'pressureSlotUnit', on: true,
    payload: { PRESSURE_TREND: [1013] }, withUnit: '1013hPa', bare: '1013' },
  { code: 'countdown', key: 'countdownSlotUnit', on: true,
    payload: {}, extra: () => ({ statusRadarLeftCountdown: daysAheadDate(5) }),
    withUnit: '5d', bare: '5' },
  { code: 'temp', key: 'tempSlotUnit', on: false,
    payload: { CURRENT_TEMP: 53.6 }, withUnit: '12' + DEG, bare: '12' },
  { code: 'dew', key: 'dewSlotUnit', on: false,
    payload: { DEW_TREND: [53.6] }, withUnit: '12' + DEG, bare: '12' }
];

// One case's slot text, with `override` merged over the case's own settings.
function unitText(c, override) {
  const settings = Object.assign(baseSettings(),
    c.extra ? c.extra() : {}, override || {});
  return statusLines.formatValue(c.code, c.payload, settings, 'statusRadarLeft', undefined,
    undefined, undefined, undefined, bakeEnv(NOW));
}

test('every unit-bearing slot appends its unit only when its own toggle is on', () => {
  UNIT_CASES.forEach((c) => {
    assert.equal(unitText(c, { [c.key]: true }), c.withUnit, c.code + ' on');
    assert.equal(unitText(c, { [c.key]: false }), c.bare, c.code + ' off');
  });
});

test('an ABSENT unit setting renders exactly what this build renders today', () => {
  // A settings blob written before the feature has none of these keys. Each slot
  // must fall back to its own default: wind/gust/pressure/countdown keep their
  // unit, temp/dew stay bare. Anything else is a silent appearance change on
  // upgrade for every existing user.
  UNIT_CASES.forEach((c) => {
    assert.equal(unitText(c, {}), c.on ? c.withUnit : c.bare,
      c.code + ': absent must mean ' + c.on);
    assert.equal(unitText(c, { [c.key]: undefined }), c.on ? c.withUnit : c.bare,
      c.code + ': explicit undefined is still absent');
  });
});

test('one slot\'s unit toggle never reaches another slot', () => {
  // All six keys forced the WRONG way round: every default-on slot off, every
  // default-off slot on. Each case must follow its own key, not a neighbour's.
  const crossed = {};
  UNIT_CASES.forEach((c) => { crossed[c.key] = !c.on; });
  UNIT_CASES.forEach((c) => {
    assert.equal(unitText(c, crossed), c.on ? c.bare : c.withUnit, c.code);
  });
});

test('countdown "now" and "--" carry no unit in either toggle state', () => {
  const now = new Date(2028, 1, 28, 17, 45);
  [true, false, undefined].forEach((flag) => {
    assert.equal(statusLines.formatCountdown('2028-02-28', now, flag), 'now',
      'today, showUnit=' + flag);
    assert.equal(statusLines.formatCountdown('2028-02-27', now, flag), '--',
      'passed, showUnit=' + flag);
  });
  // ...and through formatValue, where the target date is today by default.
  const s = baseSettings({ countdownSlotUnit: true });
  assert.equal(statusLines.formatValue('countdown', {}, s, 'statusRadarLeft', undefined,
    undefined, undefined, undefined, bakeEnv(NOW)), 'now');
});

test('an unavailable reading stays "--" with the unit on', () => {
  // '--' is the absence marker, not a value: '--kph' or '--°' would read as a
  // measurement of nothing.
  const on = {
    windSlotUnit: true, gustSlotUnit: true, pressureSlotUnit: true,
    tempSlotUnit: true, dewSlotUnit: true
  };
  const empty = {};
  ['wind', 'gust', 'pressure', 'temp', 'dew'].forEach((code) => {
    assert.equal(statusLines.formatValue(code, empty, baseSettings(on),
      'statusRadarLeft'), '--', code);
  });
});

// THE HARD CASE. Show unit answers in every Value selection, Both included: a pair
// carries the degree on both readings ('20°|10°') -- but '-12°|-10°' is 11 bytes and
// '20°|10°' 9, past an edge slot's 8. utf8Truncate would chop the second reading
// ('-12°|-1'), a wrong number that looks like a right one, so a pair that cannot
// hold its degrees prints bare instead -- the wind unit's own "when it fits" rule.
test('both-mode carries the degree on both readings while the pair fits the slot', () => {
  const wide = Object.assign(basePayload(), { CURRENT_TEMP: 10, FEELS_CURRENT: 14 });
  const narrow = Object.assign(basePayload(), { CURRENT_TEMP: 68, FEELS_CURRENT: 50 });
  const single = Object.assign(basePayload(), { CURRENT_TEMP: 46, FEELS_CURRENT: 42 });
  const s = baseSettings({ tempSlotDisplay: 'both', tempSlotUnit: true });

  // A middle slot has the room: every pair takes its degrees.
  assert.equal(statusLines.formatValue('temp', wide, s, 'statusForecastMid',
    catalog.CAPS.MID_TEXT_MAX), '-12' + DEG + '|-10' + DEG);
  assert.equal(statusLines.formatValue('temp', narrow, s, 'statusForecastMid',
    catalog.CAPS.MID_TEXT_MAX), '20' + DEG + '|10' + DEG);
  // An edge slot holds them for single-digit readings ('8°|6°', 7 bytes)...
  assert.equal(statusLines.formatValue('temp', single, s, 'statusRadarLeft',
    catalog.CAPS.EDGE_TEXT_MAX), '8' + DEG + '|6' + DEG);
  assertPlainText(slotBytesFor('temp', single, s), '8' + DEG + '|6' + DEG, 'packed edge slot');
  // ...and prints a wider pair bare rather than truncated.
  assert.equal(statusLines.formatValue('temp', wide, s, 'statusRadarLeft',
    catalog.CAPS.EDGE_TEXT_MAX), '-12|-10');
  assertPlainText(slotBytesFor('temp', wide, s), '-12|-10', 'packed edge slot');
  assert.equal(statusLines.formatValue('temp', narrow, s, 'statusRadarLeft'), '20|10');
  // Off, a pair never takes one, whatever the room.
  assert.equal(statusLines.formatValue('temp', narrow,
    baseSettings({ tempSlotDisplay: 'both', tempSlotUnit: false }), 'statusForecastMid',
    catalog.CAPS.MID_TEXT_MAX), '20|10');
});

test('the other two temp modes still take the degree when it is switched on', () => {
  const p = Object.assign(basePayload(), { CURRENT_TEMP: 68, FEELS_CURRENT: 50 });
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'actual', tempSlotUnit: true }), 'statusRadarLeft'),
    '20' + DEG);
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'feels', tempSlotUnit: true }), 'statusRadarLeft'),
    '10' + DEG);
});

// --- the two-value slots' presentation (status-pair.js) ---------------------
// Temp 'both' and UV 'both' take a per-kind separator and order, UV a next-day
// mark too. test/status-bars/domain/status-pair.test.js covers the full matrix; these pin the BAKE:
// formatValue hands the slot's own cap down (so a styled pair too wide for a
// corner falls back to its default separator there and nowhere else), packLine ships the
// result, and every mode that shows ONE value ignores the pair settings.
const EDGE_CAP = catalog.CAPS.EDGE_TEXT_MAX;
const MID_CAP = catalog.CAPS.MID_TEXT_MAX;
const RAQUO = '»';

test('the temp pair bakes in the chosen order, separator and spacing', () => {
  const p = Object.assign(basePayload(), { FEELS_CURRENT: 50 });   // 20C / 10C
  const s = baseSettings({ tempSlotDisplay: 'both', tempSlotSeparator: 'brackets',
    tempSlotOrder: 'feels' });
  assert.equal(statusLines.formatValue('temp', p, s, 'statusRadarLeft', EDGE_CAP), '10(20)');
  assertPlainText(slotBytesFor('temp', p, s), '10(20)', 'packed edge slot');
  const spaced = Object.assign({}, s, { tempSlotSeparatorSpaced: true });
  assert.equal(statusLines.formatValue('temp', p, spaced, 'statusRadarLeft', EDGE_CAP),
    '10 (20)');
  assertPlainText(slotBytesFor('temp', p, spaced), '10 (20)', 'packed edge slot, spaced');
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'both', tempSlotSeparator: 'custom',
      tempSlotSeparatorCustom: ', ' }), 'statusRadarLeft', EDGE_CAP), '20, 10');
});

test('a spaced temp pair too wide for an edge slot drops its spaces there only', () => {
  const p = Object.assign(basePayload(), { CURRENT_TEMP: 10, FEELS_CURRENT: 14 });  // -12C/-10C
  const s = baseSettings({ tempSlotDisplay: 'both', tempSlotSeparatorSpaced: true });
  // Never utf8Truncate's '-12 / -1': a clipped reading looks like a real one.
  assertPlainText(slotBytesFor('temp', p, s), '-12|-10', 'edge: 9 B spaced, tight instead');
  assertPlainText(midSlotBytesFor('temp', p, s), '-12 | -10', 'mid: 19 B of room');
  assertPlainText(slotBytesFor('temp', p, Object.assign({ tempSlotOrder: 'feels' }, s)),
    '-10|-12', 'the fallback keeps the order');
  // The spaces go, the user's separator stays: '-12(-10)' is exactly 8 B.
  const brackets = Object.assign({ tempSlotSeparator: 'brackets' }, s);
  assertPlainText(slotBytesFor('temp', p, brackets), '-12(-10)', 'edge: brackets kept');
  assertPlainText(midSlotBytesFor('temp', p, brackets), '-12 (-10)', 'mid: spaced');
  // No cap passed = the narrow edge slot, withUnit's convention.
  assert.equal(statusLines.formatValue('temp', p, s, 'statusRadarLeft'), '-12|-10');
  // Too wide even tight ('-12ÿÿ-10' is 10 B): the last resort is temperature's
  // default separator, the bar, never the slash.
  const custom = Object.assign({ tempSlotSeparator: 'custom', tempSlotSeparatorCustom: 'ÿÿ' }, s);
  assertPlainText(slotBytesFor('temp', p, custom), '-12|-10', 'edge: the bar');
  assertPlainText(midSlotBytesFor('temp', p, custom), '-12 ÿÿ -10', 'mid: as picked');
});

test('a styled both-mode temp takes the degree inside the user\'s separator', () => {
  const p = Object.assign(basePayload(), { FEELS_CURRENT: 50 });
  const s = baseSettings({ tempSlotDisplay: 'both', tempSlotUnit: true,
    tempSlotSeparatorSpaced: true });
  assert.equal(statusLines.formatValue('temp', p, s, 'statusForecastMid', MID_CAP),
    '20' + DEG + ' | 10' + DEG);
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings({ tempSlotDisplay: 'both', tempSlotUnit: true, tempSlotSeparator: 'brackets',
      tempSlotOrder: 'feels' }), 'statusForecastMid', MID_CAP), '10' + DEG + '(20' + DEG + ')');
});

test('the single-value temp modes and the missing-feels fallback ignore the pair settings', () => {
  const p = Object.assign(basePayload(), { FEELS_CURRENT: 50 });
  const style = { tempSlotSeparator: 'brackets', tempSlotOrder: 'feels', tempSlotUnit: true };
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings(Object.assign({ tempSlotDisplay: 'actual' }, style)), 'statusRadarLeft'),
    '20' + DEG);
  assert.equal(statusLines.formatValue('temp', p,
    baseSettings(Object.assign({ tempSlotDisplay: 'feels' }, style)), 'statusRadarLeft'),
    '10' + DEG);
  // FEELS_CURRENT missing: 'both' is the actual temp alone, never '(20)' or '20 (',
  // with the degree Show unit asks for.
  assert.equal(statusLines.formatValue('temp', basePayload(),
    baseSettings(Object.assign({ tempSlotDisplay: 'both' }, style)), 'statusRadarLeft'),
    '20' + DEG);
});

test('every temp pair preset fits the edge slot untruncated, across the planet\'s range', () => {
  for (let f = -80; f <= 140; f += 1) {
    for (const units of ['c', 'f']) {
      for (const sep of ['slash', 'brackets', 'dot', 'bar', 'custom']) {
        for (const spaced of [false, true]) {
          for (const order of ['actual', 'feels']) {
            for (const unit of [false, true]) {
              const text = statusLines.formatValue('temp',
                { CURRENT_TEMP: f, FEELS_CURRENT: f - 8 },
                baseSettings({ temperatureUnits: units, tempSlotDisplay: 'both',
                  tempSlotSeparator: sep, tempSlotOrder: order, tempSlotSeparatorSpaced: spaced,
                  tempSlotSeparatorCustom: 'ÿÿ', tempSlotUnit: unit }), 'statusRadarLeft', EDGE_CAP);
              assert.ok(statusLines.utf8Encode(text).length <= EDGE_CAP,
                `"${text}" exceeds EDGE_TEXT_MAX (${f}F ${units} ${sep} ${spaced} ${order} ${unit})`);
            }
          }
        }
      }
    }
  }
});

test('the UV pair bakes in the chosen order, separator and next-day mark', () => {
  const late = uvDayPayload({ UV_TREND_UINT8: [0, 0], UV_DAY_PEAKS: [0, 60] });   // 0/»6
  const s = baseSettings({ uvSlotDisplay: 'both', uvSlotOrder: 'max', uvSlotSeparator: 'bar',
    uvSlotNextDayMark: 'star' });
  assert.equal(statusLines.formatValue('uv', late, s, 'statusRadarLeft', EDGE_CAP), '6*|0');
  assertPlainText(slotBytesFor('uv', late, s), '6*|0', 'packed edge slot');
  // Today's peak is never marked, whatever the setting.
  assert.equal(statusLines.formatValue('uv', uvDayPayload(), s, 'statusRadarLeft', EDGE_CAP),
    '7|2');
});

test('the next-day mark applies to the lone peak in max mode', () => {
  const late = uvDayPayload({ UV_TREND_UINT8: [0, 0], UV_DAY_PEAKS: [0, 60] });
  const max = (mark) => statusLines.formatValue('uv', late,
    baseSettings({ uvSlotDisplay: 'max', uvSlotNextDayMark: mark }), 'statusRadarLeft', EDGE_CAP);
  assert.equal(max(undefined), RAQUO + '6', 'absent: today\'s »');
  assert.equal(max('gt'), '>6');
  assert.equal(max('plus'), '+6');
  assert.equal(max('star'), '6*');
  assert.equal(max('none'), '6');
});

test('a styled UV pair too wide for an edge slot narrows step by step, order and mark kept', () => {
  const p = uvDayPayload({ UV_TREND_UINT8: [110], UV_DAY_PEAKS: [110, 120] });   // 11/»12
  const s = baseSettings({ uvSlotDisplay: 'both', uvSlotSeparator: 'brackets',
    uvSlotOrder: 'max', uvSlotSeparatorSpaced: true });
  assertPlainText(slotBytesFor('uv', p, s), RAQUO + '12(11)',
    'edge: "»12 (11)" is 9 B, so the spaces go and the brackets stay');
  assertPlainText(midSlotBytesFor('uv', p, s), RAQUO + '12 (11)', 'mid');
  // Only a pair too wide even tight takes the slash: '»12ÿÿ11' is 10 B.
  const custom = Object.assign({}, s, { uvSlotSeparator: 'custom', uvSlotSeparatorCustom: 'ÿÿ' });
  assertPlainText(slotBytesFor('uv', p, custom), RAQUO + '12/11', 'edge: the slash');
  assertPlainText(midSlotBytesFor('uv', p, custom), RAQUO + '12 ÿÿ 11', 'mid');
});

test('the current UV mode and the no-peak fallback ignore the pair settings', () => {
  const style = { uvSlotSeparator: 'brackets', uvSlotOrder: 'max', uvSlotNextDayMark: 'star' };
  assert.equal(statusLines.formatValue('uv', uvDayPayload(),
    baseSettings(Object.assign({ uvSlotDisplay: 'current' }, style)), 'statusRadarLeft'), '2');
  const noPeaks = uvDayPayload(); delete noPeaks.UV_DAY_PEAKS;
  assert.equal(statusLines.formatValue('uv', noPeaks,
    baseSettings(Object.assign({ uvSlotDisplay: 'both' }, style)), 'statusRadarLeft'), '2',
    'never "(2)" or "2 ()"');
});

test('no unit ever pushes a slot past its 8-byte edge cap', () => {
  const fits = (text, what) => assert.ok(
    statusLines.utf8Encode(text).length <= catalog.CAPS.EDGE_TEXT_MAX,
    `"${text}" exceeds EDGE_TEXT_MAX (${what})`);

  // Wind + gust: the whole uint8 wire range in all three units.
  for (const unit of ['kph', 'mph', 'knots']) {
    for (let v = 0; v <= 255; v += 1) {
      fits(statusLines.formatValue('wind', { WIND_TREND_UINT8: [v] },
        baseSettings({ windUnits: unit, windSlotUnit: true }), 'statusRadarLeft'),
        `wind ${v} ${unit}`);
      fits(statusLines.formatValue('gust', { GUST_TREND_UINT8: [v] },
        baseSettings({ windUnits: unit, gustSlotUnit: true }), 'statusRadarLeft'),
        `gust ${v} ${unit}`);
    }
  }
  // Pressure: the full plausibility window (800..1100 hPa).
  for (let hpa = 800; hpa <= 1100; hpa += 1) {
    fits(statusLines.formatValue('pressure', { PRESSURE_TREND: [hpa] },
      baseSettings({ pressureSlotUnit: true }), 'statusRadarLeft'), `${hpa} hPa`);
  }
  // Temperature + dew: -80..140 °F covers the planet, in both display units,
  // and the temp slot in all three display modes.
  for (let f = -80; f <= 140; f += 1) {
    for (const units of ['c', 'f']) {
      for (const mode of ['actual', 'feels', 'both']) {
        fits(statusLines.formatValue('temp',
          { CURRENT_TEMP: f, FEELS_CURRENT: f - 8 },
          baseSettings({ temperatureUnits: units, tempSlotDisplay: mode,
                         tempSlotUnit: true }), 'statusRadarLeft'),
          `temp ${f}F ${units} ${mode}`);
      }
      fits(statusLines.formatValue('dew', { DEW_TREND: [f] },
        baseSettings({ temperatureUnits: units, dewSlotUnit: true }),
        'statusRadarLeft'), `dew ${f}F ${units}`);
    }
  }
  // Countdown: today out to the far end of the four-digit year the picker allows.
  const now = new Date(2026, 0, 1);
  for (const target of ['2026-01-02', '2026-04-11', '2029-01-01', '9999-12-31']) {
    fits(statusLines.formatCountdown(target, now, true), 'countdown ' + target);
  }
});

test('the direction arrow still rides along when the wind unit is off', () => {
  const slot = slotBytesFor('wind', { WIND_TREND_UINT8: [12], WIND_DIR_TREND: [270] },
    { windSlotDirection: true, windSlotUnit: false });
  assert.equal(Buffer.from(slot.slice(0, slot.length - 1)).toString('utf8'), '12',
    'bare number, arrow byte stripped');
  assert.equal(tailByte(slot), SENTINEL_BASE + 4, 'westerly still points east');
  // Both toggles, every speed and unit: the arrow survives with the unit either way.
  for (const unit of ['kph', 'mph', 'knots']) {
    for (const showUnit of [true, false]) {
      for (let v = 0; v <= 255; v += 1) {
        const s = slotBytesFor('wind',
          { WIND_TREND_UINT8: [v], WIND_DIR_TREND: [180] },
          { windUnits: unit, windSlotDirection: true, windSlotUnit: showUnit });
        assert.ok(s.length <= catalog.CAPS.EDGE_TEXT_MAX,
          `${v} ${unit} unit=${showUnit} overflows (${s.length} B)`);
        assert.equal(tailByte(s), SENTINEL_BASE,
          `${v} ${unit} unit=${showUnit} lost its arrow`);
      }
    }
  }
});

test('the wind unit gives way only to an arrow the slot actually draws', () => {
  // '12/30kph' is exactly an edge slot's 8 bytes: the unit leaves the arrow its
  // byte where the arrow is drawn, and keeps it where none is (aplite has no
  // arrow; no bearing, no arrow).
  const both = { windSlotDisplay: 'both', windSlotUnit: true, windSlotDirection: true };
  const payload = { WIND_TREND_UINT8: [12], WIND_DAY_PEAKS: [30, 20, 0], WIND_DIR_TREND: [270] };
  const drawn = slotBytesFor('wind', payload, both);
  assert.equal(Buffer.from(drawn.slice(0, drawn.length - 1)).toString('utf8'), '12/30');
  assert.equal(tailByte(drawn), SENTINEL_BASE + 4, 'the arrow takes the freed byte');
  assertPlainText(slotBytesFor('wind', payload, both,
    { platform: 'aplite', color: false, health: false }), '12/30kph', 'aplite draws no arrow');
  assertPlainText(slotBytesFor('wind', { WIND_TREND_UINT8: [12], WIND_DAY_PEAKS: [30, 20, 0] },
    both), '12/30kph', 'no bearing, no arrow');
});

// --- Phone battery ---------------------------------------------------------
// The one status item with nothing to do with the weather fetch: the phone bakes
// its OWN charge into the slot's text. The slot shows the charge alone (no charging
// state is read), so its icon id never varies. A phone with the Pebble app's Phone
// plugin or an Android WebView can report it — see phone-battery.js and
// test/status-bars/adapter/phone-battery.test.js.
//
// The text is the EXACT percentage. phone-battery.js's 5-point bucket decides
// only WHEN a resend fires; baking it would show a phone at 31% as "30%", which
// is precisely the on-device bug this pair of jobs was split to fix.

test('phone battery renders the cached percentage as NN%, in both looks', () => {
  setPhoneBattery(87);
  assert.equal(batteryText('both'), '87%');
  assert.equal(batteryText('text'), '87%');
  // The two looks differ only in the icon they pack; the text is identical.
  setPhoneBattery(0);
  assert.equal(batteryText('both'), '0%');
  setPhoneBattery(100);
  assert.equal(batteryText('both'), '100%');
  assert.equal(batteryText('text'), '100%');
});

test('the reported percentage is never rounded to a 5-point step', () => {
  // "it 31% on my phone but shows 30% when plugging in" — the send trigger may
  // quantize, the display must not. Every value the phone can report survives
  // the bake intact.
  [31, 30, 1, 7, 49, 63, 99].forEach((pct) => {
    setPhoneBattery(pct);
    assert.equal(batteryText('both'), pct + '%');
    assert.equal(batteryText('text'), pct + '%');
  });
});

test('phone battery is -- with no reading, and on a phone that cannot report one', () => {
  // '--' covers "a source, but no reading has landed yet" and "no source at
  // all". It is also what the watch substitutes while Bluetooth is down
  // (status_row.c's freshness rule), so the two paths agree by construction.
  setPhoneBattery(null);
  assert.equal(batteryText('both'), '--');
  assert.equal(batteryText('text'), '--');
  clearPhoneBattery();
  assert.equal(batteryText('both'), '--');
  assert.equal(batteryText('text'), '--');
});

test('phone battery text fits the narrow edge cap at every whole percentage', () => {
  // Every value 0..100 now, not just the 5-point steps: any of them can be baked.
  for (let pct = 0; pct <= 100; pct += 1) {
    setPhoneBattery(pct);
    const text = batteryText('both');
    assert.ok(statusLines.utf8Encode(text).length <= catalog.CAPS.EDGE_TEXT_MAX,
      `${pct}% overflows the edge slot`);
  }
});

test('the packed icon id never varies with the reading: 16 in the Icon + text look, 18 in the Text look', () => {
  const env = Object.assign(basaltEnv(), { phoneBattery: true });
  const line = forecastLine();
  const sel = (code) => ({ statusForecastLeft: code, statusForecastMid: 'empty',
                           statusForecastRight: 'empty' });

  for (const pct of [63, 5, 100]) {
    setPhoneBattery(pct);
    const slot = decodeLine(statusLines.packLine(line, {}, sel('phoneBattery'), env, null, bakeNow()))[0];
    assert.equal(slot.kind, catalog.KINDS.TEXT);
    assert.equal(slot.icon, catalog.ICONS.PHONE_BATTERY, `iconed at ${pct}%`);
    assert.equal(slot.text, pct + '%');
  }
  assert.equal(catalog.ICONS.PHONE_BATTERY, 16);
  assert.equal(catalog.ICONS.PHONE_BATTERY_CHG, undefined, 'there is no charging glyph id any more');

  // The Text look draws no icon, so its id never varies either.
  // It still needs an id of its own: TEXT + ICON_NONE maps to THRESH_CITY on the
  // watch, so without one its Bold row would silently drive City. The Look is the
  // slot's own (catalog phoneBatteryLookKey).
  for (const pct of [63, 5, 100]) {
    setPhoneBattery(pct);
    const slot = decodeLine(statusLines.packLine(line, {},
      Object.assign(sel('phoneBattery'), { statusForecastLeftPhoneBatteryLook: 'text' }), env, null, bakeNow()))[0];
    assert.equal(slot.icon, catalog.ICONS.PHONE_BATTERY_PLAIN, `plain at ${pct}%`);
    assert.equal(slot.icon, 18);
    assert.equal(slot.text, pct + '%');
  }
  // Another slot's Look, and a look of the item as a whole, say nothing about this slot.
  setPhoneBattery(63);
  [{ statusForecastRightPhoneBatteryLook: 'text' }, { phoneBatterySlotLook: 'text' }].forEach((other) => {
    const slot = decodeLine(statusLines.packLine(line, {}, Object.assign(sel('phoneBattery'), other), env, null, bakeNow()))[0];
    assert.equal(slot.icon, catalog.ICONS.PHONE_BATTERY, JSON.stringify(other));
  });
});

test('the watch battery bakes kind 9 in the Icon look and kind 10 in the text looks, never 10 on aplite', () => {
  const sel = { statusTopLeft: 'empty', statusTopMid: 'empty', statusTopRight: 'battery' };
  const slotFor = (settings, watch) => {
    const p = basePayload();
    statusLines.buildStatusLines(p, baseSettings(Object.assign({}, sel, settings)), watch, NOW);
    const slot = decodeLine(p.STATUS_LINE_3_UINT8)[2];
    return [slot.kind, slot.icon];
  };
  const NONE = catalog.ICONS.NONE;
  const DRAWN = catalog.ICONS.DRAWN_BATTERY;
  assert.deepEqual(slotFor({}, WATCH_BASALT), [K.LIVE_BATTERY, NONE], 'the default look is the icon');
  assert.deepEqual(slotFor({ batterySlotLook: 'icon' }, WATCH_BASALT), [K.LIVE_BATTERY, NONE]);
  assert.deepEqual(slotFor({ batterySlotLook: 'text' }, WATCH_BASALT), [K.LIVE_BATTERY_PCT, NONE]);
  assert.deepEqual(slotFor({ batterySlotLook: 'text' }, WATCH_EMERY), [K.LIVE_BATTERY_PCT, NONE]);
  // Icon + text: the text's kind, and the id of the battery the watch draws before it
  // (status_line.h status_slot_draws_battery).
  assert.deepEqual(slotFor({ batterySlotLook: 'both' }, WATCH_BASALT), [K.LIVE_BATTERY_PCT, DRAWN]);
  assert.deepEqual(slotFor({ batterySlotLook: 'both' }, WATCH_EMERY), [K.LIVE_BATTERY_PCT, DRAWN]);
  ['text', 'both'].forEach((look) => {
    assert.deepEqual(slotFor({ batterySlotLook: look }, WATCH_APLITE), [K.LIVE_BATTERY, NONE],
      look + ': aplite keeps kind 9 whatever the look: its status row prints the percentage itself');
  });
});

test('an unreadable phone battery still packs its slot, as --', () => {
  const env = Object.assign(basaltEnv(), { phoneBattery: true });
  setPhoneBattery(null);
  const slot = decodeLine(statusLines.packLine(forecastLine(), {},
    { statusForecastLeft: 'phoneBattery', statusForecastMid: 'empty',
      statusForecastRight: 'empty' }, env, null, bakeNow()))[0];
  assert.equal(slot.icon, catalog.ICONS.PHONE_BATTERY, 'the one battery glyph');
  assert.equal(slot.text, '--');
});

test('buildStatusLines derives env.phoneBattery from the phone\'s detector verdict it is handed', () => {
  // computeEnv() knows only WATCH facts; the gate is a PHONE fact. Without the
  // flag being added inside buildStatusLines, itemAvailable() fails and the slot
  // silently collapses to empty even on a phone that CAN read its battery.
  const settings = baseSettings({ statusForecastLeft: 'phoneBattery',
    statusForecastMid: 'empty', statusForecastRight: 'empty' });

  setPhoneBattery(47, false);
  let p = basePayload();
  statusLines.buildStatusLines(p, settings, WATCH_BASALT, NOW, { phone: phone });
  let slot = decodeLine(p.STATUS_LINE_1_UINT8)[0];
  assert.equal(slot.icon, catalog.ICONS.PHONE_BATTERY);
  assert.equal(slot.text, '47%');

  // No battery API on this phone: the item is not available, so the slot
  // resolves to 'empty' rather than baking a made-up value.
  clearPhoneBattery();
  p = basePayload();
  statusLines.buildStatusLines(p, settings, WATCH_BASALT, NOW, { phone: phone });
  slot = decodeLine(p.STATUS_LINE_1_UINT8)[0];
  assert.equal(slot.kind, catalog.KINDS.EMPTY);
  assert.equal(slot.text, '');
});

// ── SOURCE_KEYS is the snapshot contract ──────────────────────────────────────
//
// status-rebake.js persists exactly the payload slice named by SOURCE_KEYS so a
// battery event can re-bake after a PKJS restart. If a new slot starts reading a
// payload key that is not on the list, the key is absent from the restored blob
// and that slot silently re-bakes as '--' -- no throw, no failing assertion, just
// a wrong watchface after every relaunch. So pin the list to the code: scan the
// baking modules for payload.<KEY> accesses and require the list to match.
// status-pair.js formats numbers it is handed and reads no payload today; it is
// scanned so that a read added there later cannot slip past the list.
//
// Deliberately an exact set equality, not a subset check: an EXTRA key on the list
// is dead weight persisted to flash on every fetch, which is worth catching too.
test('SOURCE_KEYS matches every payload key the bake reads', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const SRC = path.join(__dirname, '..', '..', '..', 'src', 'pkjs');
  const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

  // Written by the bake, never read from an incoming payload — so not snapshot input.
  const WRITTEN = new Set(['STATUS_LEVELS_UINT8', 'ALERT_ENTRIES_UINT8']);

  const seen = new Set();
  for (const file of ['status-bars/domain/status-lines.js', 'alerts/domain/status-wire.js',
    'status-bars/domain/status-pair.js']) {
    for (const m of read(file).matchAll(/payload\.([A-Z][A-Z_0-9]*)/g)) {
      if (!WRITTEN.has(m[1])) { seen.add(m[1]); }
    }
  }
  // The day-max kinds are read by key through wire-units' dayMaxShown.
  require('../../../src/pkjs/wire/domain/wire-units.js').dayMaxPayloadKeys().forEach((k) => seen.add(k));

  const declared = new Set(statusLines.SOURCE_KEYS);
  const missing = [...seen].filter((k) => !declared.has(k)).sort();
  const extra = [...declared].filter((k) => !seen.has(k)).sort();

  assert.deepEqual(missing, [], 'payload keys read by the bake but absent from '
    + 'status-lines.js SOURCE_KEYS -- they would restore as undefined after a PKJS '
    + 'restart and re-bake as "--". Add them and bump SNAPSHOT_VERSION in phone-battery.js.');
  assert.deepEqual(extra, [], 'keys on SOURCE_KEYS that the bake never reads -- '
    + 'dead weight persisted to flash on every fetch.');
  assert.ok(declared.size > 0);
});

// ── the weather alerts' entries (ALERT_ENTRIES_UINT8) ────────────────────────
const wire = require('../../../src/pkjs/alerts/domain/status-wire.js');
const { decodeAlerts, packedAlerts } = require('../../helpers/alert-entries.js');
//
// The weather alerts are On demand items, not slot items: their metric entries ride
// their own weather tuple, baked by buildStatusLines through status-wire's
// bakedAlerts and packAlerts under the 20-B cap the watch's inbox budgets for.

// UV 8 (danger on the seed 6/8), wind 45 km/h (warn on 40/60), gusts 90 (danger),
// AQI 152 (danger on the US 100/150).
function alertPayload() {
  return Object.assign(basePayload(), {
    UV_TREND_UINT8: [30], UV_DAY_PEAKS: [80, 50, 0],
    WIND_TREND_UINT8: [45], WIND_DAY_PEAKS: [45, 20, 0],
    GUST_TREND_UINT8: [90], GUST_DAY_PEAKS: [90, 20, 0],
    AQI_TREND: [152]
  });
}
// The four day-max alerts placed, each printing its value (pollen joins where a test
// places it too).
const ALERTS_ALL_VALUES = placedOnly(['gust', 'uv', 'aqi', 'wind'], {
  alertUvDisplay: 'value', alertWindDisplay: 'value', alertGustDisplay: 'value', alertAqiDisplay: 'value'
});
const ALL_FIVE_VALUES = placedOnly(['gust', 'uv', 'aqi', 'pollen', 'wind'], {
  alertUvDisplay: 'value', alertWindDisplay: 'value', alertGustDisplay: 'value', alertAqiDisplay: 'value',
  alertPollenDisplay: 'value'
});

test('buildStatusLines bakes ALERT_ENTRIES_UINT8: the active alerts, with their values by default', () => {
  const p = alertPayload();
  const s = baseSettings(placedOnly(['uv', 'wind'], { alertUvDisplay: 'icon', alertWindDisplay: 'icon' }));
  statusLines.buildStatusLines(p, s, WATCH_BASALT, NOW);
  // UV danger (header bit 7 | kind 7 | danger bit 3), wind warn (kind 2), both
  // today's; the Icon Look: no value bytes.
  assert.deepEqual(p.ALERT_ENTRIES_UINT8, [0x80 | 7 | 0x08, 0x80 | 2]);
  assert.deepEqual(p.ALERT_ENTRIES_UINT8, packedAlerts(alertPayload(), s));
  // The Looks absent: Icon + value, the default — UV's "8" and wind's "45" follow.
  const dflt = alertPayload();
  const d = baseSettings(placedOnly(['uv', 'wind']));
  statusLines.buildStatusLines(dflt, d, WATCH_BASALT, NOW);
  assert.deepEqual(dflt.ALERT_ENTRIES_UINT8, [0x80 | 7 | 0x08, 0x38, 0x80 | 2, 0x34, 0x35]);
  assert.deepEqual(dflt.ALERT_ENTRIES_UINT8, packedAlerts(alertPayload(), d));
});

test('buildStatusLines: all four with values fit the tuple, in the On demand order', () => {
  const p = alertPayload();
  statusLines.buildStatusLines(p, baseSettings(ALERTS_ALL_VALUES), WATCH_EMERY, NOW);
  const ch = (t) => t.split('').map((c) => c.charCodeAt(0));
  assert.deepEqual(p.ALERT_ENTRIES_UINT8, [].concat(
    [0x80 | 3 | 0x08], ch('90'),
    [0x80 | 7 | 0x08], ch('8'),
    [0x80 | 0 | 0x08], ch('152'),
    [0x80 | 2], ch('45')));
  assert.ok(p.ALERT_ENTRIES_UINT8.length <= wire.ALERT_ENTRIES_MAX_BYTES);
});

test('buildStatusLines: nothing alerting sends an empty ALERT_ENTRIES_UINT8', () => {
  // Alerts placed, values below warn — and nothing placed with values above it.
  const quiet = Object.assign(basePayload(), {
    UV_TREND_UINT8: [20], UV_DAY_PEAKS: [20, 20, 0],
    WIND_TREND_UINT8: [10], WIND_DAY_PEAKS: [10, 10, 0],
    GUST_TREND_UINT8: [15], GUST_DAY_PEAKS: [15, 15, 0],
    AQI_TREND: [20]
  });
  statusLines.buildStatusLines(quiet, baseSettings(ALERTS_ALL_VALUES), WATCH_BASALT, NOW);
  assert.deepEqual(quiet.ALERT_ENTRIES_UINT8, [], 'present, so the watch clears its entries');
  const off = alertPayload();
  statusLines.buildStatusLines(off, baseSettings(NOTHING_PLACED), WATCH_BASALT, NOW);
  assert.deepEqual(off.ALERT_ENTRIES_UINT8, []);
});

test('buildStatusLines never sends ALERT_ENTRIES_UINT8 to aplite (no On demand there)', () => {
  const p = alertPayload();
  statusLines.buildStatusLines(p, baseSettings(ALERTS_ALL_VALUES), WATCH_APLITE, NOW);
  assert.equal(Object.prototype.hasOwnProperty.call(p, 'ALERT_ENTRIES_UINT8'), false);
  // An unknown watch still gets it, like the levels (never hide a real feature).
  const unknown = alertPayload();
  statusLines.buildStatusLines(unknown, baseSettings(placedOnly(['uv'], { alertUvDisplay: 'icon' })), null, NOW);
  assert.deepEqual(unknown.ALERT_ENTRIES_UINT8, [0x80 | 7 | 0x08]);
});

test('the weather alerts are no slot item: no catalog kind, and the lines carry no entries', () => {
  assert.equal(catalog.byCode('alerts'), undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(catalog.KINDS, 'ALERTS'), false);
  const p = alertPayload();
  statusLines.buildStatusLines(p, baseSettings(ALERTS_ALL_VALUES), WATCH_BASALT, NOW);
  const top = decodeLine(p.STATUS_LINE_3_UINT8);
  assert.deepEqual(top.map((slot) => slot.kind), [K.TEXT, K.LIVE_DATE, K.LIVE_BATTERY],
    'the strip keeps its shipped slots; the watch overlays the row itself');
  assert.equal(top[0].icon, I.AQI, 'its left: air quality, a slot like any other');
});

test('the entry cap holds all five alerts with their widest values', () => {
  const p = Object.assign(alertPayload(), {
    UV_TREND_UINT8: [110], UV_DAY_PEAKS: [110, 0, 0],
    WIND_TREND_UINT8: [120], WIND_DAY_PEAKS: [120, 0, 0],
    GUST_TREND_UINT8: [130], GUST_DAY_PEAKS: [130, 0, 0],
    AQI_TREND: [500], POLLEN_TODAY: '2-3'
  });
  const s = baseSettings(Object.assign({ provider: 'dwd' }, ALL_FIVE_VALUES));
  statusLines.buildStatusLines(p, s, WATCH_BASALT, NOW);
  const bytes = p.ALERT_ENTRIES_UINT8;
  // Five headers, nothing tail-dropped.
  assert.deepEqual(decodeAlerts(bytes).map((e) => e.value), ['130', '11', '500', '2-3', '120']);
  assert.ok(bytes.length <= wire.ALERT_ENTRIES_MAX_BYTES, bytes.length + ' B');
});

test('the entry cap holds all five alerts with their widest values for tomorrow too', () => {
  // Nothing left today warns, tomorrow peaks at the widest values: every entry a
  // tomorrow one, its mark in the header, so the tuple is the same 19 B.
  const p = Object.assign(alertPayload(), {
    UV_TREND_UINT8: [0], UV_DAY_PEAKS: [0, 110, 0],
    WIND_TREND_UINT8: [0], WIND_DAY_PEAKS: [0, 255, 0],
    GUST_TREND_UINT8: [0], GUST_DAY_PEAKS: [0, 255, 0],
    AQI_TREND: [0], AQI_DAY_PEAKS: [0, 500, 0], POLLEN_TODAY: '0', POLLEN_TOMORROW: '2-3'
  });
  const s = baseSettings(Object.assign({ provider: 'dwd', aqiSource: 'openmeteo', aqiScale: 'us' },
    ALL_FIVE_VALUES));
  statusLines.buildStatusLines(p, s, WATCH_BASALT, NOW);
  const entries = decodeAlerts(p.ALERT_ENTRIES_UINT8);
  assert.deepEqual(entries.map((e) => e.value), ['255', '11', '500', '2-3', '255']);
  assert.deepEqual(entries.map((e) => e.mark), ['raquo', 'raquo', 'raquo', 'raquo', 'raquo']);
  assert.equal(p.ALERT_ENTRIES_UINT8.length, 19);
});

test('the bake reads the phone battery only when a slot shows it, and once per bake', () => {
  let reads = 0;
  const lazyPhone = { supported: true,
    reading: () => { reads++; return { available: true, level: 52 }; } };
  // No phone-battery slot anywhere: nothing reads the battery.
  statusLines.buildStatusLines(basePayload(), baseSettings({}), WATCH_BASALT, NOW, { phone: lazyPhone });
  assert.equal(reads, 0, 'a bake without a battery slot must not read the battery');
  // Two phone-battery slots: one read serves both.
  const p = basePayload();
  statusLines.buildStatusLines(p, baseSettings({ statusForecastLeft: 'phoneBattery',
    statusForecastMid: 'phoneBattery', statusForecastRight: 'empty' }), WATCH_BASALT, NOW,
    { phone: lazyPhone });
  assert.equal(reads, 1);
  assert.equal(decodeLine(p.STATUS_LINE_1_UINT8)[0].text, '52%');
});

test('a phone-battery reader that answers null (storage blocked) bakes its slots as --', () => {
  const p = basePayload();
  const blocked = { supported: true, reading: () => null };
  statusLines.buildStatusLines(p, baseSettings({ statusForecastLeft: 'phoneBattery',
    statusForecastMid: 'empty', statusForecastRight: 'empty' }), WATCH_BASALT, NOW, { phone: blocked });
  assert.equal(decodeLine(p.STATUS_LINE_1_UINT8)[0].text, '--');
});
