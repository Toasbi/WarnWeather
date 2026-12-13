'use strict';
// test/page/layout/app-preset-screens.test.js — the app's presets' screens in Add a screen (the owner,
// 12 Dec: "Also make the screens in the presets selectable in the layouts selection if they don't
// already exist there"): every screen of the app's presets (settings/domain/app-presets.js) is one of
// Add a screen's cards on its watch, and each card made for one of them (page/layout/screen-presets.js
// THE APP'S PRESETS' SCREENS) adds it as the preset shows it.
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
const savedPresetsPage = require('../../../src/pkjs/page/settings/saved-presets-page.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const spanHours = require('../../../src/pkjs/weather/domain/forecast-span-hours.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const gen = require('../../../scripts/gen-app-presets.js');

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
 * A preset applied on a new install by the presets' Apply (saved-presets-page.js applyToPage).
 * @param {Object} preset A preset (saved-presets.js cleanPreset).
 * @param {Object} env The watch's env.
 * @returns {{S: Object, skipped: string[]}} The page's settings, and the values the watch had no room
 *   for.
 */
function applied(preset, env) {
  const S = fresh(env);
  return { S, skipped: savedPresetsPage.applyToPage(S, preset, env, schema).skipped };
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
    // The length's group, as Add a screen groups its cards: hours, 3 days or 5 days.
    if (b.k === 'fc') { return ['fc', b.size, spanHours.daysOfLength(len) || 'hours'].join(' '); }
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
      out.push([preset.name, M.nameOf(i), card ? card.id : 'missing']);
    });
  });
  return out;
}

test('every screen of the app\'s presets is one of Add a screen\'s cards on its watch', () => {
  assert.deepEqual(cardsOf(appPresets.all()), [
    ['Weathergraph + Health', 'Default', 'days5OverStacked:'],
    ['Weathergraph + Health', 'Flick 1', 'healthBarUnder:'],
    ['Basic weather', 'Default', 'forecast:2'],
    ['Basic weather', 'Flick 1', 'days5OverHealthBar:'],
    ['Compact Only', 'Default', 'forecast:2'],
    ['Compact Only', 'Flick 1', 'health:2'],
    ['Compact Only', 'Flick 2', 'radar:2'],
    ['Keep it simple', 'Default', 'dayTopNoStrip:'],
    ['WarnWeather creator\'s daily', 'Default', 'forecast:2'],
    // Bar 5, a bar of the user's own, where the card has the Forecast bar.
    ['WarnWeather creator\'s daily', 'Flick 1', 'radarfcBar:'],
    ['WarnWeather creator\'s daily', 'Flick 2', 'days5OverHealthBarIcons:']]);
});

test('every screen of the presets made for each watch is the card of Add a screen it was made from, on that watch', () => {
  gen.WATCHES.forEach((w) => {
    const list = appPresets.MADE[w] ? presets.unpackList(appPresets.MADE[w]) : [];
    const want = [];
    list.forEach((p) => {
      // Its id names its Default, then its flick screens (scripts/gen-app-presets.js), or, an elegant
      // one's, the preset it is made from.
      const id = (gen.ELEGANT.filter((e) => e.id === p.id)[0] || { of: p.id }).of;
      const def = gen.DEFAULTS.filter((d) => id === d.id || id.indexOf(d.id + '-') === 0)
        .sort((a, b) => b.id.length - a.id.length)[0];
      const flicks = id.slice(def.id.length).split('-').filter(Boolean)
        .map((id) => gen.FLICKS.filter((f) => f.id === id)[0]);
      [def].concat(flicks).forEach((card, i) => want.push([p.name, M.nameOf(i), card.kind + ':' + card.cal]));
    });
    assert.deepEqual(cardsOf(list), want, w || 'a watch the page doesn\'t know');
  });
});

test('each card made for the app\'s presets adds the screen as the preset shows it: its rows, Daily summary, length, display and graph', () => {
  const choices = SP.addChoices(fresh(EMERY), EMERY);
  const byName = (name) => appPresets.all().find((p) => p.name === name);
  const noStyle = (list) => list.map((b) => {
    const out = Object.assign({}, b);
    delete out.style;
    return out;
  });
  // What a graph draws, as the Clean look sets it (wizard-forecast.js KEYS), without what a screen
  // shows of it (graph-display.js KEYS: a card sets those on its screen, above).
  const drawn = WF.governed(EMERY).filter((k) => GD.KEYS.indexOf(k) === -1);
  [['Weathergraph + Health', 0, 'days5OverStacked'], ['Weathergraph + Health', 1, 'healthBarUnder'],
    ['Basic weather', 1, 'days5OverHealthBar'], ['Keep it simple', 0, 'dayTopNoStrip'],
    ['WarnWeather creator\'s daily', 2, 'days5OverHealthBarIcons']].forEach(([name, i, id]) => {
    const { S } = applied(byName(name), EMERY);
    const theirs = M.screensOf(S, EMERY)[i];
    const c = choices.find((x) => x.id === id);
    assert.ok(c, id + ' is on the Pebble Time 2');
    assert.deepEqual(noStyle(c.list), noStyle(theirs), id + ': ' + name + ' ' + M.nameOf(i) + '\'s rows, in their order');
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
