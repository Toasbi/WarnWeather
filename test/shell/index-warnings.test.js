// test/shell/index-warnings.test.js
// The settings page's warnings list draws from userData.warnings, which only index.js'
// showConfiguration hands over, and what the user did on it (OK, Don't show again, Show) only
// counts once index.js' webviewclosed records the warningsAck the Save return carries. OK on a
// notice's warning takes its line off the watch. A dropped line in either
// handler would leave the list empty, or its OK forgotten, on a real phone while every page test
// (which sets userData itself) stayed green. Boots the REAL index.js (helpers/index-harness.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { HARNESS_NOW, HOUR, bootIndex } = require('../helpers/index-harness.js');
const { userDataOf } = require('../helpers/settings-url.js');
const KEYS = require('../../src/pkjs/settings/domain/storage-keys.js');
const catalog = require('../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const appSlots = require('../../src/pkjs/status-bars/domain/app-slots.js');
const nextEvent = require('../../src/pkjs/status-bars/domain/next-event.js');

/** Open-Meteo not answering, with its line on the watch: a notice from an hour ago. */
const SERVER = { key: 'server', type: 'error', html: '', watch: 'Open-Meteo down', provider: 'Open-Meteo',
  since: HARNESS_NOW - HOUR * 1000 };

/**
 * Boot with the notice stored and its line on the watch, and no fetch due (a fetch's success
 * would end the notice).
 * @param {Object} t The test context. @param {Object} [settings] Settings over the harness's.
 * @param {Object} [store] More of the phone's storage.
 * @param {function(Object): string} [onSend] How the watch answers each send (index-harness.js
 *   opts.onSend); it ACKs each where none is given.
 * @returns {{h: Object, opened: string[]}} The harness and the settings URLs opened.
 */
function boot(t, settings, store, onSend) {
  const h = bootIndex(t, { settings: settings, onSend: onSend, store: Object.assign({
    [KEYS.NOTICES_KEY]: JSON.stringify([SERVER]),
    [KEYS.LAST_SENT_NOTICE_KEY]: JSON.stringify({ NOTICE_TEXT: SERVER.watch }),
    [KEYS.LAST_FETCH_SUCCESS_KEY]: JSON.stringify({ time: new Date(HARNESS_NOW + HOUR * 1000).toISOString(),
      name: 'Berlin' })
  }, store || {}) });
  const opened = [];
  global.Pebble.openURL = (url) => { opened.push(url); };
  h.start();
  return { h: h, opened: opened };
}

test('the page is handed the warnings, and OK on a notice\'s warning takes its line off the watch', (t) => {
  const { h, opened } = boot(t);
  h.listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[0]).warnings, [{ id: 'noAnswer:server', kind: 'noAnswer', since: SERVER.since,
    provider: 'Open-Meteo', watch: 'Open-Meteo down' }]);
  assert.equal(userDataOf(opened[0]).notices, undefined, 'the notices reach the page as warnings only');
  assert.deepEqual(JSON.parse(h.store[KEYS.WARNINGS_KEY]), { 'noAnswer:server': { since: SERVER.since, seen: false,
    hidden: false, notice: 'server' } });

  const before = h.sends.length;
  h.saveSettings({ warningsAck: 'noAnswer:server=s' });
  h.advance(5000);
  const cleared = h.sends.slice(before).filter((dict) => 'NOTICE_TEXT' in dict);
  assert.deepEqual(cleared.map((dict) => dict.NOTICE_TEXT), [''], 'the line is off the watch');
  assert.equal(h.requestsTo(/open-meteo/), 0, 'a pure ack forces no fetch');
  assert.deepEqual(JSON.parse(h.store[KEYS.NOTICES_KEY]).map((n) => [n.key, 'watch' in n]), [['server', false]],
    'the notice stays: the provider still isn\'t answering');

  h.listeners.showConfiguration({});
  const next = userDataOf(opened[1]).warnings;
  assert.deepEqual(next.map((w) => [w.id, w.seen === true]), [['noAnswer:server', true]], 'under Seen');
});

/** The phone refused its location: a notice from half an hour ago, its line held back on a fresh forecast. */
const LOCATION = { key: 'location', type: 'error', reason: 'refused', html: '', watch: 'No location access',
  whenStale: true, since: HARNESS_NOW - HOUR * 500 };

/**
 * The NOTICE_TEXTs sent after a save with this word, the forecast fresh or 13 hours old.
 * @param {Object} t The test context. @param {string} ack warningsAck.
 * @param {boolean} fresh Whether the watch may still show its forecast.
 * @returns {string[]} The lines sent.
 */
function linesAfter(t, ack, fresh) {
  const h = bootIndex(t, { store: {
    [KEYS.NOTICES_KEY]: JSON.stringify([SERVER, LOCATION]),
    [KEYS.LAST_SENT_NOTICE_KEY]: JSON.stringify({ NOTICE_TEXT: fresh ? SERVER.watch : LOCATION.watch }),
    [KEYS.LAST_FETCH_SUCCESS_KEY]: JSON.stringify({ time: new Date(HARNESS_NOW - (fresh ? 1 : 13) * HOUR * 1000)
      .toISOString(), name: 'Berlin' }),
    // A stale forecast's refresh waits out the provider's Retry-After: no fetch ends the notices.
    [KEYS.LAST_FETCH_ATTEMPT_KEY]: JSON.stringify({ time: new Date(HARNESS_NOW).toISOString(),
      error: { stage: 'provider_data', code: 'status_503', retryAfterMs: HOUR * 1000 } }),
    [KEYS.FETCH_ATTEMPT_KEY]: '1'
  } });
  const opened = [];
  global.Pebble.openURL = (url) => { opened.push(url); };
  h.start();
  h.advance(5000);
  h.listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[0]).warnings.map((w) => w.id), ['location', 'noAnswer:server']);
  const before = h.sends.length;
  h.saveSettings({ warningsAck: ack });
  h.advance(5000);
  return h.sends.slice(before).filter((dict) => 'NOTICE_TEXT' in dict).map((dict) => dict.NOTICE_TEXT);
}

test('OK on one notice\'s warning leaves the line still due on the watch', (t) => {
  assert.deepEqual(linesAfter(t, 'location=s', true), [], 'the server\'s line stays: the location\'s never showed');
  assert.deepEqual(linesAfter(t, 'noAnswer:server=s', true), [''],
    'the location\'s line stays back while the forecast is fresh');
  assert.deepEqual(linesAfter(t, 'noAnswer:server=s', false), [],
    'on a stale forecast the location\'s line was the one shown, and stays');
  assert.deepEqual(linesAfter(t, 'location=s', false), ['Open-Meteo down'], 'the server\'s line comes back');
});

test('a save without the list\'s word changes nothing, and a key that leaves -- on the watch can\'t be hidden', (t) => {
  const { h, opened } = boot(t, { provider: 'openweathermap', owmApiKey: '' });
  h.listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[0]).warnings.map((w) => w.id), ['keyMissing:owmApiKey'],
    'Open-Meteo\'s notice waits: another provider is picked');
  assert.deepEqual(Object.keys(JSON.parse(h.store[KEYS.WARNINGS_KEY])), ['keyMissing:owmApiKey']);
  const before = h.sends.length;
  h.saveSettings({});
  h.advance(5000);
  assert.deepEqual(h.sends.slice(before).filter((dict) => 'NOTICE_TEXT' in dict), [], 'the line stays on the watch');
  h.listeners.showConfiguration({});
  assert.ok(userDataOf(opened[1]).warnings.every((w) => !w.seen), 'nothing OK\'d');

  h.saveSettings({ warningsAck: 'keyMissing:owmApiKey=h' });
  h.listeners.showConfiguration({});
  assert.ok(userDataOf(opened[2]).warnings.every((w) => !w.hidden), 'a key that leaves -- on the watch can\'t be hidden');
});

test('on a Pebble app with the page\'s line, OK reaches the phone at once: the line is off the watch, and stays OK\'d on Back',
  (t) => {
    const { h, opened } = boot(t);
    h.listeners.showConfiguration({});
    const before = h.sends.length;
    const answers = [];
    h.listeners.configmessage({ data: { type: 'warningsAck', ack: 'noAnswer:server=s' },
      respond: (reply) => { answers.push(reply); } });
    assert.deepEqual(answers, [{ ok: true }]);
    assert.deepEqual(h.sends.slice(before).filter((dict) => 'NOTICE_TEXT' in dict).map((dict) => dict.NOTICE_TEXT), [''],
      'the line is off the watch while the page is still open');
    h.listeners.webviewclosed({ response: '' });
    h.advance(5000);
    h.listeners.showConfiguration({});
    assert.deepEqual(userDataOf(opened[1]).warnings.map((w) => [w.id, w.seen === true]), [['noAnswer:server', true]],
      'left with Back: still OK\'d');

    // The provider fails again: its notice is back, line and all (notices.js add).
    h.store[KEYS.NOTICES_KEY] = JSON.stringify([SERVER]);
    const again = h.sends.length;
    h.saveSettings({ warningsAck: 'noAnswer:server=s' });
    h.advance(5000);
    assert.deepEqual(h.sends.slice(again).filter((dict) => 'NOTICE_TEXT' in dict), [],
      'the Save return brings the OK again: it counts nothing');
    assert.deepEqual(JSON.parse(h.store[KEYS.NOTICES_KEY]).map((n) => n.watch), [SERVER.watch],
      'the line that came back stays');
  });

test('a Next event slot whose Calendar is refused warns on the page, until an update says it may be read', (t) => {
  const app = appSlots.appOf('nextEvent');
  const built = appSlots.build(app, appSlots.startChoice(app));
  const keys = catalog.pluginValueKeys('statusTopMid');
  const h = bootIndex(t, { settings: { statusTopMid: 'nextEvent', [keys.text]: built.text,
    [keys.values]: pluginSlots.formatValues(built.values) } });
  const subs = [];
  const opened = [];
  global.Pebble.subscribeToSource = (config) => { subs.push(config); return { unsubscribe: () => {} }; };
  global.Pebble.openURL = (url) => { opened.push(url); };
  h.start();
  const calendar = subs.filter((config) => config.plugin === nextEvent.CALENDAR);
  assert.equal(calendar.length, 1, 'subscribed at the start');
  calendar[0].onError({ code: 'PERMISSION_DENIED' });
  h.listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[0]).warnings.map((w) => [w.id, w.slot]),
    [['pluginRefused:statusTopMid:0', 'statusTopMid']]);
  calendar[0].onData({ pluginUuid: nextEvent.CALENDAR, instances: [] });
  h.listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[1]).warnings, [], 'allowed since');
});

test('an OK the page\'s line took is the close\'s OK too: its Save forces no fetch the auth backoff would fail', (t) => {
  // The provider refused the key: no fetch until the user acts. A Save forces one, but not a pure OK.
  const { h } = boot(t, {}, { [KEYS.AUTH_BACKOFF_KEY]: JSON.stringify({ code: 'openmeteo_status_401',
    since: HARNESS_NOW }) });
  h.listeners.showConfiguration({});
  h.listeners.configmessage({ data: { type: 'warningsAck', ack: 'noAnswer:server=s' }, respond: () => {} });
  h.advance(5000);
  h.saveSettings({ warningsAck: '' });
  h.advance(5000);
  assert.equal(h.requestsTo(/open-meteo/), 0, 'the phone took the OK, so the Save return carries none: a pure OK');
  h.listeners.showConfiguration({});
  h.saveSettings({ warningsAck: '' });
  h.advance(5000);
  assert.ok(h.requestsTo(/open-meteo/) > 0, 'the next visit has no OK: its Save forces the fetch, as before');
});

test('a notice\'s line the watch NACKed after an OK over the page\'s line goes again at the tick, until it is ACKed',
  (t) => {
    let refusals = 2;
    const { h } = boot(t, {}, {}, (dict) => ('NOTICE_TEXT' in dict && refusals-- > 0 ? 'nack' : 'ack'));
    h.listeners.showConfiguration({});
    const before = h.sends.length;
    const lines = () => h.sends.slice(before).filter((dict) => 'NOTICE_TEXT' in dict).map((dict) => dict.NOTICE_TEXT);
    h.listeners.configmessage({ data: { type: 'warningsAck', ack: 'noAnswer:server=s' }, respond: () => {} });
    h.listeners.webviewclosed({ response: '' });
    assert.deepEqual(lines(), [''], 'sent at once, and NACKed; Back closes with no chain to send it');
    h.minutes(1);
    assert.deepEqual(lines(), ['', ''], 'the tick sends it again, NACKed again');
    h.minutes(1);
    assert.deepEqual(lines(), ['', ''], 'two NACKs in a row: a tick waits');
    h.minutes(1);
    assert.deepEqual(lines(), ['', '', ''], 'then the tick sends it, ACKed');
    h.minutes(5);
    assert.deepEqual(lines(), ['', '', ''], 'the line is off the watch: no more');
  });
