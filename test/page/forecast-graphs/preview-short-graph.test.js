// test/page/forecast-graphs/preview-short-graph.test.js — a short forecast graph on the Pebble Time
// 2 (docs/adr/0015, its 2026-12-12 amendment): a graph that fills its screen shrinks to 2 rows, 40
// px, where what has no room gives way and nothing else moves (src/c/appendix/temp_axis_pad.h SHORT
// GRAPHS). The settings page's pictures of the watch draw it as the watch does
// (src/pkjs/page/forecast-graphs/preview-forecast.js through preview-axis.js shortMargins,
// loLabelShown and numbersFit): the margins a plot under a stripe band has no room for give up
// rows, On axis the lo label is left out where it would touch the hi one, On graph no number shows
// on a plot too short for its ink. A picture of the Pebble Time 2 draws the watch's stripe height
// and maps a full-height value to the plot's top row, as the watch does, so its short plots are
// the watch's. The watch half is pinned on the host by test/c/temp_axis_pad_test.c, whose cases
// these mirror.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.PConf = global.PConf || {};
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
const E = require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const FC = require('../../../src/pkjs/page/forecast-graphs/preview-forecast.js');
const FS = require('../../../src/pkjs/page/forecast-graphs/forecast-sample.js');
const PA = require('../../../src/pkjs/page/forecast-graphs/preview-axis.js');
const { readC, cDefine } = require('../../helpers/c-source.js');
const { lineVertices } = require('../../helpers/line-path.js');
const { tempStrokes } = require('../../helpers/temp-curve.js');

const HEADER = readC('src/c/appendix/temp_axis_pad.h');
const EMERY = platform.computeEnv({ platform: 'emery' });
const BASALT = platform.computeEnv({ platform: 'basalt' });
// An hourly graph, its High and low On axis, without grid lines, the rain bars off.
const S0 = Object.assign(E.hydrate(schema, {}, EMERY), { forecastHours: '24', theme: 'dark', temperatureUnits: 'c',
  forecastAxisNumbers: 'axis', barSource: 'off', secondaryLine: 'pressure', secondaryLineFill: false,
  thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', gridLines: false });
// A screen picture's band on emery (preview-watch.js graphBand): a watch pixel a frame unit; and on
// a 144 px watch.
const WATCH = { u: 1, f: 1, w: 200, h: 120, pad: 2, large: false };
const WATCH_144 = { u: 200 / 144, f: 0, w: 144, h: 120, pad: 0, large: false };
// The graph over its hour axis: 2 rows (40 px less its 20-row foot) and 3 rows.
const ROWS_2 = 20;
const ROWS_3 = 40;
// Two top stripes, as the stripes template draws them; and one.
const TWO_TOP = { thirdLine: 'uv', thirdLineStyle: 'stripeTop', fourthLine: 'cloud', fourthLineStyle: 'stripeTop' };
const ONE_TOP = { thirdLine: 'uv', thirdLineStyle: 'stripeTop' };

/**
 * A screen picture's forecast band.
 * @param {Object} over Settings over S0.
 * @param {number} axisY The hour axis row (the band less its foot).
 * @param {Object} [watch] The band (WATCH).
 * @param {Object} [env] Platform env (emery).
 * @returns {string} SVG markup.
 */
function draw(over, axisY, watch, env) {
  return FC.forecastPreview(Object.assign({}, S0, over), env || EMERY, {},
    { bare: true, axisY: axisY, bleed: false, watch: watch || WATCH });
}

/**
 * The texts the label strip prints (On axis), left of the plot: their baselines over the hour
 * labels' (20 rows under the axis).
 * @param {string} svg SVG markup.
 * @param {number} axisY The hour axis row.
 * @returns {Array.<string>} Top to bottom.
 */
function stripLabels(svg, axisY) {
  return [...svg.matchAll(/<text x="(\d+)" y="(-?\d+)" font-size="(\d+)"[^>]*>([^<]*)<\/text>/g)]
    .filter((m) => Number(m[1]) < 30 && Number(m[2]) < axisY + 10)
    .sort((a, b) => Number(a[2]) - Number(b[2])).map((m) => m[4]);
}

/**
 * The numbers On graph: each drawn over its outline, a text in the background colour 2 wide.
 * @param {string} svg SVG markup.
 * @returns {number}
 */
const graphNumbers = (svg) => (svg.match(/stroke-width="2" stroke-linejoin="round"/g) || []).length;

/**
 * The temperature curve's highest and lowest y and its first vertex's.
 * @param {string} svg SVG markup.
 * @returns {{top: number, bottom: number, first: number}}
 */
function curve(svg) {
  const drawn = tempStrokes(svg)[0];
  assert.ok(drawn, 'premise: the curve draws');
  const ys = lineVertices(drawn.d).map((p) => p[1]);
  return { top: Math.min.apply(null, ys), bottom: Math.max.apply(null, ys), first: ys[0] };
}

/**
 * The rows the stripe cells at the band's top take: their heights (the frame's left line, a pixel
 * wide, aside).
 * @param {string} svg SVG markup.
 * @returns {Array.<number>}
 */
const stripeHeights = (svg) => [...new Set([...svg.matchAll(/<rect x="[\d.]+" y="0" width="([\d.]+)" height="([\d.]+)" fill="#(?!000000")/g)]
  .filter((m) => Number(m[1]) > 1.5).map((m) => Number(m[2])))];

test('the short graphs\' rules: one number each, the watch\'s', () => {
  assert.equal(PA.TEMP_AXIS_CURVE_MIN, cDefine(HEADER, 'TEMP_AXIS_CURVE_MIN'));
  assert.equal(PA.TEMP_LABEL_AXIS_GAP, cDefine(HEADER, 'TEMP_LABEL_AXIS_GAP'));
});

test('shortMargins / loLabelShown / numbersFit: the C host cases (temp_axis_pad_test.c)', () => {
  // A 2-row plot without stripes keeps its 7 px margins; under two top stripes (9 rows) the 11
  // left keep 5, the odd row the bottom's; over four bottom stripes (16) its 4 rows keep none.
  assert.deepEqual(PA.shortMargins(7, 7, ROWS_2), { top: 7, bottom: 7 });
  assert.deepEqual(PA.shortMargins(7, 7, ROWS_2 - 9), { top: 2, bottom: 3 });
  assert.deepEqual(PA.shortMargins(7, 7, ROWS_2 - 16), { top: 0, bottom: 0 });
  assert.deepEqual(PA.shortMargins(10, 4, 12), { top: 4, bottom: 2 });
  assert.deepEqual(PA.shortMargins(0, 0, 3), { top: 0, bottom: 0 });
  // Every plot of 20 rows or more keeps its 7 px margins.
  for (let rows = ROWS_2; rows <= 202; rows += 1) { assert.deepEqual(PA.shortMargins(7, 7, rows), { top: 7, bottom: 7 }); }
  // On axis, the hi label's box at 0 in Gothic 18 (its ink on row 7), at -3 in Gothic 24; the lo
  // one's 2 rows over the zero row: shown from a zero row of 32 (18) and of 38 (24).
  for (let zero = ROWS_2; zero <= 202; zero += 1) {
    assert.equal(PA.loLabelShown(0, zero - 18 - 2, 18), zero >= 32, 'Gothic 18 at ' + zero);
    assert.equal(PA.loLabelShown(-3, zero - 24 - 2, 24), zero >= 38, 'Gothic 24 at ' + zero);
  }
  // On graph: a 2-row plot has 18 rows for a number; under one top stripe (5) 13, under two (9) 9.
  assert.ok(PA.numbersFit(0, ROWS_2, 24) && PA.numbersFit(0, ROWS_2, 18));
  assert.ok(PA.numbersFit(5, ROWS_2, 18) && !PA.numbersFit(5, ROWS_2, 24));
  assert.ok(!PA.numbersFit(9, ROWS_2, 18));
  assert.ok(PA.numbersFit(0, 16, 24) && !PA.numbersFit(0, 15, 24), 'exactly the cap\'s rows');
});

test('a picture of the Pebble Time 2 draws the watch\'s stripe, and its curve from the plot\'s top row', () => {
  // FORECAST_STRIPE_H: a twelfth of the graph over its hour axis, 3 to 6 px.
  [[ROWS_2, 3], [ROWS_3, 3], [48, 4], [60, 5], [100, 6]].forEach(([axisY, h]) => {
    assert.deepEqual(stripeHeights(draw(ONE_TOP, axisY)), [h], axisY + ' rows over the axis');
  });
  // A 144 px watch's picture keeps the preview's 5 units.
  assert.deepEqual(stripeHeights(draw(ONE_TOP, 50, WATCH_144, BASALT)).map((h) => Math.round(h * 144 / 200)), [4]);
  // The curve's top margin row: the plot's top row and the 7 px inset, as on the watch; under a top
  // stripe the band's foot and the inset (one stripe at 3 rows: 3 and its 2 gap rows).
  assert.equal(curve(draw({}, ROWS_3)).top, 7);
  assert.equal(curve(draw({}, ROWS_3)).bottom, ROWS_3 - 7);
  assert.equal(curve(draw(ONE_TOP, ROWS_3)).top, 3 + 2 + 7);
});

test('On axis, a short graph prints its high alone where the low would touch it', () => {
  // Gothic 18 (Larger graph fonts off, no grid line numbers): both from a 52 px graph (32 rows).
  assert.deepEqual(stripLabels(draw({}, ROWS_3), ROWS_3).length, 2, '3 rows: both');
  assert.deepEqual(stripLabels(draw({}, 32), 32).length, 2, '52 px: both');
  const hi = stripLabels(draw({}, ROWS_3), ROWS_3)[0];
  assert.deepEqual(stripLabels(draw({}, 31), 31), [hi], '51 px: the high alone');
  assert.deepEqual(stripLabels(draw({}, ROWS_2), ROWS_2), [hi], '2 rows: the high alone');
  // Gothic 24 (Larger graph fonts): from 58 px (38 rows).
  const large = Object.assign({}, WATCH, { large: true });
  assert.equal(stripLabels(draw({}, 38, large), 38).length, 2, '58 px: both');
  assert.equal(stripLabels(draw({}, 37, large), 37).length, 1, '57 px: the high alone');
  assert.equal(stripLabels(draw({}, ROWS_2, large), ROWS_2).length, 1);
  // Bold values off: the same rows.
  assert.equal(stripLabels(draw({ statusBoldAll: false }, ROWS_2), ROWS_2).length, 1);
  assert.equal(stripLabels(draw({ statusBoldAll: false }, 32), 32).length, 2);
  // A 144 px watch keeps its rule: both labels, even where they would touch (its Gothic 18 labels,
  // its hour labels Gothic 14).
  const both144 = [...draw({}, 25 * 200 / 144, WATCH_144, BASALT).matchAll(/<text [^>]*font-size="18"[^>]*>/g)];
  assert.equal(both144.length, 2);
});

test('two top stripes over a 2-row graph: the margins give up rows, the curve keeps 6, the right way up', () => {
  // The band: 3 + 1 + 3 + 2 = 9 rows; the plot under it 11, its margins 2 and 3.
  const c = curve(draw(TWO_TOP, ROWS_2));
  assert.equal(c.top, 9 + 2);
  assert.equal(c.bottom, ROWS_2 - 3);
  assert.equal(c.bottom - c.top, PA.TEMP_AXIS_CURVE_MIN);
  // The sample's first hour is its warmest's neighbour, high on the curve: over the curve's middle.
  assert.ok(c.first < (c.top + c.bottom) / 2, 'not turned over');
  // At 3 rows its margins are the inset's.
  const three = curve(draw(TWO_TOP, ROWS_3));
  assert.deepEqual([three.top, three.bottom], [9 + 7, ROWS_3 - 7]);
});

test('On graph, a plot too short for a number\'s ink shows none', () => {
  const graph = { forecastAxisNumbers: 'graph' };
  // 2 rows without stripes: 18 rows, room for both.
  assert.equal(graphNumbers(draw(graph, ROWS_2)), 2);
  // Under one top stripe, 13 rows: Gothic 18's 11 fit, Gothic 24's 14 do not.
  assert.ok(graphNumbers(draw(Object.assign({}, graph, ONE_TOP), ROWS_2)) >= 1);
  const large = Object.assign({}, WATCH, { large: true });
  assert.equal(graphNumbers(draw(Object.assign({}, graph, ONE_TOP), ROWS_2, large)), 0);
  // Under two, 9 rows: none.
  assert.equal(graphNumbers(draw(Object.assign({}, graph, TWO_TOP), ROWS_2)), 0);
  // At 3 rows under two stripes both show.
  assert.ok(graphNumbers(draw(Object.assign({}, graph, TWO_TOP), ROWS_3, large)) >= 1);
});

// The temperature's colours (GitHub issue #167): a step's row is where the curve's own scale puts it,
// in the plot or out of it, never held inside it as the curve's points are (yT).
test('a curve that takes every row of its plot is one colour where it crosses neither step', () => {
  const stripes = {};
  [['secondaryLine', 'cloud'], ['thirdLine', 'uv'], ['fourthLine', 'precip_prob'], ['fifthLine', 'wind']].forEach(([key, metric]) => {
    stripes[key] = metric;
    stripes[key + 'Style'] = 'stripeBottom';
  });
  const day = FS.sample(25);
  [[-30, '#FFFFFF', 'a frozen day'], [0, '#FF0000', 'a warm one'], [30, '#FF00AA', 'a hot one']].forEach(([by, color, what]) => {
    const svg = FC.forecastPreview(Object.assign({}, S0, stripes), EMERY, {}, { bare: true, axisY: ROWS_2, bleed: false,
      watch: WATCH, sample: Object.assign({}, day, { temps: day.temps.map((t) => t + by) }) });
    const { top, bottom } = curve(svg);
    // The plot over four stripes: rows 0 to 3, the curve's points held to them.
    assert.deepEqual([top, bottom], [0, 3], what + ': premise: no margin left');
    assert.deepEqual(tempStrokes(svg).map((s) => [s.color, s.band]), [[color, null]], what);
  });
});
