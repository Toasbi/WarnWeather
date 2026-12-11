'use strict';
// test/forecast-graphs/domain/graph-display.test.js — a screen's graph display (docs/adr/0017;
// src/pkjs/forecast-graphs/domain/graph-display.js): High and low, Grid lines, Grid line values and
// Day / night shading as each screen's own, laid over its graph's. What it does to the graphs the
// screens show and to the wire is graph-styles.test.js' and graph-style-wire.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');
const GD = require('../../../src/pkjs/forecast-graphs/domain/graph-display.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const ALL = { forecastAxisNumbers: 'off', gridLines: true, gridValues: 'both', dayNightShading: false };

test('the keys: the graph\'s own, each with a per-view key beside the screen\'s length', () => {
  assert.deepEqual(GD.KEYS, ['forecastAxisNumbers', 'gridLines', 'gridValues', 'dayNightShading']);
  assert.deepEqual(GD.viewKeys(2), ['viewHighLow2', 'viewGridLines2', 'viewGridValues2', 'viewShading2']);
});

test('ofValues: the display among a graph\'s values, the values its setting takes alone', () => {
  assert.deepEqual(GD.ofValues(Object.assign({ secondaryLine: 'cloud', forecastHours: '48' }, ALL)), ALL);
  assert.deepEqual(GD.ofValues({ forecastAxisNumbers: 'graph', gridLines: 'yes', gridValues: '' }),
    { forecastAxisNumbers: 'graph' });
  assert.equal(GD.ofValues({ secondaryLine: 'cloud' }), null);
  assert.equal(GD.ofValues(null), null);
  assert.equal(GD.ofView({ body: VC.BODY_FC }), null);
  assert.deepEqual(GD.ofView({ graphDisplay: { dayNightShading: false } }), { dayNightShading: false });
});

test('ofScreen and write: a screen\'s keys, \'\' for each value it has none of', () => {
  const S = {};
  GD.write(S, 1, { forecastAxisNumbers: 'axis', gridValues: 'sideways', secondaryLine: 'uv' });
  assert.deepEqual(S, { viewHighLow1: 'axis', viewGridLines1: '', viewGridValues1: '', viewShading1: '' });
  assert.deepEqual(GD.ofScreen(S, 1), { forecastAxisNumbers: 'axis' });
  GD.write(S, 1, ALL);
  assert.deepEqual(GD.ofScreen(S, 1), ALL);
  GD.write(S, 1, null);
  assert.equal(GD.ofScreen(S, 1), null, 'none of its own again');
  assert.equal(GD.ofScreen(S, 0), null);
});

test('ofBlock and onBlock: a forecast block\'s own values, set and dropped as a whole', () => {
  const fc = { k: 'fc', size: 'fill', len: '24', gridLines: true };
  assert.deepEqual(GD.ofBlock(fc), { gridLines: true });
  assert.equal(GD.onBlock(fc, { forecastAxisNumbers: 'graph', dayNightShading: true }), fc, 'the block itself');
  assert.deepEqual(fc, { k: 'fc', size: 'fill', len: '24', forecastAxisNumbers: 'graph', dayNightShading: true },
    'what it does not hold goes');
  GD.onBlock(fc, null);
  assert.deepEqual(fc, { k: 'fc', size: 'fill', len: '24' });
});

test('over: a screen\'s own values laid over its graph\'s, the settings themselves while alike', () => {
  const Sk = { forecastHours: '24', forecastAxisNumbers: 'graph', dayNightShading: true };
  assert.equal(GD.over(Sk, null), Sk);
  assert.equal(GD.over(Sk, { forecastAxisNumbers: 'graph' }), Sk, 'alike: the settings themselves');
  const laid = GD.over(Sk, { forecastAxisNumbers: 'off', gridLines: true });
  assert.deepEqual(laid, { forecastHours: '24', forecastAxisNumbers: 'off', dayNightShading: true, gridLines: true });
  assert.notEqual(laid, Sk);
  assert.equal(Sk.forecastAxisNumbers, 'graph', 'the graph\'s are never changed');
  assert.equal(GD.over(Sk, { forecastAxisNumbers: 'beside' }), Sk, 'a value the setting does not take: none');
});

test('drawn and sameLook: the values as the watch reads them, the grid\'s values only while it shows', () => {
  assert.deepEqual(GD.drawn({}), { forecastAxisNumbers: 'axis', gridLines: false, gridValues: 'auto', dayNightShading: true },
    'nothing stored: today\'s graph');
  assert.deepEqual(GD.drawn(ALL), ALL);
  assert.equal(GD.shading({ dayNightShading: false }), false);
  assert.equal(GD.shading({ dayNightShading: 0 }), false);
  assert.equal(GD.shading({}), true);
  assert.ok(GD.sameLook({}, { forecastAxisNumbers: 'axis', gridLines: false, dayNightShading: true }));
  assert.ok(GD.sameLook({ gridValues: 'left' }, { gridValues: 'right' }), 'no grid lines: their values show nothing');
  assert.ok(!GD.sameLook({ gridLines: true, gridValues: 'left' }, { gridLines: true, gridValues: 'right' }));
  assert.ok(!GD.sameLook({}, { dayNightShading: false }));
  assert.ok(!GD.sameLook({}, { forecastAxisNumbers: 'graph' }));
});

// The owner, 11 Dec: "so when the high low is shown on the axis, then the gridline values should
// only [offer] none or right, because it would clash with the values on the graph on the left side".
test('axisPicked: a pick of High and low On axis stores Grid line values Right in place of Left, Both or Auto', () => {
  const EMERY = platform.computeEnv({ platform: 'emery' });
  const graph = (over) => Object.assign({ forecastHours: '24', forecastAxisNumbers: 'graph', gridLines: true }, over);
  // The screen's own Left, Both or Auto, or its graph's, beside On axis: Right, as its own, the rest kept.
  ['left', 'both', 'auto'].forEach((v) => {
    assert.deepEqual(GD.axisPicked({ forecastAxisNumbers: 'axis', gridValues: v, dayNightShading: false }, graph(), EMERY),
      { forecastAxisNumbers: 'axis', gridValues: 'right', dayNightShading: false }, 'its own ' + v);
    assert.deepEqual(GD.axisPicked({ forecastAxisNumbers: 'axis' }, graph({ gridValues: v }), EMERY),
      { forecastAxisNumbers: 'axis', gridValues: 'right' }, 'its graph\'s ' + v);
  });
  assert.deepEqual(GD.axisPicked({ forecastAxisNumbers: 'axis' }, graph(), EMERY),
    { forecastAxisNumbers: 'axis', gridValues: 'right' }, 'nothing stored: Auto');
  // The graph's On axis under a screen with none of its own High and low: Right too.
  assert.deepEqual(GD.axisPicked({ dayNightShading: true }, graph({ forecastAxisNumbers: 'axis', gridValues: 'left' }), EMERY),
    { dayNightShading: true, gridValues: 'right' });
  // Right and Off stay as they are: the values themselves.
  ['right', 'off'].forEach((v) => {
    const own = { forecastAxisNumbers: 'axis', gridValues: v };
    assert.equal(GD.axisPicked(own, graph(), EMERY), own, v);
    const bare = { forecastAxisNumbers: 'axis' };
    assert.equal(GD.axisPicked(bare, graph({ gridValues: v }), EMERY), bare, 'its graph\'s ' + v);
  });
  // On graph or Off: every side free, as it is.
  ['graph', 'off'].forEach((numbers) => ['left', 'both', 'auto'].forEach((v) => {
    const own = { forecastAxisNumbers: numbers, gridValues: v };
    assert.equal(GD.axisPicked(own, graph({ forecastAxisNumbers: 'axis' }), EMERY), own, numbers + ' ' + v);
  }));
  // A days graph draws a stored On axis On graph (ADR 0014): its values as they are.
  ['72', '120'].forEach((len) => {
    const own = { forecastAxisNumbers: 'axis', gridValues: 'left' };
    assert.equal(GD.axisPicked(own, graph({ forecastHours: len }), EMERY), own, len);
  });
  // The values handed in are never changed.
  const own = { forecastAxisNumbers: 'axis', gridValues: 'both' };
  GD.axisPicked(own, graph(), EMERY);
  assert.deepEqual(own, { forecastAxisNumbers: 'axis', gridValues: 'both' });
});
