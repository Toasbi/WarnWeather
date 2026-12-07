// Grid lines (emery only): src/pkjs/forecast-graphs/domain/temp-grid.js, the settings page's
// mirror of src/c/appendix/temp_grid.h. scripts/check-temp-grid-lockstep.js (run by
// scripts/test-c.sh) holds every result to the header's over a grid of plots; these are the
// mirror's own cases, the same as test/c/temp_grid_test.c's, and its constants against the
// header's and graph_style.h's.
const test = require('node:test');
const assert = require('node:assert/strict');

const grid = require('../../../src/pkjs/forecast-graphs/domain/temp-grid.js');
const { readC, cDefine } = require('../../helpers/c-source.js');

const HEADER = readC('src/c/appendix/temp_grid.h');
const STYLE = readC('src/c/appendix/graph_style.h');
const MARGIN = 7;

/**
 * math.c f_to_c: what the high and low labels print in °C.
 * @param {number} f Whole °F.
 * @returns {number} Whole °C, rounded half away from zero.
 */
function fToC(f) {
  const num = (f - 32) * 5;
  return num >= 0 ? Math.trunc((num + 4) / 9) : Math.trunc((num - 4) / 9);
}

/**
 * The lines of a plot from row top to its zero row base whose curve spans tMin .. tMax °F,
 * over the low and the high its labels print (test/c/temp_grid_test.c plot_scale).
 * @param {number} top The plot's top row.
 * @param {number} base Its zero row.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @param {number} [lineTop] The top row the lines take (top by default).
 * @param {number} [lineBase] The zero row they take (base by default).
 * @returns {Object} lines()'s set.
 */
function plotLines(top, base, tMin, tMax, celsius, lineTop, lineBase) {
  const lo = celsius ? fToC(tMin) : tMin, hi = celsius ? fToC(tMax) : tMax;
  return grid.lines(plotScale(top, base, tMin, tMax, celsius), lineTop === undefined ? top : lineTop,
    lineBase === undefined ? base : lineBase, lo, hi, celsius);
}

/**
 * The scale of a plot from row top to its zero row base whose curve spans tMin .. tMax °F on
 * bytes 0 .. 250, the band on the margin rows (test/c/temp_grid_test.c plot_scale).
 * @param {number} top The plot's top row.
 * @param {number} base Its zero row.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @returns {?Object} The scale.
 */
function plotScale(top, base, tMin, tMax, celsius) {
  return grid.scale(base, MARGIN, base - top - 2 * MARGIN, 250, 0, 250, tMin, tMax, celsius);
}

/**
 * The lines' values in order, "t" or "ts" for a solid line.
 * @param {{lines: !Array<{t: number, solid: boolean}>}} set lines()'s.
 * @returns {string}
 */
function said(set) {
  return set.lines.map((l) => l.t + (l.solid ? 's' : '')).join(' ');
}

/**
 * The lines' numbers in order, "t:ink" or "t:-".
 * @param {{lines: !Array<{t: number, ink: ?number}>}} set lines()'s, after numbers().
 * @returns {string}
 */
function inks(set) {
  return set.lines.map((l) => l.t + ':' + (l.ink === null ? '-' : l.ink)).join(' ');
}

test('the constants are temp_grid.h\'s and graph_style.h\'s', () => {
  ['STEP_C', 'STEP_F', 'SOLID_C', 'SOLID_F', 'MIN_GAP', 'ROW_TOP', 'ROW_BASE', 'INK_H', 'INK_TOP',
    'NUM_GAP', 'EVERY_MAX', 'EDGE', 'GIVE_SIDE', 'GIVE_OVER', 'MAX_LINES', 'F_MAX', 'T_LIMIT']
    .forEach((name) => assert.equal(grid[name], cDefine(HEADER, 'TEMP_GRID_' + name), name));
  assert.match(HEADER, new RegExp('#define\\s+TEMP_GRID_F_MIN\\s+\\(' + grid.F_MIN + '\\)'));
  assert.equal(grid.SIDE.LEFT, cDefine(STYLE, 'GS_GRID_VALUES_LEFT'));
  assert.equal(grid.SIDE.RIGHT, cDefine(STYLE, 'GS_GRID_VALUES_RIGHT'));
  assert.equal(grid.SIDE.BOTH, cDefine(STYLE, 'GS_GRID_VALUES_BOTH'));
  assert.equal(grid.SIDE.OFF, cDefine(STYLE, 'GS_GRID_VALUES_OFF'));
});

test('the scale: the band on the margin rows, a value on its floored row', () => {
  assert.equal(plotScale(0, 60, 40, 40, false), null, 'a flat band');
  assert.equal(plotScale(0, 14, 40, 50, false), null, 'no rows');
  assert.equal(plotScale(0, 60, -160, 50, false), null);
  assert.equal(plotScale(0, 60, 40, 210, false), null);
  let s = plotScale(0, 60, 40, 80, false);
  assert.equal(grid.row(s, 40), 60 - MARGIN);
  assert.equal(grid.row(s, 80), MARGIN);
  assert.equal(grid.row(s, 60), 60 - MARGIN - 23);
  assert.equal(grid.row(s, 90), MARGIN - 11);
  s = plotScale(0, 60, 40, 80, true);
  assert.equal(grid.row(s, 10), 60 - MARGIN - 11);
  assert.equal(grid.row(s, 0), 60 - MARGIN + 10);
  s = grid.scale(100, 7 - Math.floor(50 * 86 / 200), 86, 200, 50, 200, 40, 70, false);
  assert.equal(grid.row(s, 40), 100 - MARGIN);
  assert.equal(grid.row(s, 70), 100 + 14 - 86);
  s = plotScale(0, 100, 20, 60, false);
  for (let y = -20; y <= 120; y++) {
    const from = grid.valueFrom(s, y), to = grid.valueTo(s, y);
    assert.ok(grid.row(s, from) <= y && grid.row(s, from - 1) > y, 'from ' + y);
    assert.ok(grid.row(s, to) >= y && grid.row(s, to + 1) < y, 'to ' + y);
  }
  assert.equal(grid.floorDiv(-7, 2), -4);
  assert.equal(grid.floorDiv(-8, 2), -4);
  assert.equal(grid.ceilDiv(-7, 2), -3);
  assert.equal(grid.ceilDiv(7, 2), 4);
});

test('the lines: their steps, solid lines, rows and order in °C and °F', () => {
  let set = plotLines(0, 200, 14, 86, true);
  assert.equal(set.step, 5);
  assert.equal(said(set), '0s 20s -5 5 -10 10 15 25 30');
  assert.equal(set.dy, 23);
  set = plotLines(0, 40, 14, 86, true);
  assert.equal(set.step, 20, 'doubled twice on a short plot');
  assert.equal(said(set), '0s 20s');
  set = plotLines(0, 200, 20, 60, false);
  assert.equal(said(set), '40s 20 30 50 60', '32 °F has no line');
  set = plotLines(0, 62, -20, 60, false);
  assert.equal(set.step, 20);
  assert.equal(said(set), '0s 40s -20 20 60');
  set = plotLines(0, 40, -20, 60, false);
  assert.equal(said(set), '0s 40s');
  assert.equal(said(plotLines(0, 62, -13, 23, true)), '-20s -5 -10 -15 -25');
  assert.equal(said(plotLines(0, 120, 14, 50, true)), '0s -5 5 -10 10');
  const s = plotScale(0, 60, 14, 32, true);
  assert.equal(said(grid.lines(s, 0, 60, -10, 0, true)), '0s -5 -10');
  assert.equal(said(grid.lines(s, 6, 60, -10, 0, true)), '-5 -10', 'under 2 rows from the top');
  assert.equal(said(grid.lines(s, 0, 55, -10, 0, true)), '0s -5', 'under 3 rows over the zero row');
  assert.equal(said(grid.lines(s, 0, 56, -10, 0, true)), '0s -5 -10');
  assert.equal(grid.lines(s, 0, 4, -10, 0, true).n, 0);
  const s75 = plotScale(0, 120, 14, 75, true);
  assert.equal(said(grid.lines(s75, 0, 120, fToC(14), fToC(75), true)), '0s 20s -5 5 -10 10 15',
    'never above the high (24 °C) or below the low');
  assert.equal(said(grid.lines(s75, 0, 120, -9, 25, true)), '0s 20s -5 5 10 15 25');
  assert.equal(said(grid.lines(s75, 0, 120, 1, 4, true)), '0s 20s', 'no step inside the range: the solid lines');
  assert.equal(said(grid.lines(s75, 0, 120, 0, 0, true)), '0s 20s');
  assert.equal(said(grid.lines(plotScale(0, 40, 14, 86, true), 0, 40, -10, 10, true)), '0s 20s',
    'the doubling counts the solid lines past the range too');
  const steep = grid.lines(grid.scale(200, 7, 1, 250, 0, 1, 0, 199, false), 0, 200, -5000, 5000, false);
  assert.ok(steep.n > 0);
  steep.lines.forEach((l) => assert.ok(Math.abs(l.t) <= grid.T_LIMIT));
});

test('the solid lines past the range show where the rows hold them; a dotted one never', () => {
  assert.equal(said(plotLines(0, 60, 33, 50, true)), '0s 5 10', '0 °C under a low of 1 °C');
  assert.equal(said(plotLines(0, 120, 33, 50, true)), '5 10', 'under the zero row - 3 on a taller plot');
  assert.equal(said(plotLines(0, 60, -4, 31, true)), '0s -20s -5 -10 -15', '0 °C over a high of -1 °C');
  assert.equal(said(plotLines(0, 60, 2, 31, false)), '0s 10 20 30', '0 °F under a low of 2 °F');
  assert.equal(said(plotLines(0, 30, 42, 50, true)), '10', 'never 5 °C under a low of 6 °C');
});

/**
 * THE TWO LINES' pipeline (test/c/temp_grid_test.c widened): the air alone on bytes 0 .. 250 =
 * tMin .. tMax °F on a plot 0 .. base, the margins the inset, the labels the band's ends.
 * @param {number} base The plot's zero row.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @returns {{grid: Object, fit: Object, set: Object}} fit()'s and the lines on its fit.
 */
function widened(base, tMin, tMax, celsius) {
  const lo = celsius ? fToC(tMin) : tMin, hi = celsius ? fToC(tMax) : tMax;
  const w = grid.fit({ lo: 0, hi: 250 }, { top: MARGIN, bottom: MARGIN }, base, 250,
    { gLo: 0, gHi: 250, tMinF: tMin, tMaxF: tMax }, lo, hi, celsius);
  const g = w.grid, f = w.fit;
  const s = g.ok ? grid.scale(base, f.off, f.d, f.span, g.gLo, g.gHi, g.tMinF, g.tMaxF, celsius) : null;
  return { grid: g, fit: f, set: s ? grid.lines(s, 0, base, g.low, g.high, celsius) : { n: 0, lines: [] } };
}

test('two lines at least: the range and the fit widen to the nearest line past the low or the high', () => {
  let w = widened(200, 54, 58, true);   // 12.4 .. 14.2 °C
  assert.deepEqual([w.grid.ends, w.grid.low, w.grid.high], [3, 10, 15], 'none between: both ends');
  assert.equal(said(w.set), '10 15');
  assert.equal(w.fit.span, 313 + 250);
  assert.equal(said(widened(40, 54, 58, true).set), '10 15', 'a short plot');
  w = widened(200, 53, 57, false);
  assert.deepEqual([w.grid.low, w.grid.high], [50, 60]);
  assert.equal(said(w.set), '50 60');
  w = widened(120, 46, 54, true);   // 8 .. 12 °C: 10 shows, 5 and 15 as near
  assert.deepEqual([w.grid.ends, w.grid.low, w.grid.high], [1, 5, 12], 'the lower on a tie');
  assert.equal(said(w.set), '5 10');
  w = widened(120, 48, 55, true);   // 9 .. 13 °C
  assert.deepEqual([w.grid.ends, w.grid.low, w.grid.high], [2, 9, 15], 'the nearer, past the high');
  w = widened(100, 33, 41, true);   // the owner's 0.6 .. 5 °C
  assert.deepEqual([w.grid.ends, w.grid.low, w.grid.high], [1, 0, 5]);
  assert.equal(said(w.set), '0s 5');
  w = widened(38, 33, 39, true);    // 0 °C shows past the low: the high widens to 5
  assert.deepEqual([w.grid.ends, w.grid.low, w.grid.high], [2, 1, 5]);
  assert.equal(said(w.set), '0s 5');
  w = widened(120, 41, 59, true);   // 5 .. 15 °C: two show, nothing widens
  assert.equal(w.grid.ends, 0);
  assert.deepEqual(w.fit, grid.fitRange(0, 250, { top: MARGIN, bottom: MARGIN }, 120, 250));
  assert.equal(widened(4, 54, 58, true).grid.ends, 0, 'no rows');
  assert.equal(said(widened(20, 54, 58, true).set), '20s 10', 'the step decided once on the widened scale');
  assert.equal(grid.byte(0, 250, 54, 58, 15, true, true), 313);
  assert.equal(grid.byte(0, 250, 33, 41, 0, true, false), -32);
  assert.equal(grid.byte(0, 250, 40, 80, 61, false, false), 131);
});

test('a flat band: one °F a byte through the curve, which lands between the lines either side', () => {
  assert.deepEqual(grid.flatBand({ gLo: 125, gHi: 125, tMinF: 50, tMaxF: 50 }, 125, 125),
    { gLo: 125, gHi: 126, tMinF: 50, tMaxF: 51 });
  assert.deepEqual(grid.flatBand({ gLo: 255, gHi: 255, tMinF: 50, tMaxF: 50 }, 255, 255),
    { gLo: 254, gHi: 255, tMinF: 49, tMaxF: 50 });
  assert.equal(grid.flatBand({ gLo: 0, gHi: 250, tMinF: 40, tMaxF: 60 }, 125, 125), null);
  assert.equal(grid.flatBand({ gLo: 125, gHi: 125, tMinF: 50, tMaxF: 50 }, 100, 140), null);
  [40, 200].forEach((base) => {
    const w = grid.fit({ lo: 125, hi: 125 }, { top: MARGIN, bottom: MARGIN }, base, 250,
      { gLo: 125, gHi: 125, tMinF: 50, tMaxF: 50 }, 10, 10, true);
    assert.deepEqual([w.grid.ends, w.grid.low, w.grid.high, w.fit.span], [3, 5, 15, 18], base + ' rows');
    const s = grid.scale(base, w.fit.off, w.fit.d, w.fit.span, w.grid.gLo, w.grid.gHi, w.grid.tMinF,
      w.grid.tMaxF, true);
    assert.equal(said(grid.lines(s, 0, base, 5, 15, true)), '5 10 15');
    assert.equal(base - (w.fit.off + Math.trunc(125 * w.fit.d / w.fit.span)), grid.row(s, 10), 'the curve on 10');
  });
});

test('the numbers: rhythm, placement, sides and giving way', () => {
  assert.deepEqual([20, 19, 10, 9, 32767].map(grid.every), [1, 2, 2, 4, 1]);
  assert.equal(grid.from([{ t: 0, solid: true }, { t: 20, solid: true }, { t: -5, solid: false }]), 0);
  assert.equal(grid.from([{ t: -20, solid: true }, { t: -5, solid: false }]), -20);
  assert.equal(grid.from([{ t: 5, solid: false }, { t: 10, solid: false }]), 5);
  let set = plotLines(0, 200, 14, 86, true);
  assert.equal(grid.numbers(set, 0, 200), 8);
  assert.equal(inks(set), '0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:1',
    "-10's ink would reach the zero row");
  set = plotLines(0, 200, 14, 86, true, 3, 200);
  grid.numbers(set, 3, 200);
  assert.equal(inks(set), '0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:-');
  set = plotLines(0, 80, 14, 50, true);
  assert.equal(set.dy, 16);
  grid.numbers(set, 0, 80);
  assert.equal(inks(set), '0:34 -5:- 5:- -10:- 10:1', 'every other line, from 0');
  set = plotLines(0, 50, 14, 50, true);
  assert.equal(set.dy, 9);
  grid.numbers(set, 0, 50);
  assert.equal(inks(set), '0:19 -5:- 5:- -10:- 10:-', 'every fourth line');
  set = plotLines(0, 70, -40, 4, true);
  grid.numbers(set, 0, 70);
  assert.equal(inks(set), '-20:12 -40:- -25:- -30:35 -35:-', 'from the solid line');
  const tight = { n: 3, step: 40, dy: 20, lines: [{ t: 0, y: 50, solid: true },
    { t: 40, y: 30, solid: true }, { t: 80, y: 36, solid: false }] };
  grid.numbers(tight, 0, 100);
  assert.equal(inks(tight), '0:44 40:24 80:-');
  assert.equal(grid.numbers({ n: 0, step: 5, dy: 32767, lines: [] }, 0, 100), 0);

  assert.deepEqual(grid.xs(grid.SIDE.LEFT, 20, 200, 12), [22]);
  assert.deepEqual(grid.xs(grid.SIDE.RIGHT, 20, 200, 12), [186]);
  assert.deepEqual(grid.xs(grid.SIDE.BOTH, -9, 200, 12), [-7, 186]);
  assert.deepEqual(grid.xs(grid.SIDE.OFF, 20, 200, 12), []);

  const hi = [{ x0: 100, x1: 112, inkTop: 40, inkH: 14 }];
  assert.equal(grid.givesWay(20, 12, 40, hi), false);
  assert.equal(grid.givesWay(100, 12, 40, []), false);
  assert.equal(grid.givesWay(100, 12, 40, hi), true);
  assert.equal(grid.givesWay(86, 12, 40, hi), false);
  assert.equal(grid.givesWay(87, 12, 40, hi), true);
  assert.equal(grid.givesWay(114, 12, 40, hi), false);
  assert.equal(grid.givesWay(113, 12, 40, hi), true);
  assert.equal(grid.givesWay(100, 12, 23, hi), false);
  assert.equal(grid.givesWay(100, 12, 24, hi), true);
  assert.equal(grid.givesWay(100, 12, 57, hi), false);
  assert.equal(grid.givesWay(100, 12, 56, hi), true);
});
