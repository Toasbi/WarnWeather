// test/forecast-graphs/domain/chart-curve.test.js — every line's rounded corners as the settings
// page draws them (src/pkjs/forecast-graphs/domain/chart-curve.js path, the watch's
// src/c/appendix/chart_corner.h). scripts/check-chart-corner-lockstep.js holds the path to the rows
// the watch's walk draws over every pitch (test/c/chart_corner_dump.c); these hold it to the rows
// test/c/chart_raster_test.c pins, and pin its own shape: a straight piece to each corner and a
// quadratic through it, its ends on a corner where the next part meets it. They pin how a line's
// runs are drawn (linePaths: lineRuns itself is held to the watch's run kernel by
// test/page/settings/config-blocks.test.js) and the corners' gate (cornerSize). And they hold the
// watches that draw the corners to wscript's.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const curve = require('../../../src/pkjs/forecast-graphs/domain/chart-curve.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { readC, cDefine } = require('../../helpers/c-source.js');
const { commands, lineVertices, near, pathY, pathYs } = require('../../helpers/line-path.js');

/**
 * Vertices one pitch apart.
 * @param {Array.<number>} rows Their rows.
 * @param {number} pitch Px from one to the next.
 * @param {number} [x0] The first one's column (0).
 * @returns {Array.<Array.<number>>} [x, y] vertices.
 */
function vertices(rows, pitch, x0) {
  return rows.map((y, i) => [(x0 || 0) + i * pitch, y]);
}

/**
 * A path against the rows the watch draws from column x0 on: within half a row and a twelfth of
 * each (the watch's corner lies within a twelfth of a row of the page's, and rounds to its row).
 * @param {string} d The page's path data.
 * @param {number} x0 The first row's column.
 * @param {Array.<number>} rows The watch's rows.
 * @param {string} what The curve, for a failure.
 */
function assertRows(d, x0, rows, what) {
  const yAt = pathYs(d);
  rows.forEach((row, k) => {
    const y = yAt(x0 + k);
    assert.ok(Math.abs(y - row) <= 0.5 + 1 / 12, what + ', x ' + (x0 + k) + ': ' + y + ' for row ' + row);
  });
}

test('the corners\' size is the header\'s', () => {
  assert.equal(curve.R, cDefine(readC('src/c/appendix/chart_corner.h'), 'CHART_CORNER_R'));
  assert.equal(curve.R, 3, 'the owner\'s 3 px');
});

test('the path draws the rows the watch\'s raster test pins, within the watch\'s rounding', () => {
  // test/c/chart_raster_test.c's contour under 3 px corners: falling from (1, 10) to (7, 4),
  // level to (13, 4), rising to (19, 10); the underlay's top row in its columns 3 to 10 and 15
  // to 19 (CONTOUR_UNDERLAY; past its last vertex it keeps that vertex's row), each vertex's
  // column a row inside it.
  const contour = curve.path([[1, 10], [7, 4], [13, 4], [19, 10]]);
  assertRows(contour, 3, [8, 7, 6, 5, 5, 4, 4, 4], 'the contour');
  assertRows(contour, 15, [6, 7, 8, 9, 10], 'the contour');
  // Its JOIN line: the peak (13, 2) cut a row, its zeros at the layer's ends without corners.
  const join = curve.path([[1, 11], [7, 8], [13, 2], [19, 11]]);
  assertRows(join, 13, [3], 'the JOIN line\'s peak');
  assert.equal(pathY(join, 1), 11, 'the JOIN line\'s first vertex: no corner');
  // emery's line in two parts: the samples past its ends (rows 6 and 5, a pitch past them) give
  // its end vertices their corners, a row inside each; without them, none.
  const parts = curve.path([[-5, 6], [1, 9], [7, 3], [13, 7], [19, 5]], 1, 3);
  assertRows(parts, 1, [8], 'the two parts\' first vertex');
  assertRows(parts, 13, [6], 'the two parts\' last vertex');
  const one = curve.path([[1, 9], [7, 3], [13, 7]]);
  assert.equal(pathY(one, 1), 9, 'one part: its first vertex\'s own row');
  assert.equal(pathY(one, 13), 7, 'and its last\'s');
  // An area's closing vertex joins straight (its tail): the last data vertex takes no corner.
  const area = [[1, 9], [7, 3], [13, 3], [19, 2]];
  assert.equal(pathY(curve.path(area) + ' L25,11', 19), 2, 'the area\'s last data vertex: no corner');
  assert.ok(pathY(curve.path(area.concat([[25, 11]])), 19) > 2, 'premise: as a line it would turn there');
});

test('the path: a straight piece to each corner and a quadratic through it, the vertex its control point', () => {
  const pts = vertices([30, 10, 20, 20, 5], 6, 20);
  const d = curve.path(pts);
  const cmds = commands(d);
  assert.deepEqual(cmds.map((c) => c.op).join(''), 'MLQLQLQL', 'M, a corner at each inner vertex, L to the last');
  assert.deepEqual(cmds[0].pts[0], pts[0], 'the first vertex takes no corner: nothing before it');
  assert.deepEqual(cmds[cmds.length - 1].pts[0], pts[4], 'nor the last');
  assert.deepEqual(lineVertices(d), pts, 'the vertices, in order');
  for (let k = 1; k <= 3; k++) {
    const into = cmds[2 * k - 1].pts[0], q = cmds[2 * k];
    const [ctl, out] = q.pts;
    assert.deepEqual(ctl, pts[k], 'vertex ' + k + ': the control point');
    // Both arms as long: 3 px, or half the shorter piece.
    const l0 = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    const l1 = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
    const r = Math.min(3, l0 / 2, l1 / 2);
    assert.ok(near(Math.hypot(into[0] - ctl[0], into[1] - ctl[1]), r, 2), 'vertex ' + k + ': its arm in');
    assert.ok(near(Math.hypot(out[0] - ctl[0], out[1] - ctl[1]), r, 2), 'vertex ' + k + ': its arm out');
    // Each arm along its piece: its end off the piece's line by no more than the path's precision.
    const off = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
      / Math.hypot(b[0] - a[0], b[1] - a[1]);
    assert.ok(near(off(pts[k - 1], pts[k], into), 0) && near(off(pts[k], pts[k + 1], out), 0),
      'vertex ' + k + ': on its pieces');
  }
  // A short piece: its two corners meet at its middle.
  const short = commands(curve.path([[0, 0], [2, 1], [4, 0]].concat([[6, 1]])));
  assert.deepEqual(short[2].pts[1], short[3].pts[0], 'the corners meet: the straight piece between them is empty');
  // The size: a picture of the watch takes R of its own px; 0 draws straight segments.
  assert.equal(curve.path(pts, 0, 4, 0), 'M20,30 L26,10 L32,20 L38,20 L44,5');
  const big = commands(curve.path(pts, 0, 4, 6));
  assert.ok(Math.hypot(big[1].pts[0][0] - 26, big[1].pts[0][1] - 10) > 3, 'a bigger size: longer arms');
  assert.equal(curve.path(pts, 2, 2), '', 'one vertex draws nothing');
  assert.equal(curve.path([[0, 0]]), '');
});

test('a run that starts or ends on a vertex with neighbours does so on its corner, where the next run meets it', () => {
  // A days graph's past up to now and its present from now (forecast_layer.c's two parts), or the
  // runs on each side of a line's gap: every vertex reads the points beside it (THE NEIGHBOURS).
  const pts = vertices([40, 10, 30, 12, 35, 20], 7, 0);
  const whole = curve.path(pts);
  const past = curve.path(pts, 0, 2), present = curve.path(pts, 2);
  const end = commands(past).pop().pts[1], start = commands(present)[0].pts[0];
  assert.deepEqual(end, start, 'the two parts meet');
  assert.equal(start[0], pts[2][0], 'on the vertex\'s column');
  assert.ok(near(start[1], pathY(whole, pts[2][0])), 'on the whole line\'s corner there');
  assert.ok(start[1] < pts[2][1], 'inside the trough, not on its vertex');
  for (let x = 0; x <= 35; x += 0.5) {
    const part = x <= 14 ? past : present;
    assert.ok(near(pathY(part, x), pathY(whole, x)), 'x ' + x + ': the whole line\'s point');
  }
  // A run inside the line: both ends on their corners.
  const inner = commands(curve.path(pts, 1, 4));
  assert.equal(inner.map((c) => c.op).join(''), 'MQLQLQLQ');
  assert.equal(inner[0].pts[0][0], 7);
  assert.equal(inner[inner.length - 1].pts[1][0], 28);
});

test('linePaths: a path per run through its own vertices, beside a missing reading no corner', () => {
  // A floating line (pressure, feels-like, dew point: the watch's GAP lines) with a missing hour at
  // slot 2: two runs, each through its own vertices alone (a GAP run breaks only at an absent
  // sample, chart_runs.h chart_sample_absent, no vertex). The first ends on its last vertex and
  // the second starts on its first, where corners towards the missing hour's point would bend them.
  const pts = vertices([4, 2, 10, 3, 5, 8], 6);
  const absent = [false, false, true, false, false, false];
  const parts = curve.linePaths(pts, absent, false, 3);
  assert.deepEqual(parts, [{ d: curve.path(pts.slice(0, 2)) }, { d: curve.path(pts.slice(3)) }]);
  assert.equal(parts[0].d, 'M0,4 L6,2', 'the first run: straight to its last vertex');
  assert.deepEqual(commands(parts[1].d)[0].pts[0], [18, 3], 'the second: from its first vertex');
  assert.notEqual(curve.path(pts, 0, 1), parts[0].d, 'premise: the missing hour\'s point would bend it');
  // A joining line's zero is a reading of zero, on the zero row (10 here): a run's end takes its
  // corner from the zero past it, as the fill under the line does, and ends on that corner, inside
  // the zero row.
  const join = vertices([4, 10, 10, 3], 6);
  const runs = curve.linePaths(join, [false, true, true, false], true, 3);
  assert.deepEqual(runs, [{ d: curve.path(join, 0, 1) }, { d: curve.path(join, 2, 3) }]);
  const end = commands(runs[0].d).pop();
  assert.equal(end.op, 'Q', 'the first run ends on its zero\'s corner');
  assert.ok(end.pts[1][0] === 6 && end.pts[1][1] < 10, 'at the zero\'s column, inside the zero row: ' + end.pts[1]);
  // A lone reading: its point, which the picture marks with a square.
  assert.deepEqual(curve.linePaths(pts, [true, false, true, false, false, true], false, 3),
    [{ lone: [6, 2] }, { d: curve.path(pts.slice(3, 5)) }]);
  // No corners: straight segments.
  assert.deepEqual(curve.linePaths(join, [false, true, true, false], true, 0),
    [{ d: 'M0,4 L6,10' }, { d: 'M12,10 L18,3' }]);
});

test('cornerSize: R watch px in the picture\'s units, none previewing a watch that draws its lines straight', () => {
  assert.equal(curve.cornerSize({ roundedCorners: true }), 3);
  assert.equal(curve.cornerSize({ roundedCorners: true }, 1.5), 4.5, 'a watch px of 1.5 units');
  assert.equal(curve.cornerSize(null, 2), 6, 'no env: the corners, as for an unknown watch');
  assert.equal(curve.cornerSize({}, 2), 6, 'only an explicit false straightens');
  assert.equal(curve.cornerSize({ roundedCorners: false }, 2), 0);
  assert.equal(curve.cornerSize(platform.computeEnv({ platform: 'basalt' }), 2), 0, 'Pebble Time');
  assert.equal(curve.cornerSize(platform.computeEnv({ platform: 'diorite' }), 2), 6, 'Pebble 2');
});

test('the Pebble 2s and the Pebble Time 2 round their lines\' corners; Pebble Time and the Classic draw them straight, as wscript builds them', () => {
  const wscript = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'wscript'), 'utf8');
  const guard = /if platform not in \(([^)]*)\):\s*\n\s*ctx\.env\.CFLAGS \+= \['-DWW_LINE_CURVE=1'\]/.exec(wscript);
  assert.ok(guard, 'wscript defines WW_LINE_CURVE on every platform but a list');
  const straight = guard[1].match(/'(\w+)'/g).map((name) => name.slice(1, -1));
  assert.deepEqual(straight.slice().sort(), ['aplite', 'basalt', 'chalk']);
  ['aplite', 'basalt', 'chalk', 'diorite', 'emery', 'flint'].forEach((p) => {
    assert.equal(platform.computeEnv({ platform: p }).roundedCorners, straight.indexOf(p) === -1, p);
    assert.equal(platform.isRoundedCornerPlatform(p), straight.indexOf(p) === -1, p);
  });
  assert.equal(platform.computeEnv(null).roundedCorners, true, 'an unknown watch, as wscript builds one');
});
