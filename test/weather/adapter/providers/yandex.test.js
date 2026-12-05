// test/weather/adapter/providers/yandex.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const yandex = require('../../../../src/pkjs/weather/adapter/providers/yandex.js');
const { PEAK_HOURS } = require('../../../../src/pkjs/weather/domain/hourly-window.js');
const mapResponse = yandex.mapResponse;

// BASE is hour-aligned: 1718841600 / 3600 === 477456 exactly.
const BASE = 1718841600;

/** One ForecastHour, shaped like the Yandex GraphQL response. @returns {Object} */
function hour(i) {
  return {
    timestamp: String(BASE + i * 3600), // Yandex returns unix seconds as a string
    temperature: 50 + i,                 // °F (requested via unit: FAHRENHEIT)
    precProbability: i / 100,            // already [0, 1]
    prec: i,                             // mm/h
    windSpeed: i,                        // km/h (requested via unit)
    windGust: i + 5,                     // km/h (requested via unit)
    uvIndex: i % 12
  };
}

/** A response with 3 days: 24 + 24 + 6 hourly buckets (distant day is partial). */
function sampleResponse() {
  const day0 = []; for (let i = 0; i < 24; i += 1) day0.push(hour(i));
  const day1 = []; for (let i = 24; i < 48; i += 1) day1.push(hour(i));
  const day2 = []; for (let i = 48; i < 54; i += 1) day2.push(hour(i));
  return {
    data: {
      weatherByPoint: {
        now: { temperature: 71 },
        forecast: { days: [{ hours: day0 }, { hours: day1 }, { hours: day2 }] }
      }
    }
  };
}

test('mapResponse flattens days, anchors at the current hour, returns 24-length trends', () => {
  const nowEpoch = BASE + 18 * 3600 + 600; // 18:10 into the window -> bucket 18
  const out = mapResponse(sampleResponse(), nowEpoch);

  assert.equal(out.tempTrend.length, 24);
  assert.equal(out.precipTrend.length, 24);
  assert.equal(out.rainTrend.length, 24);
  // The day-max series (UV, wind, gusts) read on toward PEAK_HOURS for the slots'
  // tomorrow peak; the fixture's 54 buckets leave 36 after the anchor at 18.
  assert.equal(out.windTrend.length, 36);
  assert.equal(out.gustTrend.length, 36);
  assert.equal(out.uvTrend.length, 36);
  assert.equal(out.uvTrend[35], (18 + 35) % 12);

  assert.equal(out.startTime, BASE + 18 * 3600);
  assert.equal(out.tempTrend[0], 68);        // 50 + 18
  assert.equal(out.tempTrend[23], 91);       // 50 + 41 (spans across the day boundary)
  assert.equal(out.precipTrend[0], 18 / 100); // already a [0,1] fraction, no division
  assert.equal(out.rainTrend[0], 18);        // mm passthrough
  assert.equal(out.windTrend[0], 18);        // km/h passthrough
  assert.equal(out.gustTrend[0], 23);        // (18 + 5) km/h passthrough
  assert.equal(out.uvTrend[0], 6);           // 18 % 12
  assert.equal(out.currentTemp, 71);
});

test('mapResponse maps an hour without a chance of precipitation to null: the slot prints --, the graph draws 0', () => {
  const res = sampleResponse();
  const hours = res.data.weatherByPoint.forecast.days[0].hours;
  delete hours[18].precProbability;
  hours[19].precProbability = null;
  const out = mapResponse(res, BASE + 18 * 3600 + 600);
  assert.deepEqual(out.precipTrend.slice(0, 3), [null, null, 20 / 100], 'never 0, a chance of none');
});

test('mapResponse emits only the mapped vocabulary (WeatherProvider.MAPPED_KEYS), core keys included', () => {
  const mapped = mapResponse(sampleResponse(), BASE + 600);
  const keys = require('../../../../src/pkjs/weather/adapter/provider.js').MAPPED_KEYS;
  Object.keys(mapped).forEach((k) => assert.ok(keys.all.indexOf(k) !== -1, 'not a mapped key: ' + k));
  keys.core.forEach((k) => assert.ok(Object.prototype.hasOwnProperty.call(mapped, k), 'core key missing: ' + k));
});

test('mapResponse carries the UV series PEAK_HOURS deep when the days allow', () => {
  const out = mapResponse(sampleResponse(), BASE + 600); // anchor at bucket 0
  assert.equal(out.uvTrend.length, PEAK_HOURS);
  assert.equal(out.uvTrend[PEAK_HOURS - 1], (PEAK_HOURS - 1) % 12);
  assert.equal(out.tempTrend.length, 24, 'every other trend keeps the 24 h window');
});

test('mapResponse returns null when fewer than 24 buckets remain after the anchor', () => {
  const nowEpoch = BASE + 48 * 3600; // anchor at bucket 48 -> only 6 left of 54
  assert.equal(mapResponse(sampleResponse(), nowEpoch), null);
});

test('mapResponse returns null on malformed or GraphQL-error input', () => {
  assert.equal(mapResponse({}, BASE), null);
  assert.equal(mapResponse({ data: {} }, BASE), null);
  assert.equal(mapResponse({ data: { weatherByPoint: { now: { temperature: 5 } } } }, BASE), null); // no forecast
  assert.equal(mapResponse({ errors: [{ message: 'bad key' }] }, BASE), null);
  assert.equal(mapResponse(null, BASE), null);
});

test('buildQuery requests server-side units and embeds unquoted numeric coordinates', () => {
  const q = yandex.buildQuery(52.52, 13.41);
  assert.match(q, /temperature\(unit: FAHRENHEIT\)/);
  assert.match(q, /windSpeed\(unit: KILOMETERS_PER_HOUR\)/);
  assert.match(q, /windGust\(unit: KILOMETERS_PER_HOUR\)/);
  assert.match(q, /days\(limit: 3\)/);
  assert.match(q, /lat: 52\.52/);
  assert.doesNotMatch(q, /lat: "/); // GraphQL Float literal must be unquoted
});

test('buildQuery selects feelsLike with the temperature unit arg in now{} and hours{}', () => {
  const q = yandex.buildQuery(52.52, 13.41);
  assert.match(q, /now \{[^}]*feelsLike\(unit: FAHRENHEIT\)/);
  assert.match(q, /hours \{[^}]*feelsLike\(unit: FAHRENHEIT\)/);
});

test('buildQuery selects the condition now, a bare enum field of now{}', () => {
  const q = yandex.buildQuery(52.52, 13.41);
  assert.match(q, /now \{[^}]*\bcondition \}/, 'no arguments: Now.condition takes none');
  assert.doesNotMatch(q, /hours \{[^}]*\bcondition\b/, 'the hours need none');
});

test('mapResponse names the condition now from now.condition, either spelling', () => {
  [['PARTLY_CLOUDY', 'partly'], ['partly-cloudy', 'partly']].forEach(([value, id]) => {
    const r = sampleResponse();
    r.data.weatherByPoint.now.condition = value;
    assert.equal(mapResponse(r, BASE).currentCondition, id, value);
  });
});

test('mapResponse names no condition when now names none', () => {
  assert.equal(mapResponse(sampleResponse(), BASE).currentCondition, null, 'no condition');
  [null, '', 'NOPE', 3].forEach((value) => {
    const r = sampleResponse();
    r.data.weatherByPoint.now.condition = value;
    const out = mapResponse(r, BASE);
    assert.equal(out.currentCondition, null, 'condition ' + JSON.stringify(value));
    assert.equal(out.tempTrend.length, 24, 'the rest maps as before');
  });
});

const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
const YandexProvider = yandex.YandexProvider;

test('YandexProvider has the expected identity and inherits the base class', () => {
  const p = new YandexProvider('KEY123');
  assert.equal(p.id, 'yandex');
  assert.equal(p.name, 'Yandex Weather');
  assert.equal(p.apiKey, 'KEY123');
  assert.ok(p instanceof WeatherProvider);
  assert.equal(typeof p.withProviderData, 'function');
  // Sun events are inherited from the base (local SunCalc), like openmeteo.js/dwd.js.
  assert.equal(p.withSunEvents, WeatherProvider.prototype.withSunEvents);
});

test('withProviderData fails fast without an API key and makes no request', () => {
  const p = new YandexProvider(''); // no key
  let failed = null;
  p.withProviderData(52.52, 13.41, false, () => { throw new Error('should not succeed'); },
    (f) => { failed = f; });
  assert.equal(failed.stage, 'provider_data');
  assert.equal(failed.code, 'yandex_missing_api_key');
});

// Minimal XHR mock, following the pattern in test/weather/adapter/request-headers.test.js: records
// open()'s method/url and setRequestHeader's names/values, and captures send()'s body
// so onload() can be triggered manually to simulate a successful response.
function MockXhr() {
  this.headers = {};
  MockXhr.last = this;
}
MockXhr.prototype.open = function(type, url) { this.opened = { type: type, url: url }; };
MockXhr.prototype.setRequestHeader = function(name, value) { this.headers[name] = value; };
MockXhr.prototype.send = function(body) { this.sent = true; this.body = body; };

/**
 * A weatherByPoint-shaped fixture with 48 hourly buckets spanning from 6h before
 * "now" to 41h after it, so the >=24-future-buckets requirement holds regardless
 * of wall-clock time at test-run. @returns {Object} A full GraphQL response envelope.
 */
function liveSampleResponse() {
  const hourFloorSec = Math.floor(Date.now() / 3600000) * 3600;
  const startSec = hourFloorSec - 6 * 3600;
  const hours = [];
  for (let i = 0; i < 48; i += 1) {
    hours.push({
      timestamp: String(startSec + i * 3600),
      temperature: 50 + i,
      precProbability: i / 100,
      prec: i,
      windSpeed: i,
      windGust: i + 5,
      uvIndex: i % 12
    });
  }
  return {
    data: {
      weatherByPoint: {
        now: { temperature: 71 },
        forecast: { days: [{ hours: hours }] }
      }
    }
  };
}

test('withProviderData POSTs the built query with auth headers, and onload populates fields', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  try {
    const p = new YandexProvider('KEY123');
    let succeeded = false;
    let failed = null;
    p.withProviderData(52.52, 13.41, false, () => { succeeded = true; }, (f) => { failed = f; });

    const xhr = MockXhr.last;
    assert.equal(xhr.opened.type, 'POST');
    assert.equal(xhr.opened.url, 'https://api.weather.yandex.ru/graphql/query');
    assert.equal(xhr.body, JSON.stringify({ query: yandex.buildQuery(52.52, 13.41) }));
    assert.equal(xhr.headers['Content-Type'], 'application/json');
    assert.equal(xhr.headers['X-Yandex-Weather-Key'], 'KEY123');
    assert.equal(succeeded, false, 'onSuccess must not fire before onload');

    xhr.status = 200;
    xhr.responseText = JSON.stringify(liveSampleResponse());
    xhr.onload();

    assert.equal(failed, null);
    assert.equal(succeeded, true);
    assert.equal(p.tempTrend.length, 24);
    assert.equal(p.currentTemp, 71);
    assert.equal(typeof p.startTime, 'number');
  }
  finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('withProviderData carries the condition now to the payload, and a reused instance drops it', () => {
  const prevXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = MockXhr;
  try {
    const p = new YandexProvider('KEY123');
    const fetchWith = (response) => {
      p.withProviderData(52.52, 13.41, false, () => {}, (f) => { throw new Error(f.code); });
      MockXhr.last.status = 200;
      MockXhr.last.responseText = JSON.stringify(response);
      MockXhr.last.onload();
    };
    const wet = liveSampleResponse();
    wet.data.weatherByPoint.now.condition = 'HEAVY_RAIN';
    fetchWith(wet);
    assert.equal(p.currentCondition, 'heavyrain');
    assert.equal(p.getPayload().CURRENT_CONDITION, 'heavyrain');
    fetchWith(liveSampleResponse());
    assert.equal(p.currentCondition, null, 'not the previous cycle\'s');
    assert.equal('CURRENT_CONDITION' in p.getPayload(), false);
  }
  finally {
    global.XMLHttpRequest = prevXhr;
  }
});

test('mapResponse maps feelsLike (server-side °F) with temp fallback and null current', () => {
  const r = sampleResponse();
  r.data.weatherByPoint.now.feelsLike = 65.5;
  const hours = r.data.weatherByPoint.forecast.days[0].hours;
  hours.forEach((h, i) => { if (i !== 1) { h.feelsLike = h.temperature - 4; } }); // hour 1 has none
  const out = mapResponse(r, BASE); // anchor at bucket 0
  assert.equal(out.feelsTrend.length, 24);
  assert.equal(out.feelsTrend[0], 46);                  // 50 − 4
  assert.equal(out.feelsTrend[1], out.tempTrend[1], 'missing hour backfills from temp');
  assert.equal(out.currentFeels, 65.5);
});

test('mapResponse leaves currentFeels null when now.feelsLike is missing', () => {
  const out = mapResponse(sampleResponse(), BASE); // fixture has no feelsLike anywhere
  assert.equal(out.currentFeels, null, 'null → FEELS_CURRENT omitted, temp slot degrades');
  assert.deepEqual(out.feelsTrend, out.tempTrend, 'trend degrades to the temp series');
});

// Yandex exposes station-level pressure only: at 1600 m that reads ~830 hPa where
// every other provider reports ~1013 MSL. Shipping none is deliberate.
test('yandex sources no pressure at all', () => {
  const selection = yandex.buildQuery(52.52, 13.41).replace(/\/\/[^\n]*/g, '');
  assert.ok(!selection.includes('pressure'),
    'the GraphQL selection must not request pressure');
  const p = new yandex.YandexProvider('key');
  assert.deepEqual(p.pressureTrend, []);
});

// Emery's long span (forecast-span.js): the window is windowHours(options), 68 (a 48 h window,
// a feed's own limit, reads the same way).
test('long span: buildQuery asks for four days at 68 and 48 (a distant day may be short); the default three', () => {
  assert.match(yandex.buildQuery(55.75, 37.62), /days\(limit: 3\)/);
  assert.match(yandex.buildQuery(55.75, 37.62, 24), /days\(limit: 3\)/);
  assert.match(yandex.buildQuery(55.75, 37.62, 26), /days\(limit: 4\)/, 'emery\'s 24 h with no left axis');
  assert.match(yandex.buildQuery(55.75, 37.62, 48), /days\(limit: 4\)/);
  assert.match(yandex.buildQuery(55.75, 37.62, 68), /days\(limit: 4\)/);
});

test('long span: mapResponse reaches 68 hours on every series when the four day lists are full', () => {
  const days = [];
  for (let d = 0; d < 4; d += 1) {
    const hs = []; for (let i = d * 24; i < (d + 1) * 24; i += 1) hs.push(hour(i));
    days.push({ hours: hs });
  }
  const r = { data: { weatherByPoint: { now: { temperature: 71 }, forecast: { days: days } } } };
  const now = BASE + 18 * 3600 + 600;
  const out = mapResponse(r, now, 68);
  ['tempTrend', 'precipTrend', 'rainTrend', 'feelsTrend', 'windTrend', 'gustTrend', 'uvTrend'].forEach((k) =>
    assert.equal(out[k].length, 68, k));
  assert.equal(out.tempTrend[67], 50 + 18 + 67);
  assert.equal(out.windTrend[67], 18 + 67);
  // At 24 the day-max series keep their PEAK_HOURS reach; nothing else moves.
  const day = mapResponse(r, now, 24);
  assert.equal(day.tempTrend.length, 24);
  ['windTrend', 'gustTrend', 'uvTrend'].forEach((k) => assert.equal(day[k].length, PEAK_HOURS, k));
  assert.deepEqual(mapResponse(r, now), day, 'the default is the 24 h window');
});

test('48 h: mapResponse maps 48 hours across the days, what the feed holds when short', () => {
  // Four days: the sample's partial third day filled to 24 hours, and 8 hours of a fourth.
  const r = sampleResponse();
  for (let i = 54; i < 72; i += 1) r.data.weatherByPoint.forecast.days[2].hours.push(hour(i));
  const day3 = []; for (let i = 72; i < 80; i += 1) day3.push(hour(i));
  r.data.weatherByPoint.forecast.days.push({ hours: day3 });
  const out = mapResponse(r, BASE + 18 * 3600 + 600, 48);
  ['tempTrend', 'precipTrend', 'rainTrend', 'feelsTrend'].forEach((k) => assert.equal(out[k].length, 48, k));
  assert.equal(out.tempTrend[47], 50 + 18 + 47);
  assert.equal(mapResponse(r, BASE + 18 * 3600 + 600).tempTrend.length, 24, 'the default stays 24');
  // The 54-hour sample leaves 36 from anchor 18.
  assert.equal(mapResponse(sampleResponse(), BASE + 18 * 3600 + 600, 48).tempTrend.length, 36);
});

// A query Yandex rejects (the condition field has not been seen in live traffic): HTTP 400,
// or a 200 holding errors and no data. The fetch asks again without the field.
function withMockXhr(fn) {
  const prevXhr = global.XMLHttpRequest;
  const sent = [];
  function Recording() { MockXhr.call(this); sent.push(this); }
  Recording.prototype = Object.create(MockXhr.prototype);
  global.XMLHttpRequest = Recording;
  yandex._resetForTests();
  try { fn(sent); }
  finally { global.XMLHttpRequest = prevXhr; yandex._resetForTests(); }
}
const answer = (xhr, status, body) => { xhr.status = status; xhr.responseText = JSON.stringify(body); xhr.onload(); };
const asksCondition = (xhr) => JSON.parse(xhr.body).query.indexOf('condition') >= 0;

test('buildQuery leaves the condition field out on request', () => {
  assert.ok(yandex.buildQuery(1, 2).indexOf(' condition }') >= 0);
  assert.equal(yandex.buildQuery(1, 2, 24, true).indexOf('condition'), -1);
  assert.ok(yandex.buildQuery(1, 2, 24, true).indexOf('feelsLike(unit: FAHRENHEIT) }') >= 0);
});

[[400, { errors: [{ message: 'Cannot query field "condition"' }] }],
 [200, { errors: [{ message: 'Cannot query field "condition"' }], data: null }]].forEach(([status, body]) => {
  test('a rejected query (' + status + ') loads without the condition and reports it once', () => {
    withMockXhr((sent) => {
      const p = new YandexProvider('KEY123');
      let ok = 0;
      p.withProviderData(52.52, 13.41, false, () => { ok += 1; }, (f) => { throw new Error(f.code); });
      assert.ok(asksCondition(sent[0]));
      answer(sent[0], status, body);
      assert.equal(sent.length, 2, 'asked again');
      assert.equal(asksCondition(sent[1]), false);
      answer(sent[1], 200, liveSampleResponse());
      assert.equal(ok, 1);
      assert.equal(p.currentTemp, 71);
      assert.equal(p.currentCondition, null);
      assert.deepEqual(p.recoveredFailure, { stage: 'provider_data', code: 'yandex_condition_rejected' });

      p.recoveredFailure = null;   // the fetch cycle reports and clears it
      p.withProviderData(52.52, 13.41, false, () => { ok += 1; }, (f) => { throw new Error(f.code); });
      assert.equal(asksCondition(sent[2]), false, 'later fetches leave the field out');
      answer(sent[2], 200, liveSampleResponse());
      assert.equal(ok, 2);
      assert.equal(sent.length, 3, 'no second try');
      assert.equal(p.recoveredFailure, null, 'reported once');
    });
  });
});

test('other failures are not asked again, and a failed second try reports the first failure', () => {
  withMockXhr((sent) => {
    const p = new YandexProvider('KEY123');
    let failed = null;
    p.withProviderData(52.52, 13.41, false, () => { throw new Error('no'); }, (f) => { failed = f; });
    answer(sent[0], 403, {});
    assert.equal(sent.length, 1, 'a key error is not asked again');
    assert.equal(failed.code, 'yandex_status_403');

    p.withProviderData(52.52, 13.41, false, () => { throw new Error('no'); }, (f) => { failed = f; });
    answer(sent[1], 400, {});
    assert.equal(asksCondition(sent[2]), false);
    answer(sent[2], 400, {});
    assert.equal(failed.code, 'yandex_status_400', 'the first failure');
    assert.equal(p.recoveredFailure, null);

    p.withProviderData(52.52, 13.41, false, () => {}, () => {});
    assert.ok(asksCondition(sent[3]), 'still asks for the condition: it was not the cause');
  });
});
