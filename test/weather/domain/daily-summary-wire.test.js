// test/weather/domain/daily-summary-wire.test.js — DAILY_SUMMARY_UINT8 (ADR 0015): Daily summary's
// days from today, each its condition glyph's place after COND_SUN and its high and low as int8 in
// the display unit, after the day count and today's local midnight.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const wire = require('../../../src/pkjs/weather/domain/daily-summary-wire.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const condition = require('../../../src/pkjs/weather/domain/condition.js');

const EMERY = { platform: 'emery' };
const SCREEN = { layoutPreset: 'custom', viewCount: '1', viewTop0: 'cal', viewBody0: 'forecast', viewDaily0: 'under' };
const MIDNIGHT = new Date(2026, 11, 7).getTime() / 1000;
const day = (d, high, low, cond) => ({ start: MIDNIGHT + d * 86400, high, low, condition: cond });
const DAYS = [day(0, 50, 32, 'clear'), day(1, 41, 23, 'snow'), day(2, -4, -20, 'thunder'),
  day(3, 99, 80, null), day(4, 60, 50, 'windy')];

test('5 days in °C: the header, then condition, high and low a day', () => {
  const b = wire.build(DAYS, Object.assign({}, SCREEN, { temperatureUnits: 'c' }), EMERY);
  assert.equal(b.length, 5 + 3 * 5);
  assert.equal(b[0], 5);
  assert.equal(b[1] + b[2] * 256 + b[3] * 65536 + b[4] * 16777216, MIDNIGHT);
  const int8 = (v) => (v > 127 ? v - 256 : v);
  assert.deepEqual(b.slice(5, 8).map((v, i) => (i ? int8(v) : v)), [0, 10, 0]);
  assert.deepEqual(b.slice(8, 11).map((v, i) => (i ? int8(v) : v)), [catalog.ICONS.COND_SNOW - catalog.ICONS.COND_SUN, 5, -5]);
  assert.deepEqual(b.slice(11, 14).map((v, i) => (i ? int8(v) : v)), [12, -20, -29]);
  assert.equal(b[14], catalog.ICONS.COND_CLOUD - catalog.ICONS.COND_SUN, 'no condition: the cloud');
  assert.equal(b[17], 13, 'Windy, the last glyph: 13');
});

test('°F as it is; 3 days; a day without a pair ends the days', () => {
  const f = wire.build(DAYS, Object.assign({}, SCREEN, { temperatureUnits: 'f', dailySummaryDays: '3' }), EMERY);
  assert.equal(f[0], 3);
  assert.equal(f.length, 5 + 9);
  assert.deepEqual([f[6], f[7]], [50, 32]);
  assert.equal(wire.tempByte(200, false), 127);
  const gap = DAYS.slice();
  gap[2] = day(2, null, null, 'rain');
  assert.equal(wire.build(gap, SCREEN, EMERY)[0], 2);
  assert.deepEqual(wire.build([null], SCREEN, EMERY), []);
});

test('[] while no screen shows it, and no tuple off emery', () => {
  assert.deepEqual(wire.build(DAYS, Object.assign({}, SCREEN, { viewDaily0: 'none' }), EMERY), []);
  assert.equal(wire.build(DAYS, SCREEN, { platform: 'basalt' }), null);
  assert.equal(wire.build(DAYS, SCREEN, null), null);
});

test('every condition has a glyph from COND_SUN to COND_WIND', () => {
  Object.keys(condition.CONDITIONS).forEach((id) => {
    const b = wire.conditionByte(id);
    assert.ok(b >= 0 && b <= 13, id);
  });
});
