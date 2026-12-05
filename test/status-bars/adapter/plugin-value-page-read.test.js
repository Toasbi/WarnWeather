'use strict';
// The settings page's read of a plugin's item (plugin-value-page-read.js): only an item the
// Plugin value dialog lists, every value it lists of it with the instances' names, one read
// with the slots' reads of the item, which it counts for, and the answer as a value keeps each
// reading. How the slots read is plugin-value-source.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');
const { withHost } = require('../../helpers/rebake-host.js');
const { fakePebble, heldTimers, reading, preferencesPlugin } = require('../../helpers/plugin-host.js');
const { pluginValueSlot } = require('../../helpers/status-slots.js');

// AGENTS.md: a module that touches storage needs `global.localStorage` mocked BEFORE the
// watch modules load. One store object, emptied in place.
const storage = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
  setItem(k, v) { storage[k] = String(v); },
  removeItem(k) { delete storage[k]; }
};

const pluginValueSource = require('../../../src/pkjs/status-bars/adapter/plugin-value-source.js');
const pageRead = require('../../../src/pkjs/status-bars/adapter/plugin-value-page-read.js');
const statusRebake = require('../../../src/pkjs/status-bars/application/status-rebake.js');
const KEYS = require('../../../src/pkjs/settings/domain/storage-keys.js');

// Every line logged, kept for the test that no value ever is.
const logged = [];
const realLog = console.log;
test.before(() => { console.log = function () { logged.push(Array.prototype.join.call(arguments, ' ')); }; });
test.after(() => { console.log = realLog; });

const NOON = new Date(2026, 10, 21, 12, 0, 0).getTime();
const OWN = 'aaaaaaaa-0000-4000-8000-000000000000';
/** Another app's plugin with a list of stocks. */
const STOCKS = 'a1b2c3d4-0000-4000-8000-000000000001';
/** Another app's calendar, whose events start and end. */
const CALENDAR = 'c1b2c3d4-0000-4000-8000-000000000003';
/** The Pebble app's own Calendar, whose events the Next event slot reads whole (app-slots.js readsWhole). */
const OWN_CALENDAR = '00000000-0000-0000-0001-000000000004';
const PLUGINS = [
  { uuid: CALENDAR, name: 'Calendar', actions: [], sources: [{ category: 'calendar', items: ['event'], supportsMultiple: true,
    properties: { title: ['shortText'], starts_at: ['timestamp'], ends_at: ['timestamp'] } }] },
  { uuid: OWN_CALENDAR, name: 'Calendar', actions: [], sources: [{ category: 'calendar', items: ['event'],
    supportsMultiple: true, properties: { name: ['shortText'], starts_at: ['timestamp'], ends_at: ['timestamp'],
      calendar: ['shortText'] } }] },
  { uuid: STOCKS, name: 'Stocks', actions: [], sources: [{ category: 'stocks', items: ['watchlist'], supportsMultiple: true,
    properties: { ticker: ['shortText'], name: ['shortText'], price: ['numericValue'], change_pct: ['numericValue'],
      url: ['shortText'], chart: ['series'] } }] },
  { uuid: 'b1b2c3d4-0000-4000-8000-000000000002', name: 'Alarm', actions: [],
    sources: [{ category: 'alarm', items: ['ring'], properties: { ringing: ['boolean'] }, callerPermissions: ['Camera'] }] },
  preferencesPlugin(),
  { uuid: OWN, name: 'WarnWeather', actions: [], sources: [{ category: 'weather', items: ['now'], properties: { temp: ['numericValue'] } }] }
];
/** The Watch bar's left slot showing the first stock's price. */
const PRICE = pluginValueSlot('statusTopLeft', { plugin: STOCKS, id: 'stocks/watchlist/price' });
const PRICE_KEY = STOCKS + '/stocks/watchlist/price';

/**
 * One stock, as the plugin sends it.
 * @param {string} ticker Its ticker, its instance's id.
 * @param {string} name Its name.
 * @param {number} price Its price.
 * @returns {Object} The instance.
 */
function stock(ticker, name, price) {
  return { instanceId: ticker, properties: { ticker: { shortText: { text: ' ' + ticker + ' ' } },
    name: { shortText: { text: name } }, price: { numericValue: { value: price, unit: '$' } } } };
}

/** The plugin's answer: two stocks. */
const ANSWER = { pluginUuid: STOCKS, instances: [stock('AAPL', 'Apple Inc.', 189.84), stock('MSFT', 'Microsoft', 412.5)] };

/**
 * Boot the slots' source and the page's read, every dependency injected: a PKJS start.
 * @param {Object} settings The settings.
 * @returns {Object} Handle: .pebble, .read(message) handing back the answers, .clock.
 */
function boot(settings) {
  Object.keys(storage).forEach((k) => { delete storage[k]; });
  const h = { clock: NOON, pebble: fakePebble(PLUGINS), timers: [], settings };
  statusRebake.init(withHost({ getSettings: () => h.settings, getBakeFacts: () => ({}), sendWeather: () => {},
    now: () => h.clock }));
  pluginValueSource.init({ pebble: h.pebble, getSettings: () => h.settings, getWatchInfo: () => ({ platform: 'basalt' }),
    now: () => h.clock, timers: heldTimers(h.timers), permissions: ['Location'], getComplications: () => null });
  const handler = pageRead.create({ pebble: h.pebble, getSettings: () => h.settings, getComplications: () => null,
    permissions: ['Location'], ownUuid: OWN, now: () => h.clock });
  h.read = (message) => {
    const answers = [];
    handler(Object.assign({ type: 'pluginRead' }, message), (a) => answers.push(a));
    return answers;
  };
  return h;
}

test('a read of a listed item asks for every value the dialog lists, with the names, of 16 stocks', () => {
  const h = boot({});
  const answers = h.read({ plugin: STOCKS.toUpperCase(), category: 'stocks', item: 'watchlist' });
  assert.equal(h.pebble.subs.length, 1);
  // Not the link, nor the chart (a series): the dialog lists neither.
  assert.deepEqual(h.pebble.subs[0].request, { category: 'stocks', item: 'watchlist',
    properties: ['ticker', 'name', 'price', 'change_pct'], plugin: STOCKS, limit: 16 });
  assert.deepEqual(answers, []);
  h.pebble.subs[0].push(ANSWER);
  assert.deepEqual(answers, [{ at: NOON, instances: [
    { id: 'AAPL', name: 'Apple Inc.', values: { ticker: reading({ short: 'AAPL' }), name: reading({ short: 'Apple Inc.' }),
      price: reading({ number: 189.84, unit: '$' }), change_pct: null } },
    { id: 'MSFT', name: 'Microsoft', values: { ticker: reading({ short: 'MSFT' }), name: reading({ short: 'Microsoft' }),
      price: reading({ number: 412.5, unit: '$' }), change_pct: null } }] }]);
  // No slot reads the item: nothing of it is kept.
  assert.equal(storage[KEYS.PLUGIN_INSTANCES], undefined);
  assert.equal(storage[KEYS.PLUGIN_VALUES], undefined);
});

test('an event\'s start is read with its end, from the same event, as the slots read it', () => {
  const h = boot({});
  const answers = h.read({ plugin: CALENDAR, category: 'calendar', item: 'event' });
  const start = NOON + 30 * 60 * 1000;
  const at = (ms) => ({ timestamp: { value: ms / 1000 } });
  h.pebble.subs[0].push({ pluginUuid: CALENDAR, instances: [
    { instanceId: 'e1', properties: { title: { shortText: { text: 'Standup' } }, starts_at: at(start),
      ends_at: at(start + 60 * 60 * 1000) } },
    { instanceId: 'e2', properties: { title: { shortText: { text: 'Review' } }, starts_at: at(start + 2 * 60 * 60 * 1000) } }] });
  const starts = answers[0].instances.map((one) => one.values.starts_at);
  assert.deepEqual([starts[0].time, starts[0].endTime], [start, start + 60 * 60 * 1000]);
  assert.equal('endTime' in starts[1], false, 'an event without an end: never the next one\'s');
});

test('the Calendar\'s events, which the Next event slot reads whole, are read as it reads them: the first 30', () => {
  const h = boot({});
  h.read({ plugin: CALENDAR, category: 'calendar', item: 'event' });
  assert.equal(h.pebble.subs[0].request.limit, 16, 'another app\'s calendar: as many as the dialog lists');
  const answers = h.read({ plugin: OWN_CALENDAR, category: 'calendar', item: 'event' });
  assert.equal(h.pebble.subs[1].request.limit, 30);
  const at = (ms) => ({ timestamp: { value: ms / 1000 } });
  h.pebble.subs[1].push({ pluginUuid: OWN_CALENDAR, instances: Array.from({ length: 35 }, (_, i) => ({
    instanceId: 'e' + i, properties: { name: { shortText: { text: 'Event ' + i } }, starts_at: at(NOON + (i + 1) * 3600000) } })) });
  assert.deepEqual([answers[0].instances.length, answers[0].instances[29].values.name.short], [30, 'Event 29']);
});

test('a slot that reads the item reads with the page: one read, which counts in its schedule', () => {
  const h = boot(PRICE);
  // The start's read of the slot's value, answered.
  assert.equal(h.pebble.subs.length, 1);
  h.pebble.subs[0].push(ANSWER);
  h.clock += 20 * 60 * 1000;
  const answers = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  assert.equal(h.pebble.subs.length, 2);
  h.pebble.subs[1].push({ pluginUuid: STOCKS, instances: [stock('AAPL', 'Apple Inc.', 190.1)] });
  assert.equal(answers[0].instances[0].values.price.number, 190.1);
  const value = pluginValueSource.bakeFacts().valueOf({ key: PRICE_KEY });
  assert.equal(value.reading.number, 190.1);
  assert.equal(value.at, h.clock);
  assert.equal(JSON.parse(storage[KEYS.PLUGIN_VALUE_READS])[PRICE_KEY].at, h.clock);
  // Read just now: the next minute reads nothing.
  pluginValueSource.onTick();
  assert.equal(h.pebble.subs.length, 2);
});

test('the page\'s read of an item while a slot\'s read of it is out waits for that answer: never two reads at once', () => {
  const h = boot(PRICE);
  assert.equal(h.pebble.subs.length, 1, 'the start\'s read of the slot\'s value, out');
  const answers = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  assert.equal(h.pebble.subs.length, 1, 'held');
  h.pebble.subs[0].push(ANSWER);
  assert.deepEqual(answers, [], 'that answer brings the price alone, and the page lists more');
  assert.equal(h.pebble.subs.length, 2, 'read once it came');
  h.pebble.subs[1].push(ANSWER);
  assert.equal(answers[0].instances[1].values.name.short, 'Microsoft');
});

test('a failure of the slot\'s read out is the page\'s too: the plugin is not run again at once', () => {
  const h = boot(PRICE);
  const answers = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  h.pebble.subs[0].fail('PERMISSION_DENIED');
  assert.deepEqual(answers, [{ error: 'PERMISSION_DENIED' }]);
  assert.equal(h.pebble.subs.length, 1);
});

test('a slot\'s read made while the page\'s read of the item is out takes its answer: the plugin runs once', () => {
  const h = boot({});
  const answers = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  h.settings = PRICE;
  pluginValueSource.refresh();
  assert.equal(h.pebble.subs.length, 1, 'held behind the page\'s');
  h.pebble.subs[0].push(ANSWER);
  assert.equal(answers.length, 1);
  assert.equal(pluginValueSource.bakeFacts().valueOf({ key: PRICE_KEY }).reading.number, 189.84);
  assert.equal(JSON.parse(storage[KEYS.PLUGIN_VALUE_READS])[PRICE_KEY].at, NOON, 'a read in its schedule');
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.PLUGIN_INSTANCES])), [STOCKS + '/stocks/watchlist'],
    'its instances kept, as a slot\'s read keeps them');
  assert.equal(h.pebble.subs.length, 1);
  // A failure is each one's: none reads again at once.
  h.clock += 20 * 60 * 1000;
  const later = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  h.clock += 60 * 60 * 1000;
  pluginValueSource.onTick();
  assert.equal(h.pebble.subs.length, 2, 'the slot\'s read, due, held behind the page\'s');
  h.pebble.subs[1].fail('TIMEOUT');
  assert.deepEqual(later, [{ error: 'TIMEOUT' }]);
  assert.equal(JSON.parse(storage[KEYS.PLUGIN_VALUE_READS])[PRICE_KEY].failures, 1);
  assert.equal(h.pebble.subs.length, 2);
});

test('an item the dialog does not list is never read', () => {
  const h = boot({});
  [
    { plugin: 'c0ffee00-0000-4000-8000-000000000009', category: 'stocks', item: 'watchlist' },
    { plugin: STOCKS, category: 'stocks', item: 'portfolio' },
    { plugin: STOCKS, category: 'shares', item: 'watchlist' },
    // A permission this app never declared.
    { plugin: 'b1b2c3d4-0000-4000-8000-000000000002', category: 'alarm', item: 'ring' },
    // The Preferences plugin's complications are read by their place, and its own readings never.
    { plugin: preferencesPlugin().uuid, category: 'preferences', item: 'complications' },
    { plugin: OWN, category: 'weather', item: 'now' },
    { category: 'stocks', item: 'watchlist' }
  ].forEach((message) => {
    assert.deepEqual(h.read(message), [{ error: 'NOT_LISTED' }], JSON.stringify(message));
  });
  assert.equal(h.pebble.subs.length, 0);
});

test('a read that fails is answered with its code, and the log names the code alone', () => {
  const h = boot({});
  const answers = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  h.pebble.subs[0].fail('PERMISSION_DENIED');
  assert.deepEqual(answers, [{ error: 'PERMISSION_DENIED' }]);
  assert.ok(logged.includes('plugin-value: the settings page\'s read failed (PERMISSION_DENIED).'));
  // The read's own timeout fires: TIMEOUT.
  const later = h.read({ plugin: STOCKS, category: 'stocks', item: 'watchlist' });
  h.timers.filter((t) => t.ms === 45000).pop().fn();
  assert.deepEqual(later, [{ error: 'TIMEOUT' }]);
});

test('before the slots are set up, a read fails as a plugin not there would', () => {
  // A fresh copy of the source, never init()ed.
  delete require.cache[require.resolve('../../../src/pkjs/status-bars/adapter/plugin-value-source.js')];
  delete require.cache[require.resolve('../../../src/pkjs/status-bars/adapter/plugin-value-page-read.js')];
  const fresh = require('../../../src/pkjs/status-bars/adapter/plugin-value-page-read.js');
  const answers = [];
  fresh.create({ pebble: fakePebble(PLUGINS), getSettings: () => ({}), getComplications: () => null,
    permissions: ['Location'], ownUuid: OWN, now: () => NOON })({ type: 'pluginRead', plugin: STOCKS, category: 'stocks',
    item: 'watchlist' }, (a) => answers.push(a));
  assert.deepEqual(answers, [{ error: 'PLUGIN_UNAVAILABLE' }]);
});

test('no value nor name of another app\'s is ever logged', () => {
  ['AAPL', 'Apple', 'Microsoft', '189', '190', '412'].forEach((text) => {
    assert.ok(!logged.some((line) => line.indexOf(text) !== -1), text);
  });
});
