const test = require('node:test');
const assert = require('node:assert/strict');

const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
var responder;
WeatherProvider.request = function(url, type, onSuccess, onError) { responder(url, onSuccess, onError); };
const OpenWeatherMapProvider = require('../../../../src/pkjs/weather/adapter/providers/openweathermap.js');
const fetchOptions = require('../../../../src/pkjs/weather/domain/fetch-options.js');

function round4(n) { return Math.round(n * 10000) / 10000; }

/**
 * A two-hour One Call response with rain+snow, wind/gust and a UV reading.
 * @returns {Object} Parsed One Call response.
 */
function twoHourResponse() {
  return {
    current: { temp: 71 },
    daily: [{}, {}],
    hourly: [
      { temp: 50, pop: 0.4, rain: { '1h': 1.5 }, snow: { '1h': 0.5 }, wind_speed: 10, wind_gust: 20, uvi: 3, dt: 1700000000 },
      { temp: 60, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, dt: 1700003600 }
    ]
  };
}

test('OWM maps One Call hourly into trends with imperial→metric conversions', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify(twoHourResponse()));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ fetchUv: true });
  var ok = false;
  p.withProviderData(0, 0, false, function() { ok = true; }, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });

  assert.equal(ok, true, 'onSuccess fires');
  assert.deepEqual(p.tempTrend, [50, 60], '°F passthrough (units=imperial)');
  assert.deepEqual(p.precipTrend, [0.4, 0], 'OWM pop is already 0..1 — no /100');
  assert.deepEqual(p.rainTrend, [2.0, 0], 'rain.1h + snow.1h in mm');
  assert.equal(round4(p.windTrend[0]), 16.0934, 'wind mph→km/h');
  assert.equal(p.windTrend[1], 0);
  assert.equal(round4(p.gustTrend[0]), 32.1868, 'gust mph→km/h');
  assert.deepEqual(p.uvTrend, [3, 0], 'uvi passthrough');
  assert.equal(p.startTime, 1700000000, 'startTime = hourly[0].dt');
  assert.equal(p.currentTemp, 71, 'currentTemp = current.temp');
});

// UV rides the one cached response (no extra request), but "no UV selection"
// means no UV data — adoptMapped's fetchUv gate, the same on every provider.
test('OWM leaves uvTrend empty when options.fetchUv is off', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify(twoHourResponse()));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ fetchUv: false });
  var ok = false;
  p.withProviderData(0, 0, false, function() { ok = true; }, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(ok, true, 'onSuccess fires');
  assert.deepEqual(p.uvTrend, [], 'the uvi series is not adopted');
  assert.deepEqual(p.tempTrend, [50, 60], 'the rest of the forecast still lands');
});

test('OWM clears a reused instance\'s previous uvTrend when fetchUv turns off', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify(twoHourResponse()));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ fetchUv: true });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.uvTrend, [3, 0]);
  p.options = fetchOptions.defaults({ fetchUv: false });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.uvTrend, [], 'no stale UV series carried into the new cycle');
});

test('OWM mapOneCall emits only the mapped vocabulary (WeatherProvider.MAPPED_KEYS), core keys included', () => {
  const response = twoHourResponse();
  response.current.feels_like = 68;
  response.current.humidity = 55;
  response.current.wind_speed = 4;
  const mapped = OpenWeatherMapProvider.mapOneCall(response);
  const keys = WeatherProvider.MAPPED_KEYS;
  Object.keys(mapped).forEach((k) => assert.ok(keys.all.indexOf(k) !== -1, 'not a mapped key: ' + k));
  keys.core.forEach((k) => assert.ok(Object.prototype.hasOwnProperty.call(mapped, k), 'core key missing: ' + k));
});

test('OWM maps One Call hourly pressure (sea-level hPa) into pressureTrend', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 71 },
      daily: [{}, {}],
      hourly: [
        { temp: 50, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, pressure: 1015, dt: 1700000000 },
        // no pressure key -> 0, which forecast-series rejects (line off)
        { temp: 60, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, dt: 1700003600 }
      ]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.pressureTrend, [1015, 0]);
});

test('OWM maps One Call hourly clouds (%) into cloudTrend', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 71 },
      daily: [{}, {}],
      hourly: [
        { temp: 50, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, clouds: 75, dt: 1700000000 },
        { temp: 60, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, dt: 1700003600 }
      ]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.cloudTrend, [75, 0]);
  assert.equal(p.currentCloud, 75, 'the Cloud cover slot\'s: the first hour\'s');
});

test('OWM: a first hour without clouds is no cover now, though the line draws it as 0', () => {
  const mapped = OpenWeatherMapProvider.mapOneCall({ current: { temp: 71 }, daily: [],
    hourly: [{ temp: 50, pop: 0, dt: 1700000000 }, { temp: 60, pop: 0, clouds: 40, dt: 1700003600 }] });
  assert.deepEqual(mapped.cloudTrend, [0, 40]);
  const p = new OpenWeatherMapProvider('test-key');
  p.adoptMapped(mapped);
  assert.equal(p.currentCloud, null);
});

test('OWM maps One Call feels_like (already °F) into feelsTrend/currentFeels', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 71, feels_like: 68.2 },
      daily: [{}, {}],
      hourly: [
        { temp: 50, feels_like: 45.5, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, dt: 1700000000 },
        // no feels_like -> falls back to the hour's temp (numeric series, no 0 °F spike)
        { temp: 60, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, dt: 1700003600 }
      ]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.feelsTrend, [45.5, 60]);
  assert.equal(p.currentFeels, 68.2);
});

test('OWM ships no feels data when options.fetchFeels is off', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 71, feels_like: 68.2, humidity: 60, wind_speed: 5 },
      daily: [{}, {}],
      hourly: [{ temp: 50, feels_like: 45.5, humidity: 60, pop: 0, wind_speed: 5, wind_gust: 0, uvi: 0, dt: 1700000000 }]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ fetchFeels: false });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.feelsTrend, []);
  assert.equal(p.currentFeels, null);
  assert.equal(Object.prototype.hasOwnProperty.call(p, 'humidityTrend'), false, 'resolver input, never stored');
});

// --- dew point + wind bearing -------------------------------------------------
// Both are transient normalized fields (never wired): dewTrend in °F — which OWM
// already reports, because the One Call request is units=imperial — and
// windDirTrend in degrees 0-359, the meteorological "comes from" convention.

/**
 * Build a full-length One Call `hourly` array so the trends line up with
 * provider.numEntries (24).
 * @param {Function} overrides (index) => extra fields merged into that hour.
 * @returns {Object[]} 24 hourly entries.
 */
function hourly24(overrides) {
  const out = [];
  for (let i = 0; i < 24; i += 1) {
    out.push(Object.assign({
      temp: 50 + i, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0,
      dew_point: 40 + i,          // °F already (units=imperial)
      wind_deg: (i * 15) % 360,
      dt: 1700000000 + i * 3600
    }, overrides ? overrides(i) : {}));
  }
  return out;
}

/**
 * Run the adapter over a One Call response and hand back the provider.
 * @param {Object[]} hourly One Call hourly entries.
 * @returns {Object} The populated OpenWeatherMapProvider.
 */
function providerFor(hourly) {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({ current: { temp: 71 }, daily: [{}, {}], hourly: hourly }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  return p;
}

test('OWM maps One Call hourly dew_point (already °F) into dewTrend', () => {
  const p = providerFor(hourly24());
  assert.equal(p.dewTrend.length, p.numEntries, 'one dew entry per hourly slot');
  assert.equal(p.dewTrend.length, p.tempTrend.length, 'aligned with the other trends');
  p.dewTrend.forEach((v) => {
    assert.equal(typeof v, 'number');
    assert.ok(v > -80 && v < 100, `${v} is not a plausible °F dew point`);
  });
  assert.equal(p.dewTrend[0], 40, 'passthrough — units=imperial means no conversion');
  assert.equal(p.dewTrend[23], 63);
});

test('OWM maps One Call hourly wind_deg into windDirTrend', () => {
  const p = providerFor(hourly24());
  assert.equal(p.windDirTrend.length, p.numEntries, 'one bearing per hourly slot');
  p.windDirTrend.forEach((v) => {
    assert.equal(typeof v, 'number');
    assert.ok(v >= 0 && v < 360, `${v} is outside [0, 360)`);
  });
  assert.equal(p.windDirTrend[0], 0);
  assert.equal(p.windDirTrend[6], 90, 'an easterly, "comes from" — not flipped downwind here');
});

test('OWM folds an out-of-range bearing into [0, 360)', () => {
  const p = providerFor(hourly24((i) => (i === 0 ? { wind_deg: 360 } : (i === 1 ? { wind_deg: -90 } : {}))));
  assert.equal(p.windDirTrend[0], 0, '360 is due north, same as 0');
  assert.equal(p.windDirTrend[1], 270);
  p.windDirTrend.forEach((v) => assert.ok(v >= 0 && v < 360, `${v} is outside [0, 360)`));
});

test('OWM marks a missing hour null rather than 0 (0 °F and 0° are real values)', () => {
  const p = providerFor(hourly24((i) => (i === 5 ? { dew_point: undefined, wind_deg: undefined } : {})));
  assert.equal(p.dewTrend.length, p.numEntries, 'a gap never shortens the series');
  assert.equal(p.windDirTrend.length, p.numEntries);
  assert.equal(p.dewTrend[5], null);
  assert.equal(p.windDirTrend[5], null);
  assert.equal(p.dewTrend[0], 40, 'the sound hours are untouched');
  assert.equal(p.windDirTrend[0], 0);
});

test('OWM degrades to empty trends when the response carries neither field', () => {
  const p = providerFor(hourly24(() => ({ dew_point: undefined, wind_deg: undefined })));
  assert.deepEqual(p.dewTrend, [], 'unsourced → [] so getPayload omits DEW_TREND');
  assert.deepEqual(p.windDirTrend, [], 'unsourced → [] so getPayload omits WIND_DIR_TREND');
});

test('OWM leaves currentFeels null when current.feels_like is missing', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 71 },
      daily: [{}, {}],
      hourly: [{ temp: 50, pop: 0, wind_speed: 0, wind_gust: 0, uvi: 0, dt: 1700000000 }]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.currentFeels, null, 'null → FEELS_CURRENT omitted, temp slot degrades');
});

test('OWM asks One Call once a fetch: the forecast and the sun times ride one response', () => {
  const urls = [];
  responder = function(url, onSuccess) {
    urls.push(url);
    const response = twoHourResponse();
    response.daily = [{ sunrise: 1782009780, sunset: 1782070380 }, { sunrise: 1782096180, sunset: 1782156780 }];
    onSuccess(JSON.stringify(response));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(p.sunTimes, [{ type: 'sunrise', at: 1782009780 }, { type: 'sunset', at: 1782070380 },
    { type: 'sunrise', at: 1782096180 }, { type: 'sunset', at: 1782156780 }]);
  p.withSunEvents(52.52, 13.40, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(urls.length, 1, 'the sun events ask nothing more');
});

test('OWM sends no sun times with fewer than two days, and the sun events take SunCalc\'s', (t) => {
  const now = Date.parse('2026-06-21T12:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: now });
  const p = sunFrom([{ sunrise: 1782009780, sunset: 1782070380 }]);
  assert.equal(p.sunTimes, null);
  let got = null;
  p.withSunEvents(52.52, 13.40, (events) => { got = events; },
    (f) => { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(got, require('../../../../src/pkjs/weather/domain/sun-events.js').nextSunEvents(new Date(now), 52.52, 13.40));
});

/**
 * An OWM provider that adopted a One Call answer with this `daily`.
 * @param {Array} daily One Call `daily`.
 * @returns {Object} The provider.
 */
function sunFrom(daily) {
  const p = new OpenWeatherMapProvider('test-key');
  const response = twoHourResponse();
  response.daily = daily;
  p.adoptMapped(OpenWeatherMapProvider.mapOneCall(response));
  return p;
}

// In polar day/night One Call leaves daily sunrise/sunset out (or sends 0).
// The sun-events override this replaced handed back [], which crashed the payload build.
test('OWM withSunEvents still yields a sun-event pair when daily sunrise/sunset are missing', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-21T12:00:00Z') });
  [[{}, {}], [{ sunrise: 0, sunset: 0 }, { sunrise: 0, sunset: 0 }]].forEach((daily) => {
    const p = sunFrom(daily);
    let got = null;
    p.withSunEvents(69.65, 18.96, (events) => { got = events; },
      (f) => { throw new Error('unexpected failure ' + JSON.stringify(f)); });
    assert.deepEqual(got.map((e) => e.type), ['sunrise', 'sunset'],
      JSON.stringify(daily) + ': the midnight-sun pair (no night on the chart)');
  });
});

// OWM's own times get the fetch's span like SunCalc's do
// (test/weather/domain/sun-events.test.js): a longer fetch's polar pair reaches further (68 h: five days).
test('OWM withSunEvents passes the fetch\'s span to the polar pair (68 h: five days out, 48 h: four)', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-21T12:00:00Z') });
  const midnight = Date.parse('2026-06-21T00:00:00Z');
  [[68, 5], [48, 4], [26, 4], [24, 3]].forEach(([span, days]) => {
    const p = sunFrom([{}, {}]);
    p.options = fetchOptions.defaults({ forecastHours: span });
    let got = null;
    p.withSunEvents(69.65, 18.96, (events) => { got = events; },
      (f) => { throw new Error('unexpected failure ' + JSON.stringify(f)); });
    assert.deepEqual(got.map((e) => e.type), ['sunrise', 'sunset'], span + ' h: midnight sun');
    assert.equal(got[1].date.getTime(), midnight + days * 86400 * 1000,
      span + ' h: the far end ' + days + ' days past UTC midnight');
  });
});

test('OWM withSunEvents keeps its own daily times when they are usable', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-21T12:00:00Z') });
  const p = sunFrom([
    { sunrise: 1782009780, sunset: 1782070380 },
    { sunrise: 1782096180, sunset: 1782156780 }
  ]);
  let got = null;
  p.withSunEvents(52.52, 13.40, (events) => { got = events; },
    (f) => { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(got.map((e) => e.date.getTime() / 1000), [1782070380, 1782096180]);
});

// The day midnight sun begins, One Call can list a sunrise with no sunset.
// Its next two upcoming events are then two sunrises, which the watch would
// read as a sunrise and a sunset. The sun events take SunCalc's pair instead.
test('OWM withSunEvents falls back to SunCalc when its daily times make no usable pair', (t) => {
  const now = Date.parse('2026-06-20T00:30:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: now });
  const p = sunFrom([
    { sunrise: Date.parse('2026-06-20T01:00:00Z') / 1000, sunset: 0 },
    { sunrise: Date.parse('2026-06-21T00:55:00Z') / 1000, sunset: Date.parse('2026-06-21T23:10:00Z') / 1000 }
  ]);
  let got = null;
  p.withSunEvents(66.6, 25.7, (events) => { got = events; },
    (f) => { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.deepEqual(got, require('../../../../src/pkjs/weather/domain/sun-events.js').nextSunEvents(new Date(now), 66.6, 25.7));
  assert.notEqual(got[0].type, got[1].type);
});

// --- the Units tab's feels-like formula ----------------------------------------
// One Call carries hourly + current humidity (%) and wind (mph under units=imperial),
// so 'steadman' recomputes from the same response; a missing humidity hour keeps the
// API feels_like, a missing current wind stays null (never "calm").
const feelsLikeF = require('../../../../src/pkjs/weather/domain/feels-like.js').feelsLikeF;
const mphToKmh = require('../../../../src/pkjs/wire/domain/wire-units.js').mphToKmh;

test('OWM + steadman recomputes feels from humidity/wind, API value where humidity is missing', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 59, feels_like: 57, humidity: 60, wind_speed: 6.2 },
      daily: [{}, {}],
      hourly: [
        { temp: 59, feels_like: 57, humidity: 60, pop: 0, wind_speed: 6.2, wind_gust: 0, uvi: 0, dt: 1700000000 },
        { temp: 60, feels_like: 58, pop: 0, wind_speed: 6.2, wind_gust: 0, uvi: 0, dt: 1700003600 }
      ]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ feelsFormula: 'steadman' });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  const expected = feelsLikeF(59, 60, mphToKmh(6.2));
  assert.deepEqual(p.feelsTrend, [expected, 58]);
  assert.equal(p.currentFeels, expected);
});

test('OWM + steadman degrades to the API current when the observation lacks wind', () => {
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({
      current: { temp: 59, feels_like: 57, humidity: 60 },
      daily: [{}, {}],
      hourly: [{ temp: 59, feels_like: 57, humidity: 60, pop: 0, wind_speed: 6.2, wind_gust: 0, uvi: 0, dt: 1700000000 }]
    }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ feelsFormula: 'steadman' });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.currentFeels, 57);
});

// Emery's long span (forecast-span.js): One Call's 48 hourly entries all travel, and stop there.
test('long span: OWM sends all 48 One Call hours on a 48 h or 68 h window, 24 on the default', () => {
  const hourly = [];
  for (let i = 0; i < 48; i += 1) {
    hourly.push({ temp: 50 + i, pop: 0.1, wind_speed: 5, wind_gust: 9, uvi: i % 9, pressure: 1010,
      clouds: 40, feels_like: 48 + i, dew_point: 40, wind_deg: 90, humidity: 50, dt: 1700000000 + i * 3600 });
  }
  responder = function(url, onSuccess) {
    onSuccess(JSON.stringify({ current: { temp: 71 }, daily: [{}, {}], hourly: hourly }));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.options = fetchOptions.defaults({ fetchUv: true, forecastHours: 48 });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  const payload = p.getPayload();
  assert.equal(payload.NUM_ENTRIES, 48);
  ['TEMP_RAW_TREND', 'PRECIP_TREND_UINT8', 'RAIN_TREND_UINT8', 'WIND_TREND_UINT8', 'GUST_TREND_UINT8',
    'UV_TREND_UINT8', 'CLOUD_TREND', 'PRESSURE_TREND', 'FEELS_TREND', 'DEW_TREND'].forEach((k) =>
    assert.equal(payload[k].length, 48, k));
  // The long span's 68 h window: One Call has no more than 48 hours, so the feed is short.
  p.options = fetchOptions.defaults({ fetchUv: true, forecastHours: 68 });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.getPayload().NUM_ENTRIES, 48);
  assert.equal(p.getPayload().TEMP_RAW_TREND.length, 48);
  p.options = fetchOptions.defaults({ fetchUv: true });
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.getPayload().NUM_ENTRIES, 24);
});

// --- the weather condition now ------------------------------------------------------
// One Call's current block lists its conditions, the primary first (weather/domain/condition.js).

test('OWM names the condition now from current.weather[0].id', () => {
  responder = function(url, onSuccess) {
    const response = twoHourResponse();
    response.current.weather = [{ id: 802, main: 'Clouds', icon: '03d' }, { id: 500, main: 'Rain' }];
    response.hourly[0].weather = [{ id: 211 }];   // a later hour's: not now
    onSuccess(JSON.stringify(response));
  };
  const p = new OpenWeatherMapProvider('test-key');
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.currentCondition, 'partly', 'the first (primary) entry');
  assert.equal(p.getPayload().CURRENT_CONDITION, 'partly');
});

test('OWM names no condition when current.weather names none, and a reused instance drops it', () => {
  [undefined, [], [null], 'x', [{ id: 900 }], [{ main: 'Clouds' }]].forEach((weather) => {
    const response = twoHourResponse();
    if (weather !== undefined) { response.current.weather = weather; }
    const mapped = OpenWeatherMapProvider.mapOneCall(response);
    assert.equal(mapped.currentCondition, null, 'weather ' + JSON.stringify(weather));
    assert.deepEqual(mapped.tempTrend, [50, 60], 'the rest maps as before');
  });
  // One reused instance, two cycles' One Call answers.
  const p = new OpenWeatherMapProvider('test-key');
  const snowy = twoHourResponse();
  snowy.current.weather = [{ id: 601 }];
  responder = function(url, onSuccess) { onSuccess(JSON.stringify(snowy)); };
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.currentCondition, 'snow');
  responder = function(url, onSuccess) { onSuccess(JSON.stringify(twoHourResponse())); };
  p.withProviderData(0, 0, false, function() {}, function(f) { throw new Error('unexpected failure ' + JSON.stringify(f)); });
  assert.equal(p.currentCondition, null, 'not the previous cycle\'s');
  assert.equal('CURRENT_CONDITION' in p.getPayload(), false);
});
