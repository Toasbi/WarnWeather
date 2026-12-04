'use strict';
// The settings page's read of a countdown's plugin while it is open (countdown-page-read.js,
// countdown-source.js readForPage): only a kind whose source the Pebble app asks a permission for
// (its Calendar), and only while it is on, read once with the countdown as the page has it, in
// time for the page's question, and answered with its value or the failure's code, which is all
// the log says. Its lane is left as it is, and where it holds a value of the same read, that is the
// answer, with no read.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakePebble, heldTimers } = require('../../helpers/plugin-host.js');

// AGENTS.md: a module that touches storage needs `global.localStorage` mocked BEFORE the
// watch modules load. One store object, emptied in place.
const storage = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
  setItem(k, v) { storage[k] = String(v); },
  removeItem(k) { delete storage[k]; }
};

const countdownSource = require('../../../src/pkjs/alerts/adapter/countdown-source.js');
const countdownPageRead = require('../../../src/pkjs/alerts/adapter/countdown-page-read.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settingsLib = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');

// Every line logged, kept for the tests that no answer is.
const logged = [];
const realLog = console.log;
test.before(() => { console.log = function () { logged.push(Array.prototype.join.call(arguments, ' ')); }; });
test.after(() => { console.log = realLog; });

const MIN = 60 * 1000;
/** Monday 30 November 2026, 12:00 on the phone's calendar. */
const NOON = new Date(2026, 10, 30, 12, 0).getTime();
const CALENDAR = plugins.OWN_CALENDAR;
const KEY = settingsLib.keyOf('calendar');

const at = (ms) => ({ timestamp: { value: ms / 1000 } });
const text = (s) => ({ shortText: { text: s } });
const flag = (b) => ({ boolean: { value: b } });

/**
 * @param {Array<Array>} events [id, name, start, end] each.
 * @returns {Object} The Calendar's answer, as the Pebble app sends it.
 */
function calendar(events) {
  return { pluginUuid: CALENDAR, validUntilMs: null, instances: events.map((e) => ({ instanceId: e[0],
    properties: { starts_at: at(e[2]), ends_at: at(e[3]), name: text(e[1]), all_day: flag(false) } })) };
}

/**
 * Start the countdowns' source, every dependency injected: a PKJS start.
 * @param {Object} [opts] {settings, pebble}: the settings stored (the Calendar alone, disabled, so
 *   it has no lane), and the Pebble object.
 * @returns {{pebble: Object, reads: Array<Object>}} The Pebble object and a read's timeouts.
 */
function boot(opts) {
  opts = opts || {};
  Object.keys(storage).forEach((k) => { delete storage[k]; });
  const h = { pebble: Object.prototype.hasOwnProperty.call(opts, 'pebble') ? opts.pebble : fakePebble(), reads: [] };
  countdownSource.init({
    pebble: h.pebble,
    getSettings: () => opts.settings || { countdownList: 'calendar', [KEY]: '1' },
    getWatchInfo: () => ({ platform: 'emery' }),
    now: () => NOON,
    timers: heldTimers(h.reads),
    permissions: [],
    setTimeout: () => 0,
    onChange: () => {}
  });
  return h;
}

/**
 * Ask as the page does (its countdownRead message).
 * @param {Object} message Its kind and settings.
 * @returns {Array<Object>} The answers, as they come.
 */
function ask(message) {
  const answers = [];
  countdownPageRead.answer(Object.assign({ type: 'countdownRead' }, message), (reply) => { answers.push(reply); });
  return answers;
}

/**
 * @param {number} preset One of the Calendar's presets.
 * @param {string} [fields] Its own setting ('' for its defaults: enabled, in its slots).
 * @returns {Object} The page's settings of the Calendar countdown, its text card that preset.
 */
function pageSettings(preset, fields) {
  const keys = catalog.pluginValueKeys(KEY);
  const stored = settingsLib.storedPreset(plugins.kindOf('calendar'), preset);
  return { [KEY]: fields || '', [keys.text]: stored.text, [keys.values]: stored.values, [keys.look]: stored.look,
    [keys.icon]: stored.icon, statusTopLeft: 'battery' };
}

test('before the countdowns are set up, a read fails as a plugin not there would', () => {
  assert.deepEqual(ask({ kind: 'calendar', settings: pageSettings(0) }), [{ error: 'PLUGIN_UNAVAILABLE' }]);
});

test('the Calendar is read now, once, as the page has the countdown, and its value is the answer', () => {
  const h = boot();
  assert.equal(h.pebble.subs.length, 0, 'disabled as stored: no lane reads it');
  const answers = ask({ kind: 'calendar', settings: pageSettings(2) });
  assert.deepEqual(answers, [], 'answered once the plugin answers');
  assert.deepEqual(h.pebble.subs.map((sub) => sub.request), [{ category: 'calendar', item: 'event',
    properties: ['starts_at', 'ends_at', 'all_day'], plugin: CALENDAR, limit: 8 }], 'the read its lane makes, of the page\'s card');
  h.pebble.subs[0].push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 40 * MIN]]));
  assert.equal(h.pebble.subs[0].unsubscribed, 1, 'read once');
  assert.equal(answers.length, 1);
  assert.equal(answers[0].at, NOON);
  assert.deepEqual(answers[0].items.map((item) => [item.id, item.to, item.end, Object.keys(item.readings)]),
    [['a', NOON + 10 * MIN, NOON + 40 * MIN, ['starts_at']]], 'kept as its lane keeps it: the card\'s readings');
  const hidden = ask({ kind: 'calendar', settings: pageSettings(0, settingsLib.formatFields(Object.assign(
    settingsLib.countdownOf({}, 'calendar'), { whileOn: 'hide' }))) });
  h.pebble.subs[1].push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 40 * MIN]]));
  assert.deepEqual(hidden[0].items.map((item) => [item.end, item.readings.name.short]), [[null, 'Dentist']],
    'With Hide, no end');
});

test('a read that brings no event to come answers a value with no entry', () => {
  const h = boot();
  const answers = ask({ kind: 'calendar', settings: pageSettings(0) });
  h.pebble.subs[0].push(calendar([['a', 'Dentist', NOON - 40 * MIN, NOON - 10 * MIN]]));
  assert.equal(answers.length, 1);
  assert.deepEqual([answers[0].at, answers[0].validUntil, answers[0].items], [NOON, null, []]);
  assert.equal(typeof answers[0].source, 'string');
});

test('a read that fails answers its code, and the log names the code alone', () => {
  const h = boot();
  logged.length = 0;
  const refused = ask({ kind: 'calendar', settings: pageSettings(0) });
  h.pebble.subs[0].fail('PERMISSION_DENIED');
  assert.deepEqual(refused, [{ error: 'PERMISSION_DENIED' }], 'refused, or not answered in time');
  const slow = ask({ kind: 'calendar', settings: pageSettings(0) });
  assert.equal(h.reads[h.reads.length - 1].ms, 25 * 1000,
    'it gives up within the 30 s the page waits for its answer');
  assert.equal(countdownSource.PAGE_READ_MS, 25 * 1000);
  h.reads[h.reads.length - 1].fn();
  assert.deepEqual(slow, [{ error: 'TIMEOUT' }]);
  assert.deepEqual(logged, ['countdown: the settings page\'s read failed (PERMISSION_DENIED).',
    'countdown: the settings page\'s read failed (TIMEOUT).']);
  boot({ pebble: {} });
  assert.deepEqual(ask({ kind: 'calendar', settings: pageSettings(0) }), [{ error: 'PLUGIN_UNAVAILABLE' }],
    'a Pebble app without plugins');
});

test('no other kind\'s plugin is read so: its app\'s own permissions would come up as notifications', () => {
  const h = boot({ settings: { countdownList: '' } });
  for (const kind of ['calendarEnhanced', 'flights', 'timer', 'countdowns', 'nope', 'toString', undefined]) {
    assert.deepEqual(ask({ kind: kind, settings: {} }), [{ error: 'NOT_READ' }], String(kind));
  }
  assert.equal(h.pebble.subs.length, 0, 'nothing read');
});

test('nor a countdown that is disabled or in no slot as the page has it, as no lane reads one', () => {
  const h = boot();
  assert.deepEqual(ask({ kind: 'calendar', settings: pageSettings(0, '1') }), [{ error: 'NOT_READ' }], 'disabled');
  assert.deepEqual(ask({ kind: 'calendar', settings: pageSettings(0, '!-') }), [{ error: 'NOT_READ' }], 'in no slot');
  assert.equal(h.pebble.subs.length, 0, 'nothing read');
});

test('the Calendar\'s lane is left as it is; its value of the same read is the answer, with no read', () => {
  const h = boot({ settings: { countdownList: 'calendar' } });
  const lane = h.pebble.subs[0];
  lane.push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 40 * MIN]]));
  const before = countdownSource.forPage();
  assert.deepEqual(ask({ kind: 'calendar', settings: pageSettings(0) }), [before.calendar],
    'the page\'s countdown reads what the lane reads');
  assert.equal(h.pebble.subs.length, 1, 'no read of its own');
  const answers = ask({ kind: 'calendar', settings: pageSettings(2) });
  assert.equal(h.pebble.subs.length, 2, 'another read: the page\'s card asks for other properties');
  h.pebble.subs[1].push(calendar([['b', 'Lunch', NOON + 60 * MIN, NOON + 90 * MIN]]));
  assert.deepEqual(answers[0].items.map((item) => item.id), ['b']);
  assert.equal(lane.unsubscribed, 0, 'the lane\'s subscription stays');
  assert.deepEqual(countdownSource.forPage(), before, 'and its value');
});

test('nothing of a plugin\'s answer is logged', () => {
  const h = boot();
  logged.length = 0;
  ask({ kind: 'calendar', settings: pageSettings(0) });
  h.pebble.subs[0].push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 40 * MIN]]));
  for (const line of logged) { assert.ok(!/Dentist/.test(line), line); }
});
