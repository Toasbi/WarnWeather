// test/weather/application/days-wire.test.js — the days on the weather message (ADR 0014, 0015):
// render-payload sets DAYS_SERIES_UINT8 and DAILY_SUMMARY_UINT8 on a known emery, empty while no
// screen shows them, and never on another watch; each rides its own weather category, sent only
// when it changed; and the render signature moves when what they bake does.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const store = {};
global.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};

const { toRenderPayload } = require('../../../src/pkjs/weather/application/render-payload.js');
const forecastModel = require('../../../src/pkjs/weather/domain/forecast-model.js');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
const WEATHER_CATEGORIES = require('../../../src/pkjs/wire/domain/weather-categories.js');
const KEYS = require('../../../src/pkjs/settings/domain/storage-keys.js');
const { renderSignature } = require('../../../src/pkjs/settings/domain/render-signature.js');

const EMERY = { platform: 'emery' };
const START = new Date(2026, 11, 7, 9).getTime() / 1000;
const NOW = new Date((START + 600) * 1000);
const SCREEN = { layoutPreset: 'custom', viewCount: '1', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1',
  secondaryLine: 'precip_prob', thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
  healthMode: 'off', temperatureUnits: 'c' };
const DAYS = Object.assign({}, SCREEN, { forecastHours: '120', viewDaily0: '0' });

/**
 * The raw payload of a fetch with the days, 123 hours from START.
 * @param {Object} settings Clay settings.
 * @param {?Object} watchInfo The watch.
 * @returns {Object}
 */
function rawPayload(settings, watchInfo) {
  const n = 123;
  return forecastModel.buildPayload({
    options: fetchOptions.build(settings, watchInfo), numEntries: 24, startTime: START, currentTemp: 41,
    tempTrend: Array.from({ length: n }, (_, i) => 35 + (i % 24)), precipTrend: new Array(n).fill(0.2),
    rainTrend: new Array(n).fill(0.4), windTrend: new Array(n).fill(8), gustTrend: new Array(n).fill(12),
    conditionTrend: new Array(n).fill('rain'), dailyForecast: null, sunEvents: []
  }, START + 600);
}

test('a known emery gets both tuples while its screen shows them, and empty ones to clear', () => {
  const p = toRenderPayload(rawPayload(DAYS, EMERY), DAYS, EMERY, NOW);
  assert.equal(p.DAYS_INPUT, undefined, 'the inputs never ride');
  assert.equal(p.DAYS_SERIES_UINT8[0], 41);
  assert.equal(p.DAYS_SERIES_UINT8.length, 11 + 3 * 41, 'the temperature, the chance and the bars');
  assert.equal(p.DAILY_SUMMARY_UINT8[0], 5);
  assert.equal(p.DAILY_SUMMARY_UINT8.length, 5 + 15);
  assert.equal(p.NUM_ENTRIES, 24, 'the hourly series keeps today\'s 24 hours');
  const plain = toRenderPayload(rawPayload(SCREEN, EMERY), SCREEN, EMERY, NOW);
  assert.deepEqual(plain.DAYS_SERIES_UINT8, []);
  assert.deepEqual(plain.DAILY_SUMMARY_UINT8, []);
});

test('no other watch is sent either tuple', () => {
  [{ platform: 'basalt' }, { platform: 'aplite' }, null].forEach((w) => {
    const p = toRenderPayload(rawPayload(DAYS, w), DAYS, w, NOW);
    assert.equal('DAYS_SERIES_UINT8' in p, false, JSON.stringify(w));
    assert.equal('DAILY_SUMMARY_UINT8' in p, false, JSON.stringify(w));
    assert.equal(p.DAYS_INPUT, undefined);
  });
});

test('each rides a weather category of its own, with its last-sent cache', () => {
  const byName = {};
  WEATHER_CATEGORIES.forEach((c) => { byName[c.name] = c; });
  assert.deepEqual(byName.days.keys, ['DAYS_SERIES_UINT8']);
  assert.equal(byName.days.cacheKey, KEYS.LAST_SENT_DAYS_KEY);
  assert.deepEqual(byName.daily.keys, ['DAILY_SUMMARY_UINT8']);
  assert.equal(byName.daily.cacheKey, KEYS.LAST_SENT_DAILY_KEY);
});

test('the outbox sends the days only when they changed', () => {
  const ChangeDetector = require('../../../src/pkjs/wire/adapter/change-detector.js');
  const detector = new ChangeDetector(WEATHER_CATEGORIES);
  const p = toRenderPayload(rawPayload(DAYS, EMERY), DAYS, EMERY, NOW);
  const changed = () => detector.detect(p).categories.filter((c) => c.changed).map((c) => c.name);
  assert.ok(changed().indexOf('days') !== -1 && changed().indexOf('daily') !== -1);
  // The outbox commits each category's subset once the watch ACKs it.
  detector.detect(p).categories.forEach((c) => { localStorage.setItem(c.cacheKey, c.serialized); });
  assert.deepEqual(changed(), [], 'the same bytes: left out');
});

test('the render signature moves with the days graph and Daily summary, not with their look', () => {
  const sig = (S) => renderSignature(S, EMERY);
  assert.notEqual(sig(Object.assign({}, SCREEN, { forecastHours: '120' })), sig(SCREEN));
  assert.notEqual(sig(Object.assign({}, SCREEN, { forecastHours: '120' })),
    sig(Object.assign({}, SCREEN, { forecastHours: '72' })));
  assert.notEqual(sig(Object.assign({}, SCREEN, { viewDaily0: '2' })), sig(SCREEN));
  assert.notEqual(sig(Object.assign({}, SCREEN, { viewDaily0: '2', viewDailyDays0: '3' })),
    sig(Object.assign({}, SCREEN, { viewDaily0: '2' })));
  assert.equal(sig(Object.assign({}, SCREEN, { viewDaily0: '2', dailySummaryIcons: false })),
    sig(Object.assign({}, SCREEN, { viewDaily0: '2' })), 'the icons are Clay-only');
  assert.equal(sig(Object.assign({}, SCREEN, { viewDaily0: '2', viewDailyIcons0: false, viewDailyWeekdays0: false })),
    sig(Object.assign({}, SCREEN, { viewDaily0: '2' })), 'a screen\'s own icons and weekdays too');
  assert.equal(sig(Object.assign({}, SCREEN, { viewDaily0: '2', viewDailyBold0: true, viewDailyStack0: true })),
    sig(Object.assign({}, SCREEN, { viewDaily0: '2' })), 'its Bold values and Stack high and low too');
  assert.equal(sig(Object.assign({}, SCREEN, { viewDaily0: '2' })),
    sig(Object.assign({}, SCREEN, { viewDaily0: '0' })), 'so is the place');
  assert.equal(renderSignature(Object.assign({}, SCREEN, { viewDaily0: '2' }), { platform: 'basalt' }),
    renderSignature(SCREEN, { platform: 'basalt' }), 'off emery: nothing');
});
