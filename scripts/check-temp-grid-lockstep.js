#!/usr/bin/env node
// Lockstep between the watch's grid lines and the settings page's mirror. Reads the lines
// test/c/temp_grid_dump.c prints (src/c/appendix/temp_grid.h's results over a grid of plots,
// bands and units, THE TWO LINES' widened range and fit, the numbers' places and their giving
// way) and recomputes each with
// src/pkjs/forecast-graphs/domain/temp-grid.js: the constants, every line's text and the cases'
// counts must agree, so a shrunken loop cannot pass either.
// Run by scripts/test-c.sh; any disagreement fails the build.
'use strict';
const fs = require('fs');
const grid = require('../src/pkjs/forecast-graphs/domain/temp-grid.js');

const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
const fail = (what) => {
  if (bad < 15) { console.log('temp grid lockstep: ' + what); }
  bad++;
};

const CONST = ['STEP_C', 'STEP_F', 'SOLID_C', 'SOLID_F', 'MIN_GAP', 'ROW_TOP', 'ROW_BASE', 'INK_H',
  'INK_TOP', 'NUM_GAP', 'EVERY_MAX', 'EDGE', 'GIVE_SIDE', 'GIVE_OVER', 'MAX_LINES', 'F_MIN', 'F_MAX',
  'T_LIMIT'];
const head = lines.shift().split(' ');
if (head[0] !== 'CONST' || head.length !== CONST.length + 1) {
  console.log('temp grid lockstep: the dump has no CONST header');
  process.exit(1);
}
CONST.forEach((name, i) => {
  if (Number(head[i + 1]) !== grid[name]) { fail(name + ' is ' + head[i + 1] + ' on the watch, ' + grid[name] + ' in the mirror'); }
});

/**
 * The tail of a dump line for a set of lines: step, dy, every, placed and each line.
 * @param {Object} s The scale.
 * @param {number} top The plot's top row.
 * @param {number} base Its zero row.
 * @param {number} low The range's low.
 * @param {number} high Its high.
 * @param {boolean} celsius Values in °C.
 * @returns {string}
 */
function linesTail(s, top, base, low, high, celsius) {
  const set = grid.lines(s, top, base, low, high, celsius);
  const placed = grid.numbers(set, top, base);
  let out = ' ' + set.step + ' ' + set.dy + ' ' + grid.every(set.dy) + ' ' + placed;
  set.lines.forEach((l) => {
    out += ' ' + l.t + ':' + l.y + ':' + (l.solid ? 's' : 'd') + ':' + (l.ink === null ? '-' : l.ink);
  });
  return out;
}

/**
 * One plot through THE TWO LINES, as the dump writes it.
 * @param {number[]} a The inputs: celsius, base, mBottom, mTop, rLo, rHi, gLo, gHi, tMinF, tMaxF,
 *     low, high.
 * @returns {string}
 */
function widenLine(a) {
  const [celsius, base, mb, mt, rLo, rHi, gLo, gHi, tMin, tMax, low, high] = a;
  const c = Boolean(celsius);
  const w = grid.fit({ lo: rLo, hi: rHi }, { top: mt, bottom: mb }, base, 250,
    { gLo: gLo, gHi: gHi, tMinF: tMin, tMaxF: tMax }, low, high, c);
  const g = w.grid, f = w.fit;
  let out = 'W ' + a.join(' ') + ' = ' + [g.ok ? 1 : 0, g.ends, g.low, g.high, g.gLo, g.gHi, g.tMinF, g.tMaxF,
    f.off, f.d, f.span].join(' ');
  const s = g.ok ? grid.scale(base, f.off, f.d, f.span, g.gLo, g.gHi, g.tMinF, g.tMaxF, c) : null;
  if (s) { out += linesTail(s, 0, base, g.low, g.high, c); }
  return out;
}

/**
 * One plot's line, as the dump writes it.
 * @param {number[]} a The inputs: celsius, top, base, off, d, span, gLo, gHi, tMinF, tMaxF, low,
 *     high.
 * @returns {string}
 */
function plotLine(a) {
  const [celsius, top, base, off, d, span, gLo, gHi, tMin, tMax, low, high] = a;
  let out = 'L ' + a.join(' ') + ' = ';
  const s = grid.scale(base, off, d, span, gLo, gHi, tMin, tMax, Boolean(celsius));
  if (!s) { return out + '0'; }
  return out + '1' + linesTail(s, top, base, low, high, Boolean(celsius));
}

const counts = { L: 0, X: 0, G: 0, W: 0 };
let end = null;
lines.forEach((line, k) => {
  const words = line.split(' ');
  const kind = words[0];
  const nums = words.slice(1, words.indexOf('=')).map(Number);
  let want;
  if (kind === 'L') {
    want = plotLine(nums);
  } else if (kind === 'W') {
    want = widenLine(nums);
  } else if (kind === 'X') {
    want = ['X'].concat(nums).join(' ') + ' =' + grid.xs(nums[0], nums[1], nums[2], nums[3])
      .map((x) => ' ' + x).join('');
  } else if (kind === 'G') {
    const [x, w, ink, x0, x1, top, h] = nums;
    want = ['G'].concat(nums).join(' ') + ' = '
      + (grid.givesWay(x, w, ink, [{ x0: x0, x1: x1, inkTop: top, inkH: h }]) ? 1 : 0);
  } else if (kind === 'END') {
    end = words.slice(1).map(Number);
    return;
  } else {
    fail('line ' + (k + 2) + ' is ' + JSON.stringify(line));
    return;
  }
  counts[kind]++;
  if (want !== line) { fail('MISMATCH\n  watch  ' + line + '\n  mirror ' + want); }
});
if (!end || end[0] !== counts.L || end[1] !== counts.X || end[2] !== counts.G || end[3] !== counts.W) {
  fail('the dump ends ' + JSON.stringify(end) + ', read ' + JSON.stringify(counts));
}
if (counts.L < 10000 || counts.W < 5000) { fail('only ' + counts.L + ' plots and ' + counts.W + ' widened'); }
if (bad) {
  console.log(bad + ' temp grid case(s) disagree');
  process.exit(1);
}
console.log('temp grid lockstep OK (' + counts.L + ' plots, ' + counts.W + ' widened, ' + counts.X + ' sides, '
  + counts.G + ' give-ways)');
