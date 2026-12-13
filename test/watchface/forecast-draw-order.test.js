'use strict';

// The forecast graph's draw order around the filled area and the rain bars
// (forecast_layer.c forecast_update_proc). No host test compiles the update proc, so this
// reads the source, as snooze-visual-location.test.js does; what each layer draws is the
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

var proc = functionBody(readC('src/c/layers/forecast_layer.c'),
  'static void forecast_update_proc(Layer *layer, GContext *ctx)');

/**
 * The filled area's night re-shade in forecast_update_proc: from its `if` to its chart_layer().
 * @returns {{at: number, block: string}} Where its layer starts, and its text.
 */
function nightUnder() {
  var under = at(proc, /CHART_LAYER_HATCH, \.from_top = second_top, \.hatch = \{[^}]*\.contour\s*= area_pts/,
    'the filled area\'s re-shade');
  return { at: under, block: proc.slice(proc.lastIndexOf('if (', under), proc.indexOf('chart_layer(', under)) };
}

test('the night hatch runs over the fill and the colour underlay covers it there', function () {
  // Inside the filled area the night shows by the underlay's colour, with the area's own hatch
  // over it in the colour the phone decided (test/forecast-graphs/domain/graph-wire.test.js:
  // the night base's own colour where the area has none).
  var over = at(proc, /CHART_LAYER_HATCH, \.hatch = \{[^}]*\.contour\s*= NULL/, 'the full-height hatch');
  var under = nightUnder();
  var dayLine = at(proc, /day_lines_draw\(&cr, ds\)/, 'the day line');
  assert.ok(over < under.at, 'the re-shade draws over the full-height hatch');
  assert.ok(under.at < dayLine, 'and the day line over both');
  assert.match(under.block, /if \(night_on && fill_on && !theme_is_bw\(\)\)/,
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
  assert.match(proc, /const bool line_behind = line_on && !fill_on\s*&& series_style_pick\(second->line, CHART_LINE_SOLID\) == CHART_LINE_SOLID;/,
    'a solid line without its fill');
  var behind = at(proc, /if \(line_behind\) \{\s*draw_metric_line\(fr, second,/, 'the line behind the bars');
  var bars = at(proc, /CHART_LAYER_BARS/, 'the rain bars');
  var over = at(proc, /if \(line_on && !line_behind\) \{\s*draw_metric_line\(fr, second,/,
    'the line over its fill, or the marks');
  var marks = at(proc, /for \(SeriesId sid = SERIES_THIRD; sid < SERIES_BARS; \+\+sid\)/, 'the other metrics');
  assert.ok(behind < bars, 'the line draws before the bars');
  assert.ok(bars < over, 'the line over its fill, or the marks, after them');
  assert.ok(over < marks, 'and the other metrics\' marks over the Main metric');
  assert.equal(proc.split('draw_metric_line(fr, second,').length - 1, 2,
    'the Main metric draws at those two places only');
});
