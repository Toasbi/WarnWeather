// test/weather/adapter/providers/metno.test.js
// Met.no Locationforecast 2.0 → provider trend fields. Hourly buckets start at
// the last full hour (verified live), so the anchor scan ("first bucket >= the
// floored current hour", same as Open-Meteo) normally lands on index 0 and
// only guards against a stale response. Probability and gusts exist in the
// Nordics only — missing values map to 0, not to a failure.
const test = require('node:test');
const assert = require('node:assert/strict');

const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
var responder;
WeatherProvider.request = function(url, type, onSuccess, onError, headers) {
  responder(url, type, onSuccess, onError, headers);
};
const metno = require('../../../../src/pkjs/weather/adapter/providers/metno.js');
const fetchOptions = require('../../../../src/pkjs/weather/domain/fetch-options.js');
const { PEAK_HOURS } = require('../../../../src/pkjs/weather/domain/hourly-window.js');

const HOUR = 3600;
const NOW = 1700003600;                       // some wall-clock "now"
const HOUR0 = Math.floor(NOW / HOUR) * HOUR;  // floored current hour

function iso(epoch) { return new Date(epoch * 1000).toISOString().replace('.000Z', 'Z'); }

/**
 * Run `fn` with Date.now() pinned to `epochSeconds * 1000`, then restore it.
 * withProviderData anchors on Date.now() internally (unlike mapResponse, which
 * takes nowEpoch explicitly), so exercising it end-to-end needs a pinned clock
 * matching the fixture's NOW — same pattern as test/weather/adapter/providers/wunderground.test.js.
 * @param {number} epochSeconds Fixed "now" in epoch seconds.
 * @param {Function} fn Body to execute under the frozen clock.
 * @returns {void}
 */
function withMockedNow(epochSeconds, fn) {
  const realNow = Date.now;
  Date.now = function() { return epochSeconds * 1000; };
  try { fn(); }
  finally { Date.now = realNow; }
}

/**
 * Build a locationforecast body of hourly buckets starting at startEpoch.
 * overrides[i] deep-merges into bucket i (instant/next1 keys).
 */
function forecastBody(hours, startEpoch, overrides) {
  const ts = [];
  for (let i = 0; i < hours; i += 1) {
    const o = (overrides && overrides[i]) || {};
    const instant = Object.assign({
      air_temperature: 10,          // 50 °F
      wind_speed: 5,                // 18 km/h
      wind_speed_of_gust: 10,       // 36 km/h
      ultraviolet_index_clear_sky: 1.4,
      dew_point_temperature: 5,     // 41 °F
      wind_from_direction: 213.7    // comes from the SW
    }, o.instant);
    const next1 = Object.assign({
      precipitation_amount: 0.8,
      probability_of_precipitation: 60.7
    }, o.next1);
    if (o.dropNext1Fields) { o.dropNext1Fields.forEach((k) => { delete next1[k]; }); }
    if (o.dropInstantFields) { o.dropInstantFields.forEach((k) => { delete instant[k]; }); }
    ts.push({ time: iso(startEpoch + i * HOUR), data: { instant: { details: instant }, next_1_hours: { details: next1 } } });
  }
  return { properties: { timeseries: ts } };
}

test('buildForecastUrl uses 4-decimal coordinates', () => {
  assert.equal(metno.buildForecastUrl(52.520008, 13.4049995),
    'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=52.52&lon=13.405');
});

test('mapResponse anchors at the floored current hour and converts units', () => {
  const mapped = metno.mapResponse(forecastBody(26, HOUR0), NOW);
  assert.equal(mapped.startTime, HOUR0);
  assert.equal(mapped.tempTrend.length, 24);
  assert.equal(mapped.tempTrend[0], 50, '10 °C → 50 °F');
  assert.equal(mapped.currentTemp, 50);
  assert.equal(mapped.windTrend[0], 18, '5 m/s → 18 km/h');
  assert.equal(mapped.gustTrend[0], 36, '10 m/s → 36 km/h');
  assert.equal(mapped.rainTrend[0], 0.8, 'mm per 1-h bucket passes through as mm/h');
  assert.ok(Math.abs(mapped.precipTrend[0] - 0.607) < 1e-9, '60.7 % → 0.607');
  assert.equal(mapped.uvTrend[0], 1.4);
});

test('mapResponse skips stale leading buckets (anchor scan)', () => {
  // Series starts one hour before the floored current hour.
  const body = forecastBody(26, HOUR0 - HOUR, { 1: { instant: { air_temperature: 20 } } });
  const mapped = metno.mapResponse(body, NOW);
  assert.equal(mapped.startTime, HOUR0, 'window starts at the current hour, not the stale bucket');
  assert.equal(mapped.tempTrend[0], 68, 'bucket at the current hour (20 °C → 68 °F) leads the window');
});

test('outside the Nordics: no chance of precipitation (null, the graph draws 0), and gusts map to 0', () => {
  const overrides = {};
  for (let i = 0; i < 26; i += 1) {
    overrides[i] = { dropNext1Fields: ['probability_of_precipitation'], dropInstantFields: ['wind_speed_of_gust'] };
  }
  const mapped = metno.mapResponse(forecastBody(26, HOUR0, overrides), NOW);
  assert.equal(mapped.precipTrend[5], null, 'the Chance of precipitation slot prints --');
  assert.equal(mapped.gustTrend[5], 0);
  assert.equal(mapped.tempTrend[5], 50, 'the rest of the mapping is unaffected');
});

test('a gust fills the hour before its stamp: slot i reads bucket i + 1', () => {
  // Met.no's instant wind_speed_of_gust is the peak of the hour ENDING at its
  // stamp, so the 20 m/s stamped HOUR0 + 3h blew between +2h and +3h: slot 2.
  const body = forecastBody(26, HOUR0, { 3: { instant: { wind_speed_of_gust: 20 } } });
  const mapped = metno.mapResponse(body, NOW);
  assert.equal(mapped.gustTrend[2], 72, '20 m/s → 72 km/h in the hour it blew in');
  assert.equal(mapped.gustTrend[3], 36, 'not the hour after it');
  assert.equal(mapped.gustTrend[1], 36);
  // Rain and chance stay on their own bucket: next_1_hours starts at the stamp.
  const wet = metno.mapResponse(forecastBody(26, HOUR0, { 3: { next1: { precipitation_amount: 4 } } }), NOW);
  assert.equal(wet.rainTrend[3], 4);
  assert.equal(wet.rainTrend[2], 0.8);
});

test('the last slot\'s gust degrades to 0 when the next bucket is missing or not an hour on', () => {
  const exact = metno.mapResponse(forecastBody(24, HOUR0), NOW);
  assert.equal(exact.gustTrend.length, 24);
  assert.equal(exact.gustTrend[22], 36);
  assert.equal(exact.gustTrend[23], 0, 'no bucket after the window');
  // A 6-hourly step after the window is not the next hour either.
  const body = forecastBody(25, HOUR0);
  body.properties.timeseries[24].time = iso(HOUR0 + 29 * HOUR);
  assert.equal(metno.mapResponse(body, NOW).gustTrend[23], 0);
});

test('mapResponse returns null when fewer than 24 hourly buckets remain from the anchor', () => {
  assert.equal(metno.mapResponse(forecastBody(20, HOUR0), NOW), null);
});

test('mapResponse returns null on malformed input', () => {
  assert.equal(metno.mapResponse(null, NOW), null);
  assert.equal(metno.mapResponse({}, NOW), null);
  assert.equal(metno.mapResponse({ properties: { timeseries: 'nope' } }, NOW), null);
});

test('mapResponse emits only the mapped vocabulary (WeatherProvider.MAPPED_KEYS), core keys included', () => {
  const mapped = metno.mapResponse(forecastBody(26, HOUR0), NOW);
  const keys = WeatherProvider.MAPPED_KEYS;
  Object.keys(mapped).forEach((k) => assert.ok(keys.all.indexOf(k) !== -1, 'not a mapped key: ' + k));
  keys.core.forEach((k) => assert.ok(Object.prototype.hasOwnProperty.call(mapped, k), 'core key missing: ' + k));
});

test('withProviderData populates the provider and passes the Met.no headers', () => {
  let seenHeaders;
  responder = function(url, type, onSuccess, onError, headers) {
    seenHeaders = headers;
    onSuccess(JSON.stringify(forecastBody(26, HOUR0)));
  };
  const p = new metno.MetnoProvider();
  let ok = false;
  withMockedNow(NOW, () => {
    p.withProviderData(59.91, 10.75, true, () => { ok = true; }, () => { throw new Error('must not fail'); });
  });
  assert.equal(ok, true);
  assert.equal(p.tempTrend.length, 24);
  assert.equal(p.currentTemp, 50);
  assert.equal(p.startTime, HOUR0, 'startTime anchors at the floored current hour');
  assert.equal(seenHeaders['User-Agent'], 'WarnWeather github.com/Toasbi/WarnWeather');
  assert.deepEqual(p.uvTrend, [], 'uvTrend untouched without fetchUv (opt-in, matches the base default)');
});

test('withProviderData fills uvTrend only when fetchUv is set', () => {
  responder = function(url, type, onSuccess) { onSuccess(JSON.stringify(forecastBody(26, HOUR0))); };
  const p = new metno.MetnoProvider();
  p.options = fetchOptions.defaults({ fetchUv: true });
  withMockedNow(NOW, () => {
    p.withProviderData(59.91, 10.75, true, () => {}, () => { throw new Error('must not fail'); });
  });
  assert.equal(p.uvTrend.length, 26, 'UV reads on past the 24 h window, as far as the feed goes');
  assert.equal(p.uvTrend[0], 1.4);
});

test('mapResponse reads UV PEAK_HOURS deep and stops where Met.no turns 6-hourly', () => {
  const last = PEAK_HOURS - 1;
  const mapped = metno.mapResponse(forecastBody(60, HOUR0, { [last]: { instant: { ultraviolet_index_clear_sky: 6.2 } } }), NOW);
  assert.equal(mapped.uvTrend.length, PEAK_HOURS);
  assert.equal(mapped.uvTrend[last], 6.2);
  assert.equal(mapped.tempTrend.length, 24, 'every other trend keeps the 24 h window');
  // 30 hourly buckets, then a 6-hourly one: the coarse sample is not an hour.
  const body = forecastBody(30, HOUR0);
  const coarse = forecastBody(1, HOUR0 + 35 * HOUR).properties.timeseries[0];
  body.properties.timeseries.push(coarse);
  assert.equal(metno.mapResponse(body, NOW).uvTrend.length, 30);
});

test('withProviderData routes a parse error to onFailure', () => {
  responder = function(url, type, onSuccess) { onSuccess('not json'); };
  const p = new metno.MetnoProvider();
  let f = null;
  p.withProviderData(0, 0, true, () => { throw new Error('must not succeed'); }, (x) => { f = x; });
  assert.equal(f.stage, 'provider_data');
  assert.equal(f.code, 'metno_parse_error');
});

test('withProviderData routes a short/malformed response to onFailure', () => {
  responder = function(url, type, onSuccess) { onSuccess(JSON.stringify(forecastBody(5, HOUR0))); };
  const p = new metno.MetnoProvider();
  let f = null;
  withMockedNow(NOW, () => {
    p.withProviderData(0, 0, true, () => { throw new Error('must not succeed'); }, (x) => { f = x; });
  });
  assert.equal(f.code, 'metno_missing_fields');
});

test('withProviderData routes an HTTP failure to onFailure with the status code', () => {
  responder = function(url, type, onSuccess, onError) { onError({ code: 'status_503', detail: 'http_status' }); };
  const p = new metno.MetnoProvider();
  let f = null;
  p.withProviderData(0, 0, true, () => { throw new Error('must not succeed'); }, (x) => { f = x; });
  assert.equal(f.code, 'metno_status_503');
});

test('provider identity: id/name set, inherits the base provider', () => {
  const p = new metno.MetnoProvider();
  assert.equal(p.id, 'metno');
  assert.equal(p.name, 'Met.no');
  assert.ok(p instanceof WeatherProvider);
});

const feelsLikeF = require('../../../../src/pkjs/weather/domain/feels-like.js').feelsLikeF;

test('metno computes feelsTrend via Steadman from instant.details (unrounded m/s→km/h)', () => {
  const body = forecastBody(26, HOUR0, { 0: { instant: { relative_humidity: 70 } } });
  const mapped = metno.mapResponse(body, NOW);
  // 10 °C → 50 °F, 70 % RH, 5 m/s → 18 km/h (exact ×3.6, not msToKmh's round).
  assert.equal(mapped.feelsTrend[0], feelsLikeF(50, 70, 18));
  assert.equal(mapped.currentFeels, mapped.feelsTrend[0], 'anchor bucket doubles as "now"');
  assert.equal(mapped.feelsTrend[1], 50, 'no relative_humidity → the hour reads the actual temp');
  assert.equal(mapped.feelsTrend.length, 24);
});

test('metno leaves currentFeels null when the anchor bucket lacks relative_humidity', () => {
  const mapped = metno.mapResponse(forecastBody(26, HOUR0), NOW); // fixture default has no rh
  assert.equal(mapped.currentFeels, null, 'null → FEELS_CURRENT omitted, temp slot degrades');
  assert.deepEqual(mapped.feelsTrend, mapped.tempTrend, 'trend degrades to the temp series');
});

test('metno reads the humidity now off the anchor bucket, as the temperature now; none where it has none', () => {
  const stale = HOUR0 - HOUR;
  const body = forecastBody(27, stale, { 0: { instant: { relative_humidity: 40 } }, 1: { instant: { relative_humidity: 83 } } });
  assert.equal(metno.mapResponse(body, NOW).currentHumidity, 83, 'the anchor\'s, not the stale bucket\'s');
  const p = new WeatherProvider();
  p.adoptMapped(metno.mapResponse(forecastBody(26, HOUR0), NOW));
  assert.equal(p.currentHumidity, null, 'no relative_humidity: none, the Humidity slot shows --');
});

test('metno maps air_pressure_at_sea_level into pressureTrend', () => {
  const body = forecastBody(26, HOUR0, { 0: { instant: { air_pressure_at_sea_level: 1008.3 } } });
  const mapped = metno.mapResponse(body, NOW);
  assert.equal(mapped.pressureTrend[0], 1008.3);
  // The fixture's other hours omit the field -> 0, which forecast-series rejects.
  assert.equal(mapped.pressureTrend[1], 0);
  assert.equal(mapped.pressureTrend.length, 24);
});

test('metno maps cloud_area_fraction into cloudTrend', () => {
  const body = forecastBody(26, HOUR0, { 0: { instant: { cloud_area_fraction: 62.5 } } });
  const mapped = metno.mapResponse(body, NOW);
  assert.equal(mapped.cloudTrend[0], 62.5);
  assert.equal(mapped.cloudTrend[1], 0, 'an hour without the field reads as clear sky');
  assert.equal(mapped.cloudTrend.length, 24);
});

test('metno weighs the cloud layers, thin high cloud at half, capped at the total', () => {
  const layers = (low, medium, high, total) => ({ instant: {
    cloud_area_fraction_low: low, cloud_area_fraction_medium: medium,
    cloud_area_fraction_high: high, cloud_area_fraction: total } });
  const body = forecastBody(26, HOUR0, {
    0: layers(0, 0, 100, 100),
    1: layers(100, 0, 0, 100),
    2: layers(50, 60, 76, 77),
    3: { instant: { cloud_area_fraction_low: 0, cloud_area_fraction: 70 } }
  });
  const mapped = metno.mapResponse(body, NOW);
  assert.equal(mapped.cloudTrend[0], 50, 'a veil of high cloud alone draws half');
  assert.equal(mapped.cloudTrend[1], 100);
  assert.equal(mapped.cloudTrend[2], 77, 'never above the total');
  assert.equal(mapped.cloudTrend[3], 70, 'without all three layers, the total');
  assert.equal(mapped.cloudTrend[4], 0);
  assert.equal(mapped.currentCloud, 100, 'the Cloud cover slot\'s: the anchor\'s total, unweighted');
  const none = metno.mapResponse(forecastBody(26, HOUR0, {}), NOW);
  assert.equal(none.currentCloud, undefined, 'none sent: adoptMapped reads it as none');
});

// Dew point and wind bearing both come from instant.details on the /complete
// endpoint already in use — no request change. Dew converts °C → °F (the repo's
// internal temperature unit, matching currentTemp/feelsTrend); the bearing stays
// in the meteorological "comes from" degrees every provider reports, and is
// flipped downwind once, later, at bake time.

test('metno maps dew_point_temperature into dewTrend in °F', () => {
  const body = forecastBody(26, HOUR0, { 0: { instant: { dew_point_temperature: 6.5 } } });
  const mapped = metno.mapResponse(body, NOW);
  assert.ok(Math.abs(mapped.dewTrend[0] - 43.7) < 1e-9, '6.5 °C → 43.7 °F');
  assert.equal(mapped.dewTrend[1], 41, 'fixture default 5 °C → 41 °F');
  assert.equal(mapped.dewTrend.length, 24, 'one entry per hourly slot');
});

test('metno maps wind_from_direction into windDirTrend, normalized to [0, 360)', () => {
  const body = forecastBody(26, HOUR0, {
    0: { instant: { wind_from_direction: 0 } },      // due north, a valid bearing
    1: { instant: { wind_from_direction: 360 } },    // wraps to 0, never 360
    2: { instant: { wind_from_direction: 359.9 } }
  });
  const mapped = metno.mapResponse(body, NOW);
  assert.equal(mapped.windDirTrend[0], 0);
  assert.equal(mapped.windDirTrend[1], 0, '360 wraps to 0');
  assert.equal(mapped.windDirTrend[2], 359.9);
  assert.equal(mapped.windDirTrend[3], 213.7, 'fixture default passes through');
  assert.equal(mapped.windDirTrend.length, 24);
  mapped.windDirTrend.forEach((d) => {
    assert.ok(d >= 0 && d < 360, `${d} is outside [0, 360)`);
  });
});

test('metno degrades a missing dew point / bearing to null, keeping the series aligned', () => {
  const body = forecastBody(26, HOUR0, {
    0: { dropInstantFields: ['dew_point_temperature', 'wind_from_direction'] }
  });
  const mapped = metno.mapResponse(body, NOW);
  // null, not 0: 0 is a valid bearing (due north) and 0 °F a plausible dew point,
  // so a fabricated zero would render as a lie. null → '--' / no arrow.
  assert.equal(mapped.dewTrend[0], null);
  assert.equal(mapped.windDirTrend[0], null);
  assert.equal(mapped.dewTrend.length, 24, 'the hole keeps its slot');
  assert.equal(mapped.windDirTrend.length, 24);
  assert.equal(mapped.dewTrend[1], 41, 'the rest of the mapping is unaffected');
});

test('withProviderData populates dewTrend and windDirTrend, numEntries long', () => {
  responder = function(url, type, onSuccess) { onSuccess(JSON.stringify(forecastBody(26, HOUR0))); };
  const p = new metno.MetnoProvider();
  withMockedNow(NOW, () => {
    p.withProviderData(59.91, 10.75, true, () => {}, () => { throw new Error('must not fail'); });
  });
  assert.equal(p.dewTrend.length, p.numEntries);
  assert.equal(p.windDirTrend.length, p.numEntries);
  p.dewTrend.forEach((v) => {
    assert.equal(typeof v, 'number');
    assert.ok(v > -100 && v < 150, `${v} is not a plausible °F dew point`);
  });
  p.windDirTrend.forEach((d) => {
    assert.equal(typeof d, 'number');
    assert.ok(d >= 0 && d < 360, `${d} is outside [0, 360)`);
  });
});

// A 48-hour window (a window past 24 that stays under PEAK_HOURS, so no hourlyTail): Met.no is
// hourly to about 60 h. Emery's long span (68) is test/weather/domain/metno-tail.test.js.
test('48 h: mapResponse maps 48 contiguous hours; the default stays 24', () => {
  const mapped = metno.mapResponse(forecastBody(60, HOUR0), NOW, 48);
  ['tempTrend', 'precipTrend', 'rainTrend', 'pressureTrend', 'cloudTrend', 'feelsTrend', 'dewTrend',
    'windDirTrend'].forEach((k) => assert.equal(mapped[k].length, 48, k));
  assert.equal(mapped.uvTrend.length, PEAK_HOURS, 'the day-max series keep PEAK_HOURS');
  assert.equal(metno.mapResponse(forecastBody(60, HOUR0), NOW).tempTrend.length, 24);
});

test('48 h: a feed going 6-hourly at +40 h maps 41 hours', () => {
  const body = forecastBody(41, HOUR0);
  body.properties.timeseries.push(forecastBody(1, HOUR0 + 46 * HOUR).properties.timeseries[0]);
  const mapped = metno.mapResponse(body, NOW, 48);
  assert.equal(mapped.tempTrend.length, 41);
  assert.equal(mapped.rainTrend.length, 41);
});

test('48 h: a bucket without a temperature past hour 24 ends the window; inside 24 it fails', () => {
  const late = metno.mapResponse(forecastBody(60, HOUR0, { 35: { dropInstantFields: ['air_temperature'] } }),
    NOW, 48);
  assert.ok(late, 'not a failed fetch');
  ['tempTrend', 'precipTrend', 'rainTrend', 'feelsTrend', 'dewTrend'].forEach((k) =>
    assert.equal(late[k].length, 35, k));
  assert.equal(metno.mapResponse(forecastBody(60, HOUR0, { 10: { dropInstantFields: ['air_temperature'] } }),
    NOW, 48), null, 'a hole inside the base window still fails');
});

test('48 h: withProviderData maps the span from the fetch options', () => {
  responder = function(url, type, onSuccess) { onSuccess(JSON.stringify(forecastBody(60, HOUR0))); };
  const p = new metno.MetnoProvider();
  p.options = fetchOptions.defaults({ forecastHours: 48 });
  withMockedNow(NOW, () => {
    p.withProviderData(59.91, 10.75, true, () => {}, () => { throw new Error('must not fail'); });
  });
  assert.equal(p.tempTrend.length, 48);
  assert.equal(p.getPayload().NUM_ENTRIES, 48);
});

// --- the weather condition now -------------------------------------------------------
// The anchor bucket's next_1_hours symbol names the hour now (weather/domain/condition.js).

/**
 * forecastBody with a next_1_hours symbol on the given buckets.
 * @param {number} hours Buckets.
 * @param {number} startEpoch Epoch seconds of bucket 0.
 * @param {Object<number, string>} symbols Symbol codes by bucket index.
 * @returns {Object} The body.
 */
function symbolBody(hours, startEpoch, symbols) {
  const body = forecastBody(hours, startEpoch);
  Object.keys(symbols).forEach((i) => {
    body.properties.timeseries[i].data.next_1_hours.summary = { symbol_code: symbols[i] };
  });
  return body;
}

test('mapResponse names the condition now from the anchor bucket\'s next-hour symbol', () => {
  const symbols = { 0: 'partlycloudy_day', 1: 'heavyrain' };
  assert.equal(metno.mapResponse(symbolBody(26, HOUR0, symbols), NOW).currentCondition, 'partly');
  assert.equal(metno.mapResponse(symbolBody(26, HOUR0, symbols), NOW, 68).currentCondition, 'partly',
    'the long span\'s filled feed keeps it');
  // A stale leading bucket is skipped: the condition is the anchor's, like currentTemp.
  const stale = metno.mapResponse(symbolBody(26, HOUR0 - HOUR, { 0: 'heavyrain', 1: 'lightsnowshowers_night' }), NOW);
  assert.equal(stale.startTime, HOUR0);
  assert.equal(stale.currentCondition, 'snowshowers');
});

test('mapResponse names no condition when the anchor bucket names none', () => {
  assert.equal(metno.mapResponse(forecastBody(26, HOUR0), NOW).currentCondition, null, 'no summary');
  assert.equal(metno.mapResponse(symbolBody(26, HOUR0, { 0: 'nosuchsymbol_day', 1: 'rain' }), NOW).currentCondition,
    null, 'an unknown symbol, and not the next bucket\'s');
  const noNext1 = symbolBody(26, HOUR0, { 1: 'rain' });
  delete noNext1.properties.timeseries[0].data.next_1_hours;
  const mapped = metno.mapResponse(noNext1, NOW);
  assert.equal(mapped.currentCondition, null, 'no next_1_hours');
  assert.equal(mapped.tempTrend.length, 24, 'the rest maps as before');
});

test('withProviderData carries the condition now to the payload, and a reused instance drops it', () => {
  const p = new metno.MetnoProvider();
  responder = function(url, type, onSuccess) {
    onSuccess(JSON.stringify(symbolBody(26, HOUR0, { 0: 'rainshowers_day' })));
  };
  withMockedNow(NOW, () => {
    p.withProviderData(59.91, 10.75, true, () => {}, () => { throw new Error('must not fail'); });
  });
  assert.equal(p.currentCondition, 'showers');
  assert.equal(p.getPayload().CURRENT_CONDITION, 'showers');

  responder = function(url, type, onSuccess) { onSuccess(JSON.stringify(forecastBody(26, HOUR0))); };
  withMockedNow(NOW, () => {
    p.withProviderData(59.91, 10.75, true, () => {}, () => { throw new Error('must not fail'); });
  });
  assert.equal(p.currentCondition, null, 'no symbol this time: not the previous fetch\'s');
  assert.equal('CURRENT_CONDITION' in p.getPayload(), false);
});
