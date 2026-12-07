'use strict';
// The days graph's and Daily summary's reach in every adapter (docs/adr/0014, 0015): while a
// screen shows one (fetch-options.js days), each provider reads through the end of the fifth
// local day and on through the step whose vertex lies past it (hourly-window.js fetchHours), maps
// each hour's condition, and brings its own daily forecast where it has one. Without them every
// request stays today's (test/provider-pins.golden.json pins that, request by request).
//
// met.no and Bright Sky answer from recordings (fixtures/, Freiburg, 2026-12-06 23:47 UTC: see
// fixtures/README.md); the keyed providers from answers shaped like theirs, built here.
process.env.TZ = 'Europe/Berlin';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.localStorage = (function () {
  const store = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
})();

const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
let responder;
const asked = [];
WeatherProvider.request = function (url, type, onSuccess, onError, headers, body) {
  asked.push(body ? url + ' ' + body : url);
  responder(url, onSuccess, onError, body);
};
const hourlyWindow = require('../../../../src/pkjs/weather/domain/hourly-window.js');
const fetchOptions = require('../../../../src/pkjs/weather/domain/fetch-options.js');
const metno = require('../../../../src/pkjs/weather/adapter/providers/metno.js');
const DwdProvider = require('../../../../src/pkjs/weather/adapter/providers/dwd.js');
const openmeteo = require('../../../../src/pkjs/weather/adapter/providers/openmeteo.js');
const tomorrowio = require('../../../../src/pkjs/weather/adapter/providers/tomorrowio.js');
const yandex = require('../../../../src/pkjs/weather/adapter/providers/yandex.js');
const OwmProvider = require('../../../../src/pkjs/weather/adapter/providers/openweathermap.js');
const WuProvider = require('../../../../src/pkjs/weather/adapter/providers/wunderground.js');
const condition = require('../../../../src/pkjs/weather/domain/condition.js');
const readings = require('../../../../src/pkjs/weather/domain/provider-readings.js');

const FIXTURES = path.join(__dirname, 'fixtures');
const NOW = Date.parse('2026-12-06T23:47:00Z') / 1000;
const HOUR = 3600;
const FLOOR = Math.floor(NOW / HOUR) * HOUR;
const END = hourlyWindow.daysEnd(NOW);
const DAYS_HOURS = (END - FLOOR) / HOUR;
const DAYS = fetchOptions.defaults({ days: true });

/**
 * Run fn with Date.now pinned to NOW.
 * @param {Function} fn The body.
 * @returns {*} fn's result.
 */
function atNow(fn) {
  const real = Date.now;
  Date.now = () => NOW * 1000;
  try { return fn(); } finally { Date.now = real; }
}

/**
 * @param {string} name A fixture file.
 * @returns {Object} Its parsed answer.
 */
function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));
}

test('the days reach the sixth local day\'s 03:00: 123 hours from 23:00 UTC in Freiburg', () => {
  assert.equal(END, Date.parse('2026-12-12T02:00:00Z') / 1000);
  assert.equal(DAYS_HOURS, 123);
});

test('met.no: the recorded answer\'s hourly run and 6-hourly tail fill the days, each hour with its condition', () => {
  const mapped = metno.mapResponse(fixture('metno-freiburg-complete.json'), NOW, DAYS_HOURS);
  assert.equal(mapped.startTime, FLOOR);
  assert.equal(mapped.tempTrend.length, DAYS_HOURS);
  assert.equal(mapped.conditionTrend.length, DAYS_HOURS);
  assert.ok(mapped.conditionTrend.every(condition.isCondition), 'the 6-hourly tail names its hours too');
  // Without the days the window is today's 24 hours.
  const plain = metno.mapResponse(fixture('metno-freiburg-complete.json'), NOW, 24);
  assert.equal(plain.tempTrend.length, 24);
  assert.deepEqual(plain.tempTrend, mapped.tempTrend.slice(0, 24));
});

test('DWD: the window asks Bright Sky through the days\' end and maps each hour', () => {
  asked.length = 0;
  responder = (url, ok) => {
    if (url.indexOf('/current_weather') !== -1) { ok(JSON.stringify({ weather: { temperature: 4 } })); return; }
    ok(JSON.stringify(fixture('bright-sky-freiburg-days.json')));
  };
  const p = new DwdProvider();
  p.options = DAYS;
  let done = false;
  atNow(() => p.withProviderData(47.99, 7.85, false, () => { done = true; }, (f) => { throw new Error(JSON.stringify(f)); }));
  assert.equal(done, true);
  const weather = asked.find((u) => u.indexOf('/weather?') !== -1);
  assert.ok(weather.indexOf('last_date=' + encodeURIComponent('2026-12-12T02:00:00.000Z')) !== -1, weather);
  assert.equal(p.tempTrend.length, DAYS_HOURS);
  assert.equal(p.conditionTrend.length, DAYS_HOURS);
  assert.ok(p.conditionTrend.slice(0, DAYS_HOURS - 1).every(condition.isCondition));
});

test('Open-Meteo: the days ask seven GMT days with each hour\'s condition, read an hour ahead', () => {
  const url = openmeteo.buildForecastUrl(47.99, 7.85, DAYS_HOURS, undefined, true);
  assert.ok(url.indexOf(',weather_code&') !== -1);
  assert.ok(/forecast_days=7$/.test(url));
  assert.equal(openmeteo.buildForecastUrl(47.99, 7.85, 24).indexOf('cloud_cover_high,weather_code'), -1, 'no hourly condition without the days');
  assert.ok(/forecast_days=3$/.test(openmeteo.buildForecastUrl(47.99, 7.85, 24)));
  const n = 7 * 24;
  const times = Array.from({ length: n }, (_, i) => Date.parse('2026-12-06T00:00:00Z') / 1000 + i * HOUR);
  const hourly = {
    time: times, temperature_2m: times.map(() => 40), precipitation_probability: times.map(() => 10),
    precipitation: times.map(() => 0), windspeed_10m: times.map(() => 5), windgusts_10m: times.map(() => 9),
    weather_code: times.map((t, i) => (i % 2 ? 61 : 3))
  };
  const mapped = openmeteo.mapResponse({ hourly: hourly, current: { temperature_2m: 40, weather_code: 3 } }, NOW, DAYS_HOURS);
  assert.equal(mapped.tempTrend.length, DAYS_HOURS);
  const anchor = times.indexOf(FLOOR);
  assert.equal(mapped.conditionTrend[0], condition.fromWmo(hourly.weather_code[anchor + 1]));
  assert.equal(mapped.conditionTrend.length, DAYS_HOURS);
});

test('Open-Meteo\'s days fill asks the default model for the readings it brings and each hour\'s condition', () => {
  assert.equal(openmeteo.buildDaysUrl(47.99, 7.85, ['temperature', 'rainChance', 'rainAmount', 'wind', 'gust']),
    'https://api.open-meteo.com/v1/forecast?latitude=47.99&longitude=7.85'
    + '&hourly=temperature_2m,precipitation_probability,precipitation,windspeed_10m,windgusts_10m,weather_code'
    + '&temperature_unit=fahrenheit&windspeed_unit=kmh&precipitation_unit=mm&timeformat=unixtime&timezone=GMT'
    + '&models=ecmwf_ifs025&forecast_days=7');
  const every = openmeteo.buildDaysUrl(1, 2, ['temperature', 'feels', 'dew', 'cloud', 'pressure', 'uv']);
  assert.match(every, /hourly=temperature_2m,apparent_temperature,dew_point_2m,cloud_cover,cloud_cover_low,/);
  assert.match(every, /,pressure_msl,weather_code&/, 'the dew point once; no UV (the model has none)');
  assert.equal(every.indexOf('uv_index'), -1);
  assert.equal(every.indexOf('&current='), -1, 'no value of the moment: the fill is the hours past the reach');
});

/**
 * A synthetic answer to the days fill: seven GMT days from 2026-12-06 00:00 UTC, each field
 * numbered by its bucket so a read shows which bucket it took.
 * @returns {Object}
 */
function daysAnswer() {
  const times = Array.from({ length: 7 * 24 }, (_, i) => Date.parse('2026-12-06T00:00:00Z') / 1000 + i * HOUR);
  return { hourly: { time: times, temperature_2m: times.map((t, i) => 30 + i / 10),
    precipitation_probability: times.map(() => 40), precipitation: times.map((t, i) => i),
    windspeed_10m: times.map((t, i) => 200 + i), windgusts_10m: times.map((t, i) => 400 + i),
    weather_code: times.map((t, i) => (i % 2 ? 61 : 3)), pressure_msl: times.map((t, i) => 1000 + i) } };
}

test('Open-Meteo\'s days fill maps its hours from the provider\'s first hour, the preceding-hour fields an hour ahead', () => {
  asked.length = 0;
  responder = (url, ok) => ok(JSON.stringify(daysAnswer()));
  const p = { options: DAYS, startTime: FLOOR, daysFill: null };
  let calls = 0;
  atNow(() => openmeteo.fetchDaysInto(p, 47.99, 7.85, ['temperature', 'rainChance', 'rainAmount', 'wind', 'gust'],
    () => { calls += 1; }));
  assert.equal(calls, 1);
  assert.equal(asked.length, 1);
  const fill = p.daysFill;
  const at = daysAnswer().hourly.time.indexOf(FLOOR);
  assert.equal(fill.startTime, FLOOR);
  assert.equal(fill.tempTrend.length, DAYS_HOURS);
  assert.equal(fill.tempTrend[0], 30 + at / 10, 'the temperature at its stamp');
  assert.equal(fill.windTrend[5], 200 + at + 5);
  assert.equal(fill.rainTrend[0], at + 1, 'the amount of the hour before the next stamp');
  assert.equal(fill.gustTrend[0], 400 + at + 1);
  assert.equal(fill.conditionTrend[0], condition.fromWmo((at + 1) % 2 ? 61 : 3));
  assert.equal(fill.conditionTrend.length, DAYS_HOURS);
  assert.ok(fill.precipTrend.length >= DAYS_HOURS - 1 && fill.precipTrend.every((v) => v === 0.4));
  assert.deepEqual([fill.feelsTrend, fill.dewTrend, fill.cloudTrend, fill.pressureTrend], [[], [], [], []],
    'only the readings it was asked for');
});

test('Open-Meteo\'s days fill that fails, or brings no temperature, leaves the fill as it was and logs no place', () => {
  const lines = [];
  const log = console.log;
  console.log = (line) => { lines.push(String(line)); };
  try {
    const p = { options: DAYS, startTime: FLOOR, daysFill: null };
    responder = (url, ok, fail) => fail({ code: 'openmeteo_status_429' });
    let calls = 0;
    atNow(() => openmeteo.fetchDaysInto(p, 47.99, 7.85, ['temperature'], () => { calls += 1; }));
    responder = (url, ok) => ok(JSON.stringify({ hourly: { time: [FLOOR], precipitation: [1] } }));
    atNow(() => openmeteo.fetchDaysInto(p, 47.99, 7.85, ['temperature'], () => { calls += 1; }));
    responder = (url, ok) => ok('not json');
    atNow(() => openmeteo.fetchDaysInto(p, 47.99, 7.85, ['temperature'], () => { calls += 1; }));
    assert.equal(calls, 3, 'it always calls back');
    assert.equal(p.daysFill, null);
  } finally {
    console.log = log;
  }
  assert.deepEqual(lines, ['[!] Open-Meteo days request failed: openmeteo_status_429']);
  assert.ok(lines.every((line) => line.indexOf('47.99') === -1 && line.indexOf('http') === -1));
});

test('tomorrow.io: the days stay inside the free plan\'s 120 hours', () => {
  assert.equal(tomorrowio.FREE_PLAN_HOURS, 118);
  asked.length = 0;
  responder = (url, ok) => ok(JSON.stringify({ data: { timelines: [{ intervals: Array.from({ length: 119 }, (_, i) => ({
    startTime: new Date((FLOOR + i * HOUR) * 1000).toISOString(),
    values: { temperature: 5, precipitationProbability: 20, weatherCode: 4200 }
  })) }] } }));
  const p = new tomorrowio.TomorrowIoProvider('key');
  p.options = fetchOptions.defaults({ days: true, dayPeakCodes: ['uv'] });
  atNow(() => p.withProviderData(1, 2, false, () => {}, (f) => { throw new Error(JSON.stringify(f)); }));
  const end = Date.parse(decodeURIComponent(/endTime=([^&]+)/.exec(asked[0])[1])) / 1000;
  assert.ok(end - NOW <= 119 * HOUR, 'an hour inside the plan\'s +120 h');
  assert.equal(end, FLOOR + 119 * HOUR);
  assert.equal(p.tempTrend.length, 118);
  assert.equal(readings.daysHours('tomorrowio'), 118);
  assert.equal(p.conditionTrend[0], 'lightrain');
});

test('Yandex: the days ask six days and each hour\'s condition; without them the query is today\'s', () => {
  const days = yandex.buildQuery(1, 2, DAYS_HOURS, false);
  assert.ok(days.indexOf('days(limit: 6)') !== -1);
  assert.ok(days.indexOf('uvIndex condition }') !== -1);
  assert.equal(yandex.buildQuery(1, 2, DAYS_HOURS, true).indexOf('uvIndex condition'), -1, 'nor once rejected');
  assert.ok(yandex.buildQuery(1, 2, 24, false).indexOf('days(limit: 3)') !== -1);
  assert.equal(yandex.buildQuery(1, 2, 68, false).indexOf('uvIndex condition'), -1);
});

/**
 * A One Call answer of 48 hours from FLOOR, with its daily forecast.
 * @returns {Object}
 */
function oneCall() {
  return {
    current: { temp: 40, weather: [{ id: 800 }] },
    hourly: Array.from({ length: 48 }, (_, i) => ({ dt: FLOOR + i * HOUR, temp: 40 + i % 5, pop: 0.1,
      wind_speed: 5, wind_gust: 9, weather: [{ id: 500 }] })),
    daily: Array.from({ length: 8 }, (_, d) => ({ dt: FLOOR + 12 * HOUR + d * 86400,
      temp: { max: 50 + d, min: 30 + d }, weather: [{ id: 801 }] }))
  };
}

/**
 * The free 5 day / 3 hour forecast from FLOOR + 3 h, 40 records.
 * @returns {Object}
 */
function threeHourly() {
  return { list: Array.from({ length: 40 }, (_, k) => ({ dt: FLOOR + (k + 1) * 3 * HOUR,
    main: { temp: 30 + k, pressure: 1010 }, wind: { speed: 6, gust: 12, deg: 90 }, pop: 0.5,
    rain: { '3h': 3 }, weather: [{ id: 501 }] })) };
}

test('OpenWeatherMap: past One Call\'s 48 hours the 3-hourly forecast fills the days, its totals kept', () => {
  asked.length = 0;
  responder = (url, ok) => ok(JSON.stringify(url.indexOf('/data/2.5/forecast') !== -1 ? threeHourly() : oneCall()));
  const p = new OwmProvider('key');
  p.options = DAYS;
  atNow(() => p.withProviderData(1, 2, false, () => {}, (f) => { throw new Error(JSON.stringify(f)); }));
  assert.equal(asked.length, 2);
  assert.equal(asked.length, readings.requests('openweathermap', false, undefined, true), 'as the source plan counts');
  assert.ok(asked[1].indexOf('https://api.openweathermap.org/data/2.5/forecast?appid=key&lat=1&lon=2&units=imperial') === 0);
  // The 3-hourly forecast reaches 5 days from now (40 records), so the days stop 3 hours short.
  assert.equal(p.tempTrend.length, 120);
  assert.equal(readings.daysHours('openweathermap'), 120);
  // Hour 49 is in the record stamped 51 h on (its 3 hours: 48 to 51), a third of the way from
  // the record at 48 h to it; hour 48 is the record at 48 h itself.
  assert.equal(p.tempTrend[48], 45);
  assert.equal(p.tempTrend[49], 45 + 1 / 3);
  assert.equal(p.rainTrend[48], 1);
  assert.equal(p.conditionTrend[48], 'rain');
  assert.equal(p.conditionTrend[0], 'lightrain');
  assert.deepEqual(p.dailyForecast[0], { at: FLOOR + 12 * HOUR, high: 50, low: 30, condition: 'fair' });
  // Without the days: One Call alone, as always.
  asked.length = 0;
  const plain = new OwmProvider('key');
  atNow(() => plain.withProviderData(1, 2, false, () => {}, (f) => { throw new Error(JSON.stringify(f)); }));
  assert.equal(asked.length, 1);
  assert.equal(asked.length, readings.requests('openweathermap', false));
  assert.equal(plain.tempTrend.length, 48);
});

/**
 * A v3 hourly/10day answer from FLOOR + 1 h (WU drops the hour in progress), 240 hours.
 * @returns {Object}
 */
function wuHourly() {
  const times = Array.from({ length: 240 }, (_, i) => FLOOR + (i + 1) * HOUR);
  return { validTimeUtc: times, temperature: times.map((t, i) => 40 + i % 3), precipChance: times.map(() => 30),
    qpf: times.map(() => 0.01), iconCode: times.map(() => 12), windSpeed: times.map(() => 5) };
}

test('Weather Underground: the days ask v3 hourly/10day and daily/5day, the daily\'s calendar-day highs and lows', () => {
  localStorage.setItem(require('../../../../src/pkjs/settings/domain/storage-keys').WU_API_KEY, 'abc');
  asked.length = 0;
  responder = (url, ok) => {
    if (url.indexOf('/observations/current') !== -1) { ok(JSON.stringify({ temperature: 41, iconCode: 26 })); return; }
    if (url.indexOf('/hourly/10day') !== -1) { ok(JSON.stringify(wuHourly())); return; }
    if (url.indexOf('/daily/5day') !== -1) {
      ok(JSON.stringify({ validTimeUtc: [FLOOR + 7 * HOUR, FLOOR + 31 * HOUR], calendarDayTemperatureMax: [45, 47],
        calendarDayTemperatureMin: [33, 35], temperatureMax: [null, 47],
        daypart: [{ iconCode: [null, 11, 32, 29] }] }));
      return;
    }
    throw new Error('unexpected ' + url);
  };
  const p = new WuProvider();
  p.options = DAYS;
  atNow(() => p.withProviderData(1, 2, false, () => {}, (f) => { throw new Error(JSON.stringify(f)); }));
  assert.deepEqual(asked.slice(1), [
    'https://api.weather.com/v3/wx/forecast/hourly/10day?geocode=1,2&format=json&units=e&language=en-US&apiKey=abc',
    'https://api.weather.com/v3/wx/forecast/daily/5day?geocode=1,2&format=json&units=e&language=en-US&apiKey=abc'
  ]);
  assert.equal(asked.length, readings.requests('wunderground', false, undefined, true),
    'as the source plan counts: the key scraped before is stored');
  assert.equal(p.startTime, FLOOR, 'the hour in progress is anchored as the 48-hour feed\'s');
  assert.equal(p.tempTrend.length, DAYS_HOURS);
  assert.equal(p.rainTrend[1], 0.254);
  assert.equal(p.conditionTrend[1], 'rain');
  assert.deepEqual(p.dailyForecast, [
    { at: FLOOR + 7 * HOUR, high: 45, low: 33, condition: 'showers' },
    { at: FLOOR + 31 * HOUR, high: 47, low: 35, condition: 'clear' }
  ]);
});
