// test/forecast-graphs/domain/days-graph.test.js — the days graph's columns as the settings page
// mirrors them (src/pkjs/forecast-graphs/domain/days-graph.js, the watch's forecast_days.h;
// docs/adr/0014-the-days-graph-has-a-series-of-its-own.md). scripts/check-forecast-days-lockstep.js
// holds every case to the watch's own results; these pin the cases the ADR names.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const days = require('../../../src/pkjs/forecast-graphs/domain/days-graph.js');

test('72 and 120 hours name 3 and 5 days; an hourly graph\'s hours name none', () => {
  assert.equal(days.count(72), 3);
  assert.equal(days.count(120), 5);
  [0, 12, 24, 48, 68].forEach((h) => assert.equal(days.count(h), 0, h + ' h'));
  assert.equal(days.count(255), days.DAYS_MAX, 'at most DAYS_MAX');
});

test('emery\'s 200 px plot: 5 days at 5 px a step, 3 days at 8 px, every bar and gap alike', () => {
  assert.deepEqual(days.span(5, 41, 200), { slots: 41, pad: 1, bar: 2, tickW: 1, pitch: 5 });
  assert.deepEqual(days.span(3, 26, 200), { slots: 26, pad: 1, bar: 5, tickW: 1, pitch: 8 });
  [[5, 41], [3, 26]].forEach(([d, n]) => {
    const s = days.span(d, n, 200);
    assert.equal(s.tickW + 2 * s.pad + s.bar, s.pitch, d + ' days: a step is its tick column, pads and bar');
    assert.equal(days.gap(s.pitch), 3, d + ' days: the 24 h graph\'s gap, a tick column between two pads');
    assert.ok((n - 1) * s.pitch <= 200, d + ' days: the last vertex on the plot');
  });
  assert.equal(days.pitch(5, 10), days.PITCH_MIN, 'a narrow plot keeps a 1 px bar beside the tick column');
  assert.deepEqual(days.span(10, 41, 160), { slots: 41, pad: 0, bar: 1, tickW: 1, pitch: 2 });
  assert.deepEqual(days.span(10, 41, 240), { slots: 41, pad: 0, bar: 2, tickW: 1, pitch: 3 },
    'under 4 px the pads go: the tick column alone is the gap');
  assert.deepEqual(days.span(10, 41, 320), { slots: 41, pad: 1, bar: 1, tickW: 1, pitch: 4 });
});

test('the axis: a big tick on each new day, a small one every 6 hours, none on step 0', () => {
  assert.equal(days.mark(0, 0, true), days.MARK.NONE, 'the plot\'s left edge');
  assert.equal(days.mark(8, 0, true), days.MARK.LABEL);
  assert.equal(days.mark(2, 6, false), days.MARK.TICK);
  assert.equal(days.mark(4, 12, false), days.MARK.TICK);
  assert.equal(days.mark(1, 3, false), days.MARK.NONE);
  assert.equal(days.mark(3, 9, false), days.MARK.NONE);
});

test('each whole day gets its weekday: 5 of 5 days, and 3 days\' 4th day, cut at the edge, none', () => {
  const five = days.pitch(5, 200), three = days.pitch(3, 200);
  assert.equal(days.dayW(five), 40);
  assert.equal(days.dayW(three), 64);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((d) => days.whole(d, five, 200)), [true, true, true, true, true, false]);
  assert.deepEqual([0, 1, 2, 3].map((d) => days.whole(d, three, 200)), [true, true, true, false]);
});

test('the steps before now: those that end by now, never the step that holds it', () => {
  const start = 1765062000;
  assert.equal(days.past(start, start, 41), 0);
  assert.equal(days.past(start - 3600, start, 41), 0, 'before the first step');
  assert.equal(days.past(start + days.STEP_S - 1, start, 41), 0);
  assert.equal(days.past(start + 15 * 3600, start, 41), 5, '15:00: five steps past');
  assert.equal(days.past(start + 400 * 3600, start, 41), 40, 'at most the last step');
  assert.equal(days.past(start + 3600, start, 0), 0, 'no steps');
});

test('a colour before now: each channel at one of the two middle steps', () => {
  assert.deepEqual(['#FF0000', '#FFFFFF', '#000000', '#FF00AA', '#55AAFF'].map(days.pastColor),
    ['#AA5555', '#AAAAAA', '#555555', '#AA55AA', '#55AAAA']);
});
