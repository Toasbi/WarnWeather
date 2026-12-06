'use strict';
// notices/domain/warnings.js: the warnings the settings page lists, derived from what the phone
// knows as the page opens (derive), the small record kept of each (track), and what the page's
// OK, Don't show again and Show do to them (acknowledge).
const test = require('node:test');
const assert = require('node:assert/strict');
const warnings = require('../../../src/pkjs/notices/domain/warnings.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const statusLines = require('../../../src/pkjs/status-bars/domain/status-lines.js');
const countdownSettings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const keyResult = require('../../../src/pkjs/weather/domain/keys/key-result.js');
const keySources = require('../../../src/pkjs/page/weather/keys/key-sources.js');
const { fingerprint } = require('../../../src/pkjs/weather/domain/keys/key-fingerprint.js');

/** Another app's plugin: Stocks, as a slot keeps its uuid (in lower case). */
const STOCKS = '0f0e0d0c-0000-4000-8000-00000000abcd';
/** The Pebble app's own Weather plugin (plugin-values.js BUILT_IN). */
const OWN = '00000000-0000-0000-0001-000000000002';
const TIMER = '50e9ef12-a5ab-4369-a3b5-3447bfba5151';
/** The Pebble app's own Calendar, which a Plugin value slot and the Calendar countdown read. */
const CALENDAR = '00000000-0000-0000-0001-000000000004';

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
    providerName: 'Open-Meteo', keyResults: null, keySources: keySources, place: null,
    plugins: { available: true, list: [STOCKS] }, pluginReads: {}, countdownReads: {}, countdownWaits: {},
    countdownUnheard: [], notifications: 'granted' }, over || {});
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
  const list = warnings.derive(facts({ providerName: 'DWD', notices: [
    { key: 'location', type: 'error', watch: 'No location access', whenStale: true, reason: 'refused', since: 1 },
    { key: 'server', type: 'error', watch: 'DWD down', provider: 'DWD', since: 2 },
    { key: 'unavailable', type: 'info', since: 3 },
    { key: 'ratelimit', type: 'info', provider: 'DWD', since: 4 },
    { key: 'coverage', type: 'error', watch: 'No data here', provider: 'DWD', since: 5 },
    { key: 'somethingElse', type: 'info', since: 6 }
  ] }));
  assert.deepEqual(list, [
    { id: 'location', kind: 'location', notice: 'location', since: 1, reason: 'refused', watch: 'No location access',
      stale: true },
    { id: 'noAnswer:server', kind: 'noAnswer', notice: 'server', since: 2, provider: 'DWD', watch: 'DWD down' },
    { id: 'noAnswer:unavailable', kind: 'noAnswer', notice: 'unavailable', since: 3, provider: 'DWD' },
    { id: 'rateLimit', kind: 'rateLimit', notice: 'ratelimit', since: 4, provider: 'DWD' },
    { id: 'coverage', kind: 'coverage', notice: 'coverage', since: 5, provider: 'DWD', watch: 'No data here' }
  ], 'a notice of no warning\'s kind is left out; one without its provider names the weather provider now');
});

test('a provider\'s notice of another provider than the one picked waits, unlisted, until the user switches back', () => {
  const of = (providerName) => warnings.assess(facts({ providerName: providerName, notices: [
    { key: 'location', type: 'error', watch: 'No location access', reason: 'refused', since: 1 },
    { key: 'server', type: 'error', watch: 'DWD down', provider: 'DWD', since: 2 },
    { key: 'auth', type: 'error', watch: 'Key refused', provider: 'DWD', since: 3 }
  ] }));
  assert.deepEqual(ids(of('Open-Meteo').warnings), ['location'], 'the location is no provider\'s');
  assert.deepEqual(of('Open-Meteo').carry, ['noAnswer:server', 'auth'], 'their records stay');
  assert.deepEqual(ids(of('DWD').warnings), ['location', 'noAnswer:server', 'auth']);
  assert.deepEqual(ids(of('').warnings), ['location', 'noAnswer:server', 'auth'], 'no provider known: all');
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
  const owm = { settings: { provider: 'openweathermap', owmApiKey: 'abc' }, providerName: 'OpenWeatherMap',
    notices: [auth] };
  assert.deepEqual(warnings.derive(facts(Object.assign({ keyResults: refused }, owm))), [
    { id: 'keyRejected:owmApiKey', kind: 'keyRejected', picker: 'provider', source: 'openweathermap', notice: 'auth',
      since: 7, watch: 'Key refused' }]);
  const dated = JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 401, 50));
  assert.equal(warnings.derive(facts(Object.assign({ keyResults: dated }, owm)))[0].since, 50,
    'it came when the key was refused: the notice\'s time is the first refusal\'s, of any key');
  const own = Object.assign({}, auth, { provider: 'Open-Meteo' });
  assert.deepEqual(warnings.derive(facts({ notices: [own] })), [
    { id: 'auth', kind: 'auth', notice: 'auth', since: 7, provider: 'Open-Meteo', watch: 'Key refused' }],
    'a provider without a key: the refusal is its own warning');
});

test('a key refused comes when it was refused, and a key typed in that no answer came for yet waits', () => {
  const settings = { provider: 'openweathermap', owmApiKey: 'abc' };
  const refused = warnings.assess(facts({ settings: settings,
    keyResults: JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 403, 50)) }));
  assert.deepEqual(refused.warnings, [{ id: 'keyRejected:owmApiKey', kind: 'keyRejected', picker: 'provider',
    source: 'openweathermap', since: 50 }]);
  const typed = warnings.assess(facts({ settings: { provider: 'openweathermap', owmApiKey: 'abcd' },
    keyResults: JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 403, 50)) }));
  assert.deepEqual(typed.warnings, []);
  assert.deepEqual(typed.carry, ['keyRejected:owmApiKey'], 'another key, untested: the refusal\'s record waits');
  assert.deepEqual(warnings.assess(facts({ settings: settings,
    keyResults: JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 200, 60)) })).carry, [],
  'the key works: fixed');
});

test('the radar\'s key waits while the watch isn\'t known', () => {
  const radar = { provider: 'openmeteo', radarProvider: 'rainbowkey', rainbowApiKey: '' };
  const unknown = warnings.assess(facts({ settings: radar, watchInfo: null }));
  assert.deepEqual(unknown.warnings, []);
  assert.ok(unknown.carry.indexOf('keyMissing:rainbowApiKey') !== -1 && unknown.carry.indexOf('keyRejected:rainbowApiKey')
    !== -1);
  assert.equal(warnings.assess(facts({ settings: Object.assign({ radarMode: 'off' }, radar), watchInfo: null }))
    .carry.indexOf('keyMissing:rainbowApiKey'), -1, 'the radar off: fixed, whatever the watch');
});

test('the place typed in that can\'t be found comes when LocationIQ said so, and waits while it isn\'t looked up', () => {
  const of = (place) => warnings.assess(facts({ place: place }));
  assert.deepEqual(of({ ref: 'r1', notFoundAt: 40, found: false }).warnings,
    [{ id: 'placeNotFound', kind: 'placeNotFound', from: 40, ref: 'r1' }]);
  assert.deepEqual(of({ ref: 'r1', notFoundAt: null, found: false }), { warnings: [], carry: ['placeNotFound'] },
    'its answer went after a day, or the lookup failed: the record waits');
  assert.deepEqual(of({ ref: 'r1', notFoundAt: null, found: true }), { warnings: [], carry: [] }, 'found: fixed');
  assert.deepEqual(of(null), { warnings: [], carry: [] }, 'no place typed in: fixed');
});

test('a Plugin value slot warns of its entry gone from its plugin\'s list, its plugin gone, or refused', () => {
  const settings = Object.assign(slot('statusTopMid', [value()]), { provider: 'openmeteo' });
  const of = (code, list) => warnings.derive(facts({ settings: settings, pluginReads: readOf(value(), code),
    plugins: { available: true, list: list || [STOCKS] } }));
  assert.deepEqual(of('NOT_LISTED'), [{ id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid',
    value: 0, ref: fingerprint(STOCKS + '/finance/stock/AAPL'), from: 1000 }],
  'from the read that found it; the entry it is about, as a fingerprint');
  assert.deepEqual(ids(of('PERMISSION_DENIED')), ['pluginRefused:statusTopMid:0']);
  assert.deepEqual(ids(of(null, ['00000000-1111-2222-3333-444444444444'])), ['pluginGone:statusTopMid:0'],
    'the phone lists plugins, Stocks not among them');
  assert.deepEqual(ids(of(null)), [], 'read fine');
  assert.deepEqual(ids(of('TIMEOUT')), [], 'a read that may go better next time');
  assert.deepEqual(ids(warnings.derive(facts({ settings: settings, plugins: { available: true, list: [STOCKS] },
    pluginReads: { [keyOf(value())]: { source: 'another', at: 1, failures: 0, validUntil: null,
      code: 'NOT_LISTED' } } }))), [], 'a record of another source');
});

test('a Plugin value slot\'s warning waits while the phone can\'t tell whether it holds', () => {
  const settings = Object.assign(slot('statusTopMid', [value()]), { provider: 'openmeteo' });
  const gone = 'pluginGone:statusTopMid:0';
  const item = 'itemGone:statusTopMid:0';
  const refused = 'pluginRefused:statusTopMid:0';
  const of = (reads, list) => warnings.assess(facts({ settings: settings, pluginReads: reads,
    plugins: { available: true, list: list || [STOCKS] } }));
  assert.deepEqual(of(readOf(value(), 'TIMEOUT')).carry, [item, refused], 'a read that failed otherwise says nothing');
  assert.deepEqual(of(readOf(value(), 'UNKNOWN')).carry, [item, refused]);
  assert.deepEqual(of({}).carry, [item, refused], 'no read yet');
  assert.deepEqual(of(readOf(value(), null)).carry, [], 'read fine: fixed');
  assert.deepEqual(of(readOf(value(), null), []).carry, [gone, 'pluginsOff'],
    'the phone lists no plugin: whether Stocks is there, or plugins are off, isn\'t known');
  assert.deepEqual(warnings.assess(facts({ settings: settings, watchInfo: {}, pluginReads: readOf(value(), null) })).carry,
    ['pluginGone:', 'itemGone:', 'pluginRefused:', 'countdownGone:', 'countdownPermission:'],
    'the watch isn\'t known: which bars it shows isn\'t either');
});

test('the first in a list has no entry to lose, and each source of a slot warns once', () => {
  const first = value({ id: '', name: '', position: 1 });
  assert.deepEqual(ids(warnings.derive(facts({ settings: slot('statusTopMid', [first]),
    pluginReads: readOf(first, 'NOT_LISTED') }))), []);
  const twice = slot('statusTopMid', [value(), value({ format: 'x' })]);
  assert.deepEqual(ids(warnings.derive(facts({ settings: twice, pluginReads: readOf(value(), 'PERMISSION_DENIED') }))),
    ['pluginRefused:statusTopMid:0']);
});

test('a slot of the Pebble app\'s own plugin, read live, warns of a refusal kept alone, and nothing of it waits', () => {
  const own = value({ source: OWN, path: 'weather/today/high', id: '', name: '', position: 1 });
  const settings = slot('statusTopMid', [own]);
  const of = (reads) => warnings.assess(facts({ settings: settings, pluginReads: reads }));
  assert.deepEqual(of(readOf(own, 'PERMISSION_DENIED')).warnings, [{ id: 'pluginRefused:statusTopMid:0',
    kind: 'pluginRefused', slot: 'statusTopMid', value: 0, ref: fingerprint(OWN), from: 1000 }]);
  assert.deepEqual(of({}), { warnings: [], carry: [] },
    'none kept: not refused; and the phone lists plugins, its own not among them, as it is always there');
  assert.deepEqual(of(readOf(own, 'TIMEOUT')), { warnings: [], carry: [] }, 'a live read keeps no other code');
});

/**
 * @param {string} slotKey A slot. @param {string} code An app slot's item code.
 * @param {Object} [choice] What its dialog picks (app-slots.js Choice): the app's start by default.
 * @returns {Object} Settings: the slot holds the app, with the text and values the choice writes.
 */
function appSlot(slotKey, code, choice) {
  const app = appSlots.appOf(code);
  const built = appSlots.build(app, Object.assign(appSlots.startChoice(app), choice || {}));
  const keys = catalog.pluginValueKeys(slotKey);
  return { [slotKey]: code, [keys.text]: built.text, [keys.values]: pluginSlots.formatValues(built.values) };
}

/**
 * @param {Object} settings Settings. @param {string} slotKey A slot. @param {?string} code The last read's code.
 * @returns {Object} The read records: each of the slot's values read with that code.
 */
function readsOf(settings, slotKey, code) {
  return Object.assign({}, ...pluginSlots.slotOf(settings, slotKey).values.map((v) => readOf(v, code)));
}

/**
 * @param {string} property A property of the Calendar's events. @returns {Object} A slot's value:
 *   that property of the next event, of the Pebble app's own Calendar.
 */
function calendarValue(property) {
  return value({ source: CALENDAR, path: 'calendar/event/' + property, position: 1, id: '', name: '',
    pluginName: 'Calendar', valueName: '' });
}

/** Apple Inc., as the Stock slot's dialog picks it by the exact item. */
const AAPL = { position: 0, id: 'AAPL', name: 'Apple Inc.' };

/**
 * @param {Object} settings Settings. @param {string} code The code a live read kept (plugin-value-live.js).
 * @returns {Object} The read records: each source the slots read now, refused at 1000.
 */
function liveReadsOf(settings, code) {
  const out = {};
  statusLines.wantedPluginValues(settings, { platform: 'basalt' }).forEach((read) => {
    out[read.source.key] = { source: read.source.key, at: 1000, failures: 1, validUntil: null, code: code };
  });
  return out;
}

test('an app slot warns once of its app gone or refused, or its entry gone, however many of its values read it', () => {
  const stock = appSlot('statusTopMid', 'stock', { place: AAPL });
  const of = (code, list, settings) => warnings.derive(facts({ settings: settings || stock,
    pluginReads: readsOf(settings || stock, 'statusTopMid', code), plugins: { available: true, list: list } }));
  assert.equal(pluginSlots.slotOf(stock, 'statusTopMid').values.length, 2, 'the ticker and today\'s change');
  assert.deepEqual(of('NOT_LISTED', [appSlots.STOCKS]), [{ id: 'itemGone:statusTopMid:0', kind: 'itemGone',
    slot: 'statusTopMid', value: 0, ref: fingerprint(appSlots.STOCKS + '/finance/stock/AAPL'), from: 1000 }]);
  assert.deepEqual(ids(of('PERMISSION_DENIED', [appSlots.STOCKS])), ['pluginRefused:statusTopMid:0']);
  assert.deepEqual(ids(of(null, [STOCKS])), ['pluginGone:statusTopMid:0'],
    'the phone lists plugins, Stocks not among them');
  const price = appSlot('statusTopMid', 'stock', { show: 'priceAlone', place: AAPL });
  assert.equal(of('NOT_LISTED', [appSlots.STOCKS], price)[0].ref, of('NOT_LISTED', [appSlots.STOCKS])[0].ref,
    'another Show choice of the same stock: the same warning, not a new one');
  assert.deepEqual(ids(warnings.derive(facts({ settings: { statusTopMid: 'stock' }, plugins: { available: true,
    list: [STOCKS] } }))), ['pluginGone:statusTopMid:0'], 'just picked, with no values yet: it reads the app\'s start');
});

test('a Plugin value slot warns once of a plugin, and of each entry gone', () => {
  const two = slot('statusTopMid', [value(), value({ id: 'MSFT', name: 'Microsoft' })]);
  const of = (code, list) => ids(warnings.derive(facts({ settings: two, pluginReads: readsOf(two, 'statusTopMid', code),
    plugins: { available: true, list: list || [STOCKS] } })));
  assert.deepEqual(of(null, [OWN]), ['pluginGone:statusTopMid:0']);
  assert.deepEqual(of('PERMISSION_DENIED'), ['pluginRefused:statusTopMid:0']);
  assert.deepEqual(of('NOT_LISTED'), ['itemGone:statusTopMid:0', 'itemGone:statusTopMid:1'], 'two stocks gone: two');
});

test('the Calendar refused: a slot that reads it warns, from when the refusal came', () => {
  const event = slot('statusTopMid', [calendarValue('name')]);
  assert.deepEqual(warnings.derive(facts({ settings: event, pluginReads: liveReadsOf(event, 'PERMISSION_DENIED') })),
    [{ id: 'pluginRefused:statusTopMid:0', kind: 'pluginRefused', slot: 'statusTopMid',
    value: 0, ref: fingerprint(CALENDAR), from: 1000 }]);
  assert.deepEqual(ids(warnings.derive(facts({ settings: event }))), [], 'no refusal kept');
});

test('on a watch with countdowns, the Calendar countdown\'s permission warning says the slot\'s refusal too: once', () => {
  const emery = { platform: 'emery' };
  const event = slot('statusTopMid', [calendarValue('name')]);
  const of = (over) => warnings.derive(facts(Object.assign({ watchInfo: emery, settings: Object.assign(countdowns(),
    event), pluginReads: liveReadsOf(event, 'PERMISSION_DENIED'), plugins: { available: true, list: [TIMER] } },
  over)));
  assert.deepEqual(of({ countdownWaits: { calendar: 'denied' } }), [{ id: 'countdownPermission:calendar',
    kind: 'countdownPermission', state: 'denied', countdown: 'calendar', slots: ['statusTopMid'],
    ref: fingerprint('countdownPermission:calendar/statusTopMid') }]);
  assert.deepEqual(ids(of({})), ['pluginRefused:statusTopMid:0'], 'the Calendar countdown found it granted');
  assert.deepEqual(ids(of({ countdownWaits: { calendar: 'denied' }, settings: Object.assign(countdowns({
    countdownCalendar: '1' }), event) })), ['pluginRefused:statusTopMid:0'], 'the Calendar countdown disabled');
  assert.deepEqual(ids(of({ countdownReads: { timer: { source: 'timer', at: 1, failures: 1, validUntil: null,
    code: 'PERMISSION_DENIED' } } })), ['pluginRefused:statusTopMid:0', 'countdownPermission:timer'],
  'another countdown\'s refusal is another plugin\'s');
});

test('a Plugin value slot with two of the Calendar\'s values folds into the countdown\'s warning once', () => {
  const two = slot('statusTopMid', [calendarValue('name'), calendarValue('location')]);
  const settings = Object.assign(countdowns(), two);
  const of = (over) => warnings.derive(facts(Object.assign({ watchInfo: { platform: 'emery' }, settings: settings,
    pluginReads: liveReadsOf(two, 'PERMISSION_DENIED'), plugins: { available: true, list: [TIMER] } }, over)));
  assert.equal(Object.keys(liveReadsOf(two, 'PERMISSION_DENIED')).length, 2, 'a read for each value, both refused');
  assert.deepEqual(ids(of({})), ['pluginRefused:statusTopMid:0'], 'the slot warns once, of its first value');
  assert.deepEqual(of({ countdownWaits: { calendar: 'denied' } }).map((w) => [w.id, w.slots, w.ref]),
    [['countdownPermission:calendar', ['statusTopMid'], fingerprint('countdownPermission:calendar/statusTopMid')]]);
});

test('a countdown\'s permission warning that takes a slot\'s refusal comes new, never hidden or Seen as the '
  + 'countdown\'s alone was', () => {
  const emery = { platform: 'emery' };
  const event = slot('statusTopMid', [calendarValue('name')]);
  const open = (pluginReads) => warnings.assess(facts({ watchInfo: emery, settings: Object.assign(countdowns(), event),
    countdownWaits: { calendar: 'denied' }, pluginReads: pluginReads, plugins: { available: true, list: [TIMER] } }));
  const alone = open({});
  const folded = open(liveReadsOf(event, 'PERMISSION_DENIED'));
  const id = 'countdownPermission:calendar';
  assert.deepEqual([ids(alone.warnings), ids(folded.warnings)], [[id], [id]], 'one id: the slot\'s refusal folds in');
  [['h', 'Don\'t show again'], ['s', 'OK']].forEach(([word, what]) => {
    const records = warnings.acknowledge(warnings.track(alone.warnings, {}, 1000, alone.carry).records,
      id + '=' + word).records;
    assert.equal(warnings.track(alone.warnings, records, 2000, alone.carry).list[0].seen, true,
      what + ' on the countdown\'s alone stays while it is alone');
    const now = warnings.track(folded.warnings, records, 3000, folded.carry);
    assert.deepEqual(now.list.map((w) => [w.id, w.since, w.seen === true, w.hidden === true]), [[id, 3000, false, false]],
      'the slot\'s refusal comes new, after ' + what + ' on the countdown\'s alone');
    const seen = warnings.acknowledge(now.records, id + '=s').records;
    assert.equal(warnings.track(folded.warnings, seen, 4000, folded.carry).list[0].seen, true, 'OK on it stays');
  });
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
    { id: 'countdownPermission:calendar', kind: 'countdownPermission', state: 'prompt', countdown: 'calendar',
      ref: fingerprint('countdownPermission:calendar') }]);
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

test('a countdown read refused comes when it was read, and the Pebble app\'s plugins off show in a read', () => {
  const emery = { platform: 'emery' };
  const read = (code) => ({ timer: { source: 'timer', at: 70, failures: 1, validUntil: null, code: code } });
  assert.deepEqual(warnings.derive(facts({ watchInfo: emery, settings: countdowns(), countdownReads: read('PERMISSION_DENIED'),
    plugins: { available: true, list: [TIMER] } })), [{ kind: 'countdownPermission', state: 'denied', from: 70,
    id: 'countdownPermission:timer', countdown: 'timer', ref: fingerprint('countdownPermission:timer') }]);
  assert.deepEqual(warnings.derive(facts({ watchInfo: emery, settings: countdowns(), countdownReads: read('PLUGIN_UNAVAILABLE'),
    plugins: { available: true, list: [] } })), [{ id: 'pluginsOff', kind: 'pluginsOff', from: 70 }],
  'Pebble app 1.11 to 1.18 with plugins off: the phone lists none, and a read says so');
});

test('a countdown\'s warning waits while the phone can\'t tell whether it holds', () => {
  const emery = { platform: 'emery' };
  const of = (over) => warnings.assess(facts(Object.assign({ watchInfo: emery, settings: countdowns(),
    plugins: { available: true, list: [TIMER] }, countdownReads: { timer: { source: 'timer', at: 1, failures: 0,
      validUntil: null } } }, over)));
  assert.deepEqual(of({}).carry, [], 'the Timer read fine, the Calendar granted');
  assert.deepEqual(of({ countdownUnheard: ['calendar'] }).carry, ['countdownPermission:calendar'],
    'the Pebble app hasn\'t answered on the Calendar permission yet');
  assert.deepEqual(of({ countdownReads: { timer: { source: 'timer', at: 1, failures: 2, validUntil: null,
    code: 'TIMEOUT' } } }).carry, ['countdownPermission:timer'], 'a TIMEOUT after the refusal says nothing');
  assert.deepEqual(of({ countdownReads: {} }).carry, ['countdownPermission:timer'], 'no read yet');
  assert.deepEqual(of({ plugins: { available: true, list: [] } }).carry, ['countdownGone:timer', 'pluginsOff'],
    'the phone lists no plugin');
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
  assert.deepEqual(warnings.assess(facts({ notifications: null })), { warnings: [], carry: ['notifications'] },
    'the Pebble app hasn\'t said yet: the record waits');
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

test('track keeps the records of the warnings whose fact isn\'t known now, unlisted', () => {
  const records = { notifications: { since: 1, seen: true, hidden: true },
    'itemGone:statusTopMid:0': { since: 2, seen: true, hidden: false, ref: 'r' },
    'pluginGone:statusTopLeft:1': { since: 3, seen: true, hidden: false, ref: 'r' },
    placeNotFound: { since: 4, seen: true, hidden: false, ref: 'p' } };
  const tracked = warnings.track([], records, 1000, ['notifications', 'itemGone:statusTopMid:0', 'pluginGone:']);
  assert.deepEqual(tracked.list, []);
  assert.deepEqual(tracked.records, { notifications: records.notifications,
    'itemGone:statusTopMid:0': records['itemGone:statusTopMid:0'],
    'pluginGone:statusTopLeft:1': records['pluginGone:statusTopLeft:1'] }, 'by its id, or by its kind; fixed: gone');
  assert.deepEqual(warnings.track([{ id: 'notifications', kind: 'notifications' }], tracked.records, 2000).list,
    [{ id: 'notifications', kind: 'notifications', since: 1, seen: true, hidden: true }], 'it comes back as it was');
});

test('track: from dates a new record only; another ref makes it new', () => {
  const held = { 'itemGone:statusTopMid:0': { since: 200, seen: true, hidden: false, ref: 'r1' } };
  const w = (over) => Object.assign({ id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid', value: 0,
    ref: 'r1' }, over);
  const later = warnings.track([w({ from: 900 })], held, 1000);
  assert.deepEqual(later.records, held, 'read again later, still gone: as it was');
  assert.deepEqual(later.list, [{ id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid', value: 0,
    since: 200, seen: true }], 'without the ref');
  assert.deepEqual(warnings.track([w({ from: 900, ref: 'r2' })], held, 1000).records['itemGone:statusTopMid:0'],
    { since: 900, seen: false, hidden: false, ref: 'r2' }, 'another value in the slot: new, from its read');
  assert.equal(warnings.track([w({ from: 5000 })], {}, 1000).records['itemGone:statusTopMid:0'].since, 1000,
    'a time after now: now');
  const unnamed = { 'itemGone:statusTopMid:0': { since: 200, seen: true, hidden: false } };
  assert.deepEqual(warnings.track([w({ from: 900 })], unnamed, 1000).records['itemGone:statusTopMid:0'],
    { since: 200, seen: true, hidden: false, ref: 'r1' }, 'a record without a ref takes the warning\'s');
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

test('acknowledge: each word counts once, so the Save return can bring again what the page\'s line brought', () => {
  const records = { location: { since: 1, seen: false, hidden: false, notice: 'location' },
    notifications: { since: 2, seen: false, hidden: false } };
  const first = warnings.acknowledge(records, 'location=s~notifications=h');
  assert.deepEqual(first.notices, ['location']);
  const again = warnings.acknowledge(first.records, 'location=s~notifications=h');
  assert.deepEqual(again.records, first.records, 'nothing changes');
  assert.deepEqual(again.notices, [], 'and a line that came back since stays on the watch');
  assert.deepEqual(warnings.acknowledge(first.records, 'notifications=u').records.notifications,
    { since: 2, seen: true, hidden: false }, 'Show after the line hid it');
});
