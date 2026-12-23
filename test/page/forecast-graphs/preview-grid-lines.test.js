// test/page/forecast-graphs/preview-grid-lines.test.js — the forecast preview's grid lines
// (docs/adr/0013-grid-lines-ride-the-graph-style.md): src/pkjs/page/forecast-graphs/
// preview-forecast.js draws a graph style's temperature lines and their numbers by the watch's
// rules (src/pkjs/forecast-graphs/domain/temp-grid.js, temp_grid.h mirrored): dotted and dashed,
// anchored to the plot's left edge; sizes the high and low, and the lines' numbers with them, in
// Gothic 24 while the numbers show, but on a 5-day graph, whose lines' numbers print in Gothic 18
// and whose high and low follow Larger graph fonts (temp-grid.js small, hiloLarge); and, On axis,
// clears the label strip after the plot as forecast_layer.c draw_left_axis does.
const test = require('node:test');
const assert = require('node:assert/strict');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
const FC = require('../../../src/pkjs/page/forecast-graphs/preview-forecast.js');
const TG = require('../../../src/pkjs/forecast-graphs/domain/temp-grid.js');
const { colorEdges, tempInks, tempStrokes } = require('../../helpers/temp-curve.js');

const EMERY = platform.computeEnv({ platform: 'emery' });
const BASALT = platform.computeEnv({ platform: 'basalt' });
const BASE = { secondaryLine: 'precip_prob', secondaryLineFill: true, thirdLine: 'off', fourthLine: 'off',
  fifthLine: 'off', barSource: 'rain', dayNightShading: true, theme: 'dark', temperatureUnits: 'c',
  forecastHours: '24' };
// A screen picture's band on emery (preview-watch.js graphBand): a watch pixel a frame unit.
const WATCH = { u: 1, f: 1, w: 200, h: 120, pad: 2, large: false };

/**
 * The preview of some settings.
 * @param {Object} over Settings over BASE.
 * @param {Object} [env] Platform env (emery).
 * @param {Object} [watch] A screen picture's band, or none for the dialog's preview.
 * @returns {string} SVG markup.
 */
function draw(over, env, watch) {
  return FC.forecastPreview(Object.assign({}, BASE, over), env || EMERY, {},
    watch ? { bare: true, axisY: 100, bleed: false, watch: watch } : undefined);
}

const count = (svg, cls) => (svg.match(new RegExp('class="' + cls + '"', 'g')) || []).length;
// Monday 7 December 2026: a days graph's sample from a fixed day.
const MONDAY = new Date(2026, 11, 7, 12);

/**
 * A days graph's screen picture with Grid lines on and their numbers at both edges, its high and
 * low On graph.
 * @param {string} hours Forecast length: '120' (5 days) or '72' (3 days).
 * @param {Object} over Settings over those.
 * @param {boolean} large Larger graph fonts.
 * @returns {string} SVG markup.
 */
function drawDays(hours, over, large) {
  return FC.forecastPreview(Object.assign({}, BASE, { forecastHours: hours, gridLines: true, gridValues: 'both',
    forecastAxisNumbers: 'graph', largeGraphFont: large }, over), EMERY, {},
  { bare: true, axisY: 100, bleed: false, watch: Object.assign({}, WATCH, { large: large }), now: MONDAY });
}

/**
 * The font sizes of the high and low in a preview: the numbers' texts outside the grid numbers'
 * groups, but the hour axis' 14.
 * @param {string} svg SVG markup.
 * @returns {number[]}
 */
function hilo(svg) {
  return [...svg.replace(/<g class="grid-num"[\s\S]*?<\/g>/g, '')
    .matchAll(/<text [^>]*font-size="(\d+)"[^>]*>-?\d+<\/text>/g)]
    .map((m) => Number(m[1])).filter((size) => size !== 14);
}

/**
 * The grid lines' numbers' groups in a preview.
 * @param {string} svg SVG markup.
 * @returns {string[]}
 */
function gridNums(svg) {
  return [...svg.matchAll(/<g class="grid-num"[\s\S]*?<\/g>/g)].map((m) => m[0]);
}

test('a graph with Grid lines on draws its lines and numbers; with them off, or off emery, none', () => {
  [null, WATCH].forEach((watch) => {
    const what = watch ? 'a screen picture' : 'the dialog\'s preview';
    ['graph', 'axis', 'off'].forEach((numbers) => {
      const on = draw({ gridLines: true, gridValues: 'both', forecastAxisNumbers: numbers }, EMERY, watch);
      assert.ok(count(on, 'grid-line') >= 2, what + ' ' + numbers + ': the lines');
      assert.ok(count(on, 'grid-num') >= 1, what + ' ' + numbers + ': their numbers');
      const off = draw({ gridLines: false, gridValues: 'both', forecastAxisNumbers: numbers }, EMERY, watch);
      assert.equal(count(off, 'grid-line') + count(off, 'grid-num'), 0, what + ' ' + numbers + ': none off');
    });
    const alone = draw({ gridLines: true, gridValues: 'off' }, EMERY, watch);
    assert.ok(count(alone, 'grid-line') >= 2, what + ': Off draws the lines alone');
    assert.equal(count(alone, 'grid-num'), 0, what + ': and no numbers');
    assert.equal(count(draw({ gridLines: true, gridValues: 'both' }, BASALT, watch), 'grid-line'), 0,
      what + ': only a Pebble Time 2 draws them');
  });
});

// The owner, 11 Dec: "so when the high low is shown on the axis, then the gridline values should
// only [offer] none or right, because it would clash with the values on the graph on the left side".
test('beside High and low On axis the lines\' numbers stand on the right, whatever side is stored', () => {
  [null, WATCH].forEach((watch) => {
    const what = watch ? 'a screen picture' : 'the dialog\'s preview';
    const nums = (numbers, side, over) => gridNums(draw(Object.assign({ gridLines: true, gridValues: side,
      forecastAxisNumbers: numbers }, over), EMERY, watch));
    const right = nums('axis', 'right');
    assert.ok(right.length >= 1, what + ': premise, numbers drawn');
    ['left', 'both', 'auto', 'sideways'].forEach((side) =>
      assert.deepEqual(nums('axis', side), right, what + ': ' + side + ' drawn as Right'));
    assert.deepEqual(nums('axis', 'off'), [], what + ': Off, none');
    // On graph and Off they stand where they are stored.
    ['graph', 'off'].forEach((numbers) => {
      assert.notDeepEqual(nums(numbers, 'left'), nums(numbers, 'right'), what + ' ' + numbers + ': Left is the left');
      assert.ok(nums(numbers, 'both').length > nums(numbers, 'right').length, what + ' ' + numbers + ': Both, both edges');
    });
  });
  // A days graph draws a stored On axis On graph, its Left at the left.
  const days = (side) => gridNums(drawDays('120', { forecastAxisNumbers: 'axis', gridValues: side }, false));
  assert.notDeepEqual(days('left'), days('right'), '5 days: Left is the left');
});

// The owner, 11 Dec: "for the light themes we need to switch the grid lines to black color..
// its barely visible when its grey" (forecast_layer.c grid_lines_draw: theme_furniture).
test('the lines are black in a light theme and light gray in a dark one, as the watch draws them', () => {
  const strokes = (theme) => [...draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off', theme },
    EMERY, WATCH).matchAll(/<line class="grid-line"[^>]*stroke="(#[0-9A-F]{6})"/g)].map((m) => m[1]);
  [['light', '#000000'], ['bw-light', '#000000'], ['dark', '#AAAAAA'], ['bw', '#AAAAAA']].forEach(([theme, want]) => {
    const got = strokes(theme);
    assert.ok(got.length >= 2, theme + ': premise, the lines draw');
    got.forEach((s) => assert.equal(s, want, theme));
  });
});

test('the lines are the watch\'s: light gray, dotted 1 px every 3 px from the plot\'s left + 1, dashed 3 on and 3 off from it', () => {
  const svg = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off' }, EMERY, WATCH);
  const dotted = [...svg.matchAll(/<line class="grid-line" x1="([\d.]+)"[^>]*stroke="#AAAAAA" stroke-width="1" stroke-dasharray="1 2"/g)];
  const dashed = [...svg.matchAll(/<line class="grid-line" x1="([\d.]+)"[^>]*x2="([\d.]+)"[^>]*stroke="#AAAAAA" stroke-width="1" stroke-dasharray="3 3"/g)];
  assert.ok(dotted.length >= 1 && dashed.length >= 1, 'premise: both kinds');
  assert.equal(dotted.length + dashed.length, count(svg, 'grid-line'), 'no other line');
  dotted.forEach((m) => assert.equal(Number(m[1]), 1, 'from the plot\'s left (no axis: 0) + 1'));
  dashed.forEach((m) => assert.deepEqual([Number(m[1]), Number(m[2])], [0, 200], 'from the plot\'s left to its end'));
  assert.equal(count(svg.replace(/<rect class="grid-line"/g, ''), 'grid-line'), count(svg, 'grid-line'),
    'no line drawn whole');
  // Under the curve: every line comes before the temperature's path.
  const curve = svg.indexOf('stroke-linecap="round"');
  assert.ok(curve > svg.lastIndexOf('class="grid-line"'), 'the curve over the lines');
  // The numbers after the curve, in the high and low's font: Gothic 24 (ADR 0013), with Larger
  // graph fonts off or on, bold with Bold values.
  [false, true].forEach((large) => {
    [false, true].forEach((bold) => {
      const each = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'graph',
        statusBoldAll: bold }, EMERY, Object.assign({}, WATCH, { large: large }));
      const groups = [...each.matchAll(/<g class="grid-num"[\s\S]*?<\/g>/g)].map((m) => m[0]);
      assert.ok(groups.length >= 1, 'premise: numbers');
      groups.forEach((g) => {
        assert.doesNotMatch(g, /font-size="(?!24")\d+"/, 'Gothic 24 only');
        assert.match(g, /font-size="24"/);
        assert.match(g, bold ? /font-weight="700"/ : /font-weight="400"/, 'bold with Bold values');
      });
    });
  });
});

test('the lines\' numbers are the watch\'s steps: multiples of 5 °C, or of 10 °F', () => {
  [['c', 5], ['f', 10]].forEach(([units, step]) => {
    const svg = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off', temperatureUnits: units },
      EMERY, WATCH);
    const values = [...svg.matchAll(/<g class="grid-num"[^>]*>.*?>(-?\d+)<\/text><\/g>/g)].map((m) => Number(m[1]));
    assert.ok(values.length >= 1, units + ': numbers');
    values.forEach((v) => assert.equal(v % step, 0, units + ' ' + v));
  });
  assert.equal(TG.STEP_C, 5);
});

test('the high and low print in Gothic 24 while the grid lines print their numbers, Larger graph fonts off', () => {
  const graph = { forecastAxisNumbers: 'graph' };
  assert.ok(hilo(draw(graph, EMERY, WATCH)).length >= 2, 'premise: the high and low');
  assert.ok(hilo(draw(graph, EMERY, WATCH)).every((s) => s === 18), 'no grid lines: Gothic 18');
  assert.ok(hilo(draw(Object.assign({ gridLines: true, gridValues: 'both' }, graph), EMERY, WATCH))
    .every((s) => s === 24), 'their numbers showing: Gothic 24');
  assert.ok(hilo(draw(Object.assign({ gridLines: true, gridValues: 'off' }, graph), EMERY, WATCH))
    .every((s) => s === 18), 'the lines alone: Gothic 18');
  // On axis the strip follows: as wide as Larger graph fonts makes it.
  const strip = (svg) => Number(/<rect class="axis-strip" x="0" y="0" width="([\d.]+)"/.exec(svg)[1]);
  const axis = { forecastAxisNumbers: 'axis' };
  const plain = strip(draw(axis, EMERY, WATCH));
  const gridded = strip(draw(Object.assign({ gridLines: true, gridValues: 'left' }, axis), EMERY, WATCH));
  const large = strip(draw(axis, EMERY, Object.assign({}, WATCH, { large: true })));
  assert.ok(gridded > plain, 'a wider strip');
  assert.equal(gridded, large, 'Gothic 24\'s');
});

test('On axis the label strip is cleared after the plot, before the frame and the labels', () => {
  [null, WATCH].forEach((watch) => {
    const svg = draw({ forecastAxisNumbers: 'axis', gridLines: true, gridValues: 'left' }, EMERY, watch);
    const mask = svg.indexOf('class="axis-strip"');
    assert.ok(mask > 0, 'the strip cleared');
    assert.match(svg.slice(mask - 200, mask + 200), /class="axis-strip" x="0" y="0" width="[\d.]+" height="[\d.]+" fill="#000000"/);
    assert.ok(mask > svg.indexOf('stroke-linecap="round"'), 'after the curve');
    assert.ok(mask > svg.lastIndexOf('class="grid-line"'), 'after the grid lines');
    const label = watch ? svg.indexOf('WatchGothic', mask) : svg.indexOf('°</text>', mask);
    assert.ok(label > mask, 'the labels after it');
    assert.ok(svg.indexOf('WatchGothic') === -1 || svg.indexOf('WatchGothic') > mask, 'none before it');
  });
  // Off the axis, no strip to clear.
  assert.equal(count(draw({ forecastAxisNumbers: 'graph' }, EMERY, WATCH), 'axis-strip'), 0);
});

/**
 * The dialog-free preview of an hourly sample whose temperatures run lo .. hi, in a screen picture.
 * @param {number} lo The lowest temperature, the display unit.
 * @param {number} hi The highest.
 * @param {Object} over Settings over BASE.
 * @param {number} [axisY] The plot's zero row, its rows from the top (100 by default).
 * @returns {string} SVG markup.
 */
function drawRange(lo, hi, over, axisY) {
  const FS = require('../../../src/pkjs/page/forecast-graphs/forecast-sample.js');
  const sample = FS.sample(25);
  const t0 = Math.min.apply(null, sample.temps), t1 = Math.max.apply(null, sample.temps);
  const temps = sample.temps.map((t) => lo + (t - t0) / (t1 - t0) * (hi - lo));
  return FC.forecastPreview(Object.assign({}, BASE, { gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off' }, over),
    EMERY, {}, { bare: true, axisY: axisY || 100, bleed: false, watch: WATCH,
      sample: Object.assign({}, sample, { temps: temps, feels: temps, dew: temps }) });
}

/**
 * The values the grid lines' numbers print in a preview, in the order drawn.
 * @param {string} svg SVG markup.
 * @returns {string[]}
 */
function gridValues(svg) {
  return gridNums(svg).map((g) => /<text[^>]*>(-?\d+)<\/text>/.exec(g)[1]);
}

/**
 * The grid lines' rows in a preview, the dashed ones marked: [y, dashed] pairs, top first.
 * @param {string} svg SVG markup.
 * @returns {Array.<Array>}
 */
function gridRows(svg) {
  return [...svg.matchAll(/class="grid-line" x1="[\d.]+" y1="([\d.]+)"[^>]*stroke-dasharray="(\d+) \d+"/g)]
    .map((m) => [Math.floor(Number(m[1])), m[2] === '3'])
    .sort((a, b) => a[0] - b[0]);
}

/**
 * The temperature curve's highest and lowest y in a preview (its path's points).
 * @param {string} svg SVG markup.
 * @returns {number[]} [top, bottom]
 */
function curveRows(svg) {
  const d = tempStrokes(svg).find((s) => !s.past).d;
  const ys = [...d.matchAll(/[\d.]+[ ,]([\d.]+)/g)].map((m) => Number(m[1]));
  return [Math.min.apply(null, ys), Math.max.apply(null, ys)];
}

/**
 * The temperature curve's height in a preview, from its highest to its lowest y.
 * @param {string} svg SVG markup.
 * @returns {number}
 */
function curveHeight(svg) {
  const r = curveRows(svg);
  return r[1] - r[0];
}

test('the grid lines stand over the fill and under the rain bars and the curve', () => {
  const svg = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off' }, EMERY, WATCH);
  const plain = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off', barSource: 'off' }, EMERY, WATCH);
  const had = new Set(plain.match(/<rect [^>]*><\/rect>/g));
  const bar = (svg.match(/<rect [^>]*><\/rect>/g) || []).find((r) => !had.has(r) && !/grid-line/.test(r));
  assert.ok(bar, 'premise: the rain bars');
  const firstLine = svg.indexOf('class="grid-line"'), lastLine = svg.lastIndexOf('class="grid-line"');
  assert.ok(firstLine > 0, 'premise: the lines');
  assert.ok(lastLine < svg.indexOf(bar), 'every line before the first bar');
  const unfilled = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: 'off', secondaryLineFill: false },
    EMERY, WATCH);
  const fill = svg.split('<').find((tag) => /^path /.test(tag) && unfilled.indexOf('<' + tag) === -1);
  assert.ok(fill, 'premise: the fill');
  assert.ok(svg.indexOf('<' + fill) < firstLine, 'the fill before the lines');
  assert.ok(svg.indexOf('stroke-linecap="round"') > lastLine, 'the curve over them');
});

test('a dashed line past the low or the high shows where the plot holds it', () => {
  // 0.3 .. 9 °C: 5 shows, and 0 °C, past the low, with it; -9 .. -0.3 °C: 0 °C past the high.
  assert.deepEqual(gridRows(drawRange(0.3, 9, {})).map((r) => r[1]), [false, true], '5 dotted over the dashed 0');
  assert.deepEqual(gridRows(drawRange(-9, -0.3, {})).map((r) => r[1]), [true, false], 'the dashed 0 over -5');
  // 0.6 .. 5 °C, the owner's 5-day graph (7 Dec): 5 shows on the top margin row, and 0 °C, under
  // the plot's rows on the curve's own fit, joins it on the bottom margin row (THE SECOND LINE: the
  // curve keeps 88 % of its height).
  assert.deepEqual(gridRows(drawRange(0.6, 5, {})), [[7, false], [88, true]]);
});

test('every line\'s pattern inks the columns the watch inks: the mirror\'s runs, anchored to the plot\'s left edge', () => {
  [['off', 0], ['axis', null]].forEach(([numbers, edge]) => {
    const svg = draw({ gridLines: true, gridValues: 'left', forecastAxisNumbers: numbers }, EMERY, WATCH);
    const lines = [...svg.matchAll(/<line class="grid-line" x1="([\d.]+)"[^>]*x2="([\d.]+)"[^>]*stroke-dasharray="(\d+) (\d+)"/g)];
    assert.ok(lines.length >= 2, numbers + ': premise: the lines');
    // The plot's left edge: right of the label strip On axis (the strip it clears ends there).
    const x0 = edge === null ? Number(/<rect class="axis-strip" x="0" y="0" width="([\d.]+)"/.exec(svg)[1]) : edge;
    assert.ok(edge !== null || x0 > 0, numbers + ': premise: right of the strip');
    lines.forEach((m) => {
      const [from, to, on, off] = m.slice(1).map(Number);
      const columns = [];
      for (let x = from; x < to; x += on + off) {
        for (let c = x; c < Math.min(x + on, to); c += 1) { columns.push(c); }
      }
      const dashed = on === TG.DASH_ON && off === TG.DASH_OFF;
      const want = [];
      TG.runs(dashed, x0, to).forEach((r) => { for (let c = r.x; c < r.x + r.w; c += 1) { want.push(c); } });
      assert.deepEqual(columns, want, numbers + ': ' + (dashed ? 'dashed' : 'dotted') + ' from ' + x0);
    });
  });
});

test('5 days: the lines\' numbers in Gothic 18 whatever Larger graph fonts says, the high and low by it alone', () => {
  [false, true].forEach((large) => {
    [false, true].forEach((bold) => {
      const what = (large ? 'Larger graph fonts' : 'small fonts') + (bold ? ', bold' : '');
      const svg = drawDays('120', { statusBoldAll: bold }, large);
      const groups = gridNums(svg);
      assert.ok(groups.length >= 1, what + ': premise: the lines\' numbers');
      groups.forEach((g) => {
        assert.doesNotMatch(g, /font-size="(?!18")\d+"/, what + ': Gothic 18 only');
        assert.match(g, bold ? /font-weight="700"/ : /font-weight="400"/, what + ': bold with Bold values');
      });
      const sizes = hilo(svg);
      assert.ok(sizes.length >= 2, what + ': premise: the high and low');
      assert.ok(sizes.every((s) => s === (large ? 24 : 18)), what + ': the high and low ' + sizes);
    });
  });
  // Each number centred on its line in Gothic 18: the line on the ink's 6th row, the text's
  // baseline (its box bottom) 6 rows under the line (Gothic 24: 8).
  const svg = drawDays('120', {}, true);
  const rows = gridRows(svg).map((r) => r[0]);
  const baselines = [...svg.matchAll(/<g class="grid-num"[^>]*><text x="[\d.]+" y="(\d+)"/g)].map((m) => Number(m[1]));
  assert.ok(baselines.length >= 1, 'premise: numbers');
  baselines.forEach((y) => assert.ok(rows.indexOf(y - 6) !== -1, 'a line 6 rows over the baseline ' + y));
  // 3 days keeps both in Gothic 24.
  const three = drawDays('72', {}, false);
  assert.ok(gridNums(three).length >= 1, '3 days: premise: the lines\' numbers');
  gridNums(three).forEach((g) => assert.match(g, /font-size="24"/, '3 days: Gothic 24'));
  assert.ok(hilo(three).length >= 2 && hilo(three).every((s) => s === 24), '3 days: the high and low in Gothic 24');
  const threeRows = gridRows(three).map((r) => r[0]);
  [...three.matchAll(/<g class="grid-num"[^>]*><text x="[\d.]+" y="(\d+)"/g)].map((m) => Number(m[1]))
    .forEach((y) => assert.ok(threeRows.indexOf(y - 8) !== -1, '3 days: a line 8 rows over the baseline ' + y));
});

// The owner, 14 Dec, on a 24 h graph whose 24 .. 27 °C curve lay at the bottom of a scale widened
// to 30: "is there a rule that always has to show 2 grid lines? It looks kind of bad when there's
// so much space above it. It should be okay that there's only one, but it's in the better
// centered or spaced" (temp-grid.js fit, THE ONE LINE, the watch's temp_grid_fit).
test('one line is enough: where the curve\'s own range shows one, the curve keeps the fit it has without them', () => {
  const own = curveRows(drawRange(24, 27, { gridLines: false }, 62));
  [{}, { gridValues: 'off' }, { forecastAxisNumbers: 'axis', gridValues: 'right' }].forEach((over) => {
    const svg = drawRange(24, 27, over, 62);
    assert.deepEqual(gridRows(svg), [[39, false]], 'Miami, a plot of 62 rows: 25 ' + JSON.stringify(over));
    assert.deepEqual(curveRows(svg), own, 'the curve as with Grid lines off ' + JSON.stringify(over));
  });
  assert.deepEqual(gridValues(drawRange(24, 27, {}, 62)), ['25']);
});

test('one line: a curve with no line in its range widens at the nearer end, to one', () => {
  [[12.4, 14.2, 'c', 'over'], [53, 57, 'f', 'under']].forEach(([lo, hi, units, where]) => {
    const svg = drawRange(lo, hi, { temperatureUnits: units });
    const rows = gridRows(svg);
    assert.equal(rows.length, 1, units + ': one line');
    const [top, bottom] = curveRows(svg);
    assert.ok(where === 'over' ? rows[0][0] < top : bottom < rows[0][0], units + ': the line ' + where + ' the curve');
    const [t0, b0] = curveRows(drawRange(lo, hi, { temperatureUnits: units, gridLines: false }));
    assert.ok(bottom - top < b0 - t0, units + ': the curve a little flatter than without grid lines');
  });
  assert.deepEqual(gridValues(drawRange(26.2, 28.8, {}, 62)), ['25'], '26 .. 29 °C: 25 and 30 as near, the lower');
  // A flat curve, 10.0 °C: both ends, 5, 10 and 15, the curve on 10.
  assert.equal(gridRows(drawRange(10, 10, {})).length, 3);
});

// The owner, 11 Dec, on Oslo's graph (°F, the high 31 and the low 22, High and low On axis, the
// values Right): "only one grid value at 30 degree is showing.. but i think there should be the 25
// degree one visible as well"; on 14 Dec one is enough. While the lines print numbers, one
// prints, on the curve's own fit where it does (temp-grid.js fit, THE ONE NUMBER). Where a second
// line is cheap, it joins with its number (THE SECOND LINE, 15 Dec): Oslo's 20, which leaves the
// curve 82 % of its height.
test('one number is enough while the lines print them', () => {
  const oslo = { temperatureUnits: 'f', forecastAxisNumbers: 'axis', gridValues: 'right' };
  const svg = drawRange(22, 31, oslo, 62);
  assert.deepEqual(gridValues(svg), ['20', '30'], 'Oslo, a plot of 62 rows');
  const plainSvg = drawRange(22, 31, Object.assign({}, oslo, { gridLines: false }), 62);
  assert.ok(curveRows(svg)[0] === curveRows(plainSvg)[0] && curveRows(svg)[1] < curveRows(plainSvg)[1],
    'the curve\'s high stays, its low lifts');
  assert.ok(curveHeight(svg) * 3 >= curveHeight(plainSvg) * 2, 'two thirds of its height at least');
  // The same day in °C: -5 alone on the curve's own fit (0 °C a row over the lines' first row), and
  // 0 joins it on the top margin row with its number, the curve keeping 89 % of its height.
  assert.deepEqual(gridValues(drawRange(-5.6, -0.6, { forecastAxisNumbers: 'axis', gridValues: 'right' }, 62)),
    ['0', '-5'], 'the same day in °C');
  assert.deepEqual(gridValues(drawRange(10, 26, {}, 46)), ['20'], 'every other line\'s number: 20');
  assert.deepEqual(gridValues(drawRange(23, 38, { temperatureUnits: 'f' }, 46)), ['30']);
  // The shortest graph: 20 joins 30, too near it for two numbers, so the rhythm, counted from the
  // lower, prints 20's: two lines and still one number.
  const shortest = drawRange(22, 31, { temperatureUnits: 'f' }, 33);
  assert.deepEqual(gridValues(shortest), ['20'], 'the shortest graph');
  assert.equal(gridRows(shortest).length, 2, 'the shortest graph\'s two lines');
  // No number on the curve's own fit (25 .. 28 °C: 25 on its margin row, its number too near the
  // zero row; 26 .. 29 °C: no line): the numbers' margins, 25 on their row, its number's ink and
  // outline (9 rows from the line down) clear of the zero row's axis line. The lines alone (Grid
  // line values Off) keep the curve's own margin, 7 rows.
  [[25, 28], [26.2, 28.8]].forEach(([lo, hi]) => {
    const range = lo + ' .. ' + hi + ' °C';
    const numbered = drawRange(lo, hi, {}, 62);
    assert.deepEqual(gridValues(numbered), ['25'], range);
    assert.deepEqual(gridRows(numbered), [[62 - 9, false]], range);
    assert.deepEqual(gridRows(drawRange(lo, hi, { gridValues: 'off' }, 62)), [[62 - 7, false]], range + ', values Off');
  });
  // SHORT GRAPHS: on 20 rows the numbers' margins would leave the curve 4 rows: no number, the
  // fit the lines alone take; 22 rows leave it 6.
  const short = drawRange(25, 28, {}, 20);
  assert.deepEqual(gridValues(short), []);
  assert.deepEqual(curveRows(short), curveRows(drawRange(25, 28, { gridValues: 'off' }, 20)));
  assert.deepEqual(gridValues(drawRange(25, 28, {}, 22)), ['25'], '22 rows');
});

// THE SECOND LINE (the owner, 15 Dec, on 3- and 5-day graphs): where the graph shows one line, the
// line a step past it joins where the curve keeps two thirds of its height; Miami's day keeps its
// one line (30 would leave the curve half its height).
test('a second line joins where the curve keeps two thirds of its height', () => {
  const miami = drawRange(24, 27, {});
  assert.equal(gridRows(miami).length, 1, 'Miami: one line');
  assert.deepEqual(gridValues(miami), ['25']);
  const week = drawRange(1.7, 8.9, {});
  assert.deepEqual(gridValues(week).sort(), ['10', '5'], 'a mild week: 5 and 10');
  const plain = curveHeight(drawRange(1.7, 8.9, { gridLines: false }));
  assert.ok(curveHeight(week) * 3 >= plain * 2 && curveHeight(week) < plain,
    'two thirds of the curve\'s height at least');
  assert.equal(gridRows(drawRange(5.6, 7.8, {})).length, 1, '5.6 .. 7.8 °C: 10 would leave it 44 %');
  assert.equal(gridRows(drawRange(5.6, 7.8, { gridValues: 'off' })).length, 1, 'with the values Off too');
});

// The code review, 14 Dec: 24.9 .. 27 °C with the values Right, on a forecast graph 3 rows tall
// (its plot 40 rows): 25 stood 8 rows over the zero row, its Gothic 24 number's ink ending on the
// row over the zero row and its outline on the axis line. A number prints only where its outline
// stays inside the plot too (temp-grid.js numbers), so the numbers' margins lift 25 by 2 rows: the
// low, 24.9, on their bottom margin row, 25 a row over it.
test("a number's outline stays inside the plot, off the zero row's axis line", () => {
  [[24.9, 27], [24.95, 27], [26.2, 28.8], [12.4, 14.2], [-5.6, -0.6]].forEach(([lo, hi]) => {
    for (let axisY = 20; axisY <= 140; axisY += 1) {
      const svg = drawRange(lo, hi, { gridValues: 'right' }, axisY);
      // A number's text stands on the row under its ink, the row its outline takes under it.
      [...svg.matchAll(/<g class="grid-num"[^>]*><text x="[\d.]+" y="(\d+)"/g)].map((m) => Number(m[1]))
        .forEach((y) => {
          const at = lo + ' .. ' + hi + ' °C on ' + axisY + ' rows';
          assert.ok(y < axisY, at + ': the outline over the axis line, not on it (' + y + ')');
          assert.ok(y - TG.INK_H - TG.OUTLINE >= 0, at + ': the outline inside the plot\'s top (' + y + ')');
        });
    }
  });
  const svg = drawRange(24.9, 27, { gridValues: 'right' }, 40);
  assert.deepEqual(gridValues(svg), ['25']);
  assert.deepEqual(gridRows(svg), [[40 - 9 - 1, false]], 'a row over the numbers\' bottom margin row');
});

// The temperature's colours (GitHub issue #167): the curve changes colour at the row 0 °C takes on its
// own scale, which is the row the 0 °C line takes (gridScale). The line is the graph's one dashed line
// here.
test('the curve is red down to the 0 °C line and on it, and white from the row under it, on every plot', () => {
  let seen = 0;
  /**
   * Hold a graph's colour change to its 0 °C line's foot.
   * @param {string} svg SVG markup.
   * @param {string} what The graph.
   */
  function atTheLine(svg, what) {
    const zero = gridRows(svg).filter((r) => r[1]);
    if (!zero.length) { return; }   // a plot too short for its lines
    assert.equal(zero.length, 1, what + ': premise: 0 °C alone is dashed');
    assert.deepEqual(colorEdges(svg), [zero[0][0] + 1], what + ': the foot of row ' + zero[0][0]);
    seen += 1;
  }
  for (let axisY = 30; axisY <= 140; axisY += 1) {
    [[-4, 4], [-8.4, 3.2], [-0.7, 6.1]].forEach(([lo, hi]) => {
      atTheLine(drawRange(lo, hi, {}, axisY), lo + ' .. ' + hi + ' °C on ' + axisY + ' rows');
      // The numbers move the margins, and the line with them (THE ONE NUMBER).
      atTheLine(drawRange(lo, hi, { gridValues: 'off' }, axisY), lo + ' .. ' + hi + ' °C, no numbers, on ' + axisY + ' rows');
    });
  }
  assert.ok(seen > 500, 'premise: ' + seen + ' graphs with the line');
  ['120', '72'].forEach((hours) => {
    const before = seen;
    atTheLine(drawDays(hours, {}, false), hours + ' h, a screen picture');
    atTheLine(FC.forecastPreview(Object.assign({}, BASE, { forecastHours: hours, gridLines: true, gridValues: 'both' }),
      EMERY, {}, { now: MONDAY }), hours + ' h, the dialog\'s preview');
    assert.equal(seen, before + 2, hours + ' h: premise: both draw the line');
  });
  // Without the lines it changes on the curve's own fit: -4 .. 4 °C in the middle of its rows.
  const plain = drawRange(-4, 4, { gridLines: false });
  assert.deepEqual(tempInks(plain), [['#FF0000'], ['#FFFFFF']]);
  const [top, bottom] = curveRows(plain);
  assert.ok(Math.abs(colorEdges(plain)[0] - 1 - (top + bottom) / 2) <= 0.5, 'the row nearest ' + (top + bottom) / 2);
  // And from 30 °C up at the 30 °C line, which is no dashed one.
  const hot = drawRange(22, 38, {});
  assert.deepEqual(tempInks(hot), [['#FF00AA'], ['#FF0000']]);
  assert.ok(gridValues(hot).includes('30'), 'premise: a line at 30 °C');
  assert.ok(gridRows(hot).some(([row]) => row + 1 === colorEdges(hot)[0]), 'its row the last in the hot colour');
});
