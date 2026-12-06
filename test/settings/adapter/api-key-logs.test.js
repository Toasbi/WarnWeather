// test/settings/adapter/api-key-logs.test.js
// Opening and closing settings logged the whole settings blob, and building the
// OpenWeatherMap provider logged its key -- so every PKJS log a user attached to a
// bug report carried their OpenWeatherMap / Tomorrow.io / Yandex keys in plain text.
// Loads the real index.js under the index-boot.test.js mocks and drives
// ready -> Save -> reopen settings; the Rainbow (own key) radar key likewise, and
// through real radar cycles (test/helpers/index-harness.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootIndex, healthyNetwork } = require('../../helpers/index-harness.js');

const OWM = 'OWMSECRET_abcdef0123456789';
const TIO = 'TIOSECRET_zyxw9876';
const YDX = 'YDXSECRET_5555';
const RBW = 'RBWSECRET_0f1e2d3c4b5a69788796a5b4';

/**
 * clay-settings.js, loaded under an empty storage mock (AGENTS.md: storage is mocked before a
 * watch module loads).
 * @returns {Object} The module.
 */
function loadClaySettings() {
  const store = {};
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  return require('../../../src/pkjs/settings/adapter/clay-settings.js');
}

test('redactForLog masks each API key on a copy and leaves the blob alone', () => {
  const claySettings = loadClaySettings();
  const blob = { provider: 'openweathermap', owmApiKey: OWM, yandexApiKey: '', tomorrowioApiKey: TIO, rainbowApiKey: RBW };
  const out = claySettings.redactForLog(blob);
  assert.deepEqual(out, { provider: 'openweathermap', owmApiKey: '<set>', yandexApiKey: '', tomorrowioApiKey: '<set>',
    rainbowApiKey: '<set>' });
  assert.equal(blob.rainbowApiKey, RBW, 'the real blob keeps the radar key too');
  assert.equal(blob.owmApiKey, OWM, 'the real blob keeps its key');
  assert.equal(claySettings.redactForLog(null), null);
  assert.equal('owmApiKey' in claySettings.redactForLog({ a: 1 }), false, 'absent keys stay absent');
});

test('redactForLog masks the instance each slot\'s Plugin value picks: another app\'s data', () => {
  const claySettings = loadClaySettings();
  const blob = { statusTopLeftPluginValueInstance: 'hue/room 3', statusTopLeftPluginValueId: 'home/room_lights/on',
    statusBar6RightPluginValueInstance: '' };
  assert.deepEqual(claySettings.redactForLog(blob), { statusTopLeftPluginValueInstance: '<set>',
    statusTopLeftPluginValueId: 'home/room_lights/on', statusBar6RightPluginValueInstance: '' });
  assert.equal(blob.statusTopLeftPluginValueInstance, 'hue/room 3', 'the real blob keeps the pick');
});

test('redactForLog masks each slot\'s Plugin value label: the user\'s own words', () => {
  const claySettings = loadClaySettings();
  const blob = { statusTopLeftPluginValueLabel: 'Living room', statusBar6RightPluginValueLabel: '',
    statusTopLeftPluginValueLook: 'both' };
  assert.deepEqual(claySettings.redactForLog(blob), { statusTopLeftPluginValueLabel: '<set>',
    statusBar6RightPluginValueLabel: '', statusTopLeftPluginValueLook: 'both' });
  assert.equal(blob.statusTopLeftPluginValueLabel, 'Living room', 'the real blob keeps the label');
});

test('redactForLog masks each slot\'s Plugin value values and slot text: another app\'s data, the user\'s words', () => {
  const claySettings = loadClaySettings();
  const values = '00000000-0000-0000-0001-000000000001!home/room_lights/on!=hue%2Froom%203=Kitchen';
  const blob = { statusTopLeftPluginValueValues: values, statusTopLeftPluginValueText: 'Kitchen {1}',
    statusBar6RightPluginValueValues: '', statusTopLeftPluginValueIcon: 'wifi' };
  assert.deepEqual(claySettings.redactForLog(blob), { statusTopLeftPluginValueValues: '<set>',
    statusTopLeftPluginValueText: '<set>', statusBar6RightPluginValueValues: '', statusTopLeftPluginValueIcon: 'wifi' });
  assert.equal(blob.statusTopLeftPluginValueValues, values, 'the real blob keeps the values');
});

test('redactForLog masks an app slot\'s Exact item, kept in the slot\'s Plugin value values: another app\'s data', () => {
  const claySettings = loadClaySettings();
  const stocks = require('../../../src/pkjs/status-bars/domain/app-slots.js').STOCKS;
  const values = stocks + '!finance/stock/ticker!=MSFT=Microsoft~' + stocks + '!finance/stock/price!=MSFT=Microsoft!!0';
  const blob = { statusTopMid: 'stock', statusTopMidPluginValueValues: values, statusTopMidPluginValueText: '{1} {2}' };
  const out = claySettings.redactForLog(blob);
  assert.deepEqual(out, { statusTopMid: 'stock', statusTopMidPluginValueValues: '<set>',
    statusTopMidPluginValueText: '<set>' });
  assert.equal(JSON.stringify(out).indexOf('Microsoft'), -1, 'the stock\'s name never in the log');
  assert.equal(blob.statusTopMidPluginValueValues, values, 'the real blob keeps the values');
});

test('redactForLog masks each countdown\'s text card: the user\'s words and what it reads', () => {
  const claySettings = loadClaySettings();
  const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
  const countdowns = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
  const blob = { countdownCalendarPluginValueText: 'Dentist in {1}',
    countdownCalendarPluginValueValues: countdowns.storedPreset(plugins.kindOf('calendar')).values,
    countdownFlightsPluginValueText: '', countdownCalendarPluginValueLook: 'both', countdownCalendar: '!top.1' };
  assert.deepEqual(claySettings.redactForLog(blob), { countdownCalendarPluginValueText: '<set>',
    countdownCalendarPluginValueValues: '<set>', countdownFlightsPluginValueText: '',
    countdownCalendarPluginValueLook: 'both', countdownCalendar: '!top.1' });
  assert.equal(blob.countdownCalendarPluginValueText, 'Dentist in {1}', 'the real blob keeps the text');
  plugins.KINDS.forEach((kind) => {
    const key = countdowns.keyOf(kind.id);
    const out = claySettings.redactForLog({ [key + 'PluginValueText']: 'x', [key + 'PluginValueValues']: 'y' });
    assert.deepEqual(out, { [key + 'PluginValueText']: '<set>', [key + 'PluginValueValues']: '<set>' }, kind.id);
  });
});

test('redactForLog masks the plugins\' Updates: which other apps\' plugins the slots read', () => {
  const claySettings = loadClaySettings();
  const every = '6f1b8c2e-1d2a-4c3b-9e8f-0a1b2c3d4e5f=15~a4b3c2d1-0000-4000-8000-123456789abc=60';
  const blob = { pluginValueEvery: every, statusTopLeftPluginValueLook: 'text' };
  assert.deepEqual(claySettings.redactForLog(blob), { pluginValueEvery: '<set>', statusTopLeftPluginValueLook: 'text' });
  assert.equal(blob.pluginValueEvery, every, 'the real blob keeps the Updates');
});

// 3.5.0's test builds had a Next event slot, gone before the release, whose Calendars row stored the
// name of one of the user's calendars: a test build's settings keep it until their next Save.
test('redactForLog masks the calendar a test build\'s Next event slots showed: the name the user gave it', () => {
  const claySettings = loadClaySettings();
  const blob = { nextEventCalendars: 'Therapy', nextEventWindow: 'today', statusTopMid: 'nextEvent' };
  assert.deepEqual(claySettings.redactForLog(blob), { nextEventCalendars: '<set>', nextEventWindow: 'today',
    statusTopMid: 'nextEvent' }, 'the rows of the app\'s own choices stay readable');
  assert.deepEqual(claySettings.redactForLog({ nextEventCalendars: '' }), { nextEventCalendars: '' }, 'All: nothing to hide');
  assert.equal(blob.nextEventCalendars, 'Therapy', 'the real blob keeps it');
});

test('redactForLog hides each place the user typed, as it does the keys', () => {
  const claySettings = loadClaySettings();
  const blob = { location: '52.55,13.40', savedLocation1: 'Some Street 1, Berlin', savedLocation2: '',
    savedLocation3: 'Miami', locationMode: 'manual', graphsLocation: 'current' };
  assert.deepEqual(claySettings.redactForLog(blob), { location: '<set>', savedLocation1: '<set>', savedLocation2: '',
    savedLocation3: '<set>', locationMode: 'manual', graphsLocation: 'current' }, 'the modes stay readable');
  assert.equal(blob.location, '52.55,13.40', 'the real blob keeps the place');
});

test('settings open/close and provider construction never log an API key', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = {};
  global.localStorage = {
    getItem: (k) => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  // Same seeding as index-boot.test.js: no fetch and no update check on the first tick.
  store.lastFetchSuccess = JSON.stringify({ time: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  store.last_update_check = String(Date.now());
  const listeners = {};
  const opened = [];
  global.Pebble = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
    getActiveWatchInfo: () => ({ platform: 'basalt', model: 'qemu_platform_basalt', language: 'en' }),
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
  const fixturePath = require.resolve('../../../src/pkjs/weather/adapter/active-fixture.generated.js');
  require.cache[fixturePath] = { id: fixturePath, filename: fixturePath, loaded: true, exports: null };

  const lines = [];
  const realLog = console.log;
  t.after(() => {
    console.log = realLog;
    delete global.localStorage;
    delete global.Pebble;
    delete global.XMLHttpRequest;
  });
  console.log = function () { lines.push(Array.prototype.join.call(arguments, ' ')); };

  require('../../../src/pkjs/index.js');
  listeners.ready({});
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings.js');
  const saved = Object.assign({}, claySettings.read(),
    { provider: 'openweathermap', owmApiKey: OWM, yandexApiKey: YDX, tomorrowioApiKey: TIO,
      rainbowApiKey: RBW, radarProvider: 'rainbowkey', radarMode: 'graph' });
  listeners.webviewclosed({ response: encodeURIComponent(JSON.stringify(saved)) });
  listeners.showConfiguration({});
  console.log = realLog;

  assert.ok(lines.some((l) => l.indexOf('Closing clay: ') === 0), 'close log still written');
  assert.ok(lines.some((l) => l.indexOf('Showing clay: ') === 0), 'open log still written');
  const leaks = lines.filter((l) => [OWM, TIO, YDX, RBW].some((k) => l.indexOf(k) !== -1));
  assert.deepEqual(leaks, [], 'no log line carries a key');
  // Redaction is log-only: storage and the settings page keep the real keys.
  assert.equal(claySettings.read().owmApiKey, OWM);
  assert.ok(decodeURIComponent(opened[opened.length - 1]).indexOf(OWM) !== -1,
    'the settings page still receives the real key');
});

test('a Rainbow (own key) radar cycle never logs the key', (t) => {
  // The boot above never runs a radar request (its XHR never answers and there is
  // no geolocation). This one does, down the three logging paths: a 401 key
  // rejection, a network error and an empty 200 (a parse error), then a Save.
  let rainbowCalls = 0;
  const h = bootIndex(t, {
    settings: { radarMode: 'graph', radarProvider: 'rainbowkey', rainbowApiKey: RBW, fetchIntervalMin: '5' },
    network: (url) => {
      if (/api\.rainbow\.ai/.test(url)) {
        rainbowCalls += 1;
        if (rainbowCalls === 1) { return { status: 401, body: { statusCode: 401 } }; }
        if (rainbowCalls === 2) { return 'error'; }
        return { status: 200, body: '' };
      }
      return healthyNetwork(url);
    },
  });
  h.ready();
  h.minutes(12);
  h.saveSettings({});
  h.minutes(6);

  assert.ok(h.requestsTo(/api\.rainbow\.ai/) >= 3, 'the radar really ran, down all three paths');
  assert.equal(h.count(/key rejected \(status_401\)/), 1);
  assert.deepEqual(h.logs.filter((l) => l.indexOf(RBW) !== -1), [], 'no log line carries the key');
  assert.deepEqual(h.xhrs.filter((u) => u.indexOf(RBW) !== -1), [], 'no request URL carries the key');
});
