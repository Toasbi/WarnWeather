// test/weather/adapter/radar/tomorrowio-radar.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

// Mock the shared XHR BEFORE requiring the module under test (it captures
// WeatherProvider.request at load time — same pattern as rainbow-radar.test.js).
// A localStorage mock for the key's answers (key-result.js reads it at call time).
var store = {};
global.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
const WeatherProvider = require('../../../../src/pkjs/weather/adapter/provider.js');
var responder;
WeatherProvider.request = function(url, type, onSuccess, onError) { responder(url, type, onSuccess, onError); };
const tomorrowioRadar = require('../../../../src/pkjs/weather/adapter/radar/tomorrowio-radar.js');

const SLOT0 = 1700000100;   // 5-min aligned (1700000100 % 300 === 0)
const SLOT = 300;
const N = 24;

function zeros() { return new Array(N).fill(0); }

/** intervals[i] at SLOT0 + i*300 with the given mm/h rates. */
function body(rates) {
  const intervals = rates.map((rate, i) => ({
    startTime: new Date((SLOT0 + i * SLOT) * 1000).toISOString(),
    values: { precipitationIntensity: rate }
  }));
  return { data: { timelines: [{ timestep: '5m', intervals }] } };
}

function fetchTuples(cb) {
  tomorrowioRadar.fetchRadarTuplesAt('KEY123', 52.5, 13.4, SLOT0, cb);
}

test('builds the 5m Timelines URL with key, location and slot-0 start', () => {
  let seenUrl, seenType;
  responder = function(url, type, onSuccess) { seenUrl = url; seenType = type; onSuccess(JSON.stringify(body([0]))); };
  fetchTuples(function() {});
  assert.equal(seenType, 'GET');
  assert.match(seenUrl, /^https:\/\/api\.tomorrow\.io\/v4\/timelines\?/);
  assert.match(seenUrl, /location=52\.5,13\.4/);
  assert.match(seenUrl, /timesteps=5m/);
  assert.match(seenUrl, /fields=precipitationIntensity/);
  assert.match(seenUrl, /apikey=KEY123/);
  assert.ok(seenUrl.indexOf('startTime=' + encodeURIComponent(new Date(SLOT0 * 1000).toISOString())) >= 0);
});

test('maps 5-min frames 1:1 (mm/h ×10) with single-point zero area and data-anchored start', () => {
  const rates = new Array(23).fill(0);
  rates[0] = 1.2; rates[1] = 1.2; rates[4] = 0.5;
  responder = (url, type, onSuccess) => onSuccess(JSON.stringify(body(rates)));
  let out;
  fetchTuples((t) => { out = t; });
  const expected = zeros();
  expected[0] = 12; expected[1] = 12; expected[4] = 5;   // slot 23 stays 0 (23 frames)
  assert.deepEqual(out.RAIN_RADAR_TREND_UINT8, expected);
  assert.deepEqual(out.RAIN_RADAR_TREND_AREA_UINT8, zeros());
  assert.equal(out.RAIN_RADAR_START, SLOT0);
});

test('saturates at 255 (25.5 mm/h and up)', () => {
  const rates = new Array(24).fill(0);
  rates[0] = 99;
  responder = (url, type, onSuccess) => onSuccess(JSON.stringify(body(rates)));
  let out;
  fetchTuples((t) => { out = t; });
  assert.equal(out.RAIN_RADAR_TREND_UINT8[0], 255);
});

const CLEAR = { RAIN_RADAR_TREND_UINT8: [], RAIN_RADAR_TREND_AREA_UINT8: [], RAIN_RADAR_START: 0 };

test('transient failures (parse, 5xx, network, empty intervals) soft-fail with null', () => {
  let out;
  responder = (url, type, onSuccess) => onSuccess('not json');
  out = 'unset'; fetchTuples((t) => { out = t; });
  assert.equal(out, null, 'parse error');

  ['status_500', 'status_503', 'network_error', 'timeout'].forEach((code) => {
    responder = (url, type, onSuccess, onError) => onError({ code: code, detail: 'http_status' });
    out = 'unset'; fetchTuples((t) => { out = t; });
    assert.equal(out, null, code);
  });

  responder = (url, type, onSuccess) => onSuccess(JSON.stringify({ data: { timelines: [{ intervals: [] }] } }));
  out = 'unset'; fetchTuples((t) => { out = t; });
  assert.equal(out, null, 'empty intervals');
});

// A null leaves the radar keys out of the send, and the watch then rolls its last
// window forward with a zero-filled tail at every fetch boundary — ending in a
// confident "No rain ahead" nothing ever reported. A failure that can never heal
// on its own must take the radar OFF the watch instead.
test('missing key clears the watch radar, with no request', () => {
  let requested = false;
  responder = () => { requested = true; };
  let out = 'unset';
  tomorrowioRadar.fetchRadarTuplesAt('', 52.5, 13.4, SLOT0, (t) => { out = t; });
  assert.deepEqual(out, CLEAR);
  assert.equal(requested, false);
});

test('a 429 (rate limit or quota) is the limit notice, not a clear or null', () => {
  responder = (url, type, onSuccess, onError) => onError({ code: 'status_429', detail: 'http_status' });
  let out = 'unset';
  fetchTuples((t) => { out = t; });
  assert.deepEqual(out, { RAIN_RADAR_LIMITED: 'Radar limit reached' });
});

test('a 401/403 key rejection clears the watch radar', () => {
  ['status_401', 'status_403'].forEach((code) => {
    responder = (url, type, onSuccess, onError) => onError({ code: code, detail: 'http_status' });
    let out = 'unset';
    fetchTuples((t) => { out = t; });
    assert.deepEqual(out, CLEAR, code);
  });
});

test('the radar records its answers to the key (fingerprint only) under the id the weather provider shares', () => {
  const { fingerprint } = require('../../../../src/pkjs/weather/domain/keys/key-fingerprint.js');
  const KEYS = require('../../../../src/pkjs/settings/domain/storage-keys.js');
  // Without the time each answer came (key-result.test.js tests it).
  const verdict = () => { const v = JSON.parse(store[KEYS.KEY_RESULTS_KEY]).tomorrowio; delete v.at; return v; };
  const expect = (status) => ({ keyHash: fingerprint('KEY123'), status });
  for (const k in store) { delete store[k]; }
  responder = (url, type, onSuccess) => onSuccess(JSON.stringify(body([0])));
  fetchTuples(() => {});
  assert.deepEqual(verdict(), expect(200), 'served');
  [401, 403, 429].forEach((status) => {
    responder = (url, type, onSuccess, onError) => onError({ code: 'status_' + status, detail: 'http_status' });
    fetchTuples(() => {});
    assert.deepEqual(verdict(), expect(status), String(status));
  });
  [{ code: 'status_503' }, { code: 'timeout' }, { code: 'network_error' }].forEach((err) => {
    responder = (url, type, onSuccess, onError) => onError(err);
    fetchTuples(() => {});
    assert.deepEqual(verdict(), expect(429), err.code + ' says nothing about the key: the last verdict stands');
  });
  assert.equal(store[KEYS.KEY_RESULTS_KEY].indexOf('KEY123'), -1, 'never the key itself');
});
