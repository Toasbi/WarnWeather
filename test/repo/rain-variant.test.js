'use strict';

// Temporary, until the owner picks one (DEV.md, Build): WW_RAIN_VARIANT builds the rain bars'
// readability ideas into the colour watches, behind WW_RAIN_DARK_FILL and WW_RAIN_BAR_GAPS.
// This goes with them when the owner has chosen. Unset, the build is A: neither define, so
// no image changes by a byte (checked with mise aplite-size and mise check-64k-size).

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

test('WW_RAIN_VARIANT picks the defines: A neither, B dark fill, C bar gaps, D both', function () {
  var wscript = read('wscript');
  assert.match(wscript, /rain_variant = os\.environ\.get\('WW_RAIN_VARIANT', ''\)\.strip\(\)\.upper\(\) or 'A'/,
    'unset is A');
  assert.match(wscript, /if rain_variant not in \('A', 'B', 'C', 'D'\):\s*ctx\.fatal\(/, 'anything else stops the build');
  assert.match(wscript,
    /if platform in \('basalt', 'emery'\) and rain_variant in \('B', 'D'\):\s*ctx\.env\.CFLAGS \+= \['-DWW_RAIN_DARK_FILL=1'\]/,
    'B and D: the darker fill, on the colour watches');
  assert.match(wscript,
    /if platform in \('basalt', 'emery'\) and rain_variant in \('C', 'D'\):\s*ctx\.env\.CFLAGS \+= \['-DWW_RAIN_BAR_GAPS=1'\]/,
    'C and D: the bars\' gaps, on the colour watches');
  assert.equal(wscript.split('-DWW_RAIN_DARK_FILL').length - 1, 1, 'no other place sets the darker fill');
  assert.equal(wscript.split('-DWW_RAIN_BAR_GAPS').length - 1, 1, 'nor the gaps');
});

test('off, each variant leaves the code as A draws it', function () {
  var layer = read('src/c/layers/forecast_layer.c');
  assert.match(layer, /#else\s*#define RAIN_DAY_FILL\(c\)\s+\(c\)\s*#define RAIN_NIGHT_FILL\(c\)\s+\(c\)\s*#endif/,
    'without the darker fill, both fills are the colours the phone sent');
  var chart = read('src/c/appendix/chart.c');
  assert.match(chart, /if \(!dark\) \{\s*graphics_context_set_fill_color\(r->ctx, theme_bg\(\)\);\s*graphics_fill_rect\(r->ctx,\s*GRect\(bar_x - 1, chart_flip_span_y\(zero, dir, 0, bar_h \+ 1\), w \+ 2, bar_h \+ 1\),\s*0, GCornerNone\);\s*\}\s*#if defined\(WW_RAIN_BAR_GAPS\)\s*\/\/[^\n]*\n(\s*\/\/[^\n]*\n)*\s*if \(dark && b->gaps\) \{/,
    'the halo of the light and B&W themes is as before, and the gaps are a block of their own');
  ['src/c/layers/forecast_layer.c', 'src/c/appendix/chart.c', 'src/c/appendix/chart.h'].forEach(function (file) {
    var lines = read(file).split('\n');
    lines.forEach(function (line, i) {
      if (/WW_RAIN_(DARK_FILL|BAR_GAPS)/.test(line) && !/^#if defined\(WW_RAIN_(DARK_FILL|BAR_GAPS)\)$/.test(line)
          && !/^\s*\/\//.test(line)) {
        assert.fail(file + ':' + (i + 1) + ' reads a variant outside an #if: ' + line);
      }
    });
  });
  assert.match(read('DEV.md'), /Temporary, until the owner picks one: `WW_RAIN_VARIANT`/, 'DEV.md says so');
});
