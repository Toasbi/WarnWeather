// test/page/layout/round-page.test.js — the settings page of a round watch (the Pebble Round 2), booted
// whole: its screen editor keeps the graph in the middle, every label names the hours that screen's
// graph shows, setup starts on the same screen, and telemetry reports the words the watch is sent.
// docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md.
const test = require('node:test');
const assert = require('node:assert/strict');
global.PConf = global.PConf || {};
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
require('../../../src/pkjs/page/status-bars/reset-status-defaults.js');
require('../../../src/pkjs/page/theme/theme-convert.js');
require('../../../src/pkjs/page/settings/wizard/wizard.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const { buildSettingsSnapshot } = require('../../../src/pkjs/telemetry/application/telemetry-settings.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { editorRows, editorAddChips, sheetOptions } = require('../../helpers/page-rows.js');
const { openSetup } = require('../../helpers/wizard-dom.js');

// A fresh install's screen on the long span, whose label counts its hours.
const LONG = { provider: 'dwd', forecastHours: '48', healthMode: 'off', radarMode: 'countdown' };
const DEFAULT_ROWS = ['Watch bar', 'Clock', 'Forecast bar', 'Forecast graph · 60 h · Fill', 'Calendar · 2 rows'];

/**
 * The open editor's body.
 * @param {Object} page A bootGeneratedPage handle.
 * @returns {string} its markup
 */
function body(page) {
  const ov = page.editor();
  assert.ok(ov, 'the editor is open');
  return ov.querySelector('[data-se-body]').innerHTML;
}

/**
 * A key on an editor row's ≡.
 * @param {Object} page A bootGeneratedPage handle.
 * @param {number} j The row.
 * @param {string} key 'ArrowUp' | 'ArrowDown'
 */
function press(page, j, key) {
  const g = { getAttribute: (n) => (n === 'data-grip' ? String(j) : null), setPointerCapture() {} };
  g.closest = (sel) => (sel === '[data-grip]' ? g : null);
  page.docDispatch('keydown', { key: key, target: g, preventDefault() {} });
}

test('the page marks its body for a round watch, whose pictures sit in round cards', () => {
  ['gabbro', 'emery', 'basalt'].forEach((platform) => {
    const added = [];
    bootGeneratedPage(LONG, platform, { beforeBoot: (win) => {
      win.document.body.classList.add = (c) => { added.push(c); };
    } });
    assert.equal(added.includes('round'), platform === 'gabbro', platform);
  });
});

test('the editor on a Pebble Round 2: the graph in the middle, its hours counted for its own width', () => {
  const page = bootGeneratedPage(LONG, 'gabbro');
  page.tapAction('openScreen', 0);
  assert.deepEqual(editorRows(body(page)), DEFAULT_ROWS);
  page.tapEditor({ se: 'len', j: 3 });
  assert.deepEqual(sheetOptions(page).map((o) => o.replace(/ (✓ )?\(.*$/, '')), ['12 h', '24 h', '60 h', '3 days', '5 days']);
  page.pickOption('screenRowSize', '120');
  assert.equal(editorRows(body(page))[3], 'Forecast graph · 5 days · Fill');
  assert.equal(page.S.viewLength0, '120');
  // The same screen on a Pebble Time 2, which stacks its graph last and shows 66 hours of it.
  const emery = bootGeneratedPage(LONG, 'emery');
  emery.tapAction('openScreen', 0);
  assert.deepEqual(editorRows(body(emery)), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Forecast bar',
    'Forecast graph · 66 h · Fill']);
});

test('the editor on a Pebble Round 2: a row moves past the graph while 2 at most stand to either side', () => {
  const page = bootGeneratedPage(LONG, 'gabbro');
  page.tapAction('openScreen', 0);
  const rows = () => editorRows(body(page)).map((r) => r.replace(/ · .*$/, ''));
  // The calendar over the graph would make 3 rows there: put back, with the rule said.
  press(page, 4, 'ArrowUp');
  assert.deepEqual(editorRows(body(page)), DEFAULT_ROWS);
  assert.equal(page.editor().querySelector('[data-se-toast]').textContent, M.GRAPH_MIDDLE);
  // The bar under the graph makes room for it, up to the top.
  press(page, 2, 'ArrowDown');
  assert.deepEqual(rows(), ['Watch bar', 'Clock', 'Forecast graph', 'Forecast bar', 'Calendar']);
  press(page, 4, 'ArrowUp');
  press(page, 3, 'ArrowUp');
  press(page, 2, 'ArrowUp');
  assert.deepEqual(rows(), ['Watch bar', 'Calendar', 'Clock', 'Forecast graph', 'Forecast bar']);
  assert.equal(page.S.viewOrder0, 'TCAB', 'an order of its own');
  // Its chips offer a second bar, not a second graph beside the calendar.
  const chips = editorAddChips(body(page));
  assert.deepEqual([chips.includes('Health bar'), chips.includes('Radar graph')], [true, false], chips.join(', '));
  // The clock under the graph, which has fewer columns nearer the screen's top.
  const low = bootGeneratedPage(LONG, 'gabbro');
  low.tapAction('openScreen', 0);
  press(low, 1, 'ArrowDown');
  press(low, 2, 'ArrowDown');
  assert.deepEqual(editorRows(body(low)), ['Watch bar', 'Forecast bar', 'Forecast graph · 54 h · Fill', 'Clock',
    'Calendar · 2 rows']);
  assert.equal(VC.walkOf(VC.screensCycle(low.S, { platform: 'gabbro', round: true })[0]).indexOf('G'), 2);
});

test('Your graphs names each screen\'s hours by the graph it has there', () => {
  // Two screens with the same graph on the long span: 242 px wide in the middle, narrower with the
  // graph over the clock.
  const screens = [
    [{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'fc', size: 'fill', len: '48' }, { k: 'cal', rows: '2' }],
    [{ k: 'strip' }, { k: 'fcbar' }, { k: 'fc', size: 'fill', len: '48' }, { k: 'clock' }, { k: 'healthbar' }]
  ].map((l) => M.forWatch(l, { round: true }));
  const cfg = Object.assign({}, LONG, { layoutPreset: 'custom', viewCount: '2', healthMode: 'all', radarMode: 'graph' });
  screens.forEach((l, i) => { assert.ok(!M.problem(l), String(i)); Object.assign(cfg, M.compileKeys(l, i)); });
  const page = bootGeneratedPage(cfg, 'gabbro');
  page.clickTab('graphs');
  const line = /(\d+ h) · Default; (\d+ h) · Flick 1/.exec(page.scroll.innerHTML);
  assert.ok(line, 'a line per length');
  assert.deepEqual([line[1], line[2]], ['60 h', '54 h']);
});

test('setup on a Pebble Round 2 starts on its own default screen and names its hours', () => {
  const { dom, ctx } = openSetup({ platform: 'gabbro', saved: { holidayCountry: 'US', provider: 'tomorrowio',
    tomorrowioApiKey: 'key', forecastHours: '48', rainBarColor: 'white' } });
  dom.walkToSummary();
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV)[0].map((b) => b.k), ['strip', 'clock', 'fcbar', 'fc', 'cal']);
  assert.match(dom.find('[data-wiz-sum-forecast]').textContent, /, 60 h$/);
});

test('telemetry reports a round watch\'s screens as the words it is sent, its own order among them', () => {
  const S = Object.assign({ layoutPreset: 'custom', viewCount: '1', healthMode: 'all', radarMode: 'graph' },
    M.compileKeys(M.forWatch([{ k: 'strip' }, { k: 'fcbar' }, { k: 'fc', size: 'fill' }, { k: 'clock' }, { k: 'healthbar' }],
      { round: true }), 0));
  S.viewOrder0 = VC.ROUND_ORDER;
  const word = (platform) => buildSettingsSnapshot(S, { platform: platform }, Date.now()).customView0;
  assert.equal(VC.unpackSpec(word('gabbro')).order, 12);
  assert.ok(word('gabbro') <= 0xFFFF);
  assert.equal(word('gabbro'), VC.packSpec(VC.screensCycle(S, { platform: 'gabbro', round: true })[0]));
  assert.equal(VC.unpackSpec(word('emery')).order || 0, 0, 'emery reads it as its legacy order');
});
