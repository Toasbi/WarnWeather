// test/weather/domain/days-fill.test.js — the days fill's join (ADR 0014, What the phone sends):
// where a forecast's temperature stops short of the days' end, Open-Meteo's hours fill the rest by
// time; the temperature, the feels-like and the dew point eased over the 12 hours after the join
// by the difference there, the rain, the conditions and the other lines taken as sent; a series
// that stops before the temperature's last hour, or that the forecast holds none of, left alone.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const daysFill = require('../../../src/pkjs/weather/domain/days-fill.js');

const HOUR = 3600;
const START = Date.UTC(2026, 11, 7, 23) / 1000;
// The days' end 10 hours on: a forecast of 6 hours stops 4 short.
const END = START + 10 * HOUR;

/**
 * @param {number} n Hours.
 * @param {function(number): *} f The value of hour i.
 * @returns {Array}
 */
const hours = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/**
 * A forecast of 6 hours from START: the temperature 50, the rain chance 0.2, 1 mm, the wind 10,
 * the conditions 'rain'; the other series empty.
 * @param {Object} [over] Series over these.
 * @returns {Object}
 */
function forecast(over) {
  return Object.assign({ startTime: START, tempTrend: hours(6, () => 50), precipTrend: hours(6, () => 0.2),
    rainTrend: hours(6, () => 1), windTrend: hours(6, () => 10), gustTrend: [], conditionTrend: hours(6, () => 'rain'),
    feelsTrend: [], dewTrend: [], cloudTrend: [], pressureTrend: [] }, over);
}

/**
 * Open-Meteo's hours from START, 30 of them: the temperature 40, the rain chance 0.9, 2 mm, the
 * wind 20, the conditions 'clear', the feels-like 38, the dew point 30, the gusts 25.
 * @param {Object} [over] Series over these.
 * @returns {Object}
 */
function fill(over) {
  return Object.assign({ startTime: START, tempTrend: hours(30, () => 40), precipTrend: hours(30, () => 0.9),
    rainTrend: hours(30, () => 2), windTrend: hours(30, () => 20), gustTrend: hours(30, () => 25),
    conditionTrend: hours(30, () => 'clear'), feelsTrend: hours(30, () => 38), dewTrend: hours(30, () => 30) }, over);
}

test('the ease: the fill\'s value plus the difference at the join, gone after 12 hours', () => {
  assert.equal(daysFill.EASE_HOURS, 12);
  assert.equal(daysFill.easeAt(40, 12, 1), 51, 'an hour after the join: 11 twelfths of the difference');
  assert.equal(daysFill.easeAt(40, 12, 6), 46);
  assert.equal(daysFill.easeAt(40, 12, 11), 41);
  assert.equal(daysFill.easeAt(40, 12, 12), 40, 'the fill\'s own from the twelfth hour');
  assert.equal(daysFill.easeAt(40, -6, 3), 35.5, 'down as well as up');
});

test('a forecast stops short when its temperature ends before the days\' end', () => {
  assert.equal(daysFill.stopsShort(forecast(), END), true);
  assert.equal(daysFill.stopsShort(forecast(), START + 6 * HOUR), false, 'it reaches the end exactly');
  assert.equal(daysFill.stopsShort(forecast({ tempTrend: hours(10, () => 50) }), END), false);
  assert.equal(daysFill.stopsShort(forecast({ tempTrend: [50, 50, null, null, null, null, null, null, null, null] }), END),
    true, 'its last hour with a temperature counts, not the series\' length');
  assert.equal(daysFill.stopsShort(forecast({ tempTrend: [] }), END), false, 'no temperature: nothing to fill');
});

test('the temperature is filled from its last hour to the days\' end, eased over 12 hours', () => {
  const j = daysFill.join(forecast(), fill(), END);
  // The join is hour 5 (50 against the fill's 40: d = 10); hours 6..9 are 1..4 after it.
  assert.deepEqual(j.tempTrend, [50, 50, 50, 50, 50, 50, 40 + 10 * 11 / 12, 40 + 10 * 10 / 12, 40 + 10 * 9 / 12,
    40 + 10 * 8 / 12]);
  const far = daysFill.join(forecast(), fill(), START + 24 * HOUR).tempTrend;
  assert.equal(far.length, 24);
  assert.equal(far[5 + 12], 40, 'twelve hours after the join the fill\'s own value');
  assert.equal(far[23], 40);
});

test('the rain chance and amount, the conditions and the wind are taken as sent', () => {
  const j = daysFill.join(forecast(), fill(), END);
  assert.deepEqual(j.precipTrend, [0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.9, 0.9, 0.9, 0.9]);
  assert.deepEqual(j.rainTrend, [1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
  assert.deepEqual(j.conditionTrend.slice(5), ['rain', 'clear', 'clear', 'clear', 'clear']);
  assert.deepEqual(j.windTrend.slice(5), [10, 20, 20, 20, 20]);
});

test('the feels-like and the dew point are eased as the temperature, each by its own difference', () => {
  const j = daysFill.join(forecast({ feelsTrend: hours(6, () => 44), dewTrend: hours(6, () => 33) }), fill(), END);
  assert.deepEqual(j.feelsTrend.slice(5), [44, 38 + 6 * 11 / 12, 38 + 6 * 10 / 12, 38 + 6 * 9 / 12, 38 + 6 * 8 / 12]);
  assert.deepEqual(j.dewTrend.slice(5), [33, 30 + 3 * 11 / 12, 30 + 3 * 10 / 12, 30 + 3 * 9 / 12, 30 + 3 * 8 / 12]);
});

test('a series the forecast holds none of stays none, and one that stops early is left alone', () => {
  const j = daysFill.join(forecast({ dewTrend: [31, 31, null, null, null, null] }), fill(), END);
  assert.deepEqual(j.gustTrend, [], 'no gusts: the fill brings none');
  assert.deepEqual(j.cloudTrend, [], 'nor a cloud cover the fill does not hold');
  assert.deepEqual(j.dewTrend, [31, 31, null, null, null, null],
    'a dew point that ends before the temperature\'s last hour: a line across the gap would mislead');
});

test('a series that runs past the temperature keeps its own hours, and is filled from where they end', () => {
  const j = daysFill.join(forecast({ windTrend: hours(8, () => 10) }), fill(), END);
  assert.deepEqual(j.windTrend, [10, 10, 10, 10, 10, 10, 10, 10, 20, 20]);
});

test('the fill is laid on by time: one asked an hour earlier, or off the hour grid', () => {
  const early = fill({ startTime: START - HOUR, tempTrend: hours(30, (i) => 40 + i) });
  // The forecast's hour i is the fill's hour i + 1: its 41 + i. At the join (5) the fill says 46.
  const j = daysFill.join(forecast(), early, END);
  assert.equal(j.tempTrend[6], 47 + 4 * 11 / 12);
  assert.equal(j.tempTrend.length, 10);
  assert.deepEqual(daysFill.join(forecast(), fill({ startTime: START + 1800 }), END).tempTrend, hours(6, () => 50),
    'half an hour off: nothing joined');
  const late = daysFill.join(forecast(), fill({ startTime: START + 7 * HOUR }), END).tempTrend;
  assert.deepEqual(late.slice(5), [50, null, 40, 40, 40], 'a fill that starts after the join: no ease, a gap');
});

test('nothing is joined where nothing stops short, or without a fill', () => {
  const whole = forecast({ tempTrend: hours(10, () => 50) });
  assert.deepEqual(daysFill.join(whole, fill(), END).tempTrend, hours(10, () => 50));
  const own = forecast();
  const j = daysFill.join(own, null, END);
  daysFill.SERIES.forEach((key) => { assert.equal(j[key], own[key], key + ': the forecast\'s own'); });
  assert.deepEqual(daysFill.join(forecast({ tempTrend: [] }), fill(), END).precipTrend, hours(6, () => 0.2),
    'no temperature: nothing to join to');
});

test('a fill that ends before the days\' end stops there', () => {
  const j = daysFill.join(forecast(), fill({ tempTrend: hours(8, () => 40), precipTrend: hours(7, () => 0.9) }), END);
  assert.equal(j.tempTrend.length, 8);
  assert.equal(j.precipTrend.length, 7);
});

test('a fill from a forecast in hand is its series; a fill holds an hour of temperature', () => {
  const f = daysFill.fromForecast(Object.assign(fill(), { uvTrend: [1], currentTemp: 3 }));
  assert.deepEqual(Object.keys(f).sort(), ['startTime'].concat(daysFill.SERIES).sort());
  assert.deepEqual(f.cloudTrend, [], 'a series it lacks is empty');
  assert.equal(daysFill.holds(f), true);
  assert.equal(daysFill.holds(fill({ tempTrend: [null, null] })), false);
  assert.equal(daysFill.holds({ tempTrend: [40] }), false, 'without its start');
  assert.equal(daysFill.holds(null), false);
  assert.equal(daysFill.holds('none'), false);
});
