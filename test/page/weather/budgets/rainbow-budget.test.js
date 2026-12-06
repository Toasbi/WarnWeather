// test/page/weather/budgets/rainbow-budget.test.js — the free-plan budget math for Rainbow on the user's own key.
const test = require('node:test');
const assert = require('node:assert/strict');
const budget = require('../../../../src/pkjs/page/weather/budgets/rainbow-budget.js');
const tio = require('../../../../src/pkjs/page/weather/budgets/tomorrowio-budget.js');
const radarFactory = require('../../../../src/pkjs/weather/adapter/radar-factory.js');

// Base state: radar on "Rainbow (own key)", graph mode, night pause off.
function S(over) {
  return Object.assign({
    radarProvider: 'rainbowkey', radarMode: 'graph',
    sleepNightEnabled: false, sleepStartHour: '22', sleepEndHour: '7'
  }, over || {});
}
// A night pause ending at 7:00 and starting at `start`: 22 -> 9 h, 21 -> 10 h, 20 -> 11 h, 4 -> 3 h.
function paused(start, over) {
  return S(Object.assign({ sleepNightEnabled: true, sleepStartHour: String(start), sleepEndHour: '7' }, over || {}));
}

test('free-plan constants: 10,000 calls a month, budgeted over the longest (31-day) month', () => {
  assert.equal(budget.LIMIT_MONTH, 10000);
  assert.equal(budget.DAYS_PER_MONTH, 31);
  assert.equal(budget.RADAR_CALLS_PER_CYCLE, 1);
});

test('callsPerCycle: one call whenever Rainbow on the user\'s own key drives a running radar', () => {
  ['graph', 'status', 'countdown'].forEach((mode) => {
    assert.equal(budget.callsPerCycle(S({ radarMode: mode })), 1, 'radarMode ' + mode);
  });
  // A missing radarMode is the schema default (graph), which runs the radar.
  const noMode = S();
  delete noMode.radarMode;
  assert.equal(budget.callsPerCycle(noMode), 1, 'a missing radarMode counts as on');
});

test('callsPerCycle: nothing billed with radar off, "Rainbow (limited)" or any other radar source', () => {
  assert.equal(budget.callsPerCycle(S({ radarMode: 'off' })), 0, 'radar off');
  assert.equal(budget.callsPerCycle(S({ radarProvider: 'rainbow' })), 0, 'the shared Rainbow radar bills the user nothing');
  ['tomorrowio', 'dwd', 'metno'].forEach((src) => {
    assert.equal(budget.callsPerCycle(S({ radarProvider: src })), 0, 'radarProvider ' + src);
  });
  const unset = S();
  delete unset.radarProvider;
  assert.equal(budget.callsPerCycle(unset), 0, 'no radar source');
  assert.equal(budget.callsPerCycle(null), 0, 'no state');
  assert.equal(budget.callsPerCycle({}), 0, 'empty state');
});

test('callsPerCycle bills exactly the radar source the runtime runs on the user\'s key', () => {
  // fetch-cycle.js runs radarProvider as the radar source, and radar-factory.js runs the
  // own key under OWN_KEY_RADAR_ID. The page cannot load the runtime's radar modules, so
  // rainbow-budget.js spells the id itself; pinned equal here, so the page never budgets
  // a radar the watch does not fetch, or misses one it does.
  assert.equal(budget.OWN_KEY_RADAR_ID, radarFactory.OWN_KEY_RADAR_ID);
  assert.ok(radarFactory.isKnownRadarSource(budget.OWN_KEY_RADAR_ID), 'a source the factory runs');
  Object.keys(radarFactory.RADAR_FACTORIES).concat([undefined]).forEach((radarProvider) => {
    assert.equal(budget.callsPerCycle(S({ radarProvider: radarProvider })),
      radarProvider === radarFactory.OWN_KEY_RADAR_ID ? 1 : 0, 'radarProvider=' + radarProvider);
  });
});

test('monthlyCalls matches every row of the worked budget table', () => {
  const rows = [
    // [interval, state, calls/month, fits?]
    [5, S(), 8928, true],           // the ladder's fastest fits the free 10,000 with no pause
    [5, paused(22), 5580, true],    // 9 h, the saver's default 22 -> 7
    // Faster than the ladder goes, the ceiling still holds: 4 min fits with a 3 h pause only.
    [4, S(), 11160, false],
    [4, paused(5), 10230, false],   // 2 h
    [4, paused(4), 9765, true],     // 3 h
    [10, S(), 4464, true],
    [15, S(), 2976, true],
    [30, S(), 1488, true],
    [60, S(), 744, true]
  ];
  rows.forEach(([interval, state, calls, fits]) => {
    const label = interval + ' min, pause ' + budget.sleepHours(state) + ' h';
    assert.equal(budget.monthlyCalls(state, interval), calls, label);
    assert.equal(budget.fits(state, interval), fits, label + ' fits?');
  });
  // The day and the month agree (31 days).
  assert.equal(budget.dailyCalls(S(), 15), 96);
  assert.equal(budget.monthlyCalls(S(), 15), 96 * 31);
});

test('fittingOptions: the whole ladder fits the free 10,000 calls, with or without a pause, and when not in play', () => {
  assert.deepEqual(budget.fittingOptions(S()).map((o) => o[1]), ['5', '10', '15', '30', '60']);
  assert.deepEqual(budget.fittingOptions(paused(20)).map((o) => o[1]), ['5', '10', '15', '30', '60']);
  assert.deepEqual(budget.fittingOptions(S({ radarProvider: 'rainbow' })).map((o) => o[1]),
    ['5', '10', '15', '30', '60']);
  assert.deepEqual(budget.fittingOptions(S({ radarMode: 'off' })).map((o) => o[1]),
    ['5', '10', '15', '30', '60']);
  // The default interval survives the guard.
  assert.ok(budget.fittingOptions(S()).some((o) => o[1] === '15'));
});

test('minSleepHoursFor derives the unlock rule (5 min needs none; 4 min, off the ladder, needs >= 3 h)', () => {
  assert.equal(budget.minSleepHoursFor(S(), 5), 0);
  assert.equal(budget.minSleepHoursFor(S(), 4), 3);
  assert.equal(budget.minSleepHoursFor(S(), 10), 0);
  assert.equal(budget.minSleepHoursFor(S({ radarProvider: 'rainbow' }), 5), 0, 'no Rainbow key budget in play');
  assert.equal(budget.minSleepHoursFor(S({ radarMode: 'off' }), 5), 0, 'radar off: nothing to unlock');
  // The derived pause really does unlock the interval, and one hour less does not.
  assert.equal(budget.fits(paused(4), 4), true);
  assert.equal(budget.fits(paused(5), 4), false);
});

test('the ladder and the night-pause rule are tomorrowio-budget.js\'s own, not copies', () => {
  assert.equal(budget.INTERVAL_LADDER, tio.INTERVAL_LADDER, 'same ladder array');
  assert.equal(budget.sleepHours, tio.sleepHours, 'same sleepHours function');
});

test('STATE_KEYS lists every settings key the budget math reads', () => {
  // interval-budget.js (and through it the onSubmit fit in onbuild.js) rebuilds its
  // state object from these keys; a key read here but missing there would silently
  // read as undefined at save time.
  const read = new Set();
  const spy = new Proxy(S({ sleepNightEnabled: true }), {
    get: (target, k) => { if (typeof k === 'string') { read.add(k); } return target[k]; }
  });
  budget.fittingOptions(spy);
  budget.fits(spy, 5);
  budget.minSleepHoursFor(spy, 5);
  budget.monthlyCalls(spy, 5);
  assert.deepEqual([...read].sort(), budget.STATE_KEYS.slice().sort());
});
