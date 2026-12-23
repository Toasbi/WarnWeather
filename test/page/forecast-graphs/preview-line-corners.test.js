// test/page/forecast-graphs/preview-line-corners.test.js — the forecast preview draws each watch's
// lines as that watch draws them (src/pkjs/page/forecast-graphs/preview-forecast.js linePath): with
// the rounded corners on Pebble 2, Pebble 2 Duo, Pebble Time 2 and Pebble Round 2 (chart-curve.js
// path, 3 of the watch's px a corner), in straight segments previewing Pebble Time and the Classic (platform.js
// roundedCorners, wscript's WW_LINE_CURVE), through the same vertices either way.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
const FC = require('../../../src/pkjs/page/forecast-graphs/preview-forecast.js');
const curve = require('../../../src/pkjs/forecast-graphs/domain/chart-curve.js');
const { commands, lineVertices, near } = require('../../helpers/line-path.js');

const PLATFORMS = ['aplite', 'basalt', 'diorite', 'emery', 'flint', 'gabbro'];
// The Main metric a filled wind line, the temperature over it.
const S = { barSource: 'off', secondaryLine: 'wind', secondaryLineStyle: 'line', secondaryLineFill: true,
  thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', windScale: 'mid', dayNightShading: false, theme: 'dark' };

/**
 * The lines a preview strokes and the area it fills, each as its path data.
 * @param {string} svg Preview markup.
 * @returns {{temp: string, lines: string[], area: ?string}}
 */
function paths(svg) {
  const temp = /<path d="([^"]+)" fill="none" stroke="[^"]+" stroke-width="[\d.]+" stroke-linecap="round">/.exec(svg);
  assert.ok(temp, 'premise: the temperature draws');
  const lines = [...svg.matchAll(/<path d="([^"]+)" fill="none" stroke="[^"]+" stroke-width="[\d.]+"><\/path>/g)]
    .map((m) => m[1]);
  // The fill: a colour, or the black and white watches' hatch.
  const area = /<path d="(M[^"]+ Z)" fill="(?:#[0-9A-F]{6}|url\(#fillhatch\))"/.exec(svg);
  return { temp: temp[1], lines, area: area ? area[1] : null };
}

test('each watch\'s preview turns its lines\' corners as the watch does, through the same vertices', () => {
  PLATFORMS.forEach((p) => {
    const env = platform.computeEnv({ platform: p });
    const drawn = paths(FC.forecastPreview(S, env));
    const other = paths(FC.forecastPreview(S, Object.assign({}, env, { roundedCorners: !env.roundedCorners })));
    const rounded = (d) => / Q/.test(d);
    assert.equal(rounded(drawn.temp), env.roundedCorners, p + ': the temperature');
    assert.ok(drawn.lines.length > 0, p + ': premise: the wind line draws');
    drawn.lines.forEach((d) => assert.equal(rounded(d), env.roundedCorners, p + ': the wind line'));
    assert.ok(drawn.area, p + ': premise: the wind line fills');
    assert.equal(rounded(drawn.area), env.roundedCorners, p + ': the area under it');
    if (!env.roundedCorners) {
      [drawn.temp].concat(drawn.lines).forEach((d) => assert.ok(commands(d).every((c) => c.op === 'M' || c.op === 'L'),
        p + ': straight segments alone'));
    }
    // The corners leave the vertices where they were: the other look's path turns at the same ones.
    assert.deepEqual(lineVertices(drawn.temp), lineVertices(other.temp), p + ': the temperature\'s vertices');
    assert.deepEqual(drawn.lines.map(lineVertices), other.lines.map(lineVertices), p + ': the wind line\'s vertices');
  });
  assert.deepEqual(PLATFORMS.filter((p) => platform.computeEnv({ platform: p }).roundedCorners),
    ['diorite', 'emery', 'flint', 'gabbro'], 'premise: the Pebble 2s, the Pebble Time 2 and the Pebble Round 2 round them');
});

test('a picture of the watch takes the watch\'s 3 px a corner, in its own units', () => {
  const EMERY = platform.computeEnv({ platform: 'emery' });
  [1, 2].forEach((u) => {
    const watch = { u, f: 1, w: 200 * u, h: 120 * u, pad: 2, large: false };
    const svg = FC.forecastPreview(Object.assign({}, S, { forecastHours: '24' }), EMERY, {},
      { bare: true, axisY: 100 * u, bleed: false, watch });
    const cmds = commands(paths(svg).temp);
    const v = lineVertices(paths(svg).temp);
    let corners = 0;
    cmds.forEach((c, i) => {
      if (c.op !== 'Q' || !cmds[i + 1]) { return; }
      const k = v.findIndex((p) => p[0] === c.pts[0][0] && p[1] === c.pts[0][1]);
      const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = Math.min(curve.R * u, len(v[k - 1], v[k]) / 2, len(v[k], v[k + 1]) / 2);
      assert.ok(near(len(cmds[i - 1].pts[0], v[k]), r, 2) && near(len(c.pts[1], v[k]), r, 2),
        'u ' + u + ', vertex ' + k + ': arms of ' + r);
      corners += 1;
    });
    assert.ok(corners > 10, 'premise: ' + corners + ' corners');
  });
});

test('emery\'s days graph: the past and the present meet on now\'s corner', () => {
  const EMERY = platform.computeEnv({ platform: 'emery' });
  const svg = FC.forecastPreview(Object.assign({}, S, { forecastHours: '120', temperatureUnits: 'c' }), EMERY, {},
    { now: new Date(2026, 11, 7, 12), bare: true, axisY: 100, bleed: false,
      watch: { u: 1, f: 1, w: 200, h: 120, pad: 2, large: false } });
  const past = /<path class="past" d="([^"]+)"/.exec(svg);
  assert.ok(past, 'premise: the steps before now draw');
  const present = paths(svg.slice(svg.indexOf('class="past"'))).temp;
  const end = commands(past[1]).pop(), start = commands(present)[0];
  assert.equal(end.op, 'Q', 'the past ends on a corner');
  assert.deepEqual(end.pts[1], start.pts[0], 'where the present starts');
  assert.equal(commands(present)[1].op, 'Q', 'on the same corner');
  assert.equal(start.pts[0][0], 25, 'at now\'s column (15:00, step 5)');
});
