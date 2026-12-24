// test/layout/domain/screens.test.js — the screens as lists (src/pkjs/layout/domain/screens.js): the editor's rules, the
// natural places "+ Add" puts a block, the compile to the custom layout's per-view keys and
// its inverse (checked on the settings page's own watch pictures, page/layout/preview-watch.js),
// the fit check and the modes worked out from the screens.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const pw = require('../../../src/pkjs/page/layout/preview-watch.js');
const platformLib = require('../../../src/pkjs/config-ui/lib/platform.js');

const NOW = new Date(2026, 8, 7, 15, 0);
const BASALT = platformLib.computeEnv({ platform: 'basalt' });
const EMERY = platformLib.computeEnv({ platform: 'emery' });
const APLITE = platformLib.computeEnv({ platform: 'aplite' });

const b = (k, opt) => Object.assign({ k }, opt || {});
// The mockup's three screens: today's default cycle (compactCal, health all, radar graph, swap).
const DEFAULT = [b('strip'), b('cal', { rows: '2' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })];
const HEALTH = [b('strip'), b('clock'), b('healthbar'), b('health', { size: 'fill' })];
const RADAR = [b('strip'), b('clock'), b('radarbar'), b('radar', { size: 'fill' })];
const kinds = (list) => list.map((x) => x.k);

/**
 * A view as the settings page's watch preview draws it.
 * @param {?Object} spec The compiled view.
 * @param {number} i Its slot.
 * @param {Object} env Platform env.
 * @returns {string} the picture's markup ('null' for a disabled view)
 */
function picture(spec, i, env) {
  return spec ? pw.screenSvg(spec, i, {}, env, {}, env.platform === 'emery' ? 1 : 0, NOW, 'p').svg : 'null';
}

/**
 * Every screen's keys, as the settings store them: the custom layout, the screen count,
 * each screen's view keys (compileKeys).
 * @param {Array<Array<Object>>} screens The screens, the Default first.
 * @returns {Object} key -> value
 */
function compileAll(screens) {
  const keys = { layoutPreset: 'custom', viewCount: String(screens.length) };
  screens.forEach((list, i) => Object.assign(keys, M.compileKeys(list, i)));
  return keys;
}

/**
 * The screens' views, compiled with every seat kind on (the modes follow the screens).
 * @param {Array<Array<Object>>} screens The screens.
 * @returns {Array<?Object>}
 */
function compiled(screens) {
  return vc.screensCycle(compileAll(screens));
}

test('barOfBlock: the bar a row shows, the Watch bar\'s too; none for any other row', () => {
  assert.equal(M.barOfBlock({ k: 'strip' }), 'top');
  assert.equal(M.barOfBlock({ k: 'fcbar' }), 'forecast');
  assert.equal(M.barOfBlock({ k: 'radarbar' }), 'radar');
  assert.equal(M.barOfBlock({ k: 'healthbar' }), 'health');
  assert.equal(M.barOfBlock({ k: 'bar4' }), 'bar4');
  ['cal', 'clock', 'fc', 'radar', 'health'].forEach((k) => assert.equal(M.barOfBlock({ k }), null, k));
  assert.equal(M.barOfBlock(null), null);
});

test('the default screens compile to exactly today\'s default cycle, picture for picture', () => {
  const today = vc.buildViewCycle('compactCal', 'all', 'graph', true);
  const mine = compiled([DEFAULT, HEALTH, RADAR]);
  [BASALT, EMERY].forEach((env) => today.forEach((spec, i) =>
    assert.equal(picture(mine[i], i, env), picture(spec, i, env), env.platform + ' view ' + i)));
});

test('every preset view reads back as a list that compiles to the same picture', () => {
  let n = 0;
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((preset) =>
    ['off', 'slot', 'status', 'all'].forEach((health) =>
      ['off', 'countdown', 'status', 'graph'].forEach((radar) => [false, true].forEach((swap) => {
        const cycle = vc.buildViewCycle(preset, health, radar, swap);
        const back = compiled(cycle.map((spec) => M.listFromSpec(spec, true)));
        [BASALT, EMERY].forEach((env) => cycle.forEach((spec, i) => {
          n++;
          assert.equal(picture(back[i], i, env), picture(spec, i, env),
            [preset, health, radar, swap, i, env.platform].join(' '));
        }));
      }))));
  assert.ok(n > 500, n + ' views');
});

/**
 * Whether a view draws a graph in its top seat as its last band, with no body: the one shape
 * a list cannot hold, since its last graph row is the bottom graph.
 * @param {?Object} spec The compiled view.
 * @returns {boolean}
 */
function topGraphLast(spec) {
  if (!spec || spec.body !== vc.BODY_NONE || (spec.top !== vc.TOP_RADAR && spec.top !== vc.TOP_GRAPH)) { return false; }
  const list = M.listFromSpec(spec, true);
  return M.isGraph(list[list.length - 1]);
}

test('custom views read back as lists that compile to the same picture', () => {
  // A sweep over the editor's seats: each top, body, row pair, order and the two flags,
  // compiled with every seat kind on, read back, compiled again.
  const tops = [['cal', '2'], ['cal', '3'], ['radar', '3'], ['radar', 'fill'], ['forecast', '3'], ['health', '4'], ['none', '3']];
  const bodies = [['forecast', 'fill'], ['health', '3'], ['radar', 'fill'], ['none', 'fill']];
  const rows = [['off', 'off'], ['weather', 'off'], ['radar', 'health'], ['off', 'weather']];
  let n = 0;
  tops.forEach(([top, ts]) => bodies.forEach(([body, bs]) => rows.forEach(([up, lo]) =>
    ['TACB', 'TCAB', 'CTAB', 'ACBT', 'ABCT'].forEach((order) => [0, 1, 2, 3].forEach((flags) => {
      const S = { viewCount: '2', radarMode: 'graph', healthMode: 'all',
        viewTop1: top, viewTopSize1: ts, viewBody1: body, viewBodySize1: bs, viewUpper1: up,
        viewLower1: lo, viewOrder1: order, viewClockOff1: Boolean(flags & 1), viewStripOff1: Boolean(flags & 2) };
      const spec = vc.buildCustomCycle(S)[1];
      const back = compiled([DEFAULT, M.listFromSpec(spec, !S.viewStripOff1)])[1];
      n++;
      if (topGraphLast(spec)) {
        // Read back, that graph is the bottom one: the same graph in the body seat.
        assert.equal(back.top, vc.TOP_EMPTY, JSON.stringify(S));
        assert.notEqual(back.body, vc.BODY_NONE, JSON.stringify(S));
        return;
      }
      assert.equal(picture(back, 1, BASALT), picture(spec, 1, BASALT), JSON.stringify(S));
    })))));
  assert.ok(n > 2000, n + ' views');
});

test('listFromSpec: the bands in the order the watch draws them, the Watch bar first, the body last', () => {
  // compactCal (no swap): its legacy order T A C B puts the forecast bar above the clock.
  assert.deepEqual(kinds(M.listFromSpec(vc.buildViewCycle('compactCal', 'off', 'off', false)[0], true)),
    ['strip', 'cal', 'fcbar', 'clock', 'fc']);
  // fullCal: T C A B.
  assert.deepEqual(M.listFromSpec(vc.buildViewCycle('fullCal', 'off', 'off', false)[0], true),
    [b('strip'), b('cal', { rows: '3' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]);
  // Weather only with the radar graph: no Watch bar, the radar on top, drawn literally.
  assert.deepEqual(M.listFromSpec(vc.buildViewCycle('weatherOnly', 'off', 'graph', false)[0], true),
    [b('radar', { size: '3' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]);
  // A disabled view: nothing on it but its Watch bar, as stored.
  assert.deepEqual(M.listFromSpec(null, true), [b('strip')]);
  assert.deepEqual(M.listFromSpec(null, false), []);
});

test('problem: the snap-back rules a move can break', () => {
  assert.equal(M.problem(DEFAULT), '');
  assert.equal(M.problem([b('clock'), b('strip'), b('fc', { size: 'fill' })]), 'The Watch bar stays at the top.');
  assert.equal(M.problem([b('strip'), b('cal', { rows: '2' }), b('fc', { size: '3' }), b('clock')]),
    'With a calendar, the graph stays at the bottom.');
  assert.equal(M.problem([b('strip'), b('fc', { size: '3' }), b('clock'), b('health', { size: '3' }), b('fcbar')]),
    'One graph has to stay at the bottom.');
  // A graph that is not last sits in the top seat, alone there: that keeps the rules.
  assert.equal(M.problem([b('strip'), b('clock'), b('fc', { size: '3' }), b('fcbar')]), '');
});

test('addable: what is missing and has a place, on a watch that draws it', () => {
  assert.deepEqual(M.addable(DEFAULT, BASALT), ['radarbar', 'healthbar'],
    'the calendar holds the top seat and the forecast the bottom: no place for a graph');
  assert.deepEqual(M.addable([b('strip'), b('clock')], BASALT),
    ['cal', 'fcbar', 'radarbar', 'healthbar', 'fc', 'radar', 'health']);
  // Two bars at most; two graphs at most.
  const full = [b('strip'), b('health', { size: '3' }), b('clock'), b('fcbar'), b('healthbar'), b('fc', { size: 'fill' })];
  assert.deepEqual(M.addable(full, BASALT), []);
  // aplite draws neither the radar nor health.
  assert.deepEqual(M.addable([b('strip'), b('clock')], APLITE), ['cal', 'fcbar', 'fc']);
  // An unknown watch is capable.
  assert.ok(M.addable([b('strip'), b('clock')], null).indexOf('radar') >= 0);
});

test('add: each block at its natural place', () => {
  const base = [b('clock'), b('fc', { size: 'fill' })];
  assert.deepEqual(kinds(M.add(base, 'strip')), ['strip', 'clock', 'fc']);
  const withStrip = M.add(base, 'strip');
  assert.deepEqual(M.add(withStrip, 'cal')[1], b('cal', { rows: '2' }), 'the calendar under the Watch bar');
  // The clock after the calendar, or after a graph at the top, else under the Watch bar.
  assert.deepEqual(kinds(M.add([b('strip'), b('cal', { rows: '2' }), b('fc', { size: 'fill' })], 'clock')),
    ['strip', 'cal', 'clock', 'fc']);
  assert.deepEqual(kinds(M.add([b('strip'), b('radar', { size: '3' }), b('fc', { size: 'fill' })], 'clock')),
    ['strip', 'radar', 'clock', 'fc']);
  assert.deepEqual(kinds(M.add([b('strip'), b('fc', { size: 'fill' })], 'clock')), ['strip', 'clock', 'fc'],
    'a lone graph is the bottom one: the clock goes above it');
  // A bar above the bottom graph, or last.
  assert.deepEqual(kinds(M.add(DEFAULT, 'healthbar')), ['strip', 'cal', 'clock', 'fcbar', 'healthbar', 'fc']);
  assert.deepEqual(kinds(M.add([b('strip'), b('clock')], 'fcbar')), ['strip', 'clock', 'fcbar']);
  // A graph at the bottom, filling...
  assert.deepEqual(M.add([b('strip'), b('clock')], 'radar'), [b('strip'), b('clock'), b('radar', { size: 'fill' })]);
  // ...or, with a bottom graph and the top seat free, the upper graph under the Watch bar. A
  // forecast graph comes at 24 hours (docs/adr/0016).
  assert.deepEqual(M.add(HEALTH, 'fc'),
    [b('strip'), b('fc', { size: '3', len: '24' }), b('clock'), b('healthbar'), b('health', { size: 'fill' })]);
  assert.deepEqual(M.add([b('strip'), b('clock')], 'fc'), [b('strip'), b('clock'), b('fc', { size: 'fill', len: '24' })]);
});

test('one fill per screen; the forecast never takes 2 rows on the watch', () => {
  // A filling upper graph gives way to a filling bottom graph.
  assert.deepEqual(M.oneFill([b('strip'), b('fc', { size: 'fill' }), b('clock'), b('health', { size: 'fill' })]),
    [b('strip'), b('fc', { size: '3' }), b('clock'), b('health', { size: 'fill' })]);
  // A move that makes a filling graph the bottom one takes the other's fill.
  assert.deepEqual(M.move([b('strip'), b('clock'), b('health', { size: 'fill' }), b('fcbar'), b('fc', { size: 'fill' })], 2, 4),
    [b('strip'), b('clock'), b('fcbar'), b('fc', { size: '3' }), b('health', { size: 'fill' })]);
  const both = M.setOption([b('strip'), b('fc', { size: 'fill' }), b('clock'), b('health', { size: '3' })], 3, 'size', 'fill');
  assert.equal(both[1].size, '3', 'setting the bottom graph to Fill turns the filling upper into 3 rows');
  assert.equal(both[3].size, 'fill');
  const up = M.setOption(both, 1, 'size', 'fill');
  assert.equal(up[3].size, '3', 'and the other way round');
  // The forecast at 2 rows compiles to 3 (the watch's clamp), so the editor disables it.
  const two = compiled([DEFAULT, [b('strip'), b('clock'), b('fc', { size: '2' })]])[1];
  const three = compiled([DEFAULT, [b('strip'), b('clock'), b('fc', { size: '3' })]])[1];
  assert.equal(vc.packWire(two), vc.packWire(three));
});

test('compileKeys: the per-view keys, the bars in list order, the first order that reads as the list', () => {
  const k = M.compileKeys(DEFAULT, 0);
  assert.deepEqual(k, {
    viewTop0: 'cal', viewTopSize0: '2', viewBody0: 'forecast', viewBodySize0: 'fill',
    viewUpper0: 'weather', viewLower0: 'off', viewStripOff0: false, viewOrder0: 'TCAB',
    viewStyle0: '1', viewLength0: '', viewHighLow0: '', viewGridLines0: '', viewGridValues0: '', viewShading0: '',
    viewDaily0: 'none'
  }, 'the Default keeps its clock: no viewClockOff0');
  const flick = M.compileKeys([b('healthbar'), b('fc', { size: '3' }), b('fcbar'), b('radar', { size: 'fill' })], 2);
  assert.equal(flick.viewClockOff2, true);
  assert.equal(flick.viewStripOff2, true);
  assert.equal(flick.viewTop2, 'forecast');
  assert.equal(flick.viewBody2, 'radar');
  assert.deepEqual([flick.viewUpper2, flick.viewLower2], ['health', 'weather']);
  assert.equal(flick.viewOrder2, 'CATB', 'A T B (no clock): CATB is the first code reading so');
  assert.equal(M.orderFor('CT'), 'CTAB');
  assert.equal(M.orderFor(''), 'TCAB');
});

test('the forecast graph\'s Forecast length compiles to viewLength and reads back on its block (docs/adr/0016)', () => {
  const long = [b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill', style: '2', len: '120' })];
  const keys = M.compileKeys(long, 1);
  assert.equal(keys.viewLength1, '120');
  assert.equal(keys.viewStyle1, '2');
  const S = compileAll([DEFAULT, long]);
  assert.deepEqual(M.screensOf(S, EMERY)[1], long, 'the block keeps its length');
  // A screen without a length of its own stores none, and its block reads back without one: it
  // draws its graph's stored length (graph-styles.js lengthOf).
  assert.equal(M.compileKeys(DEFAULT, 0).viewLength0, '');
  assert.deepEqual(M.screensOf(S, EMERY)[0], DEFAULT);
  // A screen without a forecast graph has no length, whatever was stored.
  assert.equal(M.compileKeys(HEALTH, 1).viewLength1, '');
  const stale = Object.assign(compileAll([DEFAULT, HEALTH]), { viewLength1: '120' });
  assert.deepEqual(M.screensOf(stale, EMERY)[1], HEALTH);
  // setOption sets it, as the screen editor's length picker does.
  assert.deepEqual(M.setOption(long, 3, 'len', '24')[3], b('fc', { size: 'fill', style: '2', len: '24' }));
});

test('the forecast graph\'s display compiles to its per-view keys and reads back on its block (docs/adr/0017)', () => {
  const own = [b('strip'), b('clock'), b('fc', { size: 'fill', len: '24', forecastAxisNumbers: 'off', gridLines: true,
    dayNightShading: false })];
  const keys = M.compileKeys(own, 1);
  assert.deepEqual([keys.viewHighLow1, keys.viewGridLines1, keys.viewGridValues1, keys.viewShading1], ['off', true, '', false],
    'each value it has none of: \'\'');
  const S = compileAll([DEFAULT, own]);
  assert.deepEqual(M.screensOf(S, EMERY)[1], own, 'the block keeps its display');
  assert.deepEqual(M.screensOf(S, EMERY)[0], DEFAULT, 'none of its own: none on the block');
  // A value the setting does not take is none; a screen without a forecast graph has none.
  assert.equal(M.compileKeys([b('strip'), b('clock'), b('fc', { size: 'fill', forecastAxisNumbers: 'beside' })], 0).viewHighLow0, '');
  assert.equal(M.compileKeys(HEALTH, 1).viewHighLow1, '');
  const stale = Object.assign(compileAll([DEFAULT, HEALTH]), { viewHighLow1: 'off', viewShading1: false });
  assert.deepEqual(M.screensOf(stale, EMERY)[1], HEALTH);
  // setOption sets a value, as the screen editor's forecast graph sheet does.
  assert.deepEqual(M.setOption(own, 2, 'gridValues', 'right')[2],
    b('fc', { size: 'fill', len: '24', forecastAxisNumbers: 'off', gridLines: true, dayNightShading: false, gridValues: 'right' }));
});

test('screensOf: a custom layout as its stored lists, a preset as its cycle', () => {
  const S = Object.assign(compileAll([DEFAULT, HEALTH, RADAR]), { radarMode: 'off', healthMode: 'off' });
  // The modes do not fold the lists: they follow the screens.
  assert.deepEqual(M.screensOf(S, BASALT), [DEFAULT, HEALTH, RADAR]);
  assert.deepEqual(M.screensOf({ layoutPreset: 'fullCal', healthMode: 'all', radarMode: 'off' }, BASALT).map(kinds),
    [['strip', 'cal', 'clock', 'fcbar', 'fc'], ['strip', 'clock', 'healthbar', 'health']]);
  // A flick screen with nothing on it keeps its Watch bar as stored.
  const empty = Object.assign(compileAll([DEFAULT, [b('strip')]]), {});
  assert.deepEqual(M.screensOf(empty, BASALT)[1], [b('strip')]);
  // aplite runs a custom layout as Compact calendar.
  assert.deepEqual(M.screensOf(S, APLITE).map(kinds), [['strip', 'cal', 'fcbar', 'clock', 'fc']]);
});

test('screensWith: the screens a kind of row is on, by their names', () => {
  const S = compileAll([DEFAULT, HEALTH, RADAR]);
  assert.deepEqual(M.screensWith(S, BASALT, 'clock'), ['Default', 'Flick 1', 'Flick 2']);
  assert.deepEqual(M.screensWith(S, BASALT, 'health'), ['Flick 1']);
  assert.deepEqual(M.screensWith(S, BASALT, 'cal'), ['Default']);
  assert.deepEqual(M.screensWith(compileAll([HEALTH]), BASALT, 'cal'), []);
});

test('fits: a screen too tall for the watch in some data state is refused', () => {
  assert.equal(M.fits(DEFAULT, 0, 'basalt'), true);
  const tall = [b('strip'), b('radar', { size: '4' }), b('clock'), b('fcbar'), b('healthbar'), b('fc', { size: '4' })];
  assert.equal(M.fits(tall, 1, 'basalt'), false);
  // The Radar bar stays without radar data, so it is budgeted in the radar's calendar fold.
  const bar = [b('strip'), b('radar', { size: 'fill' }), b('clock'), b('radarbar'), b('fc', { size: '4' })];
  assert.equal(M.fits(bar, 1, 'basalt'), false);
  assert.equal(M.fits([b('strip'), b('radar', { size: 'fill' }), b('clock'), b('fc', { size: '4' })], 1, 'basalt'), true);
});

test('deriveModes: the radar and health modes the screens need', () => {
  const S = (screens, over) => Object.assign({}, compileAll(screens), over || {});
  const modes = (s, env) => M.deriveModes(s, env || BASALT);
  assert.deepEqual(modes(S([DEFAULT, HEALTH, RADAR])), { radarMode: 'graph', healthMode: 'all' });
  // The Radar bar alone; the Health bar alone: on a custom layout a bar is what it holds
  // (3.0.0's named bars), so they need the radar or health only for an item that does.
  const bars = [DEFAULT, [b('strip'), b('clock'), b('radarbar'), b('healthbar')]];
  assert.deepEqual(modes(S(bars, { statusTopOnDemandLeftItems: 'bt' })), { radarMode: 'off', healthMode: 'slot' },
    'the Health bar\'s default slots hold steps and sleep; the Radar bar\'s UV, wind and gusts need no radar');
  assert.deepEqual(modes(S(bars, { statusTopOnDemandLeftItems: 'bt', statusHealthLeft: 'temp',
    statusHealthMid: 'empty', statusHealthRight: 'city' })), { radarMode: 'off', healthMode: 'off' },
  'a Health bar holding weather reads no health');
  assert.equal(modes(S(bars, { statusTopOnDemandLeftItems: '', statusRadarOnDemandLeftItems: 'rain' })).radarMode,
    'countdown', 'the rain alert on the shown Radar bar fetches the radar');
  // A preset's cycle is built from the modes, so its bars keep 'status'.
  assert.deepEqual(M.deriveModes({ layoutPreset: 'compactDense', radarMode: 'status', healthMode: 'status' }, BASALT),
    { radarMode: 'status', healthMode: 'status' });
  // Nothing radar on the screens: the rain alert on a shown bar (the Watch bar's left by
  // default) still needs the radar.
  assert.deepEqual(modes(S([DEFAULT], { statusTopOnDemandLeftItems: 'bt,qt,snooze,rain' })),
    { radarMode: 'countdown', healthMode: 'off' });
  assert.deepEqual(modes(S([DEFAULT], { statusTopOnDemandLeftItems: 'bt,qt' })).radarMode, 'off');
  // The rain alert on a bar no screen shows does not count.
  assert.equal(modes(S([DEFAULT], { statusTopOnDemandLeftItems: '', statusRadarOnDemandLeftItems: 'rain' })).radarMode, 'off');
  // Without the Watch bar on any screen, its rain alert shows nowhere.
  const stripless = [[b('cal', { rows: '2' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]];
  assert.equal(modes(S(stripless, { statusTopOnDemandLeftItems: 'rain' })).radarMode, 'off');
  // The rain radar off (Setup) wins.
  assert.equal(modes(S([DEFAULT, RADAR], { radarEnabled: false })).radarMode, 'off');
  // A health item in a slot of a shown bar: 'slot'; on a bar no screen shows: 'off'.
  assert.equal(modes(S([DEFAULT], { statusTopLeft: 'steps' })).healthMode, 'slot');
  assert.equal(modes(S([DEFAULT], { statusRadarLeft: 'steps' })).healthMode, 'off');
  // A watch without the radar or health (aplite) needs neither.
  assert.deepEqual(modes({ layoutPreset: 'compactCal', radarMode: 'graph', healthMode: 'all',
    statusTopOnDemandLeftItems: 'rain' }, APLITE), { radarMode: 'off', healthMode: 'off' });
});

// ── Daily summary (Pebble Time 2: layout/domain/daily-summary.js, ADR 0015) ──────────────────
const NO_TOP = [b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill' })];
// Daily summary as its chip adds it: 5 days, its Weather icons and Weekdays on.
const D5 = b('daily', { days: '5', icons: true, wd: true });

test('Daily summary: only a known Pebble Time 2 offers it, on any screen, right over the bottom graph at 5 days', () => {
  assert.equal(M.addable(NO_TOP, BASALT).includes('daily'), false);
  assert.equal(M.addable(NO_TOP, null).includes('daily'), false, 'an unknown watch: none');
  assert.equal(M.addable(NO_TOP, EMERY).includes('daily'), true);
  assert.deepEqual(M.add(NO_TOP, 'daily'), [b('strip'), b('clock'), b('fcbar'), D5, b('fc', { size: 'fill' })]);
  assert.deepEqual(M.add(DEFAULT, 'daily'), [b('strip'), b('cal', { rows: '2' }), b('clock'), b('fcbar'), D5,
    b('fc', { size: 'fill' })]);
  // A calendar and no forecast graph, or no graph at all: offered too.
  assert.equal(M.addable([b('strip'), b('cal', { rows: '2' }), b('clock'), b('health', { size: 'fill' })], EMERY)
    .includes('daily'), true);
  assert.deepEqual(kinds(M.add([b('strip'), b('clock'), b('fcbar')], 'daily')), ['strip', 'clock', 'fcbar', 'daily']);
  // It is no top row: the calendar is still offered beside it.
  assert.equal(M.addable(M.add(NO_TOP, 'daily'), EMERY).includes('cal'), true);
});

test('Daily summary moves anywhere under the Watch bar, over or under a graph too, as a bar does', () => {
  const over = M.add(DEFAULT, 'daily');
  const under = M.move(over, 4, 5);
  assert.deepEqual(kinds(under), ['strip', 'cal', 'clock', 'fcbar', 'fc', 'daily']);
  assert.equal(M.bottom(under).k, 'fc', 'the graph over it is still the bottom graph');
  assert.equal(M.problem(under), '');
  assert.deepEqual(kinds(M.move(over, 4, 2)), ['strip', 'cal', 'daily', 'clock', 'fcbar', 'fc'], 'beside the calendar');
  assert.equal(M.problem(M.move(over, 4, 2)), '');
  assert.equal(M.problem(M.move(over, 4, 1)), '', 'over the calendar');
  assert.equal(M.problem(M.move(over, 4, 0)), M.WATCH_BAR_FIRST);
  // Between two status bars.
  const two = [b('strip'), b('clock'), b('fcbar'), b('daily', { days: '5' }), b('radarbar'), b('fc', { size: 'fill' })];
  assert.equal(M.problem(two), '');
  // A row moved under it ends the screen with that row: the graph is then a top row.
  assert.equal(M.problem(M.move(under, 3, 5)), M.CAL_GRAPH_BOTTOM);
  // A bar added goes over it and the graph it stands over; a new bottom graph goes over it last.
  const noBar = M.remove(over, 3);
  assert.deepEqual(kinds(M.add(noBar, 'healthbar')), ['strip', 'cal', 'clock', 'healthbar', 'daily', 'fc']);
  assert.deepEqual(kinds(M.add([b('strip'), b('clock'), b('fcbar'), b('daily', { days: '5' })], 'fc')),
    ['strip', 'clock', 'fcbar', 'fc', 'daily']);
  // Taking the graph off leaves it; its editor sets its days, Weather icons and Weekdays.
  assert.deepEqual(kinds(M.remove(under, 4)), ['strip', 'cal', 'clock', 'fcbar', 'daily']);
  assert.deepEqual(M.setOption(over, 4, 'days', '3')[4], b('daily', { days: '3', icons: true, wd: true }));
  assert.deepEqual(M.setOption(over, 4, 'icons', false)[4], b('daily', { days: '5', icons: false, wd: true }));
  assert.deepEqual(M.setOption(over, 4, 'wd', false)[4], b('daily', { days: '5', icons: true, wd: false }));
  assert.deepEqual(over[4], D5, 'the screen it was set on is left as it was');
  assert.deepEqual(M.DAILY_DAYS, ['5', '3']);
});

test('Daily summary compiles to viewDaily, the rows above it, its days, Weather icons, Weekdays, Bold values and Stack high and low, and reads back in its place', () => {
  const lists = [M.move(M.add(DEFAULT, 'daily'), 4, 5),
    [b('strip'), b('daily', { days: '3', icons: false, wd: true, bold: true, stack: true }), b('clock'), b('fcbar'),
      b('fc', { size: 'fill' })],
    [b('strip'), b('fc', { size: '3' }), b('daily', { days: '5', icons: true, wd: false, bold: false, stack: false }),
      b('clock'), b('radar', { size: 'fill' })]];
  const keys = {};
  lists.forEach((list, i) => Object.assign(keys, M.compileKeys(list, i)));
  assert.deepEqual([keys.viewDaily0, keys.viewDaily1, keys.viewDaily2], ['4', '0', '1']);
  assert.deepEqual([keys.viewDailyDays0, keys.viewDailyDays1, keys.viewDailyDays2], ['5', '3', '5']);
  assert.deepEqual([keys.viewDailyIcons0, keys.viewDailyIcons1, keys.viewDailyIcons2], [true, false, true]);
  assert.deepEqual([keys.viewDailyWeekdays0, keys.viewDailyWeekdays1, keys.viewDailyWeekdays2], [true, true, false]);
  assert.deepEqual([keys.viewDailyBold0, keys.viewDailyBold1, keys.viewDailyBold2], [undefined, true, false],
    'an added Daily summary compiles no Bold values: the stored one stands');
  assert.deepEqual([keys.viewDailyStack0, keys.viewDailyStack1, keys.viewDailyStack2], [undefined, true, false],
    'nor Stack high and low');
  assert.equal(keys.viewTop1, 'none', 'Daily summary is no top area');
  assert.equal(keys.viewOrder2, 'TCAB', 'nor a band of the order');
  assert.equal(M.compileKeys(DEFAULT, 0).viewDaily0, 'none');
  const S = Object.assign({ layoutPreset: 'custom', viewCount: '3' }, keys);
  // Read back: its Bold values and Stack high and low as the screen reads them.
  Object.assign(lists[0][5], { bold: false, stack: false });
  assert.deepEqual(M.screensOf(S, EMERY), lists);
  // A screen with no Weather icons or Bold values of its own reads the first builds' icons (one for
  // every screen) and the Bold values switch, and a block without them compiles none, leaving them
  // as stored.
  const first = Object.assign({}, S, { dailySummaryIcons: false, statusBoldAll: true });
  delete first.viewDailyIcons0;
  delete first.viewDailyWeekdays0;
  assert.deepEqual(M.screensOf(first, EMERY)[0][5],
    b('daily', { days: '5', icons: false, wd: true, bold: true, stack: false }));
  const bare = M.compileKeys([b('strip'), b('clock'), b('daily', { days: '5' })], 0);
  assert.deepEqual(['viewDailyIcons0' in bare, 'viewDailyWeekdays0' in bare, 'viewDailyBold0' in bare,
    'viewDailyStack0' in bare], [false, false, false, false]);
  // Stack high and low reads on only where it is stored true.
  assert.equal(M.screensOf(Object.assign({}, S, { viewDailyStack0: true }), EMERY)[0][5].stack, true);
  assert.equal(M.screensOf(Object.assign({}, S, { viewDailyStack0: 'true' }), EMERY)[0][5].stack, false);
  // The first dev builds' places read back in theirs.
  const old = Object.assign({}, S, { viewDaily0: 'over', viewDaily1: 'clock', viewDaily2: 'under' });
  assert.deepEqual(M.screensOf(old, EMERY).map(kinds), [
    ['strip', 'cal', 'clock', 'fcbar', 'daily', 'fc'],
    ['strip', 'daily', 'clock', 'fcbar', 'fc'],
    ['strip', 'fc', 'daily', 'clock', 'radar']]);
  // Off a Pebble Time 2 the screens hold no Daily summary.
  assert.equal(M.screensOf(S, BASALT).some((l) => l.some((x) => x.k === 'daily')), false);
});

test('Daily summary counts in the fit check, at the height its days, Weather icons and Weekdays give it', () => {
  // First, over the clock and two bars, with a 3-row forecast graph: room for 38 px of it (3 days,
  // Weekdays off or no icons), not 55.
  const list = [b('strip'), b('daily', { days: '5' }), b('clock'), b('fcbar'), b('radarbar'), b('fc', { size: '3' })];
  const need = (S, l) => {
    const W = Object.assign({ layoutPreset: 'custom', viewCount: '1' }, M.compileKeys(l || list, 0), S || {});
    return vc.stackSeats(vc.screensCycle(W, EMERY)[0], 1).need;
  };
  assert.equal(need() - need({ viewDailyDays0: '3' }), 55 - 38, '5 days with icons: 55 px; 3 days: 38');
  assert.equal(need() - need({ viewDailyIcons0: false }), 55 - 35, 'no icons: 35 px');
  assert.equal(need({ dailySummaryIcons: false }), need({ viewDailyIcons0: false }), 'the first builds\' icons alike');
  assert.equal(need() - need({ viewDailyWeekdays0: false }), 55 - 38, 'no weekdays: 38 px');
  assert.equal(need() - need({ viewDailyDays0: '3', viewDailyWeekdays0: false }), 55 - 21, '3 days without: 21 px');
  assert.equal(M.fits(list, 0, 'emery'), false, '5 days with icons');
  // How far too tall, as the fit check counts it: what Daily summary's editor weighs a pick by.
  assert.equal(M.overBy(list, 0, 'emery'), 8, '5 days with icons: 8 px too tall (the screen leaves 47)');
  assert.equal(M.overBy(M.setOption(list, 1, 'days', '3'), 0, 'emery'), 0, 'fitting: 0');
  assert.equal(M.fits(M.setOption(list, 1, 'days', '3'), 0, 'emery'), true, '3 days: 38 px');
  assert.equal(M.fits(M.setOption(list, 1, 'wd', false), 0, 'emery'), true, 'Weekdays off: 38 px');
  assert.equal(M.fits(M.setOption(list, 1, 'icons', false), 0, 'emery'), true, 'no icons: 35 px');
  assert.equal(M.fits(list, 0, 'emery', { dailySummaryIcons: false }), true, 'the first builds\' icons, read from S');
  assert.equal(M.fits(list, 0, 'emery', { viewDailyIcons0: false }), true, 'the screen\'s own, read from S');
  assert.equal(M.fits(list, 0, 'emery', { viewDailyIcons1: false }), false, 'another screen\'s, not');
  // With a 4-row graph, room for 21 px: 3 days fit only without their weekdays, beside their icons.
  const four = M.setOption(M.setOption(list, 5, 'size', '4'), 1, 'days', '3');
  assert.equal(M.fits(four, 0, 'emery'), false, '3 days with their weekdays: 38 px');
  assert.equal(M.fits(M.setOption(four, 1, 'wd', false), 0, 'emery'), true, 'without: 21 px');
  // The clock, the Forecast bar, 5 days and the forecast graph: the bar at a 2-row calendar's
  // size beside it (docs/adr/0015), so 5 days fit. Bold values counts the room for the icon beside
  // its high over its low (ADR 0015: 52 px), which 5 days' 55 hold: 5 days bold fit there too.
  const common = [b('strip'), b('clock'), b('fcbar'), D5, b('fc', { size: 'fill' })];
  assert.equal(M.fits(common, 0, 'emery'), true, 'the common screen');
  assert.equal(need({ viewDailyBold0: true }, common), need({}, common), 'Bold values: 55 px still');
  assert.equal(need({ statusBoldAll: true }, common), need({}, common), 'the switch where the screen has none');
  assert.equal(M.fits(M.setOption(common, 3, 'bold', true), 0, 'emery'), true, '5 days bold');
  assert.equal(M.fits(common, 0, 'emery', { statusBoldAll: true }), true);
  assert.equal(M.fits(M.setOption(common, 3, 'days', '3'), 0, 'emery', { statusBoldAll: true }), true,
    '3 days with Bold values: 52 px');
  // 3 days bold with their icons count 52 px (of 38): with the 4-row graph, 3 days without their
  // weekdays fit regular (21 px), not bold (35).
  const fourNoWd = M.setOption(four, 1, 'wd', false);
  assert.equal(need({ viewDailyBold0: true }, fourNoWd) - need({}, fourNoWd), 35 - 21);
  assert.equal(M.fits(M.setOption(fourNoWd, 1, 'bold', true), 0, 'emery'), false, 'bold: 35 px');
  assert.equal(M.fits(fourNoWd, 0, 'emery', { viewDailyBold0: true }), false, 'the screen\'s own, read from S');
  assert.equal(M.fits(fourNoWd, 0, 'emery', { statusBoldAll: true }), false, 'the switch, read from S');
  assert.equal(M.fits(M.setOption(fourNoWd, 1, 'bold', false), 0, 'emery', { statusBoldAll: true }), true,
    'the block\'s own Bold values off');
  // Off a Pebble Time 2 it adds nothing.
  assert.equal(M.fits(list, 0, 'basalt'), M.fits(list.filter((x) => x.k !== 'daily'), 0, 'basalt'));
});

test('Stack high and low counts in the fit check as Bold values does: each high over its low beside the icon, '
  + '55 px at 5 days, 52 at 3, Bold values on or off', () => {
  const need = (S, l) => {
    const W = Object.assign({ layoutPreset: 'custom', viewCount: '1' }, M.compileKeys(l, 0), S || {});
    return vc.stackSeats(vc.screensCycle(W, EMERY)[0], 1).need;
  };
  // The common screen: 5 days stacked count 55 px with their weekdays, 38 without, as Bold values
  // counts them (the icon beside each high over its low, 52 px: the owner, 19 Dec), where the icon
  // over each high|low is 55 too. With its forecast graph at its full 3 rows the screen leaves
  // 60 px (the room the page's own choices keep).
  const common = [b('strip'), b('clock'), b('fcbar'), D5, b('fc', { size: 'fill' })];
  const stacked = M.setOption(common, 3, 'stack', true);
  const full = (l, S) => M.fits(l, 0, 'emery', S || null, true);
  assert.equal(need({}, stacked), need({}, common), '5 days: as tall');
  assert.equal(need({}, M.setOption(stacked, 3, 'wd', false)) - need({}, common), 38 - 55, 'without the weekdays');
  assert.equal(full(stacked), true, '5 days stacked with their weekdays: 55 px');
  assert.equal(full(M.setOption(stacked, 3, 'days', '3')), true, '3 days stacked: 52 px');
  assert.equal(full(M.setOption(stacked, 3, 'icons', false)), true, 'no icons: 52 px');
  // Bold values has no say: the icon stands beside the stack either way (the owner, 19 Dec: with
  // Bold values off it went over the high, and the band counted 72 px).
  assert.equal(need({}, M.setOption(stacked, 3, 'bold', true)), need({}, stacked), 'Bold values on');
  assert.equal(need({}, M.setOption(stacked, 3, 'bold', false)), need({}, stacked), 'Bold values off');
  // A block without its own reads the screen's stored one (S), never another screen's: 3 days
  // stacked are 52 px with the icons and the weekdays, 38 not, and a second Forecast bar leaves 47.
  const three = [b('strip'), b('clock'), b('fcbar'), b('fcbar'), b('daily', { days: '3', icons: true, wd: true }),
    b('fc', { size: 'fill' })];
  assert.equal(full(three), true, '3 days, 38 px');
  assert.equal(full(three, { viewDailyStack0: true }), false, 'the screen\'s own, read from S');
  assert.equal(full(three, { viewDailyStack1: true }), true, 'another screen\'s, not');
  // 3 days stacked count what 3 days bold count: 52 px with the icons and the weekdays.
  const three5 = M.setOption(common, 3, 'days', '3');
  assert.equal(need({}, M.setOption(three5, 3, 'stack', true)), need({}, M.setOption(three5, 3, 'bold', true)));
  assert.equal(need({}, M.setOption(M.setOption(three5, 3, 'stack', true), 3, 'bold', true)),
    need({}, M.setOption(three5, 3, 'bold', true)), 'stacked and bold: 52 px still');
});
