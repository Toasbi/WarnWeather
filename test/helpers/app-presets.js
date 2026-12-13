// test/helpers/app-presets.js
// The app's presets in tests (src/pkjs/settings/domain/app-presets.js). A test stands in
// TEST_APP_PRESET (or its own) for the owner's, in Node (standIn), or hands a page the presets the
// phone would with them (handOver). Also the heaviest list of saved presets (heaviestList), which
// the phone's storage and the URL budget test hold.
'use strict';
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
const appPresets = require('../../src/pkjs/settings/domain/app-presets.js');

/**
 * One of the app's presets as the module holds one: an id and the text Copy gives. An emery
 * preset of two screens, the second the rain radar's, with a font every watch has.
 */
const TEST_APP_PRESET = Object.freeze({
  id: 'test-rain',
  text: presets.toText({ name: 'Rain test', watch: 'emery', version: '3.6.1', build: 'release', values: {
    layoutPreset: 'custom', viewCount: '2', viewBody1: 'radar', viewLower0: 'radar',
    radarColor: 'white', radarMode: 'graph', statusTopLeft: 'uv', timeFont: 'bitham' } })
});

/**
 * Stand entries in for the module's list until the test ends.
 * @param {Object} t The test.
 * @param {Array<{id: string, text: string}>} entries The app's presets for the test.
 * @returns {void}
 */
function standIn(t, entries) {
  const keep = appPresets.ENTRIES;
  appPresets.ENTRIES = entries;
  t.after(() => { appPresets.ENTRIES = keep; });
}

/**
 * What the phone hands the settings page for its presets (settings/adapter/saved-presets-store.js
 * forPage), with entries standing in for the app's presets: the stored list, cleaned, or with none
 * stored the app's presets (app-presets.js startList); and the app's presets for Restore
 * (app-presets.js forRestore).
 * @param {Array<{id: string, text: string}>} entries The app's presets.
 * @param {?Array<Object>} stored The stored list, null for none.
 * @returns {{presets: Array<Object>, appPresets: Array<Object>}} userData.presets and userData.appPresets.
 */
function handOver(entries, stored) {
  const keep = appPresets.ENTRIES;
  appPresets.ENTRIES = entries;
  try {
    const list = Array.isArray(stored) ? presets.cleanList(stored) : appPresets.startList();
    return { presets: list, appPresets: appPresets.forRestore(list) };
  } finally {
    appPresets.ENTRIES = keep;
  }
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

module.exports = { TEST_APP_PRESET, standIn, handOver, heaviestList };
