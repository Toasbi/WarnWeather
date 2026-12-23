// test/page/forecast-graphs/preview-days.test.js — the forecast preview's days mode (Forecast
// length 3 days or 5 days, emery: docs/adr/0014-the-days-graph-has-a-series-of-its-own.md):
// src/pkjs/page/forecast-graphs/preview-forecast.js draws forecast-sample.js' days as the watch
// draws a days graph (forecast_days.h, mirrored by days-graph.js): a whole number of pixels a step,
// a bar a step, the axis' ticks and each whole day's weekday under them, the steps before now in the
// past colour, and no axis strip.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

global.PConf = global.PConf || {};
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
const E = require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const FC = require('../../../src/pkjs/page/forecast-graphs/preview-forecast.js');
const FS = require('../../../src/pkjs/page/forecast-graphs/forecast-sample.js');
const days = require('../../../src/pkjs/forecast-graphs/domain/days-graph.js');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');
const { splitRings } = require('../../helpers/page-rows.js');
const { lineVertices, near } = require('../../helpers/line-path.js');
const { tempStrokes, freezingY } = require('../../helpers/temp-curve.js');

const EMERY = platform.computeEnv({ platform: 'emery' });
const BASALT = platform.computeEnv({ platform: 'basalt' });
const DIORITE = platform.computeEnv({ platform: 'diorite' });
// Monday 7 December 2026.
const MONDAY = new Date(2026, 11, 7, 12);
const S0 = Object.assign(E.hydrate(schema, {}, EMERY), { forecastHours: '120', forecastAxisNumbers: 'graph',
  theme: 'dark', temperatureUnits: 'c', barSource: 'rain' });
// A screen picture's band on emery (preview-watch.js graphBand): a watch pixel a frame unit.
const WATCH = { u: 1, f: 1, w: 200, h: 120, pad: 2, large: false };

/**
 * The preview of some settings, on emery unless told otherwise.
 * @param {Object} over Settings over S0.
 * @param {Object} [opts] forecastPreview's opts over { now: MONDAY }.
 * @param {Object} [env] Platform env.
 * @returns {string} SVG markup.
 */
function draw(over, opts, env) {
  return FC.forecastPreview(Object.assign({}, S0, over), env || EMERY, {}, Object.assign({ now: MONDAY }, opts));
}

/**
 * The weekdays a preview prints under its axis, each with its left edge.
 * @param {string} svg SVG markup.
 * @returns {Array.<Array>} [name, x] pairs.
 */
function weekdays(svg) {
  const g = /<g class="days-labels"[^>]*>([\s\S]*?)<\/g>/.exec(svg);
  return g ? [...g[1].matchAll(/<text x="(\d+)"[^>]*font-size="(\d+)"[^>]*>(\w+)<\/text>/g)]
    .map((m) => [m[3], Number(m[1]), Number(m[2])]) : [];
}

/**
 * The ticks a preview draws under its axis row at `y`: the tick rects' x and height.
 * @param {string} svg SVG markup.
 * @param {number} y The axis row.
 * @returns {Array.<Array.<number>>} [x, height] pairs.
 */
function ticks(svg, y) {
  return [...svg.matchAll(new RegExp('<rect x="([\\d.]+)" y="' + y + '" width="1" height="(5|7)"', 'g'))]
    .map((m) => [Number(m[1]), Number(m[2])]);
}

test('the days sample: 3-hour steps from midnight, 26 or 41 of them, each day named from today', () => {
  const five = FS.days(5, 'c', MONDAY), three = FS.days(3, 'c', MONDAY);
  assert.equal(five.startHour, 0);
  assert.equal(five.stepHours, days.STEP_H);
  FS.SERIES.forEach((k) => {
    assert.equal(five[k].length, FS.DAYS_VALUES[5], '5 days: ' + k);
    assert.equal(three[k].length, FS.DAYS_VALUES[3], '3 days: ' + k);
  });
  assert.equal(FS.DAYS_VALUES[5], days.STEPS_MAX, '5 days\' 40 steps and the vertex past them');
  assert.equal(FS.DAYS_VALUES[3], 26, '3 days run on to the 200 px plot\'s edge: 25 steps of 8 px');
  assert.deepEqual(five.weekdays, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  assert.deepEqual(FS.days(3, 'c', new Date(2026, 11, 12)).weekdays, ['Sat', 'Sun', 'Mon', 'Tue']);
  assert.deepEqual(FS.days(4, 'c', MONDAY).temps, five.temps, 'any other count draws 5');
  assert.equal(five.nowHour, 15);
  assert.equal(five.nights.length, 6, 'the night before the first day\'s morning, and one a day');
  five.nights.forEach(([a, b]) => assert.ok(a >= 0 && b <= 40 && a < b));
  const f = FS.days(5, 'f', MONDAY);
  assert.deepEqual(f.temps, five.temps.map((v) => Math.round(v * 9 / 5 + 32)));
  assert.deepEqual(f.rain, five.rain, 'only the temperature-axis series convert');
});

test('5 days: a rain bar 2 px wide each 5 px step, past its tick and pad, from the step that holds now', () => {
  const svg = draw({}, { bare: true, axisY: 100, bleed: false, watch: WATCH });
  const plain = draw({ barSource: 'off' }, { bare: true, axisY: 100, bleed: false, watch: WATCH });
  const had = new Set(plain.match(/<rect [^>]*><\/rect>/g));
  const added = (svg.match(/<rect [^>]*><\/rect>/g) || []).filter((r) => !had.has(r));
  // On the dark theme, each bar's ring: the background a pixel each side of it and over it.
  const { rings, others: bars } = splitRings(added);
  assert.ok(bars.length > 0, 'premise: the rainy steps\' bars');
  const s = days.span(5, 41, 200);
  const xs = new Set();
  bars.forEach((r) => {
    const x = Number(/ x="([\d.]+)"/.exec(r)[1]);
    assert.equal(Number(/width="([\d.]+)"/.exec(r)[1]), s.bar);
    const i = (x - s.tickW - s.pad) / s.pitch;
    assert.ok(Number.isInteger(i) && i >= 5 && i < 40, 'step ' + i + ': a bar on a step after the past');
    xs.add(x);
  });
  assert.equal(rings.length, xs.size, 'a ring a bar');
  rings.forEach((r) => {
    assert.ok(xs.has(Number(/ x="([\d.]+)"/.exec(r)[1]) + 1), 'from a pixel left of its bar');
    assert.equal(Number(/width="([\d.]+)"/.exec(r)[1]), s.bar + 2, 'to a pixel right of it');
  });
});

test('every tick and every midnight line stands in the middle column of its gap, a pad each side', () => {
  [['120', 5], ['72', 3]].forEach(([hours, d]) => {
    const n = d === 5 ? 41 : 26;
    const s = days.span(d, n, 200);
    const svg = draw({ forecastHours: hours, dayNightShading: true }, { bare: true, axisY: 100, bleed: false, watch: WATCH });
    const plain = draw({ forecastHours: hours, dayNightShading: true, barSource: 'off' },
      { bare: true, axisY: 100, bleed: false, watch: WATCH });
    const had = new Set(plain.match(/<rect [^>]*><\/rect>/g));
    const added = (svg.match(/<rect [^>]*><\/rect>/g) || []).filter((r) => !had.has(r));
    const xw = (r) => [Number(/ x="([\d.]+)"/.exec(r)[1]), Number(/width="([\d.]+)"/.exec(r)[1])];
    // The rings round the bars (the dark theme's background), which fill the pads beside them.
    const split = splitRings(added);
    const rings = split.rings.map(xw);
    const bars = split.others.map(xw);
    assert.ok(bars.length > 0, d + ' days: premise, the bars');
    const t = ticks(svg, 100).map((k) => k[0]);
    const midnights = [...svg.matchAll(/<line x1="([\d.]+)" y1="0" x2="\1" y2="[\d.]+" stroke="[^"]+" stroke-width="0.7">/g)]
      .map((m) => Number(m[1])).filter((x) => x > 0);   // step 0 is the plot's edge, never a midnight
    assert.ok(t.length > 0 && midnights.length > 0, d + ' days: premise, the ticks and the midnight lines');
    assert.deepEqual(midnights, t.filter((x, i) => ticks(svg, 100)[i][1] === 7), d + ' days: a line on each big tick');
    t.concat(midnights).forEach((x) => {
      assert.equal(x % s.pitch, 0, d + ' days: ' + x + ' on a step\'s tick column');
      bars.forEach(([bx, w]) => assert.ok(bx > x + 1 || bx + w < x, d + ' days: ' + x + ' a pad clear of the bars'));
      rings.forEach(([sx, w]) => assert.ok(sx > x || sx + w <= x, d + ' days: ' + x + ' clear of the rings too'));
    });
    bars.forEach(([bx, w]) => {
      assert.equal(w, s.bar);
      assert.equal((bx - s.tickW - s.pad) % s.pitch, 0, d + ' days: a bar a tick column and a pad past its step');
    });
  });
});

test('the axis: a 7 px tick at each midnight, 5 px every 6 hours, and the whole days\' weekdays in Gothic 18', () => {
  const five = draw({}, { bare: true, axisY: 100, bleed: false, watch: WATCH });
  const t5 = ticks(five, 100);
  assert.deepEqual(t5.filter((t) => t[1] === 7).map((t) => t[0]), [40, 80, 120, 160, 200].map((x) => x),
    'a big tick on each new day\'s first step');
  assert.equal(t5.filter((t) => t[1] === 5).length, 15, 'three small ones a day');
  assert.deepEqual(weekdays(five).map((w) => w[0]), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  weekdays(five).forEach(([name, x, size], d) => {
    assert.equal(size, 18, name + ': Gothic 18');
    assert.ok(x > d * 40 && x < (d + 1) * 40 - 20, name + ' centred in its 40 px day');
  });
  const three = draw({ forecastHours: '72' }, { bare: true, axisY: 100, bleed: false, watch: WATCH });
  const t3 = ticks(three, 100);
  assert.deepEqual(t3.filter((t) => t[1] === 7).map((t) => t[0]), [64, 128, 192]);
  assert.equal(t3.filter((t) => t[1] === 5).length, 9);
  assert.deepEqual(weekdays(three).map((w) => w[0]), ['Mon', 'Tue', 'Wed'], 'the 4th day, cut at the edge, has none');
  // The dialog's preview draws them the same, a frame unit a watch pixel, its axis 10 rows up.
  assert.deepEqual(weekdays(draw({})), weekdays(draw({}, { bare: true, bleed: false })));
  assert.deepEqual(ticks(draw({}), 84), t5);
});

test('with Bold values the weekdays print in Gothic 18 Bold, as the numbers do, each inside its day', () => {
  const opts = { bare: true, axisY: 100, bleed: false, watch: WATCH };
  /**
   * The weekdays' font weights.
   * @param {string} svg SVG markup.
   * @returns {Array.<string>} Each label's font-weight.
   */
  const weights = (svg) => [.../<g class="days-labels"[^>]*>([\s\S]*?)<\/g>/.exec(svg)[1]
    .matchAll(/font-weight="(\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(weights(draw({ statusBoldAll: false }, opts)), Array(5).fill('400'), 'Bold values off: the regular face');
  [5, 3].forEach((n) => {
    const over = { statusBoldAll: true, forecastHours: String(n * 24) };
    assert.deepEqual(weights(draw(over, opts)), Array(n).fill('700'), n + ' days: the bold face');
    // The dialog's preview prints them as the watch does.
    assert.deepEqual(weights(draw(over)), Array(n).fill('700'), n + ' days, the dialog\'s preview');
  });
  // Every weekday the watch prints (strftime's %a: the app sets no locale, date_format.h) fits its
  // day at 5 days in bold: a days graph has no axis strip, so its plot is the screen's 200 px.
  const dayW = days.dayW(days.pitch(5, 200));
  assert.equal(dayW, 40);
  const names = [7, 8, 9, 10, 11, 12, 13].map((d) => FS.days(5, 'c', new Date(2026, 11, d, 12)).weekdays[0]);
  assert.deepEqual(names, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  names.forEach((name) => assert.ok(WT.width(18, true, name) <= dayW, name + ' in Gothic 18 Bold fits a 40 px day'));
  weekdays(draw({ statusBoldAll: true }, opts)).forEach(([name, x], d) => {
    assert.ok(x >= d * dayW && x + WT.width(18, true, name) <= (d + 1) * dayW, name + ' inside its day');
  });
});

test('outside a screen picture a days graph\'s frame is an hourly graph\'s height: its axis rises for the weekdays', () => {
  const height = (svg) => Number(/viewBox="0 0 200 ([\d.]+)"/.exec(svg)[1]);
  [undefined, { bare: true, bleed: false }].forEach((opts) => {
    const what = opts ? 'a bare frame' : 'with its legend';
    assert.equal(height(draw({}, opts)), height(draw({ forecastHours: '24' }, opts)), what);
    assert.equal(height(draw({ forecastHours: '72' }, opts)), height(draw({ forecastHours: '24' }, opts)), what);
  });
  const svg = draw({});
  const base = Number(/<g class="days-labels" transform="scale\(1\)"><text x="\d+" y="(\d+)"/.exec(svg)[1]);
  assert.equal(base, 84 + 2 + 18, 'the weekdays\' foot: 2 rows under the axis, Gothic 18 high');
  // The legend's first row: the temperature's swatch, after the weekdays (in one colour, a line).
  const one = draw({ tempFreezeBlue: false });
  const swatch = /<line x1="8" y1="([\d.]+)"[^>]*stroke-width="2.2"/.exec(one.slice(one.indexOf('class="days-labels"')));
  assert.ok(Number(swatch[1]) > base, 'the legend under them');
});

test('the steps before now draw the temperature alone, in the past colour, a pixel thinner', () => {
  const svg = draw({}, { bare: true, axisY: 100, bleed: false, watch: WATCH });
  const past = /<path class="past" d="M ?([\d.]+)[^"]*" fill="none" stroke="([^"]+)" stroke-width="([\d.]+)"/.exec(svg);
  assert.ok(past, 'the past curve');
  assert.equal(past[2], '#AA5555', 'GColorRoseVale on a colour theme');
  assert.equal(Number(past[1]), 0);
  const now = /<path d="M ?([\d.]+)[^"]*" fill="none" stroke="([^"]+)" stroke-width="([\d.]+)" stroke-linecap="round">/
    .exec(svg.slice(svg.indexOf('class="past"')));
  assert.equal(Number(now[1]), 5 * 5, 'the curve from the step that holds now on (15:00, step 5)');
  assert.equal(Number(past[3]), Number(now[3]) - 1);
  const bw = draw({ theme: 'bw' }, { bare: true, axisY: 100, bleed: false, watch: WATCH });
  assert.match(bw, /<path class="past" d="[^"]*" fill="none" stroke="#FFFFFF"/,
    'a black-and-white theme draws its past in the foreground');
  assert.equal(draw({ forecastHours: '24' }).indexOf('class="past"'), -1, 'an hourly graph has no past');
});

test('a days graph has no axis strip: On axis draws as On graph, Grid line values\' Auto on both sides', () => {
  assert.equal(draw({ forecastAxisNumbers: 'axis' }), draw({ forecastAxisNumbers: 'graph' }));
  assert.doesNotMatch(draw({ forecastAxisNumbers: 'axis' }), /class="axis-strip"/);
  const grid = draw({ forecastAxisNumbers: 'axis', gridLines: true, gridValues: 'auto' },
    { bare: true, axisY: 100, bleed: false, watch: WATCH });
  const nums = [...grid.matchAll(/<g class="grid-num"[\s\S]*?<text x="(\d+)"/g)].map((m) => Number(m[1]));
  assert.ok(nums.length >= 2, 'premise: the grid lines\' numbers');
  assert.ok(nums.some((x) => x < 50) && nums.some((x) => x > 150), 'on both sides (the owner, 19 Dec): ' + nums);
});

test('a sample the caller hands is drawn only when it is a days sample; off emery a stored days graph is 24 h', () => {
  assert.equal(draw({}, { sample: FS.sample(25) }), draw({}), 'an hourly sample: the days sample still');
  const other = FS.days(5, 'c', new Date(2026, 11, 10));
  assert.deepEqual(weekdays(draw({}, { sample: other })).map((w) => w[0]), ['Thu', 'Fri', 'Sat', 'Sun', 'Mon']);
  const basalt = Object.assign(E.hydrate(schema, {}, BASALT), { forecastHours: '120' });
  const svg = FC.forecastPreview(basalt, BASALT, {}, { now: MONDAY });
  assert.equal(weekdays(svg).length, 0);
  assert.equal(svg, FC.forecastPreview(Object.assign({}, basalt, { forecastHours: '24' }), BASALT, {}, { now: MONDAY }));
});

// BLUE BELOW FREEZING (GitHub issue #167). The watch draws its temperature red down to the row
// 0 °C, 32 °F, takes on the curve's own scale, that row included, and blue from the row under it
// (chart.c chart_line_piece, temp_axis_pad.h temp_axis_cold_rows); a days graph's steps before now
// in their own two. The days sample runs from -3 to 7 °C and crosses freezing before now and after.
const PICTURE = { bare: true, axisY: 100, bleed: false, watch: WATCH };

/**
 * What a preview strokes its temperature with, in the order drawn: '#RRGGBB' for a path drawn
 * whole, '#RRGGBB over' and '#RRGGBB under' for one shown on its side of freezing alone.
 * @param {string} svg SVG markup.
 * @returns {string[]}
 */
function inks(svg) {
  const y = freezingY(svg);
  return tempStrokes(svg).map((s) => s.color + (!s.band ? '' : s.band.bottom === y ? ' over' : ' under'));
}

/**
 * The days sample with each temperature changed.
 * @param {function(number): number} change A temperature to its new one.
 * @param {string} [units] The display unit ('c').
 * @returns {Object} forecastPreview's opts, a screen picture's.
 */
function pictureOf(change, units) {
  const sample = FS.days(5, units || 'c', MONDAY);
  return Object.assign({}, PICTURE, { sample: Object.assign({}, sample, { temps: sample.temps.map(change) }) });
}

/**
 * A screen picture of an hourly day that runs from -5 to 6 °C on a 144 px watch, which has no days
 * graph.
 * @param {number} rows The watch pixels over its hour axis.
 * @param {Object} [over] Settings over S0.
 * @returns {string} SVG markup.
 */
function picture144(rows, over) {
  const u = 200 / 144, day = FS.sample(25);
  return draw(over || {}, { bare: true, axisY: rows * u, bleed: false,
    watch: { u, f: 0, w: 144, h: (rows + 16) * u, pad: 0, large: false },
    sample: Object.assign({}, day, { temps: day.temps.map((t) => t - 18) }) }, BASALT);
}

test('below freezing the temperature is blue, before now too: the whole curve in each colour, cut at freezing\'s row', () => {
  assert.deepEqual([FS.days(5, 'c', MONDAY).temps[6], FS.days(5, 'f', MONDAY).temps[6]], [0, 32],
    'premise: the step after now is at freezing');
  // GColorVividCerulean on the dark theme and GColorBlueMoon on the light one, the past GColorLiberty on both.
  [['dark', '#00AAFF'], ['light', '#0055FF']].forEach(([theme, blue]) => {
    ['c', 'f'].forEach((units) => ['120', '72'].forEach((hours) => [PICTURE, undefined].forEach((opts) => {
      const what = [theme, units, hours, opts ? 'a screen picture' : 'the dialog\'s preview'].join(', ');
      const svg = draw({ theme, temperatureUnits: units, forecastHours: hours }, opts);
      assert.deepEqual(inks(svg), ['#AA5555 over', '#FF0000 over', '#5555AA under', blue + ' under'], what);
      const [past, now, pastCold, nowCold] = tempStrokes(svg);
      assert.deepEqual([past.past, pastCold.past, now.past, nowCold.past], [true, true, false, false], what);
      // Both colours stroke one path, so its corners are the whole curve's.
      assert.deepEqual([pastCold.d, pastCold.width], [past.d, past.width], what + ': before now');
      assert.deepEqual([nowCold.d, nowCold.width], [now.d, now.width], what + ': from now on');
      // The present's second vertex is the step at freezing: the red ends at the foot of the row
      // nearest it.
      const y = lineVertices(now.d)[1][1], row = freezingY(svg) - 1;
      assert.ok(Number.isInteger(row) && Math.abs(row - y) <= 0.5, what + ': freezing at y ' + y + ', its row ' + row);
    })));
  });
});

test('a 144 px watch\'s picture changes colour at a row of that watch\'s own pixels, 200 / 144 units each', () => {
  const u = 200 / 144;
  assert.equal(FS.sample(25).temps[6] - 18, 0, 'premise: the seventh hour is at freezing');
  for (let rows = 40; rows <= 110; rows += 1) {
    const svg = picture144(rows), foot = freezingY(svg);
    const y = lineVertices(tempStrokes(svg)[0].d)[6][1], row = Math.round(foot / u) - 1;
    assert.ok(near(foot, (row + 1) * u), rows + ' rows: its foot at y ' + foot);
    assert.ok(Math.abs(row - y / u) <= 0.51, rows + ' rows: freezing at row ' + y / u + ', the red ends with row ' + row);
  }
});

test('a curve on one side of freezing is drawn once, in no band: all red as it always was, or all blue', () => {
  const red = ['#AA5555', '#FF0000'], blue = ['#5555AA', '#00AAFF'];
  [
    ['2 .. 12 °C', (t) => t + 5, 'c', red],
    ['0 .. 10 °C, its low on freezing\'s row', (t) => t + 3, 'c', red],
    ['-13 .. -3 °C', (t) => t - 10, 'c', blue],
    ['-11 .. -1 °C, its high a degree under', (t) => t - 8, 'c', blue],
    ['36 .. 54 °F', (t) => t + 9, 'f', red],
    ['9 .. 27 °F, over 0 yet frozen', (t) => t - 18, 'f', blue],
    ['a flat 0 °C', () => 0, 'c', red],
    ['a flat -4 °C', () => -4, 'c', blue],
    ['a flat 20 °F', () => 20, 'f', blue],
  ].forEach(([what, change, units, want]) => {
    const opts = pictureOf(change, units);
    const svg = draw({ temperatureUnits: units }, opts);
    assert.deepEqual(inks(svg), want, what);
    assert.equal(svg.split('<svg').length, 2, what + ': no <svg> in the picture\'s own');
    // Red, it is the markup of a graph without the blue, to the byte.
    const plain = draw({ temperatureUnits: units, tempFreezeBlue: false }, opts);
    assert.deepEqual(inks(plain), red, what + ', the switch off');
    if (want === red) { assert.equal(svg, plain, what); }
  });
  // The light theme's own blue; and a high right on freezing keeps its peak red.
  assert.deepEqual(inks(draw({ theme: 'light' }, pictureOf((t) => t - 10))), ['#5555AA', '#0055FF']);
  assert.deepEqual(inks(draw({}, pictureOf((t) => t - 7))), ['#AA5555 over', '#FF0000 over', '#5555AA under', '#00AAFF under']);
});

test('one ink with the switch off, on a Black & White theme and on a black-and-white watch', () => {
  assert.deepEqual(inks(draw({ tempFreezeBlue: false }, PICTURE)), ['#AA5555', '#FF0000']);
  assert.deepEqual(inks(draw({ tempFreezeBlue: false, theme: 'light' }, PICTURE)), ['#AA5555', '#FF0000']);
  [['bw', '#FFFFFF'], ['bw-light', '#000000']].forEach(([theme, ink]) => {
    const svg = draw({ theme }, PICTURE);
    assert.deepEqual(inks(svg), [ink, ink], theme);
    assert.equal(svg, draw({ theme, tempFreezeBlue: false }, PICTURE), theme + ': whatever the switch says');
  });
  // An hourly graph that freezes, on the watches without a days graph.
  const hourly = FS.sample(25);
  const winter = { bare: true, bleed: false, sample: Object.assign({}, hourly, { temps: hourly.temps.map((t) => t - 18) }) };
  assert.ok(Math.min(...winter.sample.temps) < 0 && Math.max(...winter.sample.temps) > 0, 'premise: it crosses freezing');
  assert.deepEqual(inks(draw({}, winter, DIORITE)), ['#FFFFFF'], 'a black-and-white watch, on its dark theme');
  assert.deepEqual(inks(draw({}, winter, BASALT)), ['#FF0000 over', '#00AAFF under'], 'a color one');
  assert.deepEqual(inks(draw({ theme: 'light' }, winter, BASALT)), ['#FF0000 over', '#0055FF under']);
});

// The page shows several pictures of one graph, some of them hidden, and looks an id up in the
// first that has it: a clip in a hidden one leaves the others' curves unclipped, or hides them.
test('the two colours add no id to a picture, and refer to none', () => {
  /**
   * The ids a picture gives and those it refers to.
   * @param {string} svg SVG markup.
   * @returns {string[]}
   */
  const ids = (svg) => svg.match(/\bid="[^"]*"|url\([^)]*\)|href="[^"]*"/g);
  const off = { tempFreezeBlue: false };
  ['dark', 'light'].forEach((theme) => [
    ['a 5-day screen picture', (over) => draw(over, PICTURE)],
    ['the dialog\'s preview', (over) => draw(over)],
    ['a 144 px watch\'s picture', (over) => picture144(60, over)],
  ].forEach(([what, of]) => {
    const both = of({ theme });
    assert.ok(freezingY(both) > 0, what + ', ' + theme + ': premise: it draws the two colours');
    // In one colour the curve has none (its paths hold their own points and a '#RRGGBB').
    assert.deepEqual(ids(both), ids(of(Object.assign({ theme }, off))), what + ', ' + theme);
  }));
});
