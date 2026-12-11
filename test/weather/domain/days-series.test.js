// test/weather/domain/days-series.test.js — the days graph's series, DAYS_SERIES_UINT8 (ADR 0014):
// 3-hour vertices from today's local midnight, 26 for 3 days and 41 for 5, the temperature and
// the lines at the vertex's hour, the rain per step (the highest chance, the summed amount), the
// trends the shown days styles read, and the header. Times are local clock times, so the day edges
// land the same in any host time zone.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const daysSeries = require('../../../src/pkjs/weather/domain/days-series.js');
const graphStyles = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');

const EMERY = { platform: 'emery' };
const at = (day, hour) => new Date(2026, 6, day, hour, 0, 0).getTime() / 1000;
const HOUR = 3600;
const START = at(15, 9);          // the forecast's first hour
const NOW = START + 600;
const MIDNIGHT = at(15, 0);
const SCREEN = { layoutPreset: 'custom', viewCount: '1', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1',
  secondaryLine: 'wind', thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'rain' };

/**
 * DAYS_INPUT over `n` hours from START: the temperature the hour's index (40 + i), the chance 0.1
 * but 0.9 at one hour in three, 1 mm of rain an hour, the wind 10 + i.
 * @param {number} n Hours.
 * @returns {Object}
 */
function input(n) {
  const idx = Array.from({ length: n }, (_, i) => i);
  return {
    startEpoch: START,
    series: {
      tempTrend: idx.map((i) => 40 + i), precipTrend: idx.map((i) => (i % 3 === 1 ? 0.9 : 0.1)),
      rainTrend: idx.map(() => 1), windTrend: idx.map((i) => 10 + i), gustTrend: [], uvTrend: [],
      cloudTrend: [], pressureTrend: [], feelsTrend: [], dewTrend: [], aqiTrend: []
    },
    earlierTemps: { t: MIDNIGHT, v: [30, 31, 32, 33, 34, 35, 36, null, 38] },
    days: []
  };
}

/**
 * Read a tuple back.
 * @param {number[]} b The tuple.
 * @returns {Object}
 */
function parse(b) {
  const n = b[0];
  const le = (i, k) => { let v = 0; for (let j = k - 1; j >= 0; j -= 1) { v = v * 256 + b[i + j]; } return v; };
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const trends = {};
  let o = 11;
  for (let bit = 0; bit < 7; bit += 1) {
    if (b[2] & (1 << bit)) { trends[bit] = b.slice(o, o + n); o += n; }
  }
  assert.equal(o, b.length, 'nothing after the trends');
  return { n, step: b[1], mask: b[2], start: le(3, 4), min: s16(le(7, 2)), max: s16(le(9, 2)), trends };
}

test('nothing while no screen shows a days graph, or off emery', () => {
  assert.deepEqual(daysSeries.build(input(123), SCREEN, EMERY, NOW), []);
  const days = Object.assign({}, SCREEN, { forecastHours: '120' });
  assert.deepEqual(daysSeries.build(input(123), days, { platform: 'basalt' }, NOW), []);
  assert.deepEqual(daysSeries.build(input(123), days, null, NOW), []);
  assert.deepEqual(daysSeries.build(null, days, EMERY, NOW), []);
});

test('5 days: 41 vertices from today\'s midnight, the temperature at each vertex\'s hour', () => {
  const S = Object.assign({}, SCREEN, { forecastHours: '120' });
  const t = parse(daysSeries.build(input(123), S, EMERY, NOW));
  // From 9:00 on the 15th, 123 hours reach the 20th's 12:00, so all 41 vertices (the last at the
  // 20th's midnight) are known.
  assert.equal(t.n, 41);
  assert.equal(t.step, 3);
  assert.equal(t.start, MIDNIGHT);
  assert.equal(t.mask, 1 | 2 | 64, 'the temperature, the wind on SECOND and the rain bars');
  // Before the forecast: the record's 0:00, 3:00, 6:00 (30, 33, 36); at 9:00 on, 40 + the hour.
  assert.equal(t.min, 30);
  assert.equal(t.max, 40 + (at(20, 0) - START) / HOUR);
  const span = t.max - t.min;
  const byte = (v) => Math.round((v - t.min) * 250 / span);
  assert.deepEqual(t.trends[0].slice(0, 5), [byte(30), byte(33), byte(36), byte(40), byte(43)]);
});

test('3 days: 26 vertices, and a vertex the record misses holds the forecast\'s first value', () => {
  const S = Object.assign({}, SCREEN, { forecastHours: '72' });
  const inp = input(123);
  inp.earlierTemps = null;
  const t = parse(daysSeries.build(inp, S, EMERY, NOW));
  assert.equal(t.n, 26);
  assert.equal(t.min, 40);
  assert.deepEqual(t.trends[0].slice(0, 4), [0, 0, 0, t.trends[0][3]]);
  assert.equal(t.trends[0][3], 0, '9:00 is the first forecast hour, 40');
});

test('the rain is per step: the bars the summed amount of its 3 hours', () => {
  const S = Object.assign({}, SCREEN, { forecastHours: '120' });
  const t = parse(daysSeries.build(input(123), S, EMERY, NOW));
  const rainTier = require('../../../src/pkjs/forecast-graphs/domain/rain-tier');
  const bar = (tenths) => Math.min(250, Math.max(0, Math.round(rainTier.rainPermille(tenths) / 4)));
  assert.deepEqual(t.trends[6].slice(0, 5), [0, 0, 0, bar(30), bar(30)], 'nothing before the forecast, 3 mm a step');
  assert.equal(daysSeries.steps(input(123), 'precipTrend', false, MIDNIGHT, 5)[3], 0.9, 'the highest chance');
});

test('the lines read the vertex\'s hour; a Chance of rain line the step\'s highest chance', () => {
  const S = Object.assign({}, SCREEN, { forecastHours: '120', secondaryLine: 'precip_prob', thirdLine: 'wind' });
  const t = parse(daysSeries.build(input(123), S, EMERY, NOW));
  assert.equal(t.mask, 1 | 2 | 4 | 64);
  assert.equal(t.trends[1][3], Math.round(900 / 4), 'the 9:00 step: 90 %');
  assert.equal(t.trends[1][4], Math.round(900 / 4), 'the 12:00 step');
  // The wind: 10 + the hour's index at 9:00 and 12:00, held back before 9:00.
  const wind = t.trends[2];
  assert.equal(wind[0], wind[3]);
  assert.ok(wind[4] > wind[3]);
});

test('a forecast that stops short sends the vertices it reaches; a gap is drawn straight across', () => {
  const S = Object.assign({}, SCREEN, { forecastHours: '120' });
  const inp = input(100);   // the last hour: 108 h after midnight, vertex 36
  assert.equal(parse(daysSeries.build(inp, S, EMERY, NOW)).n, 37);
  inp.series.tempTrend[3] = null;   // 12:00
  const t = parse(daysSeries.build(inp, S, EMERY, NOW));
  const plain = parse(daysSeries.build(input(100), S, EMERY, NOW));
  assert.deepEqual(t.trends[0], plain.trends[0], 'a straight line\'s gap bridged on it');
  assert.deepEqual(daysSeries.bridge([1, null, null, 4, null]), [1, 2, 3, 4, null]);
});

test('a second style\'s days graph reads its rows of the union; an hourly style\'s rows are left out', () => {
  const styles = { names: ['', ''], styles: [null, { forecastHours: '72', secondaryLine: 'gust', thirdLine: 'off',
    fourthLine: 'off', fifthLine: 'off', barSource: 'off' }] };
  const S = Object.assign({}, SCREEN, { viewCount: '2', viewTop1: 'cal', viewBody1: 'forecast', viewStyle1: '2',
    graphStyles: JSON.stringify(styles) });
  const env = require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv(EMERY);
  const u = graphStyles.assign(S, env, graphStyles.recordsSent(S, env));
  assert.deepEqual(u.maps[1], [2, 0, 0, 0], 'the gust takes the second row');
  const t = parse(daysSeries.build(input(123), S, EMERY, NOW));
  assert.equal(t.n, 26);
  assert.equal(t.mask, 1 | 4, 'the temperature and the gust\'s row; no bars, no wind');
});

test('the largest tuple is 11 + 7 × 41 bytes', () => {
  assert.equal(daysSeries.HEADER_BYTES + 7 * daysSeries.VALUES[5], 298);
});
