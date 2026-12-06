'use strict';
// test/status-bars/domain/status-pair.test.js — the two-value slots' presentation (src/pkjs/status-bars/domain/status-pair.js):
// Temperature 'both' (actual / feels-like) and UV 'both' (now / the peak ahead), plus the
// UV next-day mark in 'max' mode, and Today's high and low. Node-only (ES6 allowed here; the module is ES5).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const pair = require('../../../src/pkjs/status-bars/domain/status-pair.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const wire = require('../../../src/pkjs/alerts/domain/status-wire.js');
const utf8 = require('../../../src/pkjs/lib/utf8.js');

const EDGE = catalog.CAPS.EDGE_TEXT_MAX;   // 8
const MID = catalog.CAPS.MID_TEXT_MAX;     // 19
const RAQUO = '»';
const MIDDOT = '·';

const bytes = (s) => Buffer.byteLength(s, 'utf8');
const uvNow = (now, peak) => ({ now, peak, nextDay: false });
const uvTomorrow = (now, peak) => ({ now, peak, nextDay: true });

// --- the contract the settings page builds its pickers from -------------------

test('the preset tables hold exactly the contract values', () => {
  assert.deepEqual(Object.keys(pair.SEPARATORS).sort(),
    ['bar', 'brackets', 'dot', 'slash'],
    "'custom' is the fifth separator value and deliberately not a table row");
  // Spacing is the toggle's job, over every preset alike: a table row that carried
  // its own space would print doubled ones when spaced.
  for (const key of Object.keys(pair.SEPARATORS)) {
    assert.doesNotMatch(pair.SEPARATORS[key].mid + pair.SEPARATORS[key].end, / /, key);
  }
  assert.deepEqual(Object.keys(pair.NEXT_DAY_MARKS).sort(),
    ['gt', 'none', 'plus', 'raquo', 'star']);
  assert.equal(pair.UV_NEXT_DAY, RAQUO, 'the default mark is still the »');
  assert.equal(pair.NEXT_DAY_MARKS.raquo.pre, pair.UV_NEXT_DAY);
  assert.equal(pair.CUSTOM_MAX_CHARS, 2);
});

test('defaultSeparator: the bar for temperature, the watch battery and the high and low, the slash for every other pair', () => {
  assert.equal(pair.defaultSeparator('temp'), 'bar');
  assert.equal(pair.defaultSeparator('battery'), 'bar');
  assert.equal(pair.defaultSeparator('highLow'), 'bar', 'the owner: "by default its |"');
  for (const prefix of ['uv', 'wind', 'gust', 'aqi']) {
    assert.equal(pair.defaultSeparator(prefix), 'slash', prefix);
  }
  for (const bogus of [undefined, null, '', 'constructor', '__proto__', 'toString', 7]) {
    assert.equal(pair.defaultSeparator(bogus), 'slash', String(bogus));
  }
  assert.deepEqual(pair.DEFAULT_SEPARATOR, { temp: 'bar', battery: 'bar', highLow: 'bar' });
  for (const key of Object.keys(pair.DEFAULT_SEPARATOR)) {
    assert.ok(Object.prototype.hasOwnProperty.call(pair.SEPARATORS, pair.DEFAULT_SEPARATOR[key]),
      key + ': a default is a preset');
    assert.equal(bytes(pair.SEPARATORS[pair.DEFAULT_SEPARATOR[key]].mid), 1,
      key + ': one byte, so the last resort fits wherever the slash did');
  }
});

// --- absent keys: temperature's bar, and the day-max text byte for byte ----------

test('absent settings print the bar for temperature and the pre-feature UV text byte for byte', () => {
  for (const settings of [{}, null, undefined, {
    tempSlotSeparator: undefined, tempSlotOrder: undefined, tempSlotSeparatorCustom: undefined,
    tempSlotSeparatorSpaced: undefined,
    uvSlotSeparator: undefined, uvSlotOrder: undefined, uvSlotSeparatorCustom: undefined,
    uvSlotSeparatorSpaced: undefined, uvSlotNextDayMark: undefined
  }, {
    tempSlotSeparator: null, tempSlotOrder: null, tempSlotSeparatorSpaced: null,
    uvSlotSeparator: null, uvSlotOrder: null, uvSlotSeparatorSpaced: null,
    uvSlotNextDayMark: null
  }, {
    tempSlotSeparatorSpaced: false, uvSlotSeparatorSpaced: false
  }]) {
    for (const cap of [EDGE, MID, undefined]) {
      const what = JSON.stringify(settings) + ' cap ' + cap;
      assert.equal(pair.formatTempPair('12', '10', settings, cap), '12|10', what);
      assert.equal(pair.formatTempPair('-12', '-10', settings, cap), '-12|-10', what);
      assert.equal(pair.formatPeak('uv', uvNow(3, 7), settings, cap), '3/7', what);
      assert.equal(pair.formatPeak('uv', uvTomorrow(5, 6), settings, cap), '5/' + RAQUO + '6', what);
      assert.equal(pair.formatPeak('uv', uvTomorrow(null, 6), settings, cap), RAQUO + '6', what);
      assert.equal(pair.formatPeak('uv', uvNow(null, 7), settings, cap), '7', what);
      assert.equal(pair.formatPeak('uv', uvNow(3, null), settings, cap), '3', what);
    }
  }
  // The exact bytes, not merely an equal-looking string: » is U+00BB, C2 BB in UTF-8.
  assert.deepEqual(utf8.encode(pair.formatPeak('uv', uvTomorrow(5, 6), {}, EDGE)),
    [0x35, 0x2F, 0xC2, 0xBB, 0x36]);
  assert.deepEqual(utf8.encode(pair.formatTempPair('-12', '-10', {}, EDGE)),
    [0x2D, 0x31, 0x32, 0x7C, 0x2D, 0x31, 0x30], "'-12|-10': 7 bytes, like '-12/-10'");
});

// --- every separator x spacing x order --------------------------------------------

const TEMP_CASES = [
  // [separator, custom, [actual first, feels first] tight, [...] spaced]
  ['slash', undefined, ['12/10', '10/12'], ['12 / 10', '10 / 12']],
  ['brackets', undefined, ['12(10)', '10(12)'], ['12 (10)', '10 (12)']],
  ['dot', undefined, ['12' + MIDDOT + '10', '10' + MIDDOT + '12'],
    ['12 ' + MIDDOT + ' 10', '10 ' + MIDDOT + ' 12']],
  ['bar', undefined, ['12|10', '10|12'], ['12 | 10', '10 | 12']],
  ['custom', '~', ['12~10', '10~12'], ['12 ~ 10', '10 ~ 12']],
  // A custom separator's own spaces are kept and never doubled.
  ['custom', ', ', ['12, 10', '10, 12'], ['12 , 10', '10 , 12']],
  ['custom', ' -', ['12 -10', '10 -12'], ['12 - 10', '10 - 12']]
];

test('temp: every separator, tight and spaced, in both orders', () => {
  for (const [sep, custom, tight, spaced] of TEMP_CASES) {
    for (const [flag, want] of [[undefined, tight], [false, tight], [true, spaced]]) {
      for (const cap of [EDGE, MID]) {
        const base = { tempSlotSeparator: sep, tempSlotSeparatorCustom: custom,
          tempSlotSeparatorSpaced: flag };
        const what = `${sep} ${JSON.stringify(custom)} spaced=${flag} cap ${cap}`;
        assert.equal(pair.formatTempPair('12', '10', base, cap), want[0],
          what + ': absent order is actual first');
        assert.equal(pair.formatTempPair('12', '10',
          Object.assign({ tempSlotOrder: 'actual' }, base), cap), want[0], what);
        assert.equal(pair.formatTempPair('12', '10',
          Object.assign({ tempSlotOrder: 'feels' }, base), cap), want[1], what);
      }
    }
  }
});

const UV_CASES = [
  // [separator, custom, [now first, max first] tight, [...] spaced] for now 3, peak 7
  ['slash', undefined, ['3/7', '7/3'], ['3 / 7', '7 / 3']],
  ['brackets', undefined, ['3(7)', '7(3)'], ['3 (7)', '7 (3)']],
  ['dot', undefined, ['3' + MIDDOT + '7', '7' + MIDDOT + '3'],
    ['3 ' + MIDDOT + ' 7', '7 ' + MIDDOT + ' 3']],
  ['bar', undefined, ['3|7', '7|3'], ['3 | 7', '7 | 3']],
  ['custom', '~', ['3~7', '7~3'], ['3 ~ 7', '7 ~ 3']],
  ['custom', ', ', ['3, 7', '7, 3'], ['3 , 7', '7 , 3']]
];

test('uv: every separator, tight and spaced, in both orders', () => {
  for (const [sep, custom, tight, spaced] of UV_CASES) {
    for (const [flag, want] of [[undefined, tight], [false, tight], [true, spaced]]) {
      for (const cap of [EDGE, MID]) {
        const base = { uvSlotSeparator: sep, uvSlotSeparatorCustom: custom,
          uvSlotSeparatorSpaced: flag };
        const what = `${sep} ${JSON.stringify(custom)} spaced=${flag} cap ${cap}`;
        assert.equal(pair.formatPeak('uv', uvNow(3, 7), base, cap), want[0],
          what + ': absent order is now first');
        assert.equal(pair.formatPeak('uv', uvNow(3, 7),
          Object.assign({ uvSlotOrder: 'now' }, base), cap), want[0], what);
        assert.equal(pair.formatPeak('uv', uvNow(3, 7),
          Object.assign({ uvSlotOrder: 'max' }, base), cap), want[1], what);
      }
    }
  }
});

test('spaceAround: one space each side, never doubled, none inside a bracket', () => {
  const sp = (mid, end) => pair.spaceAround({ mid, end: end || '' });
  assert.deepEqual(sp('/'), { mid: ' / ', end: '' });
  assert.deepEqual(sp(MIDDOT), { mid: ' ' + MIDDOT + ' ', end: '' });
  assert.deepEqual(sp('(', ')'), { mid: ' (', end: ')' }, "'12 (10)', never '12 ( 10 )'");
  assert.deepEqual(sp(', '), { mid: ' , ', end: '' }, 'a trailing space is kept, not doubled');
  assert.deepEqual(sp(' -'), { mid: ' - ', end: '' }, 'a leading space is kept, not doubled');
  assert.deepEqual(sp(' '), { mid: ' ', end: '' }, 'a lone space is already spaced');
  assert.deepEqual(sp('  '), { mid: '  ', end: '' });
});

test('the two kinds read their own keys, never each other\'s', () => {
  const tempStyled = { tempSlotSeparator: 'brackets', tempSlotOrder: 'feels',
    tempSlotSeparatorSpaced: true };
  assert.equal(pair.formatPeak('uv', uvNow(3, 7), tempStyled, MID), '3/7');
  const uvStyled = { uvSlotSeparator: 'brackets', uvSlotOrder: 'max',
    uvSlotSeparatorCustom: 'x', uvSlotSeparatorSpaced: true };
  assert.equal(pair.formatTempPair('12', '10', uvStyled, MID), '12|10');
});

test('the custom text is read only while the separator is custom', () => {
  assert.equal(pair.formatTempPair('12', '10',
    { tempSlotSeparator: 'bar', tempSlotSeparatorCustom: 'x' }, MID), '12|10');
  assert.equal(pair.formatTempPair('12', '10',
    { tempSlotSeparator: 'bar', tempSlotSeparatorCustom: 'x', tempSlotSeparatorSpaced: true },
    MID), '12 | 10');
  assert.equal(pair.formatTempPair('12', '10',
    { tempSlotSeparatorCustom: 'x' }, MID), '12|10', 'absent separator = the bar');
  assert.equal(pair.formatPeak('uv', uvNow(3, 7), { uvSlotSeparatorCustom: 'x' }, MID), '3/7',
    'absent separator = the slash');
});

// --- the UV next-day mark ------------------------------------------------------

const MARKS = [
  // [mark, marked peak 6]
  [undefined, RAQUO + '6'],
  ['raquo', RAQUO + '6'],
  ['gt', '>6'],
  ['plus', '+6'],
  ['star', '6*'],
  ['none', '6']
];

test('every next-day mark, alone in max mode and paired in both', () => {
  for (const [mark, marked] of MARKS) {
    const s = { uvSlotNextDayMark: mark };
    assert.equal(pair.formatPeak('uv', uvTomorrow(null, 6), s, EDGE), marked, 'max: ' + mark);
    assert.equal(pair.formatPeak('uv', uvTomorrow(5, 6), s, EDGE), '5/' + marked, 'both: ' + mark);
    assert.equal(pair.formatPeak('uv', uvTomorrow(5, 6),
      Object.assign({ uvSlotOrder: 'max' }, s), EDGE), marked + '/5', 'both, max first: ' + mark);
    assert.equal(pair.formatPeak('uv', uvTomorrow(5, 6),
      Object.assign({ uvSlotSeparatorSpaced: true }, s), MID), '5 / ' + marked,
      'the mark rides with the peak whatever the spacing: ' + mark);
    assert.equal(pair.formatPeak('uv', uvTomorrow(5, 6),
      Object.assign({ uvSlotSeparator: 'brackets' }, s), MID), '5(' + marked + ')',
      'the mark rides with the peak whatever the separator: ' + mark);
  }
});

test('today\'s peak is never marked, whatever the mark setting', () => {
  for (const [mark] of MARKS) {
    const s = { uvSlotNextDayMark: mark };
    assert.equal(pair.formatPeak('uv', uvNow(null, 7), s, EDGE), '7', mark);
    assert.equal(pair.formatPeak('uv', uvNow(3, 7), s, EDGE), '3/7', mark);
  }
});

test('markNextDay: an unknown or inherited-looking value is the default »', () => {
  for (const bogus of ['sparkle', '', 'constructor', '__proto__', 'toString', 7, {}]) {
    assert.equal(pair.markNextDay('6', bogus), RAQUO + '6', String(bogus));
  }
});

// --- the fit rule ----------------------------------------------------------------

test('fit rule: the contract\'s worst cases at the edge cap', () => {
  const t = (sep, order, spaced, cap) => pair.formatTempPair('-12', '-10',
    { tempSlotSeparator: sep, tempSlotOrder: order, tempSlotSeparatorSpaced: spaced }, cap);
  // 9 bytes: over the 8-byte edge slot, so the spaces go first...
  assert.equal(bytes('-12 / -10'), 9);
  assert.equal(t('slash', undefined, true, EDGE), '-12/-10');
  // ...and the user's separator stays: '-12(-10)' is exactly 8 bytes.
  assert.equal(bytes('-12(-10)'), EDGE);
  assert.equal(t('brackets', undefined, true, EDGE), '-12(-10)');
  assert.equal(t('brackets', undefined, false, EDGE), '-12(-10)');
  assert.equal(t('bar', undefined, true, EDGE), '-12|-10');
  // The dot spaced is 10 bytes, tight exactly 8 (U+00B7 is two bytes).
  assert.equal(bytes('-12' + MIDDOT + '-10'), EDGE);
  assert.equal(t('dot', undefined, true, EDGE), '-12' + MIDDOT + '-10', 'exactly at the cap stays');
  assert.equal(t('dot', undefined, false, EDGE), '-12' + MIDDOT + '-10');
  // Every step keeps the user's order.
  assert.equal(t('slash', 'feels', true, EDGE), '-10/-12');
  assert.equal(t('brackets', 'feels', true, EDGE), '-10(-12)');
  // Pairs that fit keep their spaces: 7 bytes.
  assert.equal(pair.formatTempPair('12', '10', { tempSlotSeparatorSpaced: true }, EDGE),
    '12 | 10');
  assert.equal(pair.formatTempPair('12', '10',
    { tempSlotSeparator: 'slash', tempSlotSeparatorSpaced: true }, EDGE), '12 / 10');
  assert.equal(pair.formatTempPair('12', '10',
    { tempSlotSeparator: 'brackets', tempSlotSeparatorSpaced: true }, EDGE), '12 (10)');
});

test('fit rule: the kind\'s default is the last resort, after the spaces are gone', () => {
  const s = (spaced) => ({ tempSlotSeparator: 'custom', tempSlotSeparatorCustom: 'ÿÿ',
    tempSlotSeparatorSpaced: spaced });
  // '12 ÿÿ 10' is 10 B, '12ÿÿ10' exactly 8: the spaces go, the separator stays.
  assert.equal(pair.formatTempPair('12', '10', s(true), EDGE), '12ÿÿ10');
  // '-12ÿÿ-10' is 10 B even tight: only now does temperature's default, the bar,
  // step in; the day-max kinds take the slash.
  assert.equal(pair.formatTempPair('-12', '-10', s(true), EDGE), '-12|-10');
  assert.equal(pair.formatTempPair('-12', '-10', s(false), EDGE), '-12|-10');
  assert.equal(pair.formatPeak('uv', uvTomorrow(11, 12), { uvSlotSeparator: 'custom',
    uvSlotSeparatorCustom: 'ÿÿ' }, EDGE), '11/' + RAQUO + '12', "'11ÿÿ»12' is 10 B: the slash");
  assert.equal(pair.joinPair('-12', '-10', 'custom', 'ÿÿ', false, EDGE, 'bar'), '-12|-10');
  assert.equal(pair.joinPair('-12', '-10', 'custom', 'ÿÿ', false, EDGE), '-12/-10',
    'no default passed: the slash');
});

test('fit rule: the middle slot has room for every preset, spaced or not', () => {
  const t = (sep, spaced) => pair.formatTempPair('-12', '-10',
    { tempSlotSeparator: sep, tempSlotSeparatorSpaced: spaced }, MID);
  assert.equal(t('slash', true), '-12 / -10');
  assert.equal(t('brackets', true), '-12 (-10)');
  assert.equal(t('brackets', false), '-12(-10)');
  assert.equal(t('dot', true), '-12 ' + MIDDOT + ' -10');
  assert.equal(pair.formatTempPair('-12', '-10',
    { tempSlotSeparator: 'custom', tempSlotSeparatorCustom: 'ÿÿ', tempSlotSeparatorSpaced: true },
    MID), '-12 ÿÿ -10', '12 bytes, the widest spaced custom pair, fits 19');
});

test('fit rule: UV keeps its order and its mark at every step', () => {
  const worst = uvTomorrow(11, 12);   // '11/»12' is 7 bytes
  const u = (extra) => pair.formatPeak('uv', worst, extra, EDGE);
  assert.equal(u({}), '11/' + RAQUO + '12');
  assert.equal(u({ uvSlotSeparatorSpaced: true }), '11/' + RAQUO + '12', "'11 / »12' is 9 B");
  assert.equal(u({ uvSlotSeparator: 'brackets' }), '11(' + RAQUO + '12)', "'11(»12)' is 8 B");
  assert.equal(u({ uvSlotSeparator: 'brackets', uvSlotSeparatorSpaced: true }),
    '11(' + RAQUO + '12)', "'11 (»12)' is 9 B: the spaces go, the brackets stay");
  assert.equal(u({ uvSlotSeparatorSpaced: true, uvSlotOrder: 'max' }), RAQUO + '12/11');
  assert.equal(u({ uvSlotSeparator: 'brackets', uvSlotSeparatorSpaced: true,
    uvSlotNextDayMark: 'gt', uvSlotOrder: 'max' }), '>12 (11)', "exactly 8 B and fits");
  // One-byte marks leave room the two-byte » does not.
  assert.equal(u({ uvSlotSeparatorSpaced: true, uvSlotNextDayMark: 'star' }), '11 / 12*');
  assert.equal(u({ uvSlotSeparator: 'dot' }), '11' + MIDDOT + RAQUO + '12', 'exactly 8 B');
  assert.equal(u({ uvSlotSeparator: 'dot', uvSlotSeparatorSpaced: true }),
    '11' + MIDDOT + RAQUO + '12', "'11 · »12' is 10 B");
  assert.equal(u({ uvSlotSeparator: 'custom', uvSlotSeparatorCustom: 'ÿÿ' }),
    '11/' + RAQUO + '12', "'11ÿÿ»12' is 10 B even tight");
  // ...and the middle slot takes them all.
  assert.equal(pair.formatPeak('uv', worst, { uvSlotSeparator: 'brackets', uvSlotSeparatorSpaced: true },
    MID), '11 (' + RAQUO + '12)');
});

test('fit rule: an absent cap is the narrow edge cap (withUnit\'s convention)', () => {
  assert.equal(pair.formatTempPair('-12', '-10', { tempSlotSeparatorSpaced: true }), '-12|-10');
  assert.equal(pair.joinPair('-12', '-10', 'slash', undefined, true), '-12/-10');
  assert.equal(pair.joinPair('12', '10', 'slash', undefined, true), '12 / 10');
});

test('fit rule: a wide custom separator falls back on the edge slot only', () => {
  const s = { tempSlotSeparator: 'custom', tempSlotSeparatorCustom: 'ÿÿ' };
  assert.equal(pair.formatTempPair('12', '10', s, EDGE), '12ÿÿ10', "'12ÿÿ10' is exactly 8 B");
  assert.equal(pair.formatTempPair('-12', '-10', s, EDGE), '-12|-10', "'-12ÿÿ-10' is 10 B");
  assert.equal(pair.formatTempPair('-12', '-10', s, MID), '-12ÿÿ-10');
});

/**
 * What the fit rule must return: the spaced form when asked for and it fits, else
 * the tight form when it fits, else the kind's default separator (`last`) --
 * nothing in between.
 */
function expectedFit(first, second, sep, custom, spaced, cap, last) {
  const spacedForm = pair.joinPair(first, second, sep, custom, true, 99, last);
  const tightForm = pair.joinPair(first, second, sep, custom, false, 99, last);
  if (spaced && bytes(spacedForm) <= cap) { return spacedForm; }
  if (bytes(tightForm) <= cap) { return tightForm; }
  return first + pair.SEPARATORS[last].mid + second;
}

test('no preset, spacing, order or mark ever needs the last-resort truncation on an edge slot', () => {
  // Every whole-degree pair the planet produces, both units' ranges, the widest custom
  // separator and every mark: what formatPeak/formatTempPair return must already fit, and
  // must be the spaced form, the tight form or the slash form -- never a clipped number.
  const seps = ['slash', 'brackets', 'dot', 'bar', 'custom'];
  for (let a = -62; a <= 140; a += 1) {
    const f = String(a), g = String(a - 9);
    for (const sep of seps) {
      for (const spaced of [false, true]) {
        for (const order of ['actual', 'feels']) {
          const text = pair.formatTempPair(f, g, { tempSlotSeparator: sep, tempSlotOrder: order,
            tempSlotSeparatorCustom: 'ÿÿ', tempSlotSeparatorSpaced: spaced }, EDGE);
          assert.ok(bytes(text) <= EDGE, `${text} (${sep}, ${spaced}, ${order})`);
          const first = order === 'feels' ? g : f, second = order === 'feels' ? f : g;
          assert.equal(text, expectedFit(first, second, sep, 'ÿÿ', spaced, EDGE, 'bar'),
            `${sep}, ${spaced}, ${order}`);
        }
      }
    }
  }
  for (let now = 0; now <= 15; now += 1) {
    for (let peak = 0; peak <= 15; peak += 1) {
      for (const sep of seps) {
        for (const spaced of [false, true]) {
          for (const order of ['now', 'max']) {
            for (const [mark] of MARKS) {
              const text = pair.formatPeak('uv', uvTomorrow(now, peak), { uvSlotSeparator: sep,
                uvSlotOrder: order, uvSlotNextDayMark: mark, uvSlotSeparatorSpaced: spaced,
                uvSlotSeparatorCustom: 'ÿÿ' }, EDGE);
              assert.ok(bytes(text) <= EDGE, `${text} (${sep}, ${spaced}, ${order}, ${mark})`);
              const marked = pair.markNextDay(String(peak), mark);
              const first = order === 'max' ? marked : String(now);
              const second = order === 'max' ? String(now) : marked;
              assert.equal(text, expectedFit(first, second, sep, 'ÿÿ', spaced, EDGE, 'slash'),
                `${sep}, ${spaced}, ${order}, ${mark}`);
            }
          }
        }
      }
    }
  }
});

// --- sanitizeCustom ----------------------------------------------------------------

test('sanitizeCustom keeps printable ASCII and printable Latin-1 only', () => {
  assert.equal(pair.sanitizeCustom('→'), '', 'an arrow is past Latin-1');
  assert.equal(pair.sanitizeCustom('a→b'), 'ab');
  assert.equal(pair.sanitizeCustom('😀'), '', 'emoji: both surrogates dropped');
  assert.equal(pair.sanitizeCustom('a😀b'), 'ab');
  assert.equal(pair.sanitizeCustom('°»'), '°»', 'Latin-1 kept');
  assert.equal(pair.sanitizeCustom('·'), '·');
  // The range edges. Each excluded edge leads, so it is judged before the
  // two-character cap is reached (trailing, it would never be looked at).
  assert.equal(pair.sanitizeCustom('\u007F\u001F ~'), ' ~', 'DEL and U+001F dropped');
  assert.equal(pair.sanitizeCustom('\u0100\u00A0\u00A1\u00FF'), '\u00A1\u00FF',
    'U+0100 and the no-break space dropped');
});

test('sanitizeCustom drops control characters, C0 and C1 alike', () => {
  assert.equal(pair.sanitizeCustom('\u0000'), '', 'a NUL would end the watch\'s C string');
  assert.equal(pair.sanitizeCustom('\u0001/\u0010'), '/', 'nor may a wind-sentinel byte ride in');
  assert.equal(pair.sanitizeCustom('\t-\n'), '-');
  assert.equal(pair.sanitizeCustom('\u0085\u009F'), '');
});

test('sanitizeCustom keeps the first two survivors and never trims', () => {
  assert.equal(pair.sanitizeCustom('abcdef'), 'ab');
  assert.equal(pair.sanitizeCustom(', '), ', ', 'spaces are meaningful');
  assert.equal(pair.sanitizeCustom(' -'), ' -');
  assert.equal(pair.sanitizeCustom('  '), '  ');
  assert.equal(pair.sanitizeCustom(' - '), ' -', 'the third character is cut');
  assert.equal(pair.sanitizeCustom('→a→b→c'), 'ab',
    'filtered first, then counted');
});

test('sanitizeCustom: a non-string is empty', () => {
  for (const v of [undefined, null, 5, true, {}, ['/'], function () { return '/'; }]) {
    assert.equal(pair.sanitizeCustom(v), '', String(v));
  }
});

test('an empty custom separator renders as the kind\'s default', () => {
  for (const custom of ['', undefined, null, 42, '→', '😀', '\u0000\u0001']) {
    assert.equal(pair.formatTempPair('12', '10',
      { tempSlotSeparator: 'custom', tempSlotSeparatorCustom: custom }, MID), '12|10',
      JSON.stringify(custom));
    assert.equal(pair.formatPeak('uv', uvTomorrow(5, 6),
      { uvSlotSeparator: 'custom', uvSlotSeparatorCustom: custom }, MID), '5/' + RAQUO + '6',
      JSON.stringify(custom));
  }
  // What survives sanitizing is used as-is.
  assert.equal(pair.formatTempPair('12', '10',
    { tempSlotSeparator: 'custom', tempSlotSeparatorCustom: '→:→' }, MID), '12:10');
});

test('an unknown separator value is the kind\'s default', () => {
  for (const bogus of ['wavy', '', 'constructor', '__proto__', 'hasOwnProperty', 3, {}]) {
    assert.equal(pair.joinPair('12', '10', bogus, 'x', false, MID), '12/10', String(bogus));
    assert.equal(pair.joinPair('12', '10', bogus, 'x', true, MID), '12 / 10', String(bogus));
    assert.equal(pair.formatTempPair('12', '10', { tempSlotSeparator: bogus }, MID), '12|10',
      String(bogus));
    assert.equal(pair.formatPeak('uv', uvNow(3, 7), { uvSlotSeparator: bogus }, MID), '3/7',
      String(bogus));
  }
  // A bogus default reads as the slash too.
  assert.equal(pair.joinPair('12', '10', 'wavy', 'x', false, MID, 'constructor'), '12/10');
});

// --- Today's high and low: marks, the user's separator, and its own fit ladder ----------
// The watch draws a triangle in each mark's place (status_text_marks.h), so a byte stands for it
// here: one each, the marks of the catalog.
const H = catalog.MARK_HIGH;
const L = catalog.MARK_LOW;
const DEG = '°';
const hl = (high, low, settings, cap, unit, nextDay) => pair.formatHighLow(high, low, settings, cap, unit, nextDay);

test('high and low: absent settings print the bar between the marked values, tight, bare', () => {
  assert.equal(hl('21', '11', {}, MID), H + '21|' + L + '11');
  assert.equal(hl('21', '11', undefined), H + '21|' + L + '11', 'no settings, no cap: the edge cap');
  assert.equal(bytes(H + L), 2, 'a byte for each mark');
});

test('high and low: every separator, tight and spaced, its own keys only', () => {
  const at = (separator, spaced, custom) => hl('21', '11', { highLowSlotSeparator: separator,
    highLowSlotSeparatorSpaced: spaced, highLowSlotSeparatorCustom: custom }, MID);
  assert.equal(at('slash'), H + '21/' + L + '11');
  assert.equal(at('brackets'), H + '21(' + L + '11)');
  assert.equal(at('dot'), H + '21' + MIDDOT + L + '11');
  assert.equal(at('bar'), H + '21|' + L + '11');
  assert.equal(at('custom', false, '~'), H + '21~' + L + '11');
  assert.equal(at('custom', false, ''), H + '21|' + L + '11', 'an empty custom: the bar');
  assert.equal(at('bar', true), H + '21 | ' + L + '11');
  assert.equal(at('brackets', true), H + '21 (' + L + '11)', 'the low sits inside the bracket');
  assert.equal(at('custom', true, ', '), H + '21 , ' + L + '11');
  // The Temperature's keys say nothing about it, and its own nothing about the Temperature's.
  assert.equal(hl('21', '11', { tempSlotSeparator: 'slash', tempSlotSeparatorSpaced: true }, MID), H + '21|' + L + '11');
  assert.equal(pair.formatTempPair('12', '10', { highLowSlotSeparator: 'slash' }, MID), '12|10');
});

test('high and low: the unit goes on both values, in the middle slot; never at an edge', () => {
  assert.equal(hl('21', '11', {}, MID, DEG), H + '21' + DEG + '|' + L + '11' + DEG);
  assert.equal(hl('-12', '-20', { highLowSlotSeparatorSpaced: true }, MID, DEG, true),
    RAQUO + H + '-12' + DEG + ' | ' + L + '-20' + DEG, 'the longest realistic form fits the middle');
  assert.equal(bytes(H + '8' + DEG + '|' + L + '2' + DEG), 9, 'the shortest pair with its units');
  ['8', '21', '-12'].forEach((v) => {
    assert.doesNotMatch(hl(v, v, {}, EDGE, DEG), new RegExp(DEG), v + ': an edge slot prints no unit');
  });
});

test('high and low: a pair too long drops its spaces, then its units, then its separator', () => {
  const spaced = { highLowSlotSeparatorSpaced: true };
  assert.equal(hl('21', '11', spaced, 13, DEG), H + '21' + DEG + ' | ' + L + '11' + DEG, '13 bytes: all of it');
  assert.equal(hl('21', '11', spaced, 12, DEG), H + '21' + DEG + '|' + L + '11' + DEG, 'the spaces go first');
  assert.equal(hl('21', '11', spaced, 10, DEG), H + '21|' + L + '11', 'then the units, the spaces gone for good');
  assert.equal(hl('21', '11', spaced, 6, DEG), H + '21' + L + '11', 'then the separator: the marks tell them apart');
  // At an edge slot's 8 bytes.
  assert.equal(hl('8', '2', spaced, EDGE), H + '8 | ' + L + '2', 'a short pair keeps its spaces');
  assert.equal(hl('21', '11', spaced, EDGE), H + '21|' + L + '11');
  assert.equal(hl('-12', '-20', {}, EDGE), H + '-12' + L + '-20', 'the contract\'s worst case, 8 bytes');
  assert.equal(hl('-12', '-20', { highLowSlotSeparator: 'brackets' }, EDGE), H + '-12' + L + '-20',
    'the closing bracket goes with its separator');
  assert.equal(hl('102', '85', {}, EDGE), H + '102|' + L + '85', 'a hot day in Fahrenheit');
});

test('high and low: tomorrow\'s pair keeps its » at every step, and goes without it only where nothing fits with it', () => {
  assert.equal(hl('18', '6', {}, MID, '', true), RAQUO + H + '18|' + L + '6');
  assert.equal(hl('18', '6', {}, MID, DEG, true), RAQUO + H + '18' + DEG + '|' + L + '6' + DEG);
  assert.equal(hl('21', '11', {}, EDGE, '', true), RAQUO + H + '21' + L + '11',
    'the separator goes before the »: 8 bytes');
  assert.equal(hl('-5', '-12', {}, EDGE, '', true), H + '-5|' + L + '-12',
    'too long for the » even with no separator: without it, the separator back where it fits');
  assert.equal(hl('-12', '-20', {}, EDGE, '', true), H + '-12' + L + '-20');
});

test('high and low: a slot too short for the pair in any form gets its high alone, within its cap', () => {
  assert.equal(hl('-12', '-20', {}, 6), H + '-12', 'the narrowest pair is 8 bytes: the high alone');
  assert.equal(hl('-12', '-20', { highLowSlotSeparatorSpaced: true }, 6, DEG), H + '-12',
    'bare: no spaces, no unit');
  assert.equal(hl('-12', '-20', {}, 6, '', true), RAQUO + H + '-12', 'tomorrow\'s keeps its » where that fits');
  assert.equal(hl('-12', '-20', {}, 5, '', true), H + '-12', 'and goes without it where it doesn\'t');
  [4, 5, 6, 7].forEach((cap) => [false, true].forEach((nextDay) => {
    assert.ok(bytes(hl('-12', '-20', {}, cap, '', nextDay)) <= cap, cap + ' bytes, ' + nextDay);
  }));
});

test('high and low: no form ever passes its cap or cuts a value, each mark once', () => {
  const values = ['0', '8', '-5', '21', '-12', '-20', '102', '85'];
  const settings = [{}, { highLowSlotSeparatorSpaced: true }];
  Object.keys(pair.SEPARATORS).concat(['custom']).forEach((separator) => settings.push(
    { highLowSlotSeparator: separator, highLowSlotSeparatorCustom: '»»', highLowSlotSeparatorSpaced: true }));
  values.forEach((high) => values.forEach((low) => settings.forEach((s) => [EDGE, MID].forEach((cap) =>
    ['', DEG].forEach((unit) => [false, true].forEach((nextDay) => {
      const text = hl(high, low, s, cap, unit, nextDay);
      const what = [high, low, JSON.stringify(s), cap, unit, nextDay].join(' ');
      assert.ok(bytes(text) <= cap, what + ': ' + text);
      assert.equal(text.split(H).length - 1, 1, what);
      assert.equal(text.split(L).length - 1, 1, what);
      assert.ok(text.indexOf(H + high) !== -1 && text.indexOf(L + low) !== -1, what + ': both values whole');
      assert.ok(text.indexOf(H) < text.indexOf(L), what + ': the high first');
    }))))));
});

/**
 * A table of strings in one of the watch's tests, its rows each string as C joins it: its plain
 * UTF-8 literals and the marks' macros HI and LO.
 * @param {string} file The test, under test/c. @param {string} name The table's name.
 * @returns {string[][]} Its rows, three strings each.
 */
function cVectors(file, name) {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'c', file), 'utf8');
  const table = new RegExp(name + '\\[\\]\\[3\\] = \\{([\\s\\S]*?)\\n\\};').exec(src);
  assert.ok(table, name + ' found in ' + file);
  const rows = [];
  table[1].split('\n').forEach((line) => {
    if (!/^\s*\{/.test(line)) { return; }
    const body = /^\s*\{ (.*) \},$/.exec(line);
    assert.ok(body, 'one row per line: ' + line);
    const cells = [''];
    const token = /\s*(?:"((?:[^"\\]|\\.)*)"|(HI|LO)|(,))/y;
    let at = 0;
    while (at < body[1].length) {
      token.lastIndex = at;
      const t = token.exec(body[1]);
      assert.ok(t, 'a string, HI, LO or a comma: ' + body[1].slice(at));
      if (t[1] !== undefined) {
        assert.ok(!t[1].includes('\\'), 'plain UTF-8, no escapes: ' + t[1]);
        cells[cells.length - 1] += t[1];
      } else if (t[2]) {
        cells[cells.length - 1] += t[2] === 'HI' ? H : L;
      } else {
        cells.push('');
      }
      at = token.lastIndex;
    }
    assert.equal(cells.length, 3, 'three strings a row: ' + line);
    rows.push(cells);
  });
  return rows;
}

/**
 * The HIGH_ALONE_VECTORS rows of the watch's test (test/c/status_text_marks_test.c).
 * @returns {string[][]} One [text, its high alone, the short form it brings] per row.
 */
function highAloneVectors() {
  return cVectors('status_text_marks_test.c', 'HIGH_ALONE_VECTORS');
}

test('high and low: its high alone and the short form it brings match the watch\'s, vector for vector', () => {
  // status_text_marks.h status_text_high_len and status_text_high_alt: the short form the watch
  // swaps in where a bar would cut the pair's own text (preview-watch.js swapShortForms on the
  // page), and On demand's last member.
  const rows = highAloneVectors();
  assert.ok(rows.length >= 12, 'the table has its rows');
  rows.forEach(([text, high, form]) => {
    assert.equal(pair.highAlone(text), high, JSON.stringify(text) + ': its high alone');
    assert.equal(pair.highAloneForm(text), form, JSON.stringify(text) + ': its short form');
  });
  // The longest short form the watch keeps, the same number on both sides.
  const marks = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'c', 'appendix', 'status_text_marks.h'),
    'utf8');
  assert.equal(pair.HIGH_ALONE_MAX, Number(/#define STATUS_TEXT_HIGH_MAX (\d+)/.exec(marks)[1]));
  assert.equal(Math.max(...rows.map((r) => bytes(r[2]))), pair.HIGH_ALONE_MAX, 'the longest row fills it');
  // A pair formatted at every step brings the high alone its text starts with.
  assert.equal(pair.highAloneForm(hl('-12', '-20', { highLowSlotSeparatorSpaced: true }, MID, DEG, true)),
    RAQUO + H + '-12' + DEG);
});

test('high and low: the steps before its high alone match the watch\'s, vector for vector', () => {
  // status_short_text.h status_short_step: what the watch's row tries where a bar would cut the
  // pair, before its high alone (preview-watch.js swapShortForms on the page), and On demand's
  // first short members.
  const rows = cVectors('status_short_text_test.c', 'HIGH_LOW_STEP_VECTORS');
  assert.ok(rows.length >= 12, 'the table has its rows');
  rows.forEach(([text, first, second]) => {
    assert.deepEqual(pair.highLowSteps(text), [first, second].filter(Boolean), JSON.stringify(text));
  });
  // The pair the Pebble Time 2's middle slot prints with its unit and its spaces: both steps.
  assert.deepEqual(pair.highLowSteps(hl('21', '11', { highLowSlotSeparatorSpaced: true }, MID, DEG)),
    [H + '21' + DEG + '|' + L + '11' + DEG, H + '21' + DEG + '|' + L + '11']);
});

// --- presentation never moves a highlight ------------------------------------------

test('the UV threshold level is blind to the presentation settings', () => {
  const levels = { threshUvWarn: '6', threshUvDanger: '8' };
  const payloads = [
    { UV_TREND_UINT8: [20, 45, 70, 80], UV_DAY_PEAKS: [80, 100] },   // 2/8
    { UV_TREND_UINT8: [0], UV_DAY_PEAKS: [0, 90] },                  // 0/»9
    { UV_TREND_UINT8: [70], UV_DAY_PEAKS: [70, 50] },                // 7/»5
    { UV_TREND_UINT8: [20], UV_DAY_PEAKS: [90, 60] }                 // 2/9
  ];
  const styled = { uvSlotSeparator: 'brackets', uvSlotOrder: 'max',
    uvSlotNextDayMark: 'none', uvSlotSeparatorCustom: '!!', uvSlotSeparatorSpaced: true };
  for (const mode of ['current', 'max', 'both']) {
    for (const p of payloads) {
      const plain = Object.assign({ uvSlotDisplay: mode }, levels);
      assert.deepEqual(wire.packWeatherLevels(p, Object.assign({}, plain, styled)),
        wire.packWeatherLevels(p, plain), mode + ' ' + JSON.stringify(p));
    }
  }
});
