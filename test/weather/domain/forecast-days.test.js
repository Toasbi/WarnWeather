// test/weather/domain/forecast-days.test.js — every day's high, low and condition (ADR 0015):
// today's pair from day-peaks' dayRange, the other days from the provider's daily forecast, else
// from its hours; a condition from hours is the worst from 6:00 to 20:00 (daily-condition.js),
// which the Weather tab's tiles share; the Today's high and low slot's tomorrow reads the
// second day while the days are fetched; and the days fill joins the days input alone. Times are
// local clock times, so the day edges land the same in any host time zone.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const forecastDays = require('../../../src/pkjs/weather/domain/forecast-days.js');
const dailyCondition = require('../../../src/pkjs/weather/domain/daily-condition.js');
const forecastModel = require('../../../src/pkjs/weather/domain/forecast-model.js');
const dayPeaks = require('../../../src/pkjs/weather/domain/day-peaks.js');
const weatherTabModel = require('../../../src/pkjs/weather/domain/weather-tab-model.js');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');

const at = (day, hour) => new Date(2026, 6, day, hour, 0, 0).getTime() / 1000;
const HOUR = 3600;
const START = at(15, 9);
const NOW = START + 600;

/**
 * Hourly temperatures from START for `n` hours: a day's curve, 50 °F at 4:00 up to 70 at 16:00
 * (plus 2 a day), as a function of the local hour.
 * @param {number} n Hours.
 * @returns {number[]}
 */
function temps(n) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date((START + i * HOUR) * 1000);
    const day = d.getDate() - 15;
    return 60 + 2 * day - 10 * Math.cos((d.getHours() - 4) / 24 * 2 * Math.PI);
  });
}

test('pickDaily: the worst daytime hour, else the first; the tab and the conditions share the rule', () => {
  const hours = [];
  for (let h = 0; h < 24; h += 1) { hours[h] = 'clear'; }
  hours[3] = 'thunder';           // night: ignored while the day has a value
  hours[14] = 'lightrain';
  hours[18] = 'fog';
  assert.equal(dailyCondition.pickDailyCondition(hours), 'lightrain');
  assert.equal(dailyCondition.pickDailyCondition([null, null, 'snow']), 'snow', 'only night hours: the first');
  assert.equal(dailyCondition.pickDailyCondition([]), null);
  assert.equal(weatherTabModel.pickDailyIcon(['clear', 'clear', 'clear', 'clear', 'clear', 'clear', 'rain']), 'rain');
  // Every condition ranks.
  Object.keys(require('../../../src/pkjs/weather/domain/condition.js').CONDITIONS).forEach((id) => {
    assert.equal(typeof dailyCondition.CONDITION_SEVERITY[id], 'number', id);
  });
});

test('days: today from dayRange, the rest from the hours, each day\'s worst daytime condition', () => {
  const n = 123;
  const conditions = Array.from({ length: n }, (_, i) => {
    const h = new Date((START + i * HOUR) * 1000).getHours();
    return h === 13 ? 'showers' : (h === 2 ? 'thunder' : 'partly');
  });
  const days = forecastDays.days({ startEpoch: START, nowEpoch: NOW, temps: temps(n), conditions: conditions,
    daily: null, today: [71, 49] });
  assert.equal(days.length, 5);
  assert.deepEqual(days.map((d) => d.start), [at(15, 0), at(16, 0), at(17, 0), at(18, 0), at(19, 0)]);
  assert.deepEqual([days[0].high, days[0].low], [71, 49], 'today is the slot\'s pair');
  assert.equal(Math.round(days[1].high), 72);
  assert.equal(Math.round(days[1].low), 52);
  assert.ok(days.every((d) => d.condition === 'showers'));
});

test('days: the provider\'s daily forecast wins for the days after today', () => {
  const daily = [
    { at: at(15, 12), high: 99, low: 1, condition: 'snow' },
    { at: at(16, 12), high: 80, low: 60, condition: 'hail' },
    { at: at(17, 12), high: null, low: null, condition: null }
  ];
  const days = forecastDays.days({ startEpoch: START, nowEpoch: NOW, temps: temps(80),
    conditions: [], daily: daily, today: [70, 50] });
  assert.deepEqual([days[0].high, days[0].low, days[0].condition], [70, 50, 'snow'],
    'today keeps the slot\'s pair, the daily\'s condition');
  assert.deepEqual([days[1].high, days[1].low, days[1].condition], [80, 60, 'hail']);
  assert.notEqual(days[2].high, null, 'a daily entry without a pair: the hours\'');
  assert.equal(days[2].condition, null);
  assert.equal(days[4], null, 'past the hours and the daily list: unknown');
});

test('days: a day from hours needs them through its evening', () => {
  // From 9:00 on the 15th: 15 hours reach the 15th's 23:00; 4 days end on the 18th at 23:00.
  const through = (lastHour) => forecastDays.days({ startEpoch: START, nowEpoch: NOW,
    temps: temps((at(18, lastHour) - START) / HOUR + 1), conditions: [], daily: null, today: null });
  assert.notEqual(through(20)[3], null, 'the 18th\'s 20:00 reached: the day counts');
  assert.equal(through(19)[3], null, 'its 19:00 only: unknown');
  assert.notEqual(through(19)[0], null, 'today without dayRange: its hours');
});

test('the slot\'s tomorrow reads the second day while the days are fetched, and DAYS_INPUT rides', () => {
  const n = 123;
  const forecast = {
    options: fetchOptions.defaults({ days: true, dayPeakCodes: ['highLow'] }),
    numEntries: 24, startTime: START, currentTemp: 61,
    tempTrend: temps(n), precipTrend: new Array(n).fill(0.1), rainTrend: new Array(n).fill(0),
    windTrend: new Array(n).fill(5), gustTrend: new Array(n).fill(9),
    conditionTrend: new Array(n).fill('cloudy'),
    dailyForecast: [{ at: at(16, 12), high: 88, low: 44, condition: 'rain' }],
    earlierTemps: { t: at(15, 0), v: [50, 51] }, sunEvents: []
  };
  const payload = forecastModel.buildPayload(forecast, NOW);
  assert.deepEqual(payload.TEMP_DAY_RANGE.tomorrow, [88, 44]);
  assert.equal(payload.NUM_ENTRIES, 24, 'the hourly payload keeps its hours');
  assert.equal(payload.DAYS_INPUT.days[1].condition, 'rain');
  assert.equal(payload.DAYS_INPUT.series.tempTrend.length, n, 'the whole series, past the payload\'s hours');
  assert.deepEqual(payload.DAYS_INPUT.earlierTemps, { t: at(15, 0), v: [50, 51] });
  // Without the days: tomorrow is the hours', no DAYS_INPUT.
  const plain = forecastModel.buildPayload(Object.assign({}, forecast,
    { options: fetchOptions.defaults({ dayPeakCodes: ['highLow'] }) }), NOW);
  assert.equal(plain.DAYS_INPUT, undefined);
  assert.notDeepEqual(plain.TEMP_DAY_RANGE.tomorrow, [88, 44]);
});

test('the days fill joins the days input where the forecast stops short; the hourly payload keeps its own hours', () => {
  const end = (at(20, 3) - START) / HOUR;
  const n = 100;
  const forecast = {
    options: fetchOptions.defaults({ days: true }), numEntries: 24, startTime: START, currentTemp: 61,
    tempTrend: temps(n), precipTrend: new Array(n).fill(0.1), rainTrend: new Array(n).fill(0),
    windTrend: new Array(n).fill(5), gustTrend: new Array(n).fill(9), conditionTrend: new Array(n).fill('cloudy'),
    dailyForecast: null, sunEvents: []
  };
  // Open-Meteo's hours from an hour before START, a degree warmer, raining.
  const fill = { startTime: START - HOUR, tempTrend: temps(end + 1).map((t, i) => (i ? temps(end + 1)[i - 1] + 1 : 0)),
    rainTrend: new Array(end + 1).fill(0.5), conditionTrend: new Array(end + 1).fill('rain') };
  const plain = forecastModel.buildPayload(forecast, NOW);
  const filled = forecastModel.buildPayload(Object.assign({}, forecast, { daysFill: fill }), NOW);
  const series = filled.DAYS_INPUT.series;
  assert.equal(series.tempTrend.length, end, 'through the days\' end');
  assert.deepEqual(series.tempTrend.slice(0, n), forecast.tempTrend, 'the forecast\'s own hours first');
  const own = temps(end);
  assert.ok(Math.abs(series.tempTrend[n] - (own[n] + 1 - 11 / 12)) < 1e-9,
    'eased: the fill is a degree warmer at the join, 11/12 of it taken off an hour after it');
  assert.ok(Math.abs(series.tempTrend[n + 6] - (own[n + 6] + 1 - 5 / 12)) < 1e-9);
  assert.equal(series.tempTrend[n + 11], own[n + 11] + 1, 'the fill\'s own from 12 hours after the join');
  assert.deepEqual(series.rainTrend.slice(n), new Array(end - n).fill(0.5), 'the rain as sent');
  assert.equal(filled.DAYS_INPUT.days.length, plain.DAYS_INPUT.days.length);
  assert.equal(plain.DAYS_INPUT.series.tempTrend.length, n, 'without it the days stop where the forecast does');
  const hourly = (p) => JSON.stringify(Object.assign({}, p, { DAYS_INPUT: null }));
  assert.equal(hourly(filled), hourly(plain), 'the hourly payload is the provider\'s alone');
});

test('earlierHours: today\'s hours before entry 0 from the record, for the days graph', () => {
  const src = { id: 'place', lat: 52.52, lon: 13.4, degrees: 0.5, scale: 10 };
  const rec = { id: 'place', lat: 52.52, lon: 13.4, t: at(15, 6), v: [500, null, 520, 530, 540] };
  assert.deepEqual(dayPeaks.earlierHours(rec, src, at(15, 9), at(15, 9) + 60),
    { t: at(15, 0), v: [null, null, null, null, null, null, 50, null, 52] });
  assert.equal(dayPeaks.earlierHours(rec, Object.assign({}, src, { id: 'other' }), at(15, 9), at(15, 9)), null);
  assert.equal(dayPeaks.earlierHours(rec, src, at(15, 0), at(15, 0)), null, 'midnight: no hour before');
});
