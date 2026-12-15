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
const PAD = readC('src/c/appendix/temp_axis_pad.h');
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
 * The low and the high the labels print for a curve spanning tMin .. tMax °F, in the display unit
 * (test/c/temp_grid_test.c s_lo, s_hi).
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @returns {{lo: number, hi: number}}
 */
function labels(tMin, tMax, celsius) {
  return celsius ? { lo: fToC(tMin), hi: fToC(tMax) } : { lo: tMin, hi: tMax };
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
  const l = labels(tMin, tMax, celsius);
  return grid.lines(plotScale(top, base, tMin, tMax, celsius), lineTop === undefined ? top : lineTop,
    lineBase === undefined ? base : lineBase, l.lo, l.hi, celsius);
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
 * The lines' values in order, "t" or "td" for a dashed line.
 * @param {{lines: !Array<{t: number, dashed: boolean}>}} set lines()'s.
 * @returns {string}
 */
function said(set) {
  return set.lines.map((l) => l.t + (l.dashed ? 'd' : '')).join(' ');
}

/**
 * The lines' numbers in order, "t:ink" or "t:-".
 * @param {{lines: !Array<{t: number, ink: ?number}>}} set lines()'s, after numbers().
 * @returns {string}
 */
function inks(set) {
  return set.lines.map((l) => l.t + ':' + (l.ink === null ? '-' : l.ink)).join(' ');
}

test('the constants are temp_grid.h\'s, temp_axis_pad.h\'s and graph_style.h\'s', () => {
  ['STEP_C', 'STEP_F', 'DASHED_C', 'DASHED_F', 'MIN_GAP', 'ROW_TOP', 'ROW_BASE', 'DOT_EVERY',
    'DASH_ON', 'DASH_OFF', 'INK_H', 'INK_TOP', 'INK_H_SMALL', 'INK_TOP_SMALL', 'SMALL_DAYS', 'NUM_GAP',
    'OUTLINE', 'EVERY_MAX', 'EDGE', 'GIVE_SIDE', 'GIVE_OVER', 'MAX_LINES', 'F_MAX', 'T_LIMIT']
    .forEach((name) => assert.equal(grid[name], cDefine(HEADER, 'TEMP_GRID_' + name), name));
  assert.equal(grid.CURVE_MIN, cDefine(PAD, 'TEMP_AXIS_CURVE_MIN'), 'CURVE_MIN');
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

test('the lines: their steps, dashed lines, rows and order in °C and °F', () => {
  let set = plotLines(0, 200, 14, 86, true);
  assert.equal(set.step, 5);
  assert.equal(said(set), '0d 20d -5 5 -10 10 15 25 30');
  assert.equal(set.dy, 23);
  set = plotLines(0, 40, 14, 86, true);
  assert.equal(set.step, 20, 'doubled twice on a short plot');
  assert.equal(said(set), '0d 20d');
  set = plotLines(0, 200, 20, 60, false);
  assert.equal(said(set), '40d 20 30 50 60', '32 °F has no line');
  set = plotLines(0, 62, -20, 60, false);
  assert.equal(set.step, 20);
  assert.equal(said(set), '0d 40d -20 20 60');
  set = plotLines(0, 40, -20, 60, false);
  assert.equal(said(set), '0d 40d');
  assert.equal(said(plotLines(0, 62, -13, 23, true)), '-20d -5 -10 -15 -25');
  assert.equal(said(plotLines(0, 120, 14, 50, true)), '0d -5 5 -10 10');
  const s = plotScale(0, 60, 14, 32, true);
  assert.equal(said(grid.lines(s, 0, 60, -10, 0, true)), '0d -5 -10');
  assert.equal(said(grid.lines(s, 6, 60, -10, 0, true)), '-5 -10', 'under 2 rows from the top');
  assert.equal(said(grid.lines(s, 0, 55, -10, 0, true)), '0d -5', 'under 3 rows over the zero row');
  assert.equal(said(grid.lines(s, 0, 56, -10, 0, true)), '0d -5 -10');
  assert.equal(grid.lines(s, 0, 4, -10, 0, true).n, 0);
  const s75 = plotScale(0, 120, 14, 75, true);
  assert.equal(said(grid.lines(s75, 0, 120, fToC(14), fToC(75), true)), '0d 20d -5 5 -10 10 15',
    'never above the high (24 °C) or below the low');
  assert.equal(said(grid.lines(s75, 0, 120, -9, 25, true)), '0d 20d -5 5 10 15 25');
  assert.equal(said(grid.lines(s75, 0, 120, 1, 4, true)), '0d 20d', 'no step inside the range: the dashed lines');
  assert.equal(said(grid.lines(s75, 0, 120, 0, 0, true)), '0d 20d');
  assert.equal(said(grid.lines(plotScale(0, 40, 14, 86, true), 0, 40, -10, 10, true)), '0d 20d',
    'the doubling counts the dashed lines past the range too');
  const steep = grid.lines(grid.scale(200, 7, 1, 250, 0, 1, 0, 199, false), 0, 200, -5000, 5000, false);
  assert.ok(steep.n > 0);
  steep.lines.forEach((l) => assert.ok(Math.abs(l.t) <= grid.T_LIMIT));
});

test('the dashed lines past the range show where the rows hold them; a dotted one never', () => {
  assert.equal(said(plotLines(0, 60, 33, 50, true)), '0d 5 10', '0 °C under a low of 1 °C');
  assert.equal(said(plotLines(0, 120, 33, 50, true)), '5 10', 'under the zero row - 3 on a taller plot');
  assert.equal(said(plotLines(0, 60, -4, 31, true)), '0d -20d -5 -10 -15', '0 °C over a high of -1 °C');
  assert.equal(said(plotLines(0, 60, 2, 31, false)), '0d 10 20 30', '0 °F under a low of 2 °F');
  assert.equal(said(plotLines(0, 30, 42, 50, true)), '10', 'never 5 °C under a low of 6 °C');
});

/**
 * The pipeline a graph with grid lines takes (test/c/temp_grid_test.c pipeline): the air alone on
 * bytes 0 .. 250 = tMin .. tMax °F on a plot 0 .. base, its margins m, the labels the band's ends,
 * the fit THE ONE LINE gives, or with the numbers' ink fitInk THE ONE NUMBER (fitOne), with second
 * THE SECOND LINE after them (fit, the watch's whole fit), the lines on it, their numbers placed by
 * ink (none: 0).
 * @param {boolean} second THE SECOND LINE too.
 * @param {number} base The plot's zero row.
 * @param {{top: number, bottom: number}} m The margins.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @param {number} fitInk The numbers' ink the fit counts by.
 * @param {number} ink The ink the numbers are placed by.
 * @returns {{grid: Object, fit: Object, set: Object, placed: number}}
 */
function pipeline(second, base, m, tMin, tMax, celsius, fitInk, ink) {
  const l = labels(tMin, tMax, celsius);
  const w = (second ? grid.fit : grid.fitOne)({ lo: 0, hi: 250 }, m, base, 250,
    { gLo: 0, gHi: 250, tMinF: tMin, tMaxF: tMax }, l.lo, l.hi, celsius, fitInk);
  const g = w.grid, f = w.fit;
  const s = g.ok ? grid.scale(base, f.off, f.d, f.span, g.gLo, g.gHi, g.tMinF, g.tMaxF, celsius) : null;
  const set = s ? grid.lines(s, 0, base, g.low, g.high, celsius) : { n: 0, lines: [] };
  return { grid: g, fit: f, set: set, placed: ink ? grid.numbers(set, 0, base, ink) : 0 };
}

/**
 * THE ONE LINE's and THE ONE NUMBER's pipeline (pipeline(), without THE SECOND LINE).
 * @param {number} base The plot's zero row.
 * @param {{top: number, bottom: number}} m The margins.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @param {number} fitInk The numbers' ink the fit counts by.
 * @param {number} ink The ink the numbers are placed by.
 * @returns {{grid: Object, fit: Object, set: Object, placed: number}}
 */
function numbered(base, m, tMin, tMax, celsius, fitInk, ink) {
  return pipeline(false, base, m, tMin, tMax, celsius, fitInk, ink);
}

/**
 * The whole pipeline, THE SECOND LINE with it, the numbers placed in the ink they are fitted by
 * (test/c/temp_grid_test.c drawn).
 * @param {number} base The plot's zero row.
 * @param {{top: number, bottom: number}} m The margins.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @param {number} ink The numbers' ink; 0 while they are off.
 * @returns {{grid: Object, fit: Object, set: Object, placed: number}}
 */
function drawn(base, m, tMin, tMax, celsius, ink) {
  return pipeline(true, base, m, tMin, tMax, celsius, ink, ink);
}

/**
 * THE ONE LINE's pipeline (test/c/temp_grid_test.c widened): numbered() on the inset's margins,
 * without numbers.
 * @param {number} base The plot's zero row.
 * @param {number} tMin TEMP_MIN, °F.
 * @param {number} tMax TEMP_MAX, °F.
 * @param {boolean} celsius Values in °C.
 * @returns {{grid: Object, fit: Object, set: Object, placed: number}} fitOne()'s and the lines on
 *     its fit.
 */
function widened(base, tMin, tMax, celsius) {
  return numbered(base, { top: MARGIN, bottom: MARGIN }, tMin, tMax, celsius, 0, 0);
}

/**
 * The curve's own fit on the margins m of a plot base rows tall, as with Grid lines off
 * (test/c/temp_grid_test.c own_fit).
 * @param {{top: number, bottom: number}} m The margins.
 * @param {number} base The plot's zero row.
 * @returns {{off: number, d: number, span: number, rows: number}} fitRange()'s.
 */
function ownFit(m, base) {
  return grid.fitRange(0, 250, m, base, 250);
}

/**
 * The screen row the curve's byte b stands on, on fit f in a plot whose zero row is base
 * (test/c/temp_grid_test.c curve_row; temp_axis_pad.h temp_axis_rows without its hold).
 * @param {{off: number, d: number, span: number}} f The fit.
 * @param {number} base The plot's zero row.
 * @param {number} b The byte.
 * @returns {number}
 */
function curveRow(f, base, b) {
  return base - (f.off + Math.trunc(b * f.d / f.span));
}

test('one line: where the curve\'s own fit shows a line, nothing widens (the owner, 14 Dec)', () => {
  const m = { top: MARGIN, bottom: MARGIN };
  // Miami: a 24 h graph, 24 .. 27 °C (75 .. 81 °F), on emery's 24-hour plot (62 rows).
  let w = widened(62, 75, 81, true);
  assert.deepEqual([w.grid.low, w.grid.high], [24, 27], 'the labels\' range');
  assert.deepEqual(w.fit, ownFit(m, 62), 'the fit as with Grid lines off');
  assert.equal(said(w.set), '25');
  assert.equal(w.set.lines[0].y, 39);
  w = widened(120, 46, 54, true);   // 8 .. 12 °C: 10 shows
  assert.deepEqual([w.grid.low, w.grid.high], [8, 12]);
  assert.deepEqual(w.fit, ownFit(m, 120));
  assert.equal(said(w.set), '10');
  assert.equal(said(widened(120, 48, 55, true).set), '10', '9 .. 13 °C');
  w = widened(100, 33, 41, true);   // the owner's 0.6 .. 5 °C: 5 on the top margin row
  assert.deepEqual([w.grid.low, w.grid.high], [1, 5]);
  assert.equal(said(w.set), '5');
  w = widened(38, 33, 39, true);    // 0 °C shows past the low of 1 °C: a line too
  assert.deepEqual([w.grid.low, w.grid.high], [1, 4]);
  assert.equal(said(w.set), '0d');
  w = widened(120, 41, 59, true);   // 5 .. 15 °C
  assert.deepEqual([w.grid.low, w.grid.high], [5, 15]);
  assert.deepEqual(w.fit, ownFit(m, 120));
  assert.equal(said(w.set), '5 10 15');
  w = widened(4, 54, 58, true);
  assert.deepEqual([w.grid.low, w.grid.high], [12, 14], 'no rows');
});

test('one line: where it shows none, the nearer end widens to exactly one, never both', () => {
  let w = widened(62, 79, 84, true);   // 26 .. 29 °C: 25 and 30 both 1 past
  assert.deepEqual([w.grid.low, w.grid.high], [25, 29], 'the lower on a tie');
  assert.equal(said(w.set), '25');
  assert.equal(w.set.lines[0].y, 62 - MARGIN + 1, 'a row past its margin row');
  assert.equal(w.fit.span, 350);
  w = widened(62, 79, 82, true);       // 26 .. 28 °C: 25 nearer
  assert.deepEqual([w.grid.low, w.grid.high], [25, 28]);
  w = widened(200, 54, 58, true);      // 12.4 .. 14.2 °C: 15 nearer
  assert.deepEqual([w.grid.low, w.grid.high], [12, 15], 'the nearer, past the high');
  assert.equal(said(w.set), '15');
  assert.ok(w.set.lines[0].y >= MARGIN && w.set.lines[0].y <= MARGIN + 1, 'on its margin row or a row inside');
  assert.equal(w.fit.span, 313);
  assert.equal(said(widened(40, 54, 58, true).set), '15', 'a short plot');
  w = widened(200, 53, 57, false);     // 50 and 60 both 3 past
  assert.deepEqual([w.grid.low, w.grid.high], [50, 57]);
  assert.equal(said(w.set), '50');
  w = widened(20, 54, 58, true);
  assert.deepEqual([w.grid.low, w.grid.high], [12, 15], 'the shortest plots too');
  assert.equal(said(w.set), '15');
  assert.equal(grid.byte(0, 250, 54, 58, 15, true, true), 313);
  assert.equal(grid.byte(0, 250, 33, 41, 0, true, false), -32);
  assert.equal(grid.byte(0, 250, 40, 80, 61, false, false), 131);
});

test('one line over many plots: kept where a line shows, else one end to one line', () => {
  const m = { top: MARGIN, bottom: MARGIN };
  let kept = 0, moved = 0;
  [false, true].forEach((celsius) => {
    const step = celsius ? grid.STEP_C : grid.STEP_F;
    for (let base = 20; base <= 228; base += 13) {
      for (let tMin = -40; tMin <= 100; tMin += 7) {
        for (let span = 1; span <= 12; span++) {
          const w = widened(base, tMin, tMin + span, celsius);
          if (!w.grid.ok) { continue; }
          const { lo, hi } = labels(tMin, tMin + span, celsius);
          const own = plotLines(0, base, tMin, tMin + span, celsius);
          const at = celsius + ' ' + base + ' ' + tMin + '..' + (tMin + span);
          const unwidened = w.grid.low === lo && w.grid.high === hi;
          if (own.n > 0 || unwidened) {
            kept++;
            assert.ok(own.n > 0 && unwidened, at);
            assert.deepEqual(w.fit, ownFit(m, base), at);
            continue;
          }
          moved++;
          const under = (grid.ceilDiv(lo, step) - 1) * step, over = (grid.floorDiv(hi, step) + 1) * step;
          const low = lo - under <= over - hi;
          assert.deepEqual([w.grid.low, w.grid.high], low ? [under, hi] : [lo, over], at);
          assert.equal(w.set.lines.filter((l) => l.t >= w.grid.low && l.t <= w.grid.high).length, 1, at);
        }
      }
    }
  });
  assert.ok(kept > 500 && moved > 500, kept + ' kept, ' + moved + ' widened');
});

test("the numbers' margins: the rows a number needs with its line on a margin row", () => {
  const inset = { top: MARGIN, bottom: MARGIN };
  assert.deepEqual(grid.margins(inset, grid.INK_H), { top: 7, bottom: 9 }, 'Gothic 24: 7 over, 9 under');
  assert.deepEqual(grid.margins(inset, grid.INK_H_SMALL), { top: 7, bottom: 7 }, 'Gothic 18: 6 over, 7 under');
  assert.deepEqual(grid.margins({ top: 0, bottom: 0 }, grid.INK_H), { top: 7, bottom: 9 });
  assert.deepEqual(grid.margins({ top: 0, bottom: 0 }, grid.INK_H_SMALL), { top: 6, bottom: 7 });
  // A line on either margin row: its number's ink and its outline inside the plot, the outline
  // over the zero row (the axis line). A row further out its ink still fits, but its outline
  // would stand on the axis line or over the plot: it is left out.
  [grid.INK_H, grid.INK_H_SMALL].forEach((ink) => {
    const rows = grid.margins({ top: 0, bottom: 0 }, ink), base = 100;
    const set = { n: 2, step: 40, dy: base - rows.bottom - rows.top, lines: [
      { t: 0, y: base - rows.bottom, ink: null, dashed: true }, { t: 40, y: rows.top, ink: null, dashed: true }] };
    assert.equal(grid.numbers(set, 0, base, ink), 2);
    assert.deepEqual([set.lines[0].ink + ink - 1 + grid.OUTLINE, set.lines[1].ink - grid.OUTLINE], [base - 1, 0]);
    set.lines[0].y = base - rows.bottom + 1;
    assert.equal(grid.numbers(set, 0, base, ink), 1);
    assert.equal(inks(set), '0:- 40:' + set.lines[1].ink, 'its outline on the axis line: left out');
    set.lines[0].y = base - rows.bottom;
    set.lines[1].y = rows.top - 1;
    assert.equal(grid.numbers(set, 0, base, ink), 1);
    assert.equal(set.lines[1].ink, null, 'its outline over the plot: left out');
  });
  assert.deepEqual(grid.margins({ top: MARGIN, bottom: 24 }, grid.INK_H), { top: 7, bottom: 24 }, 'anchored');
  assert.deepEqual(grid.margins(inset, 0), inset, 'Grid line values Off');
  assert.deepEqual(grid.margins(inset), inset, 'no ink given');
});

test('one number: where the fit THE ONE LINE gives prints one, it stays (the owner, 14 Dec)', () => {
  const m = { top: MARGIN, bottom: MARGIN };
  // Oslo, 11 Dec: a 24 h graph in °F, the high 31 and the low 22, a plot of 62 rows.
  let w = numbered(62, m, 22, 31, false, grid.INK_H, grid.INK_H);
  assert.equal(w.placed, 1);
  assert.equal(inks(w.set), '30:7');
  assert.deepEqual([w.grid.low, w.grid.high], [22, 31], 'the labels\' range');
  assert.deepEqual(w.fit, ownFit(m, 62), 'the fit as with Grid lines off');
  w = numbered(62, m, 22, 31, false, grid.INK_H_SMALL, grid.INK_H_SMALL);
  assert.equal(inks(w.set), '30:8', 'Gothic 18');
  assert.deepEqual(w.fit, ownFit(m, 62));
  w = numbered(62, m, 22, 31, true, grid.INK_H, grid.INK_H);   // the same day in °C
  assert.equal(inks(w.set), '0:- -5:44');
  assert.deepEqual(w.fit, ownFit(m, 62));
  // Miami, 14 Dec.
  w = numbered(62, m, 75, 81, true, grid.INK_H, grid.INK_H);
  assert.equal(inks(w.set), '25:33');
  assert.deepEqual(w.fit, ownFit(m, 62));
  assert.equal(inks(numbered(62, m, 75, 81, true, grid.INK_H_SMALL, grid.INK_H_SMALL).set), '25:34');
  // Lines too near for a number each, one printing: the fit stays.
  w = numbered(46, m, 50, 78, true, grid.INK_H, grid.INK_H);
  assert.deepEqual([w.grid.low, w.grid.high], [10, 26]);
  assert.equal(inks(w.set), '20:13 10:- 15:- 25:-');
  w = numbered(46, m, 23, 38, false, grid.INK_H, grid.INK_H);
  assert.deepEqual([w.grid.low, w.grid.high], [23, 38]);
  assert.equal(inks(w.set), '40:- 30:19');
  // The shortest graph's 33 rows and the Daily summary's 20 (Gothic 18).
  assert.equal(inks(numbered(33, m, 22, 31, false, grid.INK_H, grid.INK_H).set), '30:4');
  assert.deepEqual(numbered(20, m, 22, 31, false, grid.INK_H_SMALL, grid.INK_H_SMALL).fit, ownFit(m, 20));
  // An anchored bottom edge keeps its margin.
  w = numbered(111, { top: MARGIN, bottom: 24 }, 22, 31, false, grid.INK_H, grid.INK_H);
  assert.equal(inks(w.set), '30:10');
  w = numbered(111, { top: MARGIN, bottom: 24 }, 79, 84, true, grid.INK_H, grid.INK_H);
  assert.deepEqual([w.grid.low, w.grid.high], [25, 29]);
  assert.equal(inks(w.set), '25:82', "THE ONE LINE's 25, a row past the margin row");
  // THE FLAT BAND with numbers: both ends, to 5 and 15; 15's number prints, so that fit stays.
  const band = { gLo: 125, gHi: 125, tMinF: 50, tMaxF: 50 };
  const flat = grid.fit({ lo: 125, hi: 125 }, m, 40, 250, band, 10, 10, true, grid.INK_H);
  assert.deepEqual(flat.fit, grid.fit({ lo: 125, hi: 125 }, m, 40, 250, band, 10, 10, true).fit);
  assert.deepEqual([flat.grid.low, flat.grid.high], [5, 15]);
  const fs = grid.scale(40, flat.fit.off, flat.fit.d, flat.fit.span, flat.grid.gLo, flat.grid.gHi, flat.grid.tMinF,
    flat.grid.tMaxF, true);
  const fset = grid.lines(fs, 0, 40, flat.grid.low, flat.grid.high, true);
  assert.equal(grid.numbers(fset, 0, 40, grid.INK_H), 1);
  assert.equal(inks(fset), '5:- 10:- 15:1');
});

test("one number: where it prints none, the numbers' margins make room for one", () => {
  const m = { top: MARGIN, bottom: MARGIN }, mn = grid.margins(m, grid.INK_H);
  // 26 .. 29 °C: THE ONE LINE's 25, a row past its margin row, has no room for its number; on the
  // numbers' margins the low widens to 25 on its margin row, and it prints.
  assert.equal(inks(numbered(62, m, 79, 84, true, 0, grid.INK_H).set), '25:-');
  let w = numbered(62, m, 79, 84, true, grid.INK_H, grid.INK_H);
  assert.equal(w.placed, 1);
  assert.deepEqual([w.grid.low, w.grid.high], [25, 29]);
  assert.equal(inks(w.set), '25:47');
  assert.equal(w.set.lines[0].y, 62 - mn.bottom, 'on its margin row: the exact fit');
  assert.equal(curveRow(w.fit, 62, 250), mn.top, 'the curve up to the top margin row');
  // In Gothic 18 too: on THE ONE LINE's fit 25 stands a row past its margin row, its number's
  // outline on the axis line; on the numbers' margins, the inset's 7 rows there, the exact fit puts
  // 25 on its margin row, where it prints.
  assert.equal(inks(numbered(62, m, 79, 84, true, 0, grid.INK_H_SMALL).set), '25:-');
  w = numbered(62, m, 79, 84, true, grid.INK_H_SMALL, grid.INK_H_SMALL);
  assert.equal(inks(w.set), '25:50');
  assert.equal(w.set.lines[0].y, 62 - MARGIN, 'on its margin row: the exact fit');
  // 25 .. 28 °C: 25 shows on its margin row, its number too near the zero row: the numbers'
  // margins lift it, nothing widens.
  assert.equal(inks(numbered(62, m, 77, 82, true, 0, grid.INK_H).set), '25:-');
  w = numbered(62, m, 77, 82, true, grid.INK_H, grid.INK_H);
  assert.deepEqual([w.grid.low, w.grid.high], [25, 28]);
  assert.deepEqual(w.fit, ownFit(mn, 62));
  assert.equal(inks(w.set), '25:47');
  assert.deepEqual(numbered(62, m, 77, 82, true, grid.INK_H_SMALL, grid.INK_H_SMALL).fit, ownFit(m, 62),
    'Gothic 18: the own fit');
  // A dashed line past the low, its number too near the zero row: the low widens to it.
  w = numbered(38, m, 33, 39, true, grid.INK_H, grid.INK_H);
  assert.deepEqual([w.grid.low, w.grid.high], [0, 4]);
  assert.equal(inks(w.set), '0:23');
  w = numbered(38, m, 33, 39, true, grid.INK_H_SMALL, grid.INK_H_SMALL);
  assert.deepEqual([w.grid.low, w.grid.high], [0, 4]);
  assert.equal(inks(w.set), '0:26');
  const counted = grid.fitOn({ lo: 0, hi: 250 }, m, 38, 250, { gLo: 0, gHi: 250, tMinF: 33, tMaxF: 39 }, false, 1, 4,
    true, grid.INK_H_SMALL);
  assert.deepEqual([counted.grid.low, counted.grid.high, counted.placed], [0, 4, 1], 'the widening counts numbers');
  // SHORT GRAPHS: on 20 rows the numbers' margins would leave the curve 4 rows: no number, the
  // fit THE ONE LINE's; on 22 rows they leave it 6.
  w = numbered(20, m, 77, 82, true, grid.INK_H, grid.INK_H);
  assert.equal(w.placed, 0);
  assert.deepEqual(w.fit, numbered(20, m, 77, 82, true, 0, grid.INK_H).fit);
  w = numbered(22, m, 77, 82, true, grid.INK_H, grid.INK_H);
  assert.equal(inks(w.set), '25:7');
  assert.equal(w.fit.d, 22 - mn.top - mn.bottom);
});

test("one number: its outline stays off the zero row's axis line (the code review, 14 Dec)", () => {
  // 24.9 .. 27 °C, which the phone sends as 77 .. 81 °F, with the rain bars anchoring the bottom
  // edge of a plot of 64 rows, whose margin there is 8 rows (temp_axis_pad.h temp_axis_margin:
  // 64 * 64 / 512). 25 stands on that margin row, 8 rows over the zero row, where its Gothic 24
  // number's outline would stand on the axis line: it doesn't print there. On the numbers' margins
  // 25 stands a row higher, and its number prints, its outline over the axis line.
  const bars = { top: MARGIN, bottom: 8 };
  let w = numbered(64, bars, 77, 81, true, 0, grid.INK_H);
  assert.equal(inks(w.set), '25:-');
  assert.equal(w.set.lines[0].y, 64 - bars.bottom);
  w = numbered(64, bars, 77, 81, true, grid.INK_H, grid.INK_H);
  assert.equal(inks(w.set), '25:49');
  assert.equal(w.set.lines[0].ink + grid.INK_H - 1 + grid.OUTLINE, 64 - 1, 'the outline over the axis line');
  assert.deepEqual([w.grid.low, w.grid.high], [25, 27]);
  assert.deepEqual(w.fit, ownFit(grid.margins(bars, grid.INK_H), 64));
});

test("choose: the first try, or the numbers' margins where they print a number (the preview's too)", () => {
  const m = { top: MARGIN, bottom: MARGIN };
  /**
   * A try that prints `first` numbers on THE ONE LINE and `numbered` on THE ONE NUMBER, and the
   * margins and ink of each call to it.
   * @param {number} first What THE ONE LINE's try prints.
   * @param {number} numbered What THE ONE NUMBER's prints.
   * @returns {{attempt: function(Object, number): Object, calls: !Array<string>}}
   */
  function tries(first, numbered) {
    const calls = [];
    return { calls: calls, attempt: (mm, numbersInk) => {
      calls.push(mm.top + '/' + mm.bottom + ':' + numbersInk);
      return { placed: numbersInk ? numbered : first, numbersInk: numbersInk };
    } };
  }
  const NUMBERS = '7/9:' + grid.INK_H;
  [
    [1, 1, 62, grid.INK_H, 0, ['7/7:0'], 'a number on the first try'],
    [0, 1, 62, 0, 0, ['7/7:0'], 'no numbers asked for'],
    [0, 1, 62, grid.INK_H, grid.INK_H, ['7/7:0', NUMBERS], 'one on the numbers\' margins'],
    [0, 0, 62, grid.INK_H, 0, ['7/7:0', NUMBERS], 'none on either: the first'],
    [0, 1, 7 + 9 + grid.CURVE_MIN - 1, grid.INK_H, 0, ['7/7:0'], 'SHORT GRAPHS: too few rows of curve'],
    [0, 1, 7 + 9 + grid.CURVE_MIN, grid.INK_H, grid.INK_H, ['7/7:0', NUMBERS], 'SHORT GRAPHS: enough']
  ].forEach(([first, numbered, plotH, ink, taken, calls, what]) => {
    const t = tries(first, numbered);
    assert.equal(grid.choose(t.attempt, m, plotH, ink).numbersInk, taken, what);
    assert.deepEqual(t.calls, calls, what);
  });
});

test('the second line: the end that widens less, where the curve keeps two thirds (the owner, 15 Dec)', () => {
  // In bytes, the watch's: 30 alone on 0 .. 250, 20 under it on -125, 40 over it on 500.
  let r = { lo: 0, hi: 250 };
  assert.equal(grid.secondEnd(-125, 500, 250, r), 1, 'the low: 125 against 250');
  assert.deepEqual(r, { lo: -125, hi: 250 }, 'exactly two thirds: it widens');
  r = { lo: 0, hi: 250 };
  assert.equal(grid.secondEnd(-126, 500, 250, r), 0, 'a byte more: it does not');
  assert.deepEqual(r, { lo: 0, hi: 250 }, 'and the range stays');
  r = { lo: 0, hi: 250 };
  assert.equal(grid.secondEnd(-40, 290, 250, r), 1, 'the lower on a tie');
  r = { lo: 0, hi: 250 };
  assert.equal(grid.secondEnd(-41, 290, 250, r), 2, 'the high where it widens less');
  assert.deepEqual(r, { lo: 0, hi: 290 });
  // A line inside the fit range widens nothing and joins, whatever the curve keeps already.
  r = { lo: 60, hi: 150 };
  assert.equal(grid.secondEnd(20, 140, 50, r), 2, 'inside the range: it joins');
  assert.deepEqual(r, { lo: 60, hi: 150 });
  // In degrees, the preview's: Miami's 24 .. 27 °C would take 30, half the curve's height.
  r = { lo: 24, hi: 27 };
  assert.equal(grid.secondEnd(20, 30, 3, r), 0);
  r = { lo: 1.6, hi: 7.8 };
  assert.equal(grid.secondEnd(0, 10, 6.2, r), 1, 'a winter day: 0 under it');
  assert.deepEqual(r, { lo: 0, hi: 7.8 });
});

test('the second line: one line widens to two where it is cheap, else stays one (the owner, 15 Dec)', () => {
  const m = { top: MARGIN, bottom: MARGIN };
  const mn = grid.margins(m, grid.INK_H);
  // Miami (24 .. 27 °C on 62 rows): one line, the curve's own fit, with the numbers too.
  let w = drawn(62, m, 75, 81, true, 0);
  assert.equal(said(w.set), '25');
  assert.deepEqual(w.fit, ownFit(m, 62));
  assert.equal(drawn(62, m, 75, 81, true, grid.INK_H).placed, 1);
  // A mild 5-day week, 1.7 .. 8.9 °C, in Gothic 18: 10 over the high, the curve keeps 87 %.
  w = drawn(100, m, 35, 48, true, grid.INK_H_SMALL);
  assert.equal(said(w.set), '5 10');
  assert.equal(w.placed, 2, 'both numbers');
  assert.deepEqual([w.grid.low, w.grid.high], [2, 10]);
  assert.equal(w.fit.span, 289);
  // Exactly two thirds (24 .. 32 °F, 20 under it) widens; 25 .. 32 °F does not.
  w = drawn(100, m, 24, 32, false, 0);
  assert.equal(said(w.set), '20 30');
  assert.equal(w.fit.span, 375);
  w = drawn(100, m, 25, 32, false, 0);
  assert.equal(said(w.set), '30');
  assert.deepEqual(w.fit, ownFit(m, 100));
  // 5.6 .. 7.8 °C: THE ONE LINE's 5, and 10 would leave the curve 44 %: one line.
  assert.equal(said(drawn(100, m, 42, 46, true, 0).set), '5');
  // The owner's 5-day graph of 7 Dec: 0 joins 5, on the bottom margin row or the row over it.
  w = drawn(100, m, 33, 41, true, 0);
  assert.equal(said(w.set), '0d 5');
  assert.ok(w.set.lines[0].y >= 100 - MARGIN - 1 && w.set.lines[0].y <= 100 - MARGIN);
  // Oslo, 11 Dec (22 .. 31 °F, Gothic 24): 20 joins 30 on the numbers' margins, both numbers.
  w = drawn(62, m, 22, 31, false, grid.INK_H);
  assert.equal(said(w.set), '20 30');
  assert.equal(w.placed, 2);
  assert.ok(w.set.lines[0].y >= 62 - mn.bottom - 1 && w.set.lines[0].y <= 62 - mn.bottom);
  // A dashed line past the low as the one line: 5 over the high joins it.
  assert.equal(said(drawn(38, m, 33, 39, true, 0).set), '0d 5');
  // Two lines on the curve's own fit: nothing widens.
  w = drawn(120, m, 41, 59, true, 0);
  assert.equal(said(w.set), '5 10 15');
  assert.deepEqual(w.fit, ownFit(m, 120));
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
    assert.deepEqual([w.grid.low, w.grid.high, w.fit.span], [5, 15, 18], base + ' rows');
    const s = grid.scale(base, w.fit.off, w.fit.d, w.fit.span, w.grid.gLo, w.grid.gHi, w.grid.tMinF,
      w.grid.tMaxF, true);
    assert.equal(said(grid.lines(s, 0, base, 5, 15, true)), '5 10 15');
    assert.equal(curveRow(w.fit, base, 125), grid.row(s, 10), 'the curve on 10');
  });
});

test('the numbers: rhythm, placement, sides and giving way', () => {
  const ink = grid.INK_H;
  assert.deepEqual([20, 19, 10, 9, 32767].map((dy) => grid.every(dy, ink)), [1, 2, 2, 4, 1]);
  assert.equal(grid.from([{ t: 0, dashed: true }, { t: 20, dashed: true }, { t: -5, dashed: false }]), 0);
  assert.equal(grid.from([{ t: -20, dashed: true }, { t: -5, dashed: false }]), -20);
  assert.equal(grid.from([{ t: 5, dashed: false }, { t: 10, dashed: false }]), 5);
  let set = plotLines(0, 200, 14, 86, true);
  assert.equal(grid.numbers(set, 0, 200, ink), 8);
  assert.equal(inks(set), '0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:1',
    "-10's ink would reach the zero row");
  set = plotLines(0, 200, 14, 86, true, 3, 200);
  grid.numbers(set, 3, 200, ink);
  assert.equal(inks(set), '0:141 20:48 -5:164 5:118 -10:- 10:94 15:71 25:25 30:-');
  set = plotLines(0, 80, 14, 50, true);
  assert.equal(set.dy, 16);
  grid.numbers(set, 0, 80, ink);
  assert.equal(inks(set), '0:34 -5:- 5:- -10:- 10:1', 'every other line, from 0');
  set = plotLines(0, 50, 14, 50, true);
  assert.equal(set.dy, 9);
  grid.numbers(set, 0, 50, ink);
  assert.equal(inks(set), '0:19 -5:- 5:- -10:- 10:-', 'every fourth line');
  set = plotLines(0, 70, -40, 4, true);
  grid.numbers(set, 0, 70, ink);
  assert.equal(inks(set), '-20:12 -40:- -25:- -30:35 -35:-', 'from the dashed line');
  const tight = { n: 3, step: 40, dy: 20, lines: [{ t: 0, y: 50, dashed: true },
    { t: 40, y: 30, dashed: true }, { t: 80, y: 36, dashed: false }] };
  grid.numbers(tight, 0, 100, ink);
  assert.equal(inks(tight), '0:44 40:24 80:-');
  assert.equal(grid.numbers({ n: 0, step: 5, dy: 32767, lines: [] }, 0, 100, ink), 0);

  assert.deepEqual(grid.xs(grid.SIDE.LEFT, 20, 200, 12), [22]);
  assert.deepEqual(grid.xs(grid.SIDE.RIGHT, 20, 200, 12), [186]);
  assert.deepEqual(grid.xs(grid.SIDE.BOTH, -9, 200, 12), [-7, 186]);
  assert.deepEqual(grid.xs(grid.SIDE.OFF, 20, 200, 12), []);

  const hi = [{ x0: 100, x1: 112, inkTop: 40, inkH: 14 }];
  assert.equal(grid.givesWay(20, 12, 40, ink, hi), false);
  assert.equal(grid.givesWay(100, 12, 40, ink, []), false);
  assert.equal(grid.givesWay(100, 12, 40, ink, hi), true);
  assert.equal(grid.givesWay(86, 12, 40, ink, hi), false);
  assert.equal(grid.givesWay(87, 12, 40, ink, hi), true);
  assert.equal(grid.givesWay(114, 12, 40, ink, hi), false);
  assert.equal(grid.givesWay(113, 12, 40, ink, hi), true);
  assert.equal(grid.givesWay(100, 12, 23, ink, hi), false);
  assert.equal(grid.givesWay(100, 12, 24, ink, hi), true);
  assert.equal(grid.givesWay(100, 12, 57, ink, hi), false);
  assert.equal(grid.givesWay(100, 12, 56, ink, hi), true);
});

test('5 days: the numbers in Gothic 18, by its ink, and the high and low by Larger graph fonts alone', () => {
  assert.deepEqual([0, 3, 5].map(grid.small), [false, false, true], 'hourly and 3 days keep Gothic 24');
  assert.equal(grid.inkH(false), 14);
  assert.equal(grid.inkH(true), 11);
  assert.equal(grid.inkTop(false), 10);
  assert.equal(grid.inkTop(true), 7);
  assert.equal(grid.hiloLarge(true, false, 0), true, 'hourly: Gothic 24 beside the numbers');
  assert.equal(grid.hiloLarge(true, false, 3), true);
  assert.equal(grid.hiloLarge(true, false, 5), false, '5 days: Larger graph fonts says');
  assert.equal(grid.hiloLarge(false, false, 0), false, 'no numbers');
  assert.equal(grid.hiloLarge(true, true, 0), false, 'Gothic 24 anyway');
  const ink = grid.inkH(true);
  assert.deepEqual([17, 16, 9, 8, 32767].map((dy) => grid.every(dy, ink)), [1, 2, 2, 4, 1]);
  let set = plotLines(0, 200, 14, 86, true);
  assert.equal(grid.numbers(set, 0, 200, ink), 9);
  assert.equal(inks(set), '0:142 20:49 -5:165 5:119 -10:188 10:95 15:72 25:26 30:2',
    "the line on the ink's 6th row; -10's ink clear of the zero row");
  set = plotLines(0, 86, 14, 50, true);
  assert.equal(set.dy, 18);
  grid.numbers(set, 0, 86, ink);
  assert.equal(inks(set), '0:38 -5:56 5:20 -10:74 10:2', 'every line 18 rows apart');
  grid.numbers(set, 0, 86, grid.INK_H);
  assert.equal(inks(set), '0:37 -5:- 5:- -10:- 10:1', 'every other one in Gothic 24');
  const hi = [{ x0: 100, x1: 112, inkTop: 40, inkH: 14 }];
  assert.equal(grid.givesWay(100, 12, 26, ink, hi), false, 'its ink to 36, 3 rows clear');
  assert.equal(grid.givesWay(100, 12, 27, ink, hi), true);
  assert.equal(grid.givesWay(100, 12, 57, ink, hi), false);
  assert.equal(grid.givesWay(100, 12, 56, ink, hi), true);
});

test('the look: dotted 1 px every 3 px from the left edge + 1, dashed 3 on and 3 off from the edge', () => {
  /**
   * A line's runs as "x+w" words.
   * @param {boolean} dashed A dashed line.
   * @param {number} x0 The plot's left edge.
   * @param {number} x1 Its right end (exclusive).
   * @returns {string}
   */
  function runs(dashed, x0, x1) {
    return grid.runs(dashed, x0, x1).map((r) => r.x + '+' + r.w).join(' ');
  }
  assert.equal(runs(false, 10, 30), '11+1 14+1 17+1 20+1 23+1 26+1 29+1');
  assert.equal(runs(true, 10, 40), '10+3 16+3 22+3 28+3 34+3');
  assert.equal(runs(true, 10, 36), '10+3 16+3 22+3 28+3 34+2', 'the last dash cut at the right end');
  assert.equal(runs(true, 10, 34), '10+3 16+3 22+3 28+3');
  assert.equal(runs(true, 10, 10), '');
  assert.deepEqual(grid.run(true, 13, 10, 200), { x: 16, w: 3 }, 'anchored to the left edge');
  assert.deepEqual(grid.run(true, 11, 10, 200), { x: 16, w: 3 });
  for (let x0 = 0; x0 <= 12; x0 += 1) {
    const dots = grid.runs(false, x0, x0 + 60).map((r) => r.x);
    grid.runs(true, x0, x0 + 60).forEach((r) => {
      assert.ok(dots.indexOf(r.x + 1) !== -1 && (r.x - x0) % 6 === 0, 'each dash centred on every other dot');
    });
    assert.equal(grid.runs(true, x0, x0 + 60).reduce((n, r) => n + r.w, 0), 30, 'half the columns inked');
    assert.equal(dots.length, 20, 'a third');
  }
});
