// test/page/health/preview-health.test.js — the health-graph preview (page/health/preview-health.js): drawn the
// way health_graph_layer.c draws the real graph, the step bars standing on the axis over last
// night's sleep stripe, and the heart-rate line in the watch's runs with its rounded corners.
const test = require('node:test');
const assert = require('node:assert/strict');
const health = require('../../../src/pkjs/page/health/preview-health.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { commands, lineVertices } = require('../../helpers/line-path.js');

const AXIS_Y = 94;   // the plot's bottom: the frame's bottom edge (preview-health.js PB)

/**
 * Every rect of a fill, as numbers, in drawing order.
 * @param {string} svg The preview.
 * @param {string} fill '#RRGGBB'.
 * @returns {Array<{x: number, y: number, w: number, h: number, at: number}>}
 */
function rects(svg, fill) {
  const re = new RegExp('<rect x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)" fill="' + fill + '">', 'g');
  const out = [];
  let m;
  while ((m = re.exec(svg))) { out.push({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], at: m.index }); }
  return out;
}

test('the step bars stand on the axis, over the sleep stripe', () => {
  // The owner, 2026-11-06: the bars started on top of the stripe, floating above the axis.
  // The watch's BARS layer maps a value from the plot's bottom and draws over the stripe.
  const svg = health.healthPreview({}, { color: true });
  const bars = rects(svg, '#00FF00');
  assert.ok(bars.length > 10, 'premise: the sample day\'s bars');
  bars.forEach((b) => assert.ok(Math.abs(b.y + b.h - AXIS_Y) < 0.11, 'a bar ends on the axis: ' + JSON.stringify(b)));
  const sleep = rects(svg, '#0000FF').concat(rects(svg, '#00AAFF'));
  assert.ok(sleep.length > 0, 'premise: last night\'s sleep');
  sleep.forEach((s) => assert.equal(s.y + s.h, AXIS_Y, 'the stripe along the plot\'s bottom'));
  const lastSleep = Math.max.apply(null, sleep.map((s) => s.at));
  assert.ok(bars.every((b) => b.at > lastSleep), 'the stripe first, the bars over it');
  // The 06:00 hour is both asleep and walking: its bar covers the stripe there.
  assert.ok(bars.some((b) => sleep.some((s) => b.x >= s.x && b.x < s.x + s.w)), 'a bar over the stripe');
});

test('the step gridlines sit on the bars\' scale, from the axis', () => {
  const svg = health.healthPreview({}, { color: true });
  const bars = rects(svg, '#00FF00');
  const tallest = bars.reduce((a, b) => (b.h > a.h ? b : a));
  // The 2600-step hour is the peak: a mark of m steps sits at m / 2600 of its height.
  const lines = [...svg.matchAll(/<line x1="20" y1="([^"]*)" x2="180" y2="[^"]*"[^>]*stroke-dasharray/g)].map((m) => +m[1]);
  assert.deepEqual(health.stepMarks(2600), [2500, 1500]);
  [2500, 1500].forEach((m, i) => {
    assert.ok(Math.abs(lines[i] - (AXIS_Y - tallest.h * m / 2600)) < 0.2, m + ' steps: ' + lines[i]);
  });
});

test('on B&W the bars are the background with an ink outline, still from the axis', () => {
  const svg = health.healthPreview({}, { color: false });
  const outlines = [...svg.matchAll(/<path d="M([\d.]+) ([\d.]+) V([\d.]+) H([\d.]+) V([\d.]+)" fill="none"/g)];
  assert.ok(outlines.length > 10);
  outlines.forEach((o) => {
    assert.equal(+o[2], AXIS_Y, 'the outline rises from the axis');
    assert.equal(+o[5], AXIS_Y, 'and comes back down to it');
  });
});

test('on the dark colour theme each bar stands in a ring of the background, and only there', () => {
  // chart.c's halo, colour-dark's one outline round a bar: the background on each side of it and
  // over its top, between the bar and the stripe and gridlines under it. The other themes stroke
  // the ink's outline round the bar instead.
  const near = (a, b) => Math.abs(a - b) < 0.11;
  const svg = health.healthPreview({}, { color: true });
  const bars = rects(svg, '#00FF00');
  const rings = rects(svg, '#000000').filter((r) => r.w < 200);   // not the background
  assert.equal(rings.length, bars.length, 'a ring a bar');
  bars.forEach((b, i) => {
    const r = rings[i];
    assert.ok(r.at < b.at && (i + 1 === bars.length || rings[i + 1].at > b.at), 'the ring right under its bar');
    assert.ok(near(r.x, b.x - 0.8) && near(r.x + r.w, b.x + b.w + 0.8), 'round its sides: ' + JSON.stringify([r, b]));
    assert.ok(near(r.y, b.y - 0.8) && near(r.y + r.h, AXIS_Y), 'over its top, down to the axis');
  });
  [['the light theme', { theme: 'light' }, { color: true }, '#00FF00'],
    ['a black and white watch', {}, { color: false }, '#000000']].forEach(([what, S, env, steps]) => {
    const other = health.healthPreview(S, env);
    const own = rects(other, steps).filter((r) => r.w < 200);
    assert.ok(own.length > 10, 'sanity: ' + what + ', the bars draw');
    const all = rects(other, '#[0-9A-F]{6}');
    own.forEach((b) => assert.ok(!all.some((r) => near(r.x, b.x - 0.8) && near(r.w, b.w + 1.6)),
      what + ': no ring round the bar at ' + b.x));
  });
});

// The heart-rate line (health_graph_layer.c's LINE layer): each run of hours on the scale as the
// watch draws it, rounded corners where the watch rounds every line's (chart-curve.js path).

/**
 * The heart-rate line's runs: the line-width paths, in drawing order.
 * @param {string} svg The preview.
 * @returns {string[]} Each run's path data.
 */
function hrRuns(svg) {
  return [...svg.matchAll(/<path d="([^"]+)" fill="none" stroke="#[0-9A-F]{6}" stroke-width="2\.2"/g)].map((m) => m[1]);
}

/**
 * An hour's column in the picture (the plot from x 20 to 180, 24 hours).
 * @param {number} i The hour.
 * @returns {number}
 */
const hourX = (i) => +(20 + (i + 0.5) * 160 / 24).toFixed(1);

test('the heart-rate line turns the watch\'s corners, and runs straight previewing a watch that draws its lines straight', () => {
  const round = hrRuns(health.healthPreview({}, { color: true }));
  const straight = hrRuns(health.healthPreview({}, { color: true, roundedCorners: false }));
  assert.equal(round.length, 1, 'premise: the sample day on the default scale is one run (and a lone hour)');
  assert.equal(straight.length, 1);
  assert.match(round[0], / Q/, 'a corner at its hours');
  assert.doesNotMatch(straight[0], / Q/, 'straight segments');
  assert.deepEqual(lineVertices(round[0]), lineVertices(straight[0]), 'through the same hours');
  assert.equal(lineVertices(round[0]).length, 22, 'every hour of the run');
  // The watches with a heart-rate sensor, the Pebble 2 and the Pebble Time 2, round their lines'
  // corners (platform.js roundedCorners, as wscript builds them); Pebble Time draws them straight.
  ['diorite', 'emery'].forEach((p) =>
    assert.match(hrRuns(health.healthPreview({}, platform.computeEnv({ platform: p })))[0], / Q/, p));
  assert.doesNotMatch(hrRuns(health.healthPreview({}, platform.computeEnv({ platform: 'basalt' })))[0], / Q/,
    'basalt');
});

test('a run of hours ends straight beside an hour off the scale, and a lone hour is a square the line\'s width', () => {
  // On 50 to 150 the sample's 49, 47 and 48 bpm (hours 5, 6 and 8) fall under the scale and its
  // 162 (hour 22) over it: runs over hours 0 to 4 and 9 to 21, and hours 7 and 23 alone.
  const svg = health.healthPreview({ hrScale: '50-150' }, { color: true });
  const runs = hrRuns(svg);
  assert.equal(runs.length, 2);
  [[0, 4], [9, 21]].forEach(([from, to], r) => {
    const cmds = commands(runs[r]);
    assert.equal(lineVertices(runs[r]).length, to - from + 1, 'run ' + r + ': its hours');
    // chart_corner.h THE NEIGHBOURS: an hour off the scale is no vertex, so the run's end beside
    // it takes no corner: the path starts on its first hour and comes straight into its last.
    assert.equal(cmds[0].op, 'M');
    assert.equal(cmds[0].pts[0][0], hourX(from), 'run ' + r + ' starts on its first hour');
    assert.equal(cmds[1].op, 'L', 'run ' + r + ': no corner at its first hour');
    const last = cmds[cmds.length - 1];
    assert.equal(last.op, 'L', 'run ' + r + ': no corner at its last hour');
    assert.equal(last.pts[0][0], hourX(to), 'run ' + r + ' ends on its last hour');
    assert.ok(cmds.some((c) => c.op === 'Q'), 'run ' + r + ': corners at its other hours');
  });
  // chart.c's run == 1 arm: a lone reading between two breaks is a small square, the line's width.
  const squares = rects(svg, '#FF0000').filter((s) => s.w === 2.2);
  assert.deepEqual(squares.map((s) => +(s.x + 1.1).toFixed(1)), [hourX(7), hourX(23)]);
  assert.equal(rects(svg, '#FF0000').filter((s) => s.w === 3).length, 4, 'and a dot at each hour off the scale');
});
