'use strict';
// test/page/layout/config-screen-presets.test.js — screens called by their places, an order and
// presets (3.0): what a screen is called (screens.js nameOf: its place, Default, Flick 1 or Flick 2;
// no screen has a name of its own), a move to another place (screens-page.js moveScreen: the top
// screen is the Default, which always shows the clock), the presets Add screen offers
// (screen-presets.js) with the template's graph each draws on a Pebble Time 2 (graph-styles-page.js
// templateGraph, graph-styles.js TEMPLATE GRAPHS) and why one is greyed out, then the REAL
// generated page (test/helpers/page-harness.js): the Screens card's ≡, the Add a screen sheet
// and the editor's title.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const SP = require('../../../src/pkjs/page/layout/screens-page.js');
const GSP = require('../../../src/pkjs/page/forecast-graphs/graph-styles-page.js');
const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const P = require('../../../src/pkjs/page/layout/screen-presets.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const WS = require('../../../src/pkjs/page/settings/wizard/wizard-screens.js');
const WF = require('../../../src/pkjs/page/settings/wizard/wizard-forecast.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');

const PC = global.PConf;
const BASALT = platform.computeEnv({ platform: 'basalt' });
const EMERY = platform.computeEnv({ platform: 'emery' });
const APLITE = platform.computeEnv({ platform: 'aplite' });
const DIORITE = platform.computeEnv({ platform: 'diorite' });
const FLINT = platform.computeEnv({ platform: 'flint' });
const CHALK = platform.computeEnv({ platform: 'chalk' });
const GABBRO = platform.computeEnv({ platform: 'gabbro' });
// Every rectangular watch with screens but the Pebble Time 2: one graph, on every screen. (The
// Pebble Round 2 has its graphs, on a round screen: its cards have a test of their own.)
const ONE_GRAPH = [BASALT, CHALK, DIORITE, FLINT];
const AXIS = require('../../../src/pkjs/forecast-graphs/domain/forecast-axis.js');
const PW = require('../../../src/pkjs/page/layout/preview-watch.js');
const LEGEND = require('../../../src/pkjs/page/layout/screen-legend.js');
const DSL = require('../../../src/pkjs/layout/domain/daily-summary-look.js');
const b = (k, o) => Object.assign({ k }, o || {});
const GD = require('../../../src/pkjs/forecast-graphs/domain/graph-display.js');
// A 5-day card's display on its screen (screen-presets.js writeDisplay): Grid lines on, their values
// both sides, High and low off, the template's shading.
const SHOWN_5 = { dayNightShading: true, [AXIS.KEYS.numbers]: 'off', [AXIS.KEYS.gridLines]: true, [AXIS.KEYS.gridValues]: 'both' };
// An upgraded install's three screens (compactCal, health all, radar graph): Default, the
// Health screen, the Rain radar screen.
const THREE = { provider: 'dwd', radarMode: 'graph', healthMode: 'all' };
const HEALTH = [b('strip'), b('clock'), b('healthbar'), b('health', { size: 'fill' })];
const RADAR = [b('strip'), b('clock'), b('radarbar'), b('radar', { size: 'fill' })];

/**
 * A new install's settings on a watch: the schema's defaults, hydrated as the page does.
 * @param {Object} env Platform env.
 * @param {Object} [over] Keys to set.
 * @returns {Object}
 */
function fresh(env, over) {
  return Object.assign(PC.engine.hydrate(schema, {}, env), { provider: 'dwd' }, over || {});
}

/**
 * A custom layout of the given screens, on a new install's defaults.
 * @param {Object} env Platform env.
 * @param {Array<Array<Object>>} lists The screens, the Default first.
 * @param {Object} [over] Keys to set.
 * @returns {Object}
 */
function withScreens(env, lists, over) {
  const S = fresh(env, over);
  SP.ensureCustom(S, env);
  lists.forEach((l, i) => Object.assign(S, M.compileKeys(l, i)));
  S.viewCount = String(lists.length);
  SP.applyModes(S, env);
  return S;
}

/**
 * A screen with its forecast graph at a Forecast length of its own (docs/adr/0016): a forecast
 * graph newly put on a screen comes at 24 hours (screens.js NEW_LENGTH).
 * @param {Array<Object>} list A screen.
 * @param {string} [len] Its length; 24 hours without.
 * @returns {Array<Object>} a copy
 */
function atLen(list, len) {
  return list.map((x) => (x.k === 'fc' ? Object.assign({}, x, { len: len || M.NEW_LENGTH }) : x));
}

/**
 * The CLAY_VIEW words a settings blob compiles to.
 * @param {Object} S Settings.
 * @param {Object} env Platform env.
 * @returns {number[]}
 */
function words(S, env) {
  return VC.resolveViewCycle(S, env).map((v) => VC.packWire(v || null));
}

/**
 * Every screen's name.
 * @param {Object} S Settings.
 * @param {Object} env Platform env.
 * @returns {string[]}
 */
function names(S, env) {
  return M.screensOf(S, env).map((l, i) => M.nameOf(i));
}

// --- names -----------------------------------------------------------------------------

test('a screen is called by its place: Default, Flick 1, Flick 2 (the owner, 12 Dec); a bar\'s or a graph\'s name keeps 24 '
  + 'characters at most', () => {
  assert.deepEqual([0, 1, 2].map(M.nameOf), ['Default', 'Flick 1', 'Flick 2']);
  assert.equal(M.cleanName('x'.repeat(30)).length, M.NAME_MAX);
  assert.equal(M.NAME_MAX, 24);
});

// --- moving a screen -------------------------------------------------------------------

test('a move: the screens in between shift a place, their keys and graphs along; each is called by its new place', () => {
  const S = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0], HEALTH, RADAR]);
  const w = words(S, EMERY);
  assert.equal(SP.moveScreen(S, 2, 0, EMERY), '');
  assert.deepEqual(words(S, EMERY), [w[2], w[0], w[1]], 'each screen draws what it drew, in its new place');
  assert.deepEqual(names(S, EMERY), ['Default', 'Flick 1', 'Flick 2'], 'the top one is the Default');
  assert.equal(S.viewClockOff1, false, 'the old Default keeps the clock it had');
  assert.equal(S.viewClockOff0, undefined, 'the top screen has no Clock off');
  assert.equal(SP.moveScreen(S, 0, 2, EMERY), '');
  assert.deepEqual(words(S, EMERY), [w[0], w[1], w[2]], 'and back');
  assert.deepEqual([S.radarMode, S.healthMode], ['graph', 'all'], 'the modes follow the screens');
});

test('a forecast screen moves with its graph', () => {
  const S = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0], [b('strip'), b('clock'),
    b('fc', { size: 'fill', style: '2' })]], { graphStyles: JSON.stringify({ names: ['', '', ''],
    styles: [null, { forecastHours: '24' }, null] }) });
  assert.equal(SP.moveScreen(S, 1, 0, EMERY), '');
  assert.equal(S.viewStyle0, '2', 'the screen at the top draws the second graph');
  assert.equal(S.viewStyle1, '1');
});

test('a screen moved to the top gets the clock; one with no room for it stays, and says why', () => {
  const noClock = [b('strip'), b('healthbar'), b('health', { size: 'fill' })];
  const S = withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], noClock]);
  assert.equal(S.viewClockOff1, true, 'premise: the flick screen has no clock');
  assert.equal(SP.moveScreen(S, 1, 0, BASALT), '');
  assert.deepEqual(M.screensOf(S, BASALT)[0], [b('strip'), b('clock'), b('healthbar'), b('health', { size: 'fill' })]);
  // A 3-row calendar, two bars and a graph: a flick screen without the clock fits, the
  // Default with it does not.
  const tall = [b('strip'), b('cal', { rows: '3' }), b('fcbar'), b('radarbar'), b('fc', { size: 'fill' })];
  assert.ok(M.fits(tall, 1, 'basalt') && !M.fits(M.add(tall, 'clock'), 0, 'basalt'), 'premise');
  const T = withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], tall]);
  const kept = JSON.stringify(T);
  assert.equal(SP.moveScreen(T, 1, 0, BASALT), 'Flick 1' + SP.NO_ROOM_FOR_CLOCK, 'by its place');
  assert.equal(JSON.stringify(T), kept, 'nothing moved');
  // On the Pebble Time 2 the clock's room keeps the forecast graph its full 3 rows, as it always
  // has: a 3-row calendar, two bars and a filling graph take the clock only with the graph 2 rows
  // tall, a size the page never gives it by itself (docs/adr/0015, its 2026-12-12 amendment).
  const cal3 = [b('strip'), b('cal', { rows: '3' }), b('fcbar'), b('radarbar'), b('fc', { size: 'fill' })];
  assert.ok(M.fits(cal3, 1, 'emery') && M.fits(M.add(cal3, 'clock'), 0, 'emery')
    && !M.fits(M.add(cal3, 'clock'), 0, 'emery', null, true), 'premise');
  const E = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0], cal3]);
  const keptE = JSON.stringify(E);
  assert.equal(SP.moveScreen(E, 1, 0, EMERY), 'Flick 1' + SP.NO_ROOM_FOR_CLOCK);
  assert.equal(JSON.stringify(E), keptE, 'nothing moved');
});

test('a move with nowhere to go changes nothing', () => {
  const S = withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], HEALTH]);
  const kept = JSON.stringify(S);
  [[1, 1], [0, 2], [-1, 0], [2, 0]].forEach(([from, to]) => assert.equal(SP.moveScreen(S, from, to, BASALT), ''));
  assert.equal(JSON.stringify(S), kept);
});

test('Daily summary\'s values move with their screen: its days, Weather icons, Weekdays, Bold values and Stack high '
  + 'and low', () => {
  const KEYS = ['viewDaily', 'viewDailyDays', 'viewDailyIcons', 'viewDailyWeekdays', 'viewDailyBold', 'viewDailyStack'];
  const daily = (S, i) => KEYS.map((k) => S[k + i]);
  const stacked = [b('strip'), b('clock'), b('daily', { days: '3', icons: true, wd: false, bold: true, stack: true }),
    b('fc', { size: 'fill' })];
  const S = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0], HEALTH, stacked]);
  const own = daily(S, 2), passed = daily(S, 1);
  assert.deepEqual(own.slice(1), ['3', true, false, true, true], 'premise: the third screen\'s own values');
  assert.notEqual(passed[5], true, 'premise: the second screen\'s not stacked');
  assert.equal(SP.moveScreen(S, 2, 1, EMERY), '');
  assert.deepEqual(daily(S, 1), own, 'a place up, its values with it');
  assert.deepEqual(daily(S, 2), passed, 'and the screen it passed a place down, with its own');
  assert.equal(SP.moveScreen(S, 1, 2, EMERY), '');
  assert.equal(SP.deleteScreen(S, 1, EMERY), true);
  assert.deepEqual(daily(S, 1), own, 'the screen before it deleted: up a place');
});

test('a delete and an insert: each screen is called by its new place', () => {
  const S = withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], HEALTH, RADAR]);
  assert.equal(SP.deleteScreen(S, 1, BASALT), true);
  assert.deepEqual(M.screensOf(S, BASALT)[1], RADAR, 'the Rain radar screen up a place');
  assert.deepEqual(names(S, BASALT), ['Default', 'Flick 1'], 'and called Flick 1 there');
  assert.equal(SP.insertScreen(S, 1, M.copy(HEALTH), BASALT), true);
  assert.deepEqual(names(S, BASALT), ['Default', 'Flick 1', 'Flick 2']);
  assert.deepEqual(M.screensOf(S, BASALT).slice(1), [HEALTH, RADAR]);
});

// --- the screens Add a screen offers -----------------------------------------------------

const CAL = { none: '', compact: '2', full: '3', dense: P.DENSE };

// The templates a screen's forecast graph can draw, in the roll's order (the Graphs tab's New
// graph sheet's: the owner's, 2026-11-09, more of them, to show what the graph can draw;
// 2026-11-10, from the common ways to show the weather, and better too many than too few).
// Days, the days graph's (ADR 0014), only where the watch draws one: emery.
const TEMPLATE_IDS = ['classic', 'clean', 'stripes', 'simple', 'rain', 'sky', 'clouds', 'outdoor', 'sun', 'comfort', 'wind',
  'storm', 'pressure', 'meteogram', 'days'];
const KIND_IDS = ['blank', 'forecast', 'dayTop', 'dayTopNoStrip', 'days3Under', 'days3UnderStripes', 'days3UnderStripesBottom',
  'days3UnderNoWeekdays', 'days3UnderNoBold', 'days3Top', 'days3Cal', 'days5Over', 'days5OverStripes', 'days5OverStripesBottom',
  'days5OverRain', 'days5OverNoWeekdays', 'days5OverStacked', 'days5OverHealthBar', 'days5OverHealthBarIcons', 'days5Top',
  'days5Cal', 'radar', 'radarfc', 'radarUnder', 'radarfcBar', 'health', 'healthfc', 'healthUnder', 'healthBarUnder'];
// A round watch's own kinds, a second graph under the forecast (docs/adr/0019): no other watch is
// offered them.
const ROUND_IDS = ['days3Over', 'days3OverStripes', 'days3OverStripesBottom', 'days3OverNoWeekdays', 'days3OverNoBold',
  'fcradar', 'fchealth'];
/** @param {Array<Object>} kinds Kinds. @returns {Array<Object>} Those but a round watch's own. */
const notRound = (kinds) => kinds.filter((k) => ROUND_IDS.indexOf(k.id) === -1);
// The kinds without a graph of their own (screen-presets.js CARD GRAPHS): every watch's with the
// rain radar and health.
const ROLL_IDS = ['blank', 'forecast', 'radar', 'radarfc', 'radarUnder', 'radarfcBar', 'health', 'healthfc', 'healthUnder',
  'healthBarUnder'];
// The Pebble Time 2's cards, in Add a screen's order: kind:calendar. In each group the compact
// calendar first, then Daily summary beside the graph and above the clock, then the full calendar,
// Dense and No calendar (the owner's, 11 Dec: "no calendar options should come last... first
// compact and then daily summary in the columns layouts"); Rain radar and Health in the owner's
// order (RADAR_ROW, HEALTH_ROW).
const EMERY_CARDS = ['blank:', 'forecast:2', 'dayTop:', 'dayTopNoStrip:', 'forecast:3', 'forecast:dense', 'forecast:',
  'days3Cal:2', 'days3Under:', 'days3UnderStripes:', 'days3UnderStripesBottom:', 'days3UnderNoWeekdays:', 'days3UnderNoBold:',
  'days3Top:', 'days3Cal:3', 'days5Cal:2', 'days5Over:', 'days5OverStripes:', 'days5OverStripesBottom:', 'days5OverRain:',
  'days5OverNoWeekdays:', 'days5OverStacked:', 'days5OverHealthBar:', 'days5OverHealthBarIcons:', 'days5Top:', 'days5Cal:3',
  'radar:2', 'radar:', 'radarfc:', 'radarUnder:', 'radarfcBar:', 'health:2', 'health:', 'healthfc:', 'healthUnder:',
  'healthBarUnder:'];
// Every other watch's with screens.
const ONE_GRAPH_CARDS = ['blank:', 'forecast:2', 'forecast:3', 'forecast:dense', 'forecast:', 'radar:2', 'radar:', 'radarfc:',
  'radarUnder:', 'radarfcBar:', 'health:2', 'health:', 'healthfc:', 'healthUnder:', 'healthBarUnder:'];
// The Health row (the owner's, 11 Dec: "the layout for health should show first: a compact calender
// layout, where instead of the forecast graph the health graph is shown.. then the no calender view
// with health, then health graph above the clock WITHOUT watch bar and the forecast graph below the
// clock"), then the health graph under the clock; after them the app's presets' health graph over its
// Health bar (screen-presets.js THE APP'S PRESETS' SCREENS).
const HEALTH_ROW = ['health:2', 'health:', 'healthfc:', 'healthUnder:', 'healthBarUnder:'];
// The Rain radar row as the Health one (the owner's, 11 Dec: "i want a compact calendar rain radar
// version similar to the health and calendar as well"); after it the app's presets' radar above the
// clock under its bar (screen-presets.js THE APP'S PRESETS' SCREENS).
const RADAR_ROW = ['radar:2', 'radar:', 'radarfc:', 'radarUnder:', 'radarfcBar:'];
// A first graph that draws four series already, for the five-metric limit.
const BUSY = { secondaryLine: 'precip_prob', secondaryLineStyle: 'line', thirdLine: 'wind', fourthLine: 'uv', fifthLine: 'gust' };

test('the kinds: Blank, then a group for each graph; each watch the ones it can draw', () => {
  assert.deepEqual(notRound(P.KINDS).map((k) => k.id), KIND_IDS);
  assert.deepEqual(P.KINDS.filter((k) => k.needs.indexOf('round') !== -1).map((k) => k.id), ROUND_IDS);
  // The headings (the owner's, 11 Dec: show the combinations, "the mix between different daily
  // summary or the different calender sizes and the different graph sizes"; Blank still the
  // first, under none).
  assert.deepEqual(P.GROUPS.map((g) => [g.name, notRound(P.KINDS).filter((k) => k.group === g.id).map((k) => k.id)]), [
    ['', ['blank']],
    ['24-hour forecast', ['forecast', 'dayTop', 'dayTopNoStrip']],
    ['3-day forecast', ['days3Under', 'days3UnderStripes', 'days3UnderStripesBottom', 'days3UnderNoWeekdays',
      'days3UnderNoBold', 'days3Top', 'days3Cal']],
    ['5-day forecast', ['days5Over', 'days5OverStripes', 'days5OverStripesBottom', 'days5OverRain', 'days5OverNoWeekdays',
      'days5OverStacked', 'days5OverHealthBar', 'days5OverHealthBarIcons', 'days5Top', 'days5Cal']],
    ['Rain radar', ['radar', 'radarfc', 'radarUnder', 'radarfcBar']],
    ['Health', ['health', 'healthfc', 'healthUnder', 'healthBarUnder']]]);
  assert.deepEqual(P.offered(EMERY).map((k) => k.id), KIND_IDS, 'the Pebble Time 2: every one');
  ONE_GRAPH.forEach((env) => assert.deepEqual(P.offered(env).map((k) => k.id), ROLL_IDS,
    env.platform + ': none with a graph of its own, which needs graph styles'));
  assert.deepEqual(P.offered(APLITE).map((k) => k.id), ['blank', 'forecast'], 'no health, no radar');
  assert.equal(SP.hasScreens(APLITE), false, 'and aplite has no screens to add them to');
  assert.deepEqual(P.offered(Object.assign({}, EMERY, { radar: false })).map((k) => k.id),
    KIND_IDS.filter((id) => !/^radar/.test(id)), 'no rain radar: no Rain radar group');
  assert.deepEqual(P.offered(Object.assign({}, EMERY, { health: false })).map((k) => k.id),
    KIND_IDS.filter((id) => !/^health|HealthBar/.test(id)), 'no health: no Health group, nor the 5-day ones with the Health bar');
  assert.deepEqual(P.offered(Object.assign({}, EMERY, { forecastSpan: false })).map((k) => k.id),
    ['blank', 'forecast', 'dayTop', 'dayTopNoStrip'].concat(ROLL_IDS.slice(2)),
    'no Forecast length: no days, Daily summary over 24 hours still');
  assert.deepEqual(P.offered(null).map((k) => k.id), ROLL_IDS,
    'an unknown watch is capable, but of no graph of its own: it may draw no Daily summary (fail closed)');
  assert.deepEqual(P.CALENDARS, [['None', ''], ['Compact', '2'], ['Full', '3'], ['Dense', 'dense']]);
  // No calendar on Blank, nor on a screen of two graphs or with Daily summary, nor with the graph over
  // its bar: the upper graph, Daily summary above the clock and the graph over its bar sit in its
  // seat, the others take its room.
  assert.deepEqual(notRound(P.KINDS).filter((k) => !P.calendars(k).length).map((k) => k.id), ['blank', 'dayTop', 'dayTopNoStrip',
    'days3Under', 'days3UnderStripes', 'days3UnderStripesBottom', 'days3UnderNoWeekdays', 'days3UnderNoBold', 'days3Top',
    'days5Over', 'days5OverStripes', 'days5OverStripesBottom', 'days5OverRain', 'days5OverNoWeekdays', 'days5OverStacked',
    'days5OverHealthBar', 'days5OverHealthBarIcons', 'days5Top', 'radarfc', 'radarUnder', 'radarfcBar', 'healthfc', 'healthUnder',
    'healthBarUnder']);
  assert.deepEqual(P.calendars(P.byId('days3Cal'), EMERY), [['Compact', '2'], ['Full', '3']], 'a days graph: two calendars');
  assert.deepEqual(P.calendars(P.byId('days5Cal'), EMERY), [['Compact', '2'], ['Full', '3']]);
  // Dense (the owner's ask, 2026-11-10: more status bars at once) needs the rain radar for its bar.
  assert.deepEqual(P.calendars(P.byId('forecast'), { radar: false }), P.CALENDARS.slice(0, 3), 'no radar: no Dense');
  // The screens that turn the radar on, whatever calendar is asked (or none): the Rain radar's, its graph among their
  // rows; on Dense every kind that can have it too, for its bar.
  [undefined].concat(Object.values(CAL)).forEach((cal) => {
    assert.deepEqual(notRound(P.KINDS).filter((k) => P.showsRadar(k, cal)).map((k) => k.id), cal === P.DENSE
      ? ['forecast', 'radar', 'radarfc', 'radarUnder', 'radarfcBar', 'health'] : ['radar', 'radarfc', 'radarUnder', 'radarfcBar'],
    'calendar ' + cal);
  });
  assert.equal(P.byId('nope'), null);
  assert.equal(P.byId('clean'), null, 'a template is a graph, not a screen');
  // Add a screen's cards: Blank, the forecast screen on Compact, Full, Dense and None, Daily summary
  // above the clock after Compact; the 3-day and 5-day screens on the compact calendar, with Daily
  // summary in each place, on the full calendar; the radar and the health graph alone on the compact
  // calendar and on none; the others once (the radar's and Health's calendar picked after their
  // cards). The owner's, 11 Dec: "no calendar options should come last... first compact and then
  // daily summary in the columns layouts".
  const ids = (env) => P.cards(env).map((c) => c.kind.id + ':' + c.cal);
  assert.deepEqual(ids(EMERY), EMERY_CARDS);
  ONE_GRAPH.forEach((env) => assert.deepEqual(ids(env), ONE_GRAPH_CARDS, env.platform));
  assert.deepEqual(ids(Object.assign({}, BASALT, { radar: false })), ['blank:', 'forecast:2', 'forecast:3', 'forecast:']
    .concat(HEALTH_ROW), 'no radar: no Dense, no Rain radar group');
  assert.deepEqual(ids(null), ONE_GRAPH_CARDS, 'an unknown watch: the same order');
  assert.deepEqual(P.cards(EMERY).map((c) => P.cardName(c.kind, c.cal)), ['Blank', 'Compact calendar',
    'Daily summary above the clock', 'Daily summary above the clock', 'Full calendar', 'Dense', 'No calendar', 'Compact calendar',
    'Daily summary under the graph', 'Daily summary under the graph', 'Daily summary under the graph',
    'Daily summary under the graph', 'Daily summary under the graph', 'Daily summary above the clock', 'Full calendar',
    'Compact calendar', 'Daily summary over the graph', 'Daily summary over the graph', 'Daily summary over the graph',
    'Daily summary over the graph', 'Daily summary over the graph', 'Daily summary over the graph',
    'Daily summary over the graph', 'Daily summary over the graph', 'Daily summary above the clock', 'Full calendar',
    'Compact calendar', 'No calendar', 'Rain radar above the clock', 'Rain radar under the clock',
    'Rain radar and its bar above the clock', 'Compact calendar', 'No calendar', 'Health graph above the clock',
    'Health graph under the clock', 'Health bar under the graph'],
  'a layout by its calendar, sentence case');
  // Under a card with a graph of its own, its template's name, then what sets it apart from the card
  // of that template beside it: the same layout many times tells its cards apart.
  assert.deepEqual(P.cards(EMERY).map((c) => P.cardSub(c.kind)), ['', '', 'Clean', 'Clean, bold values, no Watch bar', '', '',
    '', 'Clean', 'Clean', 'Stripes', 'Stripes, bars from the bottom', 'Clean, no weekdays', 'Clean, no bold values', 'Clean',
    'Clean', 'Clean', 'Clean', 'Stripes, no weekdays', 'Stripes, bars from the bottom', 'Stripes without clouds',
    'Clean, no weekdays', 'Clean, no icons, stacked bold values', 'Clean, Health bar at the top',
    'Clean, Health bar at the top, weather icons', 'Clean', 'Clean', '', '', '', '', '', '', '', '', '', '']);
  assert.equal(P.cardName(P.byId('health'), '3'), 'Full calendar', 'the health graph alone by its calendar, as it is picked');
  assert.equal(P.cardName(P.byId('radar'), '3'), 'Full calendar', 'and the radar alone');
  assert.equal(P.cardName(P.byId('radarfc'), '3'), 'Rain radar above the clock', 'the others by their own, whatever calendar');
  assert.equal(P.cardSaid(P.byId('forecast'), P.DENSE), 'compact calendar and radar bar', 'Dense\'s calendar said in full');
  assert.deepEqual(['', '2', '3'].map((cal) => P.cardSaid(P.byId('forecast'), cal)), ['', '', ''], 'the others\' names say it');
  assert.equal(P.cardSaid(P.byId('health'), P.DENSE), '', 'a kind whose calendar is picked after its card');
  // A card picks its forecast graph next where it has one and brings none of its own.
  assert.deepEqual(notRound(P.KINDS).filter((k) => P.rolls(k)).map((k) => k.id), ['forecast', 'radarfc', 'radarUnder', 'radarfcBar',
    'healthfc', 'healthUnder']);
  // The templates a forecast graph can draw: the Graphs tab's, in its order, where the watch has
  // graph styles (wizard-forecast.js LOOKS, their one definition).
  assert.deepEqual(P.templates(EMERY).map((look) => look.id), TEMPLATE_IDS);
  assert.deepEqual(TEMPLATE_IDS, WF.LOOKS.map((look) => look.id));
  assert.deepEqual(P.templates(BASALT), [], 'a watch with one graph keeps it on every screen');
  assert.deepEqual(P.templates(null).map((look) => look.id), TEMPLATE_IDS.filter((id) => id !== 'days'),
    'an unknown watch has graph styles, not the days graph that Forecast length offers on emery alone');
  assert.equal(P.template('days', EMERY).label, 'Days');
  assert.equal(P.template('days', null), null);
  assert.equal(P.template('clean', EMERY).label, 'Clean');
  assert.equal(P.template('clean', BASALT), null);
  assert.equal(P.template('nope', EMERY), null);
});

test('the Health row in the owner\'s order: on the compact calendar, on none, above the clock without the Watch bar, under it', () => {
  // HEALTH_ROW: the owner's, 11 Dec.
  const row = (env) => P.cards(env).filter((c) => c.kind.group === 'health').map((c) => c.kind.id + ':' + c.cal);
  [EMERY, null].concat(ONE_GRAPH).forEach((env) => assert.deepEqual(row(env), HEALTH_ROW, env ? env.platform : 'unknown'));
  assert.deepEqual(row(Object.assign({}, EMERY, { health: false })), [], 'no health: no Health row');
  const choices = SP.addChoices(fresh(BASALT), BASALT).filter((c) => c.kind.group === 'health');
  // The health graph where the forecast graph would be, on the compact calendar, then on none; each
  // card named after its calendar under the Health heading, as the forecast's layouts are.
  assert.deepEqual(choices.map((c) => [P.cardName(c.kind, c.cal), c.list]), [
    ['Compact calendar', [b('strip'), b('cal', { rows: '2' }), b('clock'), b('healthbar'),
      b('health', { size: 'fill' })]],
    ['No calendar', HEALTH],
    ['Health graph above the clock', atLen([b('health', { size: '3' }), b('healthbar'), b('clock'), b('fcbar'),
      b('fc', { size: 'fill' })])],
    ['Health graph under the clock', atLen([b('strip'), b('clock'), b('fcbar'), b('health', { size: '2' }),
      b('fc', { size: 'fill' })])],
    // The app's presets' (screen-presets.js THE APP'S PRESETS' SCREENS): the health graph over its bar,
    // in the calendar's seat, so it has no Calendar to pick.
    ['Health bar under the graph', [b('strip'), b('clock'), b('health', { size: 'fill' }), b('healthbar')]]]);
  assert.deepEqual(P.calendars(P.byId('healthBarUnder'), BASALT), [], 'no calendar');
  // Added, the screen above the clock tells the watch it has no Watch bar.
  const S = fresh(BASALT);
  assert.equal(SP.addChosen(S, BASALT, 'healthfc'), 1);
  assert.equal(S.viewStripOff1, true);
  assert.deepEqual(M.screensOf(S, BASALT)[1].map((x) => x.k), ['health', 'healthbar', 'clock', 'fcbar', 'fc']);
  assert.equal(S.viewStripOff0, false, 'the Default keeps its');
  // A Health card picked keeps the Calendar choice, from its card's calendar.
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  const sheet = sheetCards(ed.querySelector('[data-se-body]').innerHTML);
  assert.deepEqual(sheet.filter((c) => /^health/.test(c[0])).map((c) => c[0] + ':' + c[1]), HEALTH_ROW, 'the sheet\'s Health row');
  page.tapEditor({ se: 'pick', id: 'health', cal: '2' });
  assert.deepEqual(segments(part(ed, 'foot'), 'acal').map((x) => [x[0], x[2]]), [['None', false], ['Compact', true],
    ['Full', false], ['Dense', false]]);
  assert.ok(ed.querySelector('[data-se-head]').innerHTML.indexOf('id="seTitle">Compact calendar</span>') !== -1);
  page.tapEditor({ se: 'addnow' });
  assert.deepEqual(M.screensOf(page.S, EMERY)[1], [b('strip'), b('cal', { rows: '2' }), b('clock'), b('healthbar'),
    b('health', { size: 'fill' })]);
  assert.ok(ed.querySelector('[data-se-head]').innerHTML.indexOf('id="seTitle">Flick 1</span>') !== -1,
    'its editor, called by its place');
});

test('a screen\'s rows: the Watch bar, its calendar, the clock, its bar and its graph; each fits everywhere', () => {
  assert.deepEqual(P.listOf('fc', CAL.full), [b('strip'), b('cal', { rows: '3' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })],
    'Classic\'s screen as it was');
  assert.deepEqual(P.listOf('health', CAL.none), HEALTH, 'the Health screen as it was');
  assert.deepEqual(P.listOf('radar', CAL.none), RADAR, 'setup\'s Rain radar screen as it was');
  assert.deepEqual(P.listOf('health', CAL.compact), [b('strip'), b('cal', { rows: '2' }), b('clock'), b('healthbar'),
    b('health', { size: 'fill' })], 'Health + calendar as it was');
  // A kind's own rows (screen-presets.js A SCREEN'S ROWS): its screen whatever calendar is asked, as they leave no
  // seat for one.
  const own = (id, list) => Object.values(CAL).forEach((cal) => {
    assert.deepEqual(P.screenOf(P.byId(id), cal), list, id + ' on calendar ' + cal);
  });
  // Two graphs: the upper one three rows high in the calendar's seat; Health's without the Watch bar
  // (the owner's, 11 Dec: "health graph above the clock WITHOUT watch bar and the forecast graph below
  // the clock"), its Health bar between it and the clock (the owner's, 11 Dec: "health graph above the
  // clock should also show the health bar between health graph and clock").
  own('healthfc', [b('health', { size: '3' }), b('healthbar'), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]);
  // The Rain radar's without it too (the owner's, 11 Dec: "yes remove it there too").
  own('radarfc', [b('radar', { size: '3' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]);
  // A second graph under the clock and the Forecast bar: two rows over the forecast graph (the owner's,
  // 11 Dec: the Watch bar, the clock, the Forecast bar, 2 rows of radar, the forecast).
  own('radarUnder', [b('strip'), b('clock'), b('fcbar'), b('radar', { size: '2' }), b('fc', { size: 'fill' })]);
  own('healthUnder', [b('strip'), b('clock'), b('fcbar'), b('health', { size: '2' }), b('fc', { size: 'fill' })]);
  assert.deepEqual(P.screenOf(P.byId('forecast'), CAL.compact), P.listOf('fc', CAL.compact));
  // Blank: the Watch bar and the clock, whatever calendar is asked, a copy of its own.
  const blank = P.screenOf(P.byId('blank'), CAL.full);
  assert.deepEqual(blank, [b('strip'), b('clock')]);
  blank[0].k = 'cal';
  assert.deepEqual(P.BLANK, [b('strip'), b('clock')], 'the copy is its own');
  // Dense: the compact calendar with the radar bar right under it, the graph's own bar under the
  // clock; the Rain radar's is the forecast bar.
  assert.deepEqual(P.listOf('fc', CAL.dense), [b('strip'), b('cal', { rows: '2' }), b('radarbar'), b('clock'), b('fcbar'),
    b('fc', { size: 'fill' })]);
  assert.deepEqual(P.listOf('health', CAL.dense), [b('strip'), b('cal', { rows: '2' }), b('radarbar'), b('clock'),
    b('healthbar'), b('health', { size: 'fill' })]);
  assert.deepEqual(P.listOf('radar', CAL.dense), [b('strip'), b('cal', { rows: '2' }), b('radarbar'), b('clock'), b('fcbar'),
    b('radar', { size: 'fill' })], 'the radar bar once');
  // Daily summary above the clock (in the calendar's seat), over the graph (the Forecast bar at the
  // bottom: the owner's 5-day cards) or under it (the owner's 3-day cards); bold with 3 days, its
  // icons and weekdays on, its highs and lows side by side (Stack high and low off).
  const daily = (days) => b('daily', { days, icons: true, wd: true, bold: days === '3', stack: false });
  assert.deepEqual(P.screenOf(P.byId('dayTop'), CAL.full), [b('strip'), daily('5'), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]);
  // The app's presets' (screen-presets.js THE APP'S PRESETS' SCREENS): bold and stacked, without the Watch bar.
  own('dayTopNoStrip', [b('daily', { days: '5', icons: true, wd: true, bold: true, stack: true }), b('clock'), b('fcbar'),
    b('fc', { size: 'fill' })]);
  assert.deepEqual(P.screenOf(P.byId('days3Under'), ''), [b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill' }), daily('3')]);
  assert.deepEqual(P.screenOf(P.byId('days3Top'), ''), [b('strip'), daily('3'), b('clock'), b('fcbar'), b('fc', { size: 'fill' })]);
  assert.deepEqual(P.screenOf(P.byId('days5Over'), ''), [b('strip'), b('clock'), daily('5'), b('fc', { size: 'fill' }), b('fcbar')]);
  assert.deepEqual(P.screenOf(P.byId('days5Top'), ''), P.dailyListOf('top', '5'));
  assert.deepEqual(P.screenOf(P.byId('days5Cal'), CAL.full), P.listOf('fc', CAL.full), 'a days graph on a calendar');
  assert.deepEqual([P.near('3', EMERY), P.near('5', EMERY), P.near('3'), P.near('3', GABBRO), P.near('5', GABBRO)],
    ['under', 'over', 'under', 'over', 'over'], 'where setup\'s Daily summary goes beside a days graph');
  // Daily summary's place read back off a screen's rows, its days and looks aside.
  assert.deepEqual(['top', 'over', 'under'].map((place) => P.placeOf(P.dailyListOf(place, '3'))), ['top', 'over', 'under']);
  const bare = P.dailyListOf('over', '5').map((x) => (x.k === 'daily' ? b('daily', { days: '5' }) : x));
  assert.equal(P.placeOf(bare), 'over', 'its icons and weekdays aside');
  assert.equal(P.placeOf(P.listOf('fc', CAL.compact)), '', 'no Daily summary');
  assert.equal(P.placeOf([b('strip'), b('daily', { days: '5' }), b('clock')]), '', 'a screen of your own');
  assert.equal(P.placeOf(null), '');
  // Every kind with every calendar it can have keeps the rules and fits on every watch that is
  // offered it, as a flick screen and as the Default (Change layout on it), its forecast graph at its
  // full 3 rows: the page makes them by itself (docs/adr/0015, its 2026-12-12 amendment).
  [EMERY].concat(ONE_GRAPH).forEach((env) => P.offered(env).forEach((kind) => {
    (P.calendars(kind, env).length ? P.calendars(kind, env) : [['', '']]).forEach(([, cal]) => {
      const list = P.screenOf(kind, cal);
      assert.equal(M.problem(list), '', kind.id + cal + ' keeps the rules');
      [0, 1].forEach((i) => assert.ok(M.fits(list, i, env.platform, null, true),
        kind.id + ' with ' + (cal || 'no') + ' calendar fits on ' + env.platform + ' as screen ' + i));
    });
  }));
  // Daily summary in each place, with 3 days and 5, bold or not, its Weekdays on or off, fits the
  // Pebble Time 2 (setup's Layout step puts it on the Default).
  ['top', 'over', 'under'].forEach((place) => ['3', '5'].forEach((days) => [true, false].forEach((bold) => {
    [true, false].forEach((wd) => {
      const list = P.dailyListOf(place, days, { bold, wd });
      assert.ok(M.fits(list, 0, 'emery', null, true), place + ' ' + days + (bold ? ' bold' : '') + (wd ? '' : ' no weekdays'));
    });
  })));
  // A screen read back: its calendar, and the graph it is a screen of (calendar and graph aside).
  assert.deepEqual(Object.values(CAL).map((cal) => P.calOf(P.listOf('fc', cal))), ['', '2', '3', '2'],
    'Dense\'s calendar is the compact one');
  assert.equal(P.graphOf(P.listOf('radar', CAL.full)), 'radar');
  assert.equal(P.graphOf([b('strip'), b('clock'), b('fcbar'), b('fc', { size: 'fill', style: '3' })]), 'fc');
  assert.equal(P.graphOf([b('strip'), b('clock'), b('fc', { size: 'fill' })]), '', 'a screen of your own');
});

test('a round watch\'s cards (docs/adr/0019): the graph in the middle, nothing above the clock but the Watch bar', () => {
  // The Pebble Time 2's in their order, but for what goes above the clock, Daily summary under a 3-day
  // graph, which goes over it here, and a second graph over the forecast, which goes under it.
  const ids = P.cards(GABBRO).map((c) => c.kind.id + ':' + c.cal);
  assert.deepEqual(ids, ['blank:', 'forecast:2', 'forecast:3', 'forecast:dense', 'forecast:', 'days3Cal:2', 'days3Over:',
    'days3OverStripes:', 'days3OverStripesBottom:', 'days3OverNoWeekdays:', 'days3OverNoBold:', 'days3Cal:3', 'days5Cal:2',
    'days5Over:', 'days5OverStripes:', 'days5OverStripesBottom:', 'days5OverRain:', 'days5OverNoWeekdays:', 'days5OverStacked:',
    'days5Cal:3', 'radar:2', 'radar:', 'fcradar:', 'health:2', 'health:', 'fchealth:', 'healthBarUnder:']);
  const asRect = ids.filter((id) => !/^fc/.test(id)).map((id) => id.replace('days3Over', 'days3Under'));
  assert.deepEqual(asRect, EMERY_CARDS.filter((id) => asRect.indexOf(id) !== -1), 'the same order');
  assert.deepEqual(ROUND_IDS.map((id) => [P.cardName(P.byId(id), ''), P.cardSub(P.byId(id))]), [
    ['Daily summary over the graph', 'Clean'], ['Daily summary over the graph', 'Stripes'],
    ['Daily summary over the graph', 'Stripes, bars from the bottom'], ['Daily summary over the graph', 'Clean, no weekdays'],
    ['Daily summary over the graph', 'Clean, no bold values'], ['Rain radar under the forecast', ''],
    ['Health graph under the forecast', '']]);
  // Each of the five as the Pebble Time 2's, but for where Daily summary goes.
  ROUND_IDS.filter((id) => /^days3/.test(id)).forEach((id) => {
    const round = P.byId(id), rect = P.byId(id.replace('Over', 'Under'));
    assert.equal(rect.rect, true, rect.id + ': not on a round watch');
    ['look', 'len', 'days', 'display', 'over', 'summary', 'note', 'group'].forEach((k) => assert.deepEqual(round[k], rect[k], id + ' ' + k));
  });
  const rows = (list) => list.map((x) => x.k + (x.rows || '')).join(' ');
  assert.deepEqual([CAL.compact, CAL.full, CAL.none, CAL.dense].map((cal) => rows(P.listOf('fc', cal, GABBRO))),
    ['strip clock fcbar fc cal2', 'strip clock fcbar fc cal3', 'strip clock fcbar fc', 'strip clock radarbar fc fcbar cal2'],
    'the calendar under the graph; Dense its own bar there too');
  assert.equal(rows(P.listOf('radar', CAL.dense, GABBRO)), 'strip clock radarbar radar fcbar cal2', 'the radar bar once');
  assert.equal(rows(P.listOf('health', CAL.compact, GABBRO)), 'strip clock healthbar health cal2');
  assert.equal(rows(P.screenOf(P.byId('fcradar'), CAL.full, GABBRO)), 'strip clock fcbar fc radar', 'no seat for a calendar');
  assert.equal(rows(P.screenOf(P.byId('days3Over'), '', GABBRO)), 'strip clock daily fc fcbar');
  assert.equal(rows(P.screenOf(P.byId('days5Over'), '', GABBRO)), 'strip clock daily fc fcbar');
  // Every card keeps a round screen's rules and fits, as a flick screen and as the Default, its
  // forecast graph at its full 3 rows, and comes back from the watch's keys row by row.
  P.offered(GABBRO).forEach((kind) => {
    (P.calendars(kind, GABBRO).length ? P.calendars(kind, GABBRO) : [['', '']]).forEach(([, cal]) => {
      const list = P.screenOf(kind, cal, GABBRO), at = kind.id + ' with ' + (cal || 'no') + ' calendar';
      assert.equal(M.problem(list), '', at + ' keeps the rules');
      assert.equal(P.calOf(list), cal === P.DENSE ? '2' : cal, at + ', read back');
      [0, 1].forEach((i) => assert.ok(M.fits(list, i, 'gabbro', null, true), at + ' fits as screen ' + i));
    });
  });
  ['fcradar', 'fchealth'].forEach((id) => {
    const S = fresh(GABBRO);
    assert.equal(SP.addChosen(S, GABBRO, id, ''), 1);
    assert.deepEqual(M.screensOf(S, GABBRO)[1].map((x) => x.k), ['strip', 'clock', 'fcbar', 'fc', id.slice(2)], id);
  });
});

test('Forecast length: a template\'s lengths, on the Pebble Time 2 only', () => {
  assert.deepEqual(P.spanOptions('clean', EMERY, {}), [['12 h', '12'], ['24 h', '24'], ['66 h', '48']]);
  assert.deepEqual(P.spanOptions('clean', BASALT, {}), [], 'no templates there');
  assert.deepEqual(P.spanOptions('nope', EMERY, {}), []);
});

test('Add a screen\'s cards in rows that scroll sideways, Blank across the top; the roll\'s graphs larger than the mockup\'s, one in the middle', () => {
  const rule = (sel) => (new RegExp('(?:^|\\})' + sel.replace(/[.>+:]/g, '\\$&') + '\\{([^}]*)\\}').exec(SP.CSS) || [])[1] || '';
  // A group's cards in a row that scrolls sideways (the owner's, 11 Dec: the combinations), by touch
  // and flinging freely; out to the body's edges, as the roll is, so a card leaves at the screen's
  // edge; never wider than the page.
  const rail = rule('.sa-rail');
  assert.match(rail, /display:flex/);
  assert.match(rail, /overflow-x:auto/, 'it scrolls sideways');
  assert.match(rail, /overflow-y:hidden/);
  assert.match(rail, /min-width:0/, 'the page itself never scrolls sideways');
  // No snapping (the owner, 11 Dec: "when i swipe and want to scroll quickly it always stops very
  // fast"): Chrome ends a fling in a container that snaps on a short curve of its own, to the snap
  // position it guesses from the fling's first frames, mandatory or proximity alike (a card is
  // always within a third of the row's width). Measured on the 3-day row (ADR 0018): of 30 fast
  // flings, 13 stopped after 2 cards and none reached the row's end; without snapping all 30 did.
  assert.doesNotMatch(rail, /scroll-snap-type/, 'it flings freely and rests where its fling ends');
  assert.match(rail, /-webkit-overflow-scrolling:touch/, 'by touch, with momentum on old iOS');
  assert.match(rail, /overscroll-behavior-x:contain/, 'a swipe at its end goes no further than the row');
  assert.match(rail, /scrollbar-width:none/);
  assert.match(rule('.sa-rail::-webkit-scrollbar'), /display:none/);
  const pad = Number((/padding:4px (\d+)px/.exec(rule('#screenEditor .se-body')) || [])[1]);
  assert.equal(pad, 16, 'premise: the body\'s sides');
  assert.match(rail, new RegExp('margin:0 -' + pad + 'px'), 'out to the body\'s edges');
  assert.match(rail, new RegExp('padding:2px 0 6px ' + pad + 'px'), 'its first card in line with the headings');
  assert.match(rail, new RegExp('scroll-padding:0 ' + pad + 'px'), 'a card the keyboard focuses comes in there');
  assert.match(rule('.sa-rail::after'), new RegExp('flex:0 0 ' + pad + 'px'), 'room after the last card');
  const card = rule('.sa-rail>.sa-card');
  assert.match(card, /flex:0 0 42%/, 'two cards and a bit of the next: it reads as a row to scroll');
  assert.match(card, /min-width:128px/, 'a picture big enough on a narrow screen');
  assert.match(card, /max-width:184px/, 'and not too big on a wide one');
  assert.doesNotMatch(card + rule('.sa-card'), /scroll-snap/, 'no card a fling snaps to');
  assert.match(rule('.sa-rail>.sa-card+.sa-card'), /margin-left:10px/, 'apart by a margin: old WebViews drop a flex gap');
  assert.equal(rail.indexOf('gap'), -1, 'no flex gap');
  assert.equal(SP.CSS.indexOf('.sa-grid'), -1, 'no grid of two a row any more');
  assert.match(rule('.sa-card'), /flex-direction:column/, 'a card\'s picture over its name');
  // The owner, 11 Dec: "the columns scroll really slow when swiping fast". The WebView repaints the
  // sheet as a fling comes to rest; a card that contains its paint is redrawn from what it drew
  // before, not from its picture anew (ADR 0018: 6 to 7 times less paint). No layer of its own per
  // card or graph: one for each card at a phone's pixel ratio costs memory, and measured no faster.
  assert.match(rule('.sa-card'), /contain:layout paint/);
  ['.sa-rail', '.sa-rail>.sa-card', '.sa-card', '.sa-reel', '.sa-g', '.sa-th'].forEach((sel) =>
    assert.doesNotMatch(rule(sel), /will-change|translateZ|transform/, sel + ': no layer of its own'));
  assert.match(rule('.sa-card.sa-wide'), /flex-direction:row/, 'Blank\'s beside its name');
  assert.match(rule('.sa-group'), /min-width:0/);
  // The owner's ask, 2026-11-10: "the graphs need to be larger" than the mockup's 96 px.
  const w = Number((/width:(\d+)px/.exec(rule('.sa-g')) || [])[1]);
  assert.ok(w >= 150, 'a graph in the roll is ' + w + ' px wide');
  assert.match(rule('.sa-th'), /width:100%/, 'its picture as wide');
  // The roll snaps, unlike the rows: the graph under its caret is the one picked, though Chrome
  // cuts some of its flings short as it did the rows' (ADR 0018).
  assert.match(rule('.sa-reel'), /scroll-snap-type:x mandatory/, 'the roll settles on one graph');
  assert.match(rule('.sa-g'), /scroll-snap-align:center/, 'in its middle');
  assert.ok(rule('.sa-reel').indexOf('padding:12px calc(50% - ' + w / 2 + 'px) 4px') !== -1,
    'the first and the last graph can reach the middle');
  assert.match(rule('.sa-big'), /width:224px/, 'the screen bigger than on its card');
  // The owner's ask, 2026-11-10: the graph's name once, in the roll; whose it is under it, for the
  // graph in the middle alone.
  assert.match(rule('.sa-gt'), /visibility:hidden/);
  assert.match(rule('.sa-g.on .sa-gt'), /visibility:visible/);
  assert.match(rule('.sa-cfg'), /grid-template-columns:minmax\(0,1fr\)/, 'the roll\'s length never widens the page');
});

test('Add a screen\'s cards: Blank, the forecast screen on each calendar, the radar\'s and health\'s; each with your graph', () => {
  const S = fresh(BASALT);
  const choices = SP.addChoices(S, BASALT);
  // A forecast graph newly put on a screen comes at 24 hours (docs/adr/0016), a length the
  // watches without one per screen draw anyway.
  assert.deepEqual(choices.map((c) => [c.id, c.cal, c.span]),
    [['blank', '', ''], ['forecast', '2', '24'], ['forecast', '3', '24'], ['forecast', 'dense', '24'], ['forecast', '', '24'],
      ['radar', '2', ''], ['radar', '', ''], ['radarfc', '', '24'], ['radarUnder', '', '24'], ['radarfcBar', '', '24'],
      ['health', '2', ''], ['health', '', ''], ['healthfc', '', '24'], ['healthUnder', '', '24'], ['healthBarUnder', '', '']]);
  assert.ok(choices.every((c) => c.kind === P.byId(c.id)), 'each with its kind');
  assert.ok(choices.every((c) => c.graph === null), 'your graph: no screen brings one');
  // Each card's picture settings hold the screen it adds, after the others, on its calendar.
  choices.forEach((c) => assert.deepEqual(M.screensOf(c.W, BASALT)[1], c.list, c.id + '\'s picture'));
  assert.deepEqual(choices[0].list, [b('strip'), b('clock')], 'Blank');
  assert.deepEqual(choices.slice(1, 5).map((c) => P.calOf(c.list)), ['2', '3', '2', ''], 'Compact first, No calendar last');
  const card = (id, cal) => choices.find((c) => c.id === id && c.cal === cal);
  assert.equal(card('radar', '').W.radarEnabled, true, 'the Rain radar card draws the radar it turns on');
  assert.equal(card('radar', '').W.radarMode, 'graph', 'as its screen will draw it: a graph, its sky rows and all');
  assert.equal(S.radarMode, 'countdown', 'premise: no screen of yours draws the radar as a graph');
  assert.equal(card('radarfc', '').W.radarEnabled, true, 'so does the radar above the clock');
  assert.equal(card('radarUnder', '').W.radarEnabled, true, 'and under it');
  assert.equal(card('radarfcBar', '').W.radarEnabled, true, 'and above it under its bar');
  assert.equal(card('forecast', 'dense').W.radarEnabled, true, 'and the Dense card, for its radar bar');
  assert.equal(card('forecast', '2').W.radarEnabled, S.radarEnabled, 'a card without the radar leaves it as it is');
  assert.equal(JSON.stringify(S), JSON.stringify(fresh(BASALT)), 'reading the cards changes nothing');
  // On the Pebble Time 2 the same cards and the ones with a graph of their own: your first graph
  // where its graph is picked after it.
  const E = SP.addChoices(fresh(EMERY), EMERY);
  assert.deepEqual(E.map((c) => c.id + ':' + c.cal), EMERY_CARDS);
  const yours = E.filter((c) => !c.kind.look);
  assert.deepEqual(yours.map((c) => c.id + ':' + c.cal), choices.map((c) => c.id + ':' + c.cal));
  assert.deepEqual(yours.map((c) => c.k), [-1, 0, 0, 0, 0, -1, -1, 0, 0, 0, -1, -1, 0, 0, -1],
    'your first graph wherever a forecast graph is');
  assert.ok(yours.every((c) => c.graph === null && !c.look));
  // Three screens: nothing to add.
  assert.deepEqual(SP.addChoices(withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], HEALTH, RADAR]), BASALT), []);
});

test('the cards with a graph of their own: their rows, their template at their length, Daily summary and display values (the owner\'s, 11 Dec)', () => {
  const S = fresh(EMERY);
  const E = SP.addChoices(S, EMERY);
  const own = E.filter((c) => c.kind.look);
  // [card, template, length, rain bars, their edge, Grid lines, Grid line values, High and low]: the
  // display values the screen's own, on its forecast graph row (docs/adr/0017).
  const row = (c) => {
    const v = c.graph.values, fc = c.list[M.idxOf(c.list, 'fc')];
    return [c.id + ':' + c.cal, c.look, c.span, v.forecastHours, v.rainBarColor, v.rainBarFrom, fc[AXIS.KEYS.gridLines],
      fc[AXIS.KEYS.gridValues], fc[AXIS.KEYS.numbers]];
  };
  assert.deepEqual(own.map(row), [
    // 24 hours: Clean, grid lines on, their values both sides, High and low off; the app's presets'
    // without the Watch bar, as the preset shows it: its grid lines without values, High and low on
    // the graph.
    ['dayTop:', 'clean', '24', '24', 'white', 'bottom', true, 'both', 'off'],
    ['dayTopNoStrip:', 'clean', '24', '24', 'white', 'bottom', true, 'off', 'graph'],
    // 3 days: High and low on the graph. Stripes hangs its bars from the top, but on its card with
    // them from the bottom (the owner's, 11 Dec), Multicolor still: the rain chance is a stripe.
    ['days3Cal:2', 'clean', '72', '72', 'white', 'bottom', true, 'both', 'graph'],
    ['days3Under:', 'clean', '72', '72', 'white', 'bottom', true, 'both', 'graph'],
    ['days3UnderStripes:', 'stripes', '72', '72', 'multicolor', 'top', true, 'both', 'graph'],
    ['days3UnderStripesBottom:', 'stripes', '72', '72', 'multicolor', 'bottom', true, 'both', 'graph'],
    ['days3UnderNoWeekdays:', 'clean', '72', '72', 'white', 'bottom', true, 'both', 'graph'],
    ['days3UnderNoBold:', 'clean', '72', '72', 'white', 'bottom', true, 'both', 'graph'],
    ['days3Top:', 'clean', '72', '72', 'white', 'bottom', true, 'both', 'graph'],
    ['days3Cal:3', 'clean', '72', '72', 'white', 'bottom', true, 'both', 'graph'],
    // 5 days: High and low off.
    ['days5Cal:2', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5Over:', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5OverStripes:', 'stripes', '120', '120', 'multicolor', 'top', true, 'both', 'off'],
    ['days5OverStripesBottom:', 'stripes', '120', '120', 'multicolor', 'bottom', true, 'both', 'off'],
    ['days5OverRain:', 'stripes', '120', '120', 'multicolor', 'top', true, 'both', 'off'],
    ['days5OverNoWeekdays:', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5OverStacked:', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5OverHealthBar:', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5OverHealthBarIcons:', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5Top:', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off'],
    ['days5Cal:3', 'clean', '120', '120', 'white', 'bottom', true, 'both', 'off']]);
  // Each its own template graph (none of your six), its screen's forecast graph drawing it at its
  // length; the picture draws it.
  own.forEach((c) => {
    assert.equal(c.k, GS.MAX_STYLES, c.id + ': the first template graph');
    const fc = c.list[M.idxOf(c.list, 'fc')];
    assert.deepEqual([fc.style, fc.len], ['t1', c.span], c.id + '\'s screen draws it');
    assert.equal(GS.parse(c.W).looks[GS.MAX_STYLES], c.look, c.id + '\'s picture draws its template');
    assert.equal(GS.settingsFor(GSP.normalize(c.W), GS.MAX_STYLES).rainBarColor, c.graph.values.rainBarColor);
  });
  // The rain bars Multicolor only where the rain chance is a stripe ("so it doesnt clash with the
  // color there. otherwise solid is okay"): Stripes draws it along the top, Clean as a line.
  const values = (id) => own.find((c) => c.id === id).graph.values;
  assert.deepEqual([values('days3UnderStripes').thirdLine, values('days3UnderStripes').thirdLineStyle], ['precip_prob', 'stripeTop']);
  assert.deepEqual([values('days3Under').secondaryLine, values('days3Under').secondaryLineStyle], ['precip_prob', 'line']);
  // Stripes without clouds (the owner's: "they're pretty dominant"): the rain chance alone as its
  // stripe, the rest of Stripes kept.
  const rain = values('days5OverRain'), stripes = values('days5OverStripes');
  assert.deepEqual([rain.secondaryLine, rain.secondaryLineStyle, rain.thirdLine], ['precip_prob', 'stripeTop', 'off']);
  assert.deepEqual([stripes.secondaryLine, stripes.secondaryLineStyle, stripes.thirdLine], ['cloud', 'stripeTop', 'precip_prob']);
  assert.deepEqual([rain.fourthLine, rain.rainBarFrom], [stripes.fourthLine, stripes.rainBarFrom], 'its feels-like line and bars kept');
  // The template's own values under the card's: Clean's at 3 days, but for the rain bars; the display
  // values the graph's as Clean has them, the card's on the screen.
  const clean = GSP.templateGraph(S, EMERY, 'clean', '72').values;
  const set = ['rainBarColor'];
  Object.keys(clean).filter((k) => set.indexOf(k) === -1).forEach((k) => {
    assert.deepEqual(values('days3Under')[k], clean[k], k + ' as Clean\'s');
  });
  // Daily summary's values on the screen: Bold on with 3 days, off with 5; icons and weekdays on;
  // the owner's, 11 Dec, a card each with the Weekdays off, and a 3-day one with the Bold values off;
  // the 5-day Stripes card's Weekdays off too (the owner's, 11 Dec); the app's presets' cards as the
  // presets have them, bold and stacked, over the 5-day graph without the icons, and with them under the
  // Health bar.
  const dailyOf = (c) => c.list.find((x) => x.k === 'daily');
  assert.deepEqual(own.filter((c) => dailyOf(c)).map((c) => [c.id, dailyOf(c).days, dailyOf(c).bold, dailyOf(c).icons, dailyOf(c).wd,
    dailyOf(c).stack]), [
    ['dayTop', '5', false, true, true, false], ['dayTopNoStrip', '5', true, true, true, true],
    ['days3Under', '3', true, true, true, false], ['days3UnderStripes', '3', true, true, true, false],
    ['days3UnderStripesBottom', '3', true, true, true, false], ['days3UnderNoWeekdays', '3', true, true, false, false],
    ['days3UnderNoBold', '3', false, true, true, false], ['days3Top', '3', true, true, true, false],
    ['days5Over', '5', false, true, true, false], ['days5OverStripes', '5', false, true, false, false],
    ['days5OverStripesBottom', '5', false, true, true, false], ['days5OverRain', '5', false, true, true, false],
    ['days5OverNoWeekdays', '5', false, true, false, false], ['days5OverStacked', '5', true, false, true, true],
    ['days5OverHealthBar', '5', true, false, true, true], ['days5OverHealthBarIcons', '5', true, true, true, true],
    ['days5Top', '5', false, true, true, false]]);
  assert.equal(JSON.stringify(S), JSON.stringify(fresh(EMERY)), 'reading the cards changes nothing');
  // The display values go through one place (screen-presets.js writeDisplay), onto the screen's
  // forecast graph row as its own (docs/adr/0017), the shading as the row or the graph has it; the
  // graph's values as they were.
  const v = { dayNightShading: false, [AXIS.KEYS.gridLines]: false };
  const fc = b('fc', { size: 'fill' });
  P.writeDisplay(v, fc, { gridLines: true, gridValues: 'left', highLow: 'graph' });
  assert.deepEqual(v, { dayNightShading: false, [AXIS.KEYS.gridLines]: false }, 'the graph as it was');
  assert.deepEqual(fc, b('fc', { size: 'fill', dayNightShading: false, [AXIS.KEYS.gridLines]: true,
    [AXIS.KEYS.gridValues]: 'left', [AXIS.KEYS.numbers]: 'graph' }));
  // A card without a graph of its own leaves the graph it is given as it is.
  const kept = { rainBarColor: 'multicolor' };
  assert.deepEqual(P.cardGraph(P.byId('forecast'), kept, b('fc')), { rainBarColor: 'multicolor' });
});

test('no card stores High and low On axis with Grid line values on the left: there they stand Right or nowhere '
  + '(the owner\'s, 11 Dec)', () => {
  // "when the high low is shown on the axis, then the gridline values should only [offer] none or
  // right, because it would clash with the values on the graph on the left side"
  // (forecast-axis.js BESIDE THE AXIS).
  const carded = P.KINDS.filter((k) => k.display);
  assert.ok(carded.length > 0, 'premise: the cards with display values');
  carded.forEach((k) => {
    const d = k.display;
    assert.ok(d.highLow !== AXIS.AXIS || AXIS.GRID_ON_AXIS.indexOf(d.gridValues) !== -1,
      k.id + ': High and low ' + d.highLow + ' with Grid line values ' + d.gridValues);
  });
});

test('adding a card with a graph of its own: its template graph stored with its values', () => {
  const S = fresh(EMERY);
  assert.equal(SP.addChosen(S, EMERY, 'days5Over', ''), 1);
  assert.deepEqual(M.screensOf(S, EMERY)[1], [b('strip'), b('clock'),
    b('daily', { days: '5', icons: true, wd: true, bold: false, stack: false }),
    b('fc', { size: 'fill', style: 't1', len: '120', ...SHOWN_5 }), b('fcbar')], 'Daily summary over the graph, the Forecast bar at the bottom');
  assert.deepEqual([S.viewDailyDays1, S.viewDailyIcons1, S.viewDailyWeekdays1, S.viewDailyBold1, S.viewDailyStack1],
    ['5', true, true, false, false], 'Daily summary\'s own values for the screen');
  const graph = GS.settingsFor(GSP.normalize(S), GS.MAX_STYLES);
  assert.deepEqual([graph.forecastHours, graph.rainBarColor], ['120', 'white']);
  assert.deepEqual(GD.ofScreen(S, 1), SHOWN_5, 'the display the screen\'s own (docs/adr/0017)');
  assert.equal(GS.parse(S).looks[GS.MAX_STYLES], 'clean', 'Clean\'s graph, none of your six');
  assert.equal(GS.count(S), 1, 'your graphs as they were');
  // Another one, a graph of its own too: the two never share one.
  assert.equal(SP.addChosen(S, EMERY, 'days3UnderStripes', ''), 2);
  assert.equal(S.viewStyle2, 't2');
  assert.equal(GS.settingsFor(GSP.normalize(S), GS.MAX_STYLES + 1).rainBarColor, 'multicolor');
  assert.equal(GS.settingsFor(GSP.normalize(S), GS.MAX_STYLES).rainBarColor, 'white', 'the first as it was');
  assert.equal(S.viewDailyBold2, true);
  // A days graph on a calendar: the Default's where it can have it, else its first.
  const T = fresh(EMERY);
  assert.equal(P.calOf(M.screensOf(T, EMERY)[0]), '2', 'premise: the Default has the compact calendar');
  assert.equal(SP.addChosen(T, EMERY, 'days3Cal'), 1);
  assert.equal(P.calOf(M.screensOf(T, EMERY)[1]), '2');
  const U = withScreens(EMERY, [P.listOf('fc', '')]);
  assert.equal(SP.addChosen(U, EMERY, 'days5Cal'), 1, 'the Default without one');
  assert.equal(P.calOf(M.screensOf(U, EMERY)[1]), '2', 'its first, the compact one');
  assert.equal(SP.addPreview(U, EMERY, 'days5Cal', ''), null, 'no calendar is none of its cards');
  assert.equal(SP.addPreview(U, EMERY, 'days5Cal', P.DENSE), null);
  // A watch with one graph has none of them.
  assert.equal(SP.addChosen(fresh(BASALT), BASALT, 'days5Over', ''), -1);
  assert.equal(SP.addPreview(fresh(BASALT), BASALT, 'dayTop', ''), null);
});

/**
 * What a card's picture draws (screens-page.js screenPicture, off its settings W): whether Daily
 * summary's band names its days and in bold (preview-watch.js dailyOf, the look the days fit in),
 * whether the days graph names them under its ticks, and each graph's rain bars by their edge, as
 * its legend reads them off the same settings (screen-legend.js).
 * @param {Object} c An addChoice result.
 * @param {Object} env Platform env.
 * @returns {{band: ?boolean, bold: ?boolean, graph: boolean, bars: Array<string>}} band and bold:
 *   null without Daily summary
 */
function drawn(c, env) {
  const spec = VC.screensCycle(c.W, env)[c.n];
  const dp = spec.daily ? PW.dailyOf(spec, c.W, env, GSP.screenSettings(c.W, env, spec), new Date(2026, 11, 11, 9, 41)) : null;
  const bars = [];
  LEGEND.groups(SP.drawnView(spec, c.W), c.W, env, {}).forEach((g) => g.rows.forEach((r) => {
    if (r.kind === 'bars') { bars.push(g.graph + (r.top ? ' from the top' : ' from the bottom')); }
  }));
  return { band: dp ? !(dp.look & DSL.LOOK.NO_WD) : null, bold: dp ? dp.bold : null,
    graph: /class="days-labels"/.test(SP.screenPicture(c.W, c.n, env, {}, 't').svg), bars };
}

test('the Stripes cards with the rain bars from the bottom (the owner\'s, 11 Dec): next to Stripes, its graph but for the bars, Multicolor still', () => {
  // "Also the stripe template should add another layout where the bars come from the bottom for
  // the 3 and 5 day forecast".
  const S = fresh(EMERY), E = SP.addChoices(S, EMERY), card = (id) => E.find((c) => c.id === id);
  [['days3UnderStripesBottom', 'days3UnderStripes'], ['days5OverStripesBottom', 'days5OverStripes']].forEach(([id, beside]) => {
    const c = card(id), stripes = card(beside);
    assert.equal(E.indexOf(c), E.indexOf(stripes) + 1, id + ': next to the Stripes card');
    assert.equal(c.kind.group, stripes.kind.group);
    // The Stripes card's screen, Daily summary and all, but for the 5-day Stripes card's Weekdays
    // off (the owner's, 11 Dec): this one keeps them, as every card but those that turn them off.
    const wdOn = (list) => list.map((x) => (x.k === 'daily' ? Object.assign({}, x, { wd: true }) : x));
    assert.deepEqual(c.list, wdOn(stripes.list), id + ': the Stripes card\'s screen, its Weekdays on');
    assert.equal(c.look, 'stripes');
    // Stripes' graph but for the bars: from the bottom, where Stripes hangs them from the top.
    const v = c.graph.values, w = stripes.graph.values;
    assert.deepEqual([v.rainBarFrom, w.rainBarFrom], ['bottom', 'top']);
    assert.deepEqual(Object.keys(v).sort(), Object.keys(w).sort());
    Object.keys(w).filter((k) => k !== 'rainBarFrom').forEach((k) => assert.deepEqual(v[k], w[k], id + ' ' + k + ' as Stripes\''));
    // Multicolor, as the rain chance draws as a stripe (the owner's rule).
    assert.deepEqual([v.thirdLine, v.thirdLineStyle, v.rainBarColor], ['precip_prob', 'stripeTop', 'multicolor']);
    // Its picture draws them from the bottom, Stripes' from the top.
    assert.deepEqual([drawn(c, EMERY).bars, drawn(stripes, EMERY).bars], [['forecast from the bottom'], ['forecast from the top']]);
    // Added: its graph, the bars from the bottom.
    const T = fresh(EMERY);
    assert.equal(SP.addChosen(T, EMERY, id, ''), 1);
    const graph = GS.settingsFor(GSP.normalize(T), GS.MAX_STYLES);
    assert.deepEqual([graph.rainBarFrom, graph.rainBarColor, graph.forecastHours], ['bottom', 'multicolor', c.kind.len]);
    assert.equal(GS.parse(T).looks[GS.MAX_STYLES], 'stripes', 'Stripes\' graph, none of your six');
  });
});

test('Daily summary with its Weekdays off, or its Bold values off (the owner\'s, 11 Dec): Clean, after the group\'s other ones beside the graph; no day named', () => {
  // "the daily summary should also show options where the weekdays are disabled and where the bold
  // values are disabled". The 3-day cards are bold, so the 3-day group has both; the 5-day cards
  // are not, so the 5-day group has the Weekdays off alone.
  const S = fresh(EMERY), E = SP.addChoices(S, EMERY), card = (id) => E.find((c) => c.id === id);
  const group = (id) => E.filter((c) => c.kind.group === id).map((c) => c.id + ':' + c.cal);
  assert.deepEqual(group('days3'), ['days3Cal:2', 'days3Under:', 'days3UnderStripes:', 'days3UnderStripesBottom:',
    'days3UnderNoWeekdays:', 'days3UnderNoBold:', 'days3Top:', 'days3Cal:3'],
  'after the Daily summary cards beside the graph, before the one above the clock');
  assert.deepEqual(group('days5'), ['days5Cal:2', 'days5Over:', 'days5OverStripes:', 'days5OverStripesBottom:', 'days5OverRain:',
    'days5OverNoWeekdays:', 'days5OverStacked:', 'days5OverHealthBar:', 'days5OverHealthBarIcons:', 'days5Top:', 'days5Cal:3']);
  // Each the group's first card, Clean with Daily summary right beside its graph, but for the one
  // value it turns off.
  [['days3UnderNoWeekdays', 'days3Under', { wd: false }], ['days3UnderNoBold', 'days3Under', { bold: false }],
    ['days5OverNoWeekdays', 'days5Over', { wd: false }]].forEach(([id, first, off]) => {
    const c = card(id), f = card(first);
    assert.equal(c.look, 'clean');
    assert.deepEqual(c.graph.values, f.graph.values, id + ': the first card\'s Clean graph');
    assert.deepEqual(c.list, f.list.map((x) => (x.k === 'daily' ? Object.assign({}, x, off) : x)),
      id + ': the first card\'s screen, but for Daily summary\'s ' + Object.keys(off)[0]);
    assert.equal(M.fits(c.list, 0, 'emery', null, true), true, id + ' fits as the Default too');
  });
  assert.deepEqual(P.dailyListOf('under', '3', { wd: false }).find((x) => x.k === 'daily'),
    b('daily', { days: '3', icons: true, wd: false, bold: true, stack: false }), 'Daily summary\'s values over its days\'');
  // As the pictures draw them: with its Weekdays, the band names the days and the graph beside it
  // keeps its ticks alone; with them off, neither names them (the owner's, 11 Dec: "When weekdays are
  // disabled and it's sitting above/below the graph, then the weekdays of the graph should not be
  // shown"); with the Bold values off, the band in the regular weight.
  assert.deepEqual(['days3Under', 'days3UnderNoWeekdays', 'days3UnderNoBold', 'days5Over', 'days5OverNoWeekdays']
    .map((id) => [id, drawn(card(id), EMERY).band, drawn(card(id), EMERY).graph, drawn(card(id), EMERY).bold]), [
    ['days3Under', true, false, true], ['days3UnderNoWeekdays', false, false, true], ['days3UnderNoBold', true, false, false],
    ['days5Over', true, false, false], ['days5OverNoWeekdays', false, false, false]]);
  // Added: the screen's own Daily summary values.
  const T = fresh(EMERY);
  ['days3UnderNoWeekdays', 'days3UnderNoBold'].forEach((id) => assert.ok(SP.addChosen(T, EMERY, id, '') > 0, id));
  assert.deepEqual([1, 2].map((i) => [T['viewDailyDays' + i], T['viewDailyIcons' + i], T['viewDailyWeekdays' + i],
    T['viewDailyBold' + i]]), [['3', true, false, true], ['3', true, true, false]]);
  const U = fresh(EMERY);
  assert.equal(SP.addChosen(U, EMERY, 'days5OverNoWeekdays', ''), 1);
  assert.deepEqual([U.viewDailyDays1, U.viewDailyIcons1, U.viewDailyWeekdays1, U.viewDailyBold1], ['5', true, false, false]);
});

test('the 5-day Stripes card turns Daily summary\'s Weekdays off, for variety (the owner\'s, 11 Dec): its line says so, no day named', () => {
  // "daily summary over the graph with stripes: this daily summary should be without weekdays
  // enabled...just so we have more variety".
  const S = fresh(EMERY), E = SP.addChoices(S, EMERY), card = (id) => E.find((c) => c.id === id);
  const c = card('days5OverStripes'), clean = card('days5Over');
  assert.equal(P.cardSub(c.kind), 'Stripes, no weekdays');
  assert.equal(c.look, 'stripes');
  assert.deepEqual(c.list, clean.list.map((x) => (x.k === 'daily' ? Object.assign({}, x, { wd: false }) : x)),
    'the Clean card\'s screen, but for Daily summary\'s Weekdays');
  // Its picture: neither the band nor the graph joined under it names a day, the graph's bars from
  // the top as Stripes hangs them.
  const d = drawn(c, EMERY);
  assert.deepEqual([d.band, d.graph, d.bold, d.bars], [false, false, false, ['forecast from the top']]);
  // The other Stripes cards keep theirs, as every card but those that turn them off.
  assert.deepEqual(['days3UnderStripes', 'days3UnderStripesBottom', 'days5OverStripesBottom', 'days5OverRain']
    .map((id) => card(id).list.find((x) => x.k === 'daily').wd), [true, true, true, true]);
  // Added: the screen's own Daily summary, its Weekdays off.
  const T = fresh(EMERY);
  assert.equal(SP.addChosen(T, EMERY, 'days5OverStripes', ''), 1);
  assert.deepEqual([T.viewDailyDays1, T.viewDailyIcons1, T.viewDailyWeekdays1, T.viewDailyBold1], ['5', true, false, false]);
});

test('no two cards add the same screen with the same graph: each shows a combination of its own', () => {
  // The Clean card with its Weekdays off stays beside the Stripes card with them off: its graph is
  // another.
  [EMERY, GABBRO].concat(ONE_GRAPH).forEach((env) => {
    const seen = {};
    SP.addChoices(fresh(env), env).forEach((c) => {
      const key = JSON.stringify([c.list, c.graph ? c.graph.values : null, P.setsOf(c.kind)]);
      assert.equal(seen[key], undefined, env.platform + ': ' + c.id + ':' + c.cal + ' adds what ' + seen[key] + ' adds');
      seen[key] = c.id + ':' + c.cal;
    });
  });
});

test('the Rain radar cards hang the radar\'s bars from the top, one setting for every screen (the owner\'s, 11 Dec)', () => {
  // "The rain radar bars should be drawn top to bottom..". An existing install's radar, its bars on
  // the bottom.
  const BOTTOM = { radarBarFrom: 'bottom' };
  assert.deepEqual(P.KINDS.filter((k) => Object.keys(P.setsOf(k)).length).map((k) => [k.id, P.setsOf(k)]),
    [['radar', { radarBarFrom: 'top' }], ['radarfc', { radarBarFrom: 'top' }], ['radarUnder', { radarBarFrom: 'top' }],
      ['fcradar', { radarBarFrom: 'top' }], ['radarfcBar', { radarBarFrom: 'top' }]],
    'the Rain radar group\'s cards: the radar graph\'s; Dense\'s radar bar has none');
  assert.notEqual(P.setsOf(P.byId('radar')), P.setsOf(P.byId('radar')), 'a copy each');
  // What a card changes: yours, where it differs; an absent key reads Bottom (draw-from.js).
  assert.deepEqual(P.changesOf(P.byId('radar'), BOTTOM), ['radarBarFrom']);
  assert.deepEqual(P.changesOf(P.byId('radar'), {}), ['radarBarFrom']);
  assert.deepEqual(P.changesOf(P.byId('radar'), { radarBarFrom: 'top' }), []);
  assert.deepEqual(P.changesOf(P.byId('health'), BOTTOM), []);
  [EMERY].concat(ONE_GRAPH).forEach((env) => {
    const E = SP.addChoices(fresh(env, BOTTOM), env);
    const radar = E.filter((c) => c.kind.group === 'radar');
    assert.deepEqual(radar.map((c) => c.id + ':' + c.cal), RADAR_ROW, env.platform);
    // Their pictures hang them from the top; every other card's keeps yours.
    radar.forEach((c) => {
      assert.equal(c.W.radarBarFrom, 'top', env.platform + ' ' + c.id);
      assert.equal(drawn(c, env).bars[0], 'radar from the top', env.platform + ' ' + c.id + '\'s picture');
    });
    E.filter((c) => c.kind.group !== 'radar').forEach((c) => assert.equal(c.W.radarBarFrom, 'bottom', env.platform + ' ' + c.id));
    // Picking one sets them for every screen: added, or in a screen's place (Change layout).
    radar.forEach((c) => {
      const T = fresh(env, BOTTOM);
      assert.equal(SP.addChosen(T, env, c.id, ''), 1);
      assert.equal(T.radarBarFrom, 'top', env.platform + ' ' + c.id + ' added');
      const U = fresh(env, BOTTOM);
      assert.equal(SP.addChosen(U, env, c.id, '', undefined, undefined, 0), 0);
      assert.equal(U.radarBarFrom, 'top', env.platform + ' ' + c.id + ' in the Default\'s place');
    });
    // Another card leaves them as they are, Dense's radar bar too.
    ['health', 'forecast'].forEach((id) => {
      const V = fresh(env, BOTTOM);
      assert.ok(SP.addChosen(V, env, id, id === 'forecast' ? P.DENSE : '') > 0, id);
      assert.equal(V.radarBarFrom, 'bottom', env.platform + ' ' + id);
    });
  });
  // A card that cannot go in sets nothing.
  const full = withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], HEALTH, HEALTH], BOTTOM);
  assert.equal(SP.addChosen(full, BASALT, 'radar', ''), -1);
  assert.equal(full.radarBarFrom, 'bottom');
});

test('each card\'s picture is the screen picking it gives: its rows, its graph, its Daily summary, what it sets for every screen', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 41).getTime() });
  // An existing install's radar bars, on the bottom, which the Rain radar cards change.
  const BOTTOM = { radarBarFrom: 'bottom' };
  [EMERY, GABBRO].concat(ONE_GRAPH).forEach((env) => {
    SP.addChoices(fresh(env, BOTTOM), env).forEach((c) => {
      const S = fresh(env, BOTTOM);
      assert.equal(SP.addChosen(S, env, c.id, c.cal), c.n, c.id);
      assert.equal(SP.screenPicture(S, c.n, env, {}, 'p').svg, SP.screenPicture(c.W, c.n, env, {}, 'p').svg,
        env.platform + ' ' + c.id + ':' + c.cal);
    });
  });
});

test('the roll\'s graphs: yours first, by their names, then the templates; none on a watch with one graph', () => {
  const S = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], {
    graphStyles: JSON.stringify({ names: ['', 'Wind'], styles: [null, { forecastHours: '12', secondaryLine: 'wind' }] })
  });
  assert.deepEqual(SP.rollItems(GSP.asStored(S), EMERY).map((it) => [it.v, it.name, it.k, it.look]),
    [['1', 'Graph 1', 0, ''], ['2', 'Wind', 1, '']].concat(TEMPLATE_IDS.map((id) => [id, WF.lookOf(id).label, -1, id])));
  assert.deepEqual(SP.rollItems(GSP.asStored(fresh(BASALT)), BASALT), []);
});

test('Change layout: the screen picked takes a screen\'s place; three screens and the Default too', () => {
  // The owner's pick, 2026-11-10: the screen you have takes a layout (and a graph) as a new one does.
  const S = fresh(BASALT);
  const count = S.viewCount;
  assert.equal(SP.addChosen(S, BASALT, 'health', CAL.none, undefined, undefined, 0), 0, 'the Default\'s place');
  assert.deepEqual(M.screensOf(S, BASALT), [HEALTH], 'no screen added');
  assert.equal(S.viewCount, count);
  assert.equal(S.healthMode, 'all', 'the modes follow');
  // Three screens: no room to add one, but each can change its layout.
  const T = withScreens(BASALT, [M.screensOf(fresh(BASALT), BASALT)[0], HEALTH, RADAR]);
  assert.deepEqual(SP.addChoices(T, BASALT), [], 'no room to add');
  assert.equal(SP.addChoices(T, BASALT, 2).length, P.cards(BASALT).length, 'Change layout offers every card');
  assert.ok(SP.addChoices(T, BASALT, 2).every((c) => c.n === 2), 'each in the place of the screen it replaces');
  assert.equal(SP.addChosen(T, BASALT, 'blank', '', undefined, undefined, 2), 2);
  assert.deepEqual(M.screensOf(T, BASALT)[2], [b('strip'), b('clock')]);
  assert.notEqual(T.radarMode, 'graph', 'no screen shows the radar graph now');
  // Every layout keeps the clock the Default always shows, so each can take its place.
  P.cards(BASALT).forEach((card) => {
    assert.ok(SP.addPreview(fresh(BASALT), BASALT, card.kind.id, card.cal, undefined, undefined, 0), card.kind.id + card.cal);
  });
  // A place no screen has is no Change layout: the screen goes after the others, as Add a screen's.
  const U = fresh(BASALT);
  assert.equal(SP.addChosen(U, BASALT, 'health', CAL.none, undefined, undefined, 5), 1);
});

test('Change layout on the Pebble Time 2: a template\'s graph only the screen drew goes, its slot free for the new one', () => {
  const S = fresh(EMERY);
  // Three screens, each on a template's graph: every template slot is taken.
  ['outdoor', 'sky'].forEach((look) => assert.ok(SP.addChosen(S, EMERY, 'forecast', CAL.none, look) > 0));
  S.viewStyle0 = 't3';
  S.graphStyles = GS.withTemplate(S, 8, 'clean', { secondaryLine: 'precip_prob', forecastHours: '24' });
  assert.deepEqual([0, 1, 2].map((i) => S['viewStyle' + i]), ['t3', 't1', 't2']);
  // Screen 2 changes to Stripes: the slot its Sky held is its again, Sky gone.
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.compact, 'stripes', '24', 2), 2);
  assert.equal(S.viewStyle2, 't2');
  assert.deepEqual(GS.parse(S).looks.slice(GS.MAX_STYLES), ['outdoor', 'stripes', 'clean']);
  assert.deepEqual(M.screensOf(S, EMERY)[2].map((x) => x.k), P.listOf('fc', CAL.compact).map((x) => x.k));
  // To one of your graphs: its template's graph goes.
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, '1', '', 1), 1);
  assert.equal(S.viewStyle1, '1');
  assert.equal(GS.exists(S, GS.MAX_STYLES), false, 'Outdoor\'s graph gone with it');
});

test('Change layout in the editor: under the picture, Add a screen\'s cards for the screen, its pick in the screen\'s place', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 1);
  const head = () => page.editor().querySelector('[data-se-head]').innerHTML;
  const body = () => page.editor().querySelector('[data-se-body]').innerHTML;
  assert.ok(body().indexOf('<div class="se-relayout">' + require('../../../src/pkjs/config-ui/lib/ui.js').chip('Change layout',
    { 'data-se': 'relayout', 'aria-haspopup': 'dialog' }, { icon: 'swap' }) + '</div>') !== -1, 'under the picture');
  page.tapEditor({ se: 'relayout' });
  assert.match(head(), /Change layout/);
  assert.match(head(), /data-se="relayoutback"/, '‹ goes back to the screen');
  assert.ok(body().indexOf('The screen keeps its place.') !== -1);
  assert.ok(body().indexOf('data-se="pick" data-id="radar"') !== -1, 'the cards, though there are three screens');
  // ‹ and Escape: back to the screen's editor, nothing changed.
  page.tapEditor({ se: 'relayoutback' });
  assert.match(body(), /data-se="relayout"/);
  page.tapEditor({ se: 'relayout' });
  page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() {} });
  assert.ok(page.editor(), 'still open');
  assert.match(body(), /data-se="relayout"/, 'the editor again');
  // A card, then Use this layout: the screen takes its place, its editor next.
  const before = JSON.stringify(M.screensOf(page.S, BASALT)[0]);
  page.tapEditor({ se: 'relayout' });
  page.tapEditor({ se: 'pick', id: 'radar', cal: '' });
  assert.ok(part(page.editor(), 'foot').indexOf('<button type="button" class="sa-add" data-se="addnow">Use this layout</button>')
    !== -1, 'its last button');
  page.tapEditor({ se: 'addnow' });
  assert.equal(M.screensOf(page.S, BASALT).length, 3, 'no screen added');
  assert.deepEqual(M.screensOf(page.S, BASALT)[1], P.listOf('radar', CAL.none));
  assert.equal(JSON.stringify(M.screensOf(page.S, BASALT)[0]), before, 'the others as they were');
  assert.ok(head().indexOf('id="seTitle">Flick 1</span>') !== -1, 'the screen\'s editor');
  assert.match(body(), /data-se="relayout"/);
});

test('Change layout on the Pebble Time 2 keeps the screen\'s Forecast length: the roll starts on it (docs/adr/0016)', () => {
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'len', j: 4 });
  page.pickOption('screenRowSize', '120');
  assert.equal(page.S.viewLength0, '120', 'premise: the screen at 5 days');
  page.tapEditor({ se: 'relayout' });
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '3' });
  const ed = page.editor();
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[1] + (x[2] ? ' ✓' : '')),
    ['12', '24', '48', '72', '120 ✓'], 'your graph at the screen\'s length');
  page.tapEditor({ se: 'addnow' });
  assert.equal(M.screensOf(page.S, EMERY)[0][1].rows, '3', 'the Full calendar');
  assert.equal(page.S.viewLength0, '120', 'its length kept');
  assert.equal(page.S.forecastHours, '48', 'and the graph\'s');
});

test('adding a screen: its rows on the calendar picked, after the others, called by its place; the same one twice; Blank', () => {
  const S = fresh(BASALT);
  assert.equal(SP.addChosen(S, BASALT, 'health', CAL.none), 1);
  assert.deepEqual(M.screensOf(S, BASALT)[1], HEALTH);
  assert.equal(S.healthMode, 'all', 'the modes follow');
  assert.equal(SP.addChosen(S, BASALT, 'health', CAL.full), 2, 'the same screen again');
  assert.deepEqual(M.screensOf(S, BASALT)[2], P.listOf('health', CAL.full));
  assert.deepEqual(names(S, BASALT), ['Default', 'Flick 1', 'Flick 2'], 'each by its place');
  assert.equal(SP.addChosen(S, BASALT, 'radar'), -1, 'no fourth screen');
  // Without a calendar named, the Default's.
  const T = fresh(BASALT);
  assert.equal(SP.addChosen(T, BASALT, 'forecast'), 1);
  assert.deepEqual(M.screensOf(T, BASALT)[1], atLen(P.listOf('fc', CAL.compact)));
  // Blank: the Watch bar and the clock.
  const B = fresh(BASALT);
  assert.equal(SP.addChosen(B, BASALT, 'blank'), 1);
  assert.deepEqual(M.screensOf(B, BASALT)[1], [b('strip'), b('clock')]);
  // One that is not offered adds nothing.
  const U = fresh(BASALT), kept = JSON.stringify(U);
  assert.equal(SP.addChosen(U, BASALT, 'clean'), -1, 'a template is no kind');
  assert.equal(SP.addChosen(U, BASALT, 'forecast', CAL.none, 'clean'), -1, 'nor drawn on a basalt');
  assert.equal(SP.addChosen(U, BASALT, 'forecast', CAL.none, '2'), -1, 'no second graph on a basalt');
  assert.equal(SP.addChosen(U, BASALT, 'nope'), -1);
  assert.equal(SP.addChosen(U, Object.assign({}, BASALT, { radar: false }), 'forecast', CAL.dense), -1,
    'Dense needs the rain radar');
  assert.equal(SP.addChosen(U, BASALT, 'healthfc', CAL.full), -1, 'two graphs have no calendar');
  assert.equal(JSON.stringify(U), kept);
});

test('a Rain radar screen turns the radar on, its source kept', () => {
  const S = fresh(BASALT, { radarEnabled: false, radarProvider: 'dwd' });
  assert.equal(SP.addChosen(S, BASALT, 'radar', CAL.none), 1);
  assert.equal(S.radarEnabled, true);
  assert.equal(S.radarProvider, 'dwd');
  assert.equal(S.radarMode, 'graph');
});

test('a forecast screen on a Pebble Time 2 draws the template picked at the length picked, none of your six', () => {
  const S = fresh(EMERY), T1 = GS.MAX_STYLES;
  const c = SP.addPreview(S, EMERY, 'forecast', CAL.full, 'clean');
  assert.deepEqual([c.graph.k, c.span, c.why], [T1, '48', ''], 'the first template graph, after the six, on its own length');
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.full, 'clean', '24'), 1);
  assert.equal(GS.count(S), 1, 'not one of your graphs (the owner\'s, 2026-11-10)');
  assert.deepEqual(GSP.existing(S), [0], 'nor on the Graphs tab');
  assert.equal(GS.lookOf(S, T1), 'clean', 'it names its template');
  assert.equal(S.viewStyle1, 't1', 'the new screen draws it');
  assert.deepEqual(M.screensOf(S, EMERY)[1].map((x) => x.k), ['strip', 'cal', 'clock', 'fcbar', 'fc']);
  assert.equal(GS.settingsFor(S, T1).forecastHours, '24', 'the length picked, not the template\'s');
  // Clean again: a template graph of its own, whatever its length.
  assert.equal(SP.addPreview(S, EMERY, 'forecast', CAL.none, 'clean').graph.k, T1 + 1);
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, 'clean', '24'), 2);
  assert.equal(GS.count(S), 1, 'still none of yours');
  assert.equal(S.viewStyle2, 't2');
  assert.deepEqual(GS.stylesSent(S, EMERY), [0, T1, T1 + 1], 'the watch is sent both');
  // A screen deleted takes its template graph along; the last one leaves nothing behind.
  assert.equal(SP.deleteScreen(S, 1, EMERY), true);
  assert.equal(S.viewStyle1, 't2', 'the screen after it moved up, its graph along');
  assert.deepEqual([GS.exists(S, T1), GS.exists(S, T1 + 1)], [false, true]);
  assert.equal(SP.deleteScreen(S, 1, EMERY), true);
  assert.equal(S.graphStyles, fresh(EMERY).graphStyles, 'nothing left behind');
});

test('a forecast screen with one of your graphs draws it', () => {
  const S = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], {
    graphStyles: JSON.stringify({ names: ['', 'Wind'], styles: [null, { forecastHours: '12', secondaryLine: 'wind' }] })
  });
  const kept = S.graphStyles;
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, '2'), 1);
  assert.equal(S.viewStyle1, '2', 'it draws Wind');
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.compact, '1'), 2);
  assert.equal(S.viewStyle2, '1', 'your first graph');
  assert.deepEqual(M.screensOf(S, EMERY)[2], atLen(P.listOf('fc', CAL.compact)),
    'no style on its row: the first graph, at 24 hours (docs/adr/0016)');
  assert.equal(S.graphStyles, kept, 'no graph made');
  assert.equal(SP.addPreview(S, EMERY, 'forecast', CAL.none, '3'), null, 'a graph you do not have');
  assert.equal(SP.addPreview(S, EMERY, 'forecast', CAL.none, '7'), null, 'nor a template graph\'s slot');
});

test('a template\'s graph becomes one of yours when you edit it, named after its template', () => {
  const S = fresh(EMERY), T1 = GS.MAX_STYLES;
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, 'outdoor', '24'), 1);
  const drawn = GS.valuesOf(S, T1);
  assert.equal(GSP.adoptTemplate(S, T1), 1, 'the first free graph');
  assert.equal(GS.count(S), 2);
  assert.equal(GS.name(S, 1), 'Outdoor');
  assert.equal(S.viewStyle1, '2', 'the screen draws it');
  assert.equal(GS.exists(S, T1), false, 'the template graph gone');
  assert.deepEqual(GS.valuesOf(S, 1), drawn, 'its values as it drew them');
  // Another Outdoor: its graph is "Graph 3", Outdoor being taken.
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, 'outdoor', '24'), 2);
  assert.equal(S.viewStyle2, 't1', 'the free template graph again');
  assert.equal(GSP.adoptTemplate(S, T1), 2);
  assert.equal(GS.name(S, 2), 'Graph 3');
  assert.equal(GSP.adoptTemplate(S, T1), -1, 'no template graph left to make yours');
  // Six graphs of yours: none made, nothing changed.
  const full = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], {
    graphStyles: JSON.stringify({ names: [], styles: [null].concat([1, 2, 3, 4, 5].map(() => ({ forecastHours: '12' }))) })
  });
  assert.equal(SP.addChosen(full, EMERY, 'forecast', CAL.none, 'outdoor', '24'), 1, 'a template screen goes in all the same');
  assert.equal(GS.count(full), 6);
  const kept = JSON.stringify(full);
  assert.equal(GSP.adoptTemplate(full, T1), -1);
  assert.equal(JSON.stringify(full), kept);
});

test('Outdoor brings its feels-like line on 12 and 24 hours, not over the long span', () => {
  const S = fresh(EMERY), T1 = GS.MAX_STYLES;
  const at = (span) => GSP.templateValues(S, EMERY, 'outdoor', span);
  assert.equal(at('48').fourthLine, 'off');
  assert.equal(at('24').fourthLine, 'feels');
  assert.equal(at('12').fourthLine, 'feels');
  assert.equal(at('24').fourthLineStyle, 'line');
  assert.equal(at('24').thirdLine, 'uv', 'its UV line on every length');
  assert.equal(at('48').rainBarFrom, 'top', 'its bars from the top');
  // Added at 24 hours: its graph draws the line; the long one beside it does not.
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, 'outdoor', '24'), 1);
  assert.equal(GS.settingsFor(S, T1).fourthLine, 'feels');
  assert.equal(GS.settingsFor(S, T1).forecastHours, '24');
  assert.equal(SP.addChosen(S, EMERY, 'forecast', CAL.none, 'outdoor', '48'), 2);
  assert.equal(GS.settingsFor(S, T1 + 1).fourthLine, 'off');
  // New graph from the template: its own length, the long span, without the line.
  const N = fresh(EMERY);
  assert.equal(GSP.createGraph(N, 'outdoor', EMERY), 1);
  assert.equal(GS.settingsFor(N, 1).fourthLine, 'off');
  assert.equal(GSP.createGraph(N, 'outdoor', EMERY, { forecastHours: '12' }), 2);
  assert.equal(GS.settingsFor(N, 2).fourthLine, 'feels', 'a length given: the values at it');
});

test('six graphs of yours stop no screen; a graph that would make too many metrics cannot be added, and says why', () => {
  // Graphs 2 to 6 taken, none on a screen: a template's graph is none of them.
  const odd = { forecastHours: '12', secondaryLine: 'wind' };
  const full = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], {
    graphStyles: JSON.stringify({ names: [], styles: [null].concat(['uv', 'cloud', 'gust', 'dew_point', 'pressure']
      .map((m) => Object.assign({}, odd, { thirdLine: m }))) })
  });
  const one = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]]);
  TEMPLATE_IDS.forEach((id) => assert.equal(SP.addPreview(full, EMERY, 'forecast', CAL.none, id).why,
    SP.addPreview(one, EMERY, 'forecast', CAL.none, id).why, id + ' says what it says with one graph'));
  assert.equal(SP.addChosen(full, EMERY, 'forecast', CAL.none, 'stripes'), 1);
  assert.equal(GS.count(full), 6, 'still six');
  // The first graph draws four series already: Stripes' cloud and rain-chance stripes make six.
  const busy = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], BUSY);
  const why = SP.addPreview(busy, EMERY, 'forecast', CAL.none, 'stripes').why;
  assert.match(why, /^Also needs .*: that makes \d+ metrics on your screens. The watch can show 5\.$/);
  const kept = JSON.stringify(busy);
  assert.equal(SP.addChosen(busy, EMERY, 'forecast', CAL.none, 'stripes'), -1);
  assert.equal(JSON.stringify(busy), kept, 'no graph made');
  // So can one of yours that no screen shows yet.
  const mine = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], Object.assign({
    graphStyles: JSON.stringify({ names: [], styles: [null, { secondaryLine: 'cloud', secondaryLineStyle: 'line',
      thirdLine: 'pressure', fourthLine: 'off', fifthLine: 'off' }] })
  }, BUSY));
  assert.match(SP.addPreview(mine, EMERY, 'forecast', CAL.none, '2').why, /^Also needs Cloud cover % and Air pressure \(hPa\): that makes 6 metrics/);
  assert.equal(SP.addPreview(mine, EMERY, 'forecast', CAL.none, '1').why, '', 'the one the screens show already adds none');
  assert.equal(SP.addChosen(mine, EMERY, 'forecast', CAL.none, '2'), -1);
});

test('a watch with one graph: the Forecast screen brings its rows and keeps your graph', () => {
  const S = fresh(BASALT, { secondaryLine: 'wind' });
  assert.equal(SP.addChosen(S, BASALT, 'forecast', CAL.full), 1);
  assert.deepEqual(M.screensOf(S, BASALT)[1], atLen(P.listOf('fc', CAL.full)));
  assert.equal(S.secondaryLine, 'wind', 'the graph as it was');
  assert.equal(S.graphStyles, fresh(BASALT).graphStyles, 'no graph made');
});

// --- setup ---------------------------------------------------------------------------

test('setup\'s screens are Add a screen\'s, on a calendar', () => {
  assert.deepEqual(WS.listOf(WS.byId('health'), ''), HEALTH);
  assert.deepEqual(WS.listOf(WS.byId('radar'), '3'), P.listOf('radar', '3'));
  assert.deepEqual(WS.listOf(WS.byId('forecast2'), '2'), P.listOf('fc', '2'));
});

// --- the page --------------------------------------------------------------------------

/**
 * The Screens card's rows: [name, a ≡].
 * @param {string} html The Watchface tab's markup.
 * @returns {Array<Array>}
 */
function cardRows(html) {
  const out = [];
  const re = /<div class="ui-row scr-row" data-scr-row="\d+">(<button type="button" class="scr-grip"[^>]*>)?[\s\S]*?<span class="ui-n">([^<]*)<\/span>/g;
  let m;
  while ((m = re.exec(html))) { out.push([m[2], Boolean(m[1])]); }
  return out;
}

/**
 * A handle on the card as the browser hands it to the listeners.
 * @param {number} i The screen's place.
 * @returns {Object}
 */
function grip(i) {
  const g = { getAttribute: (n) => (n === 'data-scr-grip' ? String(i) : null), setPointerCapture() {} };
  g.closest = (sel) => (sel === '[data-scr-grip]' ? g : null);
  return g;
}

test('the Screens card: a ≡ on each screen with two or more, the line that says so, the arrow keys move', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const one = bootGeneratedPage({ provider: 'dwd' });
  assert.deepEqual(cardRows(one.scroll.innerHTML), [['Default', false]], 'one screen: nothing to move');
  assert.equal(one.scroll.innerHTML.indexOf(SP.REORDER_HINT), -1);
  const page = bootGeneratedPage(THREE);
  let html = page.scroll.innerHTML;
  assert.deepEqual(cardRows(html), [['Default', true], ['Flick 1', true], ['Flick 2', true]]);
  assert.ok(html.indexOf('<div class="ui-row ui-foot" id="scrHint">' + SP.REORDER_HINT + '</div>') !== -1);
  // No "the watch starts on the top screen": it goes without saying (the owner's, 2026-11-09).
  assert.equal(SP.REORDER_HINT, 'Each flick shows the next one. Drag\u00a0≡ to change the order.');
  assert.ok(html.indexOf('aria-label="Move Flick 1 (arrow keys)" aria-describedby="scrHint"') !== -1);
  const key = (i, k) => page.docDispatch('keydown', { key: k, target: grip(i), preventDefault() {} });
  key(1, 'ArrowUp');
  assert.deepEqual(M.screensOf(page.S, BASALT).map((l) => l[l.length - 1].k), ['health', 'fc', 'radar']);
  assert.deepEqual(cardRows(page.scroll.innerHTML).map((r) => r[0]), ['Default', 'Flick 1', 'Flick 2'],
    'the screen moved up is the Default now: each called by its place');
  key(0, 'ArrowUp');
  assert.deepEqual(M.screensOf(page.S, BASALT).map((l) => l[l.length - 1].k), ['health', 'fc', 'radar'],
    'nowhere to go above the top');
  key(0, 'ArrowDown');
  assert.deepEqual(M.screensOf(page.S, BASALT).map((l) => l[l.length - 1].k), ['fc', 'health', 'radar']);
  html = page.scroll.innerHTML;
  assert.equal(html.indexOf('ui-note'), -1, 'no reason to give');
});

test('a drag on the card moves a screen; one with no room for the clock snaps back and says why', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tall = M.compileKeys([b('strip'), b('cal', { rows: '3' }), b('fcbar'), b('radarbar'), b('fc', { size: 'fill' })], 1);
  const page = bootGeneratedPage(Object.assign({ layoutPreset: 'custom', viewCount: '2', radarMode: 'status' },
    M.compileKeys(M.screensOf(fresh(BASALT), BASALT)[0], 0), tall));
  const rows = [0, 1].map((j) => ({ style: {}, classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ top: j * 60, height: 60 }) }));
  const list = { classList: { add() {}, remove() {} }, querySelectorAll: () => rows };
  const press = (i, from, to, id) => {
    const g = grip(i);
    g.closest = (sel) => (sel === '[data-scr-grip]' ? g : sel === '.scr-list' ? list : null);
    page.docDispatch('pointerdown', { target: g, clientY: from, pointerId: id, button: 0, preventDefault() {} });
    page.docDispatch('pointermove', { clientY: to, pointerId: id });
    page.docDispatch('pointerup', { pointerId: id });
  };
  press(1, 90, 10, 1);
  assert.ok(page.scroll.innerHTML.indexOf('<div class="ui-note" role="status">Flick 1' + SP.NO_ROOM_FOR_CLOCK + '</div>') !== -1);
  assert.deepEqual(M.screensOf(page.S, BASALT)[1].map((x) => x.k), ['strip', 'cal', 'fcbar', 'radarbar', 'fc'], 'nothing moved');
  t.mock.timers.tick(4000);
  assert.equal(page.scroll.innerHTML.indexOf('ui-note'), -1, 'the note goes after four seconds');
  // The Default dragged below it: the tall one would be the top screen again, the same reason.
  press(0, 30, 110, 2);
  assert.ok(page.scroll.innerHTML.indexOf('Flick 1' + SP.NO_ROOM_FOR_CLOCK) !== -1);
  // A screen that fits with the clock moves.
  const ok = bootGeneratedPage(THREE);
  const rows3 = [0, 1, 2].map((j) => ({ style: {}, classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ top: j * 60, height: 60 }) }));
  const list3 = { classList: { add() {}, remove() {} }, querySelectorAll: () => rows3 };
  const g = grip(2);
  g.closest = (sel) => (sel === '[data-scr-grip]' ? g : sel === '.scr-list' ? list3 : null);
  ok.docDispatch('pointerdown', { target: g, clientY: 150, pointerId: 3, button: 0, preventDefault() {} });
  ok.docDispatch('pointermove', { clientY: 10, pointerId: 3 });
  ok.docDispatch('pointerup', { pointerId: 3 });
  assert.deepEqual(M.screensOf(ok.S, BASALT).map((l) => l[l.length - 1].k), ['radar', 'fc', 'health']);
});

/**
 * Add a screen's cards: [id, calendar, name, what a screen reader hears after it, the line under
 * it (Blank's, or the template whose graph the card brings)].
 * @param {string} body The overlay's body.
 * @returns {Array<Array<string>>}
 */
function sheetCards(body) {
  const re = /<button type="button" class="sa-card(?: sa-wide)?" data-se="pick" data-id="([^"]*)" data-cal="([^"]*)"><span class="sa-pic" aria-hidden="true" data-sa-pic="sa-\1-[^"]*">[\s\S]*?<\/span><span class="sa-txt"><span class="sa-n">([^<]*)(?:<span class="sr-only">, ([^<]*)<\/span>)?<\/span>(?:<span class="sa-d">([^<]*)<\/span>)?<\/span><\/button>/g;
  return [...body.matchAll(re)].map((m) => [m[1], m[2], m[3], m[4] || '', m[5] || '']);
}

/**
 * Add a screen's pictures as the sheet opens: [the place it is drawn into, its markup].
 * @param {string} body The overlay's body.
 * @returns {Array<Array<string>>}
 */
function sheetPictures(body) {
  return [...body.matchAll(/<span class="sa-pic" aria-hidden="true" data-sa-pic="([^"]+)">(<svg[\s\S]*?<\/svg>)<\/span><span class="sa-txt">/g)]
    .map((m) => [m[1], m[2]]);
}

/**
 * A segmented row of the picked screen: [label, value, on, off] per segment.
 * @param {string} html Its markup.
 * @param {string} act 'acal' | 'aspan'.
 * @returns {Array<Array>}
 */
function segments(html, act) {
  const re = new RegExp('<button type="button" data-se="' + act + '" data-v="([^"]*)"( class="on")? aria-pressed="(true|false)"( disabled)?>([^<]*)</button>', 'g');
  return [...html.matchAll(re)].map((m) => [m[5], m[1], Boolean(m[2]), Boolean(m[4])]);
}

/**
 * Add a screen's roll as it was drawn (screens-page.js drawRoll: once while it is open, with the
 * first screen picked that has a forecast graph): '' before.
 * @param {Object} ed The overlay.
 * @returns {string}
 */
function reel(ed) {
  return ed.querySelector('[data-sa-roll]').innerHTML;
}

/**
 * Whether Add a screen shows a picked screen, over its cards; and whether that screen shows the
 * roll.
 * @param {Object} ed The overlay.
 * @returns {Array<boolean>} [the picked screen, its roll]
 */
function pickShown(ed) {
  return [ed.querySelector('[data-sa-pick]').style.display !== 'none',
    ed.querySelector('[data-sa-rollwrap]').style.display !== 'none'];
}

/**
 * Whether a graph in the roll is marked picked, as a pick after it was drawn marks it
 * (screens-page.js markRoll): null for one no pick has marked since.
 * @param {Object} ed The overlay.
 * @param {string} v The graph's value.
 * @returns {?string} its aria-pressed
 */
function marked(ed, v) {
  return ed.querySelector('[data-sa-roll]').querySelector('[data-sa-g="' + v + '"]').getAttribute('aria-pressed');
}

/**
 * One of the picked screen's places (screens-page.js renderPick): 'big' its picture, 'sel' its
 * legend, 'foot' its choices and Add screen.
 * @param {Object} ed The overlay.
 * @param {string} name The place.
 * @returns {string}
 */
function part(ed, name) {
  return ed.querySelector('[data-sa-' + name + ']').innerHTML;
}

/**
 * The picked screen's legend: its rows by name, then what the weather service leaves out as
 * "! note".
 * @param {Object} ed The overlay.
 * @returns {Array<string>}
 */
function legend(ed) {
  return [...part(ed, 'sel').matchAll(/<span class="sl-n">([^<]*)<\/span>|<div class="sa-gap">([^<]*)<\/div>/g)]
    .map((m) => (m[2] !== undefined ? '! ' + m[2] : m[1]));
}

/**
 * The graph on the picked screen: its name, as the screen's picture names it to a screen reader
 * (on the page it shows once, under its picture in the roll), and whose it is, as the roll says
 * under that name; null without a roll.
 * @param {Object} ed The overlay.
 * @returns {?Array<string>}
 */
function graphName(ed) {
  const name = /^<div class="sa-big" role="img" aria-label="[^",:]*, ([^":]*):/.exec(part(ed, 'big'));
  const it = name && roll(reel(ed)).find((x) => x[1] === name[1]);
  return it ? [it[1], it[3]] : null;
}

/**
 * The roll's graphs as it was drawn: [value, name, picked, whose].
 * @param {string} html The roll (reel).
 * @returns {Array<Array>}
 */
function roll(html) {
  return [...html.matchAll(/<button type="button" class="sa-g( on)?" data-se="agraph" data-sa-g="([^"]*)" data-v="[^"]*" aria-pressed="(?:true|false)"><span class="sa-th"[^>]*>[\s\S]*?<\/span><span class="sa-gn">([^<]*)<\/span><span class="sa-gt">([^<]*)<\/span><\/button>/g)]
    .map((m) => [m[2], m[3], Boolean(m[1]), m[4]]);
}

/**
 * Whether Add a screen shows its cards: they stay drawn under a picked screen, hidden.
 * @param {Object} ed The overlay.
 * @returns {boolean}
 */
function cardsShown(ed) {
  return ed.querySelector('[data-sa-cards]').style.display !== 'none';
}

const TEMPLATE_FINE = '<div class="sa-fine">A template’s graph becomes one of your graphs only when you edit its lines, rain bars, '
  + 'or colors.</div>';

test('+ Add screen opens Add a screen: Blank first, then the forecast screen on each calendar, then the other screens', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor(), head = ed.querySelector('[data-se-head]'), bodyEl = ed.querySelector('[data-se-body]');
  // A dialog's header (ui.js header): ‹, the kicker over the title, no Done (nothing to be done).
  assert.ok(head.innerHTML.indexOf('<button type="button" class="dlg-x" data-se="close" aria-label="Back">&#8249;</button>')
    !== -1, '‹ closes it');
  assert.ok(head.innerHTML.indexOf('<span class="dlg-kick">Screens</span>') !== -1, 'where it opened from');
  assert.ok(head.innerHTML.indexOf('id="seTitle">Add a screen</span></span></div></div>') !== -1, 'titled, no pencil');
  const body = bodyEl.innerHTML;
  // The owner's, 2026-11-10: the layout first, then its graph; Blank still the first; 11 Dec: a group
  // for each graph, to show the combinations, and in each "no calendar options should come last...
  // first compact and then daily summary in the columns layouts".
  assert.deepEqual(sheetCards(body), [['blank', '', 'Blank', '', 'The Watch bar and the clock. You add the rest.'],
    ['forecast', '2', 'Compact calendar', '', ''], ['dayTop', '', 'Daily summary above the clock', '', 'Clean'],
    ['dayTopNoStrip', '', 'Daily summary above the clock', '', 'Clean, bold values, no Watch bar'],
    ['forecast', '3', 'Full calendar', '', ''], ['forecast', 'dense', 'Dense', 'compact calendar and radar bar', ''],
    ['forecast', '', 'No calendar', '', ''],
    ['days3Cal', '2', 'Compact calendar', '', 'Clean'],
    ['days3Under', '', 'Daily summary under the graph', '', 'Clean'],
    ['days3UnderStripes', '', 'Daily summary under the graph', '', 'Stripes'],
    ['days3UnderStripesBottom', '', 'Daily summary under the graph', '', 'Stripes, bars from the bottom'],
    ['days3UnderNoWeekdays', '', 'Daily summary under the graph', '', 'Clean, no weekdays'],
    ['days3UnderNoBold', '', 'Daily summary under the graph', '', 'Clean, no bold values'],
    ['days3Top', '', 'Daily summary above the clock', '', 'Clean'],
    ['days3Cal', '3', 'Full calendar', '', 'Clean'],
    ['days5Cal', '2', 'Compact calendar', '', 'Clean'],
    ['days5Over', '', 'Daily summary over the graph', '', 'Clean'],
    ['days5OverStripes', '', 'Daily summary over the graph', '', 'Stripes, no weekdays'],
    ['days5OverStripesBottom', '', 'Daily summary over the graph', '', 'Stripes, bars from the bottom'],
    ['days5OverRain', '', 'Daily summary over the graph', '', 'Stripes without clouds'],
    ['days5OverNoWeekdays', '', 'Daily summary over the graph', '', 'Clean, no weekdays'],
    ['days5OverStacked', '', 'Daily summary over the graph', '', 'Clean, no icons, stacked bold values'],
    ['days5OverHealthBar', '', 'Daily summary over the graph', '', 'Clean, Health bar at the top'],
    ['days5OverHealthBarIcons', '', 'Daily summary over the graph', '', 'Clean, Health bar at the top, weather icons'],
    ['days5Top', '', 'Daily summary above the clock', '', 'Clean'],
    ['days5Cal', '3', 'Full calendar', '', 'Clean'],
    ['radar', '2', 'Compact calendar', '', ''], ['radar', '', 'No calendar', '', ''],
    ['radarfc', '', 'Rain radar above the clock', '', ''], ['radarUnder', '', 'Rain radar under the clock', '', ''],
    ['radarfcBar', '', 'Rain radar and its bar above the clock', '', ''],
    ['health', '2', 'Compact calendar', '', ''], ['health', '', 'No calendar', '', ''],
    ['healthfc', '', 'Health graph above the clock', '', ''], ['healthUnder', '', 'Health graph under the clock', '', ''],
    ['healthBarUnder', '', 'Health bar under the graph', '', '']]);
  assert.match(body, /^<div data-sa-cards><div class="sa-group"><button type="button" class="sa-card sa-wide" data-se="pick" data-id="blank"/,
    'Blank across the top, under no heading');
  // Each heading over its cards, in a row of them that scrolls sideways.
  assert.deepEqual([...body.matchAll(/<div class="sa-group" role="group" aria-labelledby="saGrp-([a-z0-9]+)"><span class="ui-cap" id="saGrp-\1">([^<]*)<\/span><div class="sa-rail"><button/g)]
    .map((m) => [m[1], m[2]]), [['day', '24-hour forecast'], ['days3', '3-day forecast'], ['days5', '5-day forecast'],
    ['radar', 'Rain radar'], ['health', 'Health']]);
  // It opens at once: Blank's picture and the first two of each row drawn, the others a moment later
  // (the test after the next).
  const pics = sheetPictures(body);
  assert.equal(pics.length, 36, 'a picture for every card');
  assert.equal(pics.filter((m) => m[1].length > 3000).length, 11, 'Blank\'s and the first two of each row');
  assert.ok(body.indexOf('<div class="sa-fine">A card with a template’s name under it brings that template’s graph. For the '
    + 'other cards, you pick the forecast graph next: one of yours or a template. Your status bars keep what they show.</div>')
    !== -1);
  // A layout: its screen big, the roll under it (your graph, then the templates), yours picked.
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '2' });
  assert.equal(page.S.viewCount, '1', 'nothing added yet');
  assert.ok(head.innerHTML.indexOf('<button type="button" class="dlg-x" data-se="addback" aria-label="Back">') !== -1,
    '‹ goes back to the cards');
  assert.ok(head.innerHTML.indexOf('<span class="dlg-kick">Add a screen</span>') !== -1);
  assert.ok(head.innerHTML.indexOf('id="seTitle">Compact calendar</span>') !== -1, 'titled by its layout');
  assert.equal(cardsShown(ed), false, 'the cards hidden under it');
  assert.deepEqual(pickShown(ed), [true, true], 'the screen picked over them, with its roll');
  const drawn = reel(ed);
  assert.deepEqual(roll(drawn), [['1', 'Graph 1', true, 'Your graph']]
    .concat(TEMPLATE_IDS.map((id) => [id, WF.lookOf(id).label, false, 'Template'])), 'each graph says whose it is');
  assert.ok(drawn.indexOf('</button><span class="sa-sep" aria-hidden="true"></span><button type="button" class="sa-g" '
    + 'data-se="agraph" data-sa-g="classic"') !== -1, 'a line between yours and the templates');
  assert.ok(body.indexOf('<div class="sa-roll" role="group" aria-label="Graph" data-sa-rollwrap><span class="sa-caret" '
    + 'aria-hidden="true"></span><div class="sa-reel" data-sa-roll></div></div>') !== -1, 'the red mark over its middle');
  assert.ok(body.indexOf('data-sa-big></div><div class="sa-roll"') !== -1, 'right under the screen\'s picture');
  assert.match(part(ed, 'big'), /^<div class="sa-big" role="img" aria-label="Compact calendar, Graph 1: [^"]*Calendar \(2 rows\)[^"]*"><svg/,
    'its picture says its calendar and its graph');
  assert.deepEqual(graphName(ed), ['Graph 1', 'Your graph']);
  assert.equal(part(ed, 'sel').indexOf('Graph 1'), -1, 'its name once: under its picture in the roll');
  assert.deepEqual(legend(ed), ['Temperature', 'Rain chance', 'Rain']);
  // Your graph at the screen's own length (docs/adr/0016): every length, 24 hours picked (a graph
  // newly put on a screen), the days too.
  let foot = part(ed, 'foot');
  assert.deepEqual(segments(foot, 'aspan'), [['12 h', '12', false, false], ['24 h', '24', true, false],
    ['66 h', '48', false, false], ['3 days', '72', false, false], ['5 days', '120', false, false]]);
  assert.equal(foot.indexOf('sa-gap'), -1, 'nothing to say about it');
  assert.ok(foot.indexOf('<button type="button" class="sa-add" data-se="addnow">Add screen</button>') !== -1);
  assert.equal(foot.indexOf('sa-fine'), -1);
  const at24 = part(ed, 'big');
  page.tapEditor({ se: 'aspan', v: '120' });
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[2]), [false, false, false, false, true], 'a tap picks it');
  assert.notEqual(part(ed, 'big'), at24, 'and the picture draws it');
  assert.equal(page.S.viewCount, '1', 'nothing added yet');
  // A template in the roll: its graph on the screen, at its own length, which can be picked.
  page.tapEditor({ se: 'agraph', v: 'clean' });
  assert.deepEqual(graphName(ed), ['Clean', 'Template']);
  assert.equal(part(ed, 'sel').indexOf('Clean'), -1, 'a template\'s name once too');
  assert.ok(head.innerHTML.indexOf('id="seTitle">Compact calendar</span>') !== -1, 'the layout\'s name stays');
  assert.equal(reel(ed), drawn, 'the roll stays as drawn: it may be rolling');
  assert.deepEqual([marked(ed, '1'), marked(ed, 'clean')], ['false', 'true'], 'Clean marked in it');
  foot = part(ed, 'foot');
  assert.deepEqual(segments(foot, 'aspan'), [['12 h', '12', false, false], ['24 h', '24', false, false],
    ['66 h', '48', true, false]], 'its own length');
  assert.ok(foot.endsWith(TEMPLATE_FINE), 'what a template is');
  page.tapEditor({ se: 'aspan', v: '24' });
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[2]), [false, true, false]);
  // Add screen: the screen goes in after the others, its editor next.
  page.tapEditor({ se: 'addnow' });
  assert.equal(page.S.viewStyle1, 't1', 'its template\'s graph');
  assert.equal(GS.settingsFor(GSP.normalize(page.S), GS.MAX_STYLES).forecastHours, '24');
  assert.deepEqual(M.screensOf(page.S, EMERY)[1], [b('strip'), b('cal', { rows: '2' }), b('clock'), b('fcbar'),
    b('fc', { size: 'fill', style: 't1', len: '24', forecastAxisNumbers: 'graph', gridLines: false, gridValues: 'auto',
      dayNightShading: true })], 'the compact calendar, at the length picked, Clean\'s display the screen\'s own (docs/adr/0017)');
  assert.ok(head.innerHTML.indexOf('id="seTitle">Flick 1</span></span>') !== -1, 'its editor, called by its place, no pencil');
  assert.ok(head.innerHTML.indexOf('<button type="button" class="dlg-done" data-se="close">Done</button>') !== -1, 'Done');
  page.tapEditor({ se: 'close' });
  assert.ok(page.scroll.innerHTML.indexOf('<span class="ui-n">Flick 1</span>') !== -1, 'the card calls it by its place');
});

test('Add a screen opens at once: Blank\'s picture and the first two of each row drawn, the others a few a frame after', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor(), pics = sheetPictures(ed.querySelector('[data-se-body]').innerHTML);
  const now = pics.filter((m) => m[1].length > 3000).map((m) => m[0]);
  assert.deepEqual(now, ['sa-blank-0-', 'sa-forecast-2-', 'sa-dayTop-0-', 'sa-days3Cal-2-', 'sa-days3Under-0-',
    'sa-days5Cal-2-', 'sa-days5Over-0-', 'sa-radar-2-', 'sa-radar-0-', 'sa-health-2-', 'sa-health-0-']);
  const later = pics.map((m) => m[0]).filter((tag) => now.indexOf(tag) === -1);
  const frame = (svg) => /^<svg[^>]*viewBox="([^"]*)"/.exec(svg)[1];
  assert.ok(pics.filter((m) => later.indexOf(m[0]) !== -1).every((m) => /^<svg[^>]*><rect[^>]*><\/rect><\/svg>$/.test(m[1])
    && frame(m[1]) === frame(pics[0][1])), 'the others hold their ground, the size a picture takes');
  const drawn = (tag) => ed.querySelector('[data-sa-pic="' + tag + '"]').innerHTML.length > 3000;
  assert.ok(!later.some(drawn), 'not yet');
  t.mock.timers.tick(16);
  assert.deepEqual(later.filter(drawn), later.slice(0, 3), 'three a frame, in the sheet\'s order');
  let steps = 1;
  for (; steps < 20 && !later.every(drawn); steps++) { t.mock.timers.tick(16); }
  assert.equal(steps, 9, 'then the rest: 25 in 9 frames');
  assert.ok(later.every((tag) => ed.querySelector('[data-sa-pic="' + tag + '"]').innerHTML.indexOf(tag) !== -1),
    'each its own card\'s picture');
  // A step for a sheet closed since draws nothing.
  page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() {} });
  page.tapAction('addScreen');
  const again = page.editor();
  page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() {} });
  assert.equal(page.editor(), null);
  for (let i = 0; i < 6; i++) { t.mock.timers.tick(16); }
  assert.ok(!later.some((tag) => again.querySelector('[data-sa-pic="' + tag + '"]').innerHTML), 'closed: nothing drawn into it');
});

test('Change layout drawn anew: the pictures left over from its last drawing never go into the new one', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 1);
  page.tapEditor({ se: 'relayout' });
  page.tapEditor({ se: 'relayoutback' });
  page.tapEditor({ se: 'relayout' });
  // Health graph under the clock, the last of its row: drawn after the sheet opens, by the drawing
  // that shows.
  const place = page.editor().querySelector('[data-sa-pic="sa-healthUnder-0-"]');
  let writes = 0, html = '';
  Object.defineProperty(place, 'innerHTML', { get: () => html, set: (v) => { html = v; writes += 1; } });
  for (let i = 0; i < 10; i++) { t.mock.timers.tick(16); }
  assert.equal(writes, 1, 'drawn once');
  assert.ok(html.length > 3000);
});

test('a card with a graph of its own: no roll, no length, its template named; Add screen and Change layout bring its graph', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'days5OverRain', cal: '' });
  assert.ok(ed.querySelector('[data-se-head]').innerHTML.indexOf('id="seTitle">Daily summary over the graph</span>') !== -1,
    'titled by its card');
  assert.deepEqual(pickShown(ed), [true, false], 'no roll: it brings its graph');
  assert.equal(reel(ed), '', 'nor drawn');
  assert.match(part(ed, 'big'), /^<div class="sa-big" role="img" aria-label="Daily summary over the graph, Stripes without clouds: Watch bar, Clock, Daily summary, Forecast, Forecast bar"><svg/,
    'its picture names its graph and its rows');
  assert.deepEqual(legend(ed), ['Temperature', 'Rain chance', 'Feels like', 'Rain'], 'no clouds');
  const foot = part(ed, 'foot');
  assert.deepEqual([segments(foot, 'aspan'), segments(foot, 'acal')], [[], []], 'its own length, no calendar to pick');
  assert.ok(foot.endsWith(TEMPLATE_FINE), 'a template\'s graph, as one picked in the roll');
  page.tapEditor({ se: 'addnow' });
  assert.equal(page.S.viewStyle1, 't1');
  const graph = GS.settingsFor(GSP.normalize(page.S), GS.MAX_STYLES);
  assert.deepEqual([graph.forecastHours, graph.secondaryLine, graph.thirdLine, graph.rainBarColor], ['120', 'precip_prob', 'off',
    'multicolor']);
  assert.ok(page.editor().querySelector('[data-se-body]').innerHTML.indexOf('<span class="se-name">Stripes</span>') !== -1,
    'its graph in the editor by its template\'s name');
  // Change layout to the 3-day forecast on the full calendar: the screen keeps its place, the graph
  // its last layout brought goes.
  page.tapEditor({ se: 'relayout' });
  page.tapEditor({ se: 'pick', id: 'days3Cal', cal: '3' });
  assert.deepEqual(pickShown(ed), [true, false]);
  page.tapEditor({ se: 'addnow' });
  assert.deepEqual(M.screensOf(page.S, EMERY)[1], [b('strip'), b('cal', { rows: '3' }), b('clock'), b('fcbar'),
    b('fc', { size: 'fill', style: 't1', len: '72', ...SHOWN_5, [AXIS.KEYS.numbers]: 'graph' })]);
  assert.deepEqual(GS.parse(page.S).looks.slice(GS.MAX_STYLES), ['clean', '', ''], 'Stripes\' graph gone, Clean\'s in its slot');
  assert.equal(GD.ofScreen(page.S, 1)[AXIS.KEYS.numbers], 'graph', 'the 3-day High and low, the screen\'s');
});

test('a Rain radar card says it hangs the radar\'s bars from the top on all your screens, while yours stand on the bottom', () => {
  const NOTE = '<div class="sa-fine">The rain radar draws its bars from the top on all your screens.</div>';
  // An existing install's radar, its bars on the bottom: the note under Add screen, and Add screen
  // hangs them.
  const page = bootGeneratedPage({ provider: 'dwd', radarBarFrom: 'bottom' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'radar', cal: '' });
  assert.ok(part(ed, 'foot').indexOf('data-se="addnow">Add screen</button>' + NOTE) !== -1, 'under Add screen');
  page.tapEditor({ se: 'addback' });
  page.tapEditor({ se: 'pick', id: 'radarfc', cal: '' });
  page.tapEditor({ se: 'agraph', v: 'clean' });
  assert.ok(part(ed, 'foot').endsWith('Add screen</button>' + NOTE + TEMPLATE_FINE), 'over what a template is');
  page.tapEditor({ se: 'addback' });
  ['health', 'forecast'].forEach((id) => {
    page.tapEditor({ se: 'pick', id, cal: '' });
    assert.equal(part(ed, 'foot').indexOf(NOTE), -1, id + ': none');
    page.tapEditor({ se: 'addback' });
  });
  page.tapEditor({ se: 'pick', id: 'radar', cal: '' });
  page.tapEditor({ se: 'addnow' });
  assert.equal(page.S.radarBarFrom, 'top', 'the radar\'s bars from the top, for every screen');
  // Change layout says it too.
  page.tapEditor({ se: 'relayout' });
  page.tapEditor({ se: 'pick', id: 'radarUnder', cal: '' });
  assert.equal(part(page.editor(), 'foot').indexOf(NOTE), -1, 'nothing to change now');
  const other = bootGeneratedPage(Object.assign({ radarBarFrom: 'bottom' }, THREE));
  other.tapAction('openScreen', 1);
  other.tapEditor({ se: 'relayout' });
  other.tapEditor({ se: 'pick', id: 'radarUnder', cal: '' });
  assert.ok(part(other.editor(), 'foot').indexOf('data-se="addnow">Use this layout</button>' + NOTE) !== -1);
  other.tapEditor({ se: 'addnow' });
  assert.equal(other.S.radarBarFrom, 'top');
  // A new install's radar hangs them already: nothing to say.
  const newInstall = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  assert.equal(newInstall.S.radarBarFrom, 'top', 'premise: a new install\'s');
  newInstall.tapAction('addScreen');
  newInstall.tapEditor({ se: 'pick', id: 'radar', cal: '' });
  assert.equal(part(newInstall.editor(), 'foot').indexOf(NOTE), -1);
});

test('Blank goes in at once, the Watch bar and the clock, its editor next', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'blank', cal: '' });
  assert.equal(page.S.viewCount, '2');
  assert.deepEqual(M.screensOf(page.S, EMERY)[1], [b('strip'), b('clock')]);
  const head = page.editor().querySelector('[data-se-head]').innerHTML;
  assert.ok(head.indexOf('id="seTitle">Flick 1</span></span>') !== -1, 'its editor, by its place\'s name');
  assert.equal(page.S.graphStyles, fresh(EMERY).graphStyles, 'no graph made');
});

test('the roll is drawn once while it is open: the graphs beside the one picked at once, the others a few a frame after it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'health', cal: '' });
  assert.deepEqual([reel(ed), pickShown(ed)], ['', [true, false]], 'none for a screen without a forecast graph');
  page.tapEditor({ se: 'addback' });
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  const pics = [...reel(ed).matchAll(/<span class="sa-th" aria-hidden="true" data-sa-th="([^"]+)">(<svg[\s\S]*?<\/svg>)<\/span><span class="sa-gn">/g)];
  assert.equal(pics.length, 1 + TEMPLATE_IDS.length);
  assert.deepEqual(pics.filter((m) => m[2].length > 3000).map((m) => m[1]), ['1', 'classic', 'clean'],
    'the one picked and the two beside it');
  assert.ok(pics.filter((m) => m[2].length <= 3000).every((m) => /^<svg[^>]*><rect[^>]*><\/rect><\/svg>$/.test(m[2])),
    'the others their ground, the size a picture takes');
  const drawn = (v) => ed.querySelector('[data-sa-th="' + v + '"]').innerHTML.length > 3000;
  assert.ok(!TEMPLATE_IDS.some(drawn), 'not yet');
  t.mock.timers.tick(16);
  assert.deepEqual(TEMPLATE_IDS.filter(drawn), ['stripes', 'simple', 'rain'], 'three a frame, nearest first');
  // Back to the cards: the rest go on into their places, which stay, hidden.
  page.tapEditor({ se: 'addback' });
  assert.deepEqual(pickShown(ed)[0], false);
  let steps = 1;
  for (; steps < 20 && !TEMPLATE_IDS.slice(2).every(drawn); steps++) { t.mock.timers.tick(16); }
  assert.equal(steps, 5, 'then the rest');
  // Another layout, Health or a screen of two graphs: the roll as it is, hidden where it has no use;
  // a layout picked anew has its graph put back in the middle (Sky 1000 px in, the roll 390 wide).
  const strip = ed.querySelector('[data-sa-roll]'), sky = strip.querySelector('[data-sa-g="sky"]');
  Object.assign(strip, { clientWidth: 390, scrollLeft: 0 });
  Object.assign(sky, { offsetLeft: 1000, offsetWidth: 156 });
  let writes = 0, html = strip.innerHTML;
  Object.defineProperty(strip, 'innerHTML', { get: () => html, set: (v) => { html = v; writes += 1; } });
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '3' });
  page.tapEditor({ se: 'agraph', v: 'sky' });
  assert.equal(strip.scrollLeft, 883, 'Sky rolled to the middle');
  page.tapEditor({ se: 'addback' });
  strip.scrollLeft = 0;
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '2' });
  assert.equal(strip.scrollLeft, 883, 'in the middle again');
  assert.deepEqual(pickShown(ed), [true, true]);
  page.tapEditor({ se: 'addback' });
  page.tapEditor({ se: 'pick', id: 'health', cal: '' });
  assert.deepEqual(pickShown(ed), [true, false], 'Health: no roll');
  page.tapEditor({ se: 'addback' });
  page.tapEditor({ se: 'pick', id: 'radarfc', cal: '' });
  assert.deepEqual(pickShown(ed), [true, true], 'the radar over a forecast graph: the roll again');
  assert.equal(writes, 0, 'never drawn anew');
});

test('the roll\'s graphs draw no legend: the legend shows once, under the row', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  for (let i = 0; i < 5; i++) { t.mock.timers.tick(16); }
  // Every picture: those drawn with the roll, and those drawn into their places after it.
  const inline = new Map([...reel(ed).matchAll(/data-sa-th="([^"]+)">(<svg[\s\S]*?<\/svg>)<\/span><span class="sa-gn">/g)]
    .map((m) => [m[1], m[2]]));
  const pics = ['1'].concat(TEMPLATE_IDS).map((v) => [v, ed.querySelector('[data-sa-th="' + v + '"]').innerHTML || inline.get(v)]);
  assert.ok(pics.every((m) => m[1].length > 3000), 'all drawn');
  const label = />(Temp|Precip %|Cloud %|Wind|Gust|UV|Pressure|Feels|Dew|Rain)<\/text>/;
  assert.deepEqual(pics.filter((m) => label.test(m[1])).map((m) => m[0]), [], 'no legend in the roll');
  const tall = (svg) => Number(/viewBox="(?:\S+ ){3}(\S+)"/.exec(svg)[1]);
  const heights = new Set(pics.map((m) => tall(m[1])));
  assert.equal(heights.size, 1, 'every picture one height');
  const pickers = pics.map((m) => GSP.valuePicture(page.S, EMERY, m[0], {}, 'gs-' + m[0]));
  assert.equal(pickers.filter((svg) => !label.test(svg)).length, 0, 'the same graphs keep theirs in the pickers');
  assert.ok([...heights][0] < Math.min(...pickers.map(tall)), 'no room kept for one: the frame ends under the hours');
  assert.deepEqual(legend(ed), ['Temperature', 'Rain chance', 'Rain'], 'under the row: the picked graph\'s');
});

test('the roll: the graph a scroll settles on is picked; a tap rolls one to the middle; the arrow keys pick the next', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  // The roll as the WebView lays it out: the graphs 168 px apart, the middle at 195 px.
  const strip = ed.querySelector('[data-sa-roll]'), ids = roll(reel(ed)).map((x) => x[0]);
  let centre = '1';
  strip.getBoundingClientRect = () => ({ left: 0, width: 390 });
  strip.querySelectorAll = () => ids.map((v, x) => ({ getAttribute: () => v,
    getBoundingClientRect: () => ({ left: 117 + (x - ids.indexOf(centre)) * 168, width: 156 }) }));
  // A WebView without scrollend: the roll is at rest 150 ms after its last scroll.
  const scroll = (v, ms) => { centre = v; strip.dispatch('scroll', {}); t.mock.timers.tick(ms); };
  const settle = (v) => scroll(v, 150);
  // Nothing is picked while the roll moves (the owner, 11 Dec: "the columns scroll really slow when
  // swiping fast"; a graph marked mid-fling cut Chrome's fling short, ADR 0018): each scroll puts
  // the pick off, a frame, then a moment, and the graphs it passes stay unpicked.
  scroll('wind', 16);
  scroll('meteogram', 100);
  scroll('storm', 149);
  assert.deepEqual(graphName(ed), ['Graph 1', 'Your graph'], 'still rolling: past Wind and Meteogram, onto Storm');
  assert.deepEqual([marked(ed, 'wind'), marked(ed, 'meteogram'), marked(ed, 'storm')], [null, null, null], 'none marked');
  t.mock.timers.tick(1);
  assert.deepEqual(graphName(ed), ['Storm', 'Template'], 'at rest: the graph in the middle is the one on the screen');
  assert.equal(marked(ed, 'storm'), 'true');
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[2]), [false, true, false], 'at its own length: 24 h');
  page.tapEditor({ se: 'aspan', v: '12' });
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[2]), [true, false, false]);
  // A tap picks at once; the graphs the roll passes on its way there stay unpicked.
  page.tapEditor({ se: 'agraph', v: 'meteogram' });
  assert.deepEqual(graphName(ed), ['Meteogram', 'Template']);
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[2]), [false, false, true],
    'its own length, 66 h, not the one picked for Storm');
  settle('pressure');
  assert.equal(graphName(ed)[0], 'Meteogram', 'passing Pressure');
  settle('meteogram');
  settle('pressure');
  assert.equal(graphName(ed)[0], 'Pressure', 'arrived: the roll picks again');
  // A tap whose roll is cut short: the roll picks again after a moment.
  page.tapEditor({ se: 'agraph', v: 'classic' });
  settle('wind');
  assert.equal(graphName(ed)[0], 'Classic');
  t.mock.timers.tick(700);
  settle('wind');
  assert.equal(graphName(ed)[0], 'Wind');
  // The arrow keys on a graph in the roll: the one beside it, the focus along.
  const key = (k, v) => page.docDispatch('keydown', { key: k, preventDefault() {},
    target: { closest: (sel) => (sel === '[data-sa-g]' ? { getAttribute: () => v } : null) } });
  key('ArrowRight', 'wind');
  assert.equal(graphName(ed)[0], 'Storm');
  assert.ok(ed.querySelector('[data-sa-g="storm"]').focuses > 0, 'the focus goes along');
  key('ArrowLeft', '1');
  assert.equal(graphName(ed)[0], 'Storm', 'nothing before the first');
  key('ArrowLeft', 'classic');
  assert.deepEqual(graphName(ed), ['Graph 1', 'Your graph']);
});

test('the roll in a WebView that tells when a scroll comes to rest: it picks at scrollend, and a scroll alone picks nothing', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  const strip = ed.querySelector('[data-sa-roll]'), ids = roll(reel(ed)).map((x) => x[0]);
  let centre = '1';
  strip.onscrollend = null;
  strip.getBoundingClientRect = () => ({ left: 0, width: 390 });
  strip.querySelectorAll = () => ids.map((v, x) => ({ getAttribute: () => v,
    getBoundingClientRect: () => ({ left: 117 + (x - ids.indexOf(centre)) * 168, width: 156 }) }));
  centre = 'storm';
  strip.dispatch('scroll', {});
  t.mock.timers.tick(2000);
  assert.deepEqual(graphName(ed), ['Graph 1', 'Your graph'], 'its scrolls set no timer: the WebView says when it rests');
  strip.dispatch('scrollend', {});
  assert.deepEqual(graphName(ed), ['Storm', 'Template'], 'at rest');
  // A tap's graph rolling to the middle: a rest short of it is passed over (ROLL_MS), its own picks
  // nothing new.
  page.tapEditor({ se: 'agraph', v: 'meteogram' });
  centre = 'pressure';
  strip.dispatch('scrollend', {});
  assert.equal(graphName(ed)[0], 'Meteogram', 'a rest short of it, while it rolls');
  centre = 'meteogram';
  strip.dispatch('scrollend', {});
  assert.equal(graphName(ed)[0], 'Meteogram');
  centre = 'pressure';
  strip.dispatch('scrollend', {});
  assert.equal(graphName(ed)[0], 'Pressure', 'arrived: the roll picks again');
});

test('while the editor covers the page, the page\'s own animations under it pause (body.se-open)', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  const on = new Set();
  page.window.document.body.classList = { add: (c) => on.add(c), remove: (c) => on.delete(c), contains: (c) => on.has(c) };
  page.tapAction('addScreen');
  assert.deepEqual([...on], ['se-open'], 'Add a screen open');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '2' });
  page.tapEditor({ se: 'addnow' });
  assert.deepEqual([...on], ['se-open'], 'on to the screen it added, in its editor');
  page.tapEditor({ se: 'close' });
  assert.deepEqual([...on], [], 'closed: they go on');
  page.tapAction('addScreen');
  page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() {} });
  assert.equal(page.editor(), null, 'premise: Escape closed it');
  assert.deepEqual([...on], [], 'closed by Escape');
  // The rule: every animation in the header, the page and its tabs, not the editor's own or a
  // dialog's (#modal), whose entrance would stay at its first frame.
  const rule = /(?:^|\})([^{}]*)\{animation-play-state:paused!important\}/.exec(SP.CSS);
  assert.ok(rule, 'the rule');
  assert.deepEqual(rule[1].split(','), ['body.se-open>.topbar *', 'body.se-open>#scroll *', 'body.se-open>#tabs *']);
});

test('a touch on Add a screen\'s rows waits for no listener: the Weather tab\'s touch listeners are on only while it shows', () => {
  // The owner, 11 Dec: "the scrolling inside the layout columns still is slow". On the document, a
  // touchstart or touchmove listener that says passive: false (one that doesn't is passive there,
  // Chrome 56 on) makes the WebView hand every touch on the page to the main thread and wait for it
  // before a row scrolls. The Weather tab's pan and pull need theirs (they preventDefault the
  // move); nothing else on the page does (ADR 0018).
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  const cancels = (l) => Boolean(l.opts && typeof l.opts === 'object' && l.opts.passive === false);
  const touch = () => page.docListeners().filter((l) => /^touch/.test(l.type));
  const waitedFor = () => touch().filter((l) => /^touch(start|move)$/.test(l.type) && cancels(l));
  assert.equal(page.S.startOnWeatherTab, false, 'premise: the page opens on the Watchface tab');
  assert.deepEqual(waitedFor(), [], 'the Watchface tab: no touch listener on the document that may cancel');
  page.tapAction('addScreen');
  assert.ok(page.editor(), 'premise: Add a screen open');
  assert.deepEqual(waitedFor(), [], 'nor while Add a screen is open over it');
  assert.deepEqual(page.editor().types().filter((t) => /^touch/.test(t)), [], 'and none on the sheet itself');
  assert.deepEqual(page.window.document.body.types().filter((t) => /^touch/.test(t)), [], 'nor on the body');
  page.tapEditor({ se: 'close' });
  // The Weather tab: its pan and pull listen on the document, the move one able to cancel.
  page.clickTab('weather');
  assert.deepEqual(touch().map((l) => l.type).sort().filter((t, i, a) => a.indexOf(t) === i),
    ['touchcancel', 'touchend', 'touchmove', 'touchstart']);
  assert.deepEqual(waitedFor().map((l) => [l.type, l.opts.capture]), [['touchmove', true]],
    'one that may cancel: its touchmove');
  page.clickTab('watchface');
  assert.deepEqual(waitedFor(), [], 'gone again with the tab');
  assert.equal(touch().filter((l) => l.type === 'touchcancel').length, 0, 'all four of them');
  page.tapAction('addScreen');
  assert.deepEqual(waitedFor(), [], 'Add a screen opened again');
});

test('Outdoor at the length picked; the graph picked stays for the next layout; Health picks its calendar; ‹ and Escape go back', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  page.tapEditor({ se: 'agraph', v: 'outdoor' });
  assert.deepEqual(legend(ed), ['Temperature', 'Rain chance', 'UV index', 'Rain'], 'the long span: no feels-like line');
  page.tapEditor({ se: 'aspan', v: '12' });
  assert.deepEqual(legend(ed).slice(2, 4), ['UV index', 'Feels like']);
  // ‹, then another layout: Outdoor still, at 12 hours, marked in its roll.
  page.tapEditor({ se: 'addback' });
  assert.deepEqual([cardsShown(ed), pickShown(ed)[0]], [true, false], 'the cards again');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '3' });
  assert.deepEqual(graphName(ed), ['Outdoor', 'Template']);
  assert.deepEqual([marked(ed, '1'), marked(ed, 'outdoor')], ['false', 'true'], 'marked in its roll');
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan').map((x) => x[2]), [true, false, false]);
  page.tapEditor({ se: 'addnow' });
  assert.deepEqual(M.screensOf(page.S, EMERY)[1].map((x) => x.k), ['strip', 'cal', 'clock', 'fcbar', 'fc'], 'the full calendar');
  assert.equal(GS.settingsFor(GSP.normalize(page.S), GS.MAX_STYLES).fourthLine, 'feels',
    'the graph it brings draws what it said');
  // Health: no roll, no length; its calendar picked here, from none.
  page.tapEditor({ se: 'close' });
  page.tapAction('addScreen');
  const again = page.editor(), bodyAgain = again.querySelector('[data-se-body]');
  // The cards stay as drawn under a picked screen: ‹ shows them, not drawn anew.
  let writes = 0, cards = bodyAgain.innerHTML;
  Object.defineProperty(bodyAgain, 'innerHTML', { get: () => cards, set: (v) => { cards = v; writes += 1; } });
  page.tapEditor({ se: 'pick', id: 'health', cal: '' });
  assert.deepEqual(pickShown(again), [true, false], 'no roll');
  assert.equal(graphName(again), null);
  assert.deepEqual(segments(part(again, 'foot'), 'acal'), [['None', '', true, false], ['Compact', '2', false, false],
    ['Full', '3', false, false], ['Dense', 'dense', false, false]]);
  assert.deepEqual(segments(part(again, 'foot'), 'aspan'), [], 'no length');
  assert.deepEqual(legend(again), ['Steps', 'Heart rate', 'Sleep']);
  page.tapEditor({ se: 'acal', v: '3' });
  assert.match(part(again, 'big'), /aria-label="Full calendar: [^"]*Calendar \(3 rows\)/, 'the full calendar on its picture');
  assert.ok(again.querySelector('[data-se-head]').innerHTML.indexOf('id="seTitle">Full calendar</span>') !== -1,
    'named after its calendar, as its cards are');
  page.tapEditor({ se: 'addback' });
  assert.deepEqual([cardsShown(again), pickShown(again)[0]], [true, false], 'the cards again');
  page.tapEditor({ se: 'pick', id: 'radar', cal: '' });
  page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() {} });
  assert.ok(page.editor(), 'still open');
  assert.deepEqual([cardsShown(again), pickShown(again)[0]], [true, false], 'Escape: the cards again');
  assert.equal(writes, 0, 'never drawn anew');
  assert.equal(sheetCards(cards).length, 36);
  page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() {} });
  assert.equal(page.editor(), null, 'Escape on the cards closes it');
});

test('a template screen in its editor: its graph by its template\'s name; its Edit opens its sheet, whose Edit graph makes '
  + 'it yours and opens it', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  page.tapEditor({ se: 'agraph', v: 'outdoor' });
  page.tapEditor({ se: 'addnow' });
  const body = () => page.editor().querySelector('[data-se-body]').innerHTML;
  const note = '<div class="se-sub se-off"><span>' + SP.TEMPLATE_NOTE + '</span></div>';
  assert.ok(body().indexOf('<span class="se-name">Outdoor</span>') !== -1, 'its graph by its template\'s name');
  assert.ok(body().indexOf(note) !== -1, 'what that means');
  assert.equal(SP.TEMPLATE_NOTE, 'Not one of your graphs until you edit its lines, rain bars, or colors.');
  assert.match(body(), /<button type="button" class="thr-btn" data-se="editgraph" data-j="(\d+)" aria-haspopup="dialog" aria-label="Edit Outdoor">/,
    'its Edit, as on any forecast graph');
  assert.match(body(), /data-se="switch" data-k="fc" data-g="0"/, 'Switch graph offers your graph, though you have one');
  const j = Number(/data-se="editgraph" data-j="(\d+)"/.exec(body())[1]);
  // Its Edit: the screen's sheet, which sets the screen's display and leaves the template a template.
  page.tapEditor({ se: 'editgraph', j: j });
  assert.ok(page.modal.innerHTML.indexOf('id="esheet-ttl-' + SP.GRAPH_SHEET + '">Forecast graph</span>') !== -1, 'its sheet');
  assert.ok(page.modal.innerHTML.indexOf('Change the graph’s lines, rain bars, and colors. This makes it one of your graphs.') !== -1,
    'Edit graph says what it does to a template');
  page.clickModalToggle('screenGraphGridLines');
  assert.equal(page.S.viewGridLines1, true, 'the screen\'s own');
  assert.deepEqual([GS.count(page.S), page.S.viewStyle1], [1, 't1'], 'still a template');
  // Its Edit graph: one of yours, named after its template, its dialog over the sheet.
  page.tapAction('screenGraphEditGraph', undefined, 'modal');
  assert.equal(GS.count(page.S), 2);
  assert.equal(GS.name(page.S, 1), 'Outdoor');
  assert.equal(page.S.viewStyle1, '2', 'the screen draws it');
  assert.ok(page.modal.innerHTML.indexOf('id="esheet-ttl-graph">Outdoor</span>') !== -1, 'its dialog');
  assert.ok(page.modal.innerHTML.indexOf('<span class="dlg-kick">Forecast graph</span>') !== -1, 'opened from the sheet');
  assert.equal(page.S.gridLines, true, 'drawn as the screen shows it');
  assert.equal(page.S.viewGridLines1, true, 'the screen keeps its own');
  assert.ok(page.editor(), 'the editor under it');
  page.backDialog();
  page.doneDialog();
  assert.equal(body().indexOf(SP.TEMPLATE_NOTE), -1, 'one of yours now: no note');
  assert.equal(GS.settingsFor(GSP.normalize(page.S), 1).gridLines, false, 'Outdoor stores its template\'s grid lines');
  // With six graphs Edit graph can't make another, and says so.
  const full = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  for (let n = 0; n < GS.MAX_STYLES - 1; n++) { full.S.graphStyles = GS.withStyle(full.S, n + 1, { thirdLine: 'uv' }); }
  assert.equal(GS.freeSlot(full.S), -1, 'premise: six graphs');
  full.tapAction('addScreen');
  full.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  full.tapEditor({ se: 'agraph', v: 'outdoor' });
  full.tapEditor({ se: 'addnow' });
  const fj = Number(/data-se="editgraph" data-j="(\d+)"/.exec(full.editor().querySelector('[data-se-body]').innerHTML)[1]);
  full.tapEditor({ se: 'editgraph', j: fj });
  assert.ok(full.modal.innerHTML.indexOf('You have 6 graphs already. Delete one on the Graphs tab to edit this one.') !== -1);
  full.tapAction('screenGraphEditGraph', undefined, 'modal');
  assert.ok(full.modal.innerHTML.indexOf('id="esheet-ttl-' + SP.GRAPH_SHEET + '"') !== -1, 'no graph\'s dialog: the sheet stays');
  assert.equal(GS.count(full.S), GS.MAX_STYLES);
  // A screen's Switch graph to your first graph lets its template graph go.
  const other = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  other.tapAction('addScreen');
  other.tapEditor({ se: 'pick', id: 'forecast', cal: '2' });
  other.tapEditor({ se: 'agraph', v: 'sky' });
  other.tapEditor({ se: 'addnow' });
  other.tapEditor({ se: 'switch', k: 'fc', g: '0' });
  assert.equal(other.S.viewStyle1, '1');
  assert.equal(GS.exists(other.S, GS.MAX_STYLES), false, 'nothing left behind');
});

test('the Dense card: the compact calendar, the radar bar under it, more status bars at once; the radar on for it', () => {
  const page = bootGeneratedPage({ provider: 'dwd', radarEnabled: false }, 'emery');
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: 'dense' });
  page.tapEditor({ se: 'addnow' });
  assert.deepEqual(M.screensOf(page.S, EMERY)[1].map((x) => x.k), ['strip', 'cal', 'radarbar', 'clock', 'fcbar', 'fc']);
  assert.equal(page.S.radarEnabled, true, 'its radar bar needs the radar');
  assert.equal(page.S.graphStyles, fresh(EMERY).graphStyles, 'no graph made');
});

test('the picked screen says what the weather service leaves out of its graph, under its legend', () => {
  const page = bootGeneratedPage({ provider: 'metno' }, 'emery');
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  page.tapEditor({ se: 'agraph', v: 'clean' });
  assert.deepEqual(legend(page.editor()).slice(-1), ['! Met.no outside the Nordics sends no rain chance.']);
  const yandex = bootGeneratedPage({ provider: 'yandex' }, 'emery');
  yandex.tapAction('addScreen');
  yandex.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  yandex.tapEditor({ se: 'agraph', v: 'meteogram' });
  assert.ok(legend(yandex.editor()).every((r) => r.charAt(0) !== '!'),
    'Yandex\'s clouds and air pressure come from Open-Meteo');
});

test('a screen that cannot be added: its reason, Add screen off; a basalt keeps its graph', () => {
  const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, BUSY), 'emery');
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '2' });
  assert.equal(part(page.editor(), 'foot').indexOf('sa-why'), -1, 'your graph adds no metric');
  page.tapEditor({ se: 'agraph', v: 'stripes' });
  const foot = part(page.editor(), 'foot');
  assert.match(foot, /<div class="sa-why" role="status">Also needs [^<]*The watch can show 5\.<\/div>/);
  assert.ok(foot.indexOf('<button type="button" class="sa-add" data-se="addnow" disabled>Add screen</button>') !== -1);
  page.tapEditor({ se: 'addnow', disabled: true });
  assert.equal(page.S.viewCount, '1', 'nothing added');
  const basalt = bootGeneratedPage({ provider: 'dwd' });
  basalt.tapAction('addScreen');
  const body = basalt.editor().querySelector('[data-se-body]').innerHTML;
  assert.deepEqual(sheetCards(body).map((c) => c[0] + ':' + c[1]), ONE_GRAPH_CARDS, 'the cards that bring no graph');
  assert.ok(sheetCards(body).every((c) => c[0] === 'blank' || !c[4]), 'none names a template');
  assert.ok(body.indexOf('A screen brings its rows. Your graph and your status bars stay as they are.') !== -1);
  basalt.tapEditor({ se: 'pick', id: 'forecast', cal: '2' });
  const ed = basalt.editor();
  assert.deepEqual(pickShown(ed), [true, false], 'one graph: no roll');
  assert.equal(graphName(ed), null);
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan'), [], 'nor a length: the watch has one');
  assert.deepEqual(legend(ed), ['Temperature', 'Rain chance', 'Rain'], 'your graph');
  basalt.tapEditor({ se: 'addnow' });
  assert.equal(basalt.S.viewCount, '2');
});

test('Add a screen draws its cards once while it is open, anew each time it opens: they follow your graph', () => {
  const page = bootGeneratedPage({ provider: 'dwd' });
  page.tapAction('addScreen');
  const body = () => page.editor().querySelector('[data-se-body]').innerHTML;
  assert.equal(sheetCards(body()).length, 15);
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '3' });
  assert.deepEqual(legend(page.editor()), ['Temperature', 'Rain chance', 'Rain']);
  page.tapEditor({ se: 'addback' });
  assert.equal(sheetCards(body()).length, 15, 'back on the cards');
  const drawn = page.scroll.writes;
  page.tapEditor({ se: 'close' });
  assert.equal(page.editor(), null);
  assert.equal(page.scroll.writes, drawn, 'closed without adding a screen: the page stays as drawn');
  page.S.secondaryLine = 'wind';
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '' });
  assert.deepEqual(legend(page.editor()), ['Temperature', 'Wind', 'Rain'], 'your graph as it is now');
});

test('a screen of two graphs: no calendar, the health graph or the radar over the forecast graph picked', () => {
  const page = bootGeneratedPage({ provider: 'dwd', radarEnabled: false });
  page.tapAction('addScreen');
  const ed = page.editor();
  page.tapEditor({ se: 'pick', id: 'radarfc', cal: '' });
  assert.ok(ed.querySelector('[data-se-head]').innerHTML.indexOf('id="seTitle">Rain radar above the clock</span>') !== -1,
    'titled by its card');
  assert.deepEqual(segments(part(ed, 'foot'), 'acal'), [], 'no calendar to pick');
  assert.deepEqual(segments(part(ed, 'foot'), 'aspan'), [], 'your graph, at its length');
  assert.deepEqual(legend(ed), ['Rain radar', 'Temperature', 'Rain chance', 'Rain'], 'the radar in one row, then the forecast');
  page.tapEditor({ se: 'addnow' });
  assert.deepEqual(M.screensOf(page.S, BASALT)[1], atLen(P.screenOf(P.byId('radarfc'), '')), 'its rows');
  assert.equal(page.S.radarEnabled, true, 'the radar on for it');
  assert.equal(page.S.radarMode, 'graph', 'the modes follow');
  // On the Pebble Time 2 its forecast graph is picked in the roll, as any forecast screen's.
  const emery = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  emery.tapAction('addScreen');
  emery.tapEditor({ se: 'pick', id: 'healthfc', cal: '' });
  assert.equal(roll(reel(emery.editor())).length, 1 + TEMPLATE_IDS.length);
  emery.tapEditor({ se: 'agraph', v: 'clean' });
  assert.deepEqual(legend(emery.editor()), ['Health graph', 'Temperature', 'Rain chance', 'Rain']);
  emery.tapEditor({ se: 'addnow' });
  assert.deepEqual(M.screensOf(emery.S, EMERY)[1].map((x) => x.k), ['health', 'healthbar', 'clock', 'fcbar', 'fc'],
    'no Watch bar, the Health bar under the health graph');
  assert.equal(emery.S.viewStyle1, 't1', 'Clean\'s graph under the health graph');
});

test('the editor\'s title is the screen\'s place: no pencil, no name to enter (the owner, 12 Dec)', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 1);
  const ed = page.editor(), title = ed.querySelector('[data-se-head]');
  assert.ok(title.innerHTML.indexOf('<span class="dlg-kick">Screens</span>') !== -1);
  assert.ok(title.innerHTML.indexOf('id="seTitle">Flick 1</span></span>') !== -1, 'the title, nothing after it');
  assert.equal(title.innerHTML.indexOf('ui-pen'), -1, 'no pencil');
  assert.equal(title.innerHTML.indexOf('Rename'), -1);
  assert.ok(title.innerHTML.endsWith('<button type="button" class="dlg-done" data-se="close">Done</button></div>'), 'Done');
});

test('a screen\'s name stored before (viewName0 to viewName2) is read by nothing: the captions, the card, the editor, '
  + 'the delete toast and the graph rows call each screen by its place', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage(Object.assign({ viewName0: 'Stale 0', viewName1: 'Stale 1', viewName2: 'Stale 2' }, THREE));
  const html = page.scroll.innerHTML;
  ['Default', 'Flick 1', 'Flick 2'].forEach((n) => {
    assert.ok(html.indexOf('<span class="wpv-cap" aria-hidden="true">' + n + '</span>') !== -1, n + '\'s caption');
  });
  assert.deepEqual(cardRows(html).map((r) => r[0]), ['Default', 'Flick 1', 'Flick 2']);
  assert.equal(html.indexOf('Stale'), -1, 'no stored name shown');
  page.tapAction('openScreen', 1);
  const head = page.editor().querySelector('[data-se-head]').innerHTML;
  assert.ok(head.indexOf('id="seTitle">Flick 1</span></span>') !== -1);
  assert.equal(head.indexOf('Stale'), -1);
  page.tapEditor({ se: 'close' });
  page.tapAction('deleteScreen', 2);
  assert.ok(page.scroll.innerHTML.indexOf('Flick 2 deleted.') !== -1);
  assert.equal(page.scroll.innerHTML.indexOf('Stale'), -1);
  // The Graphs tab names the screens a graph shows on by their places.
  const S = withScreens(EMERY, [M.screensOf(fresh(EMERY), EMERY)[0]], { viewName0: 'Stale 0' });
  assert.match(GSP.listRows(S, EMERY).rows[0].where, / · Default$/);
});
