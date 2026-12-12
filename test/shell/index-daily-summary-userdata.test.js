// test/shell/index-daily-summary-userdata.test.js
// The settings page's pictures of a Pebble Time 2 draw Daily summary with the days the watch last
// took (preview-watch.js sentDays), so they fit the look the watch fits. The page sees them only as
// userData.dailySummary, which index.js's showConfiguration reads off the outbox's last-sent 'daily'
// category (daily-summary-wire.js forPage); a dropped line would leave every picture on the sample's
// days on a real phone while every settings-page test (which sets userData itself) stayed green.
// Boots the REAL index.js (as index-key-status-userdata.test.js does), opens settings and decodes
// the userData the page receives.
const test = require('node:test');
const assert = require('node:assert/strict');
const { userDataOf } = require('../helpers/settings-url.js');

test('settings open hands the page Daily summary\'s days as the watch last took them, null while none is kept', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const KEYS = require('../../src/pkjs/settings/domain/storage-keys.js');
  const store = {};
  global.localStorage = {
    getItem: (k) => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  // Same seeding as index-boot.test.js: no fetch and no update check on the first tick.
  store[KEYS.LAST_FETCH_SUCCESS_KEY] = JSON.stringify({ time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    id: 'openweathermap', name: 'OpenWeatherMap' });
  store.last_update_check = String(Date.now());
  const listeners = {};
  const opened = [];
  global.Pebble = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
    getActiveWatchInfo: () => ({ platform: 'emery', model: 'qemu_platform_emery', language: 'en' }),
    getAccountToken: () => 'test-token',
    sendAppMessage: (dict, ack) => { if (ack) { ack(); } },
    showSimpleNotificationOnPebble: () => {},
    openURL: (url) => { opened.push(url); },
  };
  global.XMLHttpRequest = function () {
    this.open = () => {};
    this.setRequestHeader = () => {};
    this.send = () => {};
  };
  try {
    const devConfigPath = require.resolve('../src/pkjs/dev-config.js');
    require.cache[devConfigPath] = { id: devConfigPath, filename: devConfigPath, loaded: true, exports: {} };
  } catch (e) { /* absent */ }
  const fixturePath = require.resolve('../../src/pkjs/weather/adapter/active-fixture.generated.js');
  require.cache[fixturePath] = { id: fixturePath, filename: fixturePath, loaded: true, exports: null };
  const realLog = console.log;
  t.after(() => {
    console.log = realLog;
    delete global.localStorage;
    delete global.Pebble;
    delete global.XMLHttpRequest;
  });
  console.log = () => {};

  require('../../src/pkjs/index.js');
  listeners.ready({});

  delete store[KEYS.LAST_SENT_DAILY_KEY];
  listeners.showConfiguration({});
  assert.equal(userDataOf(opened[0]).dailySummary, null, 'none kept: null');

  // Two days from 2026-12-07 00:00 UTC (1796601600 = 0x6B15F700), a cloud 6|-1 and a sun 7|1, in
  // the stored settings' unit (°C by default).
  store[KEYS.LAST_SENT_DAILY_KEY] = JSON.stringify({ DAILY_SUMMARY_UINT8: [2, 0x00, 0xF7, 0x15, 0x6B, 4, 6, 255,
    0, 7, 1] });
  listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[1]).dailySummary, { start: 1796601600, celsius: true,
    days: [{ cond: 4, high: 6, low: -1 }, { cond: 0, high: 7, low: 1 }] });
});
