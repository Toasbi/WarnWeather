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
  assert.equal(grid.lines(s75, 0, 120, 1, 4, true).n, 0);
  assert.equal(said(grid.lines(s75, 0, 120, 0, 0, true)), '0s');
  assert.equal(said(grid.lines(plotScale(0, 40, 14, 86, true), 0, 40, -10, 10, true)), '0s',
    'the doubling counts only the lines inside the range');
  const steep = grid.lines(grid.scale(200, 7, 1, 250, 0, 1, 0, 199, false), 0, 200, -5000, 5000, false);
  assert.ok(steep.n > 0);
  steep.lines.forEach((l) => assert.ok(Math.abs(l.t) <= grid.T_LIMIT));
});

test('the numbers: rhythm, placement, sides and giving way', () => {
  assert.deepEqual([17, 16, 9, 8, 32767].map(grid.every), [1, 2, 2, 4, 1]);
  assert.equal(grid.from([{ t: 0, solid: true }, { t: 20, solid: true }, { t: -5, solid: false }]), 0);
  assert.equal(grid.from([{ t: -20, solid: true }, { t: -5, solid: false }]), -20);
  assert.equal(grid.from([{ t: 5, solid: false }, { t: 10, solid: false }]), 5);
  let set = plotLines(0, 200, 14, 86, true);
  assert.equal(grid.numbers(set, 0, 200), 9);
  assert.equal(inks(set), '0:142 20:49 -5:165 5:119 -10:188 10:95 15:72 25:26 30:2');
  set = plotLines(0, 200, 14, 86, true, 3, 200);
  grid.numbers(set, 3, 200);
  assert.equal(inks(set), '0:142 20:49 -5:165 5:119 -10:188 10:95 15:72 25:26 30:-');
  set = plotLines(0, 50, 14, 50, true);
  assert.equal(set.dy, 9);
  grid.numbers(set, 0, 50);
  assert.equal(inks(set), '0:20 -5:- 5:- -10:38 10:2', 'every other line, from 0');
  set = plotLines(0, 70, -40, 4, true);
  grid.numbers(set, 0, 70);
  assert.equal(inks(set), '-20:13 -40:58 -25:- -30:36 -35:-', 'from the solid line');
  const tight = { n: 3, step: 40, dy: 17, lines: [{ t: 0, y: 50, solid: true },
    { t: 40, y: 33, solid: true }, { t: 80, y: 34, solid: false }] };
  grid.numbers(tight, 0, 100);
  assert.equal(inks(tight), '0:45 40:28 80:-');
  assert.equal(grid.numbers({ n: 0, step: 5, dy: 32767, lines: [] }, 0, 100), 0);

  assert.deepEqual(grid.xs(grid.SIDE.LEFT, 20, 200, 12), [22]);
  assert.deepEqual(grid.xs(grid.SIDE.RIGHT, 20, 200, 12), [186]);
  assert.deepEqual(grid.xs(grid.SIDE.BOTH, -9, 200, 12), [-7, 186]);
  assert.deepEqual(grid.xs(grid.SIDE.OFF, 20, 200, 12), []);

  const hi = [{ x0: 100, x1: 112, inkTop: 40, inkH: 11 }];
  assert.equal(grid.givesWay(20, 12, 40, hi), false);
  assert.equal(grid.givesWay(100, 12, 40, []), false);
  assert.equal(grid.givesWay(100, 12, 40, hi), true);
  assert.equal(grid.givesWay(86, 12, 40, hi), false);
  assert.equal(grid.givesWay(87, 12, 40, hi), true);
  assert.equal(grid.givesWay(114, 12, 40, hi), false);
  assert.equal(grid.givesWay(113, 12, 40, hi), true);
  assert.equal(grid.givesWay(100, 12, 26, hi), false);
  assert.equal(grid.givesWay(100, 12, 27, hi), true);
  assert.equal(grid.givesWay(100, 12, 54, hi), false);
  assert.equal(grid.givesWay(100, 12, 53, hi), true);
});
