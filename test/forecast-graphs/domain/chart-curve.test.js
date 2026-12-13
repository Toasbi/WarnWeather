// test/forecast-graphs/domain/chart-curve.test.js — the forecast lines' rounded corners as the
// settings page draws them (src/pkjs/forecast-graphs/domain/chart-curve.js, the watch's
// src/c/appendix/chart_corner.h). scripts/check-chart-corner-lockstep.js holds cornerYq to the
// watch's own numbers; these hold the mirror's walk (rowAt) to chart.c's rows, which
// test/c/chart_raster_test.c pins, and the preview's path to both: on the same vertices the path
// and the watch's rows agree within a row at every column, so a picture of the watch turns where
// the watch does. And they hold the watches that draw the corners to wscript's.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const curve = require('../../../src/pkjs/forecast-graphs/domain/chart-curve.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { readC, cDefine } = require('../../helpers/c-source.js');
const { commands, lineVertices, pathY } = require('../../helpers/line-path.js');

const HEADER = readC('src/c/appendix/chart_corner.h');
const NO_END = curve.NO_END;

/**
 * The corner the header describes, in floating point: arms r = min(R, half of each piece) along
 * the pieces into and out of the vertex, and the quadratic with the vertex as its control point,
 * its t found from the column by bisection. Null outside the corner.
 * @param {number} dx The pieces' width, px.
 * @param {number} dy0 The piece before's rise, rows.
 * @param {number} dy1 The piece after's rise, rows.
 * @param {number} u The column, px from the vertex.
 * @returns {?number} The row from the vertex's, in rows.
 */
function floatCorner(dx, dy0, dy1, u) {
  const l0 = Math.hypot(dx, dy0), l1 = Math.hypot(dx, dy1);
  const r = Math.min(curve.R, l0 / 2, l1 / 2);
  const a0 = [dx * r / l0, dy0 * r / l0], a1 = [dx * r / l1, dy1 * r / l1];
  if (u < -a0[0] || u > a1[0]) { return null; }
  const at = (t) => [-(1 - t) * (1 - t) * a0[0] + t * t * a1[0], -(1 - t) * (1 - t) * a0[1] + t * t * a1[1]];
  let lo = 0, hi = 1;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (at(mid)[0] < u) { lo = mid; } else { hi = mid; }
  }
  return at((lo + hi) / 2)[1];
}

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

test('the corners\' size and fixed points are the header\'s', () => {
  assert.equal(curve.R, cDefine(HEADER, 'CHART_CORNER_R'));
  assert.equal(curve.R, 3, 'the owner\'s 3 px');
  assert.equal(curve.Q, cDefine(HEADER, 'CHART_CORNER_Q'));
  assert.equal(curve.XQ, cDefine(HEADER, 'CHART_CORNER_XQ'));
  assert.match(HEADER, /#define CHART_CURVE_NO_END INT16_MIN\b/);
  assert.equal(NO_END, -32768);
});

test('isqrt and len16 round down, as the watch\'s integer roots do', () => {
  for (let n = 0; n <= 70000; n++) { assert.equal(curve.isqrt(n), Math.floor(Math.sqrt(n)), String(n)); }
  [2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1, 123456789, 4294836225].forEach((n) => {
    const r = curve.isqrt(n);
    assert.ok(r * r <= n && (r + 1) * (r + 1) > n, String(n));
  });
  assert.equal(curve.len16(3, 4), 80, 'a 3-4-5 piece: 5 px');
  assert.equal(curve.len16(1, 1), 22, '1.414 px, 22.6 sixteenths, rounded down');
});

test('a corner follows the header\'s quadratic, within a twelfth of a row, and only inside its arms', () => {
  let inside = 0;
  for (const dx of [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 16]) {
    for (let dy0 = -20; dy0 <= 20; dy0++) {
      for (let dy1 = -20; dy1 <= 20; dy1++) {
        for (let u = -curve.R - 1; u <= curve.R + 1; u++) {
          const yq = curve.cornerYq(dx, dy0, dy1, u);
          const want = floatCorner(dx, dy0, dy1, u);
          const what = 'dx ' + dx + ', dy ' + dy0 + ' then ' + dy1 + ', u ' + u;
          if (yq !== null) {
            // Never past R px, nor half the piece (where the next corner starts).
            assert.ok(Math.abs(u) <= curve.R && 2 * Math.abs(u) <= dx, what + ': past the corner\'s reach');
          }
          if (yq === null || want === null) {
            // The watch's arms, from lengths rounded down, may end a sliver off the float ones:
            // there the corner meets its piece, so either holds the straight piece's row.
            const straight = (u < 0 ? dy0 : dy1) * u / dx;
            if (want !== null) { assert.ok(Math.abs(want - straight) < 1 / 12, what + ': the float'); }
            if (yq !== null) { assert.ok(Math.abs(yq / curve.Q - straight) < 1 / 12, what + ': the watch'); }
            continue;
          }
          assert.ok(Math.abs(yq / curve.Q - want) < 1 / 12, what + ': ' + yq / curve.Q + ' for ' + want);
          inside++;
        }
      }
    }
  }
  assert.ok(inside > 20000, 'premise: ' + inside + ' columns inside corners');
});

test('rowAt walks the pieces as chart.c does: the rows the watch\'s raster test draws', () => {
  // test/c/chart_raster_test.c's contour under 3 px corners: falling from (1, 10) to (7, 4),
  // level to (13, 4), rising to (19, 10); the underlay's top row in its columns 3 to 10 and 15
  // to 21 (CONTOUR_UNDERLAY), each vertex's column a row inside it.
  const contour = [[1, 10], [7, 4], [13, 4], [19, 10]];
  const top = (x) => curve.rowAt(contour, 4, 0, NO_END, NO_END, x);
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10].map(top), [8, 7, 6, 5, 5, 4, 4, 4]);
  assert.deepEqual([15, 16, 17, 18, 19, 20, 21].map(top), [6, 7, 8, 9, 10, 10, 10]);
  // Its JOIN line: the peak (13, 2) cut a row, its zeros at the layer's ends without corners.
  const join = [[1, 11], [7, 8], [13, 2], [19, 11]];
  assert.equal(curve.rowAt(join, 4, 0, NO_END, NO_END, 13), 3);
  assert.equal(curve.rowAt(join, 4, 0, NO_END, NO_END, 1), 11);
  // emery's line in two parts: the samples past its ends (rows 6 and 5) give its end vertices
  // their corners, a row inside each; without them, none.
  const parts = [[1, 9], [7, 3], [13, 7]];
  assert.equal(curve.rowAt(parts, 3, 0, 6, 5, 1), 8);
  assert.equal(curve.rowAt(parts, 3, 0, 6, 5, 13), 6);
  assert.equal(curve.rowAt(parts, 3, 0, NO_END, NO_END, 1), 9);
  assert.equal(curve.rowAt(parts, 3, 0, NO_END, NO_END, 13), 7);
  // An area's closing vertex joins straight (its tail): the last data vertex takes no corner.
  const area = [[1, 9], [7, 3], [13, 3], [19, 2], [25, 11]];
  assert.equal(curve.rowAt(area, 5, 1, NO_END, NO_END, 19), 2);
  assert.ok(curve.rowAt(area, 5, 0, NO_END, NO_END, 19) > 2, 'premise: as a line it would turn there');
});

test('the path draws the watch\'s rows: within half a row and a twelfth of the watch\'s, at every column', () => {
  let seed = 7;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let columns = 0;
  for (let k = 0; k < 400; k++) {
    const pitch = 1 + rand(12), n = 2 + rand(10);
    const rows = [];
    for (let i = 0; i < n; i++) { rows.push(rand(4) === 0 && i ? rows[i - 1] : rand(61)); }
    const pts = vertices(rows, pitch, 20);
    const d = curve.path(pts);
    for (let x = pts[0][0]; x <= pts[n - 1][0]; x++) {
      const drawn = pathY(d, x), row = curve.rowAt(pts, n, 0, NO_END, NO_END, x);
      assert.ok(Math.abs(drawn - row) <= 0.5 + 1 / 12, rows.join(' ') + ' at ' + pitch + ' px, x ' + x + ': '
        + drawn + ' against row ' + row);
      columns++;
    }
  }
  assert.ok(columns > 10000, 'premise: ' + columns + ' columns');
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
    assert.ok(Math.abs(Math.hypot(into[0] - ctl[0], into[1] - ctl[1]) - r) < 1e-9, 'vertex ' + k + ': its arm in');
    assert.ok(Math.abs(Math.hypot(out[0] - ctl[0], out[1] - ctl[1]) - r) < 1e-9, 'vertex ' + k + ': its arm out');
    // Each arm along its piece.
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    assert.ok(Math.abs(cross(pts[k - 1], pts[k], into)) < 1e-9 && Math.abs(cross(pts[k], pts[k + 1], out)) < 1e-9,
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
  assert.ok(Math.abs(start[1] - pathY(whole, pts[2][0])) < 1e-9, 'on the whole line\'s corner there');
  assert.ok(start[1] < pts[2][1], 'inside the trough, not on its vertex');
  for (let x = 0; x <= 35; x += 0.5) {
    const part = x <= 14 ? past : present;
    assert.ok(Math.abs(pathY(part, x) - pathY(whole, x)) < 1e-6, 'x ' + x + ': the whole line\'s point');
  }
  // A run inside the line: both ends on their corners.
  const inner = commands(curve.path(pts, 1, 4));
  assert.equal(inner.map((c) => c.op).join(''), 'MQLQLQLQ');
  assert.equal(inner[0].pts[0][0], 7);
  assert.equal(inner[inner.length - 1].pts[1][0], 28);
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

test('every line the watch draws takes the corners, the forecast\'s and the Health graph\'s heart rate: each LINE layer sets its curve', () => {
  // The owner: one drawing rule for every line, wherever the watch rounds any (chart.h
  // CHART_LINE_CURVE writes nothing on Pebble Time and the Classic).
  const dir = path.join(__dirname, '..', '..', '..', 'src', 'c', 'layers');
  const lines = [];
  fs.readdirSync(dir).filter((f) => f.endsWith('.c')).forEach((f) => {
    const src = readC('src/c/layers/' + f);
    const re = /\(ChartLayer\)\{\s*CHART_LAYER_LINE\b/g;
    let m;
    while ((m = re.exec(src))) {
      // The layer literal: from its brace to the brace that closes it.
      let depth = 0, end = -1;
      for (let i = m.index + m[0].indexOf('{'); i < src.length && end < 0; i++) {
        if (src[i] === '{') { depth++; } else if (src[i] === '}' && --depth === 0) { end = i; }
      }
      const at = f + ':' + src.slice(0, m.index).split('\n').length;
      lines.push(at);
      assert.match(src.slice(m.index, end + 1), /CHART_LINE_CURVE\((?!0\))/, at + ': a line that sets no curve');
    }
  });
  assert.ok(lines.some((at) => at.startsWith('health_graph_layer.c:')), 'premise: the heart-rate line');
  assert.ok(lines.filter((at) => at.startsWith('forecast_layer.c:')).length >= 3, 'premise: the forecast\'s lines');
});
