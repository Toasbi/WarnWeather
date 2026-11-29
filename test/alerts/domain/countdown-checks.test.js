// Check when's waits and the checks they make (src/pkjs/alerts/domain/countdown-checks.js):
// Automatic's wait before a countdown shows, the Night battery saver's hours as the phone reads
// them, and the checks in the day before a countdown's time, which the settings page draws.
const test = require('node:test');
const assert = require('node:assert');
const checks = require('../../../src/pkjs/alerts/domain/countdown-checks.js');
const reads = require('../../../src/pkjs/alerts/domain/countdown-reads.js');
const settings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const batterySaver = require('../../../src/pkjs/wire/domain/battery-saver.js');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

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

test('the Battery saver\'s hours are read as the phone reads them', () => {
  const hours = [undefined, '', 'x', '-1', '0', '7', '22', '23', '24'];
  [true, false, undefined].forEach((on) => {
    hours.forEach((start) => {
      hours.forEach((end) => {
        const S = { sleepNightEnabled: on, sleepStartHour: start, sleepEndHour: end };
        const sleep = checks.sleepWindow(S);
        for (let h = 0; h < 24; h++) {
          const m = h * 60;
          const inside = Boolean(sleep) && (sleep[0] < sleep[1] ? m >= sleep[0] && m < sleep[1]
            : m >= sleep[0] || m < sleep[1]);
          assert.equal(inside, batterySaver.isWithinSleepWindow(new Date(2026, 11, 2, h, 30), S),
            JSON.stringify(S) + ' at ' + h + ':30');
        }
      });
    });
  });
});

/**
 * The checks the phone makes of a countdown in the 24 h before its time, by its own schedule
 * (countdown-reads.js nextCheckAt) and the read schedule's rule for the saver's hours: a check due
 * in them waits for the first minute out of them, or for the countdown to show.
 * @param {Object} countdown A countdown. @param {number} at Its time as minutes of the day.
 * @param {?Array<number>} sleep The saver's hours, minutes of the day.
 * @returns {number[]} The checks, as ms before its time.
 */
function phoneChecks(countdown, at, sleep) {
  const day = new Date(2026, 11, 2).getTime();
  const to = day + at * MIN;
  const value = { source: 'k', at: 0, validUntil: null,
    items: [{ id: 'a', to: to, end: null, left: null, since: to - 10 * DAY, readings: {} }] };
  const asleep = (ms) => {
    const d = new Date(ms);
    const m = d.getHours() * 60 + d.getMinutes();
    return Boolean(sleep) && (sleep[0] < sleep[1] ? m >= sleep[0] && m < sleep[1] : m >= sleep[0] || m < sleep[1]);
  };
  const out = [];
  let t = to - 2 * DAY;
  for (;;) {
    let due = reads.nextCheckAt(countdown, { at: t, failures: 0 }, value, 0);
    while (asleep(due) && !reads.showsAt(countdown, value, due)) { due = (Math.floor(due / MIN) + 1) * MIN; }
    if (due >= to) { return out; }
    t = due;
    if (t >= to - DAY) { out.push(to - t); }
  }
}

test('the checks in the day before a countdown\'s time are the phone\'s own', () => {
  [['flights', 1080, [0, 420]], ['flights', 1120, null], ['calendarEnhanced', 870, [1320, 420]],
    ['laLiga', 1260, [0, 420]], ['inpostor', 360, [0, 420]], ['ukGrid', 180, [0, 420]]].forEach(([id, at, sleep]) => {
    const countdown = settings.countdownOf({}, id);
    const page = checks.dayBefore({ every: countdown.every * 1000, lead: countdown.lead * MIN, at: at, sleep: sleep });
    const phone = phoneChecks(countdown, at, sleep);
    assert.equal(page.length, phone.length, id + ' at ' + at + ': ' + page.map((ms) => ms / MIN) + ' / '
      + phone.map((ms) => ms / MIN));
    page.forEach((ms, i) => assert.ok(Math.abs(ms - phone[i]) < MIN, id + ' check ' + i));
  });
});

test('a flight at 18:00: none in the saver\'s hours, closer as it nears, then every 15 min while it shows', () => {
  const page = checks.dayBefore({ every: 15 * MIN, lead: 3 * HOUR, at: 1080, sleep: [0, 420] });
  assert.deepEqual(page.map((ms) => Math.round(ms / MIN)),
    [1380, 660, 495, 371, 278, 209, 157, 142, 127, 112, 97, 82, 67, 52, 37, 22, 7]);
});

test('a check due in the saver\'s hours goes ahead once the countdown shows', () => {
  const page = checks.dayBefore({ every: 15 * MIN, lead: 3 * HOUR, at: 300, sleep: [0, 420] });
  assert.equal(Math.round(page[page.length - 12] / MIN), 180, 'at 02:00, when it shows');
});

test('with nothing coming: twice a day, once where the saver leaves less than 12 h', () => {
  assert.equal(checks.quietChecks(null), 2);
  assert.equal(checks.quietChecks([0, 420]), 2);
  assert.equal(checks.quietChecks([1080, 420]), 1);
});

test('the minutes of a day outside the saver\'s hours', () => {
  assert.equal(checks.awakeMinutes(null), 1440);
  assert.equal(checks.awakeMinutes([0, 420]), 1020);
  assert.equal(checks.awakeMinutes([1320, 420]), 900);
});
