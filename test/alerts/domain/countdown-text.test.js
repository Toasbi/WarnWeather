// The room a countdown alert's text has on the watch (countdown-text.js), which the wire packs to
// and the settings page measures the Alert text with: one set of limits for both. And what an
// entry shows in each of its windows: until when an event shows while it's on, each value's
// reading and the card (While it's on's for an event that's on), which the watch's entries and the
// settings page's previews share.
const test = require('node:test');
const assert = require('node:assert/strict');
const countdownText = require('../../../src/pkjs/alerts/domain/countdown-text.js');
const wire = require('../../../src/pkjs/alerts/domain/countdown-wire.js');
const entries = require('../../../src/pkjs/alerts/domain/countdown-entries.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settingsLib = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const { reading } = require('../../helpers/plugin-host.js');

test('a text is fit to the wire\'s room less the elastic pair, and less what Always counts more', () => {
  assert.equal(countdownText.capOf('never'), countdownText.TEXT_MAX - 2);
  assert.equal(countdownText.capOf('lastMinute'), countdownText.TEXT_MAX - 2);
  assert.equal(countdownText.ALWAYS_ROOM, countdownText.SECONDS_TEXT_MAX - pluginText.ROOM[pluginText.MARK]);
  assert.ok(countdownText.ALWAYS_ROOM > 0);
  assert.equal(countdownText.capOf('always'), countdownText.TEXT_MAX - 2 - countdownText.ALWAYS_ROOM);
});

test('the wire packs to the same limits, and a countdown bakes its text at the same room', () => {
  assert.equal(wire.TEXT_MAX, countdownText.TEXT_MAX);
  assert.equal(wire.ELASTIC, countdownText.ELASTIC);
  assert.equal(wire.SECONDS_TEXT_MAX, countdownText.SECONDS_TEXT_MAX);
  for (const seconds of ['never', 'lastMinute', 'always']) {
    assert.equal(entries.capOf({ seconds: seconds }), countdownText.capOf(seconds), seconds);
  }
});

test('an event shows while it\'s on with Time left or End time; not with Hide, nor for a kind without an end', () => {
  const c = settingsLib.countdownOf({}, 'calendar');
  assert.equal(countdownText.showsWhileOn(c), true, 'Time left, as it starts');
  assert.equal(countdownText.showsWhileOn(Object.assign({}, c, { whileOn: 'end' })), true, 'End time');
  assert.equal(countdownText.showsWhileOn(Object.assign({}, c, { whileOn: 'hide' })), false, 'Hide');
  assert.equal(countdownText.showsWhileOn(settingsLib.countdownOf({}, 'flights')), false, 'no While it\'s on');
});

test('an event while it\'s on: its name and the time left to its end, or its end\'s time; without a name, that alone', () => {
  const end = new Date(2026, 11, 4, 14, 30).getTime();
  const c = settingsLib.countdownOf({}, 'calendarEnhanced');
  const card = settingsLib.presetSlot(c.kind, 1);
  const name = reading({ short: 'Dentist' });
  const start = reading({ time: end - 60 * 60 * 1000 });
  const left = countdownText.onCard(c, card, [name, start], end);
  assert.equal(left.slot.text, '{1} {2} left');
  assert.deepEqual(left.slot.values.map((v) => [v.source, v.path, v.format]), [
    [plugins.kindOf('calendarEnhanced').plugin, 'calendar/event/name', ''],
    [plugins.kindOf('calendarEnhanced').plugin, 'calendar/event/ends_at', 'until']]);
  assert.deepEqual(left.readings, [name, reading({ time: end })]);
  assert.equal(left.name, 0);
  assert.deepEqual([left.slot.look, left.slot.icon], [card.look, card.icon], 'the card\'s Look and icon');
  const ends = countdownText.onCard(Object.assign({}, c, { whileOn: 'end' }), card, [name, start], end);
  assert.deepEqual([ends.slot.text, ends.slot.values[1].format], ['{1} to {2}', 'hm']);
  const alone = countdownText.onCard(c, settingsLib.presetSlot(c.kind, 2), [start], end);
  assert.deepEqual([alone.slot.text, alone.slot.values.length, alone.readings, alone.name],
    ['{1} left', 1, [reading({ time: end })], -1]);
});

test('an event shows while it\'s on until its end, where the countdown shows it then; not with Hide, nor paused', () => {
  const start = new Date(2026, 11, 4, 14, 0).getTime();
  const end = start + 30 * 60 * 1000;
  const c = settingsLib.countdownOf({}, 'calendar');
  const event = { to: start, end: end };
  assert.equal(countdownText.endOf(c, event), end, 'Time left');
  assert.equal(countdownText.endOf(Object.assign({}, c, { whileOn: 'end' }), event), end, 'End time');
  assert.equal(countdownText.endOf(Object.assign({}, c, { whileOn: 'hide' }), event), null,
    'Hide, even with an end heard before Hide was picked');
  assert.equal(countdownText.endOf(c, { to: start, end: null }), null, 'no end heard');
  assert.equal(countdownText.endOf(c, { to: null, end: end, left: 60000 }), null, 'paused');
  assert.equal(countdownText.endOf(settingsLib.countdownOf({}, 'flights'), event), null, 'a kind without an end');
});

test('an entry\'s card in each of its windows, the watch\'s and the settings page\'s alike', () => {
  const start = new Date(2026, 11, 4, 14, 0).getTime();
  const end = start + 30 * 60 * 1000;
  const c = settingsLib.countdownOf({}, 'calendarEnhanced');
  const card = settingsLib.presetSlot(c.kind, 0);
  const name = reading({ short: 'Dentist' });
  const starts = reading({ time: start });
  const event = { to: start, end: end, left: null, readings: { name: name, starts_at: starts } };
  assert.deepEqual(card.values.map((v) => countdownText.readingIn(c, event, v, 'before')), [name, starts]);
  assert.deepEqual(countdownText.cardOf(c, card, event, 'before'), { slot: card, readings: [name, starts], name: 0 });
  assert.deepEqual(countdownText.cardOf(c, card, event, 'on'), countdownText.onCard(c, card, [name, starts], end),
    'while it\'s on, While it\'s on\'s card');
  assert.deepEqual(card.values.map((v) => countdownText.readingIn(c, event, v, 'on')),
    [name, Object.assign({}, starts, { endTime: end })], 'while it\'s on, its start with its end: now till then');
  assert.equal(starts.endTime, undefined, 'the reading kept is left as it is');
  assert.equal(countdownText.readingIn(c, { to: start, end: end, readings: {} }, card.values[0], 'before'), null,
    'a value the entry kept no reading of');
  const timer = settingsLib.countdownOf({}, 'pomodoro');
  const phase = reading({ short: 'Focus' });
  const paused = { to: null, end: null, left: 25 * 60 * 1000, readings: { phase: phase } };
  const left = settingsLib.presetSlot(timer.kind, 0);
  assert.deepEqual(countdownText.cardOf(timer, left, paused, 'paused'), { slot: left,
    readings: [phase, reading({ short: '25\'' })], name: 0 }, 'paused: its time left in words, its phase the name');
  const alone = settingsLib.presetSlot(timer.kind, 1);
  assert.equal(countdownText.cardOf(timer, alone, paused, 'paused').name, -1, 'the time left is never the name');
});
