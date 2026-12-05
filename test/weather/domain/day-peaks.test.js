// test/weather/domain/day-peaks.test.js — the UV forecast of today's hours already begun,
// kept across fetches so the UV slot's day max can hold today's peak while it
// runs (a peak of 5 from 13:00 to 15:00 shows until the reading drops below it)
// and give way to tomorrow's once it is behind us. Times are LOCAL clock times so
// the day edges land the same in any host time zone.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const store = {};
let writes = 0;
global.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => { writes += 1; store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};

const KEYS = require('../../../src/pkjs/settings/domain/storage-keys.js');
const record = require('../../../src/pkjs/weather/domain/day-peaks.js');
const recordStore = require('../../../src/pkjs/weather/adapter/day-peaks-store.js');
const WeatherProvider = require('../../../src/pkjs/weather/adapter/provider.js');
const outbox = require('../../../src/pkjs/wire/adapter/outbox.js');
const providerReadings = require('../../../src/pkjs/weather/domain/provider-readings.js');
const { testPorts } = require('../../helpers/source-ports.js');
// The UV slot's reader, in the (trend, peaks, mode) shape these tests grew up on.
const uvShown = (trend, peaks, mode) => require('../../../src/pkjs/wire/domain/wire-units.js')
  .dayMaxShown('uv', { UV_TREND_UINT8: trend, UV_DAY_PEAKS: peaks }, { uvSlotDisplay: mode });

const at = (day, hour) => new Date(2026, 6, day, hour, 0, 0).getTime() / 1000;
const SRC = { id: 'openmeteo', lat: 52.52, lon: 13.4 };

test.beforeEach(() => { Object.keys(store).forEach((k) => { delete store[k]; }); writes = 0; });

test('merge keeps a fetch\'s series from entry 0, in UV tenths', () => {
  const r = record.merge(null, SRC, [1.24, null, 3], at(15, 9), at(15, 9) + 600);
  assert.deepEqual(r, { id: 'openmeteo', lat: 52.52, lon: 13.4, t: at(15, 9), v: [12, null, 30] });
});

test('merge puts today\'s earlier hours from the stored record in front, and only those', () => {
  // Stored at 22:00 yesterday: 22:00 yesterday .. 04:00 today.
  const old = record.merge(null, SRC, [9, 8, 1, 2, 3, 4, 5], at(14, 22));
  const r = record.merge(old, SRC, [7, 7], at(15, 3), at(15, 3) + 60);
  assert.equal(r.t, at(15, 0), 'yesterday\'s 22:00 and 23:00 are dropped at midnight');
  assert.deepEqual(r.v, [10, 20, 30, 70, 70], '00:00-02:00 from the record, 03:00 on from this fetch');
});

test('merge starts afresh for another provider, another place, a gap, or another hour grid', () => {
  const old = record.merge(null, SRC, [1, 2, 3, 4, 5, 6], at(15, 6));
  const fresh = (source, start) => record.merge(old, source, [9], start).v;
  assert.deepEqual(fresh(SRC, at(15, 10)), [10, 20, 30, 40, 90], 'same source: kept');
  assert.deepEqual(fresh(Object.assign({}, SRC, { id: 'dwd' }), at(15, 10)), [90], 'another provider');
  assert.deepEqual(fresh(Object.assign({}, SRC, { lat: 53.6 }), at(15, 10)), [90], 'moved 120 km north');
  assert.deepEqual(fresh(Object.assign({}, SRC, { lat: 52.7, lon: 13.6 }), at(15, 10)).length, 5,
    'a 25 km commute is the same place: UV is regional');
  assert.deepEqual(fresh(SRC, at(15, 14)), [90], 'the record ends at 12:00, before 13:00: a gap');
  assert.deepEqual(fresh(SRC, at(15, 10) + 1800), [90], 'a half-hour grid is another source\'s');
  assert.deepEqual(record.merge({ junk: true }, SRC, [9], at(15, 10)).v, [90], 'garbage: ignored');
});

test('a record keeps the place it began at: a trip in steps shorter than the radius still starts a new one', () => {
  // UV's radius is 0.5°: fetches 0.3° apart, each a short move from the last one.
  const old = record.merge(null, SRC, [1, 2, 3, 4, 5, 6], at(15, 6));
  const north = (deg) => Object.assign({}, SRC, { lat: SRC.lat + deg });
  const first = record.merge(old, north(0.3), [9], at(15, 7));
  assert.deepEqual(first.v, [10, 90], '0.3° on: the same place');
  assert.deepEqual([first.lat, first.lon], [SRC.lat, SRC.lon], 'the record keeps the place it began at');
  const second = record.merge(first, north(0.6), [8], at(15, 8));
  assert.deepEqual(second.v, [80], '0.6° from where it began, though 0.3° from the last fetch: a new record');
  assert.deepEqual([second.lat, second.lon], [SRC.lat + 0.6, SRC.lon], 'which begins here');
  // The day-max records of wind, gusts and air quality run on the same rule at their 0.1°.
  const WIND = Object.assign({ degrees: 0.1, scale: 1 }, SRC, { id: 'wind' });
  const east = (deg) => Object.assign({}, WIND, { lon: SRC.lon + deg });
  const windOld = record.merge(null, WIND, [10, 12, 14], at(15, 6));
  const windFirst = record.merge(windOld, east(0.06), [20], at(15, 7));
  assert.deepEqual(windFirst.v, [10, 20], '0.06° on: the same place');
  assert.deepEqual(record.merge(windFirst, east(0.12), [30], at(15, 8)).v, [30],
    '0.12° from where it began: a new record');
});

test('earlierPeak: today\'s earlier hours back to the last one below the peak held', () => {
  // 00:00-04:00 = 0, 6, 4, 5, 5; the fetch at 05:00 holds the rest of the day's peak.
  const r = record.merge(record.merge(null, SRC, [0, 6, 4, 5, 5, 4], at(15, 0)), SRC, [3], at(15, 5));
  const back = (hold) => record.earlierPeak(r, SRC, at(15, 5), at(15, 5) + 60, hold);
  assert.equal(back(5), 5, 'holding 5: 04:00 and 03:00 printed 5, 02:00 dipped to 4 — the 6 before it is another peak\'s');
  assert.equal(back(4), 6, 'holding 4: no dip below 4 since 00:00, so the 01:00 6 counts — 4 is behind us');
  assert.equal(back(7), 0, 'holding 7: the hour before already dipped below it — nothing came between');
  assert.equal(back(4.45), 5, 'the peak held rounds as the slot prints it: 4.45 -> 4.5 -> 5, so like 5...');
  assert.equal(back(4.44), 6, '...and 4.44 prints 4, so like 4');
  assert.equal(back(null), null, 'no peak to hold: nothing to judge');
  assert.equal(record.earlierPeak(r, SRC, at(15, 0), at(15, 0) + 60, 5), 0, 'today\'s first hour: nothing earlier');
  assert.equal(record.earlierPeak(null, SRC, at(15, 0), at(15, 0) + 60, 5), 0, '...with or without a record');
  assert.equal(record.earlierPeak(null, SRC, at(15, 5), at(15, 5) + 60, 5), null, 'no record: unknown');
  assert.equal(record.earlierPeak(r, Object.assign({}, SRC, { id: 'dwd' }), at(15, 5), at(15, 5) + 60, 5), null,
    'another feed\'s morning says nothing');
  // First fetched at 10:00 (install day, a move): 10:00-11:00 printed 3, 3.
  const late = record.merge(null, SRC, [3, 3, 5], at(15, 10));
  assert.equal(record.earlierPeak(late, SRC, at(15, 12), at(15, 12) + 60, 5), 0,
    'holding 5 at noon: 11:00 already dipped below it, so the missing morning does not matter');
  assert.equal(record.earlierPeak(late, SRC, at(15, 12), at(15, 12) + 60, 3), null,
    'holding 3: no dip back to 10:00, and 09:00 is missing — unknown');
  const blind = record.merge(null, SRC, [null, null, 2], at(15, 0));
  assert.equal(record.earlierPeak(blind, SRC, at(15, 2), at(15, 2) + 60, 2), null, 'an unsourced hour: unknown');
});

test('load and save: an unreadable record is cleared, an unchanged one not rewritten', () => {
  store[KEYS.UV_DAY_RECORD_KEY] = '{oops';
  assert.equal(recordStore.load(KEYS.UV_DAY_RECORD_KEY), null);
  assert.equal(store[KEYS.UV_DAY_RECORD_KEY], undefined);
  const r = record.merge(null, SRC, [1], at(15, 9));
  recordStore.save(r, KEYS.UV_DAY_RECORD_KEY);
  recordStore.save(JSON.parse(JSON.stringify(r)), KEYS.UV_DAY_RECORD_KEY);
  assert.equal(writes, 1, 'the second, identical save skips the flash write');
  assert.deepEqual(recordStore.load(KEYS.UV_DAY_RECORD_KEY), r);
});

// ---------------------------------------------------------------------------
// Through a real fetch cycle: fetchWithCoordinates, with the network steps
// stubbed, stores each fetch's series and hands getPayload the earlier peak.

// The owner's day: 5 from 13:00 to 15:00; tomorrow peaks at 6.
const TODAY = [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 4, 3, 2, 1, 0, 0, 0, 0, 0];
const TOMORROW = [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 5, 6, 5, 4, 3, 2, 1, 0, 0, 0, 0, 0];
const CURVE = TODAY.concat(TOMORROW, [0, 0]);

/**
 * One fetch at `hour`:10 on the 15th (an hour past 23 is on a later day); resolves
 * with the composed payload, or null when it was abandoned before sending. A
 * provider that sends UV brings the curve itself; for one that does not (DWD), the
 * source plan's UV fill brings it. `opts.temps` is a temperature curve from
 * midnight on the 15th, °F (60 all day when absent), and `opts.currentTemp` the
 * temperature now (the curve's current hour when absent).
 */
function fetchAt(provider, hour, opts) {
  const o = opts || {};
  const realNow = Date.now;
  const realSend = outbox.sendWeather;
  const start = at(15, hour);
  let payload = null;
  Date.now = () => (start + 600) * 1000;
  outbox.sendWeather = (p, ok) => { payload = p; ok(); };
  provider.withCityName = (lat, lon, cb) => cb('Testville', 'DE');
  provider.withSunEvents = (lat, lon, cb) => cb([{ type: 'sunrise', date: new Date(0) },
    { type: 'sunset', date: new Date(1000) }]);
  const uv = (o.curve || CURVE).slice(hour, hour + 49);
  const temps = o.temps ? o.temps.slice(hour, hour + 24) : new Array(24).fill(60);
  provider.withProviderData = function (lat, lon, force, ok) {
    Object.assign(this, { numEntries: 24, startTime: start,
      currentTemp: typeof o.currentTemp === 'number' ? o.currentTemp : temps[0],
      tempTrend: temps, precipTrend: new Array(24).fill(0),
      uvTrend: providerReadings.serves(this.id, 'uv') ? uv : [] });
    ok();
  };
  const ports = testPorts({ fillUv: (p, lat, lon, done) => { p.uvTrend = uv; done(); } });
  try {
    provider.fetchWithCoordinates(o.lat || SRC.lat, SRC.lon, () => {}, (f) => {
      throw new Error('fetch failed: ' + JSON.stringify(f));
    }, false, null, null, o.abandoned ? () => false : undefined, ports);
  } finally {
    Date.now = realNow;
    outbox.sendWeather = realSend;
  }
  return payload;
}

/** The UV slot in Both mode, as the text reads: "now/peak", "»" for tomorrow. */
function both(payload) {
  const uv = uvShown(payload.UV_TREND_UINT8, payload.UV_DAY_PEAKS, 'both');
  return uv.now + '/' + (uv.nextDay ? '»' : '') + uv.peak;
}

test('the owner\'s day: 5 holds from 13:00 until the reading drops below it at 15:00', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  assert.equal(both(fetchAt(p, 0)), '0/5', '00:10: nothing earlier, the peak ahead');
  assert.equal(both(fetchAt(p, 11)), '4/5', '11:10: ahead');
  assert.equal(both(fetchAt(p, 13)), '5/5', '13:10: running — not yet tomorrow\'s');
  assert.equal(both(fetchAt(p, 14)), '5/5', '14:10: still running');
  assert.equal(both(fetchAt(p, 15)), '4/»6', '15:10: below 5 — tomorrow\'s peak takes over');
  assert.equal(both(fetchAt(p, 20)), '0/»6', '20:10');
  const stored = JSON.parse(store[KEYS.UV_DAY_RECORD_KEY]);
  assert.equal(stored.t, at(15, 0), 'the record reaches back to today\'s midnight, no further');
  assert.ok(stored.v.length <= 24 + 49, 'and forward only as far as the last series');
});

test('fetches hours apart still see the peak they skipped', () => {
  // 12:10 and then 16:10: the 13:00-15:00 hours were only ever forecast, by the
  // 12:10 fetch — the record keeps that forecast as the day's word on them.
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 0);
  assert.equal(both(fetchAt(p, 12)), '4/5');
  assert.equal(both(fetchAt(p, 16)), '3/»6');
});

test('without today\'s earlier hours back to a dip the slot keeps the plain rule', () => {
  // A switch to another UV feed at 13:10 cannot use the old feed's morning, and
  // the new record starts at 13:00: at the peak, the rest of the day never beats
  // now, so tomorrow's shows (as before this change) — for that hour only.
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 0);
  p.id = 'tomorrowio';
  assert.deepEqual(fetchAt(p, 13).UV_DAY_PEAKS.slice(2), [null], 'unknown');
  assert.equal(both(fetchAt(p, 13)), '5/»6');
  assert.equal(both(fetchAt(p, 14)), '5/»6', '14:00: 13:00 printed 5, and before it the record ends');
});

test('a switch between DWD and Open-Meteo keeps the record: both read Open-Meteo\'s UV', () => {
  const DwdProvider = require('../../../src/pkjs/weather/adapter/providers/dwd.js');
  const Dwd = DwdProvider.DwdProvider || DwdProvider;
  const om = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(om, 0);
  fetchAt(om, 11);
  const dwd = new Dwd();
  // DWD sends no UV: with UV drawn the source plan takes it from Open-Meteo (source-plan.js).
  dwd.options = require('../../../src/pkjs/weather/domain/fetch-options.js').defaults({ fetchUv: true, drawn: ['uv'] });
  assert.equal(both(fetchAt(dwd, 13)), '5/5');
});

test('a commute keeps the record; a move far away still judges from the last dip', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 0);
  fetchAt(p, 7);
  assert.equal(both(fetchAt(p, 8, { lat: SRC.lat + 0.18 })), '2/5', '08:10 at the office, 20 km away');
  assert.equal(both(fetchAt(p, 13, { lat: SRC.lat + 0.18 })), '5/5');
  // Across the country at 08:10: a new record from 08:00, which by 13:00 holds
  // the dip below 5 (12:00 printed 4), so the peak still holds.
  const q = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(q, 0);
  [8, 9, 10, 11, 12].forEach((h) => fetchAt(q, h, { lat: SRC.lat + 3 }));
  assert.equal(both(fetchAt(q, 13, { lat: SRC.lat + 3 })), '5/5');
  assert.equal(both(fetchAt(q, 15, { lat: SRC.lat + 3 })), '4/»6');
});

test('a second, lower peak after a cloudy noon holds like the first', () => {
  // 11:00 6, noon 4 (clouds), 13:00-14:00 5, then down; tomorrow 6.
  const day = [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 4, 5, 5, 3, 2, 1, 0, 0, 0, 0, 0, 0];
  const curve = day.concat(TOMORROW, [0, 0]);
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  const seen = [0, 10, 11, 12, 13, 14, 15].map((h) => both(fetchAt(p, h, { curve })));
  assert.deepEqual(seen, ['0/6', '5/6', '6/6', '4/5', '5/5', '5/5', '3/»6']);
  // Down from a 6 with no dip: the 5s after it are the way down, not a peak.
  const slope = [0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 5, 5, 4, 3, 2, 1, 0, 0, 0, 0, 0, 0];
  const q = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  const down = [0, 11, 12, 13].map((h) => both(fetchAt(q, h, { curve: slope.concat(TOMORROW, [0, 0]) })));
  assert.deepEqual(down, ['0/6', '6/6', '5/»6', '5/»6']);
});

test('an abandoned fetch reads the record but never writes it', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 0);
  const before = store[KEYS.UV_DAY_RECORD_KEY];
  assert.equal(fetchAt(p, 13, { abandoned: true }), null, 'nothing sent');
  assert.equal(store[KEYS.UV_DAY_RECORD_KEY], before);
});

test('a UV day record that cannot be read never fails the fetch', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  const realGet = global.localStorage.getItem;
  global.localStorage.getItem = (k) => {
    if (k === KEYS.UV_DAY_RECORD_KEY) { throw new Error('storage gone'); }
    return realGet(k);
  };
  try {
    const payload = fetchAt(p, 13);
    assert.ok(payload, 'the fetch still sends');
    assert.deepEqual(payload.UV_DAY_PEAKS.slice(2), [null], 'with the earlier hours unknown');
  } finally {
    global.localStorage.getItem = realGet;
  }
});

test('each record is keyed by the provider its reading came from (the fetch\'s feeds)', () => {
  // A reading pick lays another provider's reading on the Provider's, and a fill brings
  // a reading of its own (fetch-sources.js).
  const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
  const p = Object.assign(new WeatherProvider(), { id: 'openweathermap', startTime: at(15, 9),
    uvTrend: CURVE.slice(9, 58), windTrend: new Array(49).fill(10), gustTrend: new Array(49).fill(20) });
  p.options = fetchOptions.defaults({ fetchUv: true, dayPeakCodes: ['uv', 'wind', 'gust'] });
  const ids = () => record.recall(p, SRC.lat, SRC.lon, at(15, 9) + 600, () => null).records
    .map((e) => e.storageKey + ':' + e.record.id);
  p.feeds = { uv: 'metno', wind: 'metno', gust: 'metno' };
  assert.deepEqual(ids(), [KEYS.UV_DAY_RECORD_KEY + ':metno', KEYS.WIND_DAY_RECORD_KEY + ':metno',
    KEYS.GUST_DAY_RECORD_KEY + ':metno']);
  p.feeds = { uv: 'openmeteo', wind: 'dwd', gust: 'yandex' };
  assert.deepEqual(ids(), [KEYS.UV_DAY_RECORD_KEY + ':openmeteo', KEYS.WIND_DAY_RECORD_KEY + ':dwd',
    KEYS.GUST_DAY_RECORD_KEY + ':yandex'], 'the gusts are a reading of their own');
  p.feeds = null;
  assert.deepEqual(ids(), [KEYS.UV_DAY_RECORD_KEY + ':openweathermap', KEYS.WIND_DAY_RECORD_KEY + ':openweathermap',
    KEYS.GUST_DAY_RECORD_KEY + ':openweathermap'], 'a fetch that names none: its own');
});

test('without UV nothing is read or stored', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  p.uvTrend = [];
  p.startTime = at(15, 9);
  const recalled = record.recall(p, SRC.lat, SRC.lon);
  assert.deepEqual(recalled.records.map((e) => e.storageKey)
    .filter((k) => k === KEYS.UV_DAY_RECORD_KEY), []);
  assert.equal(recalled.earlier.uv == null, true, 'no earlier peak');
  assert.equal(writes, 0);
});

test('DST days: the earlier hours are the day\'s own, 23 or 25 of them', () => {
  // Berlin springs forward on 29 Mar 2026 (02:00 -> 03:00) and falls back on
  // 25 Oct 2026 (03:00 -> 02:00). A record stored at 00:00 that day covers it;
  // at 13:00 local its earlier hours are 12 (spring) and 14 (autumn), and the
  // peak among them must be found by time, not by a 24-hour count.
  const { execFileSync } = require('child_process');
  const body = `
    const r = require(${JSON.stringify(require.resolve('../../../src/pkjs/weather/domain/day-peaks.js'))});
    const src = { id: 'openmeteo', lat: 52.5, lon: 13.4 };
    const out = {};
    [['spring', 2, 29], ['autumn', 9, 25]].forEach(([name, m, d]) => {
      const midnight = new Date(2026, m, d, 0, 0, 0).getTime() / 1000;
      const one = new Date(2026, m, d, 13, 0, 0).getTime() / 1000;
      const hours = (one - midnight) / 3600;
      // UV 7 in the day's first hour, 1 after it, and a peak of 1 held: no hour
      // dips below it, so the walk reaches midnight and finds the 7 only if it
      // steps through exactly the day's own hours.
      const series = []; for (let i = 0; i < 49; i += 1) { series.push(i === 0 ? 7 : 1); }
      const rec = r.merge(null, src, series, midnight, midnight + 60);
      const next = r.merge(rec, src, [1], one, one + 60);
      out[name] = { hours, peak: r.earlierPeak(next, src, one, one + 60, 1), t: next.t === midnight,
        len: next.v.length, range: r.earlierRange(next, src, one, one + 60) };
    });
    process.stdout.write(JSON.stringify(out));`;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', body],
    { env: Object.assign({}, process.env, { TZ: 'Europe/Berlin' }), encoding: 'utf8' }));
  assert.deepEqual(out.spring, { hours: 12, peak: 7, t: true, len: 13, range: { high: 7, low: 1 } },
    '23-hour day');
  assert.deepEqual(out.autumn, { hours: 14, peak: 7, t: true, len: 15, range: { high: 7, low: 1 } },
    '25-hour day');
});

// wanted() reads the fetch's dayPeakCodes, which a placed alert extends: an
// alert-only kind keeps its day record and widens its requests like a Day-max slot.
test('wanted: a placed alert asks for its day peaks with no slot showing the kind', () => {
  const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
  const { placedOnly } = require('../../helpers/on-demand.js');
  const slotless = { statusRadarLeft: 'empty', statusRadarMid: 'empty', statusRadarRight: 'empty',
    statusForecastRight: 'empty' };
  const none = placedOnly([], slotless);
  const provider = (settings) => ({ options: fetchOptions.build(settings) });
  assert.equal(record.wanted(provider(none), 'uv'), false, 'guard: nothing asks for UV peaks');
  assert.equal(record.wanted(provider(placedOnly(['uv'], slotless)), 'uv'), true);
  assert.equal(record.wanted(provider(placedOnly(['gust'], slotless)), 'gust'), true);
  assert.equal(record.wanted(provider(placedOnly(['gust'], slotless)), 'wind'), false,
    'per kind');
});

// ---------------------------------------------------------------------------
// Today's high and low (TEMP_RANGE): the temperature's record keeps the hours of
// today already begun, so the high and low cover the whole day, not only the
// hours the forecast still holds.

// Today: 8 at 05:00, 21.2 at 15:00. Tomorrow: 6 at 04:00 and 05:00, 18 at 13:00-15:00.
const TEMPS_TODAY = [12, 11, 10, 9, 9, 8, 9, 11, 13, 15, 17, 18, 19, 20, 20.6, 21.2, 20, 18, 16, 15, 14, 13, 12,
  11];
const TEMPS_TOMORROW = [10, 9, 8, 7, 6, 6, 7, 9, 11, 13, 15, 16, 17, 18, 18, 18, 17, 16, 15, 14, 13, 12, 11, 10];
const TEMPS = TEMPS_TODAY.concat(TEMPS_TOMORROW, TEMPS_TOMORROW);

test('dayRange: today\'s pair of the earlier hours, the temperature now and the forecast\'s to midnight', () => {
  const t = at(15, 21);
  const ends = [at(16, 0), at(17, 0)];
  assert.deepEqual(record.dayRange([20, 18, 16], t, t + 600, null), { today: [20, 16], tomorrow: null, ends });
  assert.deepEqual(record.dayRange([20, 18, 16, 5], t, t + 600, null), { today: [20, 16], tomorrow: [5, 5], ends },
    'midnight\'s 5 is tomorrow\'s');
  assert.deepEqual(record.dayRange([20, null, 16], t, t + 600, { high: 25, low: 17 }).today, [25, 16],
    'the earlier hours widen it; an unsourced hour is skipped');
  assert.deepEqual(record.dayRange([20, 18, 16], t, t + 600, null, 22.5).today, [22.5, 16],
    'the temperature now: the high at least');
  assert.deepEqual(record.dayRange([20, 18, 16], t, t + 600, null, 12).today, [20, 12], 'the low at most');
  assert.deepEqual(record.dayRange([20, 18, 16], t, t + 600, null, null).today, [20, 16], 'none now');
  assert.equal(record.dayRange([], t, t + 600, null), null, 'no hour of today: none');
  assert.deepEqual(record.dayRange([], t, t + 600, { high: 25, low: 17 }).today, [25, 17]);
  assert.deepEqual(record.dayRange([], t, t + 600, null, 19).today, [19, 19], 'the temperature now alone');
});

test('earlierRange: the hours from midnight before entry 0 that the record holds, a missing one skipped', () => {
  const src = Object.assign({ scale: 10 }, SRC);
  const r = record.merge(record.merge(null, src, [9, 8, null, 12, 20], at(15, 0)), src, [15], at(15, 5));
  assert.deepEqual(record.earlierRange(r, src, at(15, 5), at(15, 5) + 60), { high: 20, low: 8 });
  assert.equal(record.earlierRange(r, src, at(15, 0), at(15, 0) + 60), null, 'today\'s first hour: none');
  assert.equal(record.earlierRange(r, Object.assign({}, src, { id: 'dwd' }), at(15, 5), at(15, 5) + 60), null,
    'another feed\'s');
  assert.equal(record.earlierRange(null, src, at(15, 5), at(15, 5) + 60), null, 'no record');
});

test('today\'s high and low hold all day: the record keeps the morning\'s low and the afternoon\'s high', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  assert.deepEqual(fetchAt(p, 0, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 8], '00:10: the whole day ahead');
  assert.deepEqual(fetchAt(p, 9, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 8], '09:10: the low behind');
  assert.deepEqual(fetchAt(p, 16, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 8], '16:10: both behind');
  assert.deepEqual(fetchAt(p, 23, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 8], '23:10');
  assert.deepEqual(fetchAt(p, 24, { temps: TEMPS }).TEMP_DAY_RANGE.today, [18, 6], '00:10 the next day: its own');
  const stored = JSON.parse(store[KEYS.TEMP_DAY_RECORD_KEY]);
  assert.equal(stored.t, at(16, 0), 'the record reaches back to today\'s midnight, no further');
  // Without the record, 16:10 knows only the hours still ahead.
  Object.keys(store).forEach((k) => { delete store[k]; });
  assert.deepEqual(fetchAt(Object.assign(new WeatherProvider(), { id: 'openmeteo' }), 16, { temps: TEMPS })
    .TEMP_DAY_RANGE.today, [20, 11]);
});

test('the night pause: the evening\'s fetch brings the small hours\' low', () => {
  // 22:10, then nothing until 07:10: only the 22:10 fetch saw 00:00-06:00 ahead.
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 22, { temps: TEMPS });
  assert.deepEqual(fetchAt(p, 31, { temps: TEMPS }).TEMP_DAY_RANGE.today, [18, 6], '07:10: 6 at 04:00, from the record');
  Object.keys(store).forEach((k) => { delete store[k]; });
  assert.deepEqual(fetchAt(p, 31, { temps: TEMPS }).TEMP_DAY_RANGE.today, [18, 9], 'without it, from 07:00 on');
});

test('tomorrow\'s pair rides beside today\'s: the hours of it the forecast holds, and the midnights that end both', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  const range = fetchAt(p, 22, { temps: TEMPS }).TEMP_DAY_RANGE;
  assert.deepEqual(range.tomorrow, [18, 6], '22:10: 00:00-21:00 tomorrow hold its 18 and its 6');
  assert.deepEqual(range.ends, [at(16, 0), at(17, 0)]);
  assert.deepEqual(fetchAt(p, 10, { temps: TEMPS }).TEMP_DAY_RANGE.tomorrow, [13, 6],
    '10:10: up to 09:00 tomorrow, its afternoon still to come');
});

test('the temperature now joins today\'s pair, and the day keeps what it saw', () => {
  // A station's 23 at 15:10 passes the forecast's 21.2 for 15:00. At 16:10 the record holds
  // that hour's forecast again, and the 23 seen keeps the high; the 7 seen at 05:10 the low.
  const p = Object.assign(new WeatherProvider(), { id: 'dwd' });
  fetchAt(p, 0, { temps: TEMPS });
  assert.deepEqual(fetchAt(p, 5, { temps: TEMPS, currentTemp: 7 }).TEMP_DAY_RANGE.today, [21.2, 7],
    'the low at most the temperature now');
  assert.deepEqual(fetchAt(p, 15, { temps: TEMPS, currentTemp: 23 }).TEMP_DAY_RANGE.today, [23, 7],
    'the high at least');
  assert.deepEqual(fetchAt(p, 16, { temps: TEMPS }).TEMP_DAY_RANGE.today, [23, 7], 'kept by the record');
  assert.deepEqual(fetchAt(p, 24 + 9, { temps: TEMPS }).TEMP_DAY_RANGE.today, [18, 6], 'a new day starts afresh');
  assert.deepEqual(fetchAt(p, 24 + 10, { temps: TEMPS, lat: SRC.lat + 0.6, currentTemp: 30 }).TEMP_DAY_RANGE.today,
    [30, 10], 'and another place');
});

test('the temperature record is the place\'s: a commute or another feed keeps it', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 0, { temps: TEMPS });
  fetchAt(p, 12, { temps: TEMPS });
  assert.deepEqual(fetchAt(p, 16, { temps: TEMPS, lat: SRC.lat + 0.3 }).TEMP_DAY_RANGE.today, [21.2, 8],
    'a commute of 30 km keeps the morning\'s low');
  // A temperature source that fails once falls back to the Provider's feed, and another
  // Provider brings its own: the same air, so the morning stays.
  p.id = 'metno';
  assert.deepEqual(fetchAt(p, 17, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 8], 'another feed keeps it');
  p.id = 'openmeteo';
  assert.deepEqual(fetchAt(p, 18, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 8], 'and the first one\'s again');
  assert.equal(JSON.parse(store[KEYS.TEMP_DAY_RECORD_KEY]).t, at(15, 0), 'one record since midnight');
  assert.deepEqual(fetchAt(p, 19, { temps: TEMPS, lat: SRC.lat + 0.6 }).TEMP_DAY_RANGE.today, [15, 11],
    'another region is another place: from 19:00 on');
});

test('a missing morning narrows the range to the hours known', () => {
  // First fetched at 10:10 (install day, a trip): 10:00-15:00 come from the record, the
  // night before is unknown and leaves the low out.
  const q = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(q, 10, { temps: TEMPS });
  assert.deepEqual(fetchAt(q, 16, { temps: TEMPS }).TEMP_DAY_RANGE.today, [21.2, 11]);
});

test('a temperature record that cannot be read never fails the fetch: the range is the rest of today\'s', () => {
  const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
  fetchAt(p, 0, { temps: TEMPS });
  const realGet = global.localStorage.getItem;
  global.localStorage.getItem = (k) => {
    if (k === KEYS.TEMP_DAY_RECORD_KEY) { throw new Error('storage gone'); }
    return realGet(k);
  };
  try {
    assert.deepEqual(fetchAt(p, 16, { temps: TEMPS }).TEMP_DAY_RANGE.today, [20, 11]);
  } finally {
    global.localStorage.getItem = realGet;
  }
});

test('today\'s high and low keeps its record only while a slot shows it', () => {
  const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
  const forecastSeries = require('../../../src/pkjs/weather/domain/forecast-series.js');
  const { NOTHING_PLACED } = require('../../helpers/on-demand.js');
  const shows = Object.assign({ statusForecastMid: 'highLow' }, NOTHING_PLACED);
  const EMERY = { platform: 'emery' };
  assert.deepEqual(forecastSeries.dayPeakCodes(shows, EMERY), ['highLow']);
  assert.deepEqual(forecastSeries.dayPeakCodes(Object.assign({}, NOTHING_PLACED), EMERY), [], 'no slot shows it');
  const onTop = Object.assign({ statusTopMid: 'highLow' }, NOTHING_PLACED);
  assert.deepEqual(forecastSeries.dayPeakCodes(onTop, EMERY), ['highLow']);
  // Only the Pebble Time 2 shows the slot (platform.js isHighLowPlatform); a watch that didn't
  // say shows none either.
  ['basalt', 'diorite', 'flint'].forEach((p) =>
    assert.deepEqual(forecastSeries.dayPeakCodes(onTop, { platform: p }), [], p));
  assert.deepEqual(forecastSeries.dayPeakCodes(shows), [], 'no watchInfo');
  assert.deepEqual(forecastSeries.dayPeakCodes(onTop, { platform: 'aplite' }), [],
    'aplite can\'t show the slot: a setting carried over from another watch keeps no record');
  const fetched = (codes) => {
    Object.keys(store).forEach((k) => { delete store[k]; });
    const p = Object.assign(new WeatherProvider(), { id: 'openmeteo' });
    p.options = fetchOptions.defaults({ dayPeakCodes: codes });
    return { payload: fetchAt(p, 12, { temps: TEMPS }), stored: store[KEYS.TEMP_DAY_RECORD_KEY] };
  };
  const off = fetched(forecastSeries.dayPeakCodes(Object.assign({}, NOTHING_PLACED), EMERY));
  assert.equal(off.payload.TEMP_DAY_RANGE, undefined);
  assert.equal(off.stored, undefined, 'no record');
  const on = fetched(forecastSeries.dayPeakCodes(shows, EMERY));
  assert.deepEqual(on.payload.TEMP_DAY_RANGE.today, [21.2, 11]);
  assert.ok(on.stored);
  assert.equal(on.payload.UV_DAY_PEAKS, undefined, 'and no day max');
});
