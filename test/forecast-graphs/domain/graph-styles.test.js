'use strict';
// test/forecast-graphs/domain/graph-styles.test.js — the graph styles' model (src/pkjs/forecast-graphs/domain/graph-styles.js): the stored
// item, a style's settings, which styles the screens show, and how the shown styles' series
// share the weather message's four rows. Its wire (the records, the bake) is
// test/forecast-graphs/domain/graph-style-wire.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');

const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const screens = require('../../../src/pkjs/layout/domain/screens.js');
const lineStyle = require('../../../src/pkjs/forecast-graphs/domain/line-style.js');
const wizardForecast = require('../../../src/pkjs/page/settings/wizard/wizard-forecast.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const EMERY = platform.computeEnv({ platform: 'emery' });
const BASALT = platform.computeEnv({ platform: 'basalt' });
const UNKNOWN = platform.computeEnv(null);

/**
 * The graphStyles item for styles 2 and 3.
 * @param {?Object} two Style 2's values, or null.
 * @param {?Object} [three] Style 3's values, or null.
 * @param {string[]} [names] The three names.
 * @returns {string}
 */
function stylesItem(two, three, names) {
  return JSON.stringify({ names: names || ['', '', ''], styles: [null, two || null, three || null] });
}

/**
 * Custom-layout settings: one screen per entry, each a forecast-graph screen on that style
 * ('1' | '2' | '3'), or 'radar' for a screen without the forecast.
 * @param {string[]} views One entry per screen.
 * @param {Object} [over] More settings.
 * @returns {Object}
 */
function layout(views, over) {
  const S = { layoutPreset: 'custom', radarMode: 'graph', healthMode: 'off', viewCount: String(views.length) };
  views.forEach((v, i) => {
    S['viewTop' + i] = i === 0 ? 'cal' : 'none';
    S['viewBody' + i] = v === 'radar' ? 'radar' : 'forecast';
    if (v !== 'radar') { S['viewStyle' + i] = v; }
  });
  return Object.assign(S, over || {});
}

test('the governed keys: setup\'s look keys, the shading, the length, Visible values and every graph colour', () => {
  wizardForecast.KEYS.forEach((k) => assert.ok(GS.GOVERNED.includes(k), k));
  ['dayNightShading', 'forecastHours', 'windLineShow', 'gustLineShow', 'uvLineShow'].forEach((k) => assert.ok(GS.GOVERNED.includes(k), k));
  lineStyle.graphColorKeys().forEach((k) => assert.ok(GS.GOVERNED.includes(k), k));
  // Setup's looks set every governed key but the length (its own picker), the grid lines (ADR
  // 0013), the lines' Visible values (each graph its own, the owner's, 2026-11-10) and the
  // colours: a look leaves them.
  const shows = ['windLineShow', 'gustLineShow', 'uvLineShow'];
  assert.deepEqual(GS.GOVERNED.filter((k) => !wizardForecast.KEYS.includes(k)),
    ['forecastHours', 'gridLines', 'gridValues'].concat(shows, lineStyle.graphColorKeys()));
  // Grid lines and their values: each graph its own (ADR 0013).
  ['forecastAxisNumbers', 'gridLines', 'gridValues'].forEach((k) => assert.ok(GS.GOVERNED.includes(k), k));
  assert.ok(wizardForecast.KEYS.includes('dayNightShading'), 'the looks set the night shading');
  assert.equal(new Set(GS.GOVERNED).size, GS.GOVERNED.length, 'each once');
  GS.SHARED.forEach((k) => assert.equal(GS.GOVERNED.includes(k), false, k + ' is shared, not governed'));
  assert.deepEqual(GS.SHARED, ['windScale', 'pressureScale', 'forecastAxisScale', 'largeGraphFont']);
});

/**
 * @param {Array} head The first entries.
 * @param {*} fill What the rest hold.
 * @returns {Array} head, filled up to GS.MAX_STYLES entries
 */
function upToMax(head, fill) {
  return head.concat(Array(GS.MAX_STYLES - head.length).fill(fill));
}

/**
 * A parsed style or look list: the six, then the template graphs (graph-styles.js TEMPLATE
 * GRAPHS).
 * @param {Array} head The first entries.
 * @param {*} fill The rest's value.
 * @returns {Array}
 */
function upToAll(head, fill) {
  return head.concat(Array(GS.ALL_STYLES - head.length).fill(fill));
}

test('parse: the names and the styles, the first always the flat keys; a bad item is none', () => {
  assert.equal(GS.MAX_STYLES, 6, 'six graphs to switch between');
  const none = { names: upToMax([], ''), styles: upToAll([], null), looks: upToAll([], '') };
  assert.deepEqual(GS.parse({}), none);
  assert.deepEqual(GS.parse({ graphStyles: '{not json' }), none);
  assert.deepEqual(GS.parse({ graphStyles: '[1,2]' }).styles, none.styles, 'an array is no item');
  const S = { graphStyles: stylesItem({ forecastHours: '48' }, null, ['Mine', 'Long', 7]) };
  assert.deepEqual(GS.parse(S), { names: upToMax(['Mine', 'Long'], ''),
    styles: upToAll([null, { forecastHours: '48' }], null), looks: upToAll([], '') }, 'an item stored with three slots reads');
  assert.deepEqual(GS.parse({ graphStyles: { styles: [{ x: 1 }, 'no', { y: 2 }] } }).styles,
    upToAll([null, null, { y: 2 }], null), 'an object item reads too; the first slot is never a style of its own');
  const six = { graphStyles: JSON.stringify({ names: upToMax([], ''),
    styles: [null, {}, {}, {}, {}, { forecastHours: '12' }, { forecastHours: '24' }] }) };
  assert.equal(GS.count(six), 6, 'six styles');
  assert.equal(GS.exists(six, 5), true);
  assert.equal(GS.exists(six, 6), false, 'none past the sixth: a template graph names its template');
  assert.equal(GS.name(six, 5), 'Graph 6');
  assert.equal(GS.count({}), 1);
  assert.equal(GS.count(S), 2);
  assert.equal(GS.count({ graphStyles: stylesItem(null, {}) }), 2, 'style 3 without style 2');
  assert.deepEqual([GS.exists(S, 0), GS.exists(S, 1), GS.exists(S, 2), GS.exists(S, 3)], [true, true, false, false]);
  assert.deepEqual([GS.name(S, 0), GS.name(S, 1), GS.name(S, 2)], ['Mine', 'Long', 'Graph 3']);
});

test('parse: an item is parsed once, its styles shared between reads, each read\'s lists its own', () => {
  const S = { graphStyles: stylesItem({ thirdLine: 'cloud' }, null, ['', 'Long', '']) };
  const a = GS.parse(S);
  const b = GS.parse({ graphStyles: S.graphStyles });
  assert.equal(a.styles[1], b.styles[1], 'the same string, the same style');
  assert.notEqual(a.styles, b.styles);
  a.styles[1] = null;
  a.names[1] = 'Gone';
  assert.deepEqual(GS.parse(S).styles[1], { thirdLine: 'cloud' }, 'a read\'s lists changed, not the item');
  assert.equal(GS.parse(S).names[1], 'Long');
  assert.equal(GS.withStyle(S, 1, null), '', 'a write works on its own read');
  assert.equal(GS.withName(S, 2, 'Short').indexOf('"Long"') !== -1, true);
  assert.deepEqual(GS.parse(S).styles[1], { thirdLine: 'cloud' });
  const T = { graphStyles: stylesItem({ thirdLine: 'wind' }) };
  assert.equal(GS.parse(T).styles[1].thirdLine, 'wind', 'another item, read anew');
  assert.equal(GS.parse(S).styles[1].thirdLine, 'cloud', 'and the first again');
});

test('settingsFor: the style\'s governed values over the flat keys; the first style is S itself', () => {
  const S = { secondaryLine: 'precip_prob', forecastHours: '24', windScale: 'low', theme: 'dark',
    graphStyles: stylesItem({ forecastHours: '48', thirdLine: 'cloud', windScale: 'high', theme: 'light' }) };
  assert.equal(GS.settingsFor(S, 0), S);
  assert.equal(GS.settingsFor(S, 2), S, 'a style that does not exist reads as the first');
  const two = GS.settingsFor(S, 1);
  assert.notEqual(two, S);
  assert.equal(two.forecastHours, '48');
  assert.equal(two.thirdLine, 'cloud');
  assert.equal(two.secondaryLine, 'precip_prob', 'a key the style holds no value of: the first style\'s');
  assert.equal(two.windScale, 'low', 'a shared key stays one setting');
  assert.equal(two.theme, 'dark', 'and so does everything off the graph');
  assert.equal(S.forecastHours, '24', 'S is not touched');
});

test('wireCycle: a view keeps its style only on a watch with styles, where the style exists', () => {
  const S = layout(['1', '2', '3'], { graphStyles: stylesItem({}) });
  const cycle = VC.resolveViewCycle(S, EMERY);
  assert.deepEqual(cycle.map((v) => v.graphStyle || 0), [0, 1, 2], 'the compiler carries viewStyle');
  assert.deepEqual(GS.wireCycle(S, EMERY, cycle).map((v) => v.graphStyle || 0), [0, 1, 0],
    'style 3 does not exist');
  [BASALT, UNKNOWN].forEach((env) =>
    assert.deepEqual(GS.wireCycle(S, env, cycle).map((v) => v.graphStyle || 0), [0, 0, 0], env.platform));
  assert.equal(cycle[1].graphStyle, 1, 'the cycle itself is left as it was');
});

test('slotsFor: a shown style 1 to 3 keeps its slot, a style 4 to 6 takes a free one', () => {
  assert.deepEqual(GS.slotsFor([0, 1, 2]), { 0: 0, 1: 1, 2: 2 }, 'three graphs or fewer: as before');
  assert.deepEqual(GS.slotsFor([1]), { 1: 1 });
  assert.deepEqual(GS.slotsFor([0, 4, 5]), { 0: 0, 4: 1, 5: 2 });
  assert.deepEqual(GS.slotsFor([1, 3]), { 1: 1, 3: 0 }, 'the first slot is free');
  assert.deepEqual(GS.slotsFor([2, 4, 5]), { 2: 2, 4: 0, 5: 1 });
  assert.deepEqual(GS.slotsFor([3, 4, 5]), { 3: 0, 4: 1, 5: 2 });
  assert.deepEqual(GS.slotsFor([0, 1, 2, 3]), { 0: 0, 1: 1, 2: 2 }, 'never more than the watch keeps');
  assert.deepEqual(GS.slotsFor([]), {});
});

test('wireCycle: graphs 4 to 6 reach the watch in the slots the shown graphs leave free', () => {
  const six = JSON.stringify({ names: ['', '', '', '', '', ''], styles: [null, {}, {}, {}, {}, {}] });
  const S = layout(['1', '5', '6'], { graphStyles: six });
  const cycle = VC.resolveViewCycle(S, EMERY);
  assert.deepEqual(cycle.map((v) => v.graphStyle || 0), [0, 4, 5], 'the compiler carries the graph');
  assert.deepEqual(GS.stylesShown(S, EMERY), [0, 4, 5], 'shown, by graph');
  const wired = GS.wireCycle(S, EMERY, cycle);
  assert.deepEqual(wired.map((v) => v.graphStyle || 0), [0, 1, 2], 'sent, by slot');
  assert.deepEqual(wired.map((v) => VC.packExt(v) >> 9), [0, 1, 2], 'the view words name the slots');
  assert.equal(cycle[1].graphStyle, 4, 'the cycle itself is left as it was');
  const two = layout(['2', '4'], { graphStyles: six });
  assert.deepEqual(GS.wireCycle(two, EMERY, VC.resolveViewCycle(two, EMERY)).map((v) => v.graphStyle || 0),
    [1, 0], 'graph 4 takes the first slot, which no shown graph needs');
  assert.deepEqual(GS.wireCycle(S, BASALT, VC.resolveViewCycle(S, BASALT)).map((v) => v.graphStyle || 0),
    [0, 0, 0], 'no styles off emery');
  assert.equal(VC.packExt(cycle[2]) >> 9, 0, 'a spec still naming graph 6 packs the first slot, never another');
});

test('the view word carries the style on emery only, and only on a view with the forecast', () => {
  const S = layout(['2', 'radar'], { graphStyles: stylesItem({}), viewStyle1: '2' });
  const cycle = VC.resolveViewCycle(S, EMERY);
  assert.equal(cycle[0].graphStyle, 1);
  assert.equal(cycle[1].graphStyle, undefined, 'a radar screen draws no forecast style');
  assert.equal(VC.packExt(GS.wireCycle(S, EMERY, cycle)[0]) >> 9, 1);
  assert.equal(VC.packExt(GS.wireCycle(S, BASALT, VC.resolveViewCycle(S, BASALT))[0]), 0,
    'basalt\'s word is today\'s');
  // A forecast graph on top carries it too.
  const top = layout(['1'], { viewTop0: 'forecast', viewBody0: 'radar', viewStyle0: '3',
    graphStyles: stylesItem({}, {}) });
  assert.equal(VC.resolveViewCycle(top, EMERY)[0].graphStyle, 2);
});

test('screens: the forecast block names its style, a moved screen keeps it', () => {
  const S = layout(['1', '2'], { graphStyles: stylesItem({}) });
  const lists = screens.screensOf(S, EMERY);
  assert.equal(lists[0].find((b) => b.k === 'fc').style, undefined, 'the first style is no field');
  assert.equal(lists[1].find((b) => b.k === 'fc').style, '2');
  // The second screen compiled into the first slot keeps its style.
  const keys = screens.compileKeys(lists[1], 0);
  assert.equal(keys.viewStyle0, '2');
  assert.equal(screens.compileKeys(lists[0], 1).viewStyle1, '1', 'a screen without one writes the first');
  assert.equal(screens.compileKeys([{ k: 'strip' }, { k: 'clock' }], 2).viewStyle2, '1', 'no forecast: the first');
  // specToKeys inverts it.
  assert.equal(VC.specToKeys(VC.resolveViewCycle(S, EMERY)).viewStyle1, '2');
});

test('stylesShown / stylesSent: the forecast graphs\' styles; nothing is sent while only the first shows', () => {
  const two = { graphStyles: stylesItem({ forecastHours: '48' }, { forecastHours: '12' }) };
  assert.deepEqual(GS.stylesShown(layout(['1', '1'], two), EMERY), [0]);
  assert.deepEqual(GS.stylesSent(layout(['1', '1'], two), EMERY), []);
  assert.deepEqual(GS.stylesShown(layout(['3', '1', '3'], two), EMERY), [0, 2]);
  assert.deepEqual(GS.stylesSent(layout(['3', '1', '3'], two), EMERY), [0, 2]);
  assert.deepEqual(GS.stylesSent(layout(['2'], two), EMERY), [1], 'the first style need not be shown');
  assert.deepEqual(GS.stylesShown(layout(['radar'], two), EMERY), [], 'no forecast graph: no style');
  assert.deepEqual(GS.stylesSent(layout(['2', '3'], two), BASALT), [], 'basalt: one look');
  assert.deepEqual(GS.stylesSent(layout(['2', '3'], two), UNKNOWN), [], 'an unknown watch: one look');
  assert.deepEqual(GS.stylesSent(layout(['2', '3'], {}), EMERY), [], 'styles that do not exist are the first');
  assert.deepEqual(GS.stylesSent(Object.assign(layout(['2']), two, { layoutPreset: 'compactCal' }), EMERY), [],
    'a preset layout has no styles');
});

test('recordsSent: stylesSent\'s, and every shown style while one of them draws grid lines', () => {
  const two = { graphStyles: stylesItem({ forecastHours: '48', gridLines: true }, { forecastHours: '12' }) };
  // Style 1 alone, no grid lines: nothing rides.
  assert.deepEqual(GS.recordsSent(layout(['1', '1'], two), EMERY), []);
  // Style 1 alone with grid lines: its record rides, the bake stays its own.
  const lone = layout(['1', '1'], Object.assign({ gridLines: true }, two));
  assert.deepEqual(GS.recordsSent(lone, EMERY), [0], 'a single style with grid lines');
  assert.deepEqual(GS.stylesSent(lone, EMERY), [], 'the bake: the first style\'s own');
  // Grid lines stored as anything but true: off.
  assert.deepEqual(GS.recordsSent(layout(['1'], Object.assign({ gridLines: 'true' }, two)), EMERY), []);
  // Another style's grid lines count only while a screen shows it.
  assert.deepEqual(GS.recordsSent(layout(['3', '1', '3'], two), EMERY), [0, 2], 'as stylesSent');
  assert.deepEqual(GS.recordsSent(layout(['2'], two), EMERY), [1]);
  // Off emery: none.
  assert.deepEqual(GS.recordsSent(lone, BASALT), []);
  assert.deepEqual(GS.recordsSent(lone, UNKNOWN), []);
});

// ── THE LENGTH (docs/adr/0016): a screen's forecast graph draws the screen's Forecast length ──

test('lengthOf: the screen\'s own Forecast length, else the one its style stores, else 24 hours', () => {
  const S = layout(['1', '2'], { forecastHours: '48', graphStyles: stylesItem({ forecastHours: '120' }) });
  const cycle = VC.resolveViewCycle(S, EMERY);
  assert.deepEqual(cycle.map((v) => GS.lengthOf(S, v)), ['48', '120'], 'no length of their own: their styles\'');
  const own = Object.assign({}, S, { viewLength0: '12', viewLength1: '24' });
  assert.deepEqual(VC.resolveViewCycle(own, EMERY).map((v) => GS.lengthOf(own, v)), ['12', '24']);
  assert.equal(GS.lengthOf({}, { graphStyle: 0 }), '24', 'nothing stored: 24 hours');
  assert.equal(GS.lengthOf({ forecastHours: '96' }, {}), '24', 'an unknown stored length reads as 24 hours');
  assert.equal(GS.screenLength(own, 0), '12');
  assert.equal(GS.screenLength(S, 1), '120', 'from the keys: viewStyle\'s stored length');
  assert.equal(GS.screenLength(Object.assign({}, S, { viewStyle1: '4' }), 1), '48', 'a style gone: the first\'s');
  // graphSettings: the style's settings at the screen's length, the same object where they agree.
  assert.equal(GS.graphSettings(S, cycle[0]), S);
  assert.equal(GS.graphSettings(own, VC.resolveViewCycle(own, EMERY)[0]).forecastHours, '12');
  assert.equal(GS.graphSettings(own, VC.resolveViewCycle(own, EMERY)[1]).forecastHours, '24');
  assert.equal(GS.graphSettings(own, VC.resolveViewCycle(own, EMERY)[0]).secondaryLine, own.secondaryLine);
});

test('graphsShown: each style at each length once, in its own slot; one style at two lengths takes two', () => {
  const stored = { forecastHours: '48', graphStyles: stylesItem({ forecastHours: '120' }, { forecastHours: '12' }) };
  // Stored before the length was the screen's: each style at its own length, in its own slot.
  const old = layout(['1', '2', '3'], stored);
  assert.deepEqual(GS.graphsShown(old, EMERY), [
    { style: 0, length: '48', views: [0], slot: 0 }, { style: 1, length: '120', views: [1], slot: 1 },
    { style: 2, length: '12', views: [2], slot: 2 }]);
  // One graph on three screens at two lengths: two graphs, the first length in the style's slot.
  const one = layout(['2', '2', '2'], Object.assign({ viewLength0: '24', viewLength1: '120', viewLength2: '24' }, stored));
  assert.deepEqual(GS.graphsShown(one, EMERY), [
    { style: 1, length: '24', views: [0, 2], slot: 1 }, { style: 1, length: '120', views: [1], slot: 0 }]);
  const wired = GS.wireCycle(one, EMERY, VC.resolveViewCycle(one, EMERY));
  assert.deepEqual(wired.map((v) => VC.packExt(v) >> 9), [1, 0, 1], 'each view word names its graph\'s slot');
  // The first style at three lengths: three slots.
  const three = layout(['1', '1', '1'], Object.assign({ viewLength0: '12', viewLength1: '120', viewLength2: '48' }, stored));
  assert.deepEqual(GS.graphsShown(three, EMERY).map((g) => [g.style, g.length, g.slot]),
    [[0, '12', 0], [0, '120', 1], [0, '48', 2]]);
  assert.deepEqual(GS.wireCycle(three, EMERY, VC.resolveViewCycle(three, EMERY)).map((v) => v.graphStyle || 0), [0, 1, 2]);
  // Two styles, one at two lengths: the other keeps its slot, the second length takes a free one.
  const mixed = layout(['1', '3', '1'], Object.assign({ viewLength0: '24', viewLength2: '72' }, stored));
  assert.deepEqual(GS.graphsShown(mixed, EMERY).map((g) => [g.style, g.length, g.slot]),
    [[0, '24', 0], [0, '72', 1], [2, '12', 2]]);
  // Off emery: one look, whatever the lengths (24 hours there: forecast-span.js).
  assert.deepEqual(GS.wireCycle(one, BASALT, VC.resolveViewCycle(one, BASALT)).map((v) => v.graphStyle || 0), [0, 0, 0]);
});

test('recordsSent: the first style at two lengths rides its record; one length at any length does not', () => {
  const two = layout(['1', '1'], { forecastHours: '24', viewLength0: '24', viewLength1: '48' });
  assert.deepEqual(GS.recordsSent(two, EMERY), [0], 'the hours byte is the record\'s');
  assert.deepEqual(GS.stylesSent(two, EMERY), [], 'the bake stays the first style\'s own');
  assert.equal(GS.graphsSent(two, EMERY).length, 2);
  // One length, the screen's own, hourly and without grid lines: nothing rides, as before.
  const one = layout(['1', '1'], { forecastHours: '24', viewLength0: '48', viewLength1: '48' });
  assert.deepEqual(GS.recordsSent(one, EMERY), []);
  // A days length on a screen rides, as a days style did (ADR 0014).
  const days = layout(['1'], { forecastHours: '24', viewLength0: '120' });
  assert.deepEqual(GS.recordsSent(days, EMERY), [0]);
  assert.deepEqual(GS.daysShown(days, EMERY), [{ style: 0, days: 5 }]);
  assert.deepEqual(GS.recordsSent(days, BASALT), [], 'off emery: none');
});

test('daysShown: each days graph the screens show, by the screens\' lengths', () => {
  const S = layout(['2', '2', '1'], { forecastHours: '120', viewLength0: '72', viewLength1: '24',
    graphStyles: stylesItem({ forecastHours: '24' }) });
  assert.deepEqual(GS.daysShown(S, EMERY), [{ style: 0, days: 5 }, { style: 1, days: 3 }],
    'the third screen draws the first style at its stored 5 days; the second style at 3 days on the first');
  assert.deepEqual(GS.daysShown(Object.assign({}, S, { viewLength0: '24', viewLength2: '48' }), EMERY), []);
});

test('deleteStyle: a screen that drew the graph keeps the length it drew', () => {
  const S = layout(['1', '2', '2'], { forecastHours: '24', viewLength2: '12',
    graphStyles: stylesItem({ forecastHours: '120' }) });
  assert.deepEqual(GS.deleteStyle(S, 1), [1, 2]);
  assert.equal(S.viewLength1, '120', 'its style\'s stored length, now its own');
  assert.equal(S.viewLength2, '12', 'its own');
  assert.deepEqual(GS.graphsShown(S, EMERY).map((g) => [g.style, g.length]), [[0, '24'], [0, '120'], [0, '12']]);
});

test('a screen\'s graph display (ADR 0017): laid over its graph\'s, the graphs split by it, the records ride', () => {
  const GD = require('../../../src/pkjs/forecast-graphs/domain/graph-display.js');
  const S = layout(['1', '1', '2'], { forecastHours: '24', forecastAxisNumbers: 'graph', dayNightShading: true,
    graphStyles: stylesItem({ forecastHours: '24', forecastAxisNumbers: 'axis' }),
    viewHighLow0: 'off', viewShading1: true, viewGridLines2: true });
  const cycle = GS.drawnCycle(S, EMERY, VC.resolveViewCycle(S, EMERY));
  assert.equal(GS.graphSettings(S, cycle[0]).forecastAxisNumbers, 'off', 'the screen\'s own');
  assert.equal(GS.graphSettings(S, cycle[1]), S, 'its own alike its graph\'s: the settings themselves');
  assert.equal(GS.graphSettings(S, cycle[2]).forecastAxisNumbers, 'axis', 'none of its own: its graph\'s');
  assert.equal(GS.graphSettings(S, cycle[2]).gridLines, true, 'and its own beside it');
  // The first style draws two graphs (the Default's own High and low), each in a slot.
  assert.deepEqual(GS.graphsShown(S, EMERY).map((g) => [g.style, g.views, g.slot, g.display]), [
    [0, [0], 0, { forecastAxisNumbers: 'off' }], [0, [1], 2, { dayNightShading: true }], [1, [2], 1, { gridLines: true }]]);
  assert.deepEqual(GS.wireCycle(S, EMERY, VC.resolveViewCycle(S, EMERY)).map((v) => v.graphStyle || 0), [0, 2, 1]);
  assert.deepEqual(GS.recordsSent(S, EMERY), [0, 1]);
  // One screen alone: its own display rides its record while it is not the flat keys'.
  const solo = (over) => layout(['1'], Object.assign({ forecastHours: '24', forecastAxisNumbers: 'graph' }, over));
  assert.deepEqual(GS.recordsSent(solo({ viewHighLow0: 'axis' }), EMERY), [0]);
  assert.deepEqual(GS.recordsSent(solo({ viewShading0: false }), EMERY), [0]);
  assert.deepEqual(GS.recordsSent(solo({ viewGridValues0: 'right' }), EMERY), [], 'grid line values without the lines draw nothing');
  assert.deepEqual(GS.recordsSent(solo({ viewHighLow0: 'graph', viewShading0: true }), EMERY), [], 'alike: nothing rides');
  assert.deepEqual(GS.recordsSent(solo({}), EMERY), []);
  // Off emery the watch draws the flat keys' on every screen: no display on the views.
  const basalt = GS.drawnCycle(S, BASALT, VC.resolveViewCycle(S, BASALT));
  assert.ok(basalt.every((v) => !('graphDisplay' in v)));
  assert.equal(GS.graphSettings(S, basalt[0]), S);
  assert.ok('graphDisplay' in cycle[0], 'emery keeps it');
  assert.deepEqual(GD.ofView(VC.resolveViewCycle(S, BASALT)[0]), { forecastAxisNumbers: 'off' },
    'the view itself still carries it, so the screen editor keeps it');
});

test('deleteStyle: a screen that drew the graph keeps the display it drew', () => {
  const GD = require('../../../src/pkjs/forecast-graphs/domain/graph-display.js');
  const S = layout(['2', '2', '1'], { forecastHours: '24', forecastAxisNumbers: 'graph',
    graphStyles: stylesItem({ forecastHours: '24', forecastAxisNumbers: 'off', dayNightShading: false, gridLines: true,
      gridValues: 'both' }), viewHighLow1: 'axis' });
  GS.deleteStyle(S, 1);
  assert.deepEqual(GD.ofScreen(S, 0), { forecastAxisNumbers: 'off', gridLines: true, gridValues: 'both', dayNightShading: false },
    'its graph\'s, now its own');
  assert.deepEqual(GD.ofScreen(S, 1), { forecastAxisNumbers: 'axis', gridLines: true, gridValues: 'both', dayNightShading: false },
    'its own kept, its graph\'s for the rest');
  assert.equal(GD.ofScreen(S, 2), null, 'a screen that drew another graph: as it was');
});

test('seriesOf: each line\'s effective metric, whether it is a stripe and whether it shows alerts only', () => {
  const S = { secondaryLine: 'precip_prob', secondaryLineStyle: 'stripeBottom', thirdLine: 'precip_prob',
    fourthLine: 'feels', fourthLineStyle: 'stripeTop', fifthLine: 'off' };
  assert.deepEqual(GS.seriesOf(S, EMERY), [{ metric: 'precip_prob', stripe: true, alert: false }, null,
    { metric: 'feels', stripe: false, alert: false }, null], 'a repeat draws nothing; feels-like is never a stripe');
  assert.deepEqual(GS.seriesOf(S, platform.computeEnv({ platform: 'aplite' }))[0],
    { metric: 'precip_prob', stripe: false, alert: false }, 'no stripes where the watch draws no styles');
  // Visible values: Alert marks the series (each graph's own, the owner's, 2026-11-10); a watch
  // without Alert settings draws every line with all its values.
  const W = { secondaryLine: 'wind', thirdLine: 'uv', thirdLineStyle: 'stripeTop', fourthLine: 'off', fifthLine: 'off',
    windLineShow: 'alert', uvLineShow: 'alert' };
  assert.deepEqual(GS.seriesOf(W, EMERY).slice(0, 2), [{ metric: 'wind', stripe: false, alert: true },
    { metric: 'uv', stripe: true, alert: true }]);
  assert.equal(GS.seriesOf(W, platform.computeEnv({ platform: 'aplite' }))[0].alert, false, 'aplite: always All');
  assert.equal(GS.sameSeries({ metric: 'wind', stripe: false, alert: true }, { metric: 'wind', stripe: false, alert: false }),
    false, 'All and Alert of one metric: two series');
  assert.equal(GS.sameSeries({ metric: 'wind', stripe: false, alert: false }, { metric: 'wind', stripe: false }), true,
    'a series without the flag reads All');
});

test('assign: the first style keeps its rows, a shared series one row, a line and a stripe two', () => {
  const S = {
    secondaryLine: 'precip_prob', thirdLine: 'uv', fourthLine: 'off', fifthLine: 'off',
    graphStyles: stylesItem(
      { secondaryLine: 'cloud', secondaryLineStyle: 'stripeTop', thirdLine: 'precip_prob', thirdLineStyle: 'stripeTop',
        fourthLine: 'uv', fifthLine: 'off' },
      { secondaryLine: 'uv', thirdLine: 'off', fourthLine: 'off', fifthLine: 'precip_prob' })
  };
  const u = GS.assign(S, EMERY, [0, 1, 2]);
  assert.deepEqual(u.rows, [{ metric: 'precip_prob', stripe: false, alert: false }, { metric: 'uv', stripe: false, alert: false },
    { metric: 'cloud', stripe: true, alert: false }, { metric: 'precip_prob', stripe: true, alert: false }, null],
  'four series: no spare');
  assert.deepEqual(u.maps[0], [1, 2, 0, 0], 'the first style: its own rows');
  assert.deepEqual(u.maps[1], [3, 4, 2, 0], 'the rain chance as a stripe takes a row of its own');
  assert.deepEqual(u.maps[2], [2, 0, 0, 1], 'uv and the rain-chance line read the first style\'s rows');
  // Without the first style, style 2 keeps its own rows where they are free.
  const alone = GS.assign(S, EMERY, [1]);
  assert.deepEqual(alone.maps[1], [1, 2, 3, 0]);
  // A fifth series takes the spare row, no line's own; a sixth is dropped: its line reads no row.
  const five = Object.assign({}, S, { fourthLine: 'wind', fifthLine: 'gust' });
  const over = GS.assign(five, EMERY, [0, 1]);
  assert.deepEqual(over.maps[0], [1, 2, 3, 4]);
  assert.deepEqual(over.maps[1], [5, 0, 2, 0], 'the cloud stripe takes the spare, the rain-chance stripe finds no row');
  assert.deepEqual(over.rows[4], { metric: 'cloud', stripe: true, alert: false });
  assert.equal(over.rows.length, GS.ROWS);
  assert.equal(GS.ROWS, GS.TRENDS + 1, 'a row per line, and the spare');
  // The spare is the last free row: a style keeps its own line's row while it is free.
  assert.deepEqual(GS.assign(five, EMERY, [1]).maps[1], [1, 2, 3, 0], 'alone, style 2 needs no spare');
  // UV with all its values in one style and alerts only in another: two rows (the owner's,
  // 2026-11-10: "count it as an additional metric"); alerts only in both: one.
  const mixed = Object.assign({}, S, { graphStyles: stylesItem({ secondaryLine: 'uv', thirdLine: 'off', fourthLine: 'off',
    fifthLine: 'off', uvLineShow: 'alert' }) });
  const m = GS.assign(mixed, EMERY, [0, 1]);
  assert.deepEqual(m.maps[1], [3, 0, 0, 0], 'the Alert UV takes a row of its own');
  assert.deepEqual(m.rows[2], { metric: 'uv', stripe: false, alert: true });
  assert.deepEqual(GS.assign(Object.assign({}, mixed, { uvLineShow: 'alert' }), EMERY, [0, 1]).maps[1], [2, 0, 0, 0],
    'both Alert: one row');
});

test('the write helpers: a style\'s values, the item written back, a free slot, delete with its screens', () => {
  const S = layout(['1', '2', '3'], { forecastHours: '24', thirdLine: 'uv',
    graphStyles: stylesItem({ forecastHours: '48' }, { thirdLine: 'cloud' }, ['', 'Long', 'Cloudy']) });
  const two = GS.valuesOf(S, 1);
  assert.equal(two.forecastHours, '48');
  assert.equal(two.thirdLine, 'uv', 'a key the style holds no value of: the first style\'s');
  assert.deepEqual(Object.keys(two).filter((k) => !GS.GOVERNED.includes(k)), [], 'governed keys only');
  assert.equal(GS.freeSlot(S), 3, 'three styles: the fourth is free');
  const full = { graphStyles: JSON.stringify({ names: upToMax([], ''), styles: [null, {}, {}, {}, {}, {}] }) };
  assert.equal(GS.freeSlot(full), -1, 'six styles: no slot');
  const moved = Object.assign({}, S);
  assert.deepEqual(GS.deleteStyle(moved, 1), [1], 'the screen that drew it');
  assert.equal(moved.viewStyle1, '1', 'draws the first style');
  assert.equal(moved.viewStyle2, '3', 'style 3 keeps its slot');
  assert.deepEqual(GS.parse(moved).names, upToMax(['', '', 'Cloudy'], ''), 'the name goes with it');
  assert.equal(GS.freeSlot(moved), 1);
  assert.equal(GS.name(moved, 2), 'Cloudy');
  assert.deepEqual(GS.deleteStyle(moved, 0), [], 'never the first style');
  // The item written back: '' once it holds nothing, so an install that makes a style and
  // deletes it again stores what it had.
  GS.deleteStyle(moved, 2);
  assert.equal(moved.graphStyles, '');
  assert.equal(GS.withName({}, 0, 'Mine'), JSON.stringify({ names: upToMax(['Mine'], ''), styles: upToMax([], null) }),
    'a name alone is kept');
  const w = GS.withStyle({}, 2, { forecastHours: '12' });
  assert.deepEqual(GS.parse({ graphStyles: w }).styles, upToAll([null, null, { forecastHours: '12' }], null));
  const w6 = GS.withStyle({}, 5, { forecastHours: '24' });
  assert.deepEqual(GS.parse({ graphStyles: w6 }).styles[5], { forecastHours: '24' }, 'the sixth style is stored');
  assert.equal(GS.withStyle({ graphStyles: w }, 0, { x: 1 }), w, 'the first style has no stored values');
});

test('rewriteStoredStyles: each extra style through fn, in place; the item written again only when one changed', () => {
  // Spaced as no rewrite writes it, so a rewrite shows.
  const item = JSON.stringify(JSON.parse(stylesItem({ rainBarColor: 'white' }, { rainBarColor: 'cyan' },
    ['', 'Two', 'Three'])), null, 1);
  const S = { graphStyles: item };
  const seen = [];
  assert.equal(GS.rewriteStoredStyles(S, (st) => { seen.push(st.rainBarColor); return false; }), false);
  assert.deepEqual(seen, ['white', 'cyan'], 'styles 2 and 3, never the first');
  assert.equal(S.graphStyles, item, 'nothing changed: byte for byte');
  const toBlack = (st) => {
    if (st.rainBarColor !== 'white') { return false; }
    st.rainBarColor = 'black';
    return true;
  };
  assert.equal(GS.rewriteStoredStyles(S, toBlack), true);
  assert.deepEqual(JSON.parse(S.graphStyles),
    { names: ['', 'Two', 'Three'], styles: [null, { rainBarColor: 'black' }, { rainBarColor: 'cyan' }] });
  const calls = [];
  GS.rewriteStoredStyles({ graphStyles: stylesItem(null, { rainBarColor: 'white' }) }, (st) => calls.push(st));
  assert.equal(calls.length, 1, 'a style that does not exist is skipped');
  ['', 'not json', '{"styles": 5}', '[1]', 'null'].forEach((raw) => {
    const T = { graphStyles: raw };
    assert.equal(GS.rewriteStoredStyles(T, () => true), false, JSON.stringify(raw));
    assert.equal(T.graphStyles, raw, JSON.stringify(raw) + ' stays');
  });
  assert.equal(GS.rewriteStoredStyles({}, () => true), false, 'no item');
});

test('healItem: every governed value in each style, in GOVERNED\'s order, one it lacked at the first graph\'s; it draws as before', () => {
  // A graph stored before Grid lines and Grid line values were a graph's (4ce2ee15), its keys the other
  // way round, beside a template graph; the first graph's own grid on.
  const flat = { gridLines: true, gridValues: 'right', secondaryLine: 'feels', thirdLine: 'uv' };
  const old = { thirdLine: 'cloud', secondaryLine: 'temp' };
  const template = { gridLines: false, secondaryLine: 'precip_prob' };
  const looks = upToAll([], '');
  looks[6] = 'rain';
  const S = Object.assign({}, flat, { graphStyles: JSON.stringify({ looks: looks,
    styles: upToAll([null, old, null, null, null, null, template], null), names: upToMax(['', 'Old'], '') }) });
  const before = [1, 6].map((k) => GS.valuesOf(S, k));
  GS.healItem(S);
  const healed = GS.parse(S);
  assert.deepEqual(Object.keys(healed.styles[1]), GS.GOVERNED.filter((k) => k in flat || k in old), 'GOVERNED\'s order');
  assert.deepEqual([healed.styles[1].gridLines, healed.styles[1].gridValues, healed.styles[1].thirdLine],
    [true, 'right', 'cloud'], 'what it lacked at the first graph\'s; its own kept');
  assert.equal(healed.styles[6].gridLines, false, 'a template graph\'s own');
  assert.deepEqual([1, 6].map((k) => GS.valuesOf(S, k)), before, 'every graph draws as before');
  assert.equal(S.graphStyles.indexOf('{"names":'), 0, 'the item as stringify writes it');
  const text = S.graphStyles;
  GS.healItem(S);
  assert.equal(S.graphStyles, text, 'idempotent');
  // Two settings whose graphs draw alike hold one text.
  const turned = Object.assign({}, flat, { graphStyles: JSON.stringify({ names: upToMax(['', 'Old'], ''), looks: looks,
    styles: upToAll([null, Object.assign({}, flat, old), null, null, null, null,
      Object.assign({}, flat, template)], null) }) });
  GS.healItem(turned);
  assert.equal(turned.graphStyles, text);
  ['', undefined].forEach((raw) => {
    const T = { graphStyles: raw };
    GS.healItem(T);
    assert.equal(T.graphStyles, raw, JSON.stringify(raw) + ' stays');
  });
});

test('template graphs: after the six, a screen names one by its template; never one of the six', () => {
  assert.deepEqual([GS.TEMPLATES, GS.ALL_STYLES], [3, 9], 'one per screen, after the six');
  assert.deepEqual([5, 6, 8, 9].map(GS.isTemplate), [false, true, true, false]);
  // Written: its values and the template they were made from; an item without one stores as before.
  const plain = stylesItem({ forecastHours: '48' });
  const S = layout(['2', '1'], { secondaryLine: 'precip_prob', graphStyles: plain });
  assert.equal(GS.withStyle(S, 1, { forecastHours: '48' }), JSON.stringify({ names: upToMax([], ''),
    styles: upToMax([null, { forecastHours: '48' }], null) }), 'no template graph: the item as before');
  S.graphStyles = GS.withTemplate(S, 6, 'outdoor', { secondaryLine: 'uv', forecastHours: '24' });
  assert.deepEqual(JSON.parse(S.graphStyles).looks, upToAll(['', '', '', '', '', '', 'outdoor'], ''));
  assert.deepEqual([GS.exists(S, 6), GS.lookOf(S, 6), GS.lookOf(S, 1), GS.exists(S, 7)], [true, 'outdoor', '', false]);
  assert.equal(GS.settingsFor(S, 6).secondaryLine, 'uv', 'read as a style is');
  assert.deepEqual([GS.count(S), GS.freeSlot(S)], [2, 2], 'never one of the six');
  // A screen names it 't1': the compiler, the screens' list and the keys carry it.
  assert.equal(GS.freeTemplate(S), 6, 'no screen names it yet');
  S.viewStyle1 = 't1';
  assert.equal(GS.freeTemplate(S), 7);
  const cycle = VC.resolveViewCycle(S, EMERY);
  assert.deepEqual(cycle.map((v) => v.graphStyle || 0), [1, 6]);
  assert.equal(screens.screensOf(S, EMERY)[1].find((b) => b.k === 'fc').style, 't1');
  assert.equal(VC.specToKeys(cycle).viewStyle1, 't1');
  assert.equal(screens.compileKeys(screens.screensOf(S, EMERY)[1], 0).viewStyle0, 't1', 'a moved screen keeps it');
  // Shown and sent as a style is, in a slot the shown styles leave free.
  assert.deepEqual(GS.stylesShown(S, EMERY), [1, 6]);
  assert.deepEqual(GS.stylesSent(S, EMERY), [1, 6]);
  assert.deepEqual(GS.wireCycle(S, EMERY, cycle).map((v) => VC.packExt(v) >> 9), [1, 0]);
  assert.deepEqual([1, 6].map((k) => GS.assign(S, EMERY, [1, 6]).maps[k]), [[1, 0, 0, 0], [2, 0, 0, 0]],
    'its UV takes a row of its own, in the union as a style\'s would');
  // No screen names it: it is dropped, and a deleted screen leaves nothing behind.
  assert.equal(GS.pruneTemplates(S), S.graphStyles, 'named: kept');
  S.viewCount = '1';
  assert.equal(GS.pruneTemplates(S), GS.stringify(GS.parse({ graphStyles: plain })),
    'the screen gone: the item as it was before');
  assert.equal(GS.pruneTemplates(layout(['1'])), '', 'nothing to drop');
  // A template graph without its template is none.
  const bare = JSON.stringify({ names: [], styles: upToAll([], null).map((v, k) => (k === 6 ? {} : v)) });
  assert.equal(GS.exists({ graphStyles: bare }, 6), false);
});

test('rowsNeeded: the distinct series the styles draw between them', () => {
  const a = { secondaryLine: 'precip_prob', thirdLine: 'uv', fourthLine: 'off', fifthLine: 'off' };
  const b = { secondaryLine: 'precip_prob', thirdLine: 'cloud', fourthLine: 'off', fifthLine: 'off' };
  assert.equal(GS.rowsNeeded([a], EMERY), 2);
  assert.equal(GS.rowsNeeded([a, b], EMERY), 3, 'the shared rain chance once');
  assert.equal(GS.rowsNeeded([a, Object.assign({}, b, { secondaryLineStyle: 'stripeTop' })], EMERY), 4,
    'a line and a stripe of one metric: two');
  const full = { secondaryLine: 'precip_prob', thirdLine: 'uv', fourthLine: 'wind', fifthLine: 'gust' };
  assert.equal(GS.rowsNeeded([full, b], EMERY), GS.ROWS, 'four lines and another graph\'s cloud: the spare row\'s fifth');
  assert.equal(GS.rowsNeeded([a, Object.assign({}, a, { uvLineShow: 'alert' })], EMERY), 3,
    'UV with all values and with alerts only: two');
});

test('leanItem and fullItem copy a style with a key \'__proto__\' JSON made a property, and no copy takes it as its prototype', () => {
  const item = JSON.parse('{"names": ["", "Week"], "__proto__": {"polluted": true}, "styles": [null, '
    + '{"secondaryLine": "feels", "gridLines": false, "__proto__": {"polluted": true}}]}');
  const copies = [GS.leanItem(item, (key, v) => v === false), GS.fullItem(item, () => undefined)];
  copies.forEach((copy, i) => {
    assert.equal(Object.getPrototypeOf(copy), Object.prototype, i + ': the item');
    assert.equal(Object.getPrototypeOf(copy.styles[1]), Object.prototype, i + ': its style');
    assert.equal(copy.polluted, undefined);
    assert.equal(copy.styles[1].polluted, undefined);
    assert.equal(Object.prototype.hasOwnProperty.call(copy.styles[1], '__proto__'), false, i + ': the key left out');
  });
  assert.deepEqual(copies[0].styles[1], { secondaryLine: 'feels' }, 'lean: a value at its default left out');
  assert.deepEqual(copies[1].styles[1], { secondaryLine: 'feels', gridLines: false }, 'full: every value it holds');
  assert.deepEqual(copies[0].names, ['', 'Week']);
  assert.equal(({}).polluted, undefined, 'nothing reached Object.prototype');
});
