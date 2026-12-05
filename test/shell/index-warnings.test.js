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

/** Open-Meteo not answering, with its line on the watch: a notice from an hour ago. */
const SERVER = { key: 'server', type: 'error', html: '', watch: 'Open-Meteo down', provider: 'Open-Meteo',
  since: HARNESS_NOW - HOUR * 1000 };

/**
 * Boot with the notice stored and its line on the watch, and no fetch due (a fetch's success
 * would end the notice).
 * @param {Object} t The test context. @param {Object} [settings] Settings over the harness's.
 * @returns {{h: Object, opened: string[]}} The harness and the settings URLs opened.
 */
function boot(t, settings) {
  const h = bootIndex(t, { settings: settings, store: {
    [KEYS.NOTICES_KEY]: JSON.stringify([SERVER]),
    [KEYS.LAST_SENT_NOTICE_KEY]: JSON.stringify({ NOTICE_TEXT: SERVER.watch }),
    [KEYS.LAST_FETCH_SUCCESS_KEY]: JSON.stringify({ time: new Date(HARNESS_NOW + HOUR * 1000).toISOString(),
      name: 'Berlin' })
  } });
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

test('a save without the list\'s word changes nothing, and a key that leaves -- on the watch can\'t be hidden', (t) => {
  const { h, opened } = boot(t, { provider: 'openweathermap', owmApiKey: '' });
  h.listeners.showConfiguration({});
  assert.deepEqual(userDataOf(opened[0]).warnings.map((w) => w.id).sort(), ['keyMissing:owmApiKey',
    'noAnswer:server']);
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
