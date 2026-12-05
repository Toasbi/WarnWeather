// test/weather/domain/forecast-model.test.js — the forecast model works on plain data: no
// provider instance, no clock (forecast-model.js). The provider base's own tests cover the
// rules in depth through WeatherProvider#adoptMapped and #getPayload.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../../../src/pkjs/weather/domain/forecast-model.js');

test('adoptMapped fills a plain target by the mapped-key rules', () => {
  const target = { options: { fetchFeels: false, fetchUv: false }, numEntries: 2, rainTrend: [9, 9] };
  model.adoptMapped(target, { tempTrend: [50, 51], precipTrend: [0, 0], startTime: 100, currentTemp: 50 });
  assert.deepEqual(target.rainTrend, [0, 0], 'an absent zeroed series is zero-filled');
  assert.deepEqual(target.dewTrend, [], 'an absent empty series is []');
  assert.equal(target.currentCondition, null);
  assert.equal(target.currentTemp, 50);
});

test('buildPayload is a function of the fields and the time it is handed', () => {
  const forecast = { options: {}, numEntries: 2, tempTrend: [50.4, 60.6], precipTrend: [0.5, 1],
    rainTrend: [0, 1], windTrend: [0, 10], gustTrend: [0, 20], uvTrend: [], startTime: 100,
    currentTemp: 55, cityName: 'Bonn', sunEvents: [] };
  const a = model.buildPayload(forecast, 1700000000);
  const b = model.buildPayload(forecast, 1700000000);
  assert.deepEqual(a, b);
  assert.deepEqual(a.TEMP_RAW_TREND, [50, 61]);
  assert.equal(a.TEMP_MIN, 50);
  assert.equal(a.TEMP_MAX, 61);
  assert.equal(a.CITY, 'Bonn');
  assert.equal(a.NUM_ENTRIES, 2);
});

test('buildPayload: this hour\'s chance, amount and cloud cover for their slots, null where none came', () => {
  const forecast = { options: {}, numEntries: 2, tempTrend: [50, 51], precipTrend: [0.284, 1],
    rainTrend: [1.24, 0], windTrend: [0, 0], gustTrend: [0, 0], uvTrend: [], cloudTrend: [37.3, 10],
    currentCloud: 74.6, startTime: 100, currentTemp: 50, cityName: 'Bonn', sunEvents: [] };
  const p = model.buildPayload(forecast, 1700000000);
  assert.deepEqual([p.CURRENT_RAIN_CHANCE, p.CURRENT_RAIN_AMOUNT, p.CURRENT_CLOUD], [28, 12, 74.6],
    'whole %, tenths of a mm as the rain bars\' byte, the whole sky\'s cover, not the line\'s weighted hour');
  // Met.no outside the Nordics sends no chance, an Open-Meteo model no amount, Yandex no cover.
  const none = model.buildPayload(Object.assign({}, forecast, { precipTrend: [null, null], rainTrend: [],
    cloudTrend: [], currentCloud: null }), 1700000000);
  assert.deepEqual([none.CURRENT_RAIN_CHANCE, none.CURRENT_RAIN_AMOUNT, none.CURRENT_CLOUD], [null, null, null]);
  assert.deepEqual(none.PRECIP_TREND_UINT8, [0, 0], 'the graph draws no chance as 0');
});

// --- adoptReadings: another provider's readings laid on by time (a reading pick) ---------------

test('adoptReadings lays another forecast\'s readings on hour by hour, the values of the moment as they are', () => {
  const H = 3600;
  const fm = require('../../../src/pkjs/weather/domain/forecast-model.js');
  const target = { startTime: 10 * H, windTrend: [1, 1, 1], gustTrend: [2, 2, 2], currentCondition: 'clear' };
  const source = { startTime: 9 * H, windTrend: [10, 11, 12, 13], gustTrend: [20, 21, 22, 23], currentCondition: 'rain' };
  assert.deepEqual(fm.adoptReadings(target, source, ['wind', 'gust', 'condition']), ['wind', 'gust', 'condition']);
  assert.deepEqual(target.windTrend, [11, 12, 13], 'from the hour the target starts at');
  assert.deepEqual(target.gustTrend, [21, 22, 23]);
  assert.equal(target.currentCondition, 'rain');
  const same = { startTime: 10 * H, dewTrend: [] };
  assert.deepEqual(fm.adoptReadings(same, { startTime: 10 * H, dewTrend: [5, 6] }, ['dew']), ['dew']);
  assert.deepEqual(same.dewTrend, [5, 6]);
});

test('adoptReadings lays only the values of the moment on where the hours do not line up', () => {
  const H = 3600;
  const fm = require('../../../src/pkjs/weather/domain/forecast-model.js');
  const target = { startTime: 10 * H, windTrend: [1], currentTemp: 50 };
  assert.deepEqual(fm.adoptReadings(target, { startTime: 11 * H, windTrend: [9], currentTemp: 60 },
    ['wind', 'currentTemp']), ['currentTemp'], 'a source that starts later');
  assert.equal(target.currentTemp, 60, 'the temperature now needs no hours');
  assert.deepEqual(fm.adoptReadings(target, { startTime: 10 * H - 1800, windTrend: [9] }, ['wind']), [],
    'off the hour grid');
  assert.deepEqual(target.windTrend, [1], 'left as it was');
});

test('adoptReadings lays a reading whole or not at all: misaligned hours keep its value of the moment too', () => {
  const H = 3600;
  const fm = require('../../../src/pkjs/weather/domain/forecast-model.js');
  const target = { startTime: 10 * H, cloudTrend: [40], currentCloud: 40, currentHumidity: 50 };
  const source = { startTime: 11 * H, cloudTrend: [90], currentCloud: 90, currentHumidity: 80 };
  assert.deepEqual(fm.adoptReadings(target, source, ['humidity', 'cloud']), ['humidity'],
    'the cloud cover has hours, so it is not laid on');
  assert.deepEqual([target.cloudTrend, target.currentCloud], [[40], 40], 'neither its hours nor its value now');
  assert.equal(target.currentHumidity, 80, 'the humidity now has no hours');
  const lined = { startTime: 11 * H, cloudTrend: [40], currentCloud: 40 };
  assert.deepEqual(fm.adoptReadings(lined, source, ['cloud']), ['cloud']);
  assert.deepEqual([lined.cloudTrend, lined.currentCloud], [[90], 90], 'lined up: all of it');
});

test('adoptReadings drops a key the source lacks', () => {
  const H = 3600;
  const fm = require('../../../src/pkjs/weather/domain/forecast-model.js');
  const lacking = { startTime: 10 * H, dewTrend: [5] };
  assert.deepEqual(fm.adoptReadings(lacking, { startTime: 10 * H }, ['dew']), ['dew']);
  assert.equal(Object.prototype.hasOwnProperty.call(lacking, 'dewTrend'), false);
});

test('the hours from one start to another: whole hours on, else none', () => {
  const H = 3600;
  assert.equal(model.hourShift(10 * H, 12 * H), 2);
  assert.equal(model.hourShift(10 * H, 10 * H), 0);
  assert.equal(model.hourShift(12 * H, 10 * H), null, 'the second starts first');
  assert.equal(model.hourShift(10 * H, 10 * H + 1800), null, 'off the hour grid');
  assert.equal(model.hourShift(undefined, 10 * H), null);
});

