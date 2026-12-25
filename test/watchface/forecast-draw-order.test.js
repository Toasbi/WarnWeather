'use strict';

// The forecast graph's draw order around the filled area and the rain bars
// (forecast_layer.c forecast_update_proc and its draw_* steps). No host test compiles them, so
// this reads the source, as snooze-visual-location.test.js does; what each layer draws is the
// chart engine's, drawn pixel by pixel in test/c/chart_raster_test.c. The settings page's
// pictures mirror the same order (test/page/settings/config-blocks.test.js).

var test = require('node:test');
var assert = require('node:assert/strict');
var readC = require('../helpers/c-source.js').readC;

/**
 * The body of a C function: from its signature to the closing brace in column 0.
 * @param {string} source The file's text.
 * @param {string} signature The start of the function's definition.
 * @returns {string} The function's text.
 */
function functionBody(source, signature) {
  var start = source.indexOf(signature);
  assert.ok(start >= 0, signature + ' is defined');
  var end = source.indexOf('\n}\n', start);
  assert.ok(end > start, signature + ' ends');
  return source.slice(start, end);
}

/**
 * Where a pattern first matches in a text.
 * @param {string} text The text to search.
 * @param {RegExp} re The pattern.
 * @param {string} what What the pattern stands for, for the message.
 * @returns {number} The index of the first match.
 */
function at(text, re, what) {
  var m = re.exec(text);
  assert.ok(m, what + ' is there');
  return m.index;
}

var source = readC('src/c/layers/forecast_layer.c');
var proc = functionBody(source, '\nstatic void forecast_update_proc(Layer *layer, GContext *ctx)');
var nights = functionBody(source, '\nstatic void draw_nights(');
var barsAndLines = functionBody(source, '\nstatic void draw_bars_and_lines(');

/**
 * The filled area's night re-shade in draw_nights: from its `if` to its chart_layer().
 * @returns {{at: number, block: string}} Where its layer starts, and its text.
 */
function nightUnder() {
  var under = at(nights, /CHART_LAYER_HATCH,\s*\.from_top = SERIES_FROM_TOP\(&paint->ds\.series\[SERIES_SECOND\]\), \.hatch = \{[^}]*\.contour\s*= paint->area_pts/,
    'the filled area\'s re-shade');
  return { at: under, block: nights.slice(nights.lastIndexOf('if (p->fill_on', under),
    nights.indexOf('chart_layer(', under)) };
}

test('the plot draws its fill first, then the night, the grid lines, the bars and lines, and the curve', function () {
  // Drawing order is z-order: each step paints over the ones before it.
  var steps = ['draw_fill', 'draw_nights', 'draw_grid_lines', 'draw_bars_and_lines',
    'draw_temperature', 'draw_axis_lines', 'draw_stripe_band', 'draw_labels'];
  var called = steps.map(function (step) {
    return at(proc, new RegExp('^    ' + step + '\\(&p, ', 'm'), 'the step ' + step);
  });
  assert.deepEqual(called, called.slice().sort(function (a, b) { return a - b; }), steps.join(', '));
  // The top stripe band covers the night shading carried up into it, so it draws after it; the
  // bottom one draws the hour axis over its last row, so it comes last.
  assert.ok(proc.indexOf('draw_stripe_band(&p, paint, &c.plot, true)')
    < proc.indexOf('draw_stripe_band(&p, paint, &c.plot, false)'), 'the top band, then the bottom one');
});

test('the night hatch runs over the fill and the colour underlay covers it there', function () {
  // Inside the filled area the night shows by the underlay's colour, with the area's own hatch
  // over it in the colour the phone decided (test/forecast-graphs/domain/graph-wire.test.js:
  // the night base's own colour where the area has none).
  var over = at(nights, /CHART_LAYER_HATCH, \.hatch = \{[^}]*\.contour\s*= NULL/, 'the full-height hatch');
  var under = nightUnder();
  var dayLine = at(nights, /day_lines_draw\(&c->plot, &paint->ds\)/, 'the day line');
  assert.match(nights, /^[^{]*\{\s*if \(!p->night_on\) \{ return; \}/, 'nothing without the night shading');
  assert.ok(over < under.at, 'the re-shade draws over the full-height hatch');
  assert.ok(under.at < dayLine, 'and the day line over both');
  assert.match(under.block, /if \(p->fill_on && !theme_is_bw\(\)\)/,
    'a colour theme alone re-shades: B&W keeps the full-height hatch in the fill');
  assert.match(under.block, /\.underlay_color\s*= NIGHT_C\(NIGHT_INK_AREA_BASE\)/,
    'in the night base');
  assert.match(under.block, /\.hatch_color\s*= NIGHT_C\(NIGHT_INK_AREA_HATCH\)/,
    'with the area\'s hatch over it, in the colour the phone sent');
  assert.match(under.block, /\.spacing\s*= night_hatch_spacing,/,
    'always at the night hatch\'s stride, so it runs on from the hatch above the fill');
});

test('the Main metric\'s line without its fill draws behind the rain bars', function () {
  // The owner, 2026-12-12: "the precipitation metric, if its not the area fill, always behind
  // the rain bars". Its marks, and every other metric's, stay over the bars.
  assert.match(barsAndLines, /const bool line_behind = p->line_on && !p->fill_on\s*&& series_style_pick\(second->line, CHART_LINE_SOLID\) == CHART_LINE_SOLID;/,
    'a solid line without its fill');
  var behind = at(barsAndLines, /if \(line_behind\) \{\s*draw_metric_line\(p, r, second,/, 'the line behind the bars');
  var bars = at(barsAndLines, /CHART_LAYER_BARS/, 'the rain bars');
  var over = at(barsAndLines, /if \(p->line_on && !line_behind\) \{\s*draw_metric_line\(p, r, second,/,
    'the line over its fill, or the marks');
  var marks = at(barsAndLines, /for \(SeriesId sid = SERIES_THIRD; sid < SERIES_BARS; \+\+sid\)/, 'the other metrics');
  assert.ok(behind < bars, 'the line draws before the bars');
  assert.ok(bars < over, 'the line over its fill, or the marks, after them');
  assert.ok(over < marks, 'and the other metrics\' marks over the Main metric');
  assert.equal(source.split('draw_metric_line(p, r, second,').length - 1, 2,
    'the Main metric draws at those two places only');
});
