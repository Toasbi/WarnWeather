// Check when's waits (src/pkjs/alerts/domain/countdown-checks.js): Automatic's wait before a
// countdown shows, a quarter of the time left between its interval and 6 h.
const test = require('node:test');
const assert = require('node:assert');
const checks = require('../../../src/pkjs/alerts/domain/countdown-checks.js');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

test('before it shows, a quarter of the time left', () => {
  assert.equal(checks.approachWait(8 * HOUR, 15 * MIN), 2 * HOUR);
});

test('at most 6 h, with something days away', () => {
  assert.equal(checks.approachWait(72 * HOUR, 15 * MIN), checks.MOST_MS);
  assert.equal(checks.MOST_MS, 6 * HOUR);
});

test('never less than the interval while it shows', () => {
  assert.equal(checks.approachWait(40 * MIN, 15 * MIN), 15 * MIN);
});

test('twice a day with nothing coming; a timer with none running every 15 min', () => {
  assert.equal(checks.NOTHING_MS, 12 * HOUR);
  assert.equal(checks.IDLE_MS, 15 * MIN);
});
