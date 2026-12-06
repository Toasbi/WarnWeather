// test/shell/index-plugin-value-list.test.js
// The Plugin value slots' dialogs (page/status-bars/plugin-value-page.js) list the plugins the
// phone lists and show the values read last. The page asks for both as it opens, over its line
// (its pluginList message, which index.js answers through settings/adapter/page-messages.js and
// status-bars/adapter/plugin-value-page-list.js); none of it rides the page's URL. A dropped
// handler, or the wrong permissions or uuid handed to the list, would leave the dialog empty or
// listing this app's own plugin on a real phone while every settings-page test (which sets the
// answer itself) stayed green. The phone answers only where the status lists offer the slot.
// Boots the REAL index.js (as index-feature-tips.test.js does), opens settings and asks for the
// list as the page does. And the one wire between the user's complications and a slot's value: a
// change of the list reads the slot's place again at once. And an install from before 3.5.0,
// whose one Plugin value moves into each slot that holds it, with its value. And a countdown
// dialog's read of the Calendar (its countdownRead message: alerts/adapter/countdown-page-read.js),
// which index.js answers with the countdown's value, so the Pebble app asks for its permission
// while the page is open.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { userDataOf } = require('../helpers/settings-url.js');
const { reading, preferencesPlugin, complicationsAnswer } = require('../helpers/plugin-host.js');
const { PREFERENCES } = require('../../src/pkjs/status-bars/domain/plugin-values.js');
const { pluginValueSlot } = require('../helpers/status-slots.js');
const { OWN_CALENDAR } = require('../../src/pkjs/alerts/domain/countdown-plugins.js');

const PKJS_DIR = path.resolve(__dirname, '..', '..', 'src', 'pkjs') + path.sep;
const WEATHER = 'aaaaaaaa-0000-0000-0000-000000000001';
const KEY = WEATHER + '/weather/now/level';
const VALUE = { source: KEY, at: 1700000000000, validUntil: null, reading: reading({ short: '5 d', number: 5, unit: 'd' }) };

/**
 * @param {string} slotKey A slot. @param {string} plugin Its plugin's uuid. @param {string} id The value of it.
 * @returns {Object} The settings that put the Plugin value in the slot with that pick.
 */
function slot(slotKey, plugin, id) {
  return pluginValueSlot(slotKey, { plugin, id });
}
/** The Watch bar's left slot picking the source VALUE was read from. */
const PICKED = slot('statusTopLeft', WEATHER, 'weather/now/level');

/** What the Flights countdown keeps its value and the record of its read under (countdown-reads.js keyOf). */
const FLIGHTS_KEY = 'flights/flight/departs_at,status,name';
/** The flight's name, which nothing but the plugin's answer holds. */
const FLIGHT = 'QQ4711 to Nowhere';
/**
 * The Flights countdown kept beside the Calendar, which alone a new install starts with, and heard
 * a minute ago, its flight taking off in an hour (countdown-reads.js valueOf's shape), with the
 * record of that read, so none is due (boot's seed).
 */
const FLIGHT_HEARD = (() => {
  const at = Date.now() - 60 * 1000;
  return { settings: Object.assign({ countdownList: 'calendar~flights' }, PICKED),
    countdowns: { values: { flights: { source: FLIGHTS_KEY, at: at, validUntil: null, items: [{ id: 'qq4711',
      to: at + 60 * 60 * 1000, end: null, left: null, since: at, readings: { name: reading({ short: FLIGHT }) } }] } },
    reads: { flights: { source: FLIGHTS_KEY, at: at, failures: 0, validUntil: null } } } };
})();

/**
 * @param {string} source A source's key. @returns {Object} A read of it a minute ago, so none is due.
 */
function readOf(source) {
  return { source: source, at: Date.now() - 60 * 1000, failures: 0, validUntil: null };
}
/**
 * The user's complications as kept: a weather and a calendar reading this app may read (it
 * declares Calendar, optional), and a music one it may not (ReadMusic, which it never declares).
 */
const COMPLICATIONS = [{ position: 0, category: 'weather', item: 'now', index: 0, property: 'level' },
  { position: 1, category: 'calendar', item: 'now', index: 0, property: 'level' },
  { position: 2, category: 'music', item: 'now', index: 1, property: 'level' },
  { position: 3, category: 'stocks', item: 'now', index: 0, property: 'level' }];
/**
 * @param {string} domain A domain.
 * @returns {Object} The Internet permission for it, as a plugin's source names it.
 */
const internet = (domain) => ({ name: 'Internet', parameters: { domains: [domain] } });

/**
 * @param {string} category A source's category.
 * @param {Array} permissions The caller permissions it names.
 * @returns {Object} A source as Pebble.enumeratePlugins() lists it.
 */
function source(category, permissions) {
  return { category: category, items: ['now'], properties: { level: ['numericValue'] },
    callerPermissions: permissions };
}

/**
 * Boot index.js with a value read last and the user's complications in storage.
 * @param {Object} t The test context.
 * @param {string} platform The watch.
 * @param {boolean} plugins Whether the Pebble app reads plugins (subscribeToSource).
 * @param {Object} [seed] {settings, values, reads, old, instances, more, countdowns}: the settings
 *   stored (default PICKED), the values read last by their slots' source (default VALUE, under
 *   KEY), the records of their reads (default a read of each a minute ago, so none is due), the one
 *   value and read kept before 3.5.0 ({value, read}; default none), the instances the reads
 *   brought, by their item (default none), more plugins on the phone (default none), and the
 *   countdowns' values and the records of their reads, by kind ({values, reads}; default none).
 * @returns {{listeners: Object, opened: Array<string>, store: Object, subs: Array<Object>}} The
 *   handlers index.js added, the URLs it opened, the storage and each subscribeToSource config.
 */
function boot(t, platform, plugins, seed) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  // A boot of its own: index.js and what it requires hold state per load.
  Object.keys(require.cache).forEach((k) => { if (k.indexOf(PKJS_DIR) === 0) { delete require.cache[k]; } });
  const store = {};
  global.localStorage = {
    getItem: (k) => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const KEYS = require('../../src/pkjs/settings/domain/storage-keys.js');
  const pkg = require('../../package.json');
  // Same seeding as index-boot.test.js: no fetch and no update check on the first tick.
  store[KEYS.LAST_FETCH_SUCCESS_KEY] = JSON.stringify({ time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    name: 'Berlin' });
  store.last_update_check = String(Date.now());
  store['clay-settings'] = JSON.stringify((seed && seed.settings) || PICKED);
  const values = (seed && seed.values) || { [KEY]: VALUE };
  store[KEYS.PLUGIN_VALUES] = JSON.stringify(values);
  store[KEYS.PLUGIN_VALUE_READS] = JSON.stringify((seed && seed.reads) || Object.keys(values).reduce((reads, key) => {
    reads[key] = readOf(values[key].source);
    return reads;
  }, {}));
  if (seed && seed.old) {
    delete store[KEYS.PLUGIN_VALUES];
    delete store[KEYS.PLUGIN_VALUE_READS];
    store[KEYS.PLUGIN_VALUE] = JSON.stringify(seed.old.value);
    store[KEYS.PLUGIN_VALUE_READ] = JSON.stringify(seed.old.read);
  }
  if (seed && seed.instances) { store[KEYS.PLUGIN_INSTANCES] = JSON.stringify(seed.instances); }
  if (seed && seed.countdowns) {
    store[KEYS.COUNTDOWN_VALUES] = JSON.stringify(seed.countdowns.values);
    store[KEYS.COUNTDOWN_READS] = JSON.stringify(seed.countdowns.reads);
  }
  store[KEYS.COMPLICATIONS] = JSON.stringify(COMPLICATIONS);
  const listeners = {};
  const opened = [];
  const subs = [];
  global.Pebble = Object.assign({
    addEventListener: (name, fn) => { listeners[name] = fn; },
    getActiveWatchInfo: () => ({ platform: platform, model: 'qemu_platform_' + platform, language: 'en' }),
    getAccountToken: () => 'test-token',
    sendAppMessage: (dict, ack) => { if (ack) { ack(); } },
    showSimpleNotificationOnPebble: () => {},
    openURL: (url) => { opened.push(url); },
    enumeratePlugins: () => [
      { uuid: pkg.pebble.uuid.toUpperCase(), name: 'This app', sources: [source('own', [])] },
      { uuid: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Weather', sources: [source('weather', ['Location'])] },
      { uuid: 'aaaaaaaa-0000-0000-0000-000000000002', name: 'Calendar', sources: [source('calendar', ['Calendar'])] },
      { uuid: 'aaaaaaaa-0000-0000-0000-000000000003', name: 'Music', sources: [source('music', ['ReadMusic'])] },
      { uuid: 'aaaaaaaa-0000-0000-0000-000000000004', name: 'Stocks',
        sources: [source('stocks', [internet('query1.finance.yahoo.com')])] },
      { uuid: 'aaaaaaaa-0000-0000-0000-000000000005', name: 'Forecast', sources: [source('forecast', [internet('api.met.no')])] },
      preferencesPlugin()].concat((seed && seed.more) || []),
  }, plugins ? { subscribeToSource: (config) => {
    subs.push(config);
    return { unsubscribe: () => {} };
  } } : {}, seed && seed.permission ? { permissions: { query: () => Promise.resolve(seed.permission) } } : {});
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
  return { listeners: listeners, opened: opened, store: store, subs: subs };
}

/**
 * Ask the phone for the plugins as the page does (its pluginList message) and hand back the
 * answer.
 * @param {{listeners: Object}} h A boot (boot).
 * @returns {Object} The answer: {plugins, values, instances}, or {error}.
 */
function askList(h) {
  let answer = null;
  h.listeners.configmessage({ data: { type: 'pluginList' }, respond: (reply) => { answer = reply; } });
  return answer;
}

/**
 * Boot index.js (boot), open the settings page and ask for the plugins as the page does.
 * @param {Object} t The test context.
 * @param {string} platform The watch.
 * @param {boolean} plugins Whether the Pebble app reads plugins (subscribeToSource).
 * @param {Object} [seed] What storage holds (boot).
 * @returns {Object} The answer (askList).
 */
function listAnswer(t, platform, plugins, seed) {
  const h = boot(t, platform, plugins, seed);
  h.listeners.showConfiguration({});
  return askList(h);
}

test('the page\'s ask brings the plugins the slots can read, the user\'s complications and the values read last', (t) => {
  const ud = listAnswer(t, 'basalt', true);
  assert.deepEqual(ud.plugins, [{ uuid: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Weather',
    items: [{ category: 'weather', item: 'now', multiple: false, properties: ['level'] }] },
  { uuid: 'aaaaaaaa-0000-0000-0000-000000000002', name: 'Calendar',
    items: [{ category: 'calendar', item: 'now', multiple: false, properties: ['level'] }] },
  { uuid: 'aaaaaaaa-0000-0000-0000-000000000005', name: 'Forecast',
    items: [{ category: 'forecast', item: 'now', multiple: false, properties: ['level'] }] },
  { uuid: PREFERENCES, name: 'Preferences', items: [], complications: [
    { position: 0, property: 'level', category: 'weather', item: 'now' },
    { position: 1, property: 'level', category: 'calendar', item: 'now' },
    { position: 2, property: 'level', category: 'music', item: 'now', why: 'ReadMusic' },
    { position: 3, property: 'level', category: 'stocks', item: 'now', why: 'Internet' }] }],
  'one whose source asks for a permission this app declares (Calendar among them, optional; Internet for a domain '
    + 'it declares); neither this app\'s own nor one asking for another (Internet for a domain it never declares, '
    + 'for which the Pebble app would ask the user); the Preferences plugin with the complications kept, each with '
    + 'why this app may not read it');
  assert.deepEqual(ud.values, { [KEY]: VALUE }, 'the value read last, by the source a slot shows');
});

test('the page\'s URL carries none of the list, the values read last, the entries or the countdowns\' readings',
  (t) => {
    const h = boot(t, 'emery', true, Object.assign({ instances: { [WEATHER + '/weather/now']: [{ id: 'bonn', name: 'Bonn' }] } },
      FLIGHT_HEARD));
    h.listeners.showConfiguration({});
    const ud = userDataOf(h.opened[0]);
    ['plugins', 'pluginValues', 'pluginInstances', 'countdownValues'].forEach((key) => assert.equal(ud[key], undefined, key));
    assert.ok(!decodeURIComponent(h.opened[0]).includes(FLIGHT), 'nor anywhere else');
  });

test('the page\'s ask brings the countdowns\' values last heard, by kind, on a watch that shows countdowns', (t) => {
  const ud = listAnswer(t, 'emery', true, FLIGHT_HEARD);
  assert.deepEqual(Object.keys(ud.countdowns), ['flights'], 'the one heard; the others read nothing yet');
  assert.equal(ud.countdowns.flights.source, FLIGHTS_KEY);
  assert.deepEqual(ud.countdowns.flights.items.map((item) => [item.id, item.to, item.readings.name.short]),
    [['qq4711', FLIGHT_HEARD.countdowns.values.flights.items[0].to, FLIGHT]]);
});

test('the page\'s ask brings no countdown\'s value on a watch that shows none', (t) => {
  assert.deepEqual(listAnswer(t, 'basalt', true, FLIGHT_HEARD).countdowns, {});
});

/**
 * Boot index.js in a Pebble app that says what the Calendar permission would get, open the
 * settings page and ask for the plugins as the page does.
 * @param {Object} t The test context. @param {string} why The Pebble app's word on it.
 * @returns {Promise<{answer: Object, calendar: number}>} The answer (askList) and the
 *   subscriptions to the Calendar's events.
 */
async function waitsAnswer(t, why) {
  const calendar = { uuid: OWN_CALENDAR, name: 'Calendar', sources: [{ category: 'calendar', items: ['event'],
    properties: {}, callerPermissions: ['Calendar'] }] };
  const h = boot(t, 'emery', true, { permission: why, more: [calendar] });
  await new Promise((resolve) => setImmediate(resolve));
  h.listeners.showConfiguration({});
  return { answer: askList(h), calendar: h.subs.filter((c) => c.plugin === OWN_CALENDAR && c.item === 'event').length };
}

for (const why of ['prompt', 'denied']) {
  test('the page\'s ask brings the Calendar that waits for the Pebble app\'s OK (' + why + '), unread', async (t) => {
    const got = await waitsAnswer(t, why);
    assert.deepEqual(got.answer.countdownWaits, { calendar: why });
    assert.equal(got.calendar, 0, 'no subscription, which would have the Pebble app ask with a notification');
  });
}

test('the page\'s ask brings no wait for a Calendar the Pebble app granted, which is subscribed', async (t) => {
  const got = await waitsAnswer(t, 'granted');
  assert.deepEqual(got.answer.countdownWaits, {});
  assert.equal(got.calendar, 1);
});

test('a countdown dialog\'s read of the Calendar is read now and answered with its value; no other kind\'s', (t) => {
  const calendar = { uuid: OWN_CALENDAR, name: 'Calendar', sources: [{ category: 'calendar', items: ['event'],
    properties: {}, callerPermissions: ['Calendar'] }] };
  const h = boot(t, 'emery', true, { more: [calendar] });
  h.listeners.showConfiguration({});
  /** @returns {Array<Object>} Each subscription to the Calendar's events. */
  const reads = () => h.subs.filter((c) => c.plugin === OWN_CALENDAR && c.item === 'event');
  const before = reads().length;
  let answer = null;
  h.listeners.configmessage({ data: { type: 'countdownRead', kind: 'calendar', settings: {} },
    respond: (reply) => { answer = reply; } });
  assert.equal(reads().length, before + 1, 'read now');
  const start = Date.now() + 30 * 60 * 1000;
  reads()[before].onData({ pluginUuid: OWN_CALENDAR, instances: [{ instanceId: 'a', properties: {
    starts_at: { timestamp: { value: start / 1000 } }, ends_at: { timestamp: { value: start / 1000 + 1800 } },
    name: { shortText: { text: 'Dentist' } }, all_day: { boolean: { value: false } } } }] });
  assert.deepEqual(answer.items.map((item) => [item.to, item.readings.name.short]), [[start, 'Dentist']]);
  let other = null;
  h.listeners.configmessage({ data: { type: 'countdownRead', kind: 'flights', settings: {} },
    respond: (reply) => { other = reply; } });
  assert.deepEqual(other, { error: 'NOT_READ' });
});

test('the list keeps the value a slot holds, past the 24 values a plugin lists', (t) => {
  const LONG = 'aaaaaaaa-0000-0000-0000-000000000009';
  const properties = {};
  for (let i = 0; i < 30; i++) { properties['v' + String(i).padStart(2, '0')] = ['shortText']; }
  const ud = listAnswer(t, 'basalt', true, { settings: slot('statusTopLeft', LONG, 'long/now/v27'),
    more: [{ uuid: LONG, name: 'Long', sources: [{ category: 'long', items: ['now'], properties: properties,
      callerPermissions: [] }] }] });
  const listed = ud.plugins.find((p) => p.uuid === LONG).items[0].properties;
  assert.equal(listed.length, 24);
  assert.deepEqual(listed.slice(22), ['v22', 'v27'], 'the slot\'s value, in the room of the last of the first 24');
});

test('the page\'s ask brings the instances the reads brought of each item a slot picks, for its Which row', (t) => {
  const names = [{ id: 'bonn', name: 'Bonn' }, { id: 'oslo', name: 'Oslo' }];
  const ud = listAnswer(t, 'basalt', true, { instances: { [WEATHER + '/weather/now']: names,
    [WEATHER + '/weather/later']: names } });
  assert.deepEqual(ud.instances, { [WEATHER + '/weather/now']: names },
    'the item a slot picks; an item no slot picks went at the start');
});

test('the page\'s ask brings no instances before a read brought any', (t) => {
  assert.deepEqual(listAnswer(t, 'basalt', true).instances, {});
});

/** The Watch bar's left slot picking the user's first complication. */
const FIRST_PLACE = slot('statusTopLeft', PREFERENCES, 'preferences/complications/0');
const FIRST_KEY = PREFERENCES + '/preferences/complications/0';

/**
 * @param {string} readFrom The reading a value was read from ('category/item/index/property').
 * @returns {Object} VALUE, as the first complication's value of that reading.
 */
function firstPlaceValue(readFrom) {
  return Object.assign({}, VALUE, { source: PREFERENCES + '/preferences/complications/0/' + readFrom });
}

[['another value of the plugin', { settings: slot('statusTopLeft', WEATHER, 'weather/now/other') }],
  ['a slot of a bar no screen shows', { settings: slot('statusBar4Left', WEATHER, 'weather/now/level') }],
  ['a complication\'s place that names another reading now', { settings: FIRST_PLACE,
    values: { [FIRST_KEY]: firstPlaceValue('phone/phone_state/0/battery_level') } }]]
  .forEach(([what, seed]) => test('a value read last stays off the page where no slot shows it: ' + what, (t) => {
    assert.deepEqual(listAnswer(t, 'basalt', true, seed).values, {});
  }));

test('a complication\'s value goes to the page while its place names the reading it was read from', (t) => {
  assert.deepEqual(listAnswer(t, 'basalt', true, { settings: FIRST_PLACE,
    values: { [FIRST_KEY]: firstPlaceValue('weather/now/0/level') } }).values,
  { [FIRST_KEY]: firstPlaceValue('weather/now/0/level') });
});

test('slots of two values: each goes to the page under its own source', (t) => {
  const second = Object.assign({}, VALUE, { source: WEATHER + '/weather/now/other', reading: reading({ short: 'Dry' }) });
  const ud = listAnswer(t, 'basalt', true, { settings: Object.assign({}, PICKED,
    slot('statusTopRight', WEATHER, 'weather/now/other')), values: { [KEY]: VALUE, [second.source]: second } });
  assert.deepEqual(ud.values, { [KEY]: VALUE, [second.source]: second });
});

test('an install from before 3.5.0: its one Plugin value moves into each slot that holds it, then onto its values, with the value read last', (t) => {
  const h = boot(t, 'basalt', true, { settings: { statusTopLeft: 'pluginValue', statusTopRight: 'pluginValue',
    pluginValuePlugin: WEATHER, pluginValueId: 'weather/now/level', pluginValueIcon: 'plug', pluginValueEvery: '30' },
  old: { value: VALUE, read: readOf(KEY) } });
  const KEYS = require('../../src/pkjs/settings/domain/storage-keys.js');
  const settings = JSON.parse(h.store['clay-settings']);
  ['statusTopLeft', 'statusTopRight'].forEach((key) => {
    assert.deepEqual([settings[key + 'PluginValueValues'], settings[key + 'PluginValueText'], settings[key + 'PluginValueLook'],
      settings[key + 'PluginValueIcon']], [WEATHER + '!weather/now/level!1', undefined, 'both', 'plug'], key);
    ['Plugin', 'Id', 'Every'].forEach((part) => assert.equal(settings[key + 'PluginValue' + part], undefined,
      key + part + ': 3.5.0 moved it onto the slot\'s values'));
  });
  assert.equal(settings.pluginValueEvery, WEATHER + '=30', 'the plugin\'s Updates, for every slot');
  ['pluginValuePlugin', 'pluginValueId', 'pluginValueIcon'].forEach((key) => {
    assert.equal(Object.prototype.hasOwnProperty.call(settings, key), false, key + ' is gone');
  });
  assert.equal(h.store[KEYS.PLUGIN_VALUE], undefined);
  assert.equal(h.store[KEYS.PLUGIN_VALUE_READ], undefined);
  assert.deepEqual(h.subs.filter((c) => c.category === 'weather'), [], 'its read moved with it: none is due');
  h.listeners.showConfiguration({});
  assert.deepEqual(askList(h).values, { [KEY]: VALUE });
});

test('an answer of the Preferences plugin that changes the slot\'s place drops its value and reads the new one at once', (t) => {
  const value = firstPlaceValue('weather/now/0/level');
  // The Night battery saver off: in its hours the new reading waits for the morning, and the boot
  // runs by the real clock.
  const h = boot(t, 'basalt', true, { settings: Object.assign({ sleepNightEnabled: false }, FIRST_PLACE),
    values: { [FIRST_KEY]: value } });
  const KEYS = require('../../src/pkjs/settings/domain/storage-keys.js');
  /** @returns {Array<string>} What is read of plugins but the phone's own state, by category. */
  const reads = () => h.subs.map((c) => c.category).filter((c) => c !== 'phone');
  assert.deepEqual(reads(), ['preferences'], 'the weather was read a minute ago');
  h.subs.filter((c) => c.category === 'preferences')[0].onData(complicationsAnswer([['0', 'calendar', 'now', 0,
    'level']]));
  assert.equal(JSON.parse(h.store[KEYS.PLUGIN_VALUES] || '{}')[FIRST_KEY], undefined, 'the weather is not the calendar');
  assert.deepEqual(reads(), ['preferences', 'calendar'], 'the calendar, read at once');
});

[['aplite', true, 'on aplite'], ['basalt', false, 'where the Pebble app reads no plugins']]
  .forEach(([platform, plugins, where]) => test('the phone lists nothing ' + where + ', where the status lists leave the slot out',
    (t) => {
      assert.deepEqual(listAnswer(t, platform, plugins), { error: 'NOT_OFFERED' });
    }));
