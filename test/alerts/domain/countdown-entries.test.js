// The entries a countdown sends the watch (countdown-entries.js, docs/adr/0010): its windows,
// one entry per bar for each, and the text baked from its text card. Times are built on the
// phone's calendar (new Date(y, m, d, h, min)), as the days and hours are.
const test = require('node:test');
const assert = require('node:assert/strict');
const entriesLib = require('../../../src/pkjs/alerts/domain/countdown-entries.js');
const reads = require('../../../src/pkjs/alerts/domain/countdown-reads.js');
const settingsLib = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const wire = require('../../../src/pkjs/alerts/domain/countdown-wire.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { MIN, HOUR, AT, S, countdown, hear, event } = require('../../helpers/countdown-fixtures.js');

const E = String.fromCharCode(wire.ELASTIC);
const mark = (ms) => pluginText.momentMark(ms);

/**
 * @param {Object} c A countdown. @param {?Object} value Its value. @param {number} [now] The instant.
 * @returns {Array<Object>} Its entries.
 */
function entries(c, value, now) {
  return entriesLib.entriesOf(c, value, {}, now || AT);
}

test('an event: before its start with its name and the time left, then while it\'s on, the time left to its end', () => {
  const start = AT + 20 * MIN;
  const end = AT + 80 * MIN;
  const c = countdown('calendar');
  const out = entries(c, hear(c, [event('a', 'Dentist', start, end)]));
  assert.deepEqual(out, [
    { bar: 'top', slots: [1, 0], replace: true, seconds: 'lastMinute', bold: false, on: false, flick: 'keep',
      icon: catalog.ICONS.PV_CALENDAR, from: S(start - 30 * MIN), until: S(start),
      text: E + 'Dentist' + E + ' ' + mark(start) },
    { bar: 'top', slots: [1, 0], replace: true, seconds: 'lastMinute', bold: false, on: true, flick: 'keep',
      icon: catalog.ICONS.PV_CALENDAR, from: S(start), until: S(end), text: E + 'Dentist' + E + ' ' + mark(end) + ' left' }
  ]);
  for (const one of out) { assert.notEqual(wire.entryBytes(one), null); }
});

test('Bold values decides over a countdown\'s own Bold: All bolds it, Off never, Each takes the row', () => {
  const start = AT + 20 * MIN;
  const boldOf = (over, settings) => {
    const c = countdown('calendar', over);
    const out = entriesLib.entriesOf(c, hear(c, [event('a', 'Dentist', start, start + HOUR)]), settings, AT);
    assert.ok(out.length > 0);
    return out.map((e) => e.bold);
  };
  assert.deepEqual(boldOf({}, {}), [false, false], 'Each and the row Off');
  assert.deepEqual(boldOf({ bold: true }, {}), [true, true], 'Each and the row Always');
  assert.deepEqual(boldOf({ bold: true }, null), [true, true], 'no settings read as Each');
  assert.deepEqual(boldOf({}, { statusBoldAll: 'all' }), [true, true]);
  assert.deepEqual(boldOf({ bold: true }, { statusBoldAll: 'off' }), [false, false]);
  assert.deepEqual(boldOf({ bold: true }, { statusBoldAll: 'perSlot' }), [true, true]);
});

test('After a flick goes with a big alert\'s windows: Icon only with a card that draws one, none for a small card', () => {
  const start = AT + 20 * MIN;
  const end = AT + 80 * MIN;
  const flicks = (c) => entries(c, hear(c, [event('a', 'Dentist', start, end)])).map((e) => [e.on, e.flick]);
  const icon = countdown('calendar', { flick: 'icon' });
  icon.text = Object.assign({}, icon.text, { look: 'both' });
  assert.deepEqual(flicks(icon), [[false, 'icon'], [true, 'icon']], 'Icon + text: both windows, the second while it\'s on');
  icon.text = Object.assign({}, icon.text, { look: 'text' });
  assert.deepEqual(flicks(icon), [[false, 'keep'], [true, 'keep']], 'text alone: no icon to shrink to');
  icon.text = Object.assign({}, icon.text, { look: 'icon' });
  assert.deepEqual(flicks(icon), [[false, null], [true, null]], 'its icon alone: no big alert');
  const keep = countdown('calendar', { flick: 'keep' });
  keep.text = Object.assign({}, keep.text, { look: 'both' });
  assert.deepEqual(flicks(keep), [[false, 'keep'], [true, 'keep']]);
  const small = countdown('calendar', { flick: 'icon' });
  small.text = settingsLib.presetSlot(small.kind, 2);
  assert.deepEqual(flicks(small), [[false, null], [true, null]], 'the time left alone names nothing');
  for (const one of entries(icon, hear(icon, [event('a', 'Dentist', start, end)]))) {
    assert.notEqual(wire.entryBytes(one), null);
  }
});

test('While it\'s on, End time: the name and the end\'s time, with no seconds; Hide: nothing while it\'s on', () => {
  const start = AT + 20 * MIN;
  const end = new Date(2026, 10, 30, 10, 20).getTime();
  const ends = countdown('calendar', { whileOn: 'end' });
  const on = entries(ends, hear(ends, [event('a', 'Dentist', start, end)]))[1];
  assert.equal(on.text, E + 'Dentist' + E + ' to 10:20');
  assert.equal(on.seconds, 'never');
  const hide = countdown('calendar', { whileOn: 'hide' });
  assert.deepEqual(entries(hide, hear(hide, [event('a', 'Dentist', start, end)])).map((e) => e.until), [S(start)]);
  assert.deepEqual(entries(hide, hear(ends, [event('a', 'Dentist', start, end)])).map((e) => e.until), [S(start)],
    'Hide picked after the read');
});

test('an event with no name of words: the time left alone while it\'s on', () => {
  const start = AT + 20 * MIN;
  const end = AT + 80 * MIN;
  const c = countdown('calendar');
  c.text = settingsLib.presetSlot(c.kind, 2);
  const out = entries(c, hear(c, [event('a', 'Dentist', start, end)]));
  assert.deepEqual(out.map((e) => e.text), [mark(start), mark(end) + ' left']);
});

test('the windows never overlap, at most two, so a countdown never fills two slots of a bar at once', () => {
  const c = countdown('calendar', { whileOn: 'hide' });
  const out = entries(c, hear(c, [event('a', 'A', AT + 20 * MIN, AT + HOUR), event('b', 'B', AT + 30 * MIN, AT + HOUR)]));
  assert.deepEqual(out.map((e) => [e.from, e.until]), [[S(AT - 10 * MIN), S(AT + 20 * MIN)], [S(AT + 20 * MIN), S(AT + 30 * MIN)]]);
  const on = countdown('calendar');
  const both = entries(on, hear(on, [event('a', 'A', AT + 20 * MIN, AT + HOUR), event('b', 'B', AT + 90 * MIN, AT + 2 * HOUR)]));
  assert.equal(both.length, 2, 'the first event\'s two windows; the second\'s wait');
  assert.deepEqual(both.map((e) => e.text.indexOf('A') !== -1), [true, true]);
});

test('each window goes to each bar Show in ticks slots of, window by window', () => {
  const c = countdown('calendar', { showIn: [{ bar: 'top', slots: [1] }, { bar: 'bar4', slots: [] },
    { bar: 'bottom', slots: [0, 2] }] });
  const out = entries(c, hear(c, [event('a', 'A', AT + 20 * MIN, AT + HOUR)]));
  assert.deepEqual(out.map((e) => [e.bar, e.slots, e.until]), [['top', [1], S(AT + 20 * MIN)],
    ['bottom', [0, 2], S(AT + 20 * MIN)], ['top', [1], S(AT + HOUR)], ['bottom', [0, 2], S(AT + HOUR)]]);
  out[0].slots.push(2);
  assert.deepEqual(c.showIn[0].slots, [1], 'the slots are the entry\'s own');
});

test('a running timer: from when it is heard to its end, counting in seconds in the last minute', () => {
  const c = countdown('timer');
  const v = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + 10 * MIN) } } }]);
  const later = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + 10 * MIN) } } }],
    { at: AT + MIN });
  later.items[0].since = v.items[0].since;
  assert.deepEqual(entries(c, v), [{ bar: 'top', slots: [0, 1], replace: true, seconds: 'lastMinute', bold: false,
    on: false, flick: null, icon: catalog.ICONS.PV_TIMER, from: S(AT), until: S(AT + 10 * MIN),
    text: mark(AT + 10 * MIN) }]);
  assert.equal(entries(c, later, AT + MIN)[0].from, S(AT), 'its window does not move at a read');
  const odd = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + 10 * MIN) } } }],
    { at: AT + 1500 });
  assert.equal(entries(c, odd)[0].from, S(AT) + 1, 'in whole seconds');
});

test('a paused timer: its time left in words, no seconds, held to a quarter hour past two checks', () => {
  const c = countdown('timer');
  const v = hear(c, [{ id: 'p', readings: { state: { short: 'paused' }, duration: { number: 725 } } }]);
  assert.deepEqual(entries(c, v).map((e) => [e.text, e.seconds, e.from, e.until]),
    [['13\'', 'never', S(AT), S(AT + 15 * MIN)]]);
  assert.equal(entriesLib.holdUntil(c, AT + 14 * MIN), AT + 30 * MIN, 'past two checks of 30 s');
  assert.equal(entriesLib.holdUntil(countdown('timer', { every: 600 }), AT), AT + 30 * MIN);
  const pomodoro = countdown('pomodoro');
  const paused = hear(pomodoro, [{ id: 'f', readings: { paused: { state: true }, remaining: { number: 75 },
    phase: { short: 'Focus' } } }]);
  assert.equal(entries(pomodoro, paused)[0].text, E + 'Focus' + E + ' 1h15\'', 'the name stays the name');
});

test('a timer\'s icon is the card\'s, on while it runs and off while it is paused: the Stopwatch, then the paused one', () => {
  const I = catalog.ICONS;
  const c = countdown('timer');
  const paused = hear(c, [{ id: 'p', readings: { state: { short: 'paused' }, duration: { number: 60 } } }]);
  const running = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(AT + MIN) } } }]);
  const icons = (one) => [entries(one, running)[0].icon, entries(one, paused)[0].icon];
  assert.deepEqual(icons(c), [I.PV_TIMER, I.PV_TIMER_PAUSED], 'the card the Timer starts with');
  c.text = Object.assign({}, c.text, { icon: 'calendar' });
  assert.deepEqual(icons(c), [I.PV_CALENDAR, I.PV_CALENDAR], 'another icon, one that stays the same: never a stopwatch');
  c.text = Object.assign({}, c.text, { icon: 'switch' });
  assert.deepEqual(icons(c), [I.PV_SWITCH, I.PV_SWITCH_OFF], 'one that turns: its own forms');
  c.text = Object.assign({}, c.text, { look: 'text' });
  assert.deepEqual(icons(c), [I.PLUGIN_TEXT, I.PLUGIN_TEXT], 'a card of text alone');
  const pomodoro = countdown('pomodoro');
  pomodoro.text = Object.assign({}, pomodoro.text, { icon: 'switch' });
  const focus = hear(pomodoro, [{ id: 'f', readings: { paused: { state: false }, ends_at: { time: S(AT + 20 * MIN) },
    phase: { short: 'Focus' } } }]);
  const rest = hear(pomodoro, [{ id: 'f', readings: { paused: { state: true }, remaining: { number: 20 },
    phase: { short: 'Focus' } } }]);
  assert.deepEqual([entries(pomodoro, focus)[0].icon, entries(pomodoro, rest)[0].icon], [I.PV_SWITCH, I.PV_SWITCH_OFF],
    'Pomodoro: on, then off');
});

test('a kind that shows in its hours: a window cut to them, none outside them', () => {
  const c = countdown('swissTrains');
  const train = (departs) => ({ id: 't', readings: { departs_at: { time: S(departs) }, destination: { short: 'Bern' } } });
  const at = (h, m) => new Date(2026, 10, 30, h, m).getTime();
  assert.deepEqual(entries(c, hear(c, [train(at(8, 10))], { at: at(7, 50) }), at(7, 50)).map((e) => [e.from, e.until]),
    [[S(at(7, 40)), S(at(8, 10))]]);
  assert.deepEqual(entries(c, hear(c, [train(at(8, 40))], { at: at(8, 15) }), at(8, 15)).map((e) => [e.from, e.until]),
    [[S(at(8, 10)), S(at(8, 30))]], 'to the end of its hours');
  assert.deepEqual(entries(c, hear(c, [train(at(9, 10))], { at: at(8, 15) }), at(8, 15)), []);
  assert.deepEqual(entries(c, hear(c, [train(at(7, 10))], { at: at(6, 50) }), at(6, 50)).map((e) => [e.from, e.until]),
    [[S(at(7, 0)), S(at(7, 10))]], 'from their start');
});

test('Show seconds goes with a text that counts to the window\'s end, never with another', () => {
  const start = AT + 20 * MIN;
  const c = countdown('timer', { seconds: 'always' });
  c.text = settingsLib.presetSlot(c.kind, 1);
  const v = hear(c, [{ id: 't', readings: { state: { short: 'active' }, deadline: { time: S(start) } } }]);
  assert.equal(entries(c, v)[0].seconds, 'never', 'End time');
  c.text = settingsLib.presetSlot(c.kind, 2);
  assert.equal(entries(c, v)[0].seconds, 'always', 'Time left and end time');
  const grid = countdown('ukGrid', { seconds: 'always' });
  grid.text = settingsLib.presetSlot(grid.kind, 1);
  const g = hear(grid, [{ id: 'g', readings: { cheapest_time: { time: S(start) } } }]);
  assert.deepEqual(entries(grid, g).map((e) => [e.text, e.seconds]), [['--', 'never']],
    'a card of values of another item alone shows -- as a Plugin value slot does');
});

test('the text\'s room: 30 bytes and the name\'s pair, 27 with Always for its count in seconds', () => {
  assert.equal(entriesLib.capOf(countdown('timer')), wire.TEXT_MAX - 2);
  assert.equal(entriesLib.capOf(countdown('timer', { seconds: 'always' })), wire.TEXT_MAX - 2 - 3);
});

test('no value, no entries', () => {
  assert.deepEqual(entries(countdown('tide'), null), []);
});

/**
 * @param {Object} c A countdown. @param {number} at The instant.
 * @returns {Object} An entry of its plugin that counts, every property read, each text 40
 *   characters long.
 */
function busyInstance(c, at) {
  const kind = c.kind;
  const readings = {};
  for (const property of reads.requestOf(c, []).properties) {
    const rule = kind.need.find((r) => r.property === property);
    if (property === c.to.id) { readings[property] = { time: S(at + 20 * MIN) }; }
    else if (property === kind.end) { readings[property] = { time: S(at + 3 * HOUR) }; }
    else if (rule && rule.is) { readings[property] = typeof rule.is[0] === 'string' ? { short: rule.is[0] } : { state: rule.is[0] }; }
    else if (rule && rule.not) { readings[property] = { state: false }; }
    else if (kind.paused && property === kind.paused.property) { readings[property] = { state: false }; }
    else if (kind.paused && property === kind.paused.left) { readings[property] = { number: 5 }; }
    else { readings[property] = { short: 'Ünterwegs nach Zürich Hauptbahnhof Gleis 7'.slice(0, 40) }; }
  }
  return { id: 'x', readings: readings };
}

test('every kind\'s presets, with long names and every Show seconds, make entries the watch takes', () => {
  const at = new Date(2026, 10, 30, 7, 50).getTime();
  for (const kind of plugins.KINDS) {
    kind.presets.forEach((preset, i) => {
      for (const seconds of Object.keys(wire.SECONDS)) {
        const c = countdown(kind.id, { seconds: seconds });
        c.text = settingsLib.presetSlot(kind, i);
        const value = hear(c, [busyInstance(c, at)], { at: at });
        const out = entries(c, value, at);
        const label = kind.id + ' ' + preset.name + ' ' + seconds;
        assert.ok(out.length > 0, label);
        for (const one of out) {
          assert.notEqual(wire.entryBytes(one), null, label + ' ' + JSON.stringify(one.text));
          assert.ok(wire.textRoom(one.text, one.seconds, one.until) <= wire.TEXT_MAX, label);
        }
      }
    });
  }
});
