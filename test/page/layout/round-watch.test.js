// test/page/layout/round-watch.test.js — the settings page's pictures of a round watch (the Pebble Round 2):
// where each band lands (watch-layout.js roundLayout) on the watch's own golden screens
// (test/c/layout_round_test.c), how wide a screen's forecast graph is there (graphWidth), the type its
// bands draw in, and that no text of any screen Add a screen offers leaves the circle.
// docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md. Every other shape is held to the
// watch by scripts/check-fit-lockstep.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
const eng = require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
const SP = require('../../../src/pkjs/page/layout/screens-page.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const RS = require('../../../src/pkjs/layout/domain/round-screen.js');
const WL = require('../../../src/pkjs/page/layout/watch-layout.js');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');
const pw = require('../../../src/pkjs/page/layout/preview-watch.js');
const frame = require('../../../src/pkjs/page/layout/screen-frame.js');
const plat = require('../../../src/pkjs/config-ui/lib/platform.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const ROUND = plat.computeEnv({ platform: 'gabbro' });
const EMERY = plat.computeEnv({ platform: 'emery' });
const FRIDAY = new Date(2026, 10, 6);
const F = VC.FAMILY_ROUND;

/**
 * A fresh install's settings, with overrides.
 * @param {Object} [over] Settings over the hydrated defaults.
 * @returns {Object}
 */
function settings(over) {
  return Object.assign(eng.hydrate(schema, {}), { radarMode: 'off', healthMode: 'off' }, over);
}

/**
 * A custom layout's settings: one screen's keys, without their index.
 * @param {Object} keys viewTop, viewOrder, ...
 * @returns {Object}
 */
function custom(keys) {
  const S = settings({ layoutPreset: 'custom', viewCount: '1', healthMode: 'all', radarMode: 'graph' });
  Object.keys(keys).forEach((k) => { S[k + '0'] = keys[k]; });
  return S;
}

/**
 * Every text a screen picture draws, in the screen's own pixels: a graph band's are inside an <svg>
 * of its own, its texts scaled to the watch's pixels (preview-forecast.js opts.watch).
 * @param {string} svg A picture (screenSvg).
 * @returns {Array<{x: number, y: number, size: number, bold: boolean, s: string, band: boolean}>} `y`
 *   the baseline
 */
function texts(svg) {
  const out = [];
  const read = (part, dx, dy, band) => (part.match(/<text [^>]*>[^<]*<\/text>/g) || []).forEach((m) => {
    const at = (k) => (new RegExp(' ' + k + '="([^"]*)"').exec(m) || [])[1];
    out.push({ x: Number(at('x')) + dx, y: Number(at('y')) + dy, size: Number(at('font-size')),
      bold: at('font-weight') === '700', s: />([^<]*)<\/text>$/.exec(m)[1].replace(/&amp;/g, '&'), band: band });
  });
  const outer = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const BAND = /<svg x="([^"]*)" y="([^"]*)" width="[^"]*" height="[^"]*"[^>]*>([\s\S]*?)<\/svg>/g;
  let m;
  while ((m = BAND.exec(outer))) {
    // Only the forecast's band draws at the watch's own scale.
    (m[3].match(/<g transform="scale\([^)]*\)">[\s\S]*?<\/g>/g) || []).forEach((g) => read(g, Number(m[1]), Number(m[2]), true));
  }
  read(outer.replace(BAND, ''), 0, 0, false);
  return out;
}

/**
 * Whether a text's capitals and digits are on the screen, whole.
 * @param {{x: number, y: number, size: number, bold: boolean, s: string}} t A text (texts).
 * @returns {boolean}
 */
function onScreen(t) {
  const cap = Math.floor(t.size / 2) + 2, inset = RS.insetBox(t.y - cap, t.y - 1);
  return t.x >= inset - 1 && t.x + WT.width(t.size, t.bold, t.s) - 1 <= RS.D - inset;
}

// ── The bands ─────────────────────────────────────────────────────────────────────────────────

// The clock's ink the watch's goldens are laid out with (layout_round_test.c MET).
const C_TEST = fs.readFileSync(path.join(ROOT, 'test/c/layout_round_test.c'), 'utf8');

/**
 * The watch's frames of one golden screen: its check("<view>.<band>", ..., x, y, w, h) lines.
 * @param {string} name The view.
 * @returns {Object<string, Array<number>>} band -> [x, y, w, h]
 */
function golden(name) {
  const out = {}, re = new RegExp('check\\("' + name + '\\.(\\w+)", L\\.\\w+, (-?\\d+), (-?\\d+), (\\d+), (\\d+)\\)', 'g');
  let m;
  while ((m = re.exec(C_TEST))) { out[m[1]] = m.slice(2, 6).map(Number); }
  assert.ok(Object.keys(out).length, name + ': no golden in the C test');
  return out;
}

const DEFAULT = { viewTop: 'cal', viewTopSize: '2', viewUpper: 'weather', viewLower: 'off', viewBody: 'forecast',
  viewOrder: 'TACB' };
const with_ = (over) => custom(Object.assign({}, DEFAULT, over));

test('every band of a round screen lands where the watch puts it', () => {
  const VIEWS = {
    'default': with_({}),
    radar: with_({ viewTop: 'none', viewUpper: 'off', viewLower: 'radar', viewBody: 'radar' }),
    health: with_({ viewTop: 'none', viewUpper: 'off', viewLower: 'health', viewBody: 'health' }),
    weeks3: with_({ viewTopSize: '3' }),
    dense: with_({ viewUpper: 'health', viewLower: 'weather' }),
    graphs2: with_({ viewTop: 'radar', viewTopSize: '3' }),
    alone: with_({ viewTop: 'none', viewUpper: 'off' }),
    order12: with_({ viewTop: 'none', viewLower: 'health', viewOrder: VC.ROUND_ORDER }),
    clock: with_({ viewTop: 'none', viewBody: 'none' })
  };
  const NAMES = { T: ['top'], C: ['time'], A: ['status'], B: ['status_lower'], G: ['bottom'], D: ['daily'] };
  const ink = pw.clockInk({ timeFont: 'roboto' }, F, false);
  Object.keys(VIEWS).forEach((name) => {
    const want = golden(name), lay = WL.roundLayout(VC.screensCycle(VIEWS[name], ROUND)[0], ink);
    let seen = 0;
    lay.bands.forEach((r) => NAMES[r.band].forEach((band) => {
      if (!want[band]) { return; }
      seen++;
      assert.deepEqual([r.x, r.y, r.w, r.h], want[band], name + ': ' + band);
    }));
    assert.ok(seen >= 2, name + ': its bands');
    if (want.top_status) {
      assert.deepEqual([lay.strip.x, lay.strip.y, lay.strip.w, lay.strip.h], want.top_status, name + ': the Watch bar');
    }
  });
});

test('a screen\'s forecast graph is as wide as the circle leaves its rows', () => {
  const w = (S) => WL.graphWidth(S, ROUND, 0);
  assert.equal(w(with_({})), 242);
  assert.equal(w(with_({ viewOrder: VC.ROUND_ORDER, viewTop: 'none', viewLower: 'health' })), 216, 'nearer the top');
  assert.equal(w(with_({ viewTop: 'forecast', viewTopSize: '3', viewBody: 'radar' })),
    WL.roundLayout(VC.screensCycle(with_({ viewTop: 'forecast', viewTopSize: '3', viewBody: 'radar' }), ROUND)[0],
      { centreOff: 0, inkH: 0 }).bands.filter((r) => r.band === 'T')[0].w, 'in the top area');
  assert.equal(w(with_({ viewTop: 'none', viewBody: 'radar' })), 0, 'no forecast graph');
  assert.equal(WL.graphWidth(with_({}), ROUND, 2), 0, 'no such screen');
  // Every other watch's plot is one width on every screen.
  assert.equal(WL.graphWidth(with_({}), EMERY, 0), 0);
  assert.equal(WL.graphWidth(with_({}), null, 0), 0);
});

test('a graph\'s last rows, its hour labels\', are narrower than the graph', () => {
  const box = WL.roundLayout(VC.screensCycle(with_({ viewTop: 'none' }), ROUND)[0], { centreOff: 0, inkH: 0 }).bands
    .filter((r) => r.band === 'G')[0];
  const span = WL.roundSpan(box, box.h - 11);
  assert.ok(span.left > 0 && span.right < box.w - 1, JSON.stringify(span));
  assert.equal(span.left, box.w - 1 - span.right, 'as much to either side');
  assert.equal(box.x + span.left, RS.inset(box.y + box.h - 1), 'the circle on its last row');
});

// ── The pictures ──────────────────────────────────────────────────────────────────────────────

test('a round screen\'s picture is a disc of the watch\'s ground, the circle\'s ring over the drawing', () => {
  const svg = frame.svg(260, 260, '#000000', '<rect fill="#FFFFFF"></rect>', 'wpv-scr', true);
  assert.match(svg, /^<svg class="wpv-scr" viewBox="-10 -10 280 280"[^>]*><rect x="-10" y="-10" width="280" height="280" rx="140" fill="#000000">/);
  assert.match(svg, /<rect fill="#FFFFFF"><\/rect><path d="[^"]*" fill="#000000" fill-rule="evenodd"><\/path><\/svg>$/,
    'the ring last, in the ground\'s colour');
  const S = settings({ layoutPreset: 'compactCal' });
  const shot = pw.screenSvg(VC.resolveViewCycle(S, ROUND)[0], 0, S, ROUND, {}, F, FRIDAY);
  assert.match(shot.svg, /viewBox="-10 -10 280 280"/);
  assert.equal(shot.label, 'Watch bar, Clock, Forecast bar, Forecast, Calendar (2 rows)');
});

test('the type a round screen draws in: Gothic 18 where the circle is narrow, the Pebble Time 2\'s elsewhere', () => {
  const S = Object.assign(with_({ viewLower: 'health', viewTop: 'none', viewOrder: VC.ROUND_ORDER }),
    { statusForecastLeft: 'city', statusForecastMid: 'empty', statusForecastRight: 'empty',
      statusTopLeft: 'empty', statusTopMid: 'date', statusTopRight: 'empty', citySlotIcon: false });
  const city = (over) => {
    const W = Object.assign({}, S, over);
    return texts(pw.screenSvg(VC.screensCycle(W, ROUND)[0], 0, W, ROUND, {}, F, FRIDAY).svg).filter((t) => t.s === 'Berlin')[0];
  };
  // The Forecast bar at the screen's top, in a band of 172 columns, and under the clock in 242.
  assert.equal(city({}).size, 18, 'a narrow band');
  assert.equal(city({ viewOrder0: 'TACB', viewLower0: 'off' }).size, 24, 'a wide one');
  // Two bars on a full screen draw both in the smaller type, as on the Pebble Time 2.
  assert.equal(city({ viewOrder0: 'TACB', viewTop0: 'cal' }).size, 18, 'a full screen');
  // The Watch bar and the calendar draw in Gothic 18 on every screen.
  const D = settings({ layoutPreset: 'compactCal', statusTopLeft: 'empty', statusTopMid: 'city', statusTopRight: 'empty',
    citySlotIcon: false, statusForecastLeft: 'empty', statusForecastMid: 'empty', statusForecastRight: 'empty' });
  const all = texts(pw.screenSvg(VC.resolveViewCycle(D, ROUND)[0], 0, D, ROUND, {}, F, FRIDAY).svg).filter((t) => !t.band);
  assert.equal(all.filter((t) => t.s === 'Berlin')[0].size, 18, 'the Watch bar');
  const days = all.filter((t) => /^\d+$/.test(t.s));
  assert.equal(days.length, 14, 'two weeks');
  days.forEach((t) => assert.equal(t.size, 18, t.s));
});

test('no text of a round screen leaves the circle', () => {
  // Every screen Add a screen offers, over a fresh install's bars and over full ones, and the app's
  // own layouts with their flicks.
  const FULL = { statusTopLeft: 'weekday', statusTopMid: 'date', statusTopRight: 'battery', batterySlotLook: 'both',
    statusForecastLeft: 'temp', statusForecastMid: 'city', statusForecastRight: 'sun', forecastAxisNumbers: 'axis' };
  let drawn = 0;
  const check = (svg, at) => {
    const all = texts(svg);
    drawn += all.length;
    assert.deepEqual(all.filter((t) => !onScreen(t)).map((t) => t.s + ' at ' + t.x + ',' + t.y + ' (Gothic ' + t.size + ')'),
      [], at);
  };
  [{}, FULL].forEach((over, k) => {
    const S = settings(Object.assign({ layoutPreset: 'compactCal' }, over));
    const cards = SP.addChoices(S, ROUND);
    assert.ok(cards.length > 20, cards.length + ' cards');
    cards.forEach((c) => check(SP.screenPicture(c.W, c.n, ROUND, {}, 'x').svg, 'card ' + c.id + ' ' + c.cal + ' #' + k));
    ['compactCal', 'compactDense', 'fullCal', 'noCal'].forEach((layoutPreset) => {
      const W = Object.assign({}, S, { layoutPreset: layoutPreset, radarMode: 'graph', healthMode: 'all' });
      VC.resolveViewCycle(W, ROUND).forEach((spec, i) => {
        if (spec) { check(pw.screenSvg(spec, i, W, ROUND, {}, F, FRIDAY).svg, layoutPreset + ' ' + i + ' #' + k); }
      });
    });
  });
  assert.ok(drawn > 1000, drawn + ' texts');
});
