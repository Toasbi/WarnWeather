'use strict';
// notices/adapter/warnings-store.js: the warnings for the settings page as it opens, from what the
// phone keeps, with the record of each; what the Save return says the user did on them; and
// whether the user refused notifications.
const test = require('node:test');
const assert = require('node:assert/strict');

// localStorage mock installed BEFORE the modules load (see change-detector.test.js).
let store = {};
global.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { store = {}; }
};

const KEYS = require('../../../src/pkjs/settings/domain/storage-keys.js');
const warningsStore = require('../../../src/pkjs/notices/adapter/warnings-store.js');
const notices = require('../../../src/pkjs/notices/adapter/notices.js');
const locationLib = require('../../../src/pkjs/weather/adapter/location.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const keySources = require('../../../src/pkjs/page/weather/keys/key-sources.js');

const STOCKS = '0F0E0D0C-0000-4000-8000-00000000ABCD';
const VALUE = { source: STOCKS.toLowerCase(), path: 'finance/stock/price', position: 0, id: 'AAPL', name: 'Apple Inc.',
  format: '', decimals: '', pluginName: 'Stocks', valueName: 'Price' };
const SLOTTED = { provider: 'openmeteo', statusTopMid: 'pluginValue',
  [catalog.pluginValueKeys('statusTopMid').values]: pluginSlots.formatValues([VALUE]) };

/**
 * A Pebble app with plugins, listing those named, whose permission query answers `state`.
 * @param {string[]} uuids The plugins it lists. @param {?string} [state] ShowNotifications.
 * @returns {Object} The Pebble object.
 */
function pebble(uuids, state) {
  return {
    subscribeToSource: () => ({ unsubscribe: () => {} }),
    enumeratePlugins: () => uuids.map((uuid) => ({ uuid: uuid, name: 'A plugin', sources: [] })),
    permissions: { query: () => Promise.resolve(state || 'granted') }
  };
}

/**
 * @param {Object} settings The settings. @param {Object} [over] More options.
 * @returns {Array<Object>} forPage's list.
 */
function open(settings, over) {
  return warningsStore.forPage(Object.assign({ settings: settings, watchInfo: { platform: 'basalt' },
    keySources: keySources, providerName: 'Open-Meteo', countdownWaits: {}, pebble: pebble([STOCKS]), now: 5000 },
  over || {}));
}

test('the page is handed the warnings that hold, and the phone keeps a record of each, never a name', () => {
  localStorage.clear();
  const key = pluginSlots.sourceOfValue(VALUE).key;
  store[KEYS.PLUGIN_VALUE_READS] = JSON.stringify({ [key]: { source: key, at: 1, failures: 0, validUntil: null,
    code: 'NOT_LISTED' } });
  assert.deepEqual(open(SLOTTED), [{ id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid', value: 0,
    since: 5000 }]);
  assert.deepEqual(JSON.parse(store[KEYS.WARNINGS_KEY]), { 'itemGone:statusTopMid:0': { since: 5000, seen: false,
    hidden: false } });
  ['Apple', 'AAPL', 'Stocks', STOCKS.toLowerCase()].forEach((word) => {
    assert.equal(store[KEYS.WARNINGS_KEY].indexOf(word), -1, word);
  });

  assert.deepEqual(open(SLOTTED, { pebble: pebble(['00000000-1111-2222-3333-444444444444']), now: 9000 }).map((w) => w.id),
    ['pluginGone:statusTopMid:0'], 'the phone no longer lists Stocks, in whatever case it lists uuids');
  store[KEYS.PLUGIN_VALUE_READS] = JSON.stringify({ [key]: { source: key, at: 2, failures: 0, validUntil: null } });
  assert.deepEqual(open(SLOTTED), [], 'fixed: it leaves by itself');
  assert.equal(store[KEYS.WARNINGS_KEY], undefined, 'and its record goes');
});

test('a notice is a warning, and OK on it takes its line off the watch, as Understood does', () => {
  localStorage.clear();
  notices.add({ key: 'location', type: 'error', watch: 'No location access', reason: 'refused', html: '', since: 100 });
  notices.add({ key: 'ratelimit', type: 'info', provider: 'Tomorrow.io', html: '', since: 200 });
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => [w.id, w.since]), [['rateLimit', 200], ['location', 100]]);

  const done = warningsStore.acknowledge('location=s~rateLimit=s');
  assert.deepEqual(done, { notices: ['location', 'ratelimit'], hadWatchLine: true });
  assert.equal(notices.watchText(), '', 'the line is off the watch');
  assert.deepEqual(notices.list().map((n) => n.key), ['location', 'ratelimit'], 'the notices stay: still not fixed');
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => [w.id, w.seen === true]),
    [['rateLimit', true], ['location', true]], 'under Seen at the next open');
  assert.deepEqual(warningsStore.acknowledge('location=s'), { notices: ['location'], hadWatchLine: false },
    'no line left to take off');
  assert.deepEqual(warningsStore.acknowledge(''), { notices: [], hadWatchLine: false });
});

test('Don\'t show again sticks, and Show brings the warning back', () => {
  localStorage.clear();
  const settings = Object.assign({}, SLOTTED);
  const off = { pebble: {} };
  assert.deepEqual(open(settings, off).map((w) => w.id), ['pluginsOff']);
  warningsStore.acknowledge('pluginsOff=h');
  assert.deepEqual(open(settings, off).map((w) => [w.id, w.hidden === true]), [['pluginsOff', true]]);
  warningsStore.acknowledge('pluginsOff=u');
  assert.deepEqual(open(settings, off).map((w) => [w.id, w.seen === true, w.hidden === true]),
    [['pluginsOff', true, false]]);
});

test('the place typed in that LocationIQ couldn\'t find', () => {
  localStorage.clear();
  locationLib.writeGeocodeNotFound('Atlantis');
  assert.deepEqual(open({ provider: 'openmeteo', location: ' Atlantis ' }).map((w) => w.id), ['placeNotFound']);
  assert.deepEqual(open({ provider: 'openmeteo', location: 'Bonn' }).map((w) => w.id), []);
  assert.deepEqual(open({ provider: 'openmeteo', location: '' }).map((w) => w.id), []);
});

test('notifications refused warn from the open after the Pebble app said so', async () => {
  localStorage.clear();
  warningsStore.checkPermissions(pebble([], 'denied'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => w.id), ['notifications']);
  warningsStore.checkPermissions(pebble([], 'granted'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => w.id), []);
  warningsStore.checkPermissions({});
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => w.id), [], 'a Pebble app without the query');
});
