'use strict';
// notices/domain/warning-texts.js: what each warning says on the settings page, built from the
// warning's codes and references and the settings the page holds, and whether it still holds
// under them; when it came; the acks the Save return carries.
const test = require('node:test');
const assert = require('node:assert/strict');
const texts = require('../../../src/pkjs/notices/domain/warning-texts.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const countdownSettings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const keyResult = require('../../../src/pkjs/weather/domain/keys/key-result.js');
const keySources = require('../../../src/pkjs/page/weather/keys/key-sources.js');

const STOCKS = '0f0e0d0c-0000-4000-8000-00000000abcd';

/**
 * @param {Object} [over] Its parts. @returns {Object} A slot's value: Apple Inc. in Stocks.
 */
function value(over) {
  return Object.assign({ source: STOCKS, path: 'finance/stock/price', position: 0, id: 'AAPL', name: 'Apple Inc.',
    format: '', decimals: '', pluginName: 'Stocks', valueName: 'Price' }, over || {});
}

/**
 * @param {Array<Object>} values The Watch bar's middle slot's values. @returns {Object} Settings.
 */
function slotted(values) {
  return { statusTopMid: 'pluginValue',
    [catalog.pluginValueKeys('statusTopMid').values]: pluginSlots.formatValues(values) };
}

/**
 * @param {Object} warning A warning. @param {Object} S Settings now. @param {Object} [ctx] The
 *   context, the settings as the page opened being S by default.
 * @returns {?Object} present's.
 */
function present(warning, S, ctx) {
  return texts.present(warning, S, Object.assign({ opened: S, keySources: keySources, keyResults: null }, ctx || {}));
}

test('an entry gone from its plugin\'s list is named from the slot\'s own settings', () => {
  const w = { id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid', value: 0 };
  const S = slotted([value()]);
  const sheet = catalog.editSheet('pluginValue', 'statusTopMid');
  assert.deepEqual(present(w, S), {
    title: 'Apple Inc. isn’t in Stocks anymore',
    body: 'The Watch bar’s middle slot shows <b>--</b> until you select another stock.',
    here: 'This slot shows <b>--</b> on your watch until you select another stock.',
    tone: 'err', hide: false, fix: { label: 'Select another stock', sheet: sheet }, allow: false, at: { sheet: sheet } },
  'in the slot\'s own dialog, it speaks of this slot (the canvas\'s warn_in_dialog)');
  assert.equal(present(w, S, { opened: S }).title.indexOf('<'), -1);
  const named = present(w, slotted([value({ name: '<b>x</b>', pluginName: '' })]));
  assert.equal(named.title, '&lt;b&gt;x&lt;/b&gt; isn’t in its plugin anymore', 'another app\'s words, escaped');
});

test('a slot\'s warning leaves the page at once when the slot reads something else', () => {
  const w = { id: 'itemGone:statusTopMid:0', kind: 'itemGone', slot: 'statusTopMid', value: 0 };
  const opened = slotted([value()]);
  assert.equal(present(w, slotted([value({ id: 'MSFT', name: 'Microsoft' })]), { opened: opened }), null);
  assert.equal(present(w, Object.assign({}, opened, { statusTopMid: 'empty' }), { opened: opened }), null);
  assert.ok(present(w, slotted([value({ format: 'x' })]), { opened: opened }), 'another format: the same entry');
});

test('a plugin gone, or refused, says where the slot is and how to fix it', () => {
  const S = slotted([value()]);
  const gone = present({ id: 'pluginGone:statusTopMid:0', kind: 'pluginGone', slot: 'statusTopMid', value: 0 }, S);
  assert.equal(gone.title, 'Stocks isn’t on your phone anymore');
  assert.equal(gone.body, 'The Watch bar’s middle slot shows <b>--</b> until you install it again or remove its value.');
  assert.equal(gone.here, 'This slot shows <b>--</b> on your watch until you install it again or remove its value.');
  assert.equal(gone.fix.label, 'Edit slot');
  const refused = present({ id: 'pluginRefused:statusTopMid:0', kind: 'pluginRefused', slot: 'statusTopMid',
    value: 0 }, S);
  assert.equal(refused.title, 'WarnWeather can’t read Stocks');
  assert.ok(refused.body.indexOf(texts.SHIELD) !== -1, 'the shield, where the page draws it');
  assert.equal(refused.fix, null);
  assert.deepEqual(refused.at, { sheet: catalog.editSheet('pluginValue', 'statusTopMid') },
    'no fix on the page, but the slot is set up in its dialog');
});

test('a key\'s warning says the key row\'s words, and leaves once a key is typed or another source picked', () => {
  const w = { id: 'keyMissing:owmApiKey', kind: 'keyMissing', picker: 'provider', source: 'openweathermap' };
  const S = { provider: 'openweathermap', owmApiKey: '' };
  assert.deepEqual(present(w, S), { title: 'OpenWeatherMap has no API key', body: 'Without one, the watch gets no forecast.',
    here: 'Without one, the watch gets no forecast.', tone: 'err', hide: false,
    fix: { label: 'Add key', sheet: 'providerKeyOwm' }, allow: false, at: { sheet: 'providerKeyOwm' } });
  assert.equal(present(w, { provider: 'openweathermap', owmApiKey: 'abc' }), null);
  assert.equal(present(w, { provider: 'openmeteo', owmApiKey: '' }), null);
  const refused = JSON.stringify(keyResult.withAnswer({}, 'openweathermap', 'abc', 401));
  const r = { id: 'keyRejected:owmApiKey', kind: 'keyRejected', picker: 'provider', source: 'openweathermap',
    watch: 'Key refused' };
  const S2 = { provider: 'openweathermap', owmApiKey: 'abc' };
  assert.equal(present(r, S2, { keyResults: refused }).body,
    'Until it accepts a key, the watch gets no forecast. Your watch shows <b>Key refused</b>.');
  assert.equal(present(r, { provider: 'openweathermap', owmApiKey: 'abcd' }, { keyResults: refused }), null,
    'an edited key: untested');
  assert.equal(present(r, S2, { keyResults: refused, keyState: () => 'ok' }), null, 'the Test button says it works');
});

test('the radar\'s key holds while the radar is on; a shared key opens the sheet that holds it', () => {
  const w = { id: 'keyMissing:rainbowApiKey', kind: 'keyMissing', picker: 'radarProvider', source: 'rainbowkey' };
  assert.equal(present(w, { radarProvider: 'rainbowkey', rainbowApiKey: '' }).fix.sheet, 'radarKeyRainbow');
  assert.equal(present(w, { radarProvider: 'rainbowkey', rainbowApiKey: '', radarEnabled: false }), null);
  assert.equal(present(w, { radarProvider: 'rainbowkey', rainbowApiKey: '', radarMode: 'off' }), null);
  const t = { id: 'keyMissing:tomorrowioApiKey', kind: 'keyMissing', picker: 'radarProvider', source: 'tomorrowio' };
  assert.equal(present(t, { radarProvider: 'tomorrowio', provider: 'tomorrowio' }).fix.sheet, 'providerKeyTomorrowio');
});

test('a key two pickers share holds while either uses it', () => {
  const both = { provider: 'tomorrowio', radarProvider: 'tomorrowio', tomorrowioApiKey: '' };
  const w = { id: 'keyMissing:tomorrowioApiKey', kind: 'keyMissing', picker: 'provider', source: 'tomorrowio' };
  const radarOnly = present(w, Object.assign({}, both, { provider: 'openmeteo' }));
  assert.deepEqual([radarOnly.title, radarOnly.body, radarOnly.fix], ['Tomorrow.io has no API key',
    'Without one, the watch gets no rain radar.', { label: 'Add key', sheet: 'radarKeyTomorrowio' }],
  'another weather provider picked: the radar\'s words and its sheet');
  assert.equal(present(w, Object.assign({}, both, { provider: 'openmeteo', radarMode: 'off' })), null,
    'and the radar off: no picker uses it');
  assert.equal(present(w, Object.assign({}, both, { radarProvider: 'rainbow' })).body,
    'Without one, the watch gets no forecast.', 'another radar picked');
  const radar = { id: 'keyMissing:tomorrowioApiKey', kind: 'keyMissing', picker: 'radarProvider', source: 'tomorrowio' };
  assert.equal(present(radar, Object.assign({}, both, { radarProvider: 'rainbow' })).body,
    'Without one, the watch gets no forecast.', 'the radar\'s warning, the weather provider still on it');
  const refused = JSON.stringify(keyResult.withAnswer({}, 'tomorrowio', 'abc', 401));
  assert.equal(present({ id: 'keyRejected:tomorrowioApiKey', kind: 'keyRejected', picker: 'provider',
    source: 'tomorrowio' }, Object.assign({}, both, { provider: 'openmeteo', tomorrowioApiKey: 'abc' }),
  { keyResults: refused }).title, 'Tomorrow.io rejected the API key');
});

test('the notices\' warnings: the watch line in bold, the provider\'s name, the fix', () => {
  const S = { provider: 'dwd' };
  const loc = present({ id: 'location', kind: 'location', reason: 'refused', watch: 'No location access', stale: true }, S);
  assert.equal(loc.title, 'Location isn’t allowed');
  assert.equal(loc.body, 'The weather can’t update. Your watch keeps its last forecast, and then shows <b>No location '
    + 'access</b>. To allow it, tap ' + texts.SHIELD + ' at the top of this screen, and then select Allow. Also, in '
    + 'your phone’s settings, set the Pebble app’s location access to Allow all the time. Or enter a place instead.');
  assert.deepEqual(loc.fix, { label: 'Enter a place', tab: 'setup' });
  assert.deepEqual(loc.at, { tab: 'setup' }, 'a fix on a tab: the tab');
  assert.equal(present({ id: 'location', kind: 'location', reason: 'off' }, { locationMode: 'manual', location: 'Bonn' }),
    null, 'a place typed in instead');
  const server = present({ id: 'noAnswer:server', kind: 'noAnswer', provider: 'DWD', watch: 'DWD down' }, S);
  assert.equal(server.title, 'DWD isn’t answering');
  assert.equal(server.body, 'Your watch shows <b>DWD down</b>. WarnWeather tries again later.');
  assert.equal(server.tone, 'amber');
  assert.equal(present({ id: 'noAnswer:server', kind: 'noAnswer', provider: 'DWD' }, { provider: 'metno' },
    { opened: S }), null, 'another provider picked');
  const auth = present({ id: 'auth', kind: 'auth', provider: 'DWD' }, S);
  assert.deepEqual(auth.fix, { label: 'Select another provider', sheet: 'weatherSources' });
  assert.equal(present({ id: 'rateLimit', kind: 'rateLimit', provider: 'Tomorrow.io' }, S).fix, null);
  assert.equal(present({ id: 'rateLimit', kind: 'rateLimit', provider: 'Tomorrow.io' }, S).at, null,
    'nothing on the page to set up');
  assert.equal(present({ id: 'coverage', kind: 'coverage', provider: 'DWD' }, S).title, 'DWD has no weather data here');
});

test('the place that can\'t be found is named, until it is changed', () => {
  const w = { id: 'placeNotFound', kind: 'placeNotFound' };
  const S = { location: 'Atlantis', locationMode: 'manual' };
  assert.equal(present(w, S).title, 'WarnWeather can’t find “Atlantis”');
  assert.equal(present(w, { location: 'Bonn', locationMode: 'manual' }, { opened: S }), null);
  assert.equal(present(w, { location: 'Atlantis', locationMode: 'gps' }, { opened: S }), null);
});

test('Calendar not answered yet offers Allow now where the page can have the Pebble app ask', () => {
  const S = { [countdownSettings.LIST_KEY]: 'calendar' };
  const w = { id: 'countdownPermission:calendar', kind: 'countdownPermission', countdown: 'calendar', state: 'prompt' };
  const ask = present(w, S, { canAsk: true });
  assert.equal(ask.title, 'Calendar isn’t allowed yet');
  assert.equal(ask.allow, true);
  assert.equal(ask.hide, true, 'an optional permission: living with it is fair');
  const old = present(w, S, { canAsk: false });
  assert.equal(old.allow, false, 'no line to the phone: the shield instead');
  assert.ok(old.body.indexOf(texts.SHIELD) !== -1);
  assert.deepEqual([ask.at, old.at], [{ sheet: 'countdown:countdownCalendar' }, { sheet: 'countdown:countdownCalendar' }],
    'no fix on the page, but the countdown is set up in its dialog');
  const other = present({ id: 'countdownPermission:flights', kind: 'countdownPermission', countdown: 'flights',
    state: 'denied' }, { [countdownSettings.LIST_KEY]: 'flights' });
  assert.deepEqual(other && other.at, { sheet: 'countdown:countdownFlights' }, 'another app\'s permission too');
  assert.equal(present(w, S, { canAsk: true, calendar: () => 'granted' }), null, 'allowed while the page is open');
  assert.ok(present(w, S, { canAsk: true, calendar: () => 'denied' }).body.indexOf('You said no before.') !== -1);
  assert.equal(present(w, { [countdownSettings.LIST_KEY]: '' }), null, 'the countdown removed');
});

test('a countdown\'s plugin gone, and the Pebble app without plugins', () => {
  const S = { [countdownSettings.LIST_KEY]: 'timer~calendar' };
  const gone = present({ id: 'countdownGone:timer', kind: 'countdownGone', countdown: 'timer' }, S);
  assert.equal(gone.title, 'Timer isn’t on your phone');
  assert.deepEqual(gone.fix, { label: 'Edit countdown', sheet: 'countdown:countdownTimer' });
  assert.deepEqual(gone.at, { sheet: 'countdown:countdownTimer' });
  assert.equal(gone.here, gone.body, 'the same words in its dialog');
  const off = present({ id: 'pluginsOff', kind: 'pluginsOff' }, S);
  assert.equal(off.hide, true);
  assert.equal(off.tone, 'amber');
  assert.equal(off.at, null, 'the Pebble app\'s to fix');
});

test('a warning of a kind the page doesn\'t know, or whose id and kind disagree, shows nothing', () => {
  assert.equal(present({ id: 'later', kind: 'later' }, {}), null);
  assert.equal(present({ id: 'pluginsOff', kind: 'notifications' }, {}), null);
  assert.equal(present(null, {}), null);
});

test('when a warning came, in the user\'s clock format', () => {
  const now = new Date(2026, 11, 5, 14, 30).getTime();
  assert.equal(texts.whenText(now - 60 * 1000, now, {}), 'Just now');
  assert.equal(texts.whenText(new Date(2026, 11, 5, 8, 10).getTime(), now, {}), 'Today 08:10');
  assert.equal(texts.whenText(new Date(2026, 11, 5, 8, 10).getTime(), now, { axisTimeFormat: '12h' }), 'Today 8:10 AM');
  assert.equal(texts.whenText(new Date(2026, 11, 5, 0, 5).getTime(), now, { axisTimeFormat: '12h' }), 'Today 12:05 AM');
  assert.equal(texts.whenText(new Date(2026, 11, 4, 23, 50).getTime(), now, {}), 'Yesterday');
  assert.equal(texts.whenText(new Date(2026, 11, 3, 9, 0).getTime(), now, {}), '2 days ago');
  assert.equal(texts.whenText(undefined, now, {}), 'Just now');
});

test('the acks the Save return carries: written in the ids\' order, read back well-formed only', () => {
  const ack = texts.formatAck({ 'itemGone:statusTopMid:0': 's', notifications: 'h', pluginsOff: 'u', 'bad id': 's',
    location: 'x' });
  assert.equal(ack, 'itemGone:statusTopMid:0=s~notifications=h~pluginsOff=u');
  assert.deepEqual(texts.parseAck(ack), { 'itemGone:statusTopMid:0': 's', notifications: 'h', pluginsOff: 'u' });
  assert.deepEqual(texts.parseAck('=s~x~location=q~~a=s'), { a: 's' });
  assert.deepEqual(texts.parseAck(null), {});
  assert.equal(texts.formatAck({}), '');
});

test('what the user did at this visit over what the phone knew', () => {
  assert.deepEqual(texts.stateOf({ id: 'a' }, {}), { seen: false, hidden: false });
  assert.deepEqual(texts.stateOf({ id: 'a' }, { a: 's' }), { seen: true, hidden: false });
  assert.deepEqual(texts.stateOf({ id: 'a' }, { a: 'h' }), { seen: true, hidden: true });
  assert.deepEqual(texts.stateOf({ id: 'a', seen: true, hidden: true }, { a: 'u' }), { seen: true, hidden: false });
  assert.deepEqual(texts.stateOf({ id: 'a', seen: true, hidden: true }, {}), { seen: true, hidden: true });
});

test('Don\'t show again only where living with it is fair, never for a setting that leaves -- on the watch', () => {
  const hideable = Object.keys(texts.KINDS).filter((kind) => texts.hideable(kind)).sort();
  assert.deepEqual(hideable, ['countdownPermission', 'notifications', 'pluginsOff']);
  assert.equal(texts.hideable('countdownPermission:calendar'), true);
  assert.equal(texts.hideable('itemGone:statusTopMid:0'), false);
  assert.equal(texts.idOf('itemGone', 'statusTopMid', 0), 'itemGone:statusTopMid:0');
  assert.equal(texts.kindOfId('itemGone:statusTopMid:0'), 'itemGone');
  assert.equal(texts.kindOfId('nope:1'), null);
});
