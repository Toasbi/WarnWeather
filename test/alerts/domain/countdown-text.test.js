// The room a countdown alert's text has on the watch (countdown-text.js), which the wire packs to
// and the settings page measures the Alert text with: one set of limits for both.
const test = require('node:test');
const assert = require('node:assert/strict');
const countdownText = require('../../../src/pkjs/alerts/domain/countdown-text.js');
const wire = require('../../../src/pkjs/alerts/domain/countdown-wire.js');
const entries = require('../../../src/pkjs/alerts/domain/countdown-entries.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');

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
