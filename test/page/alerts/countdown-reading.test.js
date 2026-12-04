// test/page/alerts/countdown-reading.test.js — a countdown's last reading on the settings page
// (countdown-page.js; docs/adr/0010): the value its plugin was last heard with on the phone, which
// the page's ask brings (userData.countdownValues: plugin-value-page.js loadPlugins). Of it, the
// entry the countdown shows now or next gives its text card's values their readings (the
// CardOwner's shownOf), each preset what it shows beside its name, and the read line right under
// Updates' head says what comes next and how long ago the phone heard it (none for the timers and
// Calendar, which have no Updates). Nothing shows while the phone has heard nothing still to come.
// An event that's on reads as the watch draws it, by While it's on: the presets and the text card's
// line of what the watch shows have its name and the time left to its end, or its end's time, and
// with Hide the next event's.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/config-ui/lib/ui.js');
const page = require('../../../src/pkjs/page/alerts/countdown-page.js');
const valuePage = require('../../../src/pkjs/page/status-bars/plugin-value-page.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { reading } = require('../../helpers/plugin-host.js');

const EMERY = Object.assign(platform.computeEnv({ platform: 'emery' }), { plugins: true });
const MIN = 60 * 1000;
/** Now, and the times below, on the host's clock: they read the same in every zone. */
const NOW = new Date(2026, 11, 4, 12, 0).getTime();
/** 18:40 today, and 9:05 tomorrow. */
const EVENING = new Date(2026, 11, 4, 18, 40).getTime();
const TOMORROW = new Date(2026, 11, 5, 9, 5).getTime();
/** When the phone last heard the plugins: 12 minutes ago. */
const HEARD = NOW - 12 * MIN;

/**
 * The page's clock at NOW, and its userData with no countdown heard yet (hear), for one test.
 * @param {Object} t The test.
 * @returns {void}
 */
function onPage(t) {
  t.mock.method(Date, 'now', () => NOW);
  global.INJECTED_USERDATA = {};
  t.after(() => { delete global.INJECTED_USERDATA; });
}

/**
 * The countdowns' values the phone heard last, as the page's ask brings them.
 * @param {Object<string, Object>} values By kind (countdown-source.js forPage).
 * @returns {void}
 */
function hear(values) {
  global.INJECTED_USERDATA.countdownValues = values;
}

/**
 * A countdown's value as the phone keeps it (countdown-reads.js valueOf).
 * @param {string} id A kind's id. @param {Array<Object>} items Its entries kept.
 * @param {number} [at] When it was heard (HEARD).
 * @returns {Object} The value.
 */
function value(id, items, at) {
  const kind = plugins.kindOf(id);
  return { source: id + '/' + kind.item + '/' + kind.to[0].id, at: at === undefined ? HEARD : at, validUntil: null,
    items: items };
}

/**
 * @param {?string} name The flight's name; null for none. @param {number} to Its take-off.
 * @param {Object} [more] Its other readings, as plain words by property.
 * @returns {Object} A flight as the Flights countdown keeps it.
 */
function flight(name, to, more) {
  const readings = { departs_at: reading({ time: to }) };
  if (name !== null) { readings.name = reading({ short: name }); }
  Object.keys(more || {}).forEach((property) => { readings[property] = reading({ short: more[property] }); });
  return { id: String(name), to: to, end: null, left: null, since: HEARD, readings: readings };
}

/**
 * @param {string} name The event's name. @param {number} to Its start. @param {number} end Its end.
 * @returns {Object} An event as a calendar countdown keeps it.
 */
function event(name, to, end) {
  return { id: name, to: to, end: end, left: null, since: HEARD,
    readings: { name: reading({ short: name }), starts_at: reading({ time: to }) } };
}

/**
 * Settings whose countdown's text card is one of its kind's presets, as the page stores it.
 * @param {string} id A kind's id. @param {number} index The preset.
 * @returns {Object} The settings.
 */
function presetCard(id, index) {
  const keys = catalog.pluginValueKeys(settings.keyOf(id));
  const stored = settings.storedPreset(plugins.kindOf(id), index);
  const S = {};
  Object.keys(stored).forEach((part) => { S[keys[part]] = stored[part]; });
  return S;
}

/**
 * @param {Object} S Settings. @param {string} id A kind's id.
 * @returns {string[]} What each value of its text card shows now (its row's reading).
 */
const shown = (S, id) => valuePage.cardOf(S, settings.keyOf(id)).rows.map((row) => row.shown);

/**
 * @param {string} id A kind's id. @param {Object} [S] Settings.
 * @returns {Array<Array<string>>} Its presets, each its name and what it shows ('' for nothing).
 */
function presets(id, S) {
  const html = page.presetsBlock(S || {}, EMERY, {}, { key: settings.keyOf(id) });
  return [...html.matchAll(/<span class="vtn">([^<]*)<\/span>(?:<span class="vtv">([^<]*)<\/span>)?/g)]
    .map((m) => [m[1], m[2] || '']);
}

/**
 * @param {string} id A kind's id. @param {Object} [S] Settings.
 * @returns {string} Its dialog's read line (hint resolver 'countdownReadLine').
 */
const readLine = (id, S) => page.readLine(S || {}, EMERY, { key: settings.keyOf(id) });

/**
 * @param {string} id A kind's id with an end. @param {string} whileOn While it's on: 'left', 'end' or 'hide'.
 * @returns {Object} Settings whose countdown of that kind shows so while an event is on, its text
 *   card its kind's first preset.
 */
function whileOnSet(id, whileOn) {
  const S = presetCard(id, 0);
  S[settings.keyOf(id)] = settings.formatFields(Object.assign(settings.countdownOf({}, id), { whileOn: whileOn }));
  return S;
}

/**
 * @param {Object} S Settings. @param {string} id A kind's id.
 * @returns {string} The line of what the watch shows of its text card.
 */
const watchLine = (S, id) => valuePage.cardOf(S, settings.keyOf(id)).watch;

test('a countdown\'s text card shows the readings of the entry it shows now or next, as the phone heard them last', (t) => {
  onPage(t);
  hear({ flights: value('flights', [flight('LX300', NOW - 60 * MIN), flight('LX318', EVENING)]) });
  const S = presetCard('flights', 0);
  assert.deepEqual(shown(S, 'flights'), ['LX318', '6h40\''], 'the flight still to come, not the one gone');
  assert.match(valuePage.cardOf(S, 'countdownFlights').watch, /<b>LX318 6h40&#39;<\/b>/);
  // A paused timer's time counted to reads as its time left, as the watch shows it.
  hear({ timer: value('timer', [{ id: 's', to: null, end: null, left: 25 * MIN, since: HEARD,
    readings: { deadline: reading({ time: NOW + 60 * MIN }) } }]) });
  assert.deepEqual(shown(presetCard('timer', 0), 'timer'), ['25\'']);
});

test('a countdown\'s text card shows no reading while the phone has heard nothing of its plugin still to come', (t) => {
  onPage(t);
  const S = presetCard('flights', 0);
  assert.deepEqual(shown(S, 'flights'), ['--', '--'], 'nothing heard');
  hear({ calendar: value('calendar', [event('Dentist', NOW + 60 * MIN, NOW + 90 * MIN)]) });
  assert.deepEqual(shown(S, 'flights'), ['--', '--'], 'another countdown\'s');
  hear({ flights: value('flights', [flight('LX300', NOW - 60 * MIN)]) });
  assert.deepEqual(shown(S, 'flights'), ['--', '--'], 'every flight gone');
  hear({ flights: { source: 'flights', at: HEARD, validUntil: null, items: null } });
  assert.deepEqual(shown(S, 'flights'), ['--', '--'], 'a value of no entries');
});

test('each preset shows what it writes of the entry shown now or next; nothing while one of its values has no reading', (t) => {
  onPage(t);
  assert.deepEqual(presets('flights').map((preset) => preset[1]), ['', '', '', ''], 'nothing heard');
  hear({ flights: value('flights', [flight('LX318', EVENING, { gate: 'B12' })]) });
  assert.deepEqual(presets('flights'), [['Flight and time left', 'LX318 6h40&#39;'],
    ['Flight and take-off time', 'LX318 18:40'], ['Flight and delay', ''], ['Gate and time left', 'B12 6h40&#39;']]);
  assert.equal(presets('flights', { axisTimeFormat: '12h', timeShowAmPm: true })[1][1], 'LX318 6:40p',
    'in the watch\'s clock');
  hear({ timer: value('timer', [{ id: 's', to: null, end: null, left: 25 * MIN, since: HEARD,
    readings: { deadline: reading({ time: NOW + 60 * MIN }) } }]) });
  assert.deepEqual(presets('timer').map((preset) => preset[1]), ['25&#39;', '25&#39;', '25&#39; 25&#39;'],
    'a paused timer: its time left, as the watch writes it');
});

test('an event that\'s on reads as the watch draws it: its name and the time left to its end, or its end\'s time', (t) => {
  onPage(t);
  // Dentist from 11:48 to 12:12, then Lunch at 13:00.
  const events = [event('Dentist', NOW - 12 * MIN, NOW + 12 * MIN), event('Lunch', NOW + 60 * MIN, NOW + 90 * MIN)];
  hear({ calendar: value('calendar', events), calendarEnhanced: value('calendarEnhanced', events) });
  for (const id of ['calendar', 'calendarEnhanced']) {
    const left = whileOnSet(id, 'left');
    assert.match(watchLine(left, id), /<b>Dentist 12&#39; left<\/b>/, id + ': Time left, not "Dentist done"');
    assert.deepEqual(shown(left, id), ['Dentist', 'now'], id + ': its values\' rows, its start now till its end');
    assert.deepEqual(presets(id, left).map((preset) => preset[1]),
      ['Dentist 12&#39; left', 'Dentist 12&#39; left', '12&#39; left'], id + ': each preset as the watch draws it');
    const end = whileOnSet(id, 'end');
    assert.match(watchLine(end, id), /<b>Dentist to 12:12<\/b>/, id + ': End time');
    assert.deepEqual(presets(id, end).map((preset) => preset[1]), ['Dentist to 12:12', 'Dentist to 12:12', 'to 12:12'],
      id + ': End time');
  }
  assert.deepEqual(presets('calendar', Object.assign(whileOnSet('calendar', 'end'),
    { axisTimeFormat: '12h', timeShowAmPm: true }))[2], ['Time left', 'to 12:12p'], 'in the watch\'s clock');
});

test('with Hide, an event that\'s on gives way to the next, though the phone heard its end before Hide was picked', (t) => {
  onPage(t);
  hear({ calendarEnhanced: value('calendarEnhanced', [event('Dentist', NOW - 12 * MIN, NOW + 12 * MIN),
    event('Lunch', NOW + 60 * MIN, NOW + 90 * MIN)]) });
  const S = whileOnSet('calendarEnhanced', 'hide');
  assert.match(watchLine(S, 'calendarEnhanced'), /<b>Lunch 1h00&#39;<\/b>/);
  assert.deepEqual(presets('calendarEnhanced', S).map((preset) => preset[1]),
    ['Lunch 1h00&#39;', 'Lunch 13:00', '1h00&#39;']);
  assert.deepEqual(shown(S, 'calendarEnhanced'), ['Lunch', '1h00\''], 'its values\' readings too');
  assert.equal(readLine('calendarEnhanced', S), 'Next: Lunch at 13:00, read on your phone 12 min ago');
  hear({ calendarEnhanced: value('calendarEnhanced', [event('Dentist', NOW - 12 * MIN, NOW + 12 * MIN)]) });
  assert.equal(readLine('calendarEnhanced', S), '', 'nothing still to come');
  assert.deepEqual(presets('calendarEnhanced', S).map((preset) => preset[1]), ['', '', '']);
});

test('the read line says what comes next and when, and how long ago the phone heard it', (t) => {
  onPage(t);
  hear({ flights: value('flights', [flight('LX300', NOW - 60 * MIN), flight('LX318', EVENING)]) });
  assert.equal(readLine('flights'), 'Next: LX318 at 18:40, read on your phone 12 min ago');
  assert.equal(readLine('flights', { axisTimeFormat: '12h', timeShowAmPm: true }),
    'Next: LX318 at 6:40p, read on your phone 12 min ago', 'in the watch\'s clock');
  hear({ flights: value('flights', [flight('LX318', TOMORROW)], NOW) });
  assert.equal(readLine('flights'), 'Next: LX318 at 5 Dec 9:05, read on your phone just now', 'with its date');
  hear({ flights: value('flights', [flight(null, EVENING)]) });
  assert.equal(readLine('flights'), 'Next at 18:40, read on your phone 12 min ago', 'a flight without its name');
  hear({ flights: value('flights', [flight('<b>LX & co</b>', EVENING)]) });
  assert.equal(readLine('flights'), 'Next: &lt;b&gt;LX &amp; co&lt;/b&gt; at 18:40, read on your phone 12 min ago');
  hear({ calendarEnhanced: value('calendarEnhanced', [event('Dentist', NOW - 30 * MIN, NOW + 150 * MIN)]) });
  assert.equal(readLine('calendarEnhanced'), 'Now: Dentist, ends at 14:30, read on your phone 12 min ago',
    'an event that\'s on');
  hear({ calendarEnhanced: value('calendarEnhanced', [{ id: 'x', to: NOW - 30 * MIN, end: NOW + 150 * MIN, left: null,
    since: HEARD, readings: { starts_at: reading({ time: NOW - 30 * MIN }) } }]) });
  assert.equal(readLine('calendarEnhanced'), 'Ends at 14:30, read on your phone 12 min ago', 'one without its name');
});

test('the read line says how long ago under a day, and past it when, each time in the watch\'s clock', (t) => {
  onPage(t);
  const H12 = { axisTimeFormat: '12h', timeShowAmPm: true };
  hear({ flights: value('flights', [flight('LX318', EVENING)], NOW - 23 * 60 * MIN) });
  assert.equal(readLine('flights'), 'Next: LX318 at 18:40, read on your phone 23 h ago');
  hear({ flights: value('flights', [flight('LX318', EVENING)], NOW - 26 * 60 * MIN) });
  assert.equal(readLine('flights'), 'Next: LX318 at 18:40, read on your phone 3 Dec 10:00');
  assert.equal(readLine('flights', H12), 'Next: LX318 at 6:40p, read on your phone 3 Dec 10:00a',
    'one clock throughout');
});

test('no read line for what the phone read before an unsaved change to Count down to or to its item', (t) => {
  onPage(t);
  /**
   * @param {string} id A kind's id. @param {string} to A time of its.
   * @returns {Object} Settings whose countdown of that kind counts down to that time.
   */
  const countingTo = (id, to) => ({ [settings.keyOf(id)]: settings.formatFields(Object.assign(
    settings.countdownOf({}, id), { to: plugins.toOf(plugins.kindOf(id), to) })) });
  hear({ flights: value('flights', [flight('LX318', EVENING)]) });
  assert.equal(readLine('flights', countingTo('flights', 'arrives_at')), '', 'Landing: the phone read the take-offs');
  hear({ flights: Object.assign(value('flights', [flight('LX318', EVENING)]),
    { source: 'flights/flight/arrives_at,departs_at,status,name' }) });
  assert.equal(readLine('flights', countingTo('flights', 'arrives_at')),
    'Next: LX318 at 18:40, read on your phone 12 min ago', 'saved: the landings read');
  assert.equal(readLine('flights'), '', 'and Take-off, back before a save');
  const grid = (item, first) => ({ ukGrid: { source: 'ukGrid/' + item + '/' + first + ',carbon', at: HEARD,
    validUntil: null, items: [{ id: 'g', to: EVENING, end: null, left: null, since: HEARD,
      readings: { [first]: reading({ time: EVENING }) } }] } });
  hear(grid('grid', 'greenest_time'));
  assert.equal(readLine('ukGrid', countingTo('ukGrid', 'greenest_time')),
    'Next at 18:40, read on your phone 12 min ago');
  hear(grid('tariff', 'greenest_time'));
  assert.equal(readLine('ukGrid', countingTo('ukGrid', 'greenest_time')), '', 'another item');
});

test('no read line for the timers and Calendar, which have no Updates; their cards read it all the same', (t) => {
  onPage(t);
  hear({ timer: value('timer', [{ id: 's', to: NOW + 25 * MIN, end: null, left: null, since: HEARD,
    readings: { deadline: reading({ time: NOW + 25 * MIN }) } }]),
  pomodoro: value('pomodoro', [{ id: 'p', to: null, end: null, left: 20 * MIN, since: HEARD,
    readings: { phase: reading({ short: 'Focus' }) } }]),
  calendar: value('calendar', [event('Dentist', EVENING, EVENING + 30 * MIN)]) });
  for (const id of ['timer', 'pomodoro', 'calendar']) { assert.equal(readLine(id), '', id); }
  assert.deepEqual(shown(presetCard('timer', 0), 'timer'), ['25\'']);
  assert.deepEqual(shown(presetCard('pomodoro', 0), 'pomodoro'), ['Focus', '20\''], 'paused');
  assert.deepEqual(shown(presetCard('calendar', 1), 'calendar'), ['Dentist', '18:40']);
});

test('no read line while the phone has heard nothing still to come', (t) => {
  onPage(t);
  assert.equal(readLine('flights'), '', 'nothing heard');
  hear({ flights: value('flights', []) });
  assert.equal(readLine('flights'), '', 'no flight');
  hear({ flights: value('flights', [flight('LX300', NOW - 60 * MIN)]) });
  assert.equal(readLine('flights'), '', 'every flight gone');
  hear({ calendarEnhanced: value('calendarEnhanced', [event('Dentist', NOW - 90 * MIN, NOW - 30 * MIN)]) });
  assert.equal(readLine('calendarEnhanced'), '', 'an event that has ended');
  assert.equal(page.readLine({}, EMERY, { key: 'countdownNone' }), '', 'no countdown');
});

test('in the dialog, the read line is right under Updates\' head, and the presets show the reading', () => {
  const now = Date.now();
  const to = now + 2 * 60 * MIN;
  const heardNow = { countdownValues: { flights: value('flights', [flight('LX318', to)], now - 12 * MIN),
    timer: value('timer', [{ id: 's', to: to, end: null, left: null, since: now - 12 * MIN,
      readings: { deadline: reading({ time: to }) } }], now - 12 * MIN) } };
  const p = bootGeneratedPage({ provider: 'dwd' }, 'emery', { env: { plugins: true }, userData: heardNow });
  p.clickTab('alerts');
  p.openEditSheet('countdown:' + settings.keyOf('flights'));
  assert.match(p.modal.innerHTML, new RegExp('<span class="ttl">Updates</span></span></div><div>'
    + '<div class="static hinted">Next: LX318 at [^<]+, read on your phone 12 min ago</div>'
    + '<div class="row"><div class="lft"><div class="lbl">Check when</div>'));
  assert.match(p.modal.innerHTML, /<span class="vtn">Flight and time left<\/span><span class="vtv">LX318 [^<]+<\/span>/);
  p.openEditSheet('countdown:' + settings.keyOf('timer'));
  assert.ok(!p.modal.innerHTML.includes('read on your phone'), 'a timer has no Updates');
  assert.match(p.modal.innerHTML, /<span class="vtn">Time left<\/span><span class="vtv">\dh\d\d&#39;<\/span>/,
    'its presets show the reading');
  const none = bootGeneratedPage({ provider: 'dwd' }, 'emery', { env: { plugins: true } });
  none.clickTab('alerts');
  none.openEditSheet('countdown:' + settings.keyOf('flights'));
  assert.ok(none.modal.innerHTML.includes('<span class="ttl">Updates</span></span></div><div><div class="row">'),
    'nothing heard: no read line');
  assert.ok(!none.modal.innerHTML.includes('class="vtv"'), 'nor a preset\'s reading');
});

test('in the dialog, an event that\'s on reads as the watch draws it, in the presets and the text card', () => {
  const now = Date.now();
  const heardNow = { countdownValues: { calendar: value('calendar',
    [event('Dentist', now - 12 * MIN, now + 40 * MIN)], now - MIN) } };
  const p = bootGeneratedPage({ provider: 'dwd' }, 'emery', { env: { plugins: true }, userData: heardNow });
  p.clickTab('alerts');
  p.openEditSheet('countdown:' + settings.keyOf('calendar'));
  assert.match(p.modal.innerHTML, /<span class="vtn">Name and time left<\/span><span class="vtv">Dentist \d+&#39; left<\/span>/);
  assert.match(p.modal.innerHTML, /<span class="vtn">Time left<\/span><span class="vtv">\d+&#39; left<\/span>/);
  p.openAllMore('modal');
  assert.match(p.modal.innerHTML, /On the watch: <b>Dentist \d+&#39; left<\/b>/);
});
