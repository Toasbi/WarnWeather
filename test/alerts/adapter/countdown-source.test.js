'use strict';
// The countdown alerts' plugins, read (countdown-source.js, docs/adr/0010): which countdowns read,
// what is kept of an answer, what the watch is sent, the timer's own checks, and the Pebble app's
// Calendar, which pushes its changes once the Pebble app says the permission is granted. When a
// check is due is countdown-reads.test.js'; what an entry holds, countdown-entries.test.js'; how a
// read runs, plugin-read-schedule.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');
// countdown-host.js mocks localStorage before it loads the source, so it comes first.
const {
  storage, MIN, HOUR, NOON, CALENDAR, at, text, answer, calendar, captureLog, boot
} = require('../../helpers/countdown-host.js');
const { fakePebble, permissionQueries } = require('../../helpers/plugin-host.js');
const { EVERY_DAY } = require('../../helpers/countdown-fixtures.js');

const countdownSource = require('../../../src/pkjs/alerts/adapter/countdown-source.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settingsLib = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const KEYS = require('../../../src/pkjs/settings/domain/storage-keys.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');

// Every line logged, kept for the test that no answer is.
const logged = captureLog(test);

const FLIGHTS = plugins.kindOf('flights').plugin;
const TIMER = plugins.kindOf('timer').plugin;

/** @param {number} departs Its take-off. @returns {Object} A flight's answer. */
function flight(departs) {
  return answer(FLIGHTS, [{ id: 'LX318', properties: { departs_at: at(departs), status: text('On time'),
    name: text('LX318 to London') } }]);
}

/** @param {string} state Its state. @param {number} [deadline] Its end. @returns {Object} A timer's answer. */
function timer(state, deadline) {
  return answer(TIMER, [{ id: 't1', properties: Object.assign({ state: text(state) },
    deadline ? { deadline: at(deadline) } : { duration: { numericValue: { value: 300 } } }) }]);
}

/** @param {Object} h A handle. @param {string} plugin A plugin. @returns {Array<Object>} Its subscriptions. */
function subsOf(h, plugin) {
  return h.pebble.subs.filter((sub) => sub.request.plugin === plugin);
}

/** @param {string} id A kind. @returns {Object} Settings that keep that countdown alone. */
function only(id) {
  return { countdownList: id };
}

test('a watch that shows no countdowns, or a Pebble app without plugins, reads nothing', () => {
  const basalt = boot({ watchInfo: { platform: 'basalt' } });
  assert.equal(basalt.pebble.subs.length, 0);
  assert.deepEqual(countdownSource.entriesNow(), []);
  const old = boot({ pebble: {} });
  assert.equal(old.changes, 0);
  assert.deepEqual(countdownSource.entriesNow(), []);
  const h = boot({ settings: only('flights') });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  boot({ settings: only('flights'), pebble: {}, keepStorage: true, clock: NOON + MIN });
  assert.deepEqual(countdownSource.entriesNow(), [], 'nor sends what storage keeps');
});

test('at the first start: the starting countdowns read their plugins, the Calendar subscribed', () => {
  const h = boot();
  const read = h.pebble.subs.map((sub) => sub.request.plugin).sort();
  const starting = plugins.startingIds().map((id) => plugins.kindOf(id).plugin).sort();
  assert.deepEqual(read, starting);
  assert.deepEqual(subsOf(h, CALENDAR)[0].request.properties, ['starts_at', 'ends_at', 'all_day', 'name']);
  assert.equal(subsOf(h, CALENDAR)[0].request.limit, 8);
});

test('at the first start: each countdown on the list reads its plugin once', () => {
  const ids = plugins.KINDS.map((kind) => kind.id);
  const h = boot({ settings: { countdownList: ids.join('~') } });
  const read = h.pebble.subs.map((sub) => sub.request.plugin).sort();
  assert.deepEqual(read, ids.map((id) => plugins.kindOf(id).plugin).sort());
});

test('an answer is kept, the scheduler told, and its entries are the ones the watch is sent', () => {
  const h = boot({ settings: only('flights') });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  assert.equal(h.changes, 1);
  const entries = countdownSource.entriesNow();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].until, (NOON + 2 * HOUR) / 1000);
  assert.ok(entries[0].text.indexOf('LX318') !== -1);
  assert.ok(JSON.parse(storage[KEYS.COUNTDOWN_VALUES]).flights, 'kept by the kind');
  assert.ok(JSON.parse(storage[KEYS.COUNTDOWN_READS]).flights);
});

test('a restart sends what storage keeps at once and reads only when a check is due', () => {
  const h = boot({ settings: only('flights') });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  const sent = countdownSource.entriesNow();
  const again = boot({ settings: only('flights'), keepStorage: true, clock: NOON + MIN });
  assert.equal(again.pebble.subs.length, 0, 'the next check is 15 minutes after the last');
  assert.deepEqual(countdownSource.entriesNow(), sent);
  assert.equal(again.changes, 1, 'the scheduler is told what storage kept');
  again.clock = NOON + 15 * MIN;
  countdownSource.onTick();
  assert.equal(subsOf(again, FLIGHTS).length, 1);
});

test('a start that drops a countdown no longer kept tells the scheduler, so the watch loses its entries', () => {
  const h = boot({ settings: only('flights') });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  assert.equal(countdownSource.entriesNow().length, 1, 'the watch is sent the flight');
  // An update leaves Flights off the list, as 3.5.0 did Calendar Enhanced: the watch still holds it.
  const again = boot({ settings: only('calendar'), keepStorage: true, clock: NOON + MIN });
  assert.equal(again.changes, 1, 'told, so the watch is sent the entries without the flight');
  assert.deepEqual(countdownSource.entriesNow(), []);
  assert.ok(!(storage[KEYS.COUNTDOWN_VALUES] || '').includes('LX318'), 'its value goes');
  const later = boot({ settings: only('calendar'), keepStorage: true, clock: NOON + 2 * MIN });
  assert.equal(later.changes, 0, 'nothing dropped, nothing told');
});

test('an entry that is over is not sent, while its check is under way', () => {
  const h = boot({ settings: only('flights') });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 10 * MIN));
  h.clock = NOON + 11 * MIN;
  countdownSource.onTick();
  assert.equal(subsOf(h, FLIGHTS).length, 2, 'checked a minute after its time');
  assert.deepEqual(countdownSource.entriesNow(), []);
});

test('Disabled, or no slot ticked: the countdown reads nothing and sends nothing', () => {
  const settings = only('flights');
  const h = boot({ settings: settings });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  settings[settingsLib.keyOf('flights')] = '1';
  countdownSource.refresh();
  assert.deepEqual(countdownSource.entriesNow(), []);
  h.clock = NOON + HOUR;
  countdownSource.onTick();
  assert.equal(subsOf(h, FLIGHTS).length, 1, 'no check');
  settings[settingsLib.keyOf('flights')] = '!-';
  countdownSource.refresh();
  assert.equal(subsOf(h, FLIGHTS).length, 1, 'none with no slot ticked either');
  settings[settingsLib.keyOf('flights')] = '';
  countdownSource.refresh();
  assert.equal(subsOf(h, FLIGHTS).length, 2, 'enabled again: read at once');
  const told = h.changes;
  settings[settingsLib.keyOf('flights')] = '1';
  countdownSource.refresh();
  subsOf(h, FLIGHTS)[1].push(flight(NOON + 3 * HOUR));
  assert.equal(h.changes, told, 'an answer under way when it was disabled goes nowhere');
  assert.deepEqual(countdownSource.entriesNow(), []);
});

test('the Calendar disabled: its subscription ends, and is made again once it is enabled', () => {
  const settings = only('calendar');
  const h = boot({ settings: settings });
  settings[settingsLib.keyOf('calendar')] = '1';
  countdownSource.refresh();
  assert.equal(subsOf(h, CALENDAR)[0].unsubscribed, 1);
  settings[settingsLib.keyOf('calendar')] = '';
  countdownSource.refresh();
  assert.equal(subsOf(h, CALENDAR).length, 2);
});

test('a running timer is checked every 30 seconds on the source\'s own timer; none while none runs', () => {
  const h = boot({ settings: only('timer') });
  assert.equal(h.own.length, 0, 'no timer heard yet');
  subsOf(h, TIMER)[0].push(timer('active', NOON + 10 * MIN));
  assert.deepEqual(h.own.map((t) => t.ms), [30 * 1000], 'set once the timer is heard');
  h.clock = NOON + 30 * 1000;
  h.own[0].fn();
  assert.equal(subsOf(h, TIMER).length, 2, 'checked');
  assert.equal(h.own.length, 2, 'and set again while it runs');
  subsOf(h, TIMER)[1].push(timer('active', NOON + 10 * MIN));
  assert.equal(countdownSource.entriesNow()[0].from, NOON / 1000, 'its window stays where it started');
  h.clock = NOON + 60 * 1000;
  h.own[1].fn();
  subsOf(h, TIMER)[2].push(timer('completed', NOON + 10 * MIN));
  assert.deepEqual(countdownSource.entriesNow(), []);
  const set = h.own.length;
  h.clock = NOON + 90 * 1000;
  h.own[set - 1].fn();
  assert.equal(h.own.length, set, 'none runs: no timer of its own');
  assert.equal(subsOf(h, TIMER).length, 3, 'and no check until 15 minutes on');
});

test('a timer with none running is checked at each start of the phone side', () => {
  const h = boot({ settings: only('timer') });
  subsOf(h, TIMER)[0].push(timer('completed', NOON - MIN));
  const again = boot({ settings: only('timer'), keepStorage: true, clock: NOON + 2 * MIN });
  assert.equal(subsOf(again, TIMER).length, 1);
});

test('a paused timer is sent with its time left and checked on', () => {
  const h = boot({ settings: only('timer') });
  subsOf(h, TIMER)[0].push(timer('paused'));
  const entries = countdownSource.entriesNow();
  assert.deepEqual(entries.map((e) => [e.text, e.seconds]), [['5\'', 'never']]);
  assert.equal(h.own.length, 1);
});

test('in the Night battery saver\'s hours: no check unless the countdown shows then', () => {
  const night = new Date(2026, 10, 30, 23, 0).getTime();
  const settings = Object.assign({ sleepNightEnabled: true }, only('flights'));
  const h = boot({ settings: settings, clock: night });
  assert.equal(subsOf(h, FLIGHTS).length, 0, 'nothing kept: nothing shows');
  const day = boot({ settings: only('flights'), clock: night - HOUR });
  subsOf(day, FLIGHTS)[0].push(flight(night + HOUR));
  const later = boot({ settings: settings, keepStorage: true, clock: night + 15 * MIN });
  assert.equal(subsOf(later, FLIGHTS).length, 1, 'it shows: checked');
  const far = boot({ settings: only('flights'), clock: night - HOUR });
  subsOf(far, FLIGHTS)[0].push(flight(night + 13 * HOUR));
  const quiet = boot({ settings: settings, keepStorage: true, clock: night + 6 * HOUR });
  assert.equal(subsOf(quiet, FLIGHTS).length, 0, 'it shows only after the night: not checked');
});

test('On a schedule, a check the Night battery saver holds back waits for its hours outside the saver\'s', () => {
  const SWISS = plugins.kindOf('swissTrains').plugin;
  const trains = Object.assign(settingsLib.countdownOf({}, 'swissTrains'), { every: 900,
    days: EVERY_DAY, hours: [[300, 360], [1080, 1140]] });
  const settings = Object.assign({ sleepNightEnabled: true, sleepStartHour: '0', sleepEndHour: '7',
    [settingsLib.keyOf('swissTrains')]: settingsLib.formatFields(trains) }, only('swissTrains'));
  const h = boot({ settings: settings, clock: new Date(2026, 10, 30, 18, 50).getTime() });
  subsOf(h, SWISS)[0].push(answer(SWISS, [{ id: 'IC1', properties: { departs_at: at(new Date(2026, 10, 30, 19, 20).getTime()),
    destination: text('Bern') } }]));
  [[5, 1, 'its 05:00 check, in the saver\'s hours, waits'], [7, 1, 'and not for the saver\'s end, out of its hours'],
    [18, 2, 'but for its hours outside the saver\'s']].forEach(([hour, read, why]) => {
    h.clock = new Date(2026, 11, 1, hour, 0).getTime();
    countdownSource.onTick();
    assert.equal(subsOf(h, SWISS).length, read, why);
  });
});

test('On a schedule, a phone side that starts again after a gap checks in its hours, or as the countdown shows in them', () => {
  const SWISS = plugins.kindOf('swissTrains').plugin;
  const trains = Object.assign(settingsLib.countdownOf({}, 'swissTrains'), { every: 900,
    days: EVERY_DAY, hours: [[300, 360], [1080, 1140]] });
  const settings = Object.assign({ sleepNightEnabled: true, sleepStartHour: '0', sleepEndHour: '7',
    [settingsLib.keyOf('swissTrains')]: settingsLib.formatFields(trains) }, only('swissTrains'));
  const thursday = (h, m) => new Date(2026, 11, 3, h, m || 0).getTime();
  [[new Date(2026, 11, 1, 19, 20).getTime(), [[5, 0, 0], [5, 10, 0], [7, 0, 0], [18, 0, 1]], 'its hours outside the saver\'s'],
    [thursday(5, 40), [[5, 0, 0], [5, 10, 1]], 'where it shows in them']].forEach(([departs, ticks, why]) => {
    // The last check Tuesday at 18:45; the phone side starts again on Thursday at 03:00.
    const h = boot({ settings: settings, clock: new Date(2026, 11, 1, 18, 45).getTime() });
    subsOf(h, SWISS)[0].push(answer(SWISS, [{ id: 'IC1', properties: { departs_at: at(departs), destination: text('Bern') } }]));
    const again = boot({ settings: settings, keepStorage: true, clock: thursday(3) });
    assert.equal(subsOf(again, SWISS).length, 0, why + ': no check at the start');
    ticks.forEach(([hour, minute, read]) => {
      again.clock = thursday(hour, minute);
      countdownSource.onTick();
      assert.equal(subsOf(again, SWISS).length, read, why + ' at ' + hour + ':' + minute);
    });
  });
});

test('the Calendar: one subscription while it may show; the next event shows once the first is over', () => {
  const h = boot({ settings: only('calendar') });
  const sub = subsOf(h, CALENDAR)[0];
  sub.push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 20 * MIN], ['b', 'Lunch', NOON + 60 * MIN, NOON + 70 * MIN]]));
  assert.deepEqual(countdownSource.entriesNow().map((e) => e.until), [(NOON + 10 * MIN) / 1000, (NOON + 20 * MIN) / 1000]);
  const told = h.changes;
  h.clock = NOON + 21 * MIN;
  countdownSource.onTick();
  assert.deepEqual(countdownSource.entriesNow().map((e) => e.until), [(NOON + 60 * MIN) / 1000, (NOON + 70 * MIN) / 1000]);
  assert.equal(h.changes, told + 1);
  assert.equal(h.pebble.subs.length, 1, 'no other subscription');
  assert.equal(sub.unsubscribed, 0);
});

test('the Calendar: gone, its value goes and it is subscribed again at a save; refused, it stays', () => {
  const h = boot({ settings: only('calendar') });
  const sub = subsOf(h, CALENDAR)[0];
  sub.push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 20 * MIN]]));
  sub.fail('PERMISSION_DENIED');
  assert.deepEqual(countdownSource.entriesNow(), []);
  assert.equal(sub.unsubscribed, 0, 'the Pebble app answers once the user allows it');
  sub.push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 20 * MIN]]));
  sub.fail('PLUGIN_UNAVAILABLE');
  assert.deepEqual(countdownSource.entriesNow(), []);
  assert.equal(sub.unsubscribed, 1);
  countdownSource.onTick();
  assert.equal(h.pebble.subs.length, 1, 'not at a tick');
  countdownSource.refresh();
  assert.equal(h.pebble.subs.length, 2, 'at a save');
});

test('a countdown taken out of the list stops; a save keeps in storage only those kept', () => {
  const settings = { countdownList: 'flights~timer' };
  const h = boot({ settings: settings });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  subsOf(h, TIMER)[0].push(timer('active', NOON + 10 * MIN));
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.COUNTDOWN_VALUES])).sort(), ['flights', 'timer']);
  settings.countdownList = 'flights';
  countdownSource.refresh();
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.COUNTDOWN_VALUES])), ['flights']);
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.COUNTDOWN_READS])), ['flights']);
  assert.deepEqual(countdownSource.entriesNow().map((e) => e.text.indexOf('LX318') !== -1), [true]);
  boot({ settings: { countdownList: 'timer' }, keepStorage: true, clock: NOON + MIN });
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.COUNTDOWN_VALUES] || '{}')), [], 'and so does a start');
});

test('a list and a storage that name Calendar Enhanced, out until a later release, read as if it weren\'t there', () => {
  const h = boot({ settings: only('flights') });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  // As a build that had it left them: its id in the list, its value and the record of its read.
  [KEYS.COUNTDOWN_VALUES, KEYS.COUNTDOWN_READS].forEach((key) => {
    storage[key] = JSON.stringify(Object.assign({ calendarEnhanced: JSON.parse(storage[key]).flights },
      JSON.parse(storage[key])));
  });
  const again = boot({ settings: { countdownList: 'calendarEnhanced~flights' }, keepStorage: true, clock: NOON + MIN });
  assert.equal(again.pebble.subs.length, 0, 'nothing read: the flight\'s next check is 15 minutes after the last');
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.COUNTDOWN_VALUES])), ['flights']);
  assert.deepEqual(Object.keys(JSON.parse(storage[KEYS.COUNTDOWN_READS])), ['flights']);
  assert.deepEqual(Object.keys(countdownSource.forPage()), ['flights'], 'nor does the settings page get it');
  assert.equal(countdownSource.entriesNow().length, 1, 'the flight alone');
});

test('the settings page gets each countdown\'s value last heard, by kind; none of a disabled countdown', () => {
  const settings = { countdownList: 'flights~calendar' };
  const h = boot({ settings: settings });
  assert.deepEqual(countdownSource.forPage(), {}, 'nothing heard yet');
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  subsOf(h, CALENDAR)[0].push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 20 * MIN]]));
  const values = countdownSource.forPage();
  assert.deepEqual(Object.keys(values).sort(), ['calendar', 'flights']);
  assert.deepEqual(values.flights, JSON.parse(storage[KEYS.COUNTDOWN_VALUES]).flights, 'as storage keeps it');
  assert.equal(values.flights.items[0].to, NOON + 2 * HOUR);
  assert.equal(values.flights.items[0].readings.name.short, 'LX318 to London', 'with the readings its card shows');
  assert.deepEqual(values.calendar.items.map((item) => [item.to, item.end]), [[NOON + 10 * MIN, NOON + 20 * MIN]]);
  settings[settingsLib.keyOf('flights')] = '1';
  countdownSource.refresh();
  assert.deepEqual(Object.keys(countdownSource.forPage()), ['calendar'], 'disabled: its plugin isn\'t read');
  boot({ settings: settings, keepStorage: true, watchInfo: { platform: 'basalt' } });
  assert.deepEqual(countdownSource.forPage(), {}, 'none on a watch that shows no countdowns');
});

test('nothing of a plugin\'s answer is logged', () => {
  const h = boot({ settings: { countdownList: 'flights~calendar' } });
  subsOf(h, FLIGHTS)[0].push(flight(NOON + 2 * HOUR));
  subsOf(h, CALENDAR)[0].push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 20 * MIN]]));
  assert.ok(logged.length > 0);
  for (const line of logged) {
    assert.ok(!/LX318|London|Dentist/.test(line), line);
  }
});

/**
 * Start the source in a Pebble app that says what a permission would get (permissionQueries).
 * @param {Object} [opts] boot's options.
 * @returns {Object} boot's handle, with .queries: the Pebble app's queries, as they are made.
 */
function bootAsking(opts) {
  const pebble = fakePebble();
  const queries = permissionQueries(pebble);
  const h = boot(Object.assign({ settings: only('calendar') }, opts || {}, { pebble: pebble }));
  h.queries = queries;
  return h;
}

/**
 * The settings page's read of the Calendar countdown as the settings have it (readForPage).
 * @param {Object} settings Settings.
 * @returns {Array<Array>} Its answers, as they come: [value, code] each.
 */
function pageRead(settings) {
  const answers = [];
  countdownSource.readForPage(settingsLib.countdownOf(settings, 'calendar'), (value, code) => {
    answers.push([value, code]);
  });
  return answers;
}

test('the Calendar asks the Pebble app first, and subscribes once the permission is granted', () => {
  const h = bootAsking();
  assert.deepEqual(h.queries.map((q) => q.permission), ['Calendar'], 'asked at the start');
  assert.equal(subsOf(h, CALENDAR).length, 0, 'not before the answer');
  h.queries[0].answer('granted');
  assert.equal(subsOf(h, CALENDAR).length, 1);
  assert.deepEqual(countdownSource.waitsForPage(), {});
  countdownSource.onTick();
  countdownSource.refresh();
  assert.equal(h.queries.length, 1, 'granted: not asked again');
  assert.equal(subsOf(h, CALENDAR).length, 1);
  const flights = bootAsking({ settings: only('flights') });
  assert.equal(flights.queries.length, 0, 'a source that asks for no permission: no query');
});

test('the Calendar while the Pebble app would ask: it waits, and after a read of the settings page it asks again',
  () => {
    const h = bootAsking();
    h.queries[0].answer('prompt');
    assert.equal(subsOf(h, CALENDAR).length, 0, 'no subscription: the Pebble app would ask with a notification');
    assert.deepEqual(countdownSource.waitsForPage(), { calendar: 'prompt' });
    countdownSource.onTick();
    h.clock += 60 * MIN;
    countdownSource.onTick();
    assert.equal(h.queries.length, 1, 'not at a tick');
    const answers = pageRead(h.settings);
    assert.equal(subsOf(h, CALENDAR).length, 1, 'the page\'s read, under which the Pebble app asks');
    assert.equal(h.queries.length, 1, 'while it reads');
    subsOf(h, CALENDAR)[0].push(calendar([['a', 'Dentist', NOON + 70 * MIN, NOON + 80 * MIN]]));
    assert.equal(answers[0][0].items[0].id, 'a', 'allowed: the page has its value');
    assert.equal(h.queries.length, 2, 'asked again after the read');
    h.queries[1].answer('granted');
    assert.equal(subsOf(h, CALENDAR).length, 2, 'subscribed');
    assert.deepEqual(countdownSource.waitsForPage(), {});
    const refused = bootAsking();
    refused.queries[0].answer('prompt');
    pageRead(refused.settings);
    subsOf(refused, CALENDAR)[0].fail('PERMISSION_DENIED');
    assert.equal(refused.queries.length, 2, 'asked again after a read that failed too');
    refused.queries[1].answer('denied');
    assert.deepEqual(countdownSource.waitsForPage(), { calendar: 'denied' });
    assert.equal(subsOf(refused, CALENDAR).length, 1, 'the page\'s read alone');
  });

test('the Calendar refused: it waits and drops what it heard, and asks again at a save', () => {
  const h = bootAsking();
  h.queries[0].answer('granted');
  subsOf(h, CALENDAR)[0].push(calendar([['a', 'Dentist', NOON + 10 * MIN, NOON + 20 * MIN]]));
  assert.equal(countdownSource.entriesNow().length, 2);
  const later = bootAsking({ keepStorage: true, clock: NOON + MIN });
  assert.equal(countdownSource.entriesNow().length, 2, 'what storage keeps, until the Pebble app answers');
  const told = later.changes;
  later.queries[0].answer('denied');
  assert.deepEqual(countdownSource.entriesNow(), [], 'its value dropped, as a refused one is');
  assert.equal(later.changes, told + 1, 'and the watch told');
  assert.equal(JSON.parse(storage[KEYS.COUNTDOWN_VALUES] || '{}').calendar, undefined, 'storage keeps none');
  assert.equal(subsOf(later, CALENDAR).length, 0);
  assert.deepEqual(countdownSource.waitsForPage(), { calendar: 'denied' });
  countdownSource.refresh();
  assert.equal(later.queries.length, 2, 'asked again at a save');
  later.queries[1].answer('granted');
  assert.equal(subsOf(later, CALENDAR).length, 1);
});

test('a Pebble app that can\'t say subscribes the Calendar at once, as it did before it could; so does a failed query',
  () => {
    const h = boot({ settings: only('calendar') });
    assert.equal(subsOf(h, CALENDAR).length, 1);
    assert.deepEqual(countdownSource.waitsForPage(), {});
    const failed = bootAsking();
    failed.queries[0].fail();
    assert.equal(subsOf(failed, CALENDAR).length, 1);
    assert.deepEqual(countdownSource.waitsForPage(), {});
  });

test('an answer the Calendar\'s lane no longer waits for is ignored: stopped, another read, or asked again since',
  () => {
    const settings = only('calendar');
    const h = bootAsking({ settings: settings });
    settings[settingsLib.keyOf('calendar')] = '1';
    countdownSource.refresh();
    h.queries[0].answer('granted');
    assert.equal(subsOf(h, CALENDAR).length, 0, 'disabled before the answer');
    const again = bootAsking();
    countdownSource.refresh();
    assert.equal(again.queries.length, 2, 'asked again at a save while its first query is out');
    again.queries[0].answer('granted');
    assert.equal(subsOf(again, CALENDAR).length, 0, 'an older query\'s answer');
    again.queries[1].answer('prompt');
    assert.deepEqual(countdownSource.waitsForPage(), { calendar: 'prompt' });
    const other = bootAsking();
    const keys = catalog.pluginValueKeys(settingsLib.keyOf('calendar'));
    const alone = settingsLib.storedPreset(plugins.kindOf('calendar'), 2);
    other.settings[keys.text] = alone.text;
    other.settings[keys.values] = alone.values;
    countdownSource.onTick();
    other.queries[0].answer('granted');
    assert.equal(subsOf(other, CALENDAR).length, 0, 'an answer for what the lane read before its card changed');
  });
