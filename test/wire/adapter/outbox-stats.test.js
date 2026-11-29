const test = require('node:test');
const assert = require('node:assert/strict');

// Integration: outbox + PayloadComparator + dev-stats telemetry.

var store = {};
global.localStorage = {
  getItem: function(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem: function(k, v) { store[k] = String(v); },
  removeItem: function(k) { delete store[k]; }
};

var transmitted = [];
var nextSendOutcome = 'ack';
global.Pebble = {
  sendAppMessage: function(payload, onAck, onNack) {
    transmitted.push(payload);
    if (nextSendOutcome === 'ack') {
      onAck();
    }
    else {
      onNack({ error: 'test nack' });
    }
  }
};

const outbox = require('../../../src/pkjs/wire/adapter/outbox');
// Same module instance outbox required (Node module cache).
const devStats = require('../../../src/pkjs/telemetry/adapter/dev-stats');
const KEYS = require('../../../src/pkjs/settings/domain/storage-keys');

devStats.setEnabled(true);

const payload = {
  TEMP_TREND_UINT8: [200, 200],
  TEMP_MIN: -10,
  TEMP_MAX: 35,
  PRECIP_TREND_UINT8: [3],
  RAIN_TREND_UINT8: [4],
  FORECAST_START: 100,
  NUM_ENTRIES: 24,
  STATUS_LINE_1_UINT8: [1],
  STATUS_LINE_2_UINT8: [2],
  STATUS_LINE_3_UINT8: [3],
  STATUS_LINE_4_UINT8: [4],
  SUN_EVENTS: [0, 1, 2]
};

// These tests run in sequence: each builds on the send/cache state left by
// the previous one (mirrors the real ack/nack/skip lifecycle of one payload).

test('first send: everything changed -> one AppMessage, caches committed, ack event', () => {
  outbox.sendWeather(payload);
  assert.equal(transmitted.length, 1);
  assert.deepEqual(transmitted[0].STATUS_LINE_4_UINT8, [4]);
  assert.equal(transmitted[0].FORECAST_START, 100);
  assert.equal(
    localStorage.getItem(KEYS.LAST_SENT_STATUS_KEY),
    JSON.stringify({ STATUS_LINE_1_UINT8: [1], STATUS_LINE_2_UINT8: [2], STATUS_LINE_3_UINT8: [3], STATUS_LINE_4_UINT8: [4] }),
    'ACK must commit category caches'
  );
  const events = devStats.read();
  assert.equal(events.length, 1);
  assert.equal(events[0].k, 'weather');
  assert.equal(events[0].ok, 1);
  assert.deepEqual(events[0].c, { forecast: 1, status: 1, sun: 1 });
});

test('second identical send: full skip -> no AppMessage, skip event, all cached', () => {
  var skipSuccess = false;
  outbox.sendWeather(payload, function() { skipSuccess = true; });
  assert.equal(transmitted.length, 1, 'unchanged payload must not transmit');
  assert.equal(skipSuccess, true, 'skip still calls onSuccess');
  const events = devStats.read();
  assert.equal(events.length, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(events[1], 'ok'), false);
  assert.deepEqual(events[1].c, { forecast: 0, status: 0, sun: 0 });
});

test('nack: changed payload, send fails -> its cache forgotten, the others kept, nack event', () => {
  nextSendOutcome = 'nack';
  payload.STATUS_LINE_1_UINT8 = [9];
  var forecastCache = localStorage.getItem(KEYS.LAST_SENT_FORECAST_KEY);
  assert.notEqual(forecastCache, null);
  var failed = false;
  outbox.sendWeather(payload, null, function() { failed = true; });
  assert.equal(failed, true);
  assert.equal(transmitted.length, 2);
  // The watch may have stored the NACKed status anyway: neither [1] nor [9] is
  // known to be what it holds, so the next status send goes out whatever it carries.
  assert.equal(localStorage.getItem(KEYS.LAST_SENT_STATUS_KEY), null,
    'NACK must not commit, and the send forgot the old status');
  assert.equal(localStorage.getItem(KEYS.LAST_SENT_FORECAST_KEY), forecastCache,
    'an unchanged category keeps its cache');
  const events = devStats.read();
  assert.equal(events[2].ok, 0);
  assert.deepEqual(events[2].c, { forecast: 0, status: 1, sun: 0 });
});

test('clay: first send transmits (setting/ack), identical second send skips', () => {
  nextSendOutcome = 'ack';
  outbox.sendClay({ CLAY_VIBE: true });
  outbox.sendClay({ CLAY_VIBE: true });
  assert.equal(transmitted.length, 3);
  const events = devStats.read();
  assert.equal(events.length, 5);
  assert.equal(events[3].k, 'setting');
  assert.equal(events[3].sent, 1);
  assert.equal(events[3].ok, 1);
  assert.equal(events[4].sent, 0);
  assert.equal(Object.prototype.hasOwnProperty.call(events[4], 'ok'), false);
});

test('countdown: its own message and its own event, never a setting\'s', () => {
  nextSendOutcome = 'ack';
  outbox.sendCountdowns({ COUNTDOWN_ENTRIES_UINT8: [] });
  outbox.sendCountdowns({ COUNTDOWN_ENTRIES_UINT8: [] });
  assert.equal(transmitted.length, 4, 'the second, unchanged, is skipped');
  assert.deepEqual(transmitted[3], { COUNTDOWN_ENTRIES_UINT8: [] });
  const events = devStats.read();
  assert.deepEqual(events.slice(5).map((e) => [e.k, e.sent, e.ok]), [['countdown', 1, 1], ['countdown', 0, undefined]]);
});
