// test/helpers/heavy-look.js
// A heavy look on Pebble Time 2, shaped like the heaviest presets users save: three screens of its
// own, each with its own graph display and Daily summary, two more status bars, and five graphs
// beside the first, a few of each graph's values picked. The page stores each graph whole: every
// value the page keeps of a graph (graph-styles.js GOVERNED), most at their default. A
// preset that held that store's text held about four times what the look holds, and 4 of them once
// filled the list's room (test/page/settings/saved-presets-page.test.js). The app's presets are looks
// like this one too: test/settings/adapter/settings-url-budget.test.js stands 5 of them in for the
// app's (heavyEntries).
'use strict';
const path = require('path');

const SRC = path.join(__dirname, '..', '..', 'src', 'pkjs');

/** The look beside its graphs, as the page holds it (colors '#RRGGBB'). */
const HEAVY_LOOK = Object.freeze({
  layoutPreset: 'custom', viewCount: '3', customLayoutSeeded: true, healthMode: 'all', theme: 'light',
  viewTop0: 'forecast', viewBody0: 'none', viewOrder0: 'CTAB', viewTopSize0: 'fill', viewStyle0: '2',
  viewLength0: '120', viewHighLow0: 'off', viewGridLines0: true, viewGridValues0: 'both', viewShading0: true,
  viewDaily0: '1', viewDailyDays0: '3', viewDailyIcons0: false, viewDailyWeekdays0: true, viewDailyBold0: true,
  viewDailyStack0: true,
  viewTop1: 'health', viewBody1: 'none', viewUpper1: 'health', viewOrder1: 'CTAB', viewTopSize1: 'fill',
  viewStyle1: '3', viewLength1: '120', viewHighLow1: 'off', viewGridLines1: true, viewGridValues1: 'both',
  viewShading1: true, viewDaily1: '1', viewDailyIcons1: false, viewDailyWeekdays1: true, viewDailyBold1: true,
  viewDailyStack1: true, viewStripOff1: true,
  viewTop2: 'none', viewStyle2: '5', viewUpper2: 'health', viewOrder2: 'TCAB', viewLength2: '120',
  viewHighLow2: 'off', viewGridLines2: true, viewGridValues2: 'both', viewShading2: true, viewDaily2: '1',
  viewDailyIcons2: false, viewDailyWeekdays2: true, viewDailyBold2: true, viewDailyStack2: true, viewStripOff2: true,
  statusTopLeft: 'aqi', statusTopRight: 'battery', statusBar4Made: true, statusBar5Made: true,
  statusBar4Left: 'temp', statusBar4Mid: 'date', statusBar4Right: 'aqi', statusBar5Left: 'temp',
  statusBar5Mid: 'condition', statusBar5Right: 'humidity', statusBar4Name: 'Bar four', threshAqiOn: true,
  moonSlotShows: 'lit', batterySlotLook: 'both', batterySlotDisplay: 'days', radarNoRainText: 'All dry',
  forecastHours: '24', gridLines: true, gridValues: 'off', gcCloudLineDark: '#555555', gcCloudFillDark: '#555555',
  gcGustLineDark: '#FFFF00', secondaryLine: 'feels', secondaryLineStyle: 'stripeTop', cloudLineFrom: 'top',
  windLineFrom: 'top', secondaryLineFill: false, gustLineShow: 'alert', thirdLine: 'cloud',
  thirdLineStyle: 'stripeTop', fourthLine: 'precip_prob', fourthLineStyle: 'stripeTop', fifthLine: 'gust',
  fifthLineStyle: 'bold'
});

/** Each of the five graphs' picks (graphs 2 to 6), over a graph's values as they start. */
const GRAPH_PICKS = Object.freeze([
  { thirdLineStyle: 'line', fourthLine: 'feels', fourthLineStyle: 'line', forecastHours: '72', gridLines: true,
    gridValues: 'right' },
  { thirdLineStyle: 'line', forecastHours: '24', gridLines: true, gridValues: 'off', windLineFrom: 'top',
    gcPrecipLineDark: '#00AAFF', gcPrecipFillDark: '#000055' },
  { thirdLine: 'cloud', thirdLineStyle: 'line', fourthLine: 'precip_prob', fourthLineStyle: 'line',
    rainBarColor: 'white', cloudLineFrom: 'top', windLineFrom: 'top', forecastHours: '24', gridLines: true,
    gridValues: 'off', gustLineShow: 'alert', gcCloudLineDark: '#555555', gcCloudFillDark: '#555555',
    gcGustLineDark: '#FFAA00' },
  { forecastHours: '72', gustLineShow: 'alert' },
  { rainBarColor: 'white', forecastHours: '24', gustLineShow: 'alert' }
]);

/** The temperature's colours and their switch, which joined after 3.7: settings and presets stored
 * by an app before them hold none, in the first graph or in another (withoutTempColors). */
const TEMP_COLOR_KEYS = Object.freeze(['colorByTemp', 'gcTempLineDark', 'gcTempLineLight', 'gcTempColdDark',
  'gcTempColdLight', 'gcTempHotDark', 'gcTempHotLight']);

/**
 * Settings, or a preset's values, as an app before the temperature's colours stored them.
 * @param {Object} S Settings with their graphs' text.
 * @returns {Object} A copy.
 */
function withoutTempColors(S) {
  const GS = require(path.join(SRC, 'forecast-graphs/domain/graph-styles.js'));
  const drop = (o) => { TEMP_COLOR_KEYS.forEach((k) => { delete o[k]; }); return true; };
  const out = Object.assign({}, S);
  drop(out);
  GS.rewriteStoredStyles(out, drop);
  return out;
}

/** The graphs' names: graph 2's and graph 5's. */
const GRAPH_NAMES = Object.freeze({ 1: 'Week', 4: 'Clean' });

/**
 * The heavy look as the settings page stores it on emery, each graph whole, in Node: the page's
 * modules, as test/page/settings/saved-presets-look.test.js loads them. Each graph is written as the
 * page writes one (graph-styles.js withStyle): every value of a graph as it starts, then its picks.
 * @returns {{stored: Object, schema: Object, env: Object}} The settings, the schema and the watch's
 *   env (on a phone that reads plugins and the phone's battery, on a dev build).
 */
function heavySettings() {
  ['config-ui/lib/schema-walk.js', 'lib/color.js', 'config-ui/lib/show-when.js', 'config-ui/lib/engine.js',
    'page/settings/blocks.js'].forEach((f) => require(path.join(SRC, f)));
  const schema = require(path.join(SRC, 'page/settings/schema.js'));
  const platform = require(path.join(SRC, 'config-ui/lib/platform.js'));
  const GS = require(path.join(SRC, 'forecast-graphs/domain/graph-styles.js'));
  const engine = global.PConf.engine;
  const env = Object.assign(platform.computeEnv({ platform: 'emery' }), { plugins: true, phoneBattery: true,
    buildProfile: 'dev' });
  const start = GS.valuesOf(engine.hydrate(schema, { onboardingDone: true }, env), 0);
  const S = engine.hydrate(schema, Object.assign({ onboardingDone: true }, HEAVY_LOOK), env);
  GRAPH_PICKS.forEach((pick, i) => { S.graphStyles = GS.withStyle(S, i + 1, Object.assign({}, start, pick)); });
  Object.keys(GRAPH_NAMES).forEach((k) => { S.graphStyles = GS.withName(S, Number(k), GRAPH_NAMES[k]); });
  return { stored: engine.serialize(schema, S, env), schema: schema, env: env };
}

/**
 * A preset of the heavy look as its Copy gives its text: what the app's presets hold.
 * @param {string} name The preset's name.
 * @returns {string}
 */
function heavyText(name) {
  const { stored, schema, env } = heavySettings();
  const look = require(path.join(SRC, 'page/settings/saved-presets-look.js'));
  const presets = require(path.join(SRC, 'settings/domain/saved-presets.js'));
  return presets.toText(look.makePreset(schema, stored, env, name, '3.7.0'));
}

/**
 * Five of the app's presets as heavy as users' heaviest, as app-presets.js ENTRIES holds them.
 * @returns {Array<{id: string, text: string}>}
 */
function heavyEntries() {
  return [1, 2, 3, 4, 5].map((n) => ({ id: 'heavy-look-' + n, text: heavyText('Heavy look ' + n) }));
}

module.exports = { GRAPH_PICKS, TEMP_COLOR_KEYS, heavySettings, heavyEntries, withoutTempColors };
