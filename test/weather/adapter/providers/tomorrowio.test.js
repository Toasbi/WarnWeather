// test/weather/adapter/providers/tomorrowio.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const tomorrowio = require('../../../../src/pkjs/weather/adapter/providers/tomorrowio.js');
const fetchOptions = require('../../../../src/pkjs/weather/domain/fetch-options.js');
const { PEAK_HOURS } = require('../../../../src/pkjs/weather/domain/hourly-window.js');
const mapResponse = tomorrowio.mapResponse;

// BASE is hour-aligned: 1718841600 / 3600 === 477456 exactly.
const BASE = 1718841600;

/** One 1h Timelines interval, shaped like the tomorrow.io v4 response. @returns {Object} */
function interval(i) {
  return {
    startTime: new Date((BASE + i * 3600) * 1000).toISOString(),
    values: {
      temperature: 10 + i,             // °C (units=metric)
      precipitationProbability: i,     // percent 0..100
      precipitationIntensity: i / 10,  // mm/h
      windSpeed: i,                    // m/s
      windGust: i + 2,                 // m/s
      uvIndex: i % 12
    }
  };
}

/** A response with 30 hourly intervals starting at BASE. @returns {Object} */
function sampleResponse() {
  const intervals = [];
  for (let i = 0; i < 30; i += 1) intervals.push(interval(i));
  return { data: { timelines: [{ timestep: '1h', intervals }] } };
}

test('mapResponse anchors at the current hour and converts units', () => {
  const nowEpoch = BASE + 3 * 3600 + 600; // 03:10 -> anchor at bucket 3
  const out = mapResponse(sampleResponse(), nowEpoch);

  assert.equal(out.tempTrend.length, 24);
  assert.equal(out.startTime, BASE + 3 * 3600);
  assert.equal(out.tempTrend[0], 13 * 9 / 5 + 32);        // 13 °C -> 55.4 °F
  assert.equal(out.currentTemp, 13 * 9 / 5 + 32);         // anchor bucket doubles as "now"
  assert.equal(out.precipTrend[0], 0.03);                 // 3 % -> 0.03 fraction
  assert.equal(out.rainTrend[0], 0.3);                    // mm/h passthrough
  assert.equal(out.windTrend[0], 3 * 3.6);                // m/s -> km/h
  assert.equal(out.gustTrend[0], 5 * 3.6);
  assert.equal(out.uvTrend[0], 3);
  assert.equal(out.tempTrend[23], (13 + 23) * 9 / 5 + 32);
});

test('mapResponse emits only the mapped vocabulary (WeatherProvider.MAPPED_KEYS), core keys included', () => {
  const mapped = mapResponse(sampleResponse(), BASE + 3 * 3600 + 600);
  const keys = require('../../../../src/pkjs/weather/adapter/provider.js').MAPPED_KEYS;
  Object.keys(mapped).forEach((k) => assert.ok(keys.all.indexOf(k) !== -1, 'not a mapped key: ' + k));
  keys.core.forEach((k) => assert.ok(Object.prototype.hasOwnProperty.call(mapped, k), 'core key missing: ' + k));
});

test('mapResponse carries the UV series on to PEAK_HOURS; every other trend keeps 24', () => {
  const r = sampleResponse();
  for (let i = 30; i < 60; i += 1) r.data.timelines[0].intervals.push(interval(i));
  const out = mapResponse(r, BASE + 3 * 3600);
  assert.equal(out.uvTrend.length, PEAK_HOURS);
  assert.equal(out.uvTrend[PEAK_HOURS - 1], (3 + PEAK_HOURS - 1) % 12);
  assert.equal(out.tempTrend.length, 24);
  // The 30-interval fixture leaves 27 from anchor 3: UV stops where the feed does.
  assert.equal(mapResponse(sampleResponse(), BASE + 3 * 3600).uvTrend.length, 27);
});

test('mapResponse returns null when fewer than 24 buckets remain after the anchor', () => {
  const nowEpoch = BASE + 10 * 3600; // 30 - 10 = 20 < 24
  assert.equal(mapResponse(sampleResponse(), nowEpoch), null);
});

test('mapResponse returns null on malformed input', () => {
  assert.equal(mapResponse(null, BASE), null);
  assert.equal(mapResponse({}, BASE), null);
  assert.equal(mapResponse({ data: {} }, BASE), null);
  assert.equal(mapResponse({ data: { timelines: [] } }, BASE), null);
  assert.equal(mapResponse({ data: { timelines: [{ intervals: 'nope' }] } }, BASE), null);
});

test('missing/non-numeric optional values collapse to 0 (temperature too — yandex convention), not the chance', () => {
  const r = sampleResponse();
  r.data.timelines[0].intervals[0].values = {}; // bucket 0 loses everything
  r.data.timelines[0].intervals[1].values.precipitationProbability = 'n/a';
  const out = mapResponse(r, BASE);              // anchor at bucket 0
  assert.equal(out.tempTrend[0], 0);
  assert.deepEqual(out.precipTrend.slice(0, 3), [null, null, 0.02],
    'no chance is null, as Met.no\'s: the slot prints --, the graph draws 0');
  assert.equal(out.windTrend[0], 0);
  assert.equal(out.currentTemp, 0);
});

test('buildUrl floors the hour, requests 1h metric timelines with the reduced field list', () => {
  const url = tomorrowio.buildUrl(52.52, 13.41, 'KEY123', BASE + 1234);
  assert.match(url, /^https:\/\/api\.tomorrow\.io\/v4\/timelines\?/);
  assert.match(url, /location=52\.52,13\.41/);
  assert.match(url, /timesteps=1h/);
  assert.match(url, /units=metric/);
  assert.match(url, /fields=temperature,precipitationProbability,precipitationIntensity,windSpeed,windGust,uvIndex/);
  assert.match(url, /apikey=KEY123/);
  const startIso = encodeURIComponent(new Date(BASE * 1000).toISOString());
  const endIso = encodeURIComponent(new Date((BASE + (PEAK_HOURS + 1) * 3600) * 1000).toISOString());
  assert.ok(url.indexOf('startTime=' + startIso) >= 0, 'startTime is the floored hour');
  assert.ok(url.indexOf('endTime=' + endIso) >= 0,
    'endTime is floored hour + (PEAK_HOURS + 1) h: the UV series reads PEAK_HOURS buckets');
  // weatherCode names the weather condition now; still no 1d fields — nothing consumes them
  assert.match(url, /fields=[^&]*\bweatherCode\b/);
  assert.doesNotMatch(url, /1d/);
});

test('tomorrow.io names the condition now from the anchor interval\'s weatherCode', () => {
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => { iv.values.weatherCode = i === 3 ? 4200 : 8000; });
  const out = mapResponse(json, BASE + 3 * 3600 + 600); // anchor at bucket 3
  assert.equal(out.currentCondition, 'lightrain', 'the anchor\'s, the moment currentTemp describes');
  [[1101, 'partly'], [1001, 'cloudy'], [5101, 'heavysnow'], [6201, 'freezing']].forEach(([code, id]) => {
    json.data.timelines[0].intervals[3].values.weatherCode = code;
    assert.equal(mapResponse(json, BASE + 3 * 3600 + 600).currentCondition, id, 'weatherCode ' + code);
  });
});

test('tomorrow.io names no condition when the anchor interval names none', () => {
  const nowEpoch = BASE + 3 * 3600 + 600;
  assert.equal(mapResponse(sampleResponse(), nowEpoch).currentCondition, null, 'no weatherCode');
  [0, null, 'x', 9999].forEach((code) => {
    const json = sampleResponse();
    json.data.timelines[0].intervals[3].values.weatherCode = code;
    json.data.timelines[0].intervals[4].values.weatherCode = 1000;
    const out = mapResponse(json, nowEpoch);
    assert.equal(out.currentCondition, null, 'weatherCode ' + JSON.stringify(code));
    assert.equal(out.tempTrend.length, 24, 'the rest maps as before');
  });
});

const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
const TomorrowIoProvider = tomorrowio.TomorrowIoProvider;

test('TomorrowIoProvider identity, inheritance, base sun events', () => {
  const p = new TomorrowIoProvider('KEY123');
  assert.equal(p.id, 'tomorrowio');
  assert.equal(p.name, 'Tomorrow.io');
  assert.equal(p.apiKey, 'KEY123');
  assert.ok(p instanceof WeatherProvider);
  assert.equal(p.withSunEvents, WeatherProvider.prototype.withSunEvents);
});

test('withProviderData fails fast without an API key and makes no request', () => {
  const p = new TomorrowIoProvider('');
  let failed = null;
  p.withProviderData(52.52, 13.41, false, () => { throw new Error('should not succeed'); },
    (f) => { failed = f; });
  assert.equal(failed.stage, 'provider_data');
  assert.equal(failed.code, 'tomorrowio_missing_api_key');
});

// Minimal XHR mock (yandex.test.js pattern).
function MockXhr() {
  this.headers = {};
  MockXhr.last = this;
}
MockXhr.prototype.open = function(type, url) { this.opened = { type: type, url: url }; };
MockXhr.prototype.setRequestHeader = function(name, value) { this.headers[name] = value; };
MockXhr.prototype.send = function(body) { this.sent = true; this.body = body; };

/** 30 hourly intervals spanning -3h..+26h around now, so >=24 future buckets always exist. */
function liveSampleResponse() {
  const hourFloorSec = Math.floor(Date.now() / 3600000) * 3600;
  const intervals = [];
  for (let i = -3; i < 27; i += 1) {
    intervals.push({
      startTime: new Date((hourFloorSec + i * 3600) * 1000).toISOString(),
      values: { temperature: 20, precipitationProbability: 10, precipitationIntensity: 0,
        windSpeed: 2, windGust: 4, uvIndex: 1, dewPoint: 12, windDirection: 250 }
    });
  }
  return { data: { timelines: [{ timestep: '1h', intervals }] } };
}

test('withProviderData GETs the built URL; onload populates fields; uv gated on fetchUv', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  try {
    const p = new TomorrowIoProvider('KEY123');
    let succeeded = false;
    let failed = null;
    p.withProviderData(52.52, 13.41, false, () => { succeeded = true; }, (f) => { failed = f; });

    const xhr = MockXhr.last;
    assert.equal(xhr.opened.type, 'GET');
    assert.match(xhr.opened.url, /^https:\/\/api\.tomorrow\.io\/v4\/timelines\?/);
    assert.equal(succeeded, false, 'onSuccess must not fire before onload');

    xhr.status = 200;
    xhr.responseText = JSON.stringify(liveSampleResponse());
    xhr.onload();

    assert.equal(failed, null);
    assert.equal(succeeded, true);
    assert.equal(p.tempTrend.length, 24);
    assert.equal(p.uvTrend.length, 0, 'uvTrend stays empty unless fetchUv is set');
    assert.equal(typeof p.startTime, 'number');
  } finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('withProviderData maps HTTP 401 and 429 onto tomorrowio_status_* failure codes', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  try {
    for (const status of [401, 429]) {
      const p = new TomorrowIoProvider('BADKEY');
      let failed = null;
      p.withProviderData(0, 0, false, () => { throw new Error('no'); }, (f) => { failed = f; });
      const xhr = MockXhr.last;
      xhr.status = status;
      xhr.responseText = '';
      xhr.onload();
      assert.equal(failed.stage, 'provider_data');
      assert.equal(failed.code, 'tomorrowio_status_' + status);
    }
  } finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('tomorrow.io requests and maps pressureSeaLevel (not pressureSurfaceLevel)', () => {
  assert.ok(tomorrowio.buildUrl(52.52, 13.41, 'KEY123', BASE + 1234).includes('pressureSeaLevel'),
    'fields must request pressureSeaLevel');
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => { iv.values.pressureSeaLevel = 1000 + i; });
  const out = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600);
  assert.equal(out.pressureTrend[0], 1003);
  assert.equal(out.pressureTrend.length, 24);
});

test('tomorrow.io yields 0 for a missing pressureSeaLevel (forecast-series rejects it)', () => {
  const out = tomorrowio.mapResponse(sampleResponse(), BASE + 3 * 3600 + 600);
  assert.equal(out.pressureTrend[0], 0);
});

test('tomorrow.io requests and maps cloudCover, a missing hour as 0', () => {
  assert.ok(tomorrowio.buildUrl(52.52, 13.41, 'KEY123', BASE + 1234).includes('cloudCover'),
    'fields must request cloudCover');
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => { if (i !== 4) { iv.values.cloudCover = i * 2; } });
  const out = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600);
  assert.equal(out.cloudTrend[0], 6);
  assert.equal(out.cloudTrend[1], 0, 'missing cloudCover zero-fills');
  assert.equal(out.cloudTrend.length, 24);
  assert.equal(out.currentCloud, 6, 'the Cloud cover slot\'s: the anchor bucket\'s');
  assert.equal(tomorrowio.mapResponse(json, BASE + 4 * 3600 + 600).currentCloud, undefined,
    'an anchor without it: none (adoptMapped), never a clear sky');
});

test('tomorrow.io requests temperatureApparent and maps it °C→°F into feelsTrend', () => {
  assert.ok(tomorrowio.buildUrl(52.52, 13.41, 'KEY123', BASE + 1234).includes('temperatureApparent'),
    'fields must request temperatureApparent');
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => { iv.values.temperatureApparent = 5 + i; });
  const out = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600); // anchor at bucket 3
  assert.equal(out.feelsTrend.length, 24);
  assert.equal(out.feelsTrend[0], 8 * 9 / 5 + 32);   // 8 °C -> 46.4 °F
  assert.equal(out.currentFeels, 8 * 9 / 5 + 32, 'anchor bucket doubles as "now"');
});

test('tomorrow.io feels: missing hour falls back to the mapped temp; missing anchor → null current', () => {
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => {
    if (i !== 3) { iv.values.temperatureApparent = 5 + i; } // anchor bucket has no feels
  });
  const out = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600);
  assert.equal(out.feelsTrend[0], out.tempTrend[0], 'missing hour backfills from temp');
  assert.equal(out.feelsTrend[1], 9 * 9 / 5 + 32);
  assert.equal(out.currentFeels, null, 'null → FEELS_CURRENT omitted, temp slot degrades');
});

/**
 * Decorate the 30-interval fixture with dew point (°C) and wind bearing (degrees).
 * @param {Object} json A sampleResponse() result, mutated in place.
 * @param {Function} dew i => dew point in °C, or undefined to omit the field.
 * @param {Function} dir i => bearing in degrees, or undefined to omit the field.
 * @returns {Object} The same response object.
 */
function withDewAndDirection(json, dew, dir) {
  json.data.timelines[0].intervals.forEach((iv, i) => {
    const d = dew(i);
    const b = dir(i);
    if (d !== undefined) { iv.values.dewPoint = d; }
    if (b !== undefined) { iv.values.windDirection = b; }
  });
  return json;
}

test('tomorrow.io requests dewPoint and windDirection (both free Core-tier fields)', () => {
  const url = tomorrowio.buildUrl(52.52, 13.41, 'KEY123', BASE + 1234);
  assert.ok(url.includes('dewPoint'), 'fields must request dewPoint');
  assert.ok(url.includes('windDirection'), 'fields must request windDirection');
  // Still one call, one timestep: the budget guard bills per call, not per field.
  assert.match(url, /timesteps=1h/);
});

test('tomorrow.io maps dewPoint °C→°F into dewTrend, one entry per hour', () => {
  const out = tomorrowio.mapResponse(
    withDewAndDirection(sampleResponse(), (i) => i - 5, (i) => (i * 37) % 360),
    BASE + 3 * 3600 + 600);                              // anchor at bucket 3
  assert.equal(out.dewTrend.length, 24);
  assert.equal(out.dewTrend[0], -2 * 9 / 5 + 32);        // -2 °C -> 28.4 °F
  assert.equal(out.dewTrend[23], 21 * 9 / 5 + 32);       // 21 °C -> 69.8 °F
  out.dewTrend.forEach((v) => {
    assert.equal(typeof v, 'number');
    assert.ok(v > -100 && v < 150, `${v} is not a plausible °F dew point`);
  });
});

test('tomorrow.io maps windDirection into windDirTrend, every bearing in [0, 360)', () => {
  const out = tomorrowio.mapResponse(
    withDewAndDirection(sampleResponse(), (i) => i - 5, (i) => (i * 37) % 360),
    BASE + 3 * 3600 + 600);
  assert.equal(out.windDirTrend.length, 24);
  assert.equal(out.windDirTrend[0], 111);                // bucket 3: 3 * 37
  out.windDirTrend.forEach((v) => {
    assert.equal(typeof v, 'number');
    assert.ok(v >= 0 && v < 360, `${v} is outside [0, 360)`);
  });
});

test('tomorrow.io normalizes an out-of-range bearing into [0, 360)', () => {
  const out = tomorrowio.mapResponse(
    withDewAndDirection(sampleResponse(), (i) => 5, (i) => [360, 405, -10, 720][i % 4]),
    BASE);                                               // anchor at bucket 0
  assert.deepEqual(out.windDirTrend.slice(0, 4), [0, 45, 350, 0]);
  out.windDirTrend.forEach((v) => assert.ok(v >= 0 && v < 360));
});

test('tomorrow.io nulls both trends when the fields are absent (degrade, not 0 °F / due north)', () => {
  const out = tomorrowio.mapResponse(sampleResponse(), BASE + 3 * 3600 + 600);
  assert.ok(out.dewTrend.every((v) => v === null), 'unsourced dew must render -- , not -18 °C');
  assert.ok(out.windDirTrend.every((v) => v === null),
    'unsourced bearing must draw no arrow, not a north one');
});

test('tomorrow.io nulls a mid-series hole rather than reporting 0 °F / due north', () => {
  const out = tomorrowio.mapResponse(
    withDewAndDirection(sampleResponse(),
      (i) => (i === 5 ? undefined : i - 5),
      (i) => (i === 5 ? undefined : (i * 37) % 360)),
    BASE + 3 * 3600 + 600);                              // hole lands on entry 2
  // Full-length series with a null hole, matching the other five adapters: a
  // consumer reading past index 0 sees one shape from every provider.
  assert.equal(out.dewTrend[2], null, 'a missing dew hour is null, never 0 °F');
  assert.equal(out.windDirTrend[2], null, 'a missing bearing is null, never due north');
  assert.ok(typeof out.dewTrend[1] === 'number', 'neighbouring hours still carry values');
  assert.equal(out.dewTrend.length, 24);
  assert.equal(out.windDirTrend.length, 24);
});

test('withProviderData populates dewTrend and windDirTrend, numEntries long', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  try {
    const p = new TomorrowIoProvider('KEY123');
    p.withProviderData(52.52, 13.41, false, () => {}, (f) => { throw new Error(f.code); });
    const xhr = MockXhr.last;
    xhr.status = 200;
    xhr.responseText = JSON.stringify(liveSampleResponse());
    xhr.onload();

    assert.equal(p.dewTrend.length, p.numEntries);
    assert.equal(p.dewTrend[0], 12 * 9 / 5 + 32);        // 12 °C -> 53.6 °F
    assert.equal(p.windDirTrend.length, p.numEntries);
    p.windDirTrend.forEach((v) => assert.ok(v >= 0 && v < 360, `${v} is outside [0, 360)`));
    assert.equal(p.windDirTrend[0], 250);
  } finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('withProviderData carries the condition now to the payload, and a reused instance drops it', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  try {
    const p = new TomorrowIoProvider('KEY123');
    const fetchWith = (response) => {
      p.withProviderData(52.52, 13.41, false, () => {}, (f) => { throw new Error(f.code); });
      MockXhr.last.status = 200;
      MockXhr.last.responseText = JSON.stringify(response);
      MockXhr.last.onload();
    };
    const foggy = liveSampleResponse();
    foggy.data.timelines[0].intervals.forEach((iv) => { iv.values.weatherCode = 2100; });
    fetchWith(foggy);
    assert.equal(p.currentCondition, 'fog');
    assert.equal(p.getPayload().CURRENT_CONDITION, 'fog');
    fetchWith(liveSampleResponse());
    assert.equal(p.currentCondition, null, 'no weatherCode the next cycle: not the previous one');
    assert.equal('CURRENT_CONDITION' in p.getPayload(), false);
  } finally {
    global.XMLHttpRequest = prevXhr;
  }
});

// --- the Units tab's feels-like formula ----------------------------------------
// tomorrow.io's temperatureApparent is the US heat-index / wind-chill value (equal to
// the air temperature between roughly 5 °C and 27 °C), so the Steadman option needs the
// Core-tier humidity field on the same single call; adoptMapped resolves it.
const feelsLikeF = require('../../../../src/pkjs/weather/domain/feels-like.js').feelsLikeF;

test('tomorrow.io requests humidity and maps it (%, null where unreported) plus the anchor "now" inputs', () => {
  assert.ok(tomorrowio.buildUrl(52.52, 13.41, 'KEY123', BASE + 1234).includes('humidity'),
    'fields must request humidity');
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => { if (i !== 4) { iv.values.humidity = 50 + i; } });
  const out = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600); // anchor at bucket 3
  assert.equal(out.humidityTrend.length, 24);
  assert.equal(out.humidityTrend[0], 53);
  assert.equal(out.humidityTrend[1], null, 'unreported hour → null, never 0');
  assert.equal(out.currentHumidity, 53, 'anchor bucket doubles as "now"');
  assert.equal(out.currentWindKmh, out.windTrend[0]);
});

test('tomorrow.io + steadman: adoptMapped recomputes feels from temp/humidity/wind, API value where humidity is missing', () => {
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => {
    iv.values.temperatureApparent = iv.values.temperature; // the mild-weather flat line
    if (i !== 4) { iv.values.humidity = 60; }
  });
  const mapped = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600);
  const p = new tomorrowio.TomorrowIoProvider('KEY123');
  p.options = fetchOptions.defaults({ feelsFormula: 'steadman' });
  p.adoptMapped(mapped);
  const expected0 = feelsLikeF(mapped.tempTrend[0], 60, mapped.windTrend[0]);
  assert.equal(p.feelsTrend[0], expected0);
  assert.notEqual(p.feelsTrend[0], mapped.tempTrend[0], 'no longer a copy of the temperature');
  assert.equal(p.feelsTrend[1], mapped.tempTrend[1], 'humidity missing for that hour → the API value (= temp here)');
  assert.equal(p.currentFeels, expected0, 'the "now" value follows the anchor bucket');
  // The default formula leaves the API series exactly as mapped.
  const q = new tomorrowio.TomorrowIoProvider('KEY123');
  q.adoptMapped(mapped);
  assert.deepEqual(q.feelsTrend, mapped.feelsTrend);
  assert.equal(q.currentFeels, mapped.currentFeels);
  // And fetchFeels off still blanks both, whichever formula.
  const r = new tomorrowio.TomorrowIoProvider('KEY123');
  r.options = fetchOptions.defaults({ feelsFormula: 'steadman', fetchFeels: false });
  r.adoptMapped(mapped);
  assert.deepEqual(r.feelsTrend, []);
  assert.equal(r.currentFeels, null);
});

test('tomorrow.io + steadman: an anchor bucket without windSpeed keeps the API "now" value, the hour follows windTrend', () => {
  // "Now" mirrors the OWM/WU observation paths: no wind reading → the API value,
  // never Steadman-with-calm. The HOURLY series keeps windTrend's 0-for-missing
  // convention (the one dwd.js/metno.js compute Steadman with), so hour 0 is computed.
  const json = sampleResponse();
  json.data.timelines[0].intervals.forEach((iv, i) => {
    iv.values.temperatureApparent = iv.values.temperature;
    iv.values.humidity = 60;
    if (i === 3) { delete iv.values.windSpeed; }   // the anchor bucket
  });
  const mapped = tomorrowio.mapResponse(json, BASE + 3 * 3600 + 600);
  assert.equal(mapped.currentWindKmh, null);
  assert.equal(mapped.windTrend[0], 0, 'the wind line still reads the hour as calm');
  const p = new tomorrowio.TomorrowIoProvider('KEY123');
  p.options = fetchOptions.defaults({ feelsFormula: 'steadman' });
  p.adoptMapped(mapped);
  assert.equal(p.currentFeels, mapped.currentFeels, 'no wind reading → the API value');
  assert.equal(p.feelsTrend[0], feelsLikeF(mapped.tempTrend[0], 60, 0));
  // With the wind present, "now" and hour 0 agree again.
  const withWind = tomorrowio.mapResponse(sampleResponse(), BASE + 3 * 3600 + 600);
  assert.equal(withWind.currentWindKmh, withWind.windTrend[0]);
});

// A window past 24 (windowHours(options)): 48 here, under PEAK_HOURS; emery's long span (68)
// follows these.
test('48 h: mapResponse maps 48 hourly intervals; the default stays 24', () => {
  const r = sampleResponse();
  for (let i = 30; i < 60; i += 1) r.data.timelines[0].intervals.push(interval(i));
  const out = mapResponse(r, BASE + 3 * 3600, 48);
  ['tempTrend', 'precipTrend', 'rainTrend', 'pressureTrend', 'cloudTrend', 'feelsTrend', 'dewTrend',
    'windDirTrend', 'humidityTrend'].forEach((k) => assert.equal(out[k].length, 48, k));
  assert.equal(out.tempTrend[47], (3 + 47 + 10) * 9 / 5 + 32);
  assert.equal(mapResponse(r, BASE + 3 * 3600).tempTrend.length, 24);
  // A feed short of the span maps what it holds (from anchor 3, 27 of the 30).
  assert.equal(mapResponse(sampleResponse(), BASE + 3 * 3600, 48).tempTrend.length, 27);
});

test('48 h: the non-peak request reaches 49 h out, still one call; a day max keeps PEAK_HOURS', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  const hourFloor = Math.floor(Date.now() / 3600000) * 3600;
  const endOf = (url) => decodeURIComponent(url.match(/&endTime=([^&]+)/)[1]);
  try {
    const p = new TomorrowIoProvider('KEY123');
    p.options = fetchOptions.defaults({ forecastHours: 48, dayPeakCodes: [] });
    p.withProviderData(52.52, 13.41, false, () => {}, () => {});
    assert.equal(endOf(MockXhr.last.opened.url), new Date((hourFloor + 49 * 3600) * 1000).toISOString());
    const day = new TomorrowIoProvider('KEY123');
    day.options = fetchOptions.defaults({ forecastHours: 24, dayPeakCodes: [] });
    day.withProviderData(52.52, 13.41, false, () => {}, () => {});
    assert.equal(endOf(MockXhr.last.opened.url), new Date((hourFloor + 25 * 3600) * 1000).toISOString());
    const peak = new TomorrowIoProvider('KEY123');
    peak.options = fetchOptions.defaults({ forecastHours: 48, dayPeakCodes: ['uv'] });
    peak.withProviderData(52.52, 13.41, false, () => {}, () => {});
    assert.equal(endOf(MockXhr.last.opened.url),
      new Date((hourFloor + (PEAK_HOURS + 1) * 3600) * 1000).toISOString());
  } finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('long span: a day-max slot asks start + 69 h, not + 50 h; without one too; 24 h keeps its URLs', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  const hourFloor = Math.floor(Date.now() / 3600000) * 3600;
  const endOf = (url) => decodeURIComponent(url.match(/&endTime=([^&]+)/)[1]);
  const at = (h) => new Date((hourFloor + h * 3600) * 1000).toISOString();
  const urlFor = (hours, codes) => {
    const p = new TomorrowIoProvider('KEY123');
    p.options = fetchOptions.defaults({ forecastHours: hours, dayPeakCodes: codes });
    p.withProviderData(52.52, 13.41, false, () => {}, () => {});
    return MockXhr.last.opened.url;
  };
  try {
    ['uv', 'wind', 'gust'].forEach((code) => {
      assert.equal(endOf(urlFor(68, [code])), at(69), code + ' day max at 68: reachHours(68) + 1');
      assert.equal(endOf(urlFor(24, [code])), at(PEAK_HOURS + 1), code + ' day max at 24: PEAK_HOURS + 1');
    });
    assert.equal(endOf(urlFor(68, [])), at(69), 'no day max at 68');
    assert.equal(endOf(urlFor(26, [])), at(27), 'no day max at 26 (emery\'s 24 h with no left axis)');
    assert.equal(endOf(urlFor(24, [])), at(25), 'no day max at 24');
  } finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('long span: mapResponse reads wind, gust and UV on to the 68 h window (reachHours)', () => {
  const r = { data: { timelines: [{ timestep: '1h', intervals: [] }] } };
  for (let i = 0; i < 75; i += 1) r.data.timelines[0].intervals.push(interval(i));
  const out = mapResponse(r, BASE + 3 * 3600, 68);
  ['tempTrend', 'windTrend', 'gustTrend', 'uvTrend', 'rainTrend'].forEach((k) =>
    assert.equal(out[k].length, 68, k));
  assert.equal(mapResponse(r, BASE + 3 * 3600, 24).uvTrend.length, PEAK_HOURS, '24 h keeps PEAK_HOURS');
});
