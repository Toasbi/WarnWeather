// src/pkjs/config-ui/test/accepts-value.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
require('../lib/engine.js');
const { acceptsValue, readsSettings } = require('../lib/accepts-value.js');

const ENV = { platform: 'emery' };

/**
 * @param {Object} item A row. @param {*} v The value. @param {Object} [S] The settings.
 * @returns {boolean} Whether the row takes the value.
 */
function takes(item, v, S) { return acceptsValue(item, v, S || {}, ENV); }

test('a row takes its default, whatever its control offers', () => {
  const item = { type: 'select', messageKey: 'k', options: [['A', 'a']], defaultValue: 'gone' };
  assert.equal(takes(item, 'gone'), true);
  assert.equal(takes(item, 'other'), false);
});

test('a toggle takes a boolean', () => {
  const item = { type: 'toggle', messageKey: 'k', defaultValue: false };
  assert.equal(takes(item, true), true);
  ['true', 1, null, undefined].forEach((v) => assert.equal(takes(item, v), false, String(v)));
});

test('a toggle stored as text takes its own two values', () => {
  const item = { type: 'toggle', messageKey: 'k', values: ['rain', 'off'], defaultValue: 'rain' };
  assert.deepEqual(['rain', 'off', true, false, 'on'].map((v) => takes(item, v)), [true, true, false, false, false]);
});

test('a color takes a swatch its picker offers, as the picker stores it', () => {
  const item = { type: 'color', messageKey: 'k', defaultValue: '#FFFFFF', excludeColors: ['#000000'] };
  assert.equal(takes(item, '#FF5500'), true);
  assert.equal(takes(item, '#123456'), false, 'no swatch');
  assert.equal(takes(item, '#ff5500'), false, 'the picker stores capitals');
  assert.equal(takes(item, '#000000'), false, 'a swatch the row leaves out');
  assert.equal(takes(item, 0xFF5500), false);
});

test('a row of choices takes one of its options or a value it keeps without offering', () => {
  const item = { type: 'select', messageKey: 'k', defaultValue: 'a', dormantValues: ['old'],
    options: [['Group', 'g', { groupHeader: true }], ['A', 'a'], ['B', 'b']] };
  assert.equal(takes(item, 'b'), true);
  assert.equal(takes(item, 'old'), true, 'a dormant value');
  assert.equal(takes(item, 'g'), false, 'a group\'s header is no option');
  assert.equal(takes(item, 'c'), false);
  ['radio', 'segmented', 'searchSelect'].forEach((type) => {
    assert.equal(takes(Object.assign({}, item, { type }), 'c'), false, type);
    assert.equal(takes(Object.assign({}, item, { type }), 'b'), true, type);
  });
});

test('a row\'s options follow the settings the value lands in', () => {
  const item = { type: 'select', messageKey: 'k', defaultValue: 'a',
    optionsFrom: { byKey: 'kind', map: { x: [['A', 'a'], ['B', 'b']], y: [['A', 'a']] } } };
  assert.equal(takes(item, 'b', { kind: 'x' }), true);
  assert.equal(takes(item, 'b', { kind: 'y' }), false);
});

test('a row of choices that offers none takes a value of its default\'s kind', () => {
  const item = { type: 'select', messageKey: 'k', defaultValue: 'a', optionsFrom: { resolver: 'noSuchResolver' } };
  assert.equal(takes(item, 'anything'), true);
  assert.equal(takes(item, 5), false);
});

test('a two-thumb range takes "lo-hi" inside its bounds and at least minSpan apart', () => {
  const item = { type: 'range', messageKey: 'hrScale', defaultValue: '40-150', min: 30, max: 220, step: 5,
    minSpan: 50 };
  assert.equal(takes(item, '60-200'), true);
  assert.equal(takes(item, '62-200'), true, 'off the step grid, the slider shows it as it is');
  assert.equal(takes(item, '100-110'), false, 'narrower than minSpan');
  assert.equal(takes(item, '20-150'), false, 'below min');
  assert.equal(takes(item, '40-250'), false, 'above max');
  ['150-40', 'wide', ' 60-200', '60 - 200', ''].forEach((v) => assert.equal(takes(item, v), false, v));
  assert.equal(takes(item, 60), false);
});

test('a one-thumb range takes a whole number on its step grid, inside its bounds', () => {
  const item = { type: 'range', messageKey: 'level', single: true, defaultValue: '20', min: 5, max: 50, step: 5 };
  assert.equal(takes(item, '25'), true);
  ['23', '60', '0', 'x', '25.0'].forEach((v) => assert.equal(takes(item, v), false, v));
  assert.equal(takes(item, 25), false);
});

test('a threshold takes a number inside the bounds its range resolves to over the settings', () => {
  global.PConf.rangeResolvers.register('acceptsValueCap', (S) => ({ min: 0, max: S.cap || 100, step: 1 }));
  const item = { type: 'range', messageKey: 'warnAt', defaultValue: '50', rangeFrom: { resolver: 'acceptsValueCap' } };
  assert.equal(takes(item, '75'), true);
  assert.equal(takes(item, '7,5'), true, 'the slider reads a comma as the decimal point');
  assert.equal(takes(item, '150'), false, 'past the end');
  assert.equal(takes(item, '150', { cap: 200 }), true, 'inside a scale the settings grow');
  ['-1', '', 'many'].forEach((v) => assert.equal(takes(item, v), false, v));
  assert.equal(takes(item, 75), false);
});

test('an rgb row takes "r,g,b" with each channel 0 to 255', () => {
  const item = { type: 'rgb', messageKey: 'k', defaultValue: '0,0,0' };
  assert.equal(takes(item, '255,128,0'), true);
  ['256,0,0', '1,2', '01,2,3', 'red'].forEach((v) => assert.equal(takes(item, v), false, v));
});

test('a date takes YYYY-MM-DD, a day the calendar has', () => {
  const item = { type: 'date', messageKey: 'k', defaultValue: '2026-01-01' };
  assert.equal(takes(item, '2028-02-29'), true);
  ['2026-02-29', '2026-02-30', '2026-13-01', '2026-2-28', ''].forEach((v) => assert.equal(takes(item, v), false, v));
  assert.equal(takes(item, 20260101), false);
});

test('a text takes a string no longer than its field takes', () => {
  const item = { type: 'text', messageKey: 'k', defaultValue: '|', attributes: { maxlength: 2 } };
  assert.equal(takes(item, 'ab'), true);
  assert.equal(takes(item, 'abc'), false);
  assert.equal(takes(item, 5), false);
  assert.equal(takes({ type: 'text', messageKey: 'k', defaultValue: '' }, 'x'.repeat(500)), true, 'no maxlength');
});

test('a hidden row and an unknown type check only the value\'s kind', () => {
  ['hidden', 'somethingNew'].forEach((type) => {
    const counted = { type, messageKey: 'k', defaultValue: 3 };
    assert.equal(takes(counted, 5), true, type);
    assert.equal(takes(counted, '5'), false, type);
    const open = { type, messageKey: 'k' };
    ['a', 1, true].forEach((v) => assert.equal(takes(open, v), true, type + ' ' + v));
    [null, {}, []].forEach((v) => assert.equal(takes(open, v), false, type + ' ' + JSON.stringify(v)));
  });
});

test('an answer follows the settings only for a row of choices from optionsFrom, or a range bounded by rangeFrom', () => {
  const follows = [
    { type: 'select', messageKey: 'k', optionsFrom: { byKey: 'shape', map: {} } },
    { type: 'segmented', messageKey: 'k', optionsFrom: { resolver: 'any' } },
    { type: 'range', messageKey: 'k', rangeFrom: { resolver: 'any' } }
  ];
  const stands = [
    { type: 'select', messageKey: 'k', options: [['A', 'a']], optionsFrom: { resolver: 'any' } },
    { type: 'radio', messageKey: 'k', options: [['A', 'a']] },
    { type: 'range', messageKey: 'k', min: 0, max: 9 },
    { type: 'toggle', messageKey: 'k' }, { type: 'color', messageKey: 'k' }, { type: 'text', messageKey: 'k' },
    { type: 'hidden', messageKey: 'k', optionsFrom: { resolver: 'any' } }
  ];
  follows.forEach((item) => assert.equal(readsSettings(item), true, JSON.stringify(item)));
  stands.forEach((item) => assert.equal(readsSettings(item), false, JSON.stringify(item)));
  // Whatever it says, it says of what acceptsValue reads: a row it calls standing answers the same
  // over any settings.
  const byKey = { type: 'select', messageKey: 'k', defaultValue: 'a', optionsFrom: { byKey: 'shape',
    map: { round: [['A', 'a']], square: [['A', 'a'], ['B', 'b']] } } };
  assert.deepEqual([takes(byKey, 'b', { shape: 'round' }), takes(byKey, 'b', { shape: 'square' })], [false, true]);
  assert.deepEqual([takes(stands[0], 'a', { shape: 'round' }), takes(stands[0], 'a', {})], [true, true]);
});
