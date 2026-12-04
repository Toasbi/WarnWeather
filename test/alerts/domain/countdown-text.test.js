// The room a countdown alert's text has on the watch (countdown-text.js), which the wire packs to
// and the settings page measures the Alert text with: one set of limits for both. And the text an
// event shows while it's on, which the watch's entries and the settings page's previews share.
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
