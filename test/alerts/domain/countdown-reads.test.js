// A countdown's reads of its plugin (countdown-reads.js, docs/adr/0010): what a read asks for,
// what a countdown keeps of the answer, and when its plugin is checked next. Times are built on
// the phone's calendar (new Date(y, m, d, h, min)), as the days and hours are.
const test = require('node:test');
const assert = require('node:assert/strict');
const reads = require('../../../src/pkjs/alerts/domain/countdown-reads.js');
const settingsLib = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const slots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { MIN, HOUR, AT, EVERY_DAY, S, countdown, hear, event, phoneChecks } = require('../../helpers/countdown-fixtures.js');

test('a read asks for the time counted to, the end, the rules\' and the pause\'s properties, and the card\'s', () => {
  assert.deepEqual(reads.requestOf(countdown('calendar'), ['Calendar']), {
    category: 'calendar', item: 'event', properties: ['starts_at', 'ends_at', 'all_day', 'name'],
    plugin: plugins.kindOf('calendar').plugin, limit: reads.MAX_INSTANCES, permissions: ['Calendar']
  });
  assert.deepEqual(reads.requestOf(countdown('timer'), []).properties, ['deadline', 'state', 'duration']);
  assert.deepEqual(reads.requestOf(countdown('flights'), []).properties, ['departs_at', 'status', 'name']);
});

test('a read asks for the item its Count down to names; a value of another item is not asked for', () => {
  const grid = plugins.kindOf('ukGrid');
  const greenest = countdown('ukGrid', { to: plugins.toOf(grid, 'greenest_time') });
  const request = reads.requestOf(greenest, []);
  assert.equal(request.item, 'grid');
  assert.deepEqual(request.properties, ['greenest_time'], 'the default card reads the tariff');
  assert.deepEqual(reads.cardProperties(greenest), []);
  greenest.text = settingsLib.presetSlot(grid, 1);
  assert.deepEqual(reads.cardProperties(greenest), ['greenest_time']);
});

test('the key changes with what is read, so a card with another value reads at once', () => {
  const c = countdown('countdowns');
  const key = reads.keyOf(c, reads.requestOf(c, []));
  assert.equal(key, 'countdowns/countdown/date,name');
  c.text = settingsLib.presetSlot(c.kind, 1);
  assert.equal(reads.keyOf(c, reads.requestOf(c, [])), 'countdowns/countdown/date', 'Time left alone');
});

test('an event keeps its time, its end and the card\'s readings, the soonest first, at most two', () => {
  const v = hear(countdown('calendar'), [
    event('c', 'Event c', AT + 3 * HOUR, AT + 4 * HOUR), event('a', 'Event a', AT + HOUR, AT + 2 * HOUR),
    event('b', 'Event b', AT + 2 * HOUR, AT + 3 * HOUR)]);
  assert.deepEqual(v.items.map((item) => item.id), ['a', 'b']);
  assert.equal(v.source, 'calendar/event/starts_at,ends_at,all_day,name');
  const a = v.items[0];
  assert.deepEqual([a.to, a.end, a.left, a.since], [AT + HOUR, AT + 2 * HOUR, null, AT]);
  assert.deepEqual(Object.keys(a.readings).sort(), ['name', 'starts_at'], 'only the card\'s');
  assert.equal(a.readings.name.short, 'Event a');
});

test('an all-day event, one that is over and one without a start do not count', () => {
  const v = hear(countdown('calendar'), [
    event('day', 'Event day', AT + HOUR, AT + 25 * HOUR, { all_day: { state: true } }),
    event('over', 'Event over', AT - 2 * HOUR, AT - HOUR),
    { id: 'nostart', readings: { name: { short: 'x' } } },
    event('on', 'Event on', AT - HOUR, AT + HOUR)]);
  assert.deepEqual(v.items.map((item) => item.id), ['on'], 'an event that is on counts, While it\'s on');
  assert.equal(hear(countdown('calendar', { whileOn: 'hide' }), [event('on', 'Event on', AT - HOUR, AT + HOUR)]),
    null, 'with Hide it is over at its start');
});

test('a timer that runs or is paused counts; the one that ends first shows alone', () => {
  const v = hear(countdown('timer'), [
    { id: 't2', readings: { state: { short: 'active' }, deadline: { time: S(AT + 20 * MIN) } } },
    { id: 'p', readings: { state: { short: 'paused' }, duration: { number: 90 } } },
    { id: 't1', readings: { state: { short: 'active' }, deadline: { time: S(AT + 10 * MIN) } } },
    { id: 'done', readings: { state: { short: 'completed' }, deadline: { time: S(AT + 5 * MIN) } } }]);
  assert.deepEqual(v.items.map((item) => item.id), ['t1']);
  const paused = hear(countdown('timer'), [{ id: 'p', readings: { state: { short: 'PAUSED' }, duration: { number: 90 } } }]);
  assert.deepEqual([paused.items[0].to, paused.items[0].left], [null, 90 * 1000]);
  assert.equal(hear(countdown('timer'), [{ id: 'p', readings: { state: { short: 'paused' } } }]), null,
    'paused with no time left');
});

test('a Pomodoro that is paused keeps its minutes left', () => {
  const v = hear(countdown('pomodoro'), [{ id: 's', readings: { paused: { state: true }, remaining: { number: 12 },
    phase: { short: 'Focus' } } }]);
  assert.deepEqual([v.items[0].to, v.items[0].left, v.items[0].readings.phase.short], [null, 12 * MIN, 'Focus']);
});

test('the kinds\' rules: a cancelled flight, a match that is not next, a parcel not ready do not count', () => {
  const flight = (id, status) => ({ id: id, readings: { departs_at: { time: S(AT + HOUR) }, status: { short: status } } });
  assert.deepEqual(hear(countdown('flights'), [flight('x', 'CANCELED'), flight('y', 'Cancelled'), flight('z', 'On time')])
    .items.map((item) => item.id), ['z']);
  const match = (id, status) => ({ id: id, readings: { kickoff: { time: S(AT + HOUR) }, status: { short: status } } });
  assert.deepEqual(hear(countdown('laLiga'), [match('a', 'LIVE'), match('b', 'next')]).items.map((item) => item.id), ['b']);
  const parcel = (id, ready) => ({ id: id, readings: { expires: { time: S(AT + HOUR) }, ready: { state: ready } } });
  assert.deepEqual(hear(countdown('inpostor'), [parcel('a', false), parcel('b', true)]).items.map((item) => item.id), ['b']);
  assert.equal(hear(countdown('inpostor'), [parcel('a', false)]), null, 'nothing counts');
});

test('a read of the same entry keeps since when it is heard', () => {
  const c = countdown('timer');
  const running = { id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + 30 * MIN) } } };
  const first = hear(c, [running]);
  const again = hear(c, [running], { at: AT + MIN, before: first });
  assert.equal(again.items[0].since, AT);
  assert.equal(hear(c, [Object.assign({}, running, { id: 'u' })], { at: AT + MIN, before: first }).items[0].since, AT + MIN,
    'another entry');
  const anon = hear(c, [Object.assign({}, running, { id: '' })]);
  assert.equal(hear(c, [Object.assign({}, running, { id: '' })], { at: AT + MIN, before: anon }).items[0].since, AT + MIN,
    'an entry without an id of its own');
});

test('a value kept goes through storage whole, and one not well-formed is none', () => {
  const c = countdown('calendar');
  const v = hear(c, [event('a', 'Event a', AT + HOUR, AT + 2 * HOUR)], { validUntil: AT + 5 * MIN });
  assert.deepEqual(reads.valueOf(JSON.parse(JSON.stringify(v)), c), v);
  const three = Object.assign({}, v, { items: [v.items[0], v.items[0], v.items[0]] });
  assert.equal(reads.valueOf(three, c).items.length, reads.KEEP, 'at most two');
  for (const bad of [null, 'x', {}, Object.assign({}, v, { at: -1 }), Object.assign({}, v, { items: 'x' }),
    Object.assign({}, v, { items: [] }), Object.assign({}, v, { items: [{ to: AT, left: 5, since: AT }] }),
    Object.assign({}, v, { items: [{ to: null, left: null, since: AT }] }),
    Object.assign({}, v, { items: [{ to: AT, since: 0 }] })]) {
    assert.equal(reads.valueOf(bad, c), null, JSON.stringify(bad));
  }
});

test('a value kept holds only the card\'s readings, and no end before its time', () => {
  const c = countdown('calendar');
  const stored = JSON.parse('{"source":"k","at":' + AT + ',"items":[{"id":"a","to":' + (AT + HOUR) + ',"end":' + AT
    + ',"since":' + AT + ',"readings":{"__proto__":{"short":"x"},"location":{"short":"Room 4"},"name":{"short":"A"}}}]}');
  const item = reads.valueOf(stored, c).items[0];
  assert.equal(item.end, null);
  assert.deepEqual(Object.keys(item.readings), ['name']);
  assert.equal(Object.getPrototypeOf(item.readings), Object.prototype);
});

test('a card value under a name every Object has is no property: it is not asked for or kept', () => {
  const c = countdown('calendar');
  const name = c.text.values[0];
  c.text = Object.assign({}, c.text, { text: '{1} {2} {3} {4}', values: [name,
    Object.assign({}, name, { path: 'calendar/event/__proto__' }), Object.assign({}, name, { path: 'calendar/event/toString' }),
    name] });
  assert.deepEqual(reads.cardProperties(c), ['name']);
  assert.equal(plugins.propertyOf(c, c.text.values[1]), null);
  const stored = JSON.parse('{"source":"k","at":' + AT + ',"items":[{"id":"a","to":' + (AT + HOUR) + ',"since":' + AT
    + ',"readings":{"__proto__":{"short":"x"},"name":{"short":"A"}}}]}');
  const item = reads.valueOf(stored, c).items[0];
  assert.deepEqual(Object.keys(item.readings), ['name']);
  assert.equal(Object.getPrototypeOf(item.readings), Object.prototype);
  const v = hear(c, [{ id: 'a', readings: Object.assign(Object.create({ toString: { short: 'x' } }),
    { starts_at: { time: S(AT + HOUR) }, name: { short: 'A' } }) }]);
  assert.deepEqual(Object.keys(v.items[0].readings), ['name']);
});

test('All the time: every Check interval; a failed read waits longer, at most the interval', () => {
  const c = countdown('tide');
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, 0), AT + 900 * 1000);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 2 }, null, 0), AT + 900 * 1000, 'the retry, capped');
  assert.equal(reads.nextCheckAt(countdown('tide', { every: 86400 }), { at: AT, failures: 1 }, null, 0), AT + HOUR);
});

test('On a schedule: every Check interval in its hours, else the next start of its hours', () => {
  const c = countdown('swissTrains');
  const seven = new Date(2026, 10, 30, 7, 0).getTime();
  assert.equal(reads.nextCheckAt(c, { at: seven, failures: 0 }, null, 0), seven + 300 * 1000);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, 0), new Date(2026, 10, 30, 17, 0).getTime());
  const friday = new Date(2026, 11, 4, 19, 0).getTime();
  assert.equal(reads.nextCheckAt(c, { at: friday, failures: 0 }, null, 0), new Date(2026, 11, 7, 7, 0).getTime(),
    'Monday after the weekend');
  const never = countdown('swissTrains', { days: [false, false, false, false, false, false, false] });
  assert.equal(reads.nextCheckAt(never, { at: AT, failures: 0 }, null, 0), AT + reads.NOTHING_MS);
});

test('the hours: a range past midnight counts as its start\'s day; its end is found', () => {
  const c = countdown('stroyCommute', { days: [false, false, false, false, true, false, false], hours: [[1380, 60]] });
  const friday = (h, m) => new Date(2026, 11, 4, h, m).getTime();
  const saturday = (h, m) => new Date(2026, 11, 5, h, m).getTime();
  assert.equal(reads.inHours(c, friday(23, 30)), true);
  assert.equal(reads.inHours(c, saturday(0, 30)), true, 'Friday\'s range, on Saturday');
  assert.equal(reads.inHours(c, saturday(23, 30)), false, 'Saturday is not a day of it');
  assert.equal(reads.inHours(c, friday(0, 30)), false, 'Thursday is not either');
  assert.equal(reads.hoursEndAt(c, friday(23, 30)), saturday(1, 0));
  assert.equal(reads.hoursEndAt(c, saturday(0, 30)), saturday(1, 0));
  assert.equal(reads.nextInHours(c, friday(12, 0)), friday(23, 0));
});

/** The Night battery saver's hours, 00:00 to 07:00. */
const SAVER = [0, 420];
/** @param {number} d A day of December 2026. @param {number} h Its hour. @param {number} [m] Its minute. @returns {number} The instant. */
const dec = (d, h, m) => new Date(2026, 11, d, h, m || 0).getTime();

test('On a schedule, a check the Night battery saver holds back is due at the first moment of its hours outside the saver\'s', () => {
  const due = (c, at, value, sleep) => reads.nextCheckAt(c, { at: at, failures: 0 }, value, 0, sleep);
  // 05:00 to 06:00 and 18:00 to 19:00 every 15 min: the next check, 05:00, is in the saver's hours.
  const twice = countdown('swissTrains', { every: 900, days: EVERY_DAY, hours: [[300, 360], [1080, 1140]] });
  assert.equal(due(twice, dec(1, 18, 45), null, null), dec(2, 5), 'no saver: at 05:00');
  assert.equal(due(twice, dec(1, 18, 45), null, SAVER), dec(2, 18), 'at 18:00, never at 07:00 outside its hours');
  // 06:00 to 08:00: from the saver's end, in its hours.
  const cut = countdown('swissTrains', { every: 900, days: EVERY_DAY, hours: [[360, 480]] });
  assert.equal(due(cut, dec(1, 7, 45), null, SAVER), dec(2, 7));
  // 22:00 to 02:00 and a saver from 23:00: the rest of the range is in it, so the next range's start.
  const late = countdown('swissTrains', { every: 900, days: EVERY_DAY, hours: [[1320, 120]] });
  assert.equal(due(late, dec(1, 22, 45), null, [1380, 420]), dec(2, 22));
  // The working week: from Friday's last, Monday's first outside the saver's hours.
  const weekdays = countdown('swissTrains', { every: 900, hours: [[300, 360], [1080, 1140]] });
  assert.equal(due(weekdays, dec(4, 18, 45), null, SAVER), dec(7, 18));
  // Where the countdown shows then, the saver lets the check through: it stays.
  const train = hear(twice, [{ id: 't', readings: { departs_at: { time: S(dec(2, 5, 20)) } } }], { at: dec(1, 18, 45) });
  assert.equal(due(twice, dec(1, 18, 45), train, SAVER), dec(2, 5), 'the train shows from 04:50');
  // All of its hours in the saver's: none comes in the week, so NOTHING_MS later, as with no day picked.
  const early = countdown('swissTrains', { every: 900, days: EVERY_DAY, hours: [[300, 360]] });
  assert.equal(reads.nextAwakeInHours(early, dec(1, 19), SAVER), null);
  assert.equal(due(early, dec(1, 19), null, SAVER), dec(1, 19) + reads.NOTHING_MS);
});

test('On a schedule, a check the Night battery saver holds back is due where the countdown shows in its hours, if that comes first', () => {
  const due = (c, at, value, sleep) => reads.nextCheckAt(c, { at: at, failures: 0 }, value, 0, sleep);
  // Tide, 06:00 to 09:00 every 15 min: high water at 07:20 shows from 06:20, in the saver's hours.
  const tide = countdown('tide', { check: 'schedule', every: 900, days: EVERY_DAY, hours: [[360, 540]] });
  const high = (h, m) => hear(tide, [{ id: 'h', readings: { next_high: { time: S(dec(2, h, m)) } } }], { at: dec(1, 8, 45) });
  assert.equal(due(tide, dec(1, 8, 45), high(7, 20), SAVER), dec(2, 6, 20), 'as it shows, not at 07:00');
  assert.equal(due(tide, dec(1, 8, 45), high(8, 30), SAVER), dec(2, 7), 'it shows from 07:30: the saver\'s end comes first');
  // Flights, 05:00 to 10:00 and the saver from 22:00: Thursday's last check kept Friday's 08:30 flight.
  const flights = countdown('flights', { check: 'schedule', every: 900, days: EVERY_DAY, hours: [[300, 600]] });
  const friday = hear(flights, [{ id: 'f', readings: { departs_at: { time: S(dec(4, 8, 30)) } } }], { at: dec(3, 9, 45) });
  assert.equal(due(flights, dec(3, 9, 45), friday, [1320, 420]), dec(4, 5, 30), 'as it shows, from 05:30');
  // All of its hours in the saver's: checked while it shows, then NOTHING_MS after the last check.
  const early = countdown('swissTrains', { every: 900, days: EVERY_DAY, hours: [[300, 360]] });
  const train = hear(early, [{ id: 't', readings: { departs_at: { time: S(dec(2, 5, 40)) } } }], { at: dec(1, 19) });
  assert.equal(due(early, dec(1, 19), train, SAVER), dec(2, 5, 10), 'the train shows from 05:10');
  assert.equal(due(early, dec(2, 5, 10), train, SAVER), dec(2, 5, 25), 'every 15 min while it shows');
  assert.equal(due(early, dec(2, 5, 25), train, SAVER), dec(2, 5, 25) + reads.NOTHING_MS, 'gone at 05:40');
});

test('On a schedule, a check that a gap left due is planned again from the look that asks', () => {
  // 05:00 to 06:00 and 18:00 to 19:00, the last check Tuesday 18:45.
  const twice = countdown('swissTrains', { every: 900, days: EVERY_DAY, hours: [[300, 360], [1080, 1140]] });
  const due = (c, value, at) => reads.nextCheckAt(c, { at: dec(1, 18, 45), failures: 0 }, value, 0, SAVER, at);
  assert.equal(due(twice, null), dec(2, 18), 'no look: from the last check alone');
  assert.equal(due(twice, null, dec(1, 18, 50)), dec(2, 18), 'a look before it is due changes nothing');
  // The phone side starts again on Thursday at 03:00.
  assert.equal(due(twice, null, dec(3, 3)), dec(3, 18), 'its hours outside the saver\'s, not the saver\'s end');
  const train = hear(twice, [{ id: 't', readings: { departs_at: { time: S(dec(3, 5, 40)) } } }], { at: dec(1, 18, 45) });
  assert.equal(due(twice, train, dec(3, 3)), dec(3, 5, 10), 'or where it shows in them');
  assert.equal(due(twice, null, dec(3, 18, 30)), dec(3, 18, 30), 'a look in its hours: at once');
  // Without the saver too: a look outside its hours waits for them.
  assert.equal(reads.nextCheckAt(twice, { at: dec(1, 18, 45), failures: 0 }, null, 0, null, dec(3, 8)), dec(3, 18));
  // The other Check whens go by the last check alone.
  assert.equal(reads.nextCheckAt(countdown('flights'), { at: dec(1, 18, 45), failures: 0 }, null, 0, SAVER, dec(3, 3)),
    dec(1, 18, 45) + reads.NOTHING_MS);
});

test('On a schedule, the phone checks only in its hours, never in the Night battery saver\'s unless it shows then', () => {
  [[[[300, 360], [1080, 1140]], SAVER], [[[360, 480]], SAVER], [[[1320, 120]], [1380, 420]], [[[1200, 600]], SAVER],
    [[[420, 510], [1020, 1110]], [1320, 480]]].forEach(([hours, sleep]) => {
    const c = countdown('swissTrains', { every: 900, hours: hours });
    const made = phoneChecks(c, null, sleep, AT, AT + 7 * 24 * HOUR).slice(1);
    assert.ok(made.length > 0, JSON.stringify(hours));
    made.forEach((at) => {
      const d = new Date(at);
      const m = d.getHours() * 60 + d.getMinutes();
      assert.ok(reads.inHours(c, at), JSON.stringify(hours) + ': ' + d.toString() + ' is in its hours');
      assert.ok(sleep[0] < sleep[1] ? m < sleep[0] || m >= sleep[1] : m < sleep[0] && m >= sleep[1],
        JSON.stringify(sleep) + ': ' + d.toString() + ' is out of the saver\'s');
    });
  });
});

test('a timer checks by itself: at its kind\'s interval while one runs, else at a start and every 15 minutes', () => {
  const c = countdown('timer');
  const running = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + HOUR) } } }]);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, running, AT - HOUR), AT + 30 * 1000, 'Timer: every 30 s');
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, AT - HOUR), AT + reads.IDLE_MS);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, AT + MIN), AT + MIN, 'a start after the read');
  const pomodoro = countdown('pomodoro');
  const focus = hear(pomodoro, [{ id: 'p', readings: { paused: { state: false }, ends_at: { time: S(AT + HOUR) } } }]);
  assert.equal(reads.nextCheckAt(pomodoro, { at: AT, failures: 0 }, focus, AT - HOUR), AT + 60 * 1000,
    'Pomodoro: every 60 s');
  assert.equal(reads.nextCheckAt(pomodoro, { at: AT, failures: 0 }, null, AT - HOUR), AT + reads.IDLE_MS);
});

test('a timer stored with another Check when still checks Automatic: a kind without Updates has no row for it', () => {
  const stored = {};
  stored[settingsLib.keyOf('timer')] = settingsLib.formatFields(countdown('timer', { check: 'always', every: 600 }));
  const c = settingsLib.countdownOf(stored, 'timer');
  const running = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + HOUR) } } }]);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, running, AT - HOUR), AT + 30 * 1000, 'while one runs');
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, AT - HOUR), AT + reads.IDLE_MS, 'while none runs');
});

test('Automatic for the others: a quarter of the time left, the interval while shown, the time passing', () => {
  const c = countdown('flights');
  const at = (departs) => hear(c, [{ id: 'f', readings: { departs_at: { time: S(departs) } } }]);
  const record = { at: AT, failures: 0 };
  assert.equal(reads.nextCheckAt(c, record, null, 0), AT + reads.NOTHING_MS, 'nothing coming: twice a day');
  assert.equal(reads.nextCheckAt(c, record, at(AT + 8 * HOUR), 0), AT + 2 * HOUR, 'a quarter of the 8 h left');
  assert.equal(reads.nextCheckAt(c, record, at(AT + 48 * HOUR), 0), AT + reads.MOST_MS, 'at most 6 h');
  assert.equal(reads.nextCheckAt(c, record, at(AT + 3 * HOUR + 40 * MIN), 0), AT + 55 * MIN,
    'a quarter of the 3 h 40 min left, not of the 40 min until it shows');
  assert.equal(reads.nextCheckAt(c, record, at(AT + 2 * HOUR), 0), AT + 15 * MIN, 'while it shows');
  assert.equal(reads.nextCheckAt(c, record, at(AT + 10 * MIN), 0), AT + 11 * MIN, 'a minute after it passes');
  assert.equal(reads.nextCheckAt(c, record, at(AT + 2 * MIN), 0), AT + 5 * MIN, 'never faster than the plugin');
  const soon = countdown('flights', { lead: 30 });
  const near = hear(soon, [{ id: 'f', readings: { departs_at: { time: S(AT + 40 * MIN) } } }]);
  assert.equal(reads.nextCheckAt(soon, record, near, 0), AT + 15 * MIN,
    'never closer before it shows than while it shows');
});

test('Automatic\'s checks before a flight never bunch: none closer than 15 min in the 3 h before it shows', () => {
  const c = countdown('flights');
  const departs = AT + 24 * HOUR;
  const v = hear(c, [{ id: 'f', readings: { departs_at: { time: S(departs) } } }]);
  const from = departs - 3 * HOUR;
  let last = AT;
  while (last < from) {
    const next = reads.nextCheckAt(c, { at: last, failures: 0 }, v, 0);
    assert.ok(next - last >= 15 * MIN, 'a wait of ' + (next - last) / MIN + ' min');
    last = next;
  }
});

test('Automatic for an event that is on: a minute after its end, for the next', () => {
  // The Calendar is pushed and never checks: its events, checked Automatic here, stand in for those
  // of a kind with an end that does.
  const c = countdown('calendar', { check: 'auto', every: 900 });
  const v = hear(c, [event('on', 'Event on', AT - HOUR, AT + 10 * MIN)]);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, v, 0), AT + 11 * MIN);
});

test('the Night battery saver\'s hours: a check goes ahead while it shows, and a timer\'s first after a start', () => {
  const c = countdown('flights');
  const v = hear(c, [{ id: 'f', readings: { departs_at: { time: S(AT + 2 * HOUR) } } }]);
  assert.equal(reads.readsInSleep(c, { at: AT }, v, AT, 0), true);
  assert.equal(reads.readsInSleep(c, { at: AT }, v, AT - 2 * HOUR, 0), false, 'before it shows');
  assert.equal(reads.readsInSleep(c, { at: AT }, null, AT, 0), false);
  const timer = countdown('timer');
  assert.equal(reads.readsInSleep(timer, { at: AT }, null, AT + MIN, AT + MIN / 2), true);
  assert.equal(reads.readsInSleep(timer, { at: AT }, null, AT + MIN, AT - MIN), false);
  assert.equal(reads.readsInSleep(timer, null, null, AT, AT), true);
});

test('shows in the hours only for a kind that shows so', () => {
  const trains = countdown('swissTrains');
  const nine = AT;
  const v = hear(trains, [{ id: 't', readings: { departs_at: { time: S(nine + 10 * MIN) } } }]);
  assert.equal(reads.showsAt(trains, v, nine), false, '9:00 is outside its hours');
  const seven = new Date(2026, 10, 30, 7, 50).getTime();
  const w = hear(trains, [{ id: 't', readings: { departs_at: { time: S(seven + 10 * MIN) } } }], { at: seven });
  assert.equal(reads.showsAt(trains, w, seven), true);
  assert.equal(catalog.lineById('top').id, 'top');
  assert.ok(slots.piecesOf('{1}').length === 1);
});
