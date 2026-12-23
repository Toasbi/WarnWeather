// The forecast's left axis options (emery only): src/pkjs/forecast-graphs/domain/forecast-axis.js, the one
// reading of the two settings for the wire, the bake, the hours sent, the render signature,
// telemetry, the settings gate and the preview; its wire bits held equal to
// src/c/appendix/config.h.
const test = require('node:test');
const assert = require('node:assert/strict');

const forecastAxis = require('../../../src/pkjs/forecast-graphs/domain/forecast-axis.js');
const { readC, cDefine } = require('../../helpers/c-source.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const env = (p) => platform.computeEnv(p === null ? null : { platform: p });
const NON_EMERY = ['aplite', 'basalt', 'diorite', 'flint'];
const LINE_KEYS = ['secondaryLine', 'thirdLine', 'fourthLine', 'fifthLine'];
const DEFAULTS = { numbers: 'axis', scale: false };

test('readers: absent or junk read the shipped defaults', () => {
  [undefined, null, {}].forEach((s) => {
    assert.equal(forecastAxis.numbers(s), 'axis');
    assert.equal(forecastAxis.scale(s), false);
  });
  const junk = { forecastAxisNumbers: 'left', forecastAxisScale: 'true' };
  assert.equal(forecastAxis.numbers(junk), 'axis');
  assert.equal(forecastAxis.scale(junk), false, 'only an exact true turns the scale on');
  // The 2.2.0 betas' default token: junk now, so On axis, the same place under its new name.
  assert.equal(forecastAxis.numbers({ forecastAxisNumbers: 'beside' }), 'axis');
  const set = { forecastAxisNumbers: 'graph', forecastAxisScale: true };
  assert.equal(forecastAxis.numbers(set), 'graph');
  assert.equal(forecastAxis.scale(set), true);
  assert.equal(forecastAxis.numbers({ forecastAxisNumbers: 'off' }), 'off');
  assert.equal(forecastAxis.numbers({ forecastAxisNumbers: 'axis' }), 'axis');
  assert.deepEqual(forecastAxis.NUMBERS, ['axis', 'graph', 'off']);
  assert.deepEqual(forecastAxis.KEYS, { numbers: 'forecastAxisNumbers', scale: 'forecastAxisScale',
    gridLines: 'gridLines', gridValues: 'gridValues' });
  // The betas' retired keys are read by nothing: they change no reading.
  const retired = { forecastAxisLine: false, forecastAxisOutline: false };
  assert.deepEqual(forecastAxis.resolved(retired, env('emery')), DEFAULTS);
  assert.equal(forecastAxis.wireBits(retired, env('emery')), 0);
});

test('platform predicates: a known emery; the Clay word also carries for an unknown platform', () => {
  assert.equal(forecastAxis.isEmery(env('emery')), true);
  assert.equal(forecastAxis.carried(env('emery')), true);
  NON_EMERY.forEach((p) => {
    assert.equal(forecastAxis.isEmery(env(p)), false, p);
    assert.equal(forecastAxis.carried(env(p)), false, p);
  });
  assert.equal(forecastAxis.isEmery(env(null)), false, 'unknown is not a known emery');
  assert.equal(forecastAxis.carried(env(null)), true, 'unknown is capable on the Clay message');
  assert.equal(forecastAxis.isEmery(null), false);
  assert.equal(forecastAxis.carried(null), true);
});

test('tempAxisLineDrawn: a drawn feels-like or dew point line, lines 3-4 only with line styles', () => {
  const styles = env('emery'), frozen = env('aplite');
  assert.equal(forecastAxis.tempAxisLineDrawn({}, styles), false);
  assert.equal(forecastAxis.tempAxisLineDrawn({ secondaryLine: 'wind', thirdLine: 'uv' }, styles), false);
  LINE_KEYS.forEach((key, i) => {
    ['feels', 'dew'].forEach((metric) => {
      const s = {};
      s[key] = metric;
      assert.equal(forecastAxis.tempAxisLineDrawn(s, styles), true, key + ' ' + metric);
      assert.equal(forecastAxis.tempAxisLineDrawn(s, frozen), i < 2, key + ' ' + metric + ' frozen');
      assert.equal(forecastAxis.tempAxisLineDrawn(s, {}), i < 2, key + ' ' + metric + ' no fact');
    });
  });
  // A repeated pick draws only its earliest copy, which still counts.
  assert.equal(forecastAxis.tempAxisLineDrawn({ secondaryLine: 'dew', thirdLine: 'dew' }, styles), true);
  assert.equal(forecastAxis.tempAxisLineDrawn({ secondaryLine: 'off', fifthLine: 'feels' }, styles), true);
});

test('resolved: the stored options on a known emery, the defaults everywhere else', () => {
  const all = { forecastAxisNumbers: 'graph', forecastAxisScale: true, secondaryLine: 'dew' };
  NON_EMERY.concat([null]).forEach((p) => {
    assert.deepEqual(forecastAxis.resolved(all, env(p)), DEFAULTS, String(p));
  });
  assert.deepEqual(forecastAxis.resolved({}, env('emery')), DEFAULTS);
  assert.deepEqual(forecastAxis.resolved(all, env('emery')), { numbers: 'graph', scale: true });
  // The scale is dormant with the numbers off or no feels-like / dew point line.
  assert.equal(forecastAxis.resolved({ forecastAxisScale: true }, env('emery')).scale, false);
  assert.equal(forecastAxis.resolved({ forecastAxisScale: true, secondaryLine: 'dew',
    forecastAxisNumbers: 'off' }, env('emery')).scale, false);
  assert.equal(forecastAxis.resolved({ forecastAxisScale: true, secondaryLine: 'dew' }, env('emery')).scale,
    true, 'On axis names the scale too');
});

test('wireBits: the exhaustive table, canonical (a dormant value packs no bit)', () => {
  const B = forecastAxis.BIT;
  let rows = 0;
  // The betas' retired keys ride along in every row: they never pack a bit.
  [undefined, true, false].forEach((retired) => {
    forecastAxis.NUMBERS.concat(['beside']).forEach((nums) => {
      [true, false].forEach((scale) => {
        [null, 'dew', 'feels'].forEach((metric) => {
          const s = { forecastAxisNumbers: nums, forecastAxisScale: scale,
            forecastAxisLine: retired, forecastAxisOutline: retired };
          if (metric) { s.thirdLine = metric; }
          const want = (nums === 'graph' ? B.NUMS_GRAPH : 0)
            | (nums === 'off' ? B.NUMS_OFF : 0)
            | (scale && nums !== 'off' && metric ? B.SCALE : 0);
          const bits = forecastAxis.wireBits(s, env('emery'));
          assert.equal(bits, want, JSON.stringify(s));
          assert.equal(forecastAxis.wireBits(s, env(null)), want, 'unknown packs like emery');
          assert.equal(bits & 1, 0, 'never bit 0 (Larger graph fonts)');
          assert.equal(bits & forecastAxis.RETIRED_BITS, 0, 'never a retired bit');
          assert.ok(bits <= 0x2C, 'within 0x2C');
          assert.equal(bits & ~forecastAxis.AXIS_MASK, 0, 'inside AXIS_MASK');
          NON_EMERY.forEach((p) => assert.equal(forecastAxis.wireBits(s, env(p)), 0, p));
          rows += 1;
        });
      });
    });
  });
  assert.equal(rows, 3 * 4 * 2 * 3);
  assert.equal(forecastAxis.wireBits({}, env('emery')), 0, 'all zero exactly at the defaults');
});

test('bakesScale: a known emery with the option stored on, blind to numbers and lines', () => {
  assert.equal(forecastAxis.bakesScale({ forecastAxisScale: true }, env('emery')), true);
  assert.equal(forecastAxis.bakesScale({ forecastAxisScale: true, forecastAxisNumbers: 'off' }, env('emery')),
    true, 'a numbers flip never re-bakes the scale');
  assert.equal(forecastAxis.bakesScale({}, env('emery')), false);
  NON_EMERY.concat([null]).forEach((p) =>
    assert.equal(forecastAxis.bakesScale({ forecastAxisScale: true }, env(p)), false, String(p)));
});

test('scaleUnsaid: the scale baked with a line on it, under a High and low that is Off', () => {
  const S = { forecastAxisScale: true, forecastAxisNumbers: 'off', secondaryLine: 'feels' };
  const unsaid = (over, p) => forecastAxis.scaleUnsaid(Object.assign({}, S, over), env(p || 'emery'));
  assert.equal(unsaid({}), true);
  assert.equal(unsaid({ secondaryLine: 'wind', fifthLine: 'dew' }), true, 'a dew point line on the Fourth metric');
  assert.equal(unsaid({ forecastAxisNumbers: 'graph' }), false, 'On graph names it: the option bit says so');
  assert.equal(unsaid({ forecastAxisNumbers: 'axis' }), false, 'On axis too');
  assert.equal(unsaid({ secondaryLine: 'wind' }), false, 'no line on it: the ends are the air\'s');
  assert.equal(unsaid({ forecastAxisScale: false }), false, 'the option off: the air\'s');
  NON_EMERY.concat([null]).forEach((p) =>
    assert.equal(forecastAxis.scaleUnsaid(S, env(p)), false, String(p) + ' bakes none'));
});

test('signature: \'scale\' only while the option and a temperature-axis line are on', () => {
  assert.equal(forecastAxis.signature({}), '');
  assert.equal(forecastAxis.signature({ forecastAxisScale: false, secondaryLine: 'dew' }), '');
  assert.equal(forecastAxis.signature({ forecastAxisScale: true }), '');
  assert.equal(forecastAxis.signature({ forecastAxisScale: true, secondaryLine: 'wind' }), '');
  LINE_KEYS.forEach((key) => {
    const s = { forecastAxisScale: true };
    s[key] = 'feels';
    assert.equal(forecastAxis.signature(s), 'scale', key);
  });
  // The numbers never sign here (at 24 h forecast-span.js signs the hours they set).
  assert.equal(forecastAxis.signature({ forecastAxisNumbers: 'graph', secondaryLine: 'dew' }), '');
});

test('the wire bits are one set of numbers on both sides (config.h GRAPH_OPT_*)', () => {
  const h = readC('src/c/appendix/config.h');
  const def = (name) => cDefine(h, name);
  const B = forecastAxis.BIT;
  assert.equal(def('GRAPH_OPT_LARGE_FONT'), B.LARGE_FONT);
  assert.equal(def('GRAPH_OPT_NUMS_GRAPH'), B.NUMS_GRAPH);
  assert.equal(def('GRAPH_OPT_NUMS_OFF'), B.NUMS_OFF);
  assert.equal(def('GRAPH_OPT_NUMS_MASK'), B.NUMS_GRAPH | B.NUMS_OFF);
  assert.equal(def('GRAPH_OPT_SCALE_NUMS'), B.SCALE);
  // The betas' axis line off (bit 1) and outline off (bit 4): retired, reserved, unnamed on
  // both sides, and no live bit renumbered onto them.
  assert.doesNotMatch(h, /GRAPH_OPT_AXIS_LINE_OFF|GRAPH_OPT_OUTLINE_OFF/);
  assert.equal(forecastAxis.RETIRED_BITS, 0x02 | 0x10);
  Object.keys(B).forEach((k) => assert.equal(B[k] & forecastAxis.RETIRED_BITS, 0, k));
  assert.equal(forecastAxis.RETIRED_BITS & ~forecastAxis.AXIS_MASK, 0, 'kept inside the stored mask');
  assert.equal(def('GRAPH_OPT_AXIS_MASK'), forecastAxis.AXIS_MASK);
  assert.equal(forecastAxis.AXIS_MASK & B.LARGE_FONT, 0, 'the mask leaves bit 0 to Larger graph fonts');
  assert.ok(forecastAxis.AXIS_MASK < 0x8000, 'below the int16 read\'s sign bit');
  // The decode reads the word through the int16 low half, emery only, stored as sent.
  const c = readC('src/c/appendix/config_wire.c');
  const emery = c.split('#if defined(PBL_PLATFORM_EMERY)').slice(1)
    .map((block) => block.split('#endif')[0]).join('\n');
  assert.match(emery, /\(uint16_t\)\s*clay_large_graph_font_tuple->value->int16/);
  assert.match(emery, /large_graph_font\s*=\s*\(\s*word\s*&\s*GRAPH_OPT_LARGE_FONT\s*\)\s*!=\s*0/);
  assert.match(emery, /out->forecast_axis\s*=\s*\(uint8_t\)\s*\(\s*word\s*&\s*GRAPH_OPT_AXIS_MASK\s*\)/);
});

test('numbersBold: Bold values on every watch whose page offers it, never on aplite', () => {
  const on = { statusBoldAll: true };
  // Every watch with the switch (env.thresholds), an unknown one included, and no env at all
  // (the long span's plot model, emery's).
  ['basalt', 'diorite', 'flint', 'emery', null, ''].forEach((p) =>
    assert.equal(forecastAxis.numbersBold(on, env(p)), true, String(p)));
  assert.equal(forecastAxis.numbersBold(on), true, 'no env: capable');
  assert.equal(forecastAxis.numbersBold(on, env('aplite')), false, 'aplite has no Bold values');
  // Off, absent or junk: regular, as status-thresholds.js boldAll reads the switch.
  [{}, null, undefined, { statusBoldAll: false }, { statusBoldAll: 'true' }, { statusBoldAll: 1 }]
    .forEach((s) => ['emery', 'basalt', null].forEach((p) =>
      assert.equal(forecastAxis.numbersBold(s, env(p)), false, JSON.stringify(s) + ' ' + p)));
  // Bold values alone decides: no Left axis option moves it.
  ['axis', 'graph', 'off'].forEach((numbers) => [true, false].forEach((scale) =>
    assert.equal(forecastAxis.numbersBold(Object.assign({ forecastAxisNumbers: numbers,
      forecastAxisScale: scale, secondaryLine: 'feels' }, on), env('emery')), true, numbers + ' ' + scale)));
});

test('grid lines: on only when stored exactly true', () => {
  [undefined, null, {}, { gridLines: false }, { gridLines: 'true' }, { gridLines: 1 }].forEach((s) =>
    assert.equal(forecastAxis.gridLines(s), false, JSON.stringify(s)));
  assert.equal(forecastAxis.gridLines({ gridLines: true }), true);
});

// The owner, 11 Dec: "so when the high low is shown on the axis, then the gridline values should
// only [offer] none or right, because it would clash with the values on the graph on the left side".
test('grid line values as drawn: beside High and low On axis Right or Off, whatever is stored; else a stored side as '
  + 'it is, and auto and junk where High and low leaves room', () => {
  // [stored, On axis, On graph, Off]: what the graph draws beside each place of the high and low.
  [['auto', 'right', 'right', 'left'],
    ['left', 'right', 'left', 'left'],
    ['right', 'right', 'right', 'right'],
    ['both', 'right', 'both', 'both'],
    ['off', 'off', 'off', 'off']].forEach(([v, axis, graph, off]) => {
    assert.deepEqual(['axis', 'graph', 'off'].map((numbers) =>
      forecastAxis.gridValues({ gridValues: v, forecastAxisNumbers: numbers })), [axis, graph, off], v);
  });
  [undefined, 'Left', 'middle', 2, null].forEach((v) => {
    assert.equal(forecastAxis.gridValues({ gridValues: v, forecastAxisNumbers: 'graph' }), 'right', String(v));
    assert.equal(forecastAxis.gridValues({ gridValues: v, forecastAxisNumbers: 'axis' }), 'right', String(v));
    assert.equal(forecastAxis.gridValues({ gridValues: v, forecastAxisNumbers: 'off' }), 'left', String(v));
  });
  // High and low's own junk reads On axis, so Right; a side picked there too.
  assert.equal(forecastAxis.gridValues({ forecastAxisNumbers: 'beside' }), 'right');
  assert.equal(forecastAxis.gridValues({ forecastAxisNumbers: 'beside', gridValues: 'both' }), 'right');
  assert.equal(forecastAxis.gridValues(null), 'right');
  assert.deepEqual(forecastAxis.GRID_ON_AXIS, ['right', 'off'], 'the places beside the axis, Right first');
  assert.equal(forecastAxis.GRID_AUTO, 'auto');
  // The choice as stored: auto until a side is picked.
  ['left', 'right', 'both', 'off', 'auto'].forEach((v) => assert.equal(forecastAxis.gridChoice({ gridValues: v }), v));
  [undefined, null, 'Left', 3].forEach((v) => assert.equal(forecastAxis.gridChoice({ gridValues: v }), 'auto'));
  assert.equal(forecastAxis.gridChoice(null), 'auto');
  assert.deepEqual(forecastAxis.GRID_PLACES, ['left', 'right', 'both', 'off']);
});

test('grid byte: bit 0 on, bits 1-2 the place, the metric 0; 0 off a known emery or with the lines off', () => {
  const emery = env('emery');
  const byte = (values, numbers) => forecastAxis.gridByte({ gridLines: true, gridValues: values,
    forecastAxisNumbers: numbers || 'graph' }, emery);
  assert.equal(byte('left'), 0x01);
  assert.equal(byte('right'), 0x03);
  assert.equal(byte('both'), 0x05);
  assert.equal(byte('off'), 0x07);
  assert.equal(byte('auto', 'graph'), 0x03, 'auto with High and low On graph: Right');
  assert.equal(byte('auto', 'off'), 0x01, 'auto with High and low Off: Left');
  assert.equal(byte('left', 'off'), 0x01);
  assert.equal(byte('both', 'off'), 0x05);
  // Beside High and low On axis the place the graph draws there: Right, or Off.
  [['auto', 0x03], ['left', 0x03], ['right', 0x03], ['both', 0x03], ['off', 0x07]].forEach(([v, want]) =>
    assert.equal(byte(v, 'axis'), want, v + ' with High and low On axis'));
  ['left', 'right', 'both', 'off', 'auto'].forEach((v) => {
    assert.equal(byte(v) & 0xF8, 0, v + ': the metric (bits 3-5) the temperature, bits 6-7 clear');
    // The lines off: the values dormant, the byte 0.
    assert.equal(forecastAxis.gridByte({ gridLines: false, gridValues: v }, emery), 0, v);
  });
  assert.equal(forecastAxis.gridByte({}, emery), 0, 'absent: off');
  NON_EMERY.concat([null]).forEach((p) => {
    assert.equal(forecastAxis.gridDrawn({ gridLines: true }, env(p)), false, String(p));
    assert.equal(forecastAxis.gridByte({ gridLines: true, gridValues: 'both' }, env(p)), 0, String(p));
  });
  assert.equal(forecastAxis.gridDrawn({ gridLines: true }, emery), true);
});
