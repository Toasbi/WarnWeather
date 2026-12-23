// test/layout/domain/round-screen.test.js — a round watch (the Pebble Round 2) on the phone's side: the order its
// views stack in (view-cycle.js roundWalk), the order it has over the others (12), where Daily summary
// stands and joins, what a stack needs of the circle, and the screens as lists whose graph stays in the
// middle (screens.js A ROUND SCREEN). docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md.
// The rows and columns themselves are held to the watch by scripts/check-fit-lockstep.js, and the
// watch's side is checked by test/c/layout_round_test.c.
const test = require('node:test');
const assert = require('node:assert/strict');
const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const RS = require('../../../src/pkjs/layout/domain/round-screen.js');
const platformLib = require('../../../src/pkjs/config-ui/lib/platform.js');

const ROUND = platformLib.computeEnv({ platform: 'gabbro' });
const EMERY = platformLib.computeEnv({ platform: 'emery' });

const b = (k, opt) => Object.assign({ k }, opt || {});
const kinds = (list) => list.map((x) => x.k).join(' ');
const round = (list) => M.forWatch(list, ROUND);

/**
 * One view of a round watch, compiled from its per-view keys.
 * @param {Object} keys The view's keys without their index (viewTop, viewOrder, ...).
 * @param {Object} [env] Platform env; the round watch's without.
 * @returns {?Object} the spec
 */
function view(keys, env) {
  const S = { layoutPreset: 'custom', viewCount: '1', healthMode: 'all', radarMode: 'graph' };
  Object.keys(keys).forEach((k) => { S[k + '0'] = keys[k]; });
  return vc.screensCycle(S, env || ROUND)[0];
}

/**
 * A list as the settings store it and the page reads it back.
 * @param {Array<Object>} list A round screen.
 * @returns {{keys: Object, back: Array<Object>}}
 */
function stored(list) {
  const slot = M.idxOf(list, 'clock') >= 0 ? 0 : 1;   // only a flick can go without a clock
  const keys = M.compileKeys(list, slot);
  const S = Object.assign({ layoutPreset: 'custom', viewCount: String(slot + 1), healthMode: 'all',
    radarMode: 'graph' }, keys);
  return { keys: keys, back: M.screensOf(S, ROUND)[slot] };
}

// ── The order ─────────────────────────────────────────────────────────────────────────────────

// The band each of the 13 orders stacks where, on a view with every band (T the top area, C the
// clock, A and B the bars, G the graph): test/c/layout_round_test.c WALK is the watch's copy.
const WALKS = ['CAGBT', 'TCGAB', 'TAGBC', 'CTGAB', 'CAGTB', 'CAGBT', 'ATGCB', 'ATGBC', 'ACGTB', 'ACGBT', 'ABGTC', 'ABGCT',
  'TAGCB'];

test('a round watch stacks each order around its graph', () => {
  const FULL = { round: true, top: vc.TOP_CAL, body: vc.BODY_FC, statusUpper: vc.STATUS_SRC_FORECAST,
    statusLower: vc.STATUS_SRC_HEALTH };
  assert.deepEqual(WALKS.map((w, code) => vc.walkOf(Object.assign({ order: code }, FULL))), WALKS);
  // Each but the automatic one is its stored order with the graph let in after two bands.
  vc.STACK_ORDERS.forEach((name, code) => {
    if (code) { assert.equal(WALKS[code], name.slice(0, 2) + 'G' + name.slice(2), name); }
  });
  // On any other watch the graph ends every order.
  WALKS.forEach((w, code) => {
    const walk = vc.walkOf(Object.assign({ order: code, tier: vc.TIER_COMPACT }, FULL, { round: undefined }));
    assert.equal(walk.charAt(4), 'G', String(code));
  });
});

test('the automatic order: the clock and its bar over the graph, the other bar and the top area under it', () => {
  const walk = (over) => vc.walkOf(Object.assign({ round: true, order: 0, top: vc.TOP_CAL, body: vc.BODY_FC,
    statusUpper: vc.STATUS_SRC_FORECAST, statusLower: vc.STATUS_SRC_NONE }, over));
  assert.equal(walk({}), 'CAGBT');
  // A lone bar stands under the clock whichever row it is stored in.
  assert.equal(walk({ statusUpper: vc.STATUS_SRC_NONE, statusLower: vc.STATUS_SRC_FORECAST }), 'CBGAT');
  // A radar or graph top without a body is the screen's graph.
  assert.equal(walk({ top: vc.TOP_RADAR, body: vc.BODY_NONE }), 'CATBG');
  assert.equal(walk({ top: vc.TOP_GRAPH, body: vc.BODY_NONE }), 'CATBG');
  assert.equal(walk({ top: vc.TOP_CAL, body: vc.BODY_NONE }), 'CAGBT', 'a calendar is no graph');
});

test('order 12 is a round watch\'s alone: any other reads its name as its own legacy order', () => {
  assert.equal(vc.orderCode(vc.ROUND_ORDER, true), 12);
  assert.equal(vc.orderCode(vc.ROUND_ORDER), 0);
  assert.equal(vc.orderName(12), vc.ROUND_ORDER);
  vc.STACK_ORDERS.forEach((name, code) => {
    assert.equal(vc.orderCode(name, true), code, name + ' on a round watch');
    assert.equal(vc.orderName(code), name);
  });
  const keys = { viewTop: 'cal', viewTopSize: '2', viewUpper: 'weather', viewLower: 'health', viewBody: 'forecast',
    viewOrder: vc.ROUND_ORDER };
  const own = view(keys), other = view(keys, EMERY);
  assert.equal(own.order, 12);
  assert.ok(!other.order, 'emery: the legacy order');
  assert.equal(vc.walkOf(own), 'TAGCB');
  // The view word carries it as it carries the others.
  assert.equal(vc.unpackSpec(vc.packSpec(own)).order, 12);
  assert.equal(vc.specToKeys([own]).viewOrder0, vc.ROUND_ORDER);
});

test('a round watch\'s views are marked for one, in the words every watch is sent', () => {
  ['compactCal', 'compactDense', 'fullCal', 'noCal'].forEach((layoutPreset) => {
    ['off', 'status', 'graph', 'countdown'].forEach((radarMode) => ['off', 'status', 'all'].forEach((healthMode) => {
      const S = { layoutPreset: layoutPreset, radarMode: radarMode, healthMode: healthMode, swapClockStatus: true };
      const at = [layoutPreset, radarMode, healthMode].join(' ');
      const own = vc.resolveViewCycle(S, ROUND), other = vc.resolveViewCycle(S, EMERY);
      assert.ok(own.every((v) => v.round === true), at);
      assert.ok(other.every((v) => !('round' in v)), at + ': emery');
      assert.deepEqual(own.map((v) => vc.packWire(v)), other.map((v) => vc.packWire(v)), at + ': one wire format');
      assert.deepEqual(vc.resolveViewCycle(S, EMERY), other, at + ': the shared specs stay unmarked');
      assert.ok(own.every((v) => vc.cloneSpec(v).round === true), at + ': a copy keeps it');
    }));
  });
});

// ── Daily summary ─────────────────────────────────────────────────────────────────────────────

test('Daily summary joins the graph right under it, and only below the clock', () => {
  const daily = (order, before, over) => {
    const v = view(Object.assign({ viewTop: 'none', viewUpper: 'weather', viewLower: 'off', viewBody: 'forecast',
      viewOrder: order, viewDaily: 'none' }, over));
    return vc.placeDaily(v, before);
  };
  // The automatic order's walk is C A G B T, so 3 is the slot before the graph.
  const over = daily('TACB', 3);
  assert.equal(vc.dailySeq(vc.walkOf(over), over.daily).split('').filter((c) => 'CAGD'.indexOf(c) >= 0).join(''), 'CADG');
  assert.equal(vc.dailyJoin(over), vc.DAILY_JOIN_OVER);
  assert.equal(over.order || 0, 0, 'its place leaves the order as it is');
  // Under the graph it stands apart, whatever the other watches do there.
  const under = daily('TACB', 4);
  assert.equal(vc.dailyJoin(under), vc.DAILY_JOIN_NONE);
  // Over the clock, where the circle is narrower than the graph.
  const top = daily('TACB', 1);
  assert.equal(vc.dailyJoin(top), vc.DAILY_JOIN_NONE);
  // Over the radar: only the forecast graph shares its days.
  const radar = daily('TACB', 3, { viewBody: 'radar' });
  assert.equal(vc.dailyJoin(radar), vc.DAILY_JOIN_NONE);
});

// ── The circle ────────────────────────────────────────────────────────────────────────────────

test('the circle leaves the middle rows the most columns, and as many to either end', () => {
  assert.equal(RS.inset(RS.D / 2), 1);
  for (let y = 0; y < RS.D / 2; y++) {
    assert.equal(RS.inset(y), RS.inset(RS.D - 1 - y), 'row ' + y);
    if (y) { assert.ok(RS.inset(y) <= RS.inset(y - 1), 'row ' + y + ' is no narrower'); }
    // The row's first whole column, by the circle's own equation.
    const off = 2 * y + 1 - RS.D, half = Math.sqrt(RS.D * RS.D - off * off) / 2;
    assert.equal(RS.inset(y), Math.ceil(RS.D / 2 - half), 'row ' + y);
  }
  assert.equal(RS.inset(-1), RS.D / 2, 'off the screen');
  assert.equal(RS.inset(RS.D), RS.D / 2);
  [116, 154, 192, 242].forEach((w) => {
    const y = RS.firstRow(w);
    assert.ok(RS.D - 2 * RS.inset(y) >= w - 2 && RS.D - 2 * RS.inset(y - 2) < w, w + ' columns from row ' + y);
  });
});

test('a round screen\'s fit: what its bands need of the rows the circle leaves them', () => {
  // The app's own layouts fit, and so does the fullest screen of each: a stack too tall says by how much.
  const fits = (keys) => vc.stackFits(view(keys), 'gabbro');
  const DEFAULT = { viewTop: 'cal', viewTopSize: '2', viewUpper: 'weather', viewLower: 'off', viewBody: 'forecast',
    viewOrder: 'TACB' };
  assert.equal(fits(DEFAULT).over, 0);
  assert.equal(fits(Object.assign({}, DEFAULT, { viewTopSize: '3', viewLower: 'health' })).over, 0);
  const tall = fits(Object.assign({}, DEFAULT, { viewTop: 'radar', viewTopSize: '4', viewLower: 'health',
    viewBodySize: '4' }));
  assert.ok(tall.over > 0 && !tall.fits, JSON.stringify(tall));
  // A filling graph keeps 2 rows for a pick, 3 for the page's own choices.
  const need = (full) => vc.stackNeed(view(DEFAULT), vc.FAMILY_ROUND, full).need;
  assert.equal(need(true) - need(false), RS.GRAPH.row);
  assert.equal(vc.familyOf('gabbro'), vc.FAMILY_ROUND);
  assert.equal(vc.familyOf('chalk'), 0, 'a watch the app is not built for reads as a 144 px one');
});

// ── The screens as lists ──────────────────────────────────────────────────────────────────────

const DEFAULT_LIST = 'strip clock fcbar fc cal';

test('a new install\'s screen, and what each block added to it goes next to', () => {
  const S = { layoutPreset: 'compactCal', swapClockStatus: true, healthMode: 'off', radarMode: 'countdown' };
  const list = M.screensOf(S, ROUND)[0];
  assert.equal(kinds(list), DEFAULT_LIST);
  assert.equal(list.round, true);
  assert.deepEqual(Object.keys(list), Object.keys(M.copy(list)), 'the mark is no entry of the list');
  assert.equal(JSON.stringify(list).indexOf('round'), -1);
  const added = (k) => { assert.ok(M.addable(list, ROUND, S).includes(k), k); return kinds(M.add(list, k)); };
  assert.equal(added('healthbar'), 'strip clock fcbar fc healthbar cal', 'a second bar under the graph');
  assert.equal(added('daily'), 'strip clock fcbar fc daily cal', 'its days under the graph');
  assert.ok(!M.addable(list, ROUND, S).includes('radar'), 'a second graph has no room beside a calendar');
  // From the clock alone, in the order the chips list them.
  const built = ['fc', 'fcbar', 'cal'].reduce((l, k) => M.add(l, k), round([b('strip'), b('clock')]));
  assert.equal(kinds(built), DEFAULT_LIST);
  // A second graph under the first; the clock goes on top.
  const graphs = M.add(round([b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]), 'radar');
  assert.equal(kinds(graphs), 'strip clock fcbar fc radar');
  assert.equal(graphs[4].size, '3', 'the first one keeps the fill');
  assert.equal(kinds(M.add(round([b('strip'), b('fcbar'), b('fc', { size: 'fill' })]), 'clock')), 'strip clock fcbar fc');
});

test('the graph stays in the middle: at most 2 rows to either side, the Watch bar and Daily summary aside', () => {
  const why = (...ks) => M.problem(round(ks.map((k) => k === 'cal' ? b(k, { rows: '2' })
    : ['fc', 'radar', 'health'].includes(k) ? b(k, { size: '3' }) : k === 'daily' ? b(k, { days: '5', icons: true, wd: true }) : b(k))));
  assert.ok(!why('strip', 'clock', 'fcbar', 'fc', 'healthbar', 'cal'));
  assert.ok(!why('strip', 'cal', 'fcbar', 'fc', 'clock', 'healthbar'), 'any order');
  assert.ok(!why('strip', 'clock', 'fcbar', 'daily', 'fc', 'healthbar', 'cal'), 'Daily summary counts for no row');
  assert.equal(why('strip', 'clock', 'fcbar', 'healthbar', 'fc', 'cal'), M.GRAPH_MIDDLE, '3 rows above');
  assert.equal(why('strip', 'clock', 'fc', 'fcbar', 'healthbar', 'cal'), M.GRAPH_MIDDLE, '3 rows below');
  assert.ok(!why('strip', 'clock', 'fcbar', 'healthbar', 'fc'), 'a lone graph without a calendar stands anywhere');
  assert.ok(!why('strip', 'clock', 'fcbar', 'fc', 'radar'));
  assert.equal(M.bottom(round([b('clock'), b('radar', { size: '3' }), b('fc', { size: 'fill' })])).k, 'fc',
    'of two middle graphs the forecast is the body');
  // The other watches' rules stay theirs.
  assert.equal(M.problem([b('strip'), b('clock'), b('fc', { size: 'fill' }), b('cal', { rows: '2' })]), M.CAL_GRAPH_BOTTOM);
});

test('every change of a round screen keeps it one', () => {
  const list = round([b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill' }), b('cal', { rows: '2' })]);
  assert.equal(M.copy(list).round, true);
  assert.equal(M.add(list, 'healthbar').round, true);
  assert.equal(M.remove(list, 2).round, true);
  assert.equal(M.setOption(list, 4, 'rows', '3').round, true);
  const moved = M.move(list, 1, 4);   // the clock under the graph
  assert.equal(moved.round, true);
  assert.equal(M.copy([b('strip'), b('clock')]).round, undefined, 'and no other watch\'s');
});

test('every round screen that keeps the rules is stored and read back as it is', () => {
  const block = (k) => k === 'cal' ? b(k, { rows: '2' }) : ['fc', 'radar', 'health'].includes(k) ? b(k, { size: '3' })
    : k === 'daily' ? b(k, { days: '5', icons: true, wd: true, bold: false, stack: false }) : b(k);
  const all = ['cal', 'clock', 'fcbar', 'healthbar', 'fc', 'radar', 'daily'];
  const perms = (a) => a.length < 2 ? [a] : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map((p) => [x].concat(p)));
  const orders = {}, wrong = [];
  let kept = 0;
  for (let m = 1; m < 1 << all.length; m++) {
    const set = all.filter((k, i) => m >> i & 1);
    if ((set.includes('fc') && set.includes('radar') && set.includes('cal')) || kinds(set.map((k) => b(k))) === 'daily') { continue; }
    perms(set).forEach((p) => {
      const list = round([b('strip')].concat(p.map(block)));
      if (M.problem(list)) { return; }
      kept++;
      const r = stored(list);
      const slot = M.idxOf(list, 'clock') >= 0 ? 0 : 1;
      orders[r.keys['viewOrder' + slot]] = true;
      if (JSON.stringify(r.back) !== JSON.stringify(list) || !r.back.round) { wrong.push(kinds(list) + ' → ' + kinds(r.back)); }
    });
  }
  assert.deepEqual(wrong.slice(0, 5), []);
  assert.ok(kept > 2000, kept + ' screens');
  // Between them they need every order there is, the round watch's own too.
  assert.deepEqual(Object.keys(orders).sort(), vc.STACK_ORDERS.concat(vc.ROUND_ORDER).sort());
});

test('a lone bar sits in the row its order draws on its side of the graph', () => {
  const over = stored(round([b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill' }), b('cal', { rows: '2' })])).keys;
  assert.deepEqual([over.viewUpper0, over.viewLower0, over.viewOrder0], ['weather', 'off', 'TACB'], 'the automatic order');
  const under = stored(round([b('strip'), b('cal', { rows: '2' }), b('clock'), b('fc', { size: 'fill' }), b('fcbar')])).keys;
  const row = under.viewUpper0 === 'weather' ? 'A' : 'B';
  assert.equal([under.viewUpper0, under.viewLower0].filter((v) => v === 'weather').length, 1);
  const walk = vc.walkOf(view({ viewTop: 'cal', viewTopSize: '2', viewUpper: under.viewUpper0, viewLower: under.viewLower0,
    viewBody: 'forecast', viewOrder: under.viewOrder0 }));
  assert.ok(walk.indexOf(row) > walk.indexOf('G'), walk);
});
