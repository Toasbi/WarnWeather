'use strict';
// How a Plugin value's reading is written (value-format.js): its shape and the formats it
// offers, its decimals, the short form of a number, a moment's formats and Time until.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vf = require('../../../src/pkjs/status-bars/domain/value-format.js');
const pv = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const { reading } = require('../../helpers/plugin-host.js');
const { inZone } = require('../../helpers/in-zone.js');

const MIN = 60 * 1000;
// Saturday 28 November 2026, noon on the phone's clock.
const NOW = new Date(2026, 10, 28, 12, 0).getTime();
const H12 = { axisTimeFormat: '12h', timeShowAmPm: true };
// The watch's countdown (src/c/appendix/time_until.h) and its host test, whose tables the page's
// twin is held to: what the settings page shows is what the watch writes.
const ROOT = path.join(__dirname, '..', '..', '..');
const C_HEADER = fs.readFileSync(path.join(ROOT, 'src', 'c', 'appendix', 'time_until.h'), 'utf8');
const C_TEST = fs.readFileSync(path.join(ROOT, 'test', 'c', 'time_until_test.c'), 'utf8');

/**
 * @param {string} name A table of test/c/time_until_test.c: MINUTES or DAYS.
 * @returns {Array<Array>} Its rows: the count, and the text the watch writes for it.
 */
function watchTable(name) {
  const body = new RegExp(name + '\\[\\] = \\{([\\s\\S]*?)\\};').exec(C_TEST);
  assert.ok(body, name + ' missing from time_until_test.c');
  const rows = Array.from(body[1].matchAll(/\{\s*([-\d\s*+]+?),\s*"([^"]*)"\s*\}/g));
  assert.ok(rows.length > 3, name + ' has no rows');
  return rows.map(([, sum, text]) => [sum.split('+').reduce((total, term) =>
    total + term.split('*').reduce((product, factor) => product * Number(factor), 1), 0), text]);
}

/**
 * @param {Object} fields A reading's fields. @param {string} format A format code.
 * @param {string} [dec] A Decimals choice, As sent by default.
 * @returns {string} The value's text in a middle slot (19 B), at NOW, on a 24 hour clock.
 */
function written(fields, format, dec) {
  return vf.valueText(reading(fields), format, dec || '', 19, {}, NOW);
}

test('a reading\'s shape and the formats its value offers, Auto first', () => {
  const rows = [
    [{ number: 1240, unit: 'ppm' }, 'number', ['', 'bare', 'short']],
    [{ number: 1240 }, 'number', ['', 'short'], 'bare only beside a unit'],
    [{ number: 83, unit: '%' }, 'percent', ['', 'bare']],
    [{ short: '+0.39%' }, 'percent', ['', 'bare'], 'a number written as text, as Stocks sends it'],
    [{ short: '83 %' }, 'percent', ['', 'bare']],
    [{ short: '€189.84' }, 'currency', ['', 'bare', 'short']],
    [{ short: '-€2.31' }, 'currency', ['', 'bare', 'short']],
    [{ short: '+CHF 0.09' }, 'currency', ['', 'bare', 'short']],
    [{ short: '189,84 €' }, 'currency', ['', 'bare', 'short']],
    [{ short: '21.5°C' }, 'number', ['', 'bare', 'short']],
    [{ time: new Date(2026, 10, 28, 14, 30).getTime() }, 'time', ['', 'hm', 'dhm', 'd', 'dmhm', 'until']],
    [{ short: '09:15', time: new Date(2026, 10, 29, 9, 15).getTime() }, 'time', vf.FORMATS.time],
    [{ short: 'All day', time: Date.UTC(2026, 10, 30) }, 'day', ['', 'd', 'until'], 'a day: 00:00 UTC beside words'],
    [{ time: Date.UTC(2026, 10, 30) }, 'time', vf.FORMATS.time, 'midnight UTC alone is a moment'],
    [{ short: '16:00', time: Date.UTC(2026, 11, 2) }, 'time', vf.FORMATS.time,
      'midnight UTC beside a clock time: a timed event, as the Calendar sends one starting at 16:00 in Los Angeles'],
    [{ short: 'Off', state: false }, 'state', ['']],
    [{ state: true }, 'state', ['']],
    [{ short: 'Partly cloudy' }, 'text', ['']],
    [{ short: 'Days left 12' }, 'text', [''], 'words before a number'],
    [{ short: '5G' }, 'text', [''], 'a unit stuck to a number'],
    [{ short: 'USD92.14' }, 'text', [''], 'a currency code without its blank'],
    [{ short: '1.234' }, 'text', [''], 'a number that may be 1234 or 1.234'],
    [{ short: '19.45' }, 'text', [''], 'a number that may be a clock time'],
    [{ long: 'A long text' }, 'text', ['']]
  ];
  rows.forEach(([fields, shape, formats, why]) => {
    const r = reading(fields);
    assert.equal(vf.shapeOf(r), shape, JSON.stringify(fields) + (why ? ': ' + why : ''));
    assert.deepEqual(vf.formatsOf(r), formats, JSON.stringify(fields));
    assert.equal(vf.takesDecimals(r), ['number', 'percent', 'currency'].indexOf(shape) !== -1, JSON.stringify(fields));
  });
  assert.equal(vf.shapeOf(null), null);
  assert.deepEqual(vf.formatsOf(null), ['']);
  assert.equal(vf.valueText(null, '', '', 19, {}, NOW), '--', 'no reading');
});

test('a number keeps the marks the plugin writes it with', () => {
  assert.deepEqual(vf.numberIn(reading({ short: '-€2.31' })),
    { value: -2.31, lead: '-€', trail: '', digits: '2.31', point: '.', group: '', fromText: true });
  assert.deepEqual(vf.numberIn(reading({ short: '1.234,56 €' })),
    { value: 1234.56, lead: '', trail: ' €', digits: '1.234,56', point: ',', group: '.', fromText: true });
  assert.deepEqual(vf.numberIn(reading({ short: '1,234,567' })),
    { value: 1234567, lead: '', trail: '', digits: '1,234,567', point: '.', group: ',', fromText: true });
  assert.deepEqual(vf.numberIn(reading({ number: -0.5, unit: '°C' })),
    { value: -0.5, lead: '-', trail: '°C', digits: '0.5', point: '.', group: '', fromText: false });
  assert.deepEqual(vf.numberIn(reading({ short: 'Good', number: 1240, unit: 'ppm' })).trail, ' ppm',
    'words beside a number: the number with its unit');
  assert.equal(vf.numberIn(reading({ short: 'Good' })), null);
  assert.equal(vf.numberIn(reading({ number: Infinity })), null);
});

test('the reading\'s number says what separators its text leaves open', () => {
  // '21.45' may be a clock time, '1.234' 1234 or 1.234: the number beside the text settles it.
  assert.deepEqual(vf.numberIn(reading({ short: '21.45 kg', number: 21.45 })),
    { value: 21.45, lead: '', trail: ' kg', digits: '21.45', point: '.', group: '', fromText: true });
  assert.deepEqual(vf.numberIn(reading({ short: '1.234', number: 1234 })),
    { value: 1234, lead: '', trail: '', digits: '1.234', point: ',', group: '.', fromText: true });
  assert.deepEqual(vf.numberIn(reading({ short: '-12,345', number: -12.345 })),
    { value: -12.345, lead: '-', trail: '', digits: '12,345', point: ',', group: '', fromText: true });
  assert.equal(vf.numberIn(reading({ short: '1.234', number: 12.34 })).fromText, false,
    'a number neither reading writes: the number with its unit');
  assert.equal(vf.numberIn(reading({ short: '21.45', number: -21.45 })).fromText, false, 'nor one of the other sign');
  assert.equal(vf.numberIn(reading({ short: '21.45 kg' })), null, 'no number: words');
  const rows = [
    [{ short: '21.45 kg', number: 21.45 }, '', '1', '21.5 kg'],
    [{ short: '21.45 kg', number: 21.45 }, 'bare', '0', '21'],
    [{ short: '1.234', number: 1.234 }, '', '2', '1.23'],
    [{ short: '1.234', number: 1234 }, '', '0', '1.234', 'its thousands set off as it sets them'],
    [{ short: '1.234', number: 1234 }, '', '1', '1.234,0'],
    [{ short: '19.45', number: 1945 }, '', '0', '19.45', 'neither: the text as sent'],
    [{ short: '21.45 kg' }, '', '1', '21.45 kg', 'no number: the text as sent']
  ];
  rows.forEach(([fields, format, dec, text, why]) => {
    assert.equal(written(fields, format, dec), text, JSON.stringify(fields) + ' ' + (format || 'Auto') + ' '
      + (dec || 'As sent') + (why ? ': ' + why : ''));
  });
  assert.deepEqual(vf.formatsOf(reading({ short: '21.45 kg', number: 21.45 })), ['', 'bare', 'short'],
    'its unit from the text');
});

test('Format and Decimals write a number, its marks and sign kept', () => {
  const rows = [
    // Auto with each Decimals: As sent is the plugin's digits (canvas round 33's chips).
    [{ short: '+1.23%' }, '', '', '+1.23%'],
    [{ short: '+1.23%' }, '', '0', '+1%'],
    [{ short: '+1.23%' }, '', '1', '+1.2%'],
    [{ short: '+1.23%' }, '', '2', '+1.23%'],
    [{ short: '+1.23%' }, '', '3', '+1.230%', 'more decimals than sent'],
    [{ short: '€189.84' }, '', '0', '€190'],
    [{ short: '189,84 €' }, '', '1', '189,8 €', 'the plugin\'s decimal comma'],
    [{ short: '$6,012.28' }, '', '0', '$6,012', 'its thousands set off as it sets them'],
    [{ short: '$9,999.5' }, '', '0', '$10,000', 'a carry into a new group'],
    [{ short: 'CHF 92.14' }, '', '1', 'CHF 92.1'],
    [{ number: 1240, unit: 'ppm' }, '', '', '1240 ppm'],
    [{ number: 21.46, unit: '°C' }, '', '', '21.46°C', 'As sent: no rounding of its own'],
    [{ number: 0.1 + 0.2 }, '', '', '0.3', 'without a float\'s noise'],
    // Half away from zero, on the digits as written.
    [{ number: 2.345 }, '', '2', '2.35'],
    [{ number: -2.345 }, '', '2', '-2.35'],
    [{ number: 1.005 }, '', '2', '1.01'],
    [{ number: 0.125 }, '', '2', '0.13'],
    // No sign where the digits write a zero.
    [{ number: -0.3, unit: '°C' }, '', '0', '0°C'],
    [{ short: '+0.04%' }, '', '1', '0.0%', 'nor a plus'],
    [{ short: '-€0.004' }, '', '2', '€0.00', 'a currency kept'],
    [{ short: '-0.04%' }, 'bare', '1', '0.0'],
    [{ number: -0.3 }, 'short', '0', '0'],
    [{ number: -0.3 }, '', '', '-0.3', 'As sent: its sign kept'],
    // Bare: the number alone, its sign kept.
    [{ short: '+0.39%' }, 'bare', '', '+0.39'],
    [{ short: '-€2.31' }, 'bare', '', '-2.31'],
    [{ short: '€189.84' }, 'bare', '0', '190'],
    [{ number: 1240, unit: 'ppm' }, 'bare', '', '1240'],
    // Short: thousands and millions, the sign kept.
    [{ number: 1240, unit: 'ppm' }, 'short', '', '1.2k', 'the unit left out (canvas AltNumberValue)'],
    [{ short: '$6,012.28' }, 'short', '', '6k'],
    [{ short: '-$23,450.00' }, 'short', '', '-23.5k'],
    [{ short: '1.234.567,8' }, 'short', '', '1,2M', 'the plugin\'s decimal comma'],
    // A format the shape does not offer writes Auto.
    [{ number: 1240 }, 'bare', '', '1240'],
    [{ short: '+0.39%' }, 'short', '', '+0.39%'],
    [{ short: '+0.39%' }, 'hm', '', '+0.39%'],
    // The plugin's words beside its number: Auto prints them, the number's formats the number.
    [{ short: 'Good', number: 1240, unit: 'ppm' }, '', '0', 'Good'],
    [{ short: 'Good', number: 1240, unit: 'ppm' }, 'bare', '', '1240'],
    [{ short: 'Good', number: 1240, unit: 'ppm' }, 'short', '', '1.2k']
  ];
  rows.forEach(([fields, format, dec, text, why]) => {
    assert.equal(written(fields, format, dec), text, JSON.stringify(fields) + ' ' + (format || 'Auto') + ' '
      + (dec || 'As sent') + (why ? ': ' + why : ''));
  });
});

test('the short form from 1,000 up, half away from zero, with a carry into the next unit', () => {
  const rows = [
    [999, '', '999'], [999.5, '', '999.5'], [999.5, '0', '1k', 'a rounding up to a thousand'],
    [1000, '', '1k'], [1240, '', '1.2k'], [1250, '', '1.3k'], [5000, '', '5k'], [12345, '', '12.3k'],
    [99949, '', '99.9k'], [99950, '', '100k'], [123456, '', '123k'], [999499, '', '999k'],
    [999950, '', '1M', '999.95k rounds to a thousand of them'], [2345678, '', '2.3M'], [123456789, '', '123M'],
    [1e9, '', '1000M'],
    // Fixed decimals, the canvas' chips for 1,240: 1k, 1.2k, 1.24k.
    [1240, '0', '1k'], [1240, '1', '1.2k'], [1240, '2', '1.24k'], [5000, '1', '5.0k'], [999950, '1', '1.0M'],
    [12.5, '0', '13']
  ];
  rows.forEach(([n, dec, text, why]) => {
    assert.equal(vf.shortNumber(n, dec), text, n + ' ' + (dec || 'As sent') + (why ? ': ' + why : ''));
  });
  assert.equal(vf.shortNumber(1240, '', ','), '1,2k', 'a decimal comma');
});

test('a moment in each time format, on the user\'s clock', () => {
  const at = { time: new Date(2026, 10, 28, 14, 30).getTime() };
  const formats = { hm: '14:30', dhm: 'Sat 14:30', d: '28 Nov', dmhm: '28 Nov 14:30', until: '2h30\'' };
  Object.keys(formats).forEach((format) => assert.equal(written(at, format), formats[format], format));
  assert.equal(vf.valueText(reading(at), 'dmhm', '', 19, H12, NOW), '28 Nov 2:30p', 'a 12 hour clock');
  assert.equal(vf.valueText(reading(at), 'dhm', '', 8, H12, NOW), 'Sat 2:30p', 'whole, whatever the slot');
});

test('Auto writes a moment, a state and words as the slot prints them alone', () => {
  const tomorrow = new Date(2026, 10, 29, 9, 15).getTime();
  const nextWeek = new Date(2026, 11, 5, 9, 15).getTime();
  assert.equal(written({ time: new Date(2026, 10, 28, 14, 30).getTime() }, ''), '14:30', 'today');
  assert.equal(written({ time: tomorrow }, ''), 'Sun 9:15', 'across midnight');
  assert.equal(written({ time: nextWeek }, ''), '9:15 5 Dec', 'a week on');
  assert.equal(vf.valueText(reading({ time: nextWeek }), '', '', 8, {}, NOW), '5 Dec', 'a side slot\'s form');
  [{ time: tomorrow }, { short: '09:15', time: tomorrow }, { short: 'All day', time: Date.UTC(2026, 10, 29) },
    { short: 'Off', state: false }, { state: true }, { short: 'Partly cloudy' }, { long: 'Long words' }]
    .forEach((fields) => [8, 19].forEach((cap) => {
      assert.equal(vf.valueText(reading(fields), '', '', cap, {}, NOW), pv.unfitText(reading(fields), cap, {}, NOW),
        JSON.stringify(fields) + ' at ' + cap + ' B');
    }));
  assert.equal(written({ short: 'Partly cloudy and windy all day' }, ''), 'Partly cloudy and windy all day',
    'whole: the slot\'s text fits its values together');
});

test('a day in its formats: its date, and Time until by the calendar', () => {
  const day = (y, m, d) => ({ short: 'All day', time: Date.UTC(y, m, d) });
  assert.equal(written(day(2026, 10, 29), 'd'), '29 Nov');
  [[day(2026, 10, 28), 'today'], [day(2026, 10, 29), 'tomorrow'], [day(2026, 11, 1), '3d'], [day(2026, 10, 27), 'done']]
    .forEach(([fields, text]) => assert.equal(written(fields, 'until'), text, text));
  assert.equal(written(day(2026, 10, 29), ''), 'Sun', 'Auto as the slot prints it');
  // West of UTC an all-day event's 00:00 UTC is the evening before on the phone's clock: the day
  // is the one in UTC.
  const got = inZone('America/Los_Angeles', { vf: require.resolve('../../../src/pkjs/status-bars/domain/value-format.js') },
    (m) => [m.vf.valueText({ short: 'All day', time: Date.UTC(2026, 10, 29) }, 'until', '', 19, {},
      new Date(2026, 10, 28, 20, 0).getTime()),
    m.vf.valueText({ short: 'All day', time: Date.UTC(2026, 10, 29) }, 'd', '', 19, {}, 0)]);
  assert.deepEqual(got, ['tomorrow', '29 Nov']);
});

test('Time until counts whole minutes as the watch ticks them', () => {
  watchTable('MINUTES').forEach(([minutes, text]) => assert.equal(vf.untilText(minutes), text, String(minutes)));
  assert.equal(vf.untilText(-30, 60), 'now', 'within its now window');
  assert.equal(vf.untilText(-60, 60), 'done', 'after it');
  // The minutes from now's minute to the moment's.
  const at = new Date(2026, 10, 28, 14, 30).getTime();
  assert.equal(vf.untilMinutes(at, at - 1000), 1, 'a second before its minute');
  assert.equal(vf.untilMinutes(at, at + 20 * 1000), 0, 'within its minute');
  assert.equal(vf.untilMinutes(at + 30 * 1000, at - 20 * 1000), 1, 'half a minute in is still its minute');
  assert.equal(vf.untilMinutes(at, at - 80 * MIN), 80);
  watchTable('DAYS').forEach(([days, text]) => assert.equal(vf.dayUntilText(days), text, String(days)));
});

test('the widest Time until texts are the widest each counts to', () => {
  // The watch keeps room for the widest a mark writes (TIME_UNTIL_TEXT_MAX), a day's.
  const max = Number(/#define TIME_UNTIL_TEXT_MAX (\d+)/.exec(C_HEADER)[1]);
  assert.equal(vf.WIDEST_UNTIL.day.length, max);
  assert.ok(vf.WIDEST_UNTIL.time.length <= max);
  for (let minutes = -2; minutes <= 400 * 1440; minutes += minutes < 3000 ? 1 : 997) {
    assert.ok(vf.untilText(minutes).length <= vf.WIDEST_UNTIL.time.length, String(minutes));
  }
  for (let days = -2; days <= 400; days++) {
    assert.ok(vf.dayUntilText(days).length <= vf.WIDEST_UNTIL.day.length, String(days));
  }
});
