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
  assert.deepEqual(a.TEMP_RAW_TREND, [50.4, 60.6]);
  assert.equal(a.CITY, 'Bonn');
  assert.equal(a.NUM_ENTRIES, 2);
});

test('buildPayload: this hour\'s amount for its slot, null where none came; no chance or cover of the moment', () => {
  const forecast = { options: {}, numEntries: 2, tempTrend: [50, 51], precipTrend: [0.284, 1],
    rainTrend: [1.24, 0], windTrend: [0, 0], gustTrend: [0, 0], uvTrend: [], cloudTrend: [37.3, 10],
    startTime: 100, currentTemp: 50, cityName: 'Bonn', sunEvents: [] };
  const p = model.buildPayload(forecast, 1700000000);
  assert.equal(p.CURRENT_RAIN_AMOUNT, 12, 'tenths of a mm, as the rain bars\' byte');
  // The Chance of precipitation and Cloud cover slots are no more: the graph draws both readings
  // from their hours alone.
  assert.deepEqual(['CURRENT_RAIN_CHANCE', 'CURRENT_CLOUD'].filter((key) => key in p), []);
  assert.deepEqual(p.PRECIP_TREND_UINT8, [28, 100]);
  // An Open-Meteo model sends no amount, Met.no outside the Nordics no chance.
  const none = model.buildPayload(Object.assign({}, forecast, { precipTrend: [null, null], rainTrend: [] }),
    1700000000);
  assert.equal(none.CURRENT_RAIN_AMOUNT, null);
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

test('adoptReadings lays the cloud cover on as its hours alone, and only where they line up', () => {
  const H = 3600;
  const fm = require('../../../src/pkjs/weather/domain/forecast-model.js');
  const target = { startTime: 10 * H, cloudTrend: [40], currentHumidity: 50 };
  // A source as an older build's snapshot holds it: a cover now beside the hours.
  const source = { startTime: 11 * H, cloudTrend: [90], currentCloud: 90, currentHumidity: 80 };
  assert.deepEqual(fm.adoptReadings(target, source, ['humidity', 'cloud']), ['humidity'],
    'the cloud cover has hours, so it is not laid on');
  assert.deepEqual(target.cloudTrend, [40], 'its hours stay');
  assert.equal(target.currentHumidity, 80, 'the humidity now has no hours');
  const lined = { startTime: 11 * H, cloudTrend: [40] };
  assert.deepEqual(fm.adoptReadings(lined, source, ['cloud']), ['cloud']);
  assert.deepEqual(lined.cloudTrend, [90], 'lined up');
  assert.equal('currentCloud' in lined, false, 'the cloud cover has no value of the moment');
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


// The hours ride as exact as they came; applyForecastSeries lays them on the temperature axis
// (forecast-series.js tempAxisOf) and names its whole-degree ends TEMP_MIN / TEMP_MAX.
test('buildPayload: the hours as exact as they came, the ends named where they are encoded', () => {
  const forecastSeries = require('../../../src/pkjs/weather/domain/forecast-series.js');
  const forecast = { options: {}, numEntries: 3, tempTrend: [50.4, 55.2, 60.6], precipTrend: [0, 0, 0],
    rainTrend: [0, 0, 0], windTrend: [0, 0, 0], gustTrend: [0, 0, 0], uvTrend: [], startTime: 100,
    currentTemp: 55, cityName: 'Bonn', sunEvents: [] };
  const p = model.buildPayload(forecast, 1700000000);
  assert.deepEqual(p.TEMP_RAW_TREND, [50.4, 55.2, 60.6]);
  assert.deepEqual(['TEMP_MIN', 'TEMP_MAX'].filter((key) => key in p), [], 'not before the axis is worked out');
  const out = forecastSeries.applyForecastSeries(p, {}, null);
  assert.equal(out.TEMP_MIN, 50);
  assert.equal(out.TEMP_MAX, 61);
  // The middle hour as far along as 55.2 lies (round(4.8 / 10.2 * 250)), not 55 (114).
  assert.deepEqual(out.TEMP_TREND_UINT8, [0, 118, 250]);
});
