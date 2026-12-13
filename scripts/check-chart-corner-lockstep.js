#!/usr/bin/env node
// Lockstep between the watch's rounded corners and the settings page's mirror. Reads the lines
// test/c/chart_corner_dump.c prints (src/c/appendix/chart_corner.h chart_corner_yq over every
// pitch the watch draws, rises into and out of a vertex, and the columns round it) and recomputes
// each with src/pkjs/forecast-graphs/domain/chart-curve.js cornerYq: the corners' size and every
// column's row must agree, and the dump must hold every corner it promises, so a shrunken loop
// cannot pass either.
// Run by scripts/test-c.sh; any disagreement fails the build.
'use strict';
const fs = require('fs');
const curve = require('../src/pkjs/forecast-graphs/domain/chart-curve.js');

const MIN_CORNERS = 50000;   // a truncated or empty dump must not pass
const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
const fail = (what) => {
  if (bad < 15) { console.log('chart corner lockstep: ' + what); }
  bad++;
};

const head = lines.shift().split(' ');
if (head[0] !== 'R' || Number(head[1]) !== curve.R) {
  fail('the corners are ' + head[1] + ' px on the watch, ' + curve.R + ' px in the mirror');
}
const end = lines.pop().split(' ');
let corners = 0;
for (const line of lines) {
  const f = line.split(' ');
  const [dx, dy0, dy1] = f.slice(0, 3).map(Number);
  const got = [];
  for (let u = -curve.R - 1; u <= curve.R + 1; u += 1) {
    const yq = curve.cornerYq(dx, dy0, dy1, u);
    got.push(yq === null ? '-' : String(yq));
  }
  if (got.join(' ') !== f.slice(3).join(' ')) {
    fail('dx ' + dx + ', dy ' + dy0 + ' then ' + dy1 + ': the watch has ' + f.slice(3).join(' ')
      + ', the mirror ' + got.join(' '));
  }
  corners++;
}
if (end[0] !== 'END' || Number(end[1]) !== corners) {
  fail('the dump ends without its count, or holds ' + corners + ' corners of ' + end[1]);
}
if (corners < MIN_CORNERS) {
  fail('only ' + corners + ' corners, want at least ' + MIN_CORNERS);
}
if (bad) {
  console.log('chart corner lockstep: ' + bad + ' difference(s)');
  process.exit(1);
}
console.log('chart corner lockstep OK (' + corners + ' corners, R ' + curve.R + ' px)');
