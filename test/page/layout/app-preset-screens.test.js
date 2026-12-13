'use strict';
// test/page/layout/app-preset-screens.test.js — the app's presets' screens in Add a screen (the owner,
// 12 Dec: "Also make the screens in the presets selectable in the layouts selection if they don't
// already exist there"): every screen of the app's presets (settings/domain/app-presets.js; their
// screens as test/helpers/app-preset-screens.js writes them out, and the module's own list once it
// holds them) is one of Add a screen's cards on its watch, and each card made for one of them
// (page/layout/screen-presets.js THE APP'S PRESETS' SCREENS) adds it as the preset shows it.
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
const GD = require('../../../src/pkjs/forecast-graphs/domain/graph-display.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const WF = require('../../../src/pkjs/page/settings/wizard/wizard-forecast.js');
const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const { APP_PRESET_SCREENS } = require('../../helpers/app-preset-screens.js');

const engine = global.PConf.engine;
// What index.js adds to a watch's env on a phone with plugins and a readable battery, on a dev build.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'dev' };
const envOf = (watch) => Object.assign(platform.computeEnv({ platform: watch }), PHONE);
const EMERY = envOf('emery');

/**
 * A new install's settings on a watch: the schema's defaults, hydrated as the page does.
 * @param {Object} env Platform env.
 * @returns {Object}
 */
function fresh(env) {
  return Object.assign(engine.hydrate(schema, { onboardingDone: true }, env), { provider: 'dwd' });
}

/**
 * A preset applied on a new install, as the Presets card's Apply does it (saved-presets-page.js
 * applyToPage): its values over the stored settings, a value it doesn't hold at its default, then
 * the modes its screens need.
 * @param {Object} preset A preset (saved-presets.js cleanPreset).
 * @param {Object} env The watch's env.
 * @returns {{S: Object, skipped: string[]}} The settings, and the values the watch had no room for.
 */
function applied(preset, env) {
  const plan = look.applyPlan(schema, engine.serialize(schema, fresh(env), env), preset, env);
  SP.applyModes(plan.next, env);
  return { S: plan.next, skipped: plan.skipped };
}

/**
 * A forecast graph's length group, as Add a screen groups its cards: hours, 3 days or 5 days.
 * @param {string} len A Forecast length (view-cycle.js GRAPH_LENGTHS).
 * @returns {string}
 */
function lengthGroup(len) {
  return len === '72' ? '3 days' : len === '120' ? '5 days' : 'hours';
}

/**
 * A screen as Add a screen's cards tell one from another (screen-presets.js THE APP'S PRESETS'
 * SCREENS): each row in its order, a calendar with its rows, a graph with its size and the forecast
 * graph's length group, Daily summary with its days, Weather icons, Weekdays, Bold values and Stack
 * high and low; not the graph's look or colours. A bar 4 to 6, which no card brings, reads as a
 * status bar ('bar').
 * @param {Array<Object>} list A screen (screens.js).
 * @param {string} len Its forecast graph's length ('' for none).
 * @returns {string[]}
 */
function shapeOf(list, len) {
  return list.map((b) => {
    if (VC.extraBar(b.k)) { return 'bar'; }
    if (b.k === 'cal') { return 'cal ' + b.rows; }
    if (b.k === 'fc') { return 'fc ' + b.size + ' ' + lengthGroup(len); }
    if (b.k === 'radar' || b.k === 'health') { return b.k + ' ' + b.size; }
    if (b.k === 'daily') { return ['daily', b.days, 'icons ' + b.icons, 'wd ' + b.wd, 'bold ' + b.bold, 'stack ' + b.stack].join(' '); }
    return b.k;
  });
}

/**
 * Whether a preset's screen is a card's (shapeOf): the same rows, a bar 4 to 6 standing where the
 * card has a status bar.
 * @param {string[]} theirs The preset's screen.
 * @param {string[]} card The card's.
 * @returns {boolean}
 */
function sameShape(theirs, card) {
  return theirs.length === card.length && theirs.every((x, i) => x === card[i] || (x === 'bar' && /bar$/.test(card[i])));
}

/**
 * Every screen of the presets, each with the card of Add a screen that adds it on the preset's watch.
 * @param {Array<Object>} list Presets.
 * @returns {Array<string[]>} [preset, screen's place, card ('id:calendar'), or 'missing']
 */
function cardsOf(list) {
  const out = [];
  list.forEach((preset) => {
    const env = envOf(preset.watch);
    const { S, skipped } = applied(preset, env);
    assert.deepEqual(skipped, [], preset.name + ': the watch takes every value');
    const cards = SP.addChoices(fresh(env), env).map((c) => ({ id: c.id + ':' + (c.cal || ''), shape: shapeOf(c.list, c.span) }));
    M.screensOf(S, env).forEach((list, i) => {
      const theirs = shapeOf(list, GS.screenLength(S, i));
      const card = cards.find((c) => sameShape(theirs, c.shape));
      out.push([preset.name, M.NAMES[i], card ? card.id : 'missing']);
    });
  });
  return out;
}

test('every screen of the app\'s presets is one of Add a screen\'s cards on its watch', () => {
  assert.deepEqual(cardsOf(APP_PRESET_SCREENS), [
    ['Weathergraph + Health', 'Default', 'days5OverStacked:'],
    ['Weathergraph + Health', 'Flick 1', 'healthBarUnder:'],
    ['Basic weather', 'Default', 'forecast:2'],
    ['Basic weather', 'Flick 1', 'days5OverHealthBar:'],
    ['Compact Only', 'Default', 'forecast:2'],
    ['Compact Only', 'Flick 1', 'health:2'],
    ['Compact Only', 'Flick 2', 'radar:2'],
    ['Keep it simple', 'Default', 'dayTopNoStrip:'],
    ['Tobi Daily', 'Default', 'forecast:2'],
    // Bar 5, a bar of the user's own, where the card has the Forecast bar.
    ['Tobi Daily', 'Flick 1', 'radarUnder:'],
    ['Tobi Daily', 'Flick 2', 'days5OverHealthBar:']]);
  assert.deepEqual(cardsOf(appPresets.all()).filter((row) => row[2] === 'missing'), [],
    'the module\'s own list too, once it holds them');
});

test('each card made for the app\'s presets adds the screen as the preset shows it: its rows, Daily summary, length, display and graph', () => {
  const choices = SP.addChoices(fresh(EMERY), EMERY);
  const byName = (name) => APP_PRESET_SCREENS.find((p) => p.name === name);
  const noStyle = (list) => list.map((b) => {
    const out = Object.assign({}, b);
    delete out.style;
    return out;
  });
  // What a graph draws, as the Clean look sets it (wizard-forecast.js KEYS), without what a screen
  // shows of it (graph-display.js KEYS: a card sets those on its screen, above).
  const drawn = WF.governed(EMERY).filter((k) => GD.KEYS.indexOf(k) === -1);
  [['Weathergraph + Health', 0, 'days5OverStacked'], ['Weathergraph + Health', 1, 'healthBarUnder'],
    ['Basic weather', 1, 'days5OverHealthBar'], ['Keep it simple', 0, 'dayTopNoStrip']].forEach(([name, i, id]) => {
    const { S } = applied(byName(name), EMERY);
    const theirs = M.screensOf(S, EMERY)[i];
    const c = choices.find((x) => x.id === id);
    assert.ok(c, id + ' is on the Pebble Time 2');
    assert.deepEqual(noStyle(c.list), noStyle(theirs), id + ': ' + name + ' ' + M.NAMES[i] + '\'s rows, in their order');
    const fc = theirs.find((b) => b.k === 'fc');
    if (!fc) {
      assert.equal(c.k, -1, id + ': no forecast graph, none to bring');
      return;
    }
    assert.equal(c.span, GS.screenLength(S, i), id + ': its Forecast length');
    const graph = GS.settingsFor(GSP.normalize(c.W), c.k);
    const presetGraph = GS.settingsFor(GSP.normalize(S), VC.GRAPH_STYLE_CODE[fc.style]);
    const values = {};
    drawn.forEach((k) => { values[k] = presetGraph[k]; });
    assert.ok(WF.same(graph, values, EMERY), id + ': its graph draws the preset\'s lines and rain bars');
  });
});
