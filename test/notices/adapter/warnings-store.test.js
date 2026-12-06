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
const texts = require('../../../src/pkjs/notices/domain/warning-texts.js');
const keySources = require('../../../src/pkjs/page/weather/keys/key-sources.js');
const { fingerprint } = require('../../../src/pkjs/weather/domain/keys/key-fingerprint.js');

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
    since: 1 }], 'from the read that found it');
  assert.deepEqual(JSON.parse(store[KEYS.WARNINGS_KEY]), { 'itemGone:statusTopMid:0': { since: 1, seen: false,
    hidden: false, ref: fingerprint(texts.aboutOf(pluginSlots.sourceOfValue(VALUE), 'itemGone')) } },
  'the entry it is about, as a fingerprint');
  ['Apple', 'AAPL', 'Stocks', STOCKS.toLowerCase()].forEach((word) => {
    assert.equal(store[KEYS.WARNINGS_KEY].indexOf(word), -1, word);
  });

  assert.deepEqual(open(SLOTTED, { pebble: pebble(['00000000-1111-2222-3333-444444444444']), now: 9000 }).map((w) => w.id),
    ['pluginGone:statusTopMid:0'], 'the phone no longer lists Stocks, in whatever case it lists uuids');
  store[KEYS.PLUGIN_VALUE_READS] = JSON.stringify({ [key]: { source: key, at: 2, failures: 0, validUntil: null } });
  assert.deepEqual(open(SLOTTED), [], 'fixed: it leaves by itself');
  assert.equal(store[KEYS.WARNINGS_KEY], undefined, 'and its record goes');
});

test('a notice is a warning, and OK on it takes its line off the watch', () => {
  localStorage.clear();
  notices.add({ key: 'location', type: 'error', watch: 'No location access', reason: 'refused', html: '', since: 100 });
  notices.add({ key: 'ratelimit', type: 'info', provider: 'Open-Meteo', html: '', since: 200 });
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => [w.id, w.since]), [['rateLimit', 200], ['location', 100]]);

  const done = warningsStore.acknowledge('location=s~rateLimit=s');
  assert.deepEqual(done, { notices: ['location', 'ratelimit'], hadWatchLine: true });
  assert.equal(notices.watchText(), '', 'the line is off the watch');
  assert.deepEqual(notices.list().map((n) => n.key), ['location', 'ratelimit'], 'the notices stay: still not fixed');
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => [w.id, w.seen === true]),
    [['rateLimit', true], ['location', true]], 'under Seen at the next open');
  assert.deepEqual(warningsStore.acknowledge('location=s'), { notices: [], hadWatchLine: false },
    'the word again counts nothing');
  assert.deepEqual(warningsStore.acknowledge(''), { notices: [], hadWatchLine: false });
});

test('the page\'s line brings each word as it is tapped: kept at once, the watch\'s line pushed where one went', () => {
  localStorage.clear();
  notices.add({ key: 'location', type: 'error', watch: 'No location access', reason: 'refused', html: '', since: 100 });
  notices.add({ key: 'ratelimit', type: 'info', provider: 'Open-Meteo', html: '', since: 200 });
  open({ provider: 'openmeteo' });
  let pushed = 0;
  const handle = warningsStore.pageAckHandler(() => { pushed += 1; });
  const answers = [];
  handle({ type: 'warningsAck', ack: 'rateLimit=s' }, (reply) => answers.push(reply));
  assert.equal(pushed, 0, 'an info notice puts nothing on the watch');
  handle({ type: 'warningsAck', ack: 'location=s~rateLimit=s' }, (reply) => answers.push(reply));
  assert.equal(pushed, 1, 'the location\'s line is off: the caller pushes the line still due');
  assert.equal(notices.watchText(), '');
  handle({ type: 'warningsAck', ack: 'location=s~rateLimit=s' }, (reply) => answers.push(reply));
  assert.equal(pushed, 1, 'once');
  handle({ type: 'warningsAck' }, (reply) => answers.push(reply));
  assert.deepEqual(answers, [{ ok: true }, { ok: true }, { ok: true }, { error: 'BAD_MESSAGE' }]);
  assert.deepEqual(warningsStore.takeLineNotices(), ['ratelimit', 'location'],
    'for the close: each notice once, though the Save return will find them counted');
  assert.deepEqual(warningsStore.takeLineNotices(), [], 'taken');
  assert.deepEqual(open({ provider: 'openmeteo' }).map((w) => [w.id, w.seen === true]),
    [['rateLimit', true], ['location', true]], 'under Seen at the next open, with no Save');
  assert.deepEqual(warningsStore.acknowledge('location=s~rateLimit=s'), { notices: [], hadWatchLine: false },
    'the Save return brings them again: nothing more');
  notices.add({ key: 'coverage', type: 'error', provider: 'Open-Meteo', html: '', since: 300 });
  open({ provider: 'openmeteo' });
  handle({ type: 'warningsAck', ack: 'coverage=s' }, (reply) => answers.push(reply));
  open({ provider: 'openmeteo' });
  assert.deepEqual(warningsStore.takeLineNotices(), [], 'left with Back, and opened again: none of the last visit\'s');
});

// Telemetry counts what the page would list now (telemetry-settings.js warningsCode): the same list,
// with what the records say of each, and nothing kept, so a count can't make a warning seen or old.
test('telemetry is told the list the page would get now, and nothing is kept for it', () => {
  localStorage.clear();
  const off = { pebble: {} };
  const options = (over) => Object.assign({ settings: SLOTTED, watchInfo: { platform: 'basalt' }, keySources: keySources,
    providerName: 'Open-Meteo', countdownWaits: {}, pebble: pebble([STOCKS]), now: 5000 }, over || {});
  notices.add({ key: 'location', type: 'error', watch: 'No location access', reason: 'refused', html: '', since: 100 });
  const listed = warningsStore.listNow(options(off));
  assert.equal(store[KEYS.WARNINGS_KEY], undefined, 'no record kept for it');
  assert.deepEqual(listed.map((w) => [w.id, w.kind]), [['pluginsOff', 'pluginsOff'], ['location', 'location']],
    'newest first');
  assert.deepEqual(open(SLOTTED, off), listed, 'the list forPage hands the page');
  const held = store[KEYS.WARNINGS_KEY];
  warningsStore.acknowledge('pluginsOff=h');
  const handle = warningsStore.pageAckHandler(() => {});
  handle({ type: 'warningsAck', ack: 'location=s' }, () => {});
  assert.deepEqual(warningsStore.listNow(options(Object.assign({ now: 9000 }, off)))
    .map((w) => [w.id, w.seen === true, w.hidden === true, w.since]),
  [['pluginsOff', true, true, 5000], ['location', true, false, 100]], 'what the user did on each, as the page shows it');
  assert.notEqual(store[KEYS.WARNINGS_KEY], held, 'the words are kept, by acknowledge');
  const kept = store[KEYS.WARNINGS_KEY];
  warningsStore.listNow(options({ now: 9000 }));
  assert.equal(store[KEYS.WARNINGS_KEY], kept, 'a list of other warnings keeps the records as they are');
  assert.deepEqual(warningsStore.takeLineNotices(), ['location'], 'and the line\'s notices for the close');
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

test('the place typed in that LocationIQ couldn\'t find', (t) => {
  localStorage.clear();
  t.mock.timers.enable({ apis: ['Date'], now: 4000 });
  locationLib.writeGeocodeNotFound('Atlantis');
  assert.deepEqual(open({ provider: 'openmeteo', location: ' Atlantis ' }).map((w) => [w.id, w.since]),
    [['placeNotFound', 4000]], 'from LocationIQ\'s answer');
  assert.deepEqual(open({ provider: 'openmeteo', location: 'Bonn' }).map((w) => w.id), []);
  assert.deepEqual(open({ provider: 'openmeteo', location: '52.5,13.4' }).map((w) => w.id), [], 'coordinates');
  assert.deepEqual(open({ provider: 'openmeteo', location: '' }).map((w) => w.id), []);
  assert.equal(store[KEYS.WARNINGS_KEY], undefined);
});

test('a place OK\'d stays under Seen once LocationIQ\'s answer goes after a day and comes again', (t) => {
  const day = 24 * 60 * 60 * 1000;
  const atlantis = { provider: 'openmeteo', location: 'Atlantis' };
  localStorage.clear();
  t.mock.timers.enable({ apis: ['Date'], now: 4000 });
  locationLib.writeGeocodeNotFound('Atlantis');
  open(atlantis);
  warningsStore.acknowledge('placeNotFound=s');
  t.mock.timers.tick(day);
  assert.deepEqual(open(atlantis, { now: Date.now() }), [], 'the answer went: not looked up again yet');
  assert.equal(JSON.parse(store[KEYS.WARNINGS_KEY]).placeNotFound.seen, true, 'its record waits');
  locationLib.writeGeocodeNotFound('Atlantis');
  assert.deepEqual(open(atlantis, { now: Date.now() }).map((w) => [w.id, w.since, w.seen === true]),
    [['placeNotFound', 4000, true]], 'not found again: as it was');
  locationLib.writeGeocodeNotFound('Lemuria');
  assert.deepEqual(open({ provider: 'openmeteo', location: 'Lemuria' }, { now: Date.now() }).map((w) => [w.id,
    w.seen === true]), [['placeNotFound', false]], 'another place not found: new');
  locationLib.writeGeocodeCache('Lemuria', '1', '2');
  locationLib.clearGeocodeNotFound();
  assert.deepEqual(open({ provider: 'openmeteo', location: 'Lemuria' }, { now: Date.now() }), []);
  assert.equal(store[KEYS.WARNINGS_KEY], undefined, 'found: its record goes');
});

test('a countdown OK\'d stays under Seen while the Pebble app hasn\'t answered on its permission yet', () => {
  localStorage.clear();
  const emery = { watchInfo: { platform: 'emery' } };
  const settings = { provider: 'openmeteo' };
  assert.deepEqual(open(settings, Object.assign({ countdownWaits: { calendar: 'denied' } }, emery)).map((w) => w.id),
    ['countdownPermission:calendar'], 'a new install\'s Calendar countdown');
  warningsStore.acknowledge('countdownPermission:calendar=s');
  assert.deepEqual(open(settings, Object.assign({ countdownUnheard: ['calendar'] }, emery)), [], 'a new PKJS life');
  assert.deepEqual(open(settings, Object.assign({ countdownWaits: { calendar: 'denied' } }, emery))
    .map((w) => [w.id, w.seen === true]), [['countdownPermission:calendar', true]]);
  assert.deepEqual(open(settings, emery), [], 'granted');
  assert.equal(store[KEYS.WARNINGS_KEY], undefined);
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
