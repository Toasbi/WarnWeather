// test/helpers/app-presets.js
// The app's presets in tests (src/pkjs/settings/domain/app-presets.js). The module's own list is
// empty until the owner's texts arrive, so a test stands in TEST_APP_PRESET (or its own) for it,
// in Node (standIn) or on the generated page (the page harness' beforeBoot: standInPage). Also
// what the app's presets cost the settings page's URL (urlCost), which the module's test holds
// to its URL_RESERVE and the URL budget test keeps room for, and the heaviest list of saved
// presets (heaviestList), which the phone's storage and the URL budget test hold.
'use strict';
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');

/**
 * One of the app's presets as the module holds one: an id and the text Copy gives. An emery
 * preset of two screens, the second the rain radar's, with a font every watch has.
 */
const TEST_APP_PRESET = Object.freeze({
  id: 'test-rain',
  text: presets.toText({ name: 'Rain test', watch: 'emery', version: '3.6.1', build: 'release', values: {
    layoutPreset: 'custom', viewCount: '2', viewName1: 'Rain', viewBody1: 'radar', viewLower0: 'radar',
    radarColor: 'white', radarMode: 'graph', statusTopLeft: 'uv', timeFont: 'bitham' } })
});

/**
 * Stand entries in for the module's list until the test ends.
 * @param {Object} t The test.
 * @param {Object} appPresets The module (require'd, or the page's window.AppPresets).
 * @param {Array<{id: string, text: string}>} entries The app's presets for the test.
 * @returns {void}
 */
function standIn(t, appPresets, entries) {
  const keep = appPresets.ENTRIES;
  appPresets.ENTRIES = entries;
  t.after(() => { appPresets.ENTRIES = keep; });
}

/**
 * The page harness' beforeBoot that stands entries in for the page's own list.
 * @param {Array<{id: string, text: string}>} entries The app's presets for the page.
 * @returns {function(Object): void}
 */
function standInPage(entries) {
  return (w) => { w.AppPresets.ENTRIES = entries; };
}

/**
 * A string as the page's script writes it, at most: terser writes it in single quotes, ASCII only
 * (config-ui/scripts/build-page.js TERSER_OPTIONS). A '"' goes as it is, a "'" escaped, and every
 * letter beyond ASCII as its escape; a control character as JSON writes it (terser's escape is never
 * longer), and every '<' and '>' escaped (terser escapes those that could end the script).
 * @param {string} s The string.
 * @returns {string} Its literal, quotes and all.
 */
function scriptString(s) {
  return '\'' + JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, '\\\'')
    .replace(/</g, '\\x3c').replace(/>/g, '\\x3e')
    .replace(/[\u0080-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '\'';
}

/**
 * What the app's presets cost the settings page's data: URL at most: each text and id as the
 * page's script writes a string (scriptString), URI-encoded, and the object around them.
 * test/settings/domain/app-presets.test.js holds it to what terser writes of them.
 * @param {Array<{id: string, text: string}>} entries The app's presets.
 * @returns {number} URL characters.
 */
function urlCost(entries) {
  return entries.reduce((n, e) => n + encodeURIComponent(scriptString(e.text)).length
    + encodeURIComponent(scriptString(e.id)).length + encodeURIComponent('{id:,text:},').length, 0);
}

/**
 * The heaviest list of saved presets (saved-presets.js): MAX_PRESETS of them, each with an id of its own
 * and every field at its longest, its name and values written in one character, the values as
 * long as the preset's share of ROOM leaves room for (sizeOf).
 * @param {string} fill The character: 'x' makes the most characters (what storage holds), '\u20ac'
 *   the most URL characters (what the settings page's URL carries).
 * @returns {Array<Object>} The presets.
 */
function heaviestList(fill) {
  const share = presets.ROOM / presets.MAX_PRESETS;
  const step = presets.sizeOf({ name: '', values: { graphStyles: fill } })
    - presets.sizeOf({ name: '', values: { graphStyles: '' } });
  const list = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) {
    const preset = { id: String.fromCharCode(97 + i) + '-'.repeat(presets.ID_MAX - 1),
      name: fill.repeat(presets.NAME_MAX - 1) + i, watch: 'abcdefghijklmnop', version: '333.333.333',
      build: 'abcdefghijkl', values: { graphStyles: '' } };
    preset.values.graphStyles = fill.repeat(Math.floor((share - presets.sizeOf(preset)) / step));
    list.push(preset);
  }
  return list;
}

module.exports = { TEST_APP_PRESET, standIn, standInPage, urlCost, heaviestList };
