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

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
/** Monday 30 November 2026, 9:00 on the phone's calendar. */
const AT = new Date(2026, 10, 30, 9, 0).getTime();
const S = (ms) => ms / 1000;

/**
 * @param {string} id A kind's id. @param {Object} [over] Fields to change.
 * @returns {Object} The countdown with its defaults, changed so.
 */
function countdown(id, over) {
  return Object.assign(settingsLib.countdownOf({}, id), over);
}

/**
 * @param {Object} c A countdown. @param {Array<Object>} instances The answer's entries.
 * @param {Object} [opts] {at, before, validUntil}.
 * @returns {?Object} What it keeps of them.
 */
function hear(c, instances, opts) {
  const o = Object.assign({ at: AT, before: null, validUntil: null }, opts);
  return reads.heard(c, reads.requestOf(c, []), instances, o.at, o.validUntil, o.before);
}

/**
 * @param {string} id An entry's id. @param {number} start Its start. @param {number} end Its end.
 * @param {Object} [more] More readings.
 * @returns {Object} A calendar event, as the adapter hands it over.
 */
function event(id, start, end, more) {
  return { id: id, readings: Object.assign({ starts_at: { time: S(start) }, ends_at: { time: S(end) },
    name: { short: 'Event ' + id }, all_day: { state: false } }, more) };
}

test('a read asks for the time counted to, the end, the rules\' and the pause\'s properties, and the card\'s', () => {
  assert.deepEqual(reads.requestOf(countdown('calendarEnhanced'), ['Calendar']), {
    category: 'calendar', item: 'event', properties: ['starts_at', 'ends_at', 'all_day', 'name'],
    plugin: plugins.kindOf('calendarEnhanced').plugin, limit: reads.MAX_INSTANCES, permissions: ['Calendar']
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
  const v = hear(countdown('calendarEnhanced'), [
    event('c', AT + 3 * HOUR, AT + 4 * HOUR), event('a', AT + HOUR, AT + 2 * HOUR), event('b', AT + 2 * HOUR, AT + 3 * HOUR)]);
  assert.deepEqual(v.items.map((item) => item.id), ['a', 'b']);
  assert.equal(v.source, 'calendarEnhanced/event/starts_at,ends_at,all_day,name');
  const a = v.items[0];
  assert.deepEqual([a.to, a.end, a.left, a.since], [AT + HOUR, AT + 2 * HOUR, null, AT]);
  assert.deepEqual(Object.keys(a.readings).sort(), ['name', 'starts_at'], 'only the card\'s');
  assert.equal(a.readings.name.short, 'Event a');
});

test('an all-day event, one that is over and one without a start do not count', () => {
  const v = hear(countdown('calendarEnhanced'), [
    event('day', AT + HOUR, AT + 25 * HOUR, { all_day: { state: true } }),
    event('over', AT - 2 * HOUR, AT - HOUR),
    { id: 'nostart', readings: { name: { short: 'x' } } },
    event('on', AT - HOUR, AT + HOUR)]);
  assert.deepEqual(v.items.map((item) => item.id), ['on'], 'an event that is on counts, While it\'s on');
  assert.equal(hear(countdown('calendarEnhanced', { whileOn: 'hide' }), [event('on', AT - HOUR, AT + HOUR)]), null,
    'with Hide it is over at its start');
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
  const c = countdown('calendarEnhanced');
  const v = hear(c, [event('a', AT + HOUR, AT + 2 * HOUR)], { validUntil: AT + 5 * MIN });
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
  const c = countdown('calendarEnhanced');
  const stored = JSON.parse('{"source":"k","at":' + AT + ',"items":[{"id":"a","to":' + (AT + HOUR) + ',"end":' + AT
    + ',"since":' + AT + ',"readings":{"__proto__":{"short":"x"},"location":{"short":"Room 4"},"name":{"short":"A"}}}]}');
  const item = reads.valueOf(stored, c).items[0];
  assert.equal(item.end, null);
  assert.deepEqual(Object.keys(item.readings), ['name']);
  assert.equal(Object.getPrototypeOf(item.readings), Object.prototype);
});

test('a card value under a name every Object has is no property: it is not asked for or kept', () => {
  const c = countdown('calendarEnhanced');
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

test('Automatic for a timer: every Interval while active while one runs, else at a start and every 15 minutes', () => {
  const c = countdown('timer');
  const running = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + HOUR) } } }]);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, running, AT - HOUR), AT + 30 * 1000);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, AT - HOUR), AT + reads.IDLE_MS);
  assert.equal(reads.nextCheckAt(c, { at: AT, failures: 0 }, null, AT + MIN), AT + MIN, 'a start after the read');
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
  const c = countdown('calendarEnhanced');
  const v = hear(c, [event('on', AT - HOUR, AT + 10 * MIN)]);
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
