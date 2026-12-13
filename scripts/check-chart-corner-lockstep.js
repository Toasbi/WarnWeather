#!/usr/bin/env node
// Lockstep between the rows the watch draws its rounded corners on and the settings page's
// pictures of them. Reads the curves test/c/chart_corner_dump.c prints (src/c/appendix/
// chart_corner.h chart_corner_row, the walk chart.c strokes every line and fills every area by,
// over every pitch the watch draws: each corner, steep pieces and whole lines, with and without the
// samples past their ends) and draws each with the page's path
// (src/pkjs/forecast-graphs/domain/chart-curve.js): at every column its y must lie within half a
// row and a twelfth of the row the watch draws (the watch's corner lies within a twelfth of a row
// of the exact one, test/c/chart_corner_test.c, and rounds to its row). The page writes its points
// to a hundredth of a px, so its y is read within a hundredth of the column, which on a steep
// piece spans a good part of a row. The corners' size must agree, and the dump must hold every
// curve it promises, so a shrunken loop cannot pass either. Run by scripts/test-c.sh; any
// disagreement fails the build.
'use strict';
const fs = require('fs');
const path = require('path');
const curve = require('../src/pkjs/forecast-graphs/domain/chart-curve.js');
// PRECISION: the page writes its points to a hundredth of a px (chart-curve.js at).
const { PRECISION, pathYs } = require(path.join(__dirname, '..', 'test', 'helpers', 'line-path.js'));

const MIN_CURVES = 40000;          // a truncated or empty dump must not pass
const TOLERANCE = 0.5 + 1 / 12;    // rows: the watch's rounding and its fixed point
const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
const fail = (what) => {
  if (bad < 15) { console.log('chart corner lockstep: ' + what); }
  bad++;
};

const head = lines.shift().split(' ');
if (head[0] !== 'R' || Number(head[1]) !== curve.R) {
  fail('the corners are ' + head[1] + ' px on the watch, ' + curve.R + ' px on the page');
}
const end = lines.pop().split(' ');
let curves = 0, columns = 0, worst = 0;
for (const line of lines) {
  const [vertices, rows] = line.split(' : ');
  const f = vertices.split(' ');
  const pitch = Number(f[0]);
  const past = (v) => (v === '-' ? null : Number(v));
  const before = past(f[1]), after = past(f[2]);
  const ys = f.slice(3).map(Number);
  // A row past an end is a vertex a pitch past it, whose corner the page's path reads.
  const pts = ys.map((y, i) => [i * pitch, y]);
  if (before !== null) { pts.unshift([-pitch, before]); }
  if (after !== null) { pts.push([ys.length * pitch, after]); }
  const first = before === null ? 0 : 1;
  const yAt = pathYs(curve.path(pts, first, first + ys.length - 1, curve.R));
  rows.split(' ').forEach((row, x) => {
    // The page's y within its precision of the column: the row's gap to the nearest of them, or
    // none where the row lies between them.
    const ys = [x - PRECISION, x, x + PRECISION].map(yAt).filter((y) => y !== null);
    const lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    const gap = !ys.length ? Infinity : Math.max(0, lo - Number(row), Number(row) - hi);
    if (gap > worst) { worst = gap; }
    if (!(gap <= TOLERANCE)) {
      fail(vertices + ', x ' + x + ': the watch draws row ' + row + ', the page ' + yAt(x));
    }
    columns++;
  });
  curves++;
}
if (end[0] !== 'END' || Number(end[1]) !== curves) {
  fail('the dump ends without its count, or holds ' + curves + ' curves of ' + end[1]);
}
if (curves < MIN_CURVES) {
  fail('only ' + curves + ' curves, want at least ' + MIN_CURVES);
}
if (bad) {
  console.log('chart corner lockstep: ' + bad + ' difference(s)');
  process.exit(1);
}
console.log('chart corner lockstep OK (' + curves + ' curves, ' + columns + ' columns, worst '
  + worst.toFixed(3) + ' rows, R ' + curve.R + ' px)');
