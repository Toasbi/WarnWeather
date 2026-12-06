'use strict';
// What a Plugin value slot sends the watch (plugin-value-text.js bakeSlot): its slot text with each
// value written in its Format, a Time until as a mark the watch counts down, fit to the slot's
// bytes, and the icon its Look draws. The marks are the watch's (src/c/appendix/time_until.h).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const utf8 = require('../../../src/pkjs/lib/utf8.js');
const { reading } = require('../../helpers/plugin-host.js');
const { inZone } = require('../../helpers/in-zone.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const C_HEADER = fs.readFileSync(path.join(ROOT, 'src', 'c', 'appendix', 'time_until.h'), 'utf8');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const NOW = new Date(2026, 10, 29, 12, 0, 30).getTime();
const EDGE = catalog.CAPS.EDGE_TEXT_MAX;
const MID = catalog.CAPS.MID_TEXT_MAX;
const I = catalog.ICONS;

/**
 * @param {string} name A define of time_until.h.
 * @returns {number} Its value.
 */
function cDefine(name) {
  const m = new RegExp('#define ' + name + ' (0x[0-9A-Fa-f]+|\\d+)').exec(C_HEADER);
  assert.ok(m, name + ' is defined in time_until.h');
  return Number(m[1]);
}

/**
 * @param {Object} [fields] A value's fields that are not where a value starts.
 * @returns {Object} The value (plugin-value-slots.js SlotValue).
 */
function value(fields) {
  return Object.assign({ source: 'c0', path: '', position: 1, id: '', name: '', format: '', decimals: '',
    pluginName: '', valueName: '' }, fields);
}

/**
 * @param {string} text Its slot text. @param {Object[]} values Its values.
 * @param {Object} [more] Its Look and icon.
 * @returns {Object} A slot (plugin-value-slots.js SlotModel).
 */
function slot(text, values, more) {
  return Object.assign({ text: text, values: values, look: 'text', icon: undefined, every: undefined }, more);
}

/**
 * @param {Object} s A slot. @param {Array<?Object>} readings Its values' readings.
 * @param {number} [cap] The slot's bytes (the middle's by default).
 * @returns {string} Its text as the watch shows it now.
 */
function shown(s, readings, cap) {
  return pluginText.expandMarks(pluginText.bakeSlot(s, readings, cap || MID, {}, NOW).text, NOW);
}

test('the marks and their digits are the watch\'s', () => {
  assert.equal(pluginText.MARK, cDefine('TIME_UNTIL_MARK'));
  assert.equal(pluginText.SPAN_MARK, cDefine('TIME_UNTIL_SPAN_MARK'));
  assert.equal(pluginText.DAY_MARK, cDefine('TIME_UNTIL_DAY_MARK'));
  assert.equal(pluginText.DIGITS, cDefine('TIME_UNTIL_DIGITS'));
  assert.equal(pluginText.DIGIT0, cDefine('TIME_UNTIL_DIGIT0'));
  assert.equal(pluginText.BASE, cDefine('TIME_UNTIL_BASE'));
  assert.ok(/1 \+ TIME_UNTIL_DIGITS \+ 2/.test(C_HEADER), 'a span\'s two more digits');
  assert.equal(pluginText.SPAN_DIGITS, 2);
  // Every byte of a mark is below 0x80 and none is a wind arrow's (0x01 to 0x10).
  [pluginText.MARK, pluginText.SPAN_MARK, pluginText.DAY_MARK].forEach((b) => assert.ok(b > 0x10 && b < 0x20));
});

test('a moment\'s mark is its minute in four digits, the most significant first', () => {
  const at = Date.UTC(2026, 10, 29, 13, 20, 59);
  const mark = pluginText.momentMark(at);
  const minute = Math.floor(at / MINUTE);
  assert.equal(mark.length, 5);
  assert.equal(mark.charCodeAt(0), pluginText.MARK);
  assert.equal([1, 2, 3, 4].reduce((n, i) => n * 95 + mark.charCodeAt(i) - 0x20, 0), minute);
  assert.equal(pluginText.momentMark(at, at + 45 * MINUTE).charCodeAt(0), pluginText.SPAN_MARK, 'an event while it is on');
  assert.equal(pluginText.momentMark(at, at + 45 * MINUTE).length, 7);
  assert.equal(pluginText.momentMark(at, at + 30 * 1000).length, 5, 'one minute: a moment');
  assert.equal(pluginText.momentMark(-MINUTE), null, 'before the epoch: out of reach');
  assert.equal(pluginText.momentMark(Math.pow(95, 4) * MINUTE), null, 'past 2124: out of reach');
  assert.equal(pluginText.dayMark(Date.UTC(2026, 10, 30)).length, 5);
});

test('the watch writes a mark as its countdown, minute by minute', () => {
  const at = NOW + 80 * MINUTE;
  const text = 'Tide ' + pluginText.momentMark(at);
  assert.equal(pluginText.expandMarks(text, NOW), 'Tide 1h20\'');
  assert.equal(pluginText.expandMarks(text, at - MINUTE), 'Tide 1\'');
  assert.equal(pluginText.expandMarks(text, at), 'Tide now');
  assert.equal(pluginText.expandMarks(text, at + MINUTE), 'Tide done');
  const span = pluginText.momentMark(at, at + 30 * MINUTE);
  assert.equal(pluginText.expandMarks(span, at + 29 * MINUTE), 'now', 'now till its end');
  assert.equal(pluginText.expandMarks(span, at + 30 * MINUTE), 'done');
  const tomorrow = new Date(NOW + DAY);
  const day = pluginText.dayMark(Date.UTC(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate()));
  assert.equal(pluginText.expandMarks(day, NOW), 'tomorrow');
  assert.equal(pluginText.expandMarks(day, NOW + DAY), 'today', 'by the local calendar');
  assert.equal(pluginText.expandMarks('Bin ' + day.slice(0, 3), NOW), 'Bin ', 'a mark cut short ends the text');
  assert.equal(pluginText.expandMarks('\u001d\u001f   ', NOW), '--', 'a digit that is none');
});

test('a span longer than its digits hold starts again while it is on, so it reads now to its end', () => {
  const most = Math.pow(95, 2) - 1;
  const at = NOW + 60 * MINUTE;
  const end = at + 14 * DAY;
  const bakedAt = (ms) => pluginText.momentMark(at, end, ms);
  const first = bakedAt(NOW);
  assert.equal(first, pluginText.momentMark(at, end), 'before it starts: from its start');
  assert.equal(pluginText.expandMarks(first, at + (most - 1) * MINUTE), 'now');
  assert.equal(pluginText.expandMarks(first, at + most * MINUTE), 'done', 'as far as its digits reach, without a bake');
  assert.equal(bakedAt(at + MINUTE), first, 'the same mark while a stretch lasts: no bake each minute');
  assert.equal(bakedAt(at + 4511 * MINUTE), first);
  const second = bakedAt(at + 4512 * MINUTE);
  assert.notEqual(second, first, 'a stretch on: a new mark, which bakes the slot again');
  assert.equal(pluginText.expandMarks(second, at + (4512 + most - 1) * MINUTE), 'now');
  const last = bakedAt(end - 10 * MINUTE);
  assert.equal(last, pluginText.momentMark(end - most * MINUTE, end), 'at most its end less what its digits hold');
  assert.equal(pluginText.expandMarks(last, end - MINUTE), 'now');
  assert.equal(pluginText.expandMarks(last, end), 'done');
  // Each bake along it reads now till the next stretch, and half a span more.
  for (let ms = at; ms < end; ms += 97 * MINUTE) {
    const mark = bakedAt(ms);
    const until = Math.min(end - MINUTE, ms + 4512 * MINUTE);
    assert.equal(pluginText.expandMarks(mark, until), 'now', 'baked at +' + (ms - at) / MINUTE + ' min');
  }
  assert.equal(pluginText.momentMark(at, at + 90 * MINUTE, at + 30 * MINUTE),
    pluginText.momentMark(at, at + 90 * MINUTE), 'a span its digits hold keeps its start');
});

test('a mark counts as the widest text the watch writes for it', () => {
  assert.equal(pluginText.roomOf(pluginText.momentMark(NOW)), 6, '23h59\'');
  assert.equal(pluginText.roomOf(pluginText.momentMark(NOW, NOW + 90 * MINUTE)), 7, 'its own 7 bytes');
  assert.equal(pluginText.roomOf(pluginText.dayMark(Date.UTC(2026, 10, 30))), 8, 'tomorrow');
  assert.equal(pluginText.roomOf('Tide ° ' + pluginText.momentMark(NOW)), 'Tide ° '.length + 1 + 6);
});

test('Time until sends a mark for a time, a span for an event that has its end, a day for a day', () => {
  const at = NOW + 25 * MINUTE;
  const until = [value({ format: 'until' })];
  assert.equal(shown(slot('{1}', until), [reading({ time: at })]), '25\'');
  assert.equal(pluginText.bakeSlot(slot('{1}', until), [reading({ time: at })], MID, {}, NOW).text,
    pluginText.momentMark(at));
  const event = reading({ time: at, short: '12:25' });
  event.endTime = at + 60 * MINUTE;
  assert.equal(pluginText.bakeSlot(slot('{1}', until), [event], MID, {}, NOW).text, pluginText.momentMark(at, at + 60 * MINUTE));
  const day = Date.UTC(2026, 11, 2);
  assert.equal(pluginText.bakeSlot(slot('{1}', until), [reading({ time: day, short: 'All day' })], EDGE, {}, NOW).text,
    pluginText.dayMark(day));
  assert.equal(shown(slot('{1}', until), [reading({ number: 12 })]), '12', 'a number has no Time until: Auto');
});

test('a timed event at 00:00 UTC counts down to its start, and its date is the local one', () => {
  // The Calendar sends a timed event's start beside its clock time, an all-day one beside
  // 'All day'; this one starts on Tue 1 Dec at 16:00 in Los Angeles, 00:00 UTC on 2 Dec.
  const got = inZone('America/Los_Angeles', {
    text: require.resolve('../../../src/pkjs/status-bars/domain/plugin-value-text.js'),
    vf: require.resolve('../../../src/pkjs/status-bars/domain/value-format.js')
  }, ({ text, vf }, { starts, until }) => {
    const now = new Date(2026, 11, 1, 12, 0).getTime();
    const event = { short: '16:00', time: starts, number: null, unit: null, state: null, long: null };
    const slot = { text: '{1}', values: [until], look: 'text' };
    return { shape: vf.shapeOf(event), shown: text.expandMarks(text.bakeSlot(slot, [event], 19, {}, now).text, now),
      date: vf.valueText(event, 'd', '', 19, {}, now) };
  }, { starts: Date.UTC(2026, 11, 2), until: value({ format: 'until' }) });
  assert.deepEqual(got, { shape: 'time', shown: '4h00\'', date: '1 Dec' });
});

test('each value in its Format and Decimals, beside the user\'s words', () => {
  const values = [value({ decimals: '1' }), value({ format: 'short' }), value({ format: 'bare' })];
  const readings = [reading({ short: '€189.84' }), reading({ number: 12345 }), reading({ number: 21.5, unit: '°C' })];
  assert.equal(shown(slot('{1} {2} {3}', values), readings), '€189.8 12.3k 21.5', 'all 19 bytes of the middle');
  assert.equal(shown(slot('{{x}} {1}', values), readings), '{x} €189.8', 'two braces write one');
  assert.equal(shown(slot('  {1}  ', values), readings), '€189.8', 'no blank at either end');
});

test('no control byte of the user\'s words goes to the watch: the marks are the only ones', () => {
  const text = pluginText.bakeSlot(slot('a\u001db\u0001{1}', [value({})]), [reading({ number: 3 })], MID, {}, NOW).text;
  assert.equal(text, 'ab3');
});

test('-- for a value with no reading, and for a token of no value; -- alone while none is read', () => {
  const values = [value({}), value({})];
  assert.equal(shown(slot('{1} {2} {3}', values), [reading({ number: 1 }), null]), '1 -- --');
  assert.equal(shown(slot('Hi {1}', values), [null, null]), '--', 'none read: -- alone, not the words');
  assert.equal(shown(slot('Hi', values), [reading({ number: 1 })]), 'Hi', 'words alone, while a value is read');
  assert.equal(shown(slot('{1}', []), []), '--', 'no value at all');
});

test('the fit: numbers drop a decimal first, then their units', () => {
  const values = [value({}), value({})];
  assert.equal(shown(slot('{1}', values), [reading({ number: 21.456, unit: '°C' })], EDGE), '21.46°C');
  assert.equal(shown(slot('{1}', values), [reading({ number: 21.46, unit: '°C' })], EDGE), '21.46°C',
    'Auto writes the digits as the plugin sent them, where they fit');
  assert.equal(shown(slot('{1}', values), [reading({ number: 12345, unit: 'kWh' })], EDGE), '12345', 'a unit left off');
  assert.equal(shown(slot('{1}', values), [reading({ number: 1234.56, unit: 'kWh' })], EDGE), '1235 kWh');
  assert.equal(shown(slot('{1} {2}', values), [reading({ number: 1.25 }), reading({ number: 2.75 })], 7), '1.3 2.8',
    'each drops one in turn, from the last');
  assert.equal(shown(slot('{1} {2}', values), [reading({ number: 1.25 }), reading({ number: 2.75 })], 6), '1.3 3');
});

test('the fit: then the longest text value is cut, an ellipsis after it, then the words from the end', () => {
  const values = [value({}), value({})];
  const long = reading({ long: 'Next: design review with the whole team' });
  assert.equal(shown(slot('{1}', values), [long], EDGE), 'Next…');
  assert.equal(shown(slot('At {1} {2}', values), [long, reading({ short: 'LTE' })], MID), 'At Next: des… LTE');
  assert.equal(shown(slot('Lights in the hall {1}', values), [reading({ short: 'on' })], MID), 'Lights in the ha on',
    'words cut from the end, keeping their blank before the value');
  assert.equal(shown(slot('Tide {1}', [value({ format: 'until' })]), [reading({ time: NOW + 80 * MINUTE })], EDGE),
    'T 1h20\'', 'a mark is never cut');
});

test('the fit: where no cut makes it fit, the tokens drop from the end, and the last is cut as one value alone', () => {
  const values = [value({}), value({}), value({})];
  const numbers = [reading({ number: 123 }), reading({ number: 456 }), reading({ number: 789 })];
  assert.equal(shown(slot('{1} {2} {3}', values), numbers, EDGE), '123 456', 'no cut runs two values into one');
  assert.equal(shown(slot('Hi {1} lo {2}', values), [reading({ number: 12345 }), reading({ number: 67890 })], 9),
    'Hi 12345', 'the words before a token drop with it');
  assert.equal(shown(slot('{1} {2}', values), [reading({ short: 'Alpha' }), reading({ short: 'Gamma' })], 5), 'Alpha',
    'a cut that would leave less than a character and its ellipsis');
  assert.equal(shown(slot('{1}', values), [reading({ number: 123456789 })], EDGE), '12345…');
  assert.equal(shown(slot('Rooms {1}', values), [reading({ number: 123456789 })], EDGE), '12345…', 'the words go first');
});

test('what the bake sends always fits the slot\'s bytes, its marks written at their widest', () => {
  const values = [value({ format: 'until' }), value({}), value({ format: 'until' }), value({})];
  const readings = [reading({ time: NOW + 3 * MINUTE }), reading({ long: 'A long way to the harbour' }),
    reading({ time: Date.UTC(2026, 11, 1), short: 'All day' }), reading({ number: 99.999, unit: 'ppm' })];
  ['{1}', '{1} {2}', 'Next {3} and {1}, {4} {2}', 'x{1}x{2}x{3}x{4}x'].forEach((text) => {
    [EDGE, MID].forEach((cap) => {
      const sent = pluginText.bakeSlot(slot(text, values), readings, cap, {}, NOW).text;
      assert.ok(pluginText.roomOf(sent) <= cap, text + ' at ' + cap + ': ' + JSON.stringify(sent));
      assert.ok(utf8.byteLength(sent) <= cap);
    });
  });
});

test('the icon: the first value on or off turns it; the Icon look sends no text while it is read', () => {
  const values = [value({}), value({})];
  const both = { look: 'both', icon: 'wifi' };
  const on = reading({ state: true });
  const off = reading({ state: false });
  const number = reading({ number: 4 });
  assert.equal(pluginText.bakeSlot(slot('{2}', values, both), [number, on], MID, {}, NOW).icon, I.PV_WIFI);
  assert.equal(pluginText.bakeSlot(slot('{2}', values, both), [number, off], MID, {}, NOW).icon, I.PV_WIFI_OFF);
  assert.equal(pluginText.bakeSlot(slot('{1}', values, both), [number, null], MID, {}, NOW).icon, I.PV_WIFI_OFF,
    'none on or off: its off form');
  assert.equal(pluginText.bakeSlot(slot('{1}', values), [on], MID, {}, NOW).icon, I.PLUGIN_TEXT, 'the Text look');
  const alone = { look: 'icon', icon: 'wifi' };
  assert.deepEqual(pluginText.bakeSlot(slot('{1}', values, alone), [number, on], MID, {}, NOW), { text: '', icon: I.PV_WIFI });
  assert.deepEqual(pluginText.bakeSlot(slot('{1}', values, alone), [null, null], MID, {}, NOW),
    { text: '--', icon: I.PV_WIFI_OFF }, 'unread: --, so its off form is not a value that is off');
});
