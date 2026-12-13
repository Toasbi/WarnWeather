// test/helpers/app-preset-screens.js
// The screens of the app's presets (src/pkjs/settings/domain/app-presets.js), written out by hand:
// the five presets the owner made on a Pebble Time 2 to ship with the app, each holding only what
// its screens show, as the presets store it: every shown screen's per-view keys (its rows, its
// forecast graph's style, length and display, and its Daily summary), how many screens there are,
// the bar 4 to 6 a screen shows, and the one graph their forecast graphs draw. A test reads them as
// a preset is applied (page/settings/saved-presets-look.js applyPlan), every other setting at its
// default. test/page/layout/app-preset-screens.test.js holds every screen to one of Add a screen's
// cards (page/layout/screen-presets.js THE APP'S PRESETS' SCREENS).
'use strict';
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');

/**
 * Screen i's per-view keys: each of `keys` as view<key><i> (custom-layout-schema.js).
 * @param {number} i The screen's place (0 the Default).
 * @param {Object<string, *>} keys The keys without their 'view' and place: Top, Body, Order ...
 * @returns {Object<string, *>}
 */
function view(i, keys) {
  const out = {};
  Object.keys(keys).forEach((k) => { out['view' + k + i] = keys[k]; });
  return out;
}

// The graph every forecast graph of theirs draws, the presets' graph 6 (graph-styles.js THE MODEL:
// styles[5]): the rain chance's thin line over its shaded area, the other lines off, Solid rain bars
// from the bottom, the nights shaded.
const GRAPH_6 = 5;
const styles = [null, null, null, null, null, null];
styles[GRAPH_6] = { secondaryLine: 'precip_prob', secondaryLineStyle: 'line', secondaryLineFill: true, thirdLine: 'off',
  fourthLine: 'off', fifthLine: 'off', barSource: 'rain', rainBarColor: 'white', rainBarFrom: 'bottom', dayNightShading: true };
const GRAPHS = JSON.stringify({ names: ['', '', '', '', '', ''], styles: styles });

// A screen's forecast graph as theirs draw it: graph 6 at a length, with the screen's display.
const FC_24 = { Style: '6', Length: '24', HighLow: 'graph', GridLines: true, Shading: true };
const FC_120 = { Style: '6', Length: '120', HighLow: 'off', GridLines: true, GridValues: 'both', Shading: true };
// The forecast screen on the compact calendar, over 24 hours, its grid line values on the right or
// none.
const COMPACT = { Top: 'cal', TopSize: '2', Body: 'forecast', Upper: 'weather', Lower: 'off', Order: 'TCAB', StripOff: false };
// Daily summary over the 5-day graph as two of them show it: no icons, bold and stacked. The graph
// stands in the top seat, filling it, the Forecast bar under it.
const DAILY_OVER = { Top: 'forecast', TopSize: 'fill', Body: 'none', DailyDays: '5', DailyIcons: false, DailyWeekdays: true,
  DailyBold: true, DailyStack: true };

/**
 * One of the app's presets, as Copy saves it on the Pebble Time 2 it was made on.
 * @param {string} name Its name.
 * @param {number} count How many screens it shows.
 * @param {Array<Object<string, *>>} screens Each screen's keys (view), the Default first.
 * @param {Object<string, *>} [more] What else its screens need.
 * @returns {Object} The preset (saved-presets.js cleanPreset).
 */
function preset(name, count, screens, more) {
  const values = Object.assign({ layoutPreset: 'custom', viewCount: String(count), graphStyles: GRAPHS }, more || {});
  screens.forEach((keys, i) => Object.assign(values, view(i, keys)));
  return presets.cleanPreset({ name: name, watch: 'emery', version: '3.6.1', build: 'dev', values: values });
}

// In the order the app lists them.
const APP_PRESET_SCREENS = Object.freeze([
  // Daily summary over the 5-day graph, the Forecast bar at the bottom; the health graph over the
  // Health bar.
  preset('Weathergraph + Health', 2, [
    Object.assign({ Upper: 'weather', Lower: 'off', Order: 'CTAB', StripOff: false, Daily: '1' }, DAILY_OVER, FC_120),
    { Top: 'health', TopSize: 'fill', Body: 'none', Upper: 'health', Lower: 'off', Order: 'CTAB', StripOff: false }]),
  // The compact calendar over 24 hours; the Health bar in the Watch bar's place over Daily summary
  // over the 5-day graph.
  preset('Basic weather', 2, [
    Object.assign({ GridValues: 'right' }, COMPACT, FC_24),
    Object.assign({ Upper: 'health', Lower: 'weather', Order: 'ACTB', StripOff: true, Daily: '2' }, DAILY_OVER, FC_120)]),
  // The compact calendar over the forecast, the health graph and the rain radar.
  preset('Compact Only', 3, [
    Object.assign({ GridValues: 'off' }, COMPACT, FC_24),
    { Top: 'cal', TopSize: '2', Body: 'health', Upper: 'health', Lower: 'off', Order: 'TCAB', StripOff: false },
    { Top: 'cal', TopSize: '2', Body: 'radar', Upper: 'radar', Lower: 'off', Order: 'TCAB', StripOff: false }]),
  // Daily summary in the Watch bar's place, bold and stacked, over 24 hours.
  preset('Keep it simple', 1, [
    Object.assign({ Top: 'none', Body: 'forecast', Upper: 'weather', Lower: 'off', Order: 'TCAB', StripOff: true,
      Daily: '0', DailyDays: '5', DailyIcons: true, DailyWeekdays: true, DailyBold: true, DailyStack: true,
      GridValues: 'off' }, FC_24)]),
  // The compact calendar over 24 hours; the rain radar under the clock and a bar of the user's own
  // (bar 5), over 24 hours; the Health bar in the Watch bar's place over Daily summary over the
  // 5-day graph.
  preset('Tobi Daily', 3, [
    Object.assign({ GridValues: 'off' }, COMPACT, FC_24),
    Object.assign({ Top: 'radar', TopSize: '2', Body: 'forecast', Upper: 'bar5', Lower: 'off', Order: 'CATB', StripOff: false,
      GridValues: 'right' }, FC_24),
    Object.assign({ Upper: 'health', Lower: 'weather', Order: 'ACTB', StripOff: true, Daily: '2' }, DAILY_OVER, FC_120)],
  { statusBar5Made: true })
]);

module.exports = { APP_PRESET_SCREENS, GRAPH_6 };
