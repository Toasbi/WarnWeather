'use strict';
// The Next event slot (next-event.js): the Pebble app's own Calendar's events, which the slot reads
// whole and picks its event among at each bake, by its rows: Time window, While it's on, Calendars
// and All-day events, one setting for every Next event slot. What it draws (drawn) as the watch
// writes it (plugin-value-text.js bakeSlot, expandMarks), and the event its Show chips show.
const test = require('node:test');
const assert = require('node:assert/strict');
const nextEvent = require('../../../src/pkjs/status-bars/domain/next-event.js');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { reading } = require('../../helpers/plugin-host.js');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/**
 * @param {number} h The hour. @param {number} [m] The minute. @param {number} [day] The day of
 *   December 2026.
 * @returns {number} That moment on the phone's calendar, in epoch ms.
 */
const at = (h, m = 0, day = 5) => new Date(2026, 11, day, h, m).getTime();
/** Midday on Saturday 5 December 2026. */
const NOW = at(12);
const SLOT = 'statusTopMid';

/**
 * One of the Calendar's events, as the slot keeps it (plugin-value-reads.js keptList).
 * @param {string} name Its name. @param {number} start When it starts.
 * @param {Object} [more] {end, allDay, calendar, id}.
 * @returns {{id: string, values: Object}} The entry.
 */
function event(name, start, more = {}) {
  const values = { name: reading({ short: name }), starts_at: reading({ short: 'x', time: start }),
    all_day: reading({ state: Boolean(more.allDay) }), calendar: reading({ short: more.calendar || 'Home' }) };
  if (more.end) { values.ends_at = reading({ short: 'y', time: more.end }); }
  return { id: more.id || name, values };
}

/** @param {...Object} events Events (event). @returns {{list: Object[]}} The list source's reading. */
const listOf = (...events) => ({ list: events });

/**
 * @param {Object} [rows] The Next event's settings, by their rows (next-event.js KEYS).
 * @returns {Object} Settings.
 */
function rows(rowsSet = {}) {
  const out = {};
  Object.keys(rowsSet).forEach((part) => { out[nextEvent.KEYS[part]] = rowsSet[part]; });
  return out;
}

/**
 * @param {Array<Object>} events Events (event). @param {Object} [rowsSet] The rows.
 * @param {number} [now] Now.
 * @returns {?string} The name of the event the slot shows, with its part ('Dentist before'); null for none.
 */
function picked(events, rowsSet, now = NOW) {
  const got = nextEvent.pick(nextEvent.eventsOf(events), nextEvent.prefsOf(rows(rowsSet)), now);
  return got ? got.event.name + ' ' + got.part : null;
}

/**
 * What the watch shows of a Next event slot at an instant: its text as baked, its marks written out.
 * @param {Object} slot The slot (app-slots.js slotOf). @param {?Object} read The list's reading.
 * @param {Object} [settings] Settings. @param {number} [now] Now.
 * @returns {string} The slot's text on the watch.
 */
function onWatch(slot, read, settings = {}, now = NOW) {
  const drawn = appSlots.drawnOf(slot, [read], settings, now);
  return pluginText.expandMarks(pluginText.bakeSlot(drawn.slot, drawn.readings, catalog.CAPS.MID_TEXT_MAX,
    settings, now).text, now);
}

/** The slot as it starts: the next event's name and the time until it starts, with the Calendar icon. */
const START = appSlots.slotOf({ [SLOT]: 'nextEvent' }, SLOT);

test('the rows: each its start where none is set; a choice it does not know reads as the start', () => {
  assert.deepEqual(nextEvent.prefsOf({}), { window: 'today', whileOn: 'left', calendars: '', allDay: 'skip' },
    'Today, Time left, All, Skip');
  assert.deepEqual(nextEvent.prefsOf(null), nextEvent.prefsOf({}));
  assert.deepEqual(nextEvent.prefsOf(rows({ window: '60', whileOn: 'next', calendars: 'Work', allDay: 'show' })),
    { window: '60', whileOn: 'next', calendars: 'Work', allDay: 'show' });
  assert.deepEqual(nextEvent.prefsOf(rows({ window: '45', whileOn: 'hide', calendars: 3, allDay: 'yes' })),
    nextEvent.DEFAULTS);
  assert.deepEqual(nextEvent.WINDOWS, ['30', '60', '120', '180', '360', '720', 'today', '1440', '2880', '10080', 'any'],
    'the canvas\'s eleven, in their order');
});

test('the events: those with a start, in the list\'s order, 30 at most, each with an end only after its start', () => {
  const events = nextEvent.eventsOf([
    event('Standup', at(13), { end: at(13, 15), calendar: 'Work' }),
    { id: 'none', values: { name: reading({ short: 'No start' }) } },
    event('Backwards', at(14), { end: at(13) }),
    event('Holiday', Date.UTC(2026, 11, 5), { allDay: true }),
    null, 'junk']);
  assert.deepEqual(events.map((e) => [e.name, e.start, e.end, e.allDay, e.calendar]), [
    ['Standup', at(13), at(13, 15), false, 'Work'],
    ['Backwards', at(14), null, false, 'Home'],
    ['Holiday', Date.UTC(2026, 11, 5), null, true, 'Home']]);
  const span = { id: 's', values: { name: reading({ short: 'Span' }),
    starts_at: Object.assign(reading({ time: at(15) }), { endTime: at(16) }) } };
  assert.equal(nextEvent.eventsOf([span])[0].end, at(16), 'an end kept with the start, as a value keeps it');
  const many = Array.from({ length: 35 }, (_, i) => event('E' + i, at(13, i)));
  assert.equal(pluginValues.LIST_MOST, 30, 'as many as the slot asks the Calendar for');
  assert.equal(nextEvent.eventsOf(many).length, 30);
  assert.deepEqual(nextEvent.eventsOf(undefined), []);
});

test('Time window: an event shows from its window\'s start until it starts; before then the slot is empty', () => {
  const soon = event('Dentist', NOW + 25 * MIN, { end: NOW + 55 * MIN });
  const later = event('Lunch', NOW + 31 * MIN);
  assert.equal(picked([soon], { window: '30' }), 'Dentist before');
  assert.equal(picked([later], { window: '30' }), null, 'starts after its 30 minutes: none');
  assert.equal(picked([later], { window: '30' }, NOW + MIN), 'Lunch before', 'a minute on, its window opens');
  assert.equal(picked([later], { window: '60' }), 'Lunch before');
  assert.equal(picked([event('Late', at(23, 59))], {}), 'Late before', 'Today: until midnight');
  const tomorrow = event('Early', at(0, 30, 6));
  assert.equal(picked([tomorrow], {}), null, 'Today: not after midnight');
  assert.equal(picked([tomorrow], {}, at(0, 0, 6)), 'Early before', 'from midnight, its day');
  assert.equal(picked([tomorrow], { window: '720' }), null, '12 hours: 12 hours 30 minutes off');
  assert.equal(picked([tomorrow], { window: '1440' }), 'Early before', '24 hours');
  assert.equal(picked([event('Trip', NOW + 6 * DAY)], { window: '10080' }), 'Trip before', '1 week');
  assert.equal(picked([event('Trip', NOW + 8 * DAY)], { window: '10080' }), null);
  assert.equal(picked([event('Trip', NOW + 80 * DAY)], { window: 'any' }), 'Trip before', 'Any time');
  assert.equal(picked([], {}), null);
  assert.equal(picked([event('Past', NOW - HOUR)], { window: 'any' }), null, 'an event without an end, an hour on');
});

test('While it\'s on: Time left and End time show the event while it\'s on, Next event the one after it', () => {
  const on = event('Dentist', NOW - 18 * MIN, { end: NOW + 12 * MIN });
  const next = event('Lunch', NOW + 2 * HOUR, { end: NOW + 3 * HOUR });
  assert.equal(picked([on, next], {}), 'Dentist on');
  assert.equal(picked([on, next], { whileOn: 'end' }), 'Dentist on');
  assert.equal(picked([on, next], { whileOn: 'next' }), 'Lunch before', 'the one after it');
  assert.equal(picked([on, next], { whileOn: 'next', window: '60' }), null, 'and only in its window');
  assert.equal(picked([on, next], {}, NOW + 12 * MIN), 'Lunch before', 'at its end, the next');
  const lone = event('Call', NOW);
  assert.equal(picked([lone], {}), 'Call on', 'without an end: its first minute');
  assert.equal(picked([lone], {}, NOW + MIN), null);
});

test('All-day events: Skip leaves them out; Show fills the slot with one on its day while no other event is in the window', () => {
  // Android sends an all-day event at midnight UTC of its date; iOS at the phone's midnight.
  const android = event('Holiday', Date.UTC(2026, 11, 5), { allDay: true, end: Date.UTC(2026, 11, 6) });
  const ios = event('Holiday', at(0), { allDay: true, end: at(0, 0, 6) });
  const trip = event('Trip', Date.UTC(2026, 11, 3), { allDay: true, end: Date.UTC(2026, 11, 8) });
  const lunch = event('Lunch', NOW + HOUR);
  assert.equal(picked([android], {}), null, 'Skip');
  assert.equal(picked([android], { allDay: 'show' }), 'Holiday allDay');
  assert.equal(picked([ios], { allDay: 'show' }), 'Holiday allDay');
  assert.equal(picked([trip], { allDay: 'show' }), 'Trip allDay', 'one of its days');
  assert.equal(picked([trip], { allDay: 'show' }, at(9, 0, 8)), null, 'its end\'s day is not one of them');
  assert.equal(picked([android], { allDay: 'show' }, at(0, 0, 6)), null, 'the day after');
  assert.equal(picked([event('Tomorrow', Date.UTC(2026, 11, 6), { allDay: true })], { allDay: 'show', window: 'any' }),
    null, 'nor before its day, whatever the window');
  assert.equal(picked([android, lunch], { allDay: 'show' }), 'Lunch before', 'an event in the window comes first');
  assert.equal(picked([android, lunch], { allDay: 'show', window: '30' }), 'Holiday allDay', 'and only in it');
});

test('Calendars: only the events of the calendar it names; the calendars listed each once, in their order', () => {
  const home = event('Dentist', NOW + HOUR, { calendar: 'Home' });
  const work = event('Review', NOW + 2 * HOUR, { calendar: 'Work' });
  assert.equal(picked([home, work], {}), 'Dentist before', 'All');
  assert.equal(picked([home, work], { calendars: 'Work' }), 'Review before');
  assert.equal(picked([home, work], { calendars: 'Gone' }), null, 'a calendar no event comes from: none');
  assert.deepEqual(nextEvent.calendarsOf(listOf(home, work, event('Gym', NOW + 3 * HOUR, { calendar: 'Home' }))),
    ['Home', 'Work']);
  assert.deepEqual(nextEvent.calendarsOf(null), []);
  const shifts = Array.from({ length: 12 }, (_, i) => event('Shift ' + i, NOW + (i + 1) * 10 * MIN, { calendar: 'Work' }));
  const gym = event('Gym', NOW + 3 * HOUR, { calendar: 'Home' });
  assert.equal(picked(shifts.concat([gym]), { calendars: 'Home' }), 'Gym before',
    'Home\'s next event, after 12 of Work\'s');
  assert.deepEqual(nextEvent.calendarsOf(listOf(...shifts, gym)), ['Work', 'Home'], 'listed too');
});

test('the slot as the watch writes it: the event before it starts, its While it\'s on while it\'s on, an all-day event\'s name, else nothing', () => {
  assert.deepEqual([START.text, START.look, START.icon], ['{1} {2}', 'both', 'calendar'],
    'its start: the name and the time until it starts, with the Calendar icon');
  const dentist = event('Dentist', NOW + 30 * MIN, { end: NOW + HOUR });
  assert.equal(onWatch(START, listOf(dentist)), 'Dentist 30\'');
  assert.equal(onWatch(START, listOf(dentist), {}, NOW + 30 * MIN), 'Dentist 30\' left', 'on: the time left to its end');
  assert.equal(onWatch(START, listOf(dentist), rows({ whileOn: 'end' }), NOW + 30 * MIN), 'Dentist to 13:00');
  const left = appSlots.slotOf({ [SLOT]: 'nextEvent', [catalog.pluginValueKeys(SLOT).text]: '{1}',
    [catalog.pluginValueKeys(SLOT).values]: nextEvent.CALENDAR + '!calendar/event/starts_at!1!until' }, SLOT);
  assert.equal(onWatch(left, listOf(dentist), {}, NOW + 30 * MIN), '30\' left', 'no name in the slot: none in it');
  assert.equal(onWatch(left, listOf(dentist), rows({ whileOn: 'end' }), NOW + 30 * MIN), 'to 13:00');
  const holiday = event('Holiday', Date.UTC(2026, 11, 5), { allDay: true });
  assert.equal(onWatch(START, listOf(holiday), rows({ allDay: 'show' })), 'Holiday', 'its name alone');
  const none = appSlots.drawnOf(START, [listOf(holiday)], {}, NOW);
  assert.equal(pluginText.bakeSlot(none.slot, none.readings, catalog.CAPS.MID_TEXT_MAX, {}, NOW).text, '',
    'no event to show: an empty slot');
  assert.equal(none.slot.look, 'text', 'and no icon');
  assert.equal(onWatch(START, null), '--', 'the Calendar not read: as a slot none of whose values is read');
  const long = event('Quarterly planning meeting', NOW + 30 * MIN);
  const text = onWatch(START, listOf(long));
  assert.ok(/ 30'$/.test(text) && text.length <= catalog.CAPS.MID_TEXT_MAX, 'a long name is cut, the time whole: ' + text);
});

test('a slot of its own words, moved from a Plugin value slot, keeps them while its event is on and for an all-day event', () => {
  const keys = catalog.pluginValueKeys(SLOT);
  const own = appSlots.slotOf({ [SLOT]: 'nextEvent', [keys.text]: 'Next: {1}',
    [keys.values]: nextEvent.CALENDAR + '!calendar/event/name!1' }, SLOT);
  const dentist = event('Dentist', NOW + 30 * MIN, { end: NOW + HOUR });
  assert.equal(onWatch(own, listOf(dentist)), 'Next: Dentist');
  assert.equal(onWatch(own, listOf(dentist), {}, NOW + 30 * MIN), 'Next: Dentist', 'on: its own words, not Time left');
  const holiday = event('Holiday', Date.UTC(2026, 11, 5), { allDay: true });
  assert.equal(onWatch(own, listOf(holiday), rows({ allDay: 'show' })), 'Next: Holiday', 'an all-day event in them too');
  assert.equal(onWatch(own, listOf(holiday)), '', 'none to show: empty, as any Next event slot');
});

test('a slot moved from a Plugin value slot keeps its words while its event is on, though they read as a Show choice',
  () => {
    const keys = catalog.pluginValueKeys(SLOT);
    const slotOf = (text, values, own) => appSlots.slotOf(Object.assign({ [SLOT]: 'nextEvent', [keys.text]: text,
      [keys.values]: values.map((v) => nextEvent.CALENDAR + '!calendar/event/' + v).join('~') },
    own ? { [keys.own]: true } : {}), SLOT);
    const dentist = event('Dentist', NOW + 30 * MIN, { end: NOW + HOUR });
    const on = NOW + 45 * MIN;
    assert.equal(onWatch(slotOf('{1}', ['name!1'], true), listOf(dentist), {}, on), 'Dentist',
      'its name alone, as 3.4.1 showed it');
    assert.equal(onWatch(slotOf('{1} {2}', ['name!1', 'starts_at!1!hm'], true), listOf(dentist), {}, on),
      'Dentist 12:30', 'its name and its start time');
    assert.equal(onWatch(slotOf('{1}', ['name!1']), listOf(dentist), {}, on), 'Dentist 15\' left',
      'the Name choice its dialog picked: While it\'s on\'s time left');
    assert.equal(onWatch(slotOf('{1}', ['name!1'], true), listOf(dentist)), 'Dentist', 'before it starts, the same');
  });

test('a slot moved from a Plugin value slot shows the first event of the list that may show, an all-day event too',
  () => {
    const keys = catalog.pluginValueKeys(SLOT);
    const name = { [SLOT]: 'nextEvent', [keys.text]: '{1}',
      [keys.values]: nextEvent.CALENDAR + '!calendar/event/name!1' };
    const moved = appSlots.slotOf(Object.assign({ [keys.own]: true }, name), SLOT);
    const birthday = event('Birthday', Date.UTC(2026, 11, 5), { allDay: true, calendar: 'Family' });
    const dentist = event('Dentist', at(15), { end: at(16) });
    const asMoved = rows({ window: 'any', allDay: 'show' });
    assert.equal(onWatch(moved, listOf(birthday, dentist), asMoved), 'Birthday',
      'the list\'s first, as 3.4.1 showed it');
    assert.equal(onWatch(appSlots.slotOf(name, SLOT), listOf(birthday, dentist), asMoved), 'Dentist',
      'the Name choice its dialog picked: an event in the time window comes first');
    assert.equal(onWatch(moved, listOf(dentist, birthday), asMoved), 'Dentist', 'the first, all day or not');
    assert.equal(onWatch(moved, listOf(birthday, dentist), rows({ window: 'any', allDay: 'skip' })), 'Dentist',
      'All-day events Skip: the first that may show');
    assert.equal(onWatch(moved, listOf(birthday, dentist), rows({ window: 'any', allDay: 'show', calendars: 'Home' })),
      'Dentist', 'of the calendar it shows');
  });

test('the event the Show chips show: the first still to start, of its calendar, whatever its window', () => {
  const on = event('Dentist', NOW - HOUR, { end: NOW + HOUR });
  const holiday = event('Holiday', Date.UTC(2026, 11, 5), { allDay: true });
  const home = event('Gym', NOW + 3 * DAY, { calendar: 'Home' });
  const work = event('Review', NOW + 4 * DAY, { calendar: 'Work' });
  assert.equal(nextEvent.comingEvent(listOf(on, holiday, home, work), {}, NOW).name, 'Gym');
  assert.equal(nextEvent.comingEvent(listOf(on, holiday, home, work), rows({ calendars: 'Work' }), NOW).name, 'Review');
  assert.equal(nextEvent.comingEvent(listOf(on, holiday), {}, NOW), null);
  assert.equal(nextEvent.comingEvent(null, {}, NOW), null);
  const readings = nextEvent.readingsFor(START, nextEvent.eventsOf([work])[0]);
  assert.deepEqual([readings[0].short, readings[1].time], ['Review', NOW + 4 * DAY], 'its name and its start');
});
