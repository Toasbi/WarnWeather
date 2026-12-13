// test/helpers/precip-presets.js
// Saved presets holding Chance of rain's dark colours from before 3.7.0's re-tune
// (src/pkjs/settings/domain/migrations/precip-colors.js), as the settings page holds them
// ('#RRGGBB'): a preset whose values Apply and Import take as this app holds the look
// (src/pkjs/settings/domain/migrations/saved-presets.js).
'use strict';
const GS = require('../../src/pkjs/forecast-graphs/domain/graph-styles.js');

/** Chance of rain's dark built-ins before 3.7.0. */
const OLD_PRECIP = Object.freeze({ gcPrecipLineDark: '#55AAFF', gcPrecipFillDark: '#0055AA', gcPrecipNightDark: '#0000AA' });
/** And from 3.7.0. */
const NEW_PRECIP = Object.freeze({ gcPrecipLineDark: '#00FFFF', gcPrecipFillDark: '#0000AA', gcPrecipNightDark: '#000055' });
/** A night colour picked in place of the old built-in. */
const PICKED = Object.freeze({ gcPrecipNightDark: '#550055' });

/**
 * @param {Object} values Settings, a preset's values, or one graph's.
 * @returns {Object} Its three dark Chance of rain colours.
 */
function darkPrecipOf(values) {
  return { gcPrecipLineDark: values.gcPrecipLineDark, gcPrecipFillDark: values.gcPrecipFillDark,
    gcPrecipNightDark: values.gcPrecipNightDark };
}

/**
 * A preset of Chance of rain on the dark theme's old built-ins but for the PICKED night colour. On
 * emery it shows three screens of graphs, the first, graph 2 and a template graph, each holding them.
 * @param {string} version The app that saved it ('' for none). @param {string} watch Its watch.
 * @returns {Object} The preset.
 */
function rainPreset(version, watch) {
  const graph = Object.assign({ secondaryLine: 'precip_prob', secondaryLineFill: true }, OLD_PRECIP, PICKED);
  const values = Object.assign({ secondaryLine: 'precip_prob' }, OLD_PRECIP, PICKED);
  if (watch === 'emery') {
    Object.assign(values, { layoutPreset: 'custom', viewCount: '3', viewBody1: 'forecast', viewBody2: 'forecast',
      viewStyle1: '2', viewStyle2: 't1' });
    values.graphStyles = GS.withStyle(values, 1, graph);
    values.graphStyles = GS.withTemplate(values, 6, 'rain', graph);
  }
  return { name: 'Rain', watch: watch, version: version, build: 'dev', values: values };
}

/**
 * @param {Object} values Settings or a preset's values, with graph 2 and a template graph (rainPreset).
 * @returns {Object[]} Graph 2's and the template graph's dark Chance of rain colours.
 */
function graphsOf(values) {
  const styles = GS.parse(values).styles;
  return [styles[1], styles[6]].map(darkPrecipOf);
}

module.exports = { OLD_PRECIP, NEW_PRECIP, PICKED, darkPrecipOf, rainPreset, graphsOf };
