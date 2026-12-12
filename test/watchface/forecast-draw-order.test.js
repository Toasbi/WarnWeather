'use strict';

// The forecast graph's draw order around the filled area and the rain bars
// (forecast_layer.c forecast_update_proc, chart.c chart_render_hatch). No host test
// compiles the update proc, so this reads the source, as snooze-visual-location.test.js
// does. The settings page's pictures mirror the same order
// (test/page/settings/config-blocks.test.js).

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var ROOT = path.join(__dirname, '..', '..');

/**
 * A file of the repository as text.
 * @param {string} relative Its path from the repository's root.
 * @returns {string} Its text.
 */
function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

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

var proc = functionBody(read('src/c/layers/forecast_layer.c'),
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
  // The owner, 2026-12-12: no night hatch inside the filled area, only its darker underlay.
  var over = at(proc, /CHART_LAYER_HATCH, \.hatch = \{[^}]*\.contour\s*= NULL/, 'the full-height hatch');
  var under = nightUnder();
  var dayLine = at(proc, /day_lines_draw\(&cr, ds\)/, 'the day line');
  assert.ok(over < under.at, 'the re-shade draws over the full-height hatch');
  assert.ok(under.at < dayLine, 'and the day line over both');
  assert.match(under.block, /if \(night_on && fill_on && !theme_is_bw\(\)\)/,
    'a colour theme alone re-shades: B&W keeps the full-height hatch in the fill');
  assert.match(under.block, /\.underlay_color\s*= NIGHT_C\(NIGHT_INK_AREA_BASE\)/,
    'in the night base');
});

test('over a night base that is the fill\'s own colour, the area\'s hatch draws over the underlay', function () {
  // The owner, 2026-12-12, dropping the hatch: "the hatch fill already has a different color and
  // indicates the night". Where the night base is the fill's colour nothing else shows the night,
  // so the area's hatch stays there, in its own colour; elsewhere the underlay alone.
  var block = nightUnder().block;
  assert.match(block, /const bool area_hatch =\s*NIGHT_C\(NIGHT_INK_AREA_BASE\)\.argb == second->line\.fill_color\.argb;/,
    'the night base against the colour the fill is drawn in');
  assert.match(block, /\.hatch_color\s*= NIGHT_C\(NIGHT_INK_AREA_HATCH\)/, 'in the area\'s hatch colour');
  assert.match(block, /\.spacing\s*= area_hatch \? night_hatch_spacing : 0/,
    'at the night hatch\'s stride, so it runs on from the hatch above the fill; else none');
});

test('the area re-shade under a contour is the underlay, with the hatch over it when it has a stride', function () {
  var hatch = functionBody(read('src/c/appendix/chart.c'),
    'static void chart_render_hatch(const ChartRender *r, const ChartHatchLayer *hl)');
  var start = at(hatch, /if \(hl->contour != NULL\) \{/, 'the contour arm');
  var arm = hatch.slice(start, hatch.indexOf('#endif', start));
  var fill = at(arm, /graphics_fill_rect\(ctx, col,/, 'each column filled with the underlay');
  var dots = at(arm, /hatch_fill_rect_raw\(ctx, col, hl->hatch_color, hl->spacing\);/,
    'the hatch over the same column, in the layer\'s colour and stride (0: none)');
  assert.ok(fill < dots, 'the underlay first, the hatch over it');
  // The bare emitter: it returns at once for a stride of 0 and never sets the fill colour,
  // which the arm sets once for every column.
  var emitter = functionBody(read('src/c/appendix/hatch.c'), 'static void hatch_fill(');
  assert.match(emitter, /if \(stride <= 0 \|\| rect\.size\.w <= 0 \|\| rect\.size\.h <= 0\)\s*\{\s*return;/,
    'a stride of 0 draws nothing');
});

test('a dark wind fill at night shows the hatch inside the fill, and Chance of rain doesn\'t', function () {
  // The watch's rule over the bytes the phone sends it: the area's hatch draws where the night
  // base [6] is the fill's colour [1], in the hatch colour [7] (graph-wire.js buildLineStyleBytes,
  // which the watch stores as NIGHT_COLORS and the fill colour).
  var block = nightUnder().block;
  assert.match(block, /area_hatch =\s*NIGHT_C\(NIGHT_INK_AREA_BASE\)\.argb == second->line\.fill_color\.argb/,
    'the rule: the night base [6] against the fill [1]');
  assert.match(block, /\.hatch_color\s*= NIGHT_C\(NIGHT_INK_AREA_HATCH\)/, 'in the hatch colour [7]');
  var graphWire = require('../../src/pkjs/forecast-graphs/domain/graph-wire.js');
  /**
   * What the watch draws inside the fill at night, for one Main metric on the dark theme.
   * @param {string} metric The Main metric.
   * @param {Object} [more] Settings over the built-ins.
   * @returns {?number} The hatch's GColor8 byte, or null for the underlay alone.
   */
  function inTheFill(metric, more) {
    var bytes = graphWire.buildLineStyleBytes(Object.assign({ theme: 'dark', secondaryLine: metric,
      secondaryLineFill: true, dayNightShading: true }, more || {}), { platform: 'emery' });
    return bytes[6] === bytes[1] ? bytes[7] : null;
  }
  assert.equal(inTheFill('wind'), 0xE8, 'wind: Army green over Army green, so the Limerick hatch');
  assert.equal(inTheFill('gust'), 0xEA, 'gust: Dark gray over Dark gray, so the Light gray hatch');
  assert.equal(inTheFill('pressure'), 0xF4, 'pressure: Windsor tan over Windsor tan, so the Orange hatch');
  assert.equal(inTheFill('precip_prob'), null, 'Chance of rain: Oxford blue under a Duke blue fill, no hatch');
  assert.equal(inTheFill('wind', { gcWindFillDark: 0xAA00AA }), 0xF7,
    'a picked fill with its night left to follow it: the hatch a level lighter (Shocking pink)');
  assert.equal(inTheFill('wind', { gcWindNightDark: 0x0000AA }), null, 'a night picked apart from the fill: none');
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

test('over a fill, the dark colour theme\'s multicoloured rain bars cut a 1 px gap on each side and past their free end', function () {
  // The owner, 2026-12-12: "The 1 px gap beside the multicoloured rain bars, in black (the theme
  // background...)", and "the black around the multi color bars should be also at the top". The
  // forecast asks for the gaps over its fill (a black-and-white watch's image asks for none), and
  // the bars draw them around tiered bars, where colour-dark draws no halo: the light theme's
  // ring, a row past the free end too, under the bar and without the outline.
  var barsAt = at(proc, /CHART_LAYER_BARS/, 'the rain bars');
  var barsLayer = proc.slice(barsAt, proc.indexOf('chart_layer(', barsAt));
  assert.match(barsLayer, /\.gaps = PBL_IF_COLOR_ELSE\(fill_on, false\)/, 'the gaps, over a fill');
  var bars = functionBody(read('src/c/appendix/chart.c'),
    'static void chart_render_bars(const ChartRender *r, const ChartBarsLayer *b)');
  assert.match(bars, /const bool dark = !theme_is_bw\(\) && !theme_is_light\(\);/, 'colour-dark');
  var halo = at(bars, /if \(!dark \|\| \(b->gaps && b->num_stops > 1\)\) \{/,
    'every theme\'s halo, or colour-dark\'s gaps around the multicoloured bars');
  var block = bars.slice(halo, bars.indexOf('}', halo));
  assert.match(block, /graphics_context_set_fill_color\(r->ctx, theme_bg\(\)\);/, 'in the background');
  assert.match(block,
    /GRect\(bar_x - 1, chart_flip_span_y\(zero, dir, 0, bar_h \+ 1\), w \+ 2,\s*bar_h \+ 1\)/,
    'a pixel on each side of the bar and a row past its free end, in every theme that draws it');
  var tiers = at(bars, /for \(int k = 0; k < b->num_stops; \+\+k\)/, 'the bar\'s tier segments');
  assert.ok(halo < tiers, 'under the bar');
  assert.match(bars.slice(tiers), /if \(!dark\) \{\s*\/\/ theme_fg\(\) silhouette/,
    'and colour-dark still draws no outline');
});
