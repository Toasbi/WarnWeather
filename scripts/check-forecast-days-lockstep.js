#!/usr/bin/env node
// Lockstep between the watch's days graph columns and the settings page's mirror. Reads the lines
// test/c/forecast_days_dump.c prints (src/c/appendix/forecast_days.h's results: the days an hours
// byte names, every pitch, bar and gap over the plot widths, the axis marks, the whole days, the
// steps before now and their colors) and recomputes each with src/pkjs/forecast-graphs/domain/days-graph.js: the
// constants, every line's text and the cases' counts must agree, so a shrunken loop cannot pass
// either.
// Run by scripts/test-c.sh; any disagreement fails the build.
'use strict';
const fs = require('fs');
const days = require('../src/pkjs/forecast-graphs/domain/days-graph.js');
const { rgbToGColor8 } = require('../src/pkjs/forecast-graphs/domain/rain-tier.js');

const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
const fail = (what) => {
  if (bad < 15) { console.log('days graph lockstep: ' + what); }
  bad++;
};

const CONST = [['STEP_H', days.STEP_H], ['STEP_S', days.STEP_S], ['STEPS_PER_DAY', days.STEPS_PER_DAY],
  ['STEPS_MAX', days.STEPS_MAX], ['DAYS_MAX', days.DAYS_MAX], ['PITCH_MIN', days.PITCH_MIN],
  ['TICK_W', days.TICK_W], ['PAD', days.PAD], ['PAD_FROM', days.PAD_FROM],
  ['TICK_H', days.TICK_H], ['NIGHT_LAST_DAY', days.NIGHT_LAST_DAY], ['MAX_ENTRIES', days.MAX_ENTRIES],
  ['MARK.NONE', days.MARK.NONE], ['MARK.TICK', days.MARK.TICK], ['MARK.LABEL', days.MARK.LABEL]];
const head = lines.shift().split(' ');
if (head[0] !== 'CONST' || head.length !== CONST.length + 1) {
  console.log('days graph lockstep: the dump has no CONST header');
  process.exit(1);
}
CONST.forEach(([name, value], i) => {
  if (Number(head[i + 1]) !== value) { fail(name + ' is ' + head[i + 1] + ' on the watch, ' + value + ' in the mirror'); }
});

/**
 * A case's line as the mirror writes it.
 * @param {string} kind The case's letter.
 * @param {number[]} a Its inputs.
 * @returns {?string} null for an unknown kind
 */
function lineOf(kind, a) {
  const out = [kind].concat(a).join(' ') + ' =';
  if (kind === 'C') { return out + ' ' + days.count(a[0]); }
  if (kind === 'S') {
    const [d, n, w] = a;
    const p = days.pitch(d, w);
    const s = days.span(d, n, w);
    return out + ' ' + [p, days.pad(p), days.gap(p), s.slots, s.pad, s.bar, s.tickW, days.dayW(p)].join(' ');
  }
  if (kind === 'M') { return out + ' ' + days.mark(a[0], a[1], Boolean(a[2])); }
  if (kind === 'W') { return out + ' ' + (days.whole(a[0], a[1], a[2]) ? 1 : 0); }
  if (kind === 'T') {
    const start = 1765062000;
    return out + ' ' + days.past(start + a[0], start, a[1]);
  }
  if (kind === 'P') {   // the byte's color as the page writes one, muted, and its byte again
    const hex = [4, 2, 0].map((at) => '05AF'[(a[0] >> at) & 3].repeat(2)).join('');
    return out + ' ' + rgbToGColor8(parseInt(days.pastColor('#' + hex).slice(1), 16));
  }
  return null;
}

const counts = { C: 0, S: 0, M: 0, W: 0, T: 0, P: 0 };
let end = null;
lines.forEach((line, k) => {
  const words = line.split(' ');
  const kind = words[0];
  if (kind === 'END') {
    end = words.slice(1).map(Number);
    return;
  }
  const want = lineOf(kind, words.slice(1, words.indexOf('=')).map(Number));
  if (want === null) {
    fail('line ' + (k + 2) + ' is ' + JSON.stringify(line));
    return;
  }
  counts[kind]++;
  if (want !== line) { fail('MISMATCH\n  watch  ' + line + '\n  mirror ' + want); }
});
const read = [counts.C, counts.S, counts.M, counts.W, counts.T, counts.P];
if (!end || end.join(' ') !== read.join(' ')) {
  fail('the dump ends ' + JSON.stringify(end) + ', read ' + JSON.stringify(read));
}
if (counts.S < 10000 || counts.T < 1000) { fail('only ' + counts.S + ' spans and ' + counts.T + ' times'); }
if (counts.P !== 64) { fail(counts.P + ' colors, not 64'); }
if (bad) {
  console.log(bad + ' days graph case(s) disagree');
  process.exit(1);
}
console.log('days graph lockstep OK (' + counts.C + ' hours, ' + counts.S + ' spans, ' + counts.M + ' marks, '
  + counts.W + ' whole days, ' + counts.T + ' times, ' + counts.P + ' colors)');
