// test/weather/domain/forecast-snapshot.test.js — when a provider's last answer serves a
// fetch: the same provider and request, a place close enough, while its kind serves it (a
// forecast: the rest of its refresh slot within the hour it was kept in, as it was kept; a UV
// fill: UV_REUSE_MS, re-anchored to the forecast it fills unless that leaves it short); and
// what is kept.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const snap = require('../../../src/pkjs/weather/domain/forecast-snapshot.js');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
const providerReadings = require('../../../src/pkjs/weather/domain/provider-readings.js');
const forecastModel = require('../../../src/pkjs/weather/domain/forecast-model.js');
const { fingerprint } = require('../../../src/pkjs/weather/domain/keys/key-fingerprint.js');

const HOUR = 3600;
const MIN_MS = 60 * 1000;
const QUARTER = 15 * MIN_MS;
const T0 = Date.UTC(2026, 5, 20, 8, 0, 0);   // on a slot and an hour boundary
const START = T0 / 1000;
const PLACE = { lat: 52.5214, lon: 13.4049 };

/**
 * @param {number} n Hours.
 * @param {number} from The first hour's value; each hour after adds 1.
 * @returns {number[]}
 */
function series(n, from) { return Array.from({ length: n }, (_, i) => from + i); }

/**
 * A provider as a fetch leaves it: options, a key, and 24 hours from START.
 * @param {Object} [over] {id, apiKey, options: fetch-options overrides}.
 * @returns {Object} The provider.
 */
function provider(over) {
  const o = over || {};
  const p = { id: o.id || 'openweathermap', apiKey: o.apiKey === undefined ? 'secret-key' : o.apiKey,
    options: fetchOptions.defaults(Object.assign({ fetchUv: true, dayPeakCodes: [] }, o.options)) };
  forecastModel.ADOPTED_KEYS.forEach((key) => { p[key] = null; });
  Object.assign(p, { startTime: START, currentTemp: 61, currentCondition: 'partly',
    tempTrend: series(24, 50), precipTrend: series(24, 0.1), rainTrend: series(24, 0), windTrend: series(49, 10),
    gustTrend: series(49, 20), pressureTrend: [], cloudTrend: series(24, 40), dewTrend: [], windDirTrend: [],
    feelsTrend: [], uvTrend: series(49, 1) });
  return p;
}

// The readings a readings fill asks for in these tests.
const GAPS = ['dew', 'cloud'];

/**
 * The plan step of a kind, for `p`: its own forecast, or Open-Meteo's fill.
 * @param {Object} p provider().
 * @param {string} kind 'forecast', 'uv' or 'readings'.
 * @returns {Object}
 */
function stepFor(p, kind) {
  if (kind === 'forecast') { return { provider: p.id, ask: 'forecast' }; }
  return kind === 'uv' ? { provider: 'openmeteo', ask: 'uv' } : { provider: 'openmeteo', ask: 'readings', readings: GAPS };
}

/**
 * The query of a fetch of `p` at a place.
 * @param {Object} p provider().
 * @param {string} [kind] 'forecast' (default), 'uv' or 'readings'.
 * @param {Object} [place] {lat, lon}; PLACE by default.
 * @returns {?Object}
 */
function queryFor(p, kind, place) {
  const at = place || PLACE;
  return snap.queryOf(stepFor(p, kind || 'forecast'), p, at.lat, at.lon);
}

/**
 * The snapshot of `p`, kept at `at`.
 * @returns {Object}
 */
function kept(p, at, kind) { return snap.snapshotOf(queryFor(p, kind), p, at); }

/**
 * The fields a fetch of `p` at `now` takes from `entries`, or null.
 * @returns {?Object}
 */
function reused(entries, p, now, opts) {
  const o = opts || {};
  return snap.reuse(entries, queryFor(p, o.kind, o.place), now, o.refreshMs === undefined ? QUARTER : o.refreshMs,
    o.anchor || p);
}

test('a query keeps the place to three decimals, and what the answer depends on, the key only as a fingerprint', () => {
  const q = snap.queryOf({ provider: 'openweathermap', ask: 'forecast' }, provider(), '52.52491', 13.40512);
  assert.deepEqual(q.place, { lat: 52.525, lon: 13.405 });
  assert.deepEqual(q.request, { hours: 24, peaks: [], uv: true, feels: true, formula: 'provider',
    key: fingerprint('secret-key') });
  assert.equal(JSON.stringify(q).indexOf('secret-key'), -1, 'the key itself is never kept');
  assert.deepEqual(snap.queryOf({ provider: 'openmeteo', ask: 'uv' },
    provider({ options: { dayPeakCodes: ['uv', 'wind', 'aqi'] } }), 1, 2).request,
    { hours: 24, peaks: ['uv'] }, 'a UV fill depends on its hours and the UV day max alone');
  assert.deepEqual(snap.queryOf({ provider: 'dwd', ask: 'forecast' },
    provider({ options: { dayPeakCodes: ['gust', 'aqi', 'uv'] } }), 1, 2).request.peaks,
    ['uv', 'gust'], 'the day maxima of the series a forecast keeps, air quality not among them');
  assert.deepEqual(snap.queryOf({ provider: 'openmeteo', ask: 'readings', readings: ['dew', 'pressure'] },
    provider({ options: { forecastHours: 68, dayPeakCodes: ['uv'] } }), 1, 2).request,
    { hours: 68, readings: ['dew', 'pressure'] }, 'a readings fill depends on its hours and its readings alone');
  ['', null, true, 'north'].forEach((lat) => {
    assert.equal(snap.queryOf({ provider: 'dwd', ask: 'forecast' }, provider(), lat, 13.4), null,
      'no place: ' + JSON.stringify(lat));
  });
});

test('every fetch option either changes the request or is one no answer depends on', () => {
  // Each provider's forecast: an option outside ANSWER_NEUTRAL changes every provider's request,
  // or only the requests of those whose own answer depends on it (provider-readings.js
  // answerOptions: Open-Meteo's weather model).
  const changed = { fetchUv: false, fetchAqi: true, fetchPollen: true, pollenSource: 'dwd', fetchFeels: false,
    feelsFormula: 'steadman',
    dayPeakCodes: ['wind'], windUnits: 'mph', aqiScale: 'us', aqiSource: 'openmeteo', aqicnToken: 'x', forecastHours: 68,
    drawn: ['cloud'], sources: { choices: { wind: 'dwd' }, keyed: ['yandex'] }, openMeteoModel: 'chmi_aladin_seamless',
    days: true };
  assert.deepEqual(Object.keys(changed).sort(), Object.keys(fetchOptions.defaults()).sort(),
    'every option has a changed value here');
  const ids = Object.keys(providerReadings.PROVIDERS);
  const own = (id) => Object.values(providerReadings.answerOptions(id));
  const someones = [].concat(...ids.map(own));
  assert.deepEqual(someones, ['openMeteoModel']);
  ids.forEach((id) => {
    const base = provider({ id: id, apiKey: '' });
    Object.keys(changed).forEach((key) => {
      const over = {};
      over[key] = changed[key];
      const same = JSON.stringify(queryFor(base).request)
        === JSON.stringify(queryFor(provider({ id: id, apiKey: '', options: over })).request);
      const neutral = snap.ANSWER_NEUTRAL.indexOf(key) !== -1 || (someones.indexOf(key) !== -1 && own(id).indexOf(key) === -1);
      assert.equal(same, neutral, id + ': ' + key);
    });
  });
});

test('the weather model is in Open-Meteo\'s forecast request alone', () => {
  const aladin = { openMeteoModel: 'chmi_aladin_seamless' };
  const now = T0 + MIN_MS;
  const om = provider({ id: 'openmeteo', apiKey: '' });
  assert.equal(queryFor(om).request.model, 'ecmwf_ifs025');
  assert.equal(reused([kept(om, T0)], provider({ id: 'openmeteo', apiKey: '', options: aladin }), now), null,
    'another model asks again');
  const dwd = provider({ id: 'dwd', apiKey: '' });
  assert.equal(Object.prototype.hasOwnProperty.call(queryFor(dwd).request, 'model'), false,
    'no other provider answers with an Open-Meteo model');
  assert.ok(reused([kept(dwd, T0)], provider({ id: 'dwd', apiKey: '', options: aladin }), now),
    'so DWD\'s forecast is reused across a model change');
  assert.equal(Object.prototype.hasOwnProperty.call(queryFor(om, 'uv').request, 'model'), false,
    'nor does an Open-Meteo fill, which keeps its own model');
});

test('a forecast serves the rest of its refresh slot, within the hour it was kept in', () => {
  const p = provider();
  const entries = [kept(p, T0 + 2 * MIN_MS)];
  assert.ok(reused(entries, p, T0 + 2 * MIN_MS), 'at once');
  assert.ok(reused(entries, p, T0 + QUARTER - 1), 'until the slot ends');
  assert.equal(reused(entries, p, T0 + QUARTER), null, 'the next slot asks again');
  assert.equal(reused(entries, p, T0 + MIN_MS), null, 'a clock that went back asks again');
  assert.ok(reused(entries, p, T0 + 20 * MIN_MS, { refreshMs: 30 * MIN_MS }), 'the slot of the interval now');
  const twoHours = { refreshMs: 2 * HOUR * 1000 };
  assert.ok(reused(entries, p, T0 + HOUR * 1000 - 1, twoHours), 'a longer slot: the rest of the hour');
  assert.equal(reused(entries, p, T0 + HOUR * 1000, twoHours), null,
    'the next hour asks again: a new answer would start an hour on');
  [NaN, 0, -1].forEach((ms) => {
    assert.equal(reused(entries, p, T0 + 3 * MIN_MS, { refreshMs: ms }), null, 'no interval, no reuse: ' + ms);
  });
});

test('another provider, kind, key, span, day max, series or formula asks again; a place nearby does not', () => {
  const p = provider();
  const entries = [kept(p, T0)];
  const now = T0 + MIN_MS;
  assert.equal(reused(entries, provider({ id: 'tomorrowio' }), now), null, 'provider');
  assert.equal(reused(entries, p, now, { kind: 'uv' }), null, 'kind');
  assert.ok(reused(entries, p, now, { place: { lat: 52.5303, lon: 13.4049 } }), 'a GPS fix 1 km off');
  assert.equal(reused(entries, p, now, { place: { lat: 52.5394, lon: 13.4049 } }), null, '2 km off is another place');
  assert.equal(reused(entries, provider({ apiKey: 'new-key' }), now), null, 'a new key is tried at once');
  assert.equal(reused(entries, provider({ options: { forecastHours: 68 } }), now), null, 'the span');
  assert.equal(reused(entries, provider({ options: { dayPeakCodes: ['gust'] } }), now), null, 'a day max');
  assert.equal(reused(entries, provider({ options: { fetchUv: false } }), now), null, 'UV');
  assert.equal(reused(entries, provider({ options: { fetchFeels: false } }), now), null, 'the feels-like');
  assert.equal(reused(entries, provider({ options: { feelsFormula: 'steadman' } }), now), null, 'the formula');
});

test('a UV fill serves UV_REUSE_MS, whatever the slot, aligned to the forecast it fills', () => {
  assert.equal(snap.UV_REUSE_MS, 3 * HOUR * 1000, 'three hours: UV forecasts change slowly');
  const p = provider({ id: 'dwd', apiKey: '' });
  const entries = [kept(p, T0, 'uv')];
  assert.ok(reused(entries, p, T0 + snap.UV_REUSE_MS, { kind: 'uv' }), 'until it ends');
  assert.equal(reused(entries, p, T0 + snap.UV_REUSE_MS + 1, { kind: 'uv' }), null, 'then it asks again');
  const later = reused(entries, p, T0 + 2 * HOUR * 1000, { kind: 'uv', refreshMs: NaN,
    anchor: Object.assign({}, p, { startTime: START + 2 * HOUR }) });
  assert.equal(later.uvTrend.length, 47);
  assert.equal(later.uvTrend[0], p.uvTrend[2], 'entry 0 is the hour the new forecast starts at');
});

test('a forecast is reused as it was kept; a UV fill drops the hours past, unless that leaves it short', () => {
  const p = provider();
  const e = kept(p, T0);
  assert.deepEqual(reused([e], p, T0 + 5 * MIN_MS), e.fields, 'as kept');
  const startingAt = (startTime, at) => kept(Object.assign(provider(), { startTime: startTime }), at);
  assert.deepEqual(reused([startingAt(START + HOUR, T0 + 5 * MIN_MS)], p, T0 + 10 * MIN_MS).startTime, START + HOUR,
    'a feed with no bucket for the hour now starts at the next one, and so would a new answer');
  assert.deepEqual(reused([startingAt(START + 1800, T0 + 40 * MIN_MS)], p, T0 + 50 * MIN_MS,
    { refreshMs: HOUR * 1000 }).startTime, START + 1800, 'buckets on the half hour (India, +5:30)');
  const uvOf = provider({ id: 'dwd', apiKey: '' });
  const shifted = reused([kept(uvOf, T0, 'uv')], uvOf, T0 + 70 * MIN_MS,
    { kind: 'uv', anchor: { startTime: START + HOUR } });
  assert.equal(shifted.uvTrend[0], uvOf.uvTrend[1], 'a fill takes the hour its new forecast starts at');
  assert.equal(shifted.uvTrend.length, 48);
  const long = kept(provider({ id: 'dwd', apiKey: '', options: { forecastHours: 68 } }), T0, 'uv');
  long.fields.uvTrend = series(68, 0);
  assert.equal(reused([long], provider({ id: 'dwd', apiKey: '', options: { forecastHours: 68 } }), T0 + HOUR * 1000,
    { kind: 'uv', anchor: { startTime: START + HOUR } }), null, 'the long span would lose its last hour');
  assert.equal(reused([long], provider({ id: 'dwd', apiKey: '', options: { forecastHours: 68 } }), T0 + HOUR * 1000,
    { kind: 'uv', anchor: { startTime: START + 1800 } }), null, 'off the hour grid');
});

test('a readings fill keeps its readings, serves as a forecast does and only for the same readings', () => {
  const p = Object.assign(provider({ id: 'yandex', apiKey: '' }), { dewTrend: series(24, 30) });
  const e = kept(p, T0 + 2 * MIN_MS, 'readings');
  assert.deepEqual(Object.keys(e.fields), ['dewTrend', 'cloudTrend'], 'the fields of its readings alone');
  assert.ok(reused([e], p, T0 + QUARTER - 1, { kind: 'readings' }), 'the rest of the slot');
  assert.equal(reused([e], p, T0 + QUARTER, { kind: 'readings' }), null, 'the next slot asks again');
  assert.equal(reused([e], p, T0 + HOUR * 1000, { kind: 'readings', refreshMs: 2 * HOUR * 1000 }), null,
    'the next hour asks again');
  const dewOnly = snap.queryOf({ provider: 'openmeteo', ask: 'readings', readings: ['dew'] }, p, PLACE.lat, PLACE.lon);
  assert.equal(snap.reuse([e], dewOnly, T0 + 3 * MIN_MS, QUARTER, p), null, 'other readings are another request');
  assert.equal(reused([e], p, T0 + 3 * MIN_MS, { kind: 'readings', anchor: Object.assign({}, p, { startTime: START + HOUR }) }),
    null, 'a forecast an hour on would leave its 24 hours short');
});

test('a days fill depends on the days\' end, its readings and the feels-like formula; it serves DAYS_REUSE_MS, kept by time', () => {
  assert.equal(snap.DAYS_REUSE_MS, 3 * HOUR * 1000, 'as long as the UV fill: the hours 4 and 5 days on change slowly');
  const END = START + 123 * HOUR;
  const step = (readings, end) => ({ provider: 'openmeteo', ask: 'days', readings: readings, end: end || END });
  const p = Object.assign(provider({ id: 'tomorrowio', options: { days: true } }),
    { daysFill: { startTime: START, tempTrend: series(123, 50) } });
  const q = snap.queryOf(step(['temperature', 'rainChance']), p, PLACE.lat, PLACE.lon);
  assert.deepEqual(q.request, { hours: 24, end: END, readings: ['temperature', 'rainChance'] });
  assert.deepEqual(snap.queryOf(step(['temperature', 'feels']), p, PLACE.lat, PLACE.lon).request,
    { hours: 24, end: END, readings: ['temperature', 'feels'], formula: 'provider' }, 'the formula with the feels-like');
  const e = snap.snapshotOf(q, p, T0);
  assert.deepEqual(Object.keys(e.fields), ['daysFill']);
  const at = (now, query, anchorStart) => snap.reuse([e], query || q, now, QUARTER,
    Object.assign({}, p, { startTime: anchorStart || START }));
  assert.deepEqual(at(T0 + snap.DAYS_REUSE_MS), e.fields, 'until it ends, whatever the slot');
  assert.equal(at(T0 + snap.DAYS_REUSE_MS + 1), null, 'then it asks again');
  assert.deepEqual(at(T0 + 2 * HOUR * 1000, q, START + 2 * HOUR).daysFill, p.daysFill,
    'two hours on, kept with its own first hour: the join reads it by time (days-fill.js)');
  assert.equal(at(T0 + MIN_MS, snap.queryOf(step(['temperature', 'rainChance'], END + 24 * HOUR), p, PLACE.lat, PLACE.lon)),
    null, 'a new local day moves the end on');
  assert.equal(at(T0 + MIN_MS, snap.queryOf(step(['temperature']), p, PLACE.lat, PLACE.lon)), null,
    'other readings are another request');
});

// 3.5.0's test builds kept the cloud cover now beside its hours, for the Cloud cover slot, which is
// no more: a fill such a build stored still restores and serves, the cover now unread.
test('a readings fill an older build kept with the cloud cover now still restores and serves', () => {
  const p = Object.assign(provider({ id: 'yandex', apiKey: '' }), { dewTrend: series(24, 30) });
  const e = kept(p, T0 + 2 * MIN_MS, 'readings');
  e.fields.currentCloud = 40;
  const restored = snap.fromStored(JSON.parse(JSON.stringify(snap.toStored({ entries: [e], drops: 0 })))).entries;
  assert.equal(restored.length, 1, 'it holds every field its readings are');
  const fields = reused(restored, p, T0 + 3 * MIN_MS, { kind: 'readings' });
  assert.deepEqual([fields.dewTrend, fields.cloudTrend], [p.dewTrend, p.cloudTrend]);
});

test('a new snapshot replaces its provider\'s and kind\'s; only those that can still serve stay, one per provider and fill at most', () => {
  const ids = ['dwd', 'openmeteo', 'metno', 'openweathermap', 'tomorrowio', 'wunderground', 'yandex'];
  const hour = 60 * MIN_MS;
  let entries = [];
  ids.forEach((id, i) => {
    entries = snap.remember(entries, kept(provider({ id: id }), T0 + i * MIN_MS), T0 + i * MIN_MS, hour);
  });
  assert.deepEqual(entries.map((e) => e.provider), ids.slice().reverse(), 'every provider\'s, newest first');
  assert.equal(snap.MAX_ENTRIES, ids.length + 3, 'and room for the three fills');
  ['spare1', 'spare2', 'spare3', 'spare4'].forEach((id, i) => {
    entries = snap.remember(entries, kept(provider({ id: id }), T0 + (7 + i) * MIN_MS), T0 + (7 + i) * MIN_MS, hour);
  });
  assert.equal(entries.length, snap.MAX_ENTRIES, 'never more');
  assert.equal(entries.some((e) => e.provider === 'dwd'), false, 'the oldest goes first');
  entries = snap.remember(entries, kept(provider({ id: 'metno' }), T0 + 11 * MIN_MS), T0 + 11 * MIN_MS, hour);
  assert.equal(entries.filter((e) => e.provider === 'metno').length, 1, 'one per provider and kind');
  const uv = snap.remember(entries, kept(provider({ id: 'dwd' }), T0 + 12 * MIN_MS, 'uv'), T0 + 12 * MIN_MS, hour);
  const next = T0 + hour + 5 * MIN_MS;
  assert.deepEqual(snap.remember(uv, kept(provider({ id: 'yandex' }), next), next, hour).map((e) => e.kind + ' ' + e.provider),
    ['forecast yandex', 'uv openmeteo'], 'in the next slot the forecasts can no longer serve; the UV fill still can');
});

test('a stored value of another version, or a snapshot that cannot be read, serves nothing', () => {
  const e = kept(provider(), T0);
  const NONE = { entries: [], drops: 0 };
  assert.deepEqual(snap.fromStored(snap.toStored({ entries: [e], drops: 2 })), { entries: [e], drops: 2 });
  assert.deepEqual(snap.fromStored(JSON.parse(JSON.stringify(snap.toStored({ entries: [e], drops: 2 })))),
    { entries: [e], drops: 2 }, 'through JSON');
  assert.deepEqual(snap.fromStored({ v: 2, entries: [e], drops: 2 }), NONE, 'another version');
  [null, 'x', {}, { v: 1 }, { v: 1, entries: 'x' }].forEach((v) => { assert.deepEqual(snap.fromStored(v), NONE); });
  assert.deepEqual(snap.fromStored({ v: 1, entries: [e] }), { entries: [e], drops: 0 }, 'never dropped');
  ['2', NaN, null].forEach((drops) => {
    assert.equal(snap.fromStored({ v: 1, entries: [], drops: drops }).drops, 0, 'a count that is no number');
  });
  const fill = kept(provider(), T0, 'readings');
  const broken = [
    Object.assign({}, fill, { request: { hours: 24, readings: 'dew' } }),
    Object.assign({}, fill, { request: { hours: 24, readings: ['dew', 'sunshine'] } }),
    Object.assign({}, fill, { fields: { dewTrend: [] } }),
    Object.assign({}, e, { kind: 'constructor' }),
    Object.assign({}, e, { at: 'soon' }),
    Object.assign({}, e, { place: { lat: '52.52', lon: 13.4 } }),
    Object.assign({}, e, { fields: Object.assign({}, e.fields) })
  ];
  delete broken[6].fields.tempTrend;
  assert.deepEqual(snap.fromStored(snap.toStored({ entries: broken.concat([e, fill]), drops: 0 })).entries, [e, fill]);
});
