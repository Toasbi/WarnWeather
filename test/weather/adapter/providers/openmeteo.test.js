// test/weather/adapter/providers/openmeteo.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const openmeteo = require('../../../../src/pkjs/weather/adapter/providers/openmeteo.js');
const openMeteoModels = require('../../../../src/pkjs/weather/domain/open-meteo-models.js');
const fetchOptions = require('../../../../src/pkjs/weather/domain/fetch-options.js');
const { PEAK_HOURS } = require('../../../../src/pkjs/weather/domain/hourly-window.js');
const mapResponse = openmeteo.mapResponse;

// BASE is hour-aligned: 1718841600 / 3600 === 477456 exactly.
const BASE = 1718841600;

/**
 * Build a synthetic 48-bucket Open-Meteo forecast response.
 * @returns {Object} A response shaped like api.open-meteo.com/v1/forecast.
 */
function sampleResponse() {
  const time = [];
  const temperature_2m = [];
  const precipitation_probability = [];
  const precipitation = [];
  const windspeed_10m = [];
  const windgusts_10m = [];
  for (let i = 0; i < 48; i += 1) {
    time.push(BASE + i * 3600);
    temperature_2m.push(50 + i);
    precipitation_probability.push(i);
    precipitation.push(i);
    windspeed_10m.push(i);
    windgusts_10m.push(i + 5);
  }
  return {
    current: { temperature_2m: 71.5 },
    hourly: {
      time: time,
      temperature_2m: temperature_2m,
      precipitation_probability: precipitation_probability,
      precipitation: precipitation,
      windspeed_10m: windspeed_10m,
      windgusts_10m: windgusts_10m
    }
  };
}

test('mapResponse anchors at the current hour and returns 24-length trends', () => {
  // nowEpoch is 18:10 into the window -> floors to bucket index 18.
  const nowEpoch = BASE + 18 * 3600 + 600;
  const out = mapResponse(sampleResponse(), nowEpoch);

  assert.equal(out.tempTrend.length, 24);
  assert.equal(out.precipTrend.length, 24);
  assert.equal(out.rainTrend.length, 24);
  // Wind reads on to PEAK_HOURS for the wind slot's day max — here as far as the
  // 48-bucket sample goes (buckets 18..47); getPayload cuts the graph's 24 back out.
  assert.equal(out.windTrend.length, 30);
  assert.equal(out.windTrend[29], 47);
  assert.equal(out.gustTrend.length, 24);

  // Bucket 18 is the first slot; bucket 41 is the last (spans into tomorrow).
  assert.equal(out.startTime, BASE + 18 * 3600);
  assert.equal(out.tempTrend[0], 68);   // 50 + 18
  assert.equal(out.tempTrend[23], 91);  // 50 + 41
  assert.equal(out.windTrend[0], 18);   // km/h passthrough, an instant: read at the anchor
  assert.equal(out.currentTemp, 71.5);
  // The preceding-hour fields read one bucket ahead (bucket 19 for slot 0);
  // the chance reads its 3-hour block's boundary bucket (21 for 18:00-21:00).
  assert.equal(out.precipTrend[0], 21 / 100); // probability 21% -> 0.21 fraction
  assert.equal(out.rainTrend[0], 19);   // mm passthrough
  assert.equal(out.gustTrend[0], 24);   // (19 + 5) km/h passthrough
  assert.equal(out.rainTrend[23], 42);  // the last slot reads the bucket after the window
  // Element [1] proves the per-element transform applies across the whole slice.
  assert.equal(out.tempTrend[1], 69);          // 50 + 19
  assert.equal(out.precipTrend[1], 21 / 100);  // same block, same chance
  assert.equal(out.precipTrend[3], 24 / 100);  // 21:00-22:00 opens the next block
});

test('mapResponse emits only the mapped vocabulary (WeatherProvider.MAPPED_KEYS), core keys included', () => {
  const mapped = mapResponse(sampleResponse(), BASE + 18 * 3600 + 600);
  const keys = require('../../../../src/pkjs/weather/adapter/provider.js').MAPPED_KEYS;
  Object.keys(mapped).forEach((k) => assert.ok(keys.all.indexOf(k) !== -1, 'not a mapped key: ' + k));
  keys.core.forEach((k) => assert.ok(Object.prototype.hasOwnProperty.call(mapped, k), 'core key missing: ' + k));
});

test('mapResponse puts a preceding-hour value in the slot of the hour it covers', () => {
  // Open-Meteo stamps precipitation and windgusts_10m at the END of the hour
  // they cover: 5 mm / 60 km/h stamped 16:00 fell between 15:00 and 16:00.
  // The watch draws slot i as the hour STARTING at startTime + i h, so at
  // 15:10 that hour is slot 0 — the current-hour bar — not slot 1. (The
  // chance reads by 3-hour block; see the ensemble test below.)
  const json = sampleResponse();
  json.hourly.precipitation = json.hourly.time.map(() => 0);
  json.hourly.windgusts_10m = json.hourly.time.map(() => 15);
  json.hourly.precipitation[16] = 5;
  json.hourly.windgusts_10m[16] = 60;
  const out = mapResponse(json, BASE + 15 * 3600 + 600);
  assert.equal(out.startTime, BASE + 15 * 3600, 'slot 0 starts at 15:00');
  assert.equal(out.rainTrend[0], 5, 'the 15:00-16:00 rain fills the 15:00-16:00 slot');
  assert.equal(out.gustTrend[0], 60);
  assert.equal(out.rainTrend[1], 0, 'and does not leak into 16:00-17:00');
  assert.equal(out.gustTrend[1], 15);
  // Instants are untouched: temperature stays on its own stamp.
  assert.equal(out.tempTrend[0], 50 + 15);
});

/**
 * A 72-bucket response (forecast_days=3) carrying one wet 3-hour ensemble
 * block, 12:00-15:00 GMT, as Open-Meteo serves it for models=ecmwf_ifs025:
 * the rain's 3 mm spread evenly over the stamps 13, 14 and 15, and the
 * ensemble chance -- 90 % for that block, 10 % for its neighbours -- exact
 * at the 3-hour stamps and hermite-blended between them.
 * @returns {Object} The response.
 */
function ensembleResponse() {
  const json = sampleResponse();
  const blend = { 12: 10, 13: 37, 14: 72, 15: 90, 16: 72, 17: 37 };
  const time = [];
  const chance = [];
  const rain = [];
  for (let i = 0; i < 72; i += 1) {
    time.push(BASE + i * 3600);
    chance.push(blend[i] === undefined ? 10 : blend[i]);
    rain.push(i >= 13 && i <= 15 ? 1 : 0);
  }
  json.hourly.time = time;
  json.hourly.precipitation_probability = chance;
  json.hourly.precipitation = rain;
  ['temperature_2m', 'windspeed_10m', 'windgusts_10m'].forEach((key) => {
    json.hourly[key] = time.map((_, i) => i);
  });
  return json;
}

test('mapResponse reads the ensemble chance by 3-hour block, in step with the rain', () => {
  // Read one bucket ahead like the rain, the blended stamps put 37/72/90 %
  // over the wet hours and 72/37 % over the two dry hours after them: the
  // chance peaked an hour after the rain and trailed it by two.
  const out = mapResponse(ensembleResponse(), BASE + 11 * 3600 + 600);
  assert.equal(out.startTime, BASE + 11 * 3600);
  assert.deepEqual(out.rainTrend.slice(0, 5), [0, 1, 1, 1, 0]);
  assert.deepEqual(out.precipTrend.slice(0, 8), [0.1, 0.9, 0.9, 0.9, 0.1, 0.1, 0.1, 0.1]);
});

test('three GMT days hold the last slot\'s block boundary; a missing one keeps the next bucket', () => {
  // A 23:00 anchor's last slot, 22:00-23:00 the next evening, belongs to the
  // block that ends at 00:00 two days on: bucket 48, the third GMT day's first.
  const json = ensembleResponse();
  json.hourly.precipitation_probability = json.hourly.time.map((_, i) => i);
  const out = mapResponse(json, BASE + 23 * 3600);
  assert.equal(out.precipTrend[22], 0.48);
  assert.equal(out.precipTrend[23], 0.48);
  // Cut to two days, that boundary is past the response: the slot keeps the
  // bucket after it, as before the block read.
  ['time', 'temperature_2m', 'precipitation_probability', 'precipitation',
    'windspeed_10m', 'windgusts_10m'].forEach((key) => {
    json.hourly[key] = json.hourly[key].slice(0, 48);
  });
  const cut = mapResponse(json, BASE + 23 * 3600);
  assert.equal(cut.precipTrend[21], 0.45, 'boundary 45 is still there');
  assert.equal(cut.precipTrend[22], 0.46);
  assert.equal(cut.precipTrend[23], 0.47);
});

test('buildForecastUrl asks for three GMT days', () => {
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41), /&forecast_days=3(&|$)/);
});

test('buildForecastUrl asks the pinned main call for the current humidity and weather_code beside the temperature', () => {
  const url = openmeteo.buildForecastUrl(52.52, 13.41);
  assert.match(url, /&current=temperature_2m,relative_humidity_2m,weather_code(&|$)/);
  assert.match(url, /&models=ecmwf_ifs025(&|$)/, 'the same model as the rain bars');
  assert.doesNotMatch(openmeteo.buildGustUrl(52.52, 13.41), /weather_code/, 'the aux call keeps its fields');
});

test('mapResponse names the condition now from the current block\'s WMO weather_code', () => {
  const nowEpoch = BASE + 18 * 3600 + 600;
  const json = sampleResponse();
  json.current.weather_code = 2;
  assert.equal(mapResponse(json, nowEpoch).currentCondition, 'partly');
});

test('mapResponse names no condition when the current block names none', () => {
  const nowEpoch = BASE + 18 * 3600 + 600;
  assert.equal(mapResponse(sampleResponse(), nowEpoch).currentCondition, null, 'no weather_code');
  [null, 4, 'x'].forEach((code) => {
    const json = sampleResponse();
    json.current.weather_code = code;
    const out = mapResponse(json, nowEpoch);
    assert.equal(out.currentCondition, null, 'weather_code ' + JSON.stringify(code));
    assert.equal(out.tempTrend.length, 24, 'the rest maps as before');
  });
});

test('mapResponse keeps the current block\'s relative humidity as the humidity now, optional', () => {
  const nowEpoch = BASE + 18 * 3600 + 600;
  const json = sampleResponse();
  json.current.relative_humidity_2m = 83;
  assert.equal(mapResponse(json, nowEpoch).currentHumidity, 83);
  const p = new (require('../../../../src/pkjs/weather/adapter/provider.js'))();
  p.adoptMapped(mapResponse(sampleResponse(), nowEpoch));
  assert.equal(p.currentHumidity, null, 'an answer without it is still a forecast, with no humidity');
  assert.equal(p.tempTrend.length, 24);
});

test('mapResponse returns null when fewer than 24 buckets remain after the anchor', () => {
  // Anchor at bucket 30 -> only 18 buckets left in a 48-bucket response.
  const nowEpoch = BASE + 30 * 3600;
  assert.equal(mapResponse(sampleResponse(), nowEpoch), null);
});

test('mapResponse reads the last slot from the bucket after the window', () => {
  const out = mapResponse(sampleResponse(), BASE + 23 * 3600);
  assert.notEqual(out, null);
  assert.equal(out.rainTrend.length, 24);
  assert.equal(out.rainTrend[23], 47, 'the last slot reads the final bucket');
});

test('mapResponse degrades the last slot, not the fetch, when that bucket is missing', () => {
  // Anchor at bucket 24 leaves exactly 24 buckets (a truncated response; the
  // real 72-bucket one needs an anchor of 48, two GMT days stale): every
  // instant is there, only the last
  // slot's preceding-hour bucket is not. That slot reads dry / no gust / no
  // chance; the fetch still succeeds, as it did before the one-bucket-ahead read.
  const out = mapResponse(sampleResponse(), BASE + 24 * 3600);
  assert.notEqual(out, null);
  ['tempTrend', 'precipTrend', 'rainTrend', 'windTrend', 'gustTrend'].forEach((key) => {
    assert.equal(out[key].length, 24, key + ' length');
  });
  assert.equal(out.rainTrend[0], 25, 'slot 0 still reads one bucket ahead');
  assert.equal(out.rainTrend[22], 47);
  assert.equal(out.rainTrend[23], 0);
  assert.equal(out.precipTrend[23], null, 'no chance: the graph draws 0, the slot --');
  assert.equal(out.gustTrend[23], null, 'no gust → getPayload coerces to 0');
  // A field array shorter than `time` is still short, not padded.
  const short = sampleResponse();
  short.hourly.precipitation_probability.pop();
  short.hourly.precipitation_probability.pop();
  assert.equal(mapResponse(short, BASE + 24 * 3600).precipTrend.length, 21);
});

test('mapResponse returns null on malformed input', () => {
  assert.equal(mapResponse({}, BASE), null);
  assert.equal(mapResponse({ hourly: {} }, BASE), null);
  assert.equal(mapResponse(null, BASE), null);
});

test('buildForecastUrl pins the ecmwf_ifs025 model for region-robust precipitation', () => {
  // best_match blends models, decoupling precipitation_probability (the line)
  // from precipitation amount (the bars) so rain bars vanish at high probability.
  // ecmwf_ifs025 is a single coherent global model whose amount tracks its
  // probability everywhere, so the bars appear wherever the watch is used.
  const url = openmeteo.buildForecastUrl(52.52, 13.41);
  assert.match(url, /&models=ecmwf_ifs025(&|$)/);
});

/**
 * Split an Open-Meteo URL's `hourly=` list into its field names.
 * Asserting membership rather than the exact list keeps this test from breaking
 * every time another derived field joins the always-fetched aux call.
 * @param {string} url An Open-Meteo request URL.
 * @returns {string[]} The requested hourly field names (empty when absent).
 */
function hourlyFields(url) {
  const m = /[?&]hourly=([^&]*)/.exec(url);
  return m ? m[1].split(',') : [];
}

test('buildGustUrl requests gusts + feels and avoids the derived-field-less ECMWF pin', () => {
  // ECMWF IFS (the main forecast's pinned model) returns windgusts_10m and
  // apparent_temperature as all-null, so the aux call must NOT pin an ecmwf_*
  // model — both derived fields ride this always-fetched best_match call.
  const url = openmeteo.buildGustUrl(52.52, 13.41);
  const fields = hourlyFields(url);
  ['windgusts_10m', 'apparent_temperature', 'dew_point_2m'].forEach((f) => {
    assert.ok(fields.includes(f), 'the aux call must request ' + f);
  });
  // current: the API feels plus the Steadman option's two "now" inputs — dew point
  // (moisture) and wind; the main call already carries the current temperature.
  assert.match(url, /&current=apparent_temperature,dew_point_2m,wind_speed_10m(&|$)/);
  assert.doesNotMatch(url, /models=ecmwf/);
  // Two GMT days hold the graph's window; four while the gust slot shows its day
  // max, whose window reads on to PEAK_HOURS (a fall-back day ahead of GMT needs
  // the fourth, as UV's does).
  assert.match(url, /&forecast_days=2(&|$)/);
  assert.match(openmeteo.buildGustUrl(52.52, 13.41, true), /&forecast_days=4(&|$)/);
  assert.match(url, /&timeformat=unixtime(&|$)/);
  assert.match(url, /&windspeed_unit=kmh(&|$)/);
  // temperature_unit applies per-request — without it the feels come back °C.
  assert.match(url, /&temperature_unit=fahrenheit(&|$)/);
});

test('mapGusts aligns gusts to the forecast start time by timestamp, one hour ahead', () => {
  // windgusts_10m is the max of the PRECEDING hour, so slot i (the hour
  // starting at startTime + i h) reads the bucket stamped an hour later.
  const time = [];
  const windgusts_10m = [];
  for (let i = 0; i < 48; i += 1) {
    time.push(BASE + i * 3600);
    windgusts_10m.push(i + 100);
  }
  const startTime = BASE + 18 * 3600;
  const out = openmeteo.mapGusts({ hourly: { time, windgusts_10m } }, startTime);
  assert.equal(out.length, 49);
  assert.equal(out[0], 119);  // bucket 19: the 18:00-19:00 max
  assert.equal(out[23], 142); // bucket 42 (spans into tomorrow)
});

test('mapGusts aligns even when the gust feed array is offset from the main forecast', () => {
  // The gust model's hourly array can start at a different bucket than the main
  // (ecmwf) forecast; alignment is by absolute timestamp, not array index.
  const time = [];
  const windgusts_10m = [];
  for (let i = 0; i < 48; i += 1) {
    time.push(BASE + (i + 6) * 3600); // feed starts 6h after BASE
    windgusts_10m.push(i);
  }
  const startTime = BASE + 18 * 3600; // sits at feed index 12; its hour ends at index 13
  const out = openmeteo.mapGusts({ hourly: { time, windgusts_10m } }, startTime);
  assert.equal(out.length, 49, 'PEAK_HOURS deep, for the gust slot\'s day max');
  assert.equal(out[0], 13);
  assert.equal(out[48], null, 'past the feed -> missing');
});

test('mapGusts yields null for missing or non-numeric buckets (rendered as no gust)', () => {
  // Window starts an hour before the feed: slot 0 reads the BASE bucket.
  const out = openmeteo.mapGusts(
    { hourly: { time: [BASE, BASE + 3600], windgusts_10m: [null, 5] } }, BASE - 3600);
  assert.equal(out.length, 49);
  assert.equal(out[0], null); // explicit null in the feed
  assert.equal(out[1], 5);
  assert.equal(out[2], null); // beyond the feed -> missing
});

test('mapGusts returns null on malformed input', () => {
  assert.equal(openmeteo.mapGusts({}, BASE), null);
  assert.equal(openmeteo.mapGusts({ hourly: { time: [BASE] } }, BASE), null); // no windgusts_10m
  assert.equal(openmeteo.mapGusts(null, BASE), null);
});

test('buildUvUrl requests only uv_index, from GFS', () => {
  const url = openmeteo.buildUvUrl(52.52, 13.41);
  assert.match(url, /[?&]hourly=uv_index(&|$)/);
  // GFS everywhere: best_match hands the UK/Ireland to UKMO, whose UV is an
  // instant, where GFS's is the mean of the hour ending at the stamp.
  assert.match(url, /[?&]models=ncep_gfs_global(&|$)/);
  // Four GMT days: the UV window runs PEAK_HOURS ahead (to tomorrow's end in any
  // zone), read one bucket ahead.
  assert.match(openmeteo.buildUvUrl(52.52, 13.41, true), /[?&]forecast_days=4(&|$)/);
  // Two while the UV slot shows no day max: the graph's window fits in them.
  assert.match(url, /[?&]forecast_days=2(&|$)/);
});

test('mapUv aligns uv_index to the forecast start by timestamp, one bucket ahead, PEAK_HOURS deep', () => {
  const time = [], uv_index = [];
  for (let i = 0; i < 52; i += 1) { time.push(BASE + i * 3600); uv_index.push(i); }
  const out = openmeteo.mapUv({ hourly: { time, uv_index } }, BASE + 3600); // start one hour in
  // PEAK_HOURS, not FORECAST_HOURS: the UV slot needs tomorrow's peak; the graph slices 24.
  assert.equal(out.length, PEAK_HOURS);
  // GFS UV stamped T is the mean of the hour before T, so entry 0 -- the hour
  // starting at the start -- reads the bucket stamped an hour after it.
  assert.equal(out[0], 2);
  assert.equal(out[23], 25);
  assert.equal(out[PEAK_HOURS - 1], PEAK_HOURS + 1);
});

test('a midday UV peak lands on the hour it was measured in, not the hour after', () => {
  // The 12:00-13:00 mean (UV 7) is stamped 13:00; entry 12 is 12:00-13:00.
  const time = [], uv_index = [];
  for (let i = 0; i < 52; i += 1) { time.push(BASE + i * 3600); uv_index.push(i === 13 ? 7 : 1); }
  const out = openmeteo.mapUv({ hourly: { time, uv_index } }, BASE);
  assert.equal(out[12], 7);
  assert.equal(out[13], 1);
});

test('four GMT days (forecast_days=4) source every PEAK_HOURS bucket from the latest start', () => {
  // The start is the floored current hour, at most 23:00 on the response's first
  // GMT day; the one-bucket-ahead read's last bucket is PEAK_HOURS hours later,
  // 00:00 on the fourth GMT day -- one past what three days hold.
  const day0 = Date.UTC(2026, 6, 15) / 1000;
  const time = [], uv_index = [];
  for (let i = 0; i < 96; i += 1) { time.push(day0 + i * 3600); uv_index.push(1); }
  const out = openmeteo.mapUv({ hourly: { time, uv_index } }, day0 + 23 * 3600);
  assert.equal(out.length, PEAK_HOURS);
  assert.ok(out.every((v) => v === 1), 'no null tail: ' + JSON.stringify(out));
  const three = openmeteo.mapUv({ hourly: { time: time.slice(0, 72), uv_index } }, day0 + 23 * 3600);
  assert.equal(three[PEAK_HOURS - 1], null, 'three days miss the last bucket');
});

test('mapUv: missing/non-numeric buckets become null; malformed → null', () => {
  const out = openmeteo.mapUv({ hourly: { time: [BASE, BASE + 3600, BASE + 7200], uv_index: [5, null, 6] } }, BASE);
  assert.equal(out[0], null);
  assert.equal(out[1], 6);
  assert.equal(out[2], null);
  assert.equal(openmeteo.mapUv({ hourly: { time: [BASE] } }, BASE), null); // no uv_index array
});

const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
const OpenMeteoProvider = openmeteo.OpenMeteoProvider;

test('OpenMeteoProvider has the expected identity and inherits the base class', () => {
  const p = new OpenMeteoProvider();
  assert.equal(p.id, 'openmeteo');
  assert.equal(p.name, 'Open-Meteo');
  assert.ok(p instanceof WeatherProvider);
  assert.equal(typeof p.withProviderData, 'function');
  // Sun events are inherited (no override), like dwd.js.
  assert.equal(p.withSunEvents, WeatherProvider.prototype.withSunEvents);
});

// ---- Sea-level pressure --------------------------------------------------
test('open-meteo requests pressure_msl', () => {
  assert.ok(openmeteo.buildForecastUrl(52.52, 13.41).includes('pressure_msl'),
    'forecast URL must request pressure_msl');
});

test('open-meteo maps hourly pressure_msl into pressureTrend', () => {
  const json = sampleResponse();
  json.hourly.pressure_msl = json.hourly.time.map((_, i) => 1010 + i);
  const mapped = mapResponse(json, BASE);
  assert.equal(mapped.pressureTrend.length, 24);
  assert.equal(mapped.pressureTrend[0], 1010);
});

// pressure_msl must NOT join the hard field guard: a response missing it should
// still yield a usable forecast, with pressure degrading to line-off.
test('open-meteo tolerates a response with no pressure_msl', () => {
  const json = sampleResponse();
  const mapped = mapResponse(json, BASE);
  assert.notEqual(mapped, null);
  assert.deepEqual(mapped.pressureTrend, []);
});

// ---- Cloud cover ---------------------------------------------------------
test('open-meteo requests cloud_cover and its layers on the pinned main request', () => {
  const main = hourlyFields(openmeteo.buildForecastUrl(52.52, 13.41));
  ['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'].forEach((f) => {
    assert.ok(main.includes(f), 'forecast URL must request ' + f);
  });
});

test('open-meteo maps hourly cloud_cover into cloudTrend, a null hour as 0', () => {
  const json = sampleResponse();
  json.hourly.cloud_cover = json.hourly.time.map((_, i) => (i === 1 ? null : i * 4));
  const mapped = mapResponse(json, BASE);
  assert.equal(mapped.cloudTrend.length, 24);
  assert.equal(mapped.cloudTrend[0], 0);
  assert.equal(mapped.cloudTrend[1], 0, 'null bucket zero-fills');
  assert.equal(mapped.cloudTrend[2], 8);
});

test('open-meteo weighs the cloud layers, thin high cloud at half, capped at the total', () => {
  const json = sampleResponse();
  const n = json.hourly.time.length;
  json.hourly.cloud_cover = Array(n).fill(100);
  json.hourly.cloud_cover_low = Array(n).fill(0);
  json.hourly.cloud_cover_mid = Array(n).fill(0);
  json.hourly.cloud_cover_high = Array(n).fill(100);
  // Slot 1: overcast low cloud stays full. Slot 2: layers that sum above the
  // model's total are capped at it. Slot 3: no layer split, the total stands.
  json.hourly.cloud_cover_low[1] = 100;
  [json.hourly.cloud_cover_low[2], json.hourly.cloud_cover_mid[2],
    json.hourly.cloud_cover_high[2], json.hourly.cloud_cover[2]] = [50, 60, 76, 77];
  json.hourly.cloud_cover_mid[3] = null;
  json.hourly.cloud_cover[3] = 70;
  const mapped = mapResponse(json, BASE);
  assert.equal(mapped.cloudTrend.length, 24);
  assert.equal(mapped.cloudTrend[0], 50, 'a veil of high cloud alone draws half');
  assert.equal(mapped.cloudTrend[1], 100);
  assert.equal(mapped.cloudTrend[2], 77, 'never above the total');
  assert.equal(mapped.cloudTrend[3], 70, 'a missing layer: the total');
  assert.equal(mapped.cloudTrend[23], 50);
  assert.equal(mapped.currentCloud, 100, 'the Cloud cover slot\'s: the anchor hour\'s total, unweighted');
  // The layers are read at the bucket's own index, not the slot's: from an
  // 18:10 anchor slot 0 is bucket 18, clear of the low cloud before it.
  const later = sampleResponse();
  later.hourly.cloud_cover = Array(n).fill(100);
  later.hourly.cloud_cover_low = later.hourly.time.map((_, i) => (i < 18 ? 100 : 0));
  later.hourly.cloud_cover_mid = Array(n).fill(0);
  later.hourly.cloud_cover_high = Array(n).fill(100);
  assert.deepEqual(mapResponse(later, BASE + 18 * 3600 + 600).cloudTrend.slice(0, 3), [50, 50, 50]);
});

// Optional like pressure: a response without it keeps the forecast, cloud line off.
test('open-meteo tolerates a response with no cloud_cover', () => {
  const mapped = mapResponse(sampleResponse(), BASE);
  assert.notEqual(mapped, null);
  assert.deepEqual(mapped.cloudTrend, []);
  assert.equal(mapped.currentCloud, null, 'no cover now either');
});

// ---- Feels-like (apparent temperature) -----------------------------------
test('mapFeels aligns apparent_temperature to the forecast start by timestamp', () => {
  const time = [], apparent_temperature = [];
  for (let i = 0; i < 26; i += 1) { time.push(BASE + i * 3600); apparent_temperature.push(60 + i); }
  const out = openmeteo.mapFeels({ hourly: { time, apparent_temperature } }, BASE + 3600);
  assert.equal(out.length, 24);
  assert.equal(out[0], 61);   // bucket at start
  assert.equal(out[23], 84);
});

test('mapFeels: missing/non-numeric buckets become null; malformed → null', () => {
  const out = openmeteo.mapFeels({ hourly: { time: [BASE, BASE + 3600], apparent_temperature: [null, 55] } }, BASE);
  assert.equal(out[0], null);
  assert.equal(out[1], 55);
  assert.equal(out[2], null); // beyond the feed
  assert.equal(openmeteo.mapFeels({ hourly: { time: [BASE] } }, BASE), null); // no series
  assert.equal(openmeteo.mapFeels(null, BASE), null);
});

test('adoptFeels fills feelsTrend/currentFeels, temp-backfilling null buckets', () => {
  const p = new OpenMeteoProvider();
  p.startTime = BASE;
  p.tempTrend = new Array(24).fill(0).map((_, i) => 50 + i);
  const time = [], apparent_temperature = [];
  for (let i = 0; i < 26; i += 1) { time.push(BASE + i * 3600); apparent_temperature.push(i === 2 ? null : 40 + i); }
  openmeteo.adoptFeels(p, {
    hourly: { time, apparent_temperature },
    current: { apparent_temperature: 41.5 }
  });
  assert.equal(p.feelsTrend.length, 24);
  assert.equal(p.feelsTrend[0], 40);
  assert.equal(p.feelsTrend[2], 52, 'null bucket backfills from tempTrend (50 + 2)');
  assert.equal(p.currentFeels, 41.5);
});

test('adoptFeels leaves the defaults on a malformed/absent response', () => {
  const p = new OpenMeteoProvider();
  p.startTime = BASE;
  p.tempTrend = new Array(24).fill(50);
  openmeteo.adoptFeels(p, null);                    // parse failure upstream
  assert.deepEqual(p.feelsTrend, []);
  assert.equal(p.currentFeels, null);
  openmeteo.adoptFeels(p, { hourly: { time: [BASE] } }); // no apparent_temperature
  assert.deepEqual(p.feelsTrend, []);
  assert.equal(p.currentFeels, null);
});

// ---- Dew point + wind bearing --------------------------------------------
// Both ride the always-fetched gust/feels aux call, never the main forecast:
// that one pins models=ecmwf_ifs025, which returns derived fields all-null.

/**
 * Build a synthetic aux (gust/feels) response carrying dew point and bearing.
 * @param {number} [count] Number of hourly buckets to emit.
 * @returns {Object} A response shaped like the buildGustUrl call's payload.
 */
function auxResponse(count = 48) {
  const time = [], windgusts_10m = [], apparent_temperature = [],
    dew_point_2m = [], wind_direction_10m = [];
  for (let i = 0; i < count; i += 1) {
    time.push(BASE + i * 3600);
    windgusts_10m.push(i + 5);
    apparent_temperature.push(60 + i);
    dew_point_2m.push(45 + (i % 20));        // plausible °F (the aux call asks for °F)
    wind_direction_10m.push((i * 15) % 360); // walks the compass, 15° a bucket
  }
  return {
    hourly: { time, windgusts_10m, apparent_temperature, dew_point_2m, wind_direction_10m },
    current: { apparent_temperature: 61 }
  };
}

test('buildGustUrl also carries dew point and wind bearing (no extra request)', () => {
  const fields = hourlyFields(openmeteo.buildGustUrl(52.52, 13.41));
  ['dew_point_2m', 'wind_direction_10m'].forEach((f) => {
    assert.ok(fields.includes(f), 'the aux call must request ' + f);
  });
  // The main call must NOT grow them: ecmwf_ifs025 returns derived fields null.
  const main = hourlyFields(openmeteo.buildForecastUrl(52.52, 13.41));
  assert.ok(!main.includes('dew_point_2m'));
  assert.ok(!main.includes('wind_direction_10m'));
  // Dew point is a temperature, so it needs the per-request °F ask (already
  // asserted above for feels) — restated here because dew depends on it too.
  assert.match(openmeteo.buildGustUrl(52.52, 13.41), /&temperature_unit=fahrenheit(&|$)/);
});

test('mapDew aligns dew_point_2m to the forecast start by timestamp', () => {
  const out = openmeteo.mapDew(auxResponse(), BASE + 3600); // start one hour in
  assert.equal(out.length, 24);
  assert.equal(out[0], 46);  // 45 + (1 % 20)
  assert.equal(out[23], 49); // 45 + (24 % 20)
});

test('mapDew: missing/non-numeric buckets become null; malformed → null', () => {
  const out = openmeteo.mapDew(
    { hourly: { time: [BASE, BASE + 3600], dew_point_2m: [null, 51.8] } }, BASE);
  assert.equal(out[0], null);
  assert.equal(out[1], 51.8);
  assert.equal(out[2], null); // beyond the feed
  assert.equal(openmeteo.mapDew({ hourly: { time: [BASE] } }, BASE), null); // no series
  assert.equal(openmeteo.mapDew(null, BASE), null);
});

test('mapWindDirection aligns wind_direction_10m by timestamp', () => {
  const out = openmeteo.mapWindDirection(auxResponse(), BASE + 2 * 3600);
  assert.equal(out.length, 24);
  assert.equal(out[0], 30); // bucket 2 -> 2 * 15
  assert.ok(out.every((v) => v >= 0 && v < 360), 'every bearing sits in [0, 360)');
});

test('mapWindDirection normalizes a bearing into [0, 360)', () => {
  // 360 is "north" in some feeds; the sector maths downstream assumes [0, 360).
  const out = openmeteo.mapWindDirection(
    { hourly: { time: [BASE, BASE + 3600, BASE + 7200], wind_direction_10m: [360, 725, -90] } },
    BASE);
  assert.equal(out[0], 0);
  assert.equal(out[1], 5);
  assert.equal(out[2], 270);
});

test('mapWindDirection: missing buckets become null; malformed → null', () => {
  const out = openmeteo.mapWindDirection(
    { hourly: { time: [BASE, BASE + 3600], wind_direction_10m: [null, 180] } }, BASE);
  assert.equal(out[0], null);
  assert.equal(out[1], 180);
  assert.equal(out[2], null);
  assert.equal(openmeteo.mapWindDirection({ hourly: { time: [BASE] } }, BASE), null);
  assert.equal(openmeteo.mapWindDirection(null, BASE), null);
});

test('adoptDewAndDirection fills a full window of °F dew points and bearings', () => {
  const p = new OpenMeteoProvider();
  p.startTime = BASE;
  openmeteo.adoptDewAndDirection(p, auxResponse());

  assert.equal(p.dewTrend.length, p.numEntries);
  assert.ok(p.dewTrend.every((v) => typeof v === 'number' && v > -80 && v < 120),
    'dew points are plausible °F numbers: ' + JSON.stringify(p.dewTrend));

  assert.equal(p.windDirTrend.length, p.numEntries);
  assert.ok(p.windDirTrend.every((v) => typeof v === 'number' && v >= 0 && v < 360),
    'bearings sit in [0, 360): ' + JSON.stringify(p.windDirTrend));
});

test('adoptDewAndDirection leaves the empty defaults on a malformed/absent response', () => {
  const p = new OpenMeteoProvider();
  p.startTime = BASE;
  openmeteo.adoptDewAndDirection(p, null);                    // parse failure upstream
  assert.deepEqual(p.dewTrend, []);
  assert.deepEqual(p.windDirTrend, []);
  openmeteo.adoptDewAndDirection(p, { hourly: { time: [BASE] } }); // neither series present
  assert.deepEqual(p.dewTrend, []);
  assert.deepEqual(p.windDirTrend, []);
});

test('adoptDewAndDirection adopts each series independently', () => {
  // A feed carrying only one of the two must not block the other.
  const p = new OpenMeteoProvider();
  p.startTime = BASE;
  openmeteo.adoptDewAndDirection(p, { hourly: { time: [BASE], dew_point_2m: [50] } });
  assert.equal(p.dewTrend.length, 24);
  assert.deepEqual(p.windDirTrend, [], 'no bearing series -> no bearings');
});

// --- the Units tab's feels-like formula ----------------------------------------
// Under 'steadman' the aux call's dew_point_2m (hourly, already fetched for the dew
// slot, + current) and current wind_speed_10m feed the Steadman formula against the
// main call's °F temps / km/h winds — dew point rather than RH because the two calls
// run different models (pinned ECMWF vs best_match) and a dew point carries its own
// vapour pressure whichever temperature it meets. Hours without a dew point keep
// Open-Meteo's own apparent_temperature.
const feelsLikeFromDewF = require('../../../../src/pkjs/weather/domain/feels-like.js').feelsLikeFromDewF;

test('adoptFeels + steadman computes from dew point/wind, falling back to the API value per hour', () => {
  const p = new OpenMeteoProvider();
  p.options = fetchOptions.defaults({ feelsFormula: 'steadman' });
  p.startTime = BASE;
  p.tempTrend = new Array(24).fill(59);   // 15 °C
  p.windTrend = new Array(24).fill(10);   // km/h
  p.currentTemp = 59;
  const time = [], apparent_temperature = [], dew_point_2m = [];
  for (let i = 0; i < 26; i += 1) {
    time.push(BASE + i * 3600);
    apparent_temperature.push(40 + i);
    dew_point_2m.push(i === 2 ? null : 50);  // 10 °C dew point, °F like the temps
  }
  openmeteo.adoptFeels(p, {
    hourly: { time, apparent_temperature, dew_point_2m },
    current: { apparent_temperature: 41.5, dew_point_2m: 50, wind_speed_10m: 10 }
  });
  const expected = feelsLikeFromDewF(59, 50, 10);
  assert.ok(Math.abs(expected - 59) > 2, 'sanity: visibly differs from the temp');
  assert.equal(p.feelsTrend.length, 24);
  assert.equal(p.feelsTrend[0], expected);
  assert.equal(p.feelsTrend[2], 42, 'null dew-point bucket keeps the API apparent temperature');
  assert.equal(p.currentFeels, expected, 'current from the aux call\'s own dew point + wind');
});

test('adoptFeels + steadman still computes when the API feels series is absent, and degrades to the API current', () => {
  const p = new OpenMeteoProvider();
  p.options = fetchOptions.defaults({ feelsFormula: 'steadman' });
  p.startTime = BASE;
  p.tempTrend = new Array(24).fill(59);
  p.windTrend = new Array(24).fill(10);
  p.currentTemp = 59;
  const time = [], dew_point_2m = [];
  for (let i = 0; i < 26; i += 1) { time.push(BASE + i * 3600); dew_point_2m.push(50); }
  openmeteo.adoptFeels(p, {
    hourly: { time, dew_point_2m },
    current: { apparent_temperature: 41.5 }   // no dew point/wind for "now"
  });
  assert.equal(p.feelsTrend[5], feelsLikeFromDewF(59, 50, 10));
  assert.equal(p.currentFeels, 41.5, 'Steadman not computable for now → the API value');
});

test('adoptFeels under the default formula ignores the dew point entirely', () => {
  const p = new OpenMeteoProvider();
  p.startTime = BASE;
  p.tempTrend = new Array(24).fill(59);
  p.windTrend = new Array(24).fill(10);
  p.currentTemp = 59;
  const time = [], dew_point_2m = [];
  for (let i = 0; i < 26; i += 1) { time.push(BASE + i * 3600); dew_point_2m.push(50); }
  openmeteo.adoptFeels(p, { hourly: { time, dew_point_2m },
    current: { dew_point_2m: 50, wind_speed_10m: 10 } });
  assert.deepEqual(p.feelsTrend, [], 'a dew point alone never turns the line on under provider');
  assert.equal(p.currentFeels, null);
});

// A window past 24 (windowHours(options)): 48 here, under two days; emery's long span (68)
// follows these.
/**
 * A synthetic `count`-bucket main response (forecast_days=4 is 96), cloud and pressure included.
 * @param {number} count Hourly buckets.
 * @returns {Object} A response shaped like api.open-meteo.com/v1/forecast.
 */
function longResponse(count) {
  const r = { current: { temperature_2m: 71.5 }, hourly: { time: [], temperature_2m: [],
    precipitation_probability: [], precipitation: [], windspeed_10m: [], windgusts_10m: [],
    pressure_msl: [], cloud_cover: [] } };
  for (let i = 0; i < count; i += 1) {
    r.hourly.time.push(BASE + i * 3600);
    r.hourly.temperature_2m.push(50 + i);
    r.hourly.precipitation_probability.push(i % 100);
    r.hourly.precipitation.push(i);
    r.hourly.windspeed_10m.push(i);
    r.hourly.windgusts_10m.push(i + 5);
    r.hourly.pressure_msl.push(1000 + i);
    r.hourly.cloud_cover.push(i % 100);
  }
  return r;
}

test('48 h: mapResponse maps 48 hours of every graph series from any anchor; wind keeps PEAK_HOURS', () => {
  [0, 12, 23].forEach((anchor) => {
    const out = mapResponse(longResponse(96), BASE + anchor * 3600 + 600, 48);
    ['tempTrend', 'precipTrend', 'rainTrend', 'gustTrend', 'pressureTrend', 'cloudTrend'].forEach((k) =>
      assert.equal(out[k].length, 48, k + ' at anchor ' + anchor));
    assert.equal(out.windTrend.length, PEAK_HOURS, 'wind at anchor ' + anchor);
    assert.equal(out.tempTrend[47], 50 + anchor + 47);
    assert.equal(out.rainTrend[47], anchor + 48, 'the last slot reads the bucket after the window');
  });
  // The default stays the base 24.
  assert.equal(mapResponse(longResponse(96), BASE + 600).tempTrend.length, 24);
  assert.equal(mapResponse(longResponse(96), BASE + 600, 24).tempTrend.length, 24);
});

test('48 h: a response short of 48 hours maps what it holds; under 24 still fails', () => {
  const out = mapResponse(longResponse(60), BASE + 23 * 3600, 48);
  assert.equal(out.tempTrend.length, 37, 'buckets 23..59');
  assert.equal(out.rainTrend.length, 37, 'the last slot degrades to the fill');
  assert.equal(out.rainTrend[36], 0);
  assert.equal(mapResponse(longResponse(40), BASE + 23 * 3600, 48), null, '17 hours left');
});

test('48 h: the main call asks for four GMT days; the aux and UV calls three, four with a day max', () => {
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41), /&forecast_days=3(&|$)/);
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 24), /&forecast_days=3(&|$)/);
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 48), /&forecast_days=4(&|$)/);
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 26), /&forecast_days=4(&|$)/, 'any window past 24');
  [openmeteo.buildGustUrl, openmeteo.buildUvUrl].forEach((build) => {
    assert.match(build(52.52, 13.41, false), /&forecast_days=2(&|$)/);
    assert.match(build(52.52, 13.41, false, 24), /&forecast_days=2(&|$)/);
    assert.match(build(52.52, 13.41, false, 48), /&forecast_days=3(&|$)/);
    assert.match(build(52.52, 13.41, true, 48), /&forecast_days=4(&|$)/);
    assert.match(build(52.52, 13.41, true), /&forecast_days=4(&|$)/);
  });
});

test('48 h: three GMT days hold every aux and UV read of a 48 h window from the latest anchor', () => {
  // The latest anchor is 23:00 GMT on day 0: the gust and UV read one bucket ahead, so the
  // 48th slot reads bucket 23 + 48 = 71, the last of 72.
  const aux = auxResponse(72);
  const start = BASE + 23 * 3600;
  const gusts = openmeteo.mapGusts(aux, start);
  assert.ok(gusts.slice(0, 48).every((v) => v !== null), 'every gust slot of the 48 is sourced');
  ['mapFeels', 'mapDew', 'mapWindDirection'].forEach((fn) => {
    const out = openmeteo[fn](aux, start, 48);
    assert.equal(out.length, 48, fn);
    assert.ok(out.every((v) => v !== null), fn + ' is sourced to its end');
  });
  assert.equal(openmeteo.mapFeels(aux, start).length, 24, 'the default window stays 24');
});

test('long span: mapResponse maps 68 hours of every graph series, wind included (reachHours)', () => {
  [0, 12, 23].forEach((anchor) => {
    const out = mapResponse(longResponse(96), BASE + anchor * 3600 + 600, 68);
    ['tempTrend', 'precipTrend', 'rainTrend', 'gustTrend', 'pressureTrend', 'cloudTrend', 'windTrend']
      .forEach((k) => assert.equal(out[k].length, 68, k + ' at anchor ' + anchor));
    assert.equal(out.tempTrend[67], 50 + anchor + 67);
    assert.equal(out.windTrend[67], anchor + 67);
    assert.equal(out.rainTrend[67], anchor + 68, 'the last slot reads the bucket after the window');
  });
  assert.equal(mapResponse(longResponse(96), BASE + 600, 24).windTrend.length, PEAK_HOURS,
    'the 24 h window\'s wind keeps PEAK_HOURS');
});

test('long span: the main, aux and UV calls ask four GMT days; 48 and 24 keep theirs', () => {
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 68), /&forecast_days=4(&|$)/);
  [openmeteo.buildGustUrl, openmeteo.buildUvUrl].forEach((build) => {
    // auxDays: (false, 68) = 4, (false, 48) = 3, (false, 26) = 3, (false, 24) = 2, (true, 24) = 4.
    assert.match(build(52.52, 13.41, false, 68), /&forecast_days=4(&|$)/);
    assert.match(build(52.52, 13.41, true, 68), /&forecast_days=4(&|$)/);
    assert.match(build(52.52, 13.41, false, 48), /&forecast_days=3(&|$)/);
    assert.match(build(52.52, 13.41, false, 26), /&forecast_days=3(&|$)/, 'emery\'s 24 h with no left axis');
    assert.match(build(52.52, 13.41, false, 24), /&forecast_days=2(&|$)/);
    assert.match(build(52.52, 13.41, true, 24), /&forecast_days=4(&|$)/);
  });
});

test('long span: mapGusts and mapUv read 68 aligned values from the latest anchor (four GMT days)', () => {
  // The latest anchor is 23:00 GMT on day 0: one bucket ahead, the 68th slot reads bucket
  // 23 + 68 = 91, inside four days' 96.
  const start = BASE + 23 * 3600;
  const aux = auxResponse(96);
  const gusts = openmeteo.mapGusts(aux, start, 68);
  assert.equal(gusts.length, 68);
  assert.ok(gusts.every((v) => v !== null), 'every gust slot is sourced');
  assert.equal(gusts[67], 23 + 68 + 5, 'slot 67 reads bucket 91');
  const time = Array.from({ length: 96 }, (_, i) => BASE + i * 3600);
  const uv = openmeteo.mapUv({ hourly: { time, uv_index: time.map((_, i) => i) } }, start, 68);
  assert.equal(uv.length, 68);
  assert.equal(uv[67], 91);
  // The default and 24 h reads keep PEAK_HOURS.
  assert.equal(openmeteo.mapGusts(aux, start).length, PEAK_HOURS);
  assert.equal(openmeteo.mapGusts(aux, start, 24).length, PEAK_HOURS);
  assert.equal(openmeteo.mapUv({ hourly: { time, uv_index: time } }, start, 24).length, PEAK_HOURS);
});

test('48 h: adoptFeels and adoptDewAndDirection fill the provider\'s 48 h window', () => {
  const p = new OpenMeteoProvider();
  p.options = fetchOptions.defaults({ forecastHours: 48 });
  p.startTime = BASE;
  p.tempTrend = new Array(48).fill(50);
  p.windTrend = new Array(49).fill(10);
  openmeteo.adoptFeels(p, auxResponse(72));
  openmeteo.adoptDewAndDirection(p, auxResponse(72));
  assert.equal(p.feelsTrend.length, 48);
  assert.equal(p.dewTrend.length, 48);
  assert.equal(p.windDirTrend.length, 48);
  // A bare provider-like object without options reads the base window.
  const bare = { startTime: BASE };
  openmeteo.adoptDewAndDirection(bare, auxResponse(72));
  assert.equal(bare.dewTrend.length, 24);
});

// --- the gap request: the readings another provider lacks -------------------------------

/**
 * A gap answer: 48 GMT hours from BASE of every field the request may name.
 * @returns {Object}
 */
function gapResponse() {
  const time = [], humidity = [], dew = [], dir = [], total = [], low = [], mid = [], high = [], pressure = [];
  for (let i = 0; i < 48; i += 1) {
    time.push(BASE + i * 3600);
    humidity.push(50 + i);
    dew.push(40 + i);
    dir.push(350 + i * 10);
    total.push(80);
    low.push(10);
    mid.push(20);
    high.push(i % 2 ? 100 : 0);
    pressure.push(1000 + i);
  }
  return { hourly: { time: time, relative_humidity_2m: humidity, dew_point_2m: dew, wind_direction_10m: dir,
    cloud_cover: total, cloud_cover_low: low, cloud_cover_mid: mid, cloud_cover_high: high, pressure_msl: pressure } };
}

test('the gap request asks only the readings named, from best_match, in °F, over the window\'s GMT days', () => {
  assert.deepEqual(hourlyFields(openmeteo.buildReadingsUrl(52.52, 13.41, ['dew', 'pressure'], 24)),
    ['dew_point_2m', 'pressure_msl']);
  assert.deepEqual(hourlyFields(openmeteo.buildReadingsUrl(52.52, 13.41, ['windDir', 'cloud'], 24)),
    ['wind_direction_10m', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high']);
  assert.deepEqual(hourlyFields(openmeteo.buildReadingsUrl(52.52, 13.41, ['humidity'], 24)), ['relative_humidity_2m']);
  const url = openmeteo.buildReadingsUrl(52.52, 13.41, ['dew'], 24);
  assert.equal(url.indexOf('models='), -1, 'ECMWF IFS sends no dew point or wind bearing');
  assert.match(url, /&temperature_unit=fahrenheit&timeformat=unixtime&timezone=GMT&/);
  assert.deepEqual([24, 26, 68].map((h) => /forecast_days=(\d)/.exec(openmeteo.buildReadingsUrl(1, 2, ['dew'], h))[1]),
    ['2', '3', '4']);
});

test('the fill request lands each reading on the provider by time, the cloud layers weighed', () => {
  const p = { startTime: BASE + 2 * 3600, options: fetchOptions.defaults() };
  openmeteo.adoptFill(p, gapResponse(), 24, Object.keys(openmeteo.FILL_FIELDS));
  assert.equal(p.dewTrend.length, 24);
  assert.equal(p.dewTrend[0], 42, 'hour 0 is the bucket of the provider\'s first hour');
  assert.equal(p.windDirTrend[0], 10, '370° is 10°');
  assert.equal(p.pressureTrend[23], 1025);
  assert.equal(Math.round(p.cloudTrend[0]), 28, 'no high cloud: 1 - 0.9 * 0.8');
  assert.equal(Math.round(p.cloudTrend[1]), 64, 'thin high cloud at half weight: 1 - 0.9 * 0.8 * 0.5');
  assert.equal(p.currentCloud, 80, 'the cover now: the first hour\'s total, unweighted');
  assert.equal(p.currentHumidity, 52, 'the humidity now: the first hour\'s, a value of the moment alone');
  const dry = gapResponse();
  dry.hourly.relative_humidity_2m[2] = null;
  const r = { startTime: BASE + 2 * 3600, currentHumidity: null, options: fetchOptions.defaults() };
  openmeteo.adoptFill(r, dry, 24, ['humidity']);
  assert.equal(r.currentHumidity, null, 'a first hour without it: none, whatever the hours after hold');
  const gap = gapResponse();
  gap.hourly.cloud_cover[2] = null;
  const q = { startTime: BASE + 2 * 3600, currentCloud: 55, options: fetchOptions.defaults() };
  openmeteo.adoptFill(q, gap, 24, ['cloud']);
  assert.equal(q.cloudTrend.length, 24, 'the hours hold the rest');
  assert.equal(q.currentCloud, null, 'a first hour without a total: no cover now');
});

test('a reading the answer has no hour of keeps what the provider had', () => {
  // Hours off the GMT grid (a provider's local hours on the half hour) find no bucket.
  const p = { startTime: BASE + 1800, dewTrend: [], cloudTrend: [], pressureTrend: [], windDirTrend: [],
    currentCloud: null, currentHumidity: null };
  openmeteo.adoptFill(p, gapResponse(), 24, Object.keys(openmeteo.FILL_FIELDS));
  assert.deepEqual([p.dewTrend, p.cloudTrend, p.pressureTrend, p.windDirTrend], [[], [], [], []]);
  assert.deepEqual([p.currentCloud, p.currentHumidity], [null, null]);
  const partial = { startTime: BASE, dewTrend: [] };
  openmeteo.adoptFill(partial, { hourly: { time: [BASE], dew_point_2m: [null] } }, 24, ['dew']);
  assert.deepEqual(partial.dewTrend, [], 'a window of nulls is no reading');
});

// ---- Weather models (open-meteo-models.js) --------------------------------
test('buildForecastUrl asks the weather model it is given, the default for none or an unknown one', () => {
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 24, 'chmi_aladin_seamless'),
    /&models=chmi_aladin_seamless(&|$)/);
  assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 68, 'ukmo_seamless'), /&models=ukmo_seamless&forecast_days=4$/);
  ['', 'ncep_hrrr_conus', 'constructor', undefined].forEach((model) => {
    assert.match(openmeteo.buildForecastUrl(52.52, 13.41, 24, model), /&models=ecmwf_ifs025(&|$)/, String(model));
  });
  assert.deepEqual(hourlyFields(openmeteo.buildForecastUrl(1, 2, 24, 'jma_seamless')),
    hourlyFields(openmeteo.buildForecastUrl(1, 2, 24)), 'every model is asked for the same fields');
});

test('buildChanceUrl asks ECMWF for its chance alone, over the main request\'s GMT days', () => {
  const url = openmeteo.buildChanceUrl(52.52, 13.41, 24);
  assert.deepEqual(hourlyFields(url), ['precipitation_probability']);
  assert.match(url, /&models=ecmwf_ifs025(&|$)/);
  assert.match(url, /&timeformat=unixtime&timezone=GMT/);
  assert.match(url, /&forecast_days=3$/);
  assert.match(openmeteo.buildChanceUrl(52.52, 13.41, 68), /&forecast_days=4$/);
});

test('a model whose chance is not its own brings no precipitation amount; the chance stays', () => {
  const nowEpoch = BASE + 11 * 3600 + 600;
  const { IDS, bringsAmount, asksChance } = openMeteoModels;
  IDS.filter((id) => !bringsAmount(id) && !asksChance(id)).forEach((model) => {
    const out = mapResponse(ensembleResponse(), nowEpoch, 24, { model: model });
    assert.deepEqual(out.rainTrend, [], model + ': no amount');
    assert.equal(out.precipTrend.length, 24, model + ': a chance');
    assert.equal(out.tempTrend.length, 24);
  });
  IDS.filter(bringsAmount).forEach((model) => {
    assert.deepEqual(mapResponse(ensembleResponse(), nowEpoch, 24, { model: model }).rainTrend.slice(0, 5),
      [0, 1, 1, 1, 0], model + ': its own amount');
  });
});

test('an hourly chance is read one bucket ahead, like the rain; the default\'s by 3-hour block', () => {
  const json = sampleResponse();
  const nowEpoch = BASE + 18 * 3600 + 600;
  assert.deepEqual(mapResponse(json, nowEpoch, 24, { model: 'meteoswiss_icon_seamless' }).precipTrend.slice(0, 4),
    [0.19, 0.2, 0.21, 0.22], 'MeteoSwiss ICON: its hourly ensemble');
  assert.deepEqual(mapResponse(json, nowEpoch, 24, { model: 'ukmo_seamless' }).precipTrend.slice(0, 4),
    [0.19, 0.2, 0.21, 0.22], 'Met Office UKV: its hourly ensemble');
  assert.deepEqual(mapResponse(json, nowEpoch, 24, { model: 'ecmwf_ifs025' }).precipTrend.slice(0, 4),
    [0.21, 0.21, 0.21, 0.24], 'ECMWF IFS: the 18:00-21:00 block, then the next');
});

/**
 * The answer of ECMWF's chance request: its own hours, 72 of them, the chance at bucket i being i %.
 * @param {number} [shift] Buckets its hours start after the main answer's.
 * @returns {Object}
 */
function chanceResponse(shift) {
  const time = [];
  const precipitation_probability = [];
  for (let i = 0; i < 72; i += 1) {
    time.push(BASE + ((shift || 0) + i) * 3600);
    precipitation_probability.push(i);
  }
  return { hourly: { time: time, precipitation_probability: precipitation_probability } };
}

test('an hour Open-Meteo sends no chance for is null, not 0: the slot prints --, the graph draws 0', () => {
  const nowEpoch = BASE + 18 * 3600 + 600;
  const json = sampleResponse();
  json.hourly.precipitation_probability[19] = null; // slot 0's hour, 18:00-19:00
  assert.deepEqual(mapResponse(json, nowEpoch, 24, { model: 'ukmo_seamless' }).precipTrend.slice(0, 3),
    [null, 0.2, 0.21], 'an hourly chance');
  json.hourly.precipitation_probability[21] = null; // the 18:00-21:00 block's boundary too
  assert.deepEqual(mapResponse(json, nowEpoch).precipTrend.slice(0, 4), [null, 0.2, null, 0.24],
    'ECMWF IFS: a block without its boundary keeps the hour ahead, here none');
});

test('a model without a chance takes ECMWF\'s, read by its 3-hour block from the same hour on', () => {
  const json = sampleResponse();
  json.hourly.precipitation_probability = json.hourly.time.map(() => null);
  const nowEpoch = BASE + 18 * 3600 + 600;
  openMeteoModels.IDS.filter(openMeteoModels.asksChance).forEach((model) => {
    const out = mapResponse(json, nowEpoch, 24, { model: model, chance: chanceResponse() });
    assert.deepEqual(out.precipTrend.slice(0, 4), [0.21, 0.21, 0.21, 0.24], model);
    assert.deepEqual(out.rainTrend, [], model + ': no amount beside a chance from another model');
    assert.equal(mapResponse(json, nowEpoch, 24, { model: model }), null, model + ': without it, no forecast');
  });
  // Its hours line up by time: an answer that starts two hours later reads the same hours.
  const shifted = mapResponse(json, nowEpoch, 24, { model: 'jma_seamless', chance: chanceResponse(2) });
  assert.deepEqual(shifted.precipTrend.slice(0, 4), [0.19, 0.19, 0.19, 0.22]);
  assert.equal(mapResponse(json, nowEpoch, 24, { model: 'jma_seamless', chance: chanceResponse(19) }), null,
    'an answer without the window\'s first hour holds no chance for it');
  assert.equal(mapResponse(sampleResponse(), nowEpoch, 24, { model: 'jma_seamless', chance: { hourly: {} } }), null);
});

test('the window ends at the first hour without a temperature; short of a day, no forecast', () => {
  const nowEpoch = BASE + 2 * 3600;
  const json = sampleResponse();
  json.hourly.temperature_2m = json.hourly.temperature_2m.map((t, i) => (i < 2 + 30 ? t : null));
  const out = mapResponse(json, nowEpoch, 68, { model: 'chmi_aladin_seamless' });
  assert.equal(out.tempTrend.length, 30, 'past the model\'s own hours, none of 0 °F');
  assert.equal(out.precipTrend.length, 30);
  assert.equal(out.gustTrend.length, 30);
  json.hourly.temperature_2m[2 + 23] = null;
  assert.equal(mapResponse(json, nowEpoch, 24, { model: 'chmi_aladin_seamless' }), null, '23 hours');
  assert.equal(mapResponse(json, nowEpoch), null, 'the default\'s answer too');
});

test('an answer without a chance for the window, or a number of air pressure or cloud, holds none of it', () => {
  const nowEpoch = BASE + 18 * 3600 + 600;
  const noChance = sampleResponse();
  noChance.hourly.precipitation_probability = noChance.hourly.time.map(() => null);
  assert.equal(mapResponse(noChance, nowEpoch), null, 'not 0 % all day');
  const json = sampleResponse();
  json.hourly.pressure_msl = json.hourly.time.map(() => null);
  json.hourly.cloud_cover = json.hourly.time.map(() => null);
  const out = mapResponse(json, nowEpoch);
  assert.deepEqual(out.pressureTrend, [], 'the pressure line off');
  assert.deepEqual(out.cloudTrend, [], 'the cloud line off, not a clear sky');
  json.hourly.pressure_msl[30] = 1012;
  json.hourly.cloud_cover[30] = 80;
  const one = mapResponse(json, nowEpoch);
  assert.equal(one.pressureTrend.length, 24, 'one hour with a number keeps the series');
  assert.equal(one.cloudTrend.length, 24);
});
