'use strict';
// notices/domain/warnings.js: the warnings the settings page lists, derived from what the phone
// knows as the page opens (derive), the small record kept of each (track), and what the page's
// OK, Don't show again and Show do to them (acknowledge).
const test = require('node:test');
const assert = require('node:assert/strict');
const warnings = require('../../../src/pkjs/notices/domain/warnings.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const countdownSettings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const keyResult = require('../../../src/pkjs/weather/domain/keys/key-result.js');
const keySources = require('../../../src/pkjs/page/weather/keys/key-sources.js');

/** Another app's plugin: Stocks, as a slot keeps its uuid (in lower case). */
const STOCKS = '0f0e0d0c-0000-4000-8000-00000000abcd';
/** The Pebble app's own Weather plugin (plugin-values.js BUILT_IN). */
const OWN = '00000000-0000-0000-0001-000000000002';
const TIMER = '50e9ef12-a5ab-4369-a3b5-3447bfba5151';

/**
 * A slot's value (plugin-value-slots.js SlotValue): Apple Inc. in Stocks, or as `over` says.
 * @param {Object} [over] Its parts. @returns {Object}
 */
function value(over) {
  return Object.assign({ source: STOCKS, path: 'finance/stock/price', position: 0, id: 'AAPL', name: 'Apple Inc.',
    format: '', decimals: '', pluginName: 'Stocks', valueName: 'Price' }, over || {});
}

/**
 * @param {string} slotKey A slot. @param {Array<Object>} values Its values.
 * @returns {Object} Settings: the slot holds the Plugin value with them.
 */
function slot(slotKey, values) {
  return { [slotKey]: 'pluginValue', [catalog.pluginValueKeys(slotKey).values]: pluginSlots.formatValues(values) };
}

/**
 * @param {Object} v A slot's value. @returns {string} Its source's key, which its read is kept by.
 */
function keyOf(v) {
  return pluginSlots.sourceOfValue(v).key;
}

/**
 * @param {Object} v A slot's value. @param {?string} code The last read's code.
 * @returns {Object} The read records: that value's.
 */
function readOf(v, code) {
  const record = { source: keyOf(v), at: 1000, failures: 0, validUntil: null };
  if (code) { record.code = code; }
  return { [keyOf(v)]: record };
}

/**
 * What the phone knows: nothing to warn of, or as `over` says.
 * @param {Object} [over] The facts that differ. @returns {Object} warnings.js WarningFacts.
 */
function facts(over) {
  return Object.assign({ settings: { provider: 'openmeteo' }, watchInfo: { platform: 'basalt' }, notices: [],
    providerName: 'Open-Meteo', keyResults: null, keySources: keySources, placeNotFound: false,
    plugins: { available: true, list: [STOCKS] }, pluginReads: {}, countdownReads: {}, countdownWaits: {},
    notifications: null }, over || {});
}

/**
 * @param {Array<Object>} list Warnings. @returns {string[]} Their ids.
 */
function ids(list) {
  return list.map((w) => w.id);
}

test('nothing to warn of derives no warning', () => {
  assert.deepEqual(warnings.derive(facts()), []);
});

test('the notices are warnings, each by its key, with its provider, its reason and its watch line', () => {
  const list = warnings.derive(facts({ notices: [
    { key: 'location', type: 'error', watch: 'No location access', whenStale: true, reason: 'refused', since: 1 },
    { key: 'server', type: 'error', watch: 'DWD down', provider: 'DWD', since: 2 },
    { key: 'unavailable', type: 'info', since: 3 },
    { key: 'ratelimit', type: 'info', provider: 'Tomorrow.io', since: 4 },
    { key: 'coverage', type: 'error', watch: 'No data here', provider: 'DWD', since: 5 },
    { key: 'somethingElse', type: 'info', since: 6 }
  ] }));
  assert.deepEqual(list, [
    { id: 'location', kind: 'location', notice: 'location', since: 1, reason: 'refused', watch: 'No location access',
      stale: true },
    { id: 'noAnswer:server', kind: 'noAnswer', notice: 'server', since: 2, provider: 'DWD', watch: 'DWD down' },
    { id: 'noAnswer:unavailable', kind: 'noAnswer', notice: 'unavailable', since: 3, provider: 'Open-Meteo' },
    { id: 'rateLimit', kind: 'rateLimit', notice: 'ratelimit', since: 4, provider: 'Tomorrow.io' },
    { id: 'coverage', kind: 'coverage', notice: 'coverage', since: 5, provider: 'DWD', watch: 'No data here' }
  ], 'a notice of no warning\'s kind is left out; one without its provider names the weather provider now');
});

test('a location notice from before notices kept their reason reads it from its watch line', () => {
  const reasonOf = (watch) => warnings.derive(facts({ notices: [{ key: 'location', type: 'error', watch: watch,
    since: 1 }] }))[0].reason;
  assert.equal(reasonOf('No location access'), 'refused');
  assert.equal(reasonOf('Location unavailable'), 'off');
  assert.equal(reasonOf('Location not found'), 'timeout');
  assert.equal(reasonOf(undefined), 'off');
});

test('a source picked that needs a key warns while it has none, or the source refused it', () => {
  assert.deepEqual(warnings.derive(facts({ settings: { provider: 'openweathermap', owmApiKey: ' ' } })), [
    { id: 'keyMissing:owmApiKey', kind: 'keyMissing', picker: 'provider', source: 'openweathermap' }]);
  const refused = JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 401));
  assert.deepEqual(ids(warnings.derive(facts({ settings: { provider: 'openweathermap', owmApiKey: 'abc' },
    keyResults: refused }))), ['keyRejected:owmApiKey']);
  assert.deepEqual(ids(warnings.derive(facts({ settings: { provider: 'openweathermap', owmApiKey: 'abcd' },
    keyResults: refused }))), [], 'another key than the one refused: untested, no warning');
  const works = JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 200));
  assert.deepEqual(ids(warnings.derive(facts({ settings: { provider: 'openweathermap', owmApiKey: 'abc' },
    keyResults: works }))), []);
});

test('the radar\'s key warns only while a radar call is made, and a key two pickers share once', () => {
  const radar = { provider: 'openmeteo', radarProvider: 'rainbowkey', rainbowApiKey: '' };
  assert.deepEqual(ids(warnings.derive(facts({ settings: radar }))), ['keyMissing:rainbowApiKey']);
  assert.deepEqual(ids(warnings.derive(facts({ settings: Object.assign({}, radar, { radarMode: 'off' }) }))), [],
    'the radar off');
  assert.deepEqual(ids(warnings.derive(facts({ settings: radar, watchInfo: { platform: 'aplite' } }))), [],
    'a watch without the radar');
  const shared = warnings.derive(facts({ settings: { provider: 'tomorrowio', radarProvider: 'tomorrowio',
    tomorrowioApiKey: '' } }));
  assert.deepEqual(shared, [{ id: 'keyMissing:tomorrowioApiKey', kind: 'keyMissing', picker: 'provider',
    source: 'tomorrowio' }], 'one key, the weather provider\'s warning');
});

test('the provider\'s refusal joins its key\'s warning, which OK then takes off the watch', () => {
  const refused = JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 401));
  const auth = { key: 'auth', type: 'error', watch: 'Key refused', provider: 'OpenWeatherMap', since: 7 };
  assert.deepEqual(warnings.derive(facts({ settings: { provider: 'openweathermap', owmApiKey: 'abc' },
    keyResults: refused, notices: [auth] })), [
    { id: 'keyRejected:owmApiKey', kind: 'keyRejected', picker: 'provider', source: 'openweathermap', notice: 'auth',
      since: 7, watch: 'Key refused' }]);
  assert.deepEqual(warnings.derive(facts({ notices: [auth] })), [
    { id: 'auth', kind: 'auth', notice: 'auth', since: 7, provider: 'OpenWeatherMap', watch: 'Key refused' }],
    'a provider without a key: the refusal is its own warning');
});

test('the place typed in that can\'t be found', () => {
  assert.deepEqual(warnings.derive(facts({ placeNotFound: true })), [{ id: 'placeNotFound', kind: 'placeNotFound' }]);
});

test('a Plugin value slot warns of its entry gone from its plugin\'s list, its plugin gone, or refused', () => {
  const settings = Object.assign(slot('statusTopMid', [value()]), { provider: 'openmeteo' });
  const of = (code, list) => warnings.derive(facts({ settings: settings, pluginReads: readOf(value(), code),
    plugins: { available: true, list: list || [STOCKS] } }));
  assert.deepEqual(of('NOT_LISTED'), [{ id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid',
    value: 0 }]);
  assert.deepEqual(ids(of('PERMISSION_DENIED')), ['pluginRefused:statusTopMid:0']);
  assert.deepEqual(ids(of(null, ['00000000-1111-2222-3333-444444444444'])), ['pluginGone:statusTopMid:0'],
    'the phone lists plugins, Stocks not among them');
  assert.deepEqual(ids(of(null)), [], 'read fine');
  assert.deepEqual(ids(of('TIMEOUT')), [], 'a read that may go better next time');
  assert.deepEqual(ids(warnings.derive(facts({ settings: settings, plugins: { available: true, list: [STOCKS] },
    pluginReads: { [keyOf(value())]: { source: 'another', at: 1, failures: 0, validUntil: null,
      code: 'NOT_LISTED' } } }))), [], 'a record of another source');
});

test('the first in a list has no entry to lose, and each source of a slot warns once', () => {
  const first = value({ id: '', name: '', position: 1 });
  assert.deepEqual(ids(warnings.derive(facts({ settings: slot('statusTopMid', [first]),
    pluginReads: readOf(first, 'NOT_LISTED') }))), []);
  const twice = slot('statusTopMid', [value(), value({ format: 'x' })]);
  assert.deepEqual(ids(warnings.derive(facts({ settings: twice, pluginReads: readOf(value(), 'PERMISSION_DENIED') }))),
    ['pluginRefused:statusTopMid:0']);
});

test('a slot of the Pebble app\'s own plugin, or of a complication, is read live: no record, no warning', () => {
  const own = value({ source: OWN, path: 'weather/today/high', id: '', name: '', position: 1 });
  assert.deepEqual(ids(warnings.derive(facts({ settings: slot('statusTopMid', [own]), pluginReads: readOf(own,
    'PERMISSION_DENIED'), plugins: { available: true, list: [] } }))), []);
});

test('a Pebble app that can\'t read plugins warns once, for the slots and the countdowns', () => {
  const settings = Object.assign(slot('statusTopMid', [value()]), slot('statusTopLeft', [value({ id: 'MSFT' })]));
  assert.deepEqual(warnings.derive(facts({ settings: settings, plugins: { available: false, list: [] } })),
    [{ id: 'pluginsOff', kind: 'pluginsOff' }]);
  assert.deepEqual(ids(warnings.derive(facts({ settings: settings, plugins: { available: true, list: [] },
    pluginReads: readOf(value(), 'PLUGIN_UNAVAILABLE') }))), ['pluginsOff'],
  'plugins off in its settings: the phone lists none, and a read says so');
  assert.deepEqual(ids(warnings.derive(facts({ plugins: { available: false, list: [] } }))), [],
    'nothing that reads a plugin');
});

/**
 * @param {Object} [over] Settings that differ. @returns {Object} Settings: the Timer countdown kept,
 *   with Calendar's.
 */
function countdowns(over) {
  return Object.assign({ provider: 'openmeteo', [countdownSettings.LIST_KEY]: 'timer~calendar' }, over || {});
}

test('a countdown warns while the Pebble app waits for the user\'s OK, its plugin is gone, or a read was refused', () => {
  const emery = { platform: 'emery' };
  assert.deepEqual(warnings.derive(facts({ watchInfo: emery, settings: countdowns(), countdownWaits: { calendar: 'prompt' },
    plugins: { available: true, list: [TIMER] } })), [
    { id: 'countdownPermission:calendar', kind: 'countdownPermission', state: 'prompt', countdown: 'calendar' }]);
  assert.deepEqual(warnings.derive(facts({ watchInfo: emery, settings: countdowns(), countdownWaits: { calendar: 'denied' },
    plugins: { available: true, list: [TIMER] } }))[0].state, 'denied');
  assert.deepEqual(ids(warnings.derive(facts({ watchInfo: emery, settings: countdowns(),
    plugins: { available: true, list: [STOCKS] } }))), ['countdownGone:timer'],
  'the phone lists plugins, the Timer\'s not among them; the Calendar is the Pebble app\'s own');
  assert.deepEqual(ids(warnings.derive(facts({ watchInfo: emery, settings: countdowns(),
    plugins: { available: true, list: [TIMER] },
    countdownReads: { timer: { source: 'timer', at: 1, failures: 1, validUntil: null, code: 'PERMISSION_DENIED' } } }))),
  ['countdownPermission:timer']);
  assert.deepEqual(ids(warnings.derive(facts({ watchInfo: { platform: 'basalt' }, settings: countdowns(),
    countdownWaits: { calendar: 'prompt' }, plugins: { available: true, list: [] } }))), [],
  'a watch without countdowns');
  assert.deepEqual(ids(warnings.derive(facts({ watchInfo: emery, settings: countdowns({ countdownCalendar: '1' }),
    countdownWaits: { calendar: 'prompt' }, plugins: { available: true, list: [TIMER] } }))), [],
  'a countdown disabled');
});

test('without plugins, the countdowns the user picked warn once; a new install\'s Calendar doesn\'t', () => {
  const emery = { platform: 'emery' };
  assert.deepEqual(ids(warnings.derive(facts({ watchInfo: emery, settings: countdowns(),
    plugins: { available: false, list: [] } }))), ['pluginsOff']);
  assert.deepEqual(ids(warnings.derive(facts({ watchInfo: emery, settings: { provider: 'openmeteo' },
    plugins: { available: false, list: [] } }))), []);
});

test('notifications warn once the user refused them, not while the Pebble app would still ask', () => {
  assert.deepEqual(ids(warnings.derive(facts({ notifications: 'denied' }))), ['notifications']);
  assert.deepEqual(ids(warnings.derive(facts({ notifications: 'prompt' }))), []);
  assert.deepEqual(ids(warnings.derive(facts({ notifications: 'granted' }))), []);
});

test('track: a new warning comes unseen, from its notice\'s time or now; what the user did stays', () => {
  const now = 1000000;
  const current = [{ id: 'location', kind: 'location', notice: 'location', since: 500, reason: 'off' },
    { id: 'placeNotFound', kind: 'placeNotFound' }];
  const first = warnings.track(current, {}, now);
  assert.deepEqual(first.records, { location: { since: 500, seen: false, hidden: false, notice: 'location' },
    placeNotFound: { since: now, seen: false, hidden: false } });
  assert.deepEqual(first.list, [{ id: 'placeNotFound', kind: 'placeNotFound', since: now },
    { id: 'location', kind: 'location', since: 500, reason: 'off' }], 'newest first, without the notice\'s key');

  const records = { location: { since: 500, seen: true, hidden: false, notice: 'location' },
    placeNotFound: { since: 900, seen: true, hidden: true }, keyMissing: { since: 1, seen: false, hidden: false } };
  const later = warnings.track(current, records, now);
  assert.deepEqual(later.records, { location: { since: 500, seen: true, hidden: false, notice: 'location' },
    placeNotFound: { since: 900, seen: true, hidden: true } }, 'a warning that no longer holds takes its record');
  assert.deepEqual(later.list.map((w) => [w.id, w.seen === true, w.hidden === true]),
    [['placeNotFound', true, true], ['location', true, false]]);

  const again = warnings.track([Object.assign({}, current[0], { since: 800 })], records, now);
  assert.deepEqual(again.records.location, { since: 800, seen: false, hidden: false, notice: 'location' },
    'its notice came again since: new again');
});

test('track hands the page the newest warnings only', () => {
  const current = [];
  for (let i = 0; i < warnings.MAX_SHOWN + 3; i++) {
    current.push({ id: 'noAnswer:k' + i, kind: 'noAnswer', notice: 'k' + i, since: 100 + i, provider: 'X' });
  }
  const tracked = warnings.track(current, {}, 1000);
  assert.equal(tracked.list.length, warnings.MAX_SHOWN);
  assert.equal(tracked.list[0].id, 'noAnswer:k' + (warnings.MAX_SHOWN + 2));
  assert.equal(Object.keys(tracked.records).length, warnings.MAX_SHOWN + 3, 'each one kept');
});

test('acknowledge: OK files a warning under Seen, Don\'t show again hides one that offers it, Show brings it back', () => {
  const records = {
    location: { since: 1, seen: false, hidden: false, notice: 'location' },
    notifications: { since: 2, seen: false, hidden: false },
    'itemGone:statusTopMid:0': { since: 3, seen: false, hidden: false },
    pluginsOff: { since: 4, seen: true, hidden: true }
  };
  const done = warnings.acknowledge(records,
    'location=s~notifications=h~itemGone:statusTopMid:0=h~pluginsOff=u~unknown=s~bad');
  assert.deepEqual(done.records, {
    location: { since: 1, seen: true, hidden: false, notice: 'location' },
    notifications: { since: 2, seen: true, hidden: true },
    'itemGone:statusTopMid:0': { since: 3, seen: false, hidden: false },
    pluginsOff: { since: 4, seen: true, hidden: false }
  }, 'a warning that leaves -- on the watch offers no Don\'t show again');
  assert.deepEqual(done.notices, ['location'], 'the notices OK\'d: their lines come off the watch');
  assert.deepEqual(warnings.acknowledge(records, '').records, records);
  assert.deepEqual(warnings.acknowledge(records, undefined).notices, []);
});
