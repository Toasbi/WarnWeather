// test/helpers/app-presets.js
// The app's presets in tests (src/pkjs/settings/domain/app-presets.js). A test stands in
// TEST_APP_PRESET (or its own) for the owner's, and its own for those made for each watch, in Node
// (standIn), or hands a page the presets the phone would with them as the watch's app's presets
// (handOver), and reads those made for a watch (madeOf). Also the heaviest list of saved presets
// (heaviestList), which the phone's storage and the URL budget test hold, a list that leaves the
// room a test asks for (listLeaving) or too little for a preset (listShortOf), and a preset's text
// as the dev builds' Copy gave it (formatOne).
'use strict';
const assert = require('node:assert/strict');
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
const { seeded, below, randomText, LOWER, KEY_CHARS, WIDE } = require('./random-text.js');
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
 * Stand entries in for the owner's presets (app-presets.js ENTRIES), and where given presets for
 * those made for each watch (MADE), until the test ends.
 * @param {Object} t The test.
 * @param {Array<{id: string, text: string}>} entries The owner's presets for the test.
 * @param {Object<string, Array<Object>>} [made] Each watch's made presets (each with its id), by
 *   the watch, '' for one the page doesn't know; packed as the module holds them.
 * @returns {void}
 */
function standIn(t, entries, made) {
  const keep = { entries: appPresets.ENTRIES, made: appPresets.MADE };
  appPresets.ENTRIES = entries;
  if (made) {
    appPresets.MADE = {};
    Object.keys(made).forEach((w) => { appPresets.MADE[w] = made[w].length ? presets.packList(made[w]) : ''; });
  }
  t.after(() => {
    appPresets.ENTRIES = keep.entries;
    appPresets.MADE = keep.made;
  });
}

/**
 * What the phone hands the settings page for its presets (settings/adapter/saved-presets-store.js
 * pageData) on a watch whose app's presets are entries alone, whatever watch each was saved on: the
 * stored list, packed, and apart from it them, read as the module reads the owner's (app-presets.js
 * all), packed as a list.
 * @param {Array<{id: string, text: string}>} entries The app's presets.
 * @param {?Array<Object>} stored The stored list, null for none.
 * @returns {{presets: string, appPresets: string}} userData.presets and userData.appPresets.
 */
function handOver(entries, stored) {
  const keep = appPresets.ENTRIES;
  appPresets.ENTRIES = entries;
  try {
    return { presets: presets.listText(stored), appPresets: presets.packList(appPresets.all()) };
  } finally {
    appPresets.ENTRIES = keep;
  }
}

/**
 * The presets made for a watch, as the module holds them (app-presets.js MADE): its list unpacked.
 * @param {string} watch The watch, '' for one the page doesn't know.
 * @returns {Array<Object>}
 */
function madeOf(watch) {
  return appPresets.MADE[watch] ? presets.unpackList(appPresets.MADE[watch]) : [];
}

/**
 * A preset's text as the dev builds' Copy gave it (format 1): the header line, then the JSON, one
 * setting a line: the format, then the preset's fields, its id only where it has one (a preset read
 * back has an empty one, which no text held).
 * @param {Object} preset The preset.
 * @returns {string}
 */
function formatOne(preset) {
  const fields = Object.assign({ format: 1 }, preset);
  if (!fields.id) { delete fields.id; }
  return 'WarnWeather preset, format 1' + (preset.version ? ', v' + preset.version + (preset.build ? ' ' + preset.build : '')
    : '') + (preset.watch ? ', watch ' + preset.watch : '') + '\n' + JSON.stringify(fields, null, 1) + '\n';
}

/**
 * One of the heaviest presets: every field at its longest, of random characters no packer can
 * shorten (an id of its own, a name of wide characters), and one value under a key of its own, a
 * text of `length` wide characters.
 * @param {function(): number} rnd A random source (random-text.js seeded).
 * @param {number} length The value's length.
 * @returns {Object} The preset, as cleanPreset keeps it.
 */
function heaviestPreset(rnd, length) {
  const digits = () => String(100 + below(rnd, 900));
  return { id: randomText(rnd, 1, 'abcdefghijklmnopqrstuvwxyz') + randomText(rnd, presets.ID_MAX - 1, LOWER + '-'),
    name: randomText(rnd, presets.NAME_MAX, WIDE),
    watch: randomText(rnd, 1, 'abcdefghijklmnopqrstuvwxyz') + randomText(rnd, presets.WATCH_MAX - 1, LOWER),
    version: digits() + '.' + digits() + '.' + digits(),
    build: randomText(rnd, presets.BUILD_MAX, 'abcdefghijklmnopqrstuvwxyz'),
    values: { ['K' + randomText(rnd, 63, KEY_CHARS)]: randomText(rnd, length, WIDE) } };
}

/**
 * The heaviest list of saved presets (saved-presets.js): MAX_PRESETS of them (heaviestPreset), each
 * value as long as the list's text the phone hands the page (listText) leaves room for: ROOM, to the
 * last few characters. The same list at every call.
 * @returns {Array<Object>} The presets.
 */
function heaviestList() {
  const make = (length, last) => {
    const rnd = seeded(20261213);
    const list = [];
    for (let i = 0; i < presets.MAX_PRESETS; i += 1) {
      list.push(heaviestPreset(rnd, length + (i === presets.MAX_PRESETS - 1 ? last : 0)));
    }
    return list;
  };
  const sizes = new Map();
  const sizeOf = (length, last) => {
    const key = length + '/' + last;
    if (!sizes.has(key)) { sizes.set(key, presets.packedSize(make(length, last))); }
    return sizes.get(key);
  };
  // The longest n up to max whose list fits ROOM (sizeAt(n) <= ROOM). Random wide characters, which
  // no packer shortens, pack at a rate of their own, so the list's size grows with n in a line near
  // enough to put n where the line through two packs meets ROOM; a pack on either side of it says
  // it is the edge, and a step makes up for a line a little off.
  const longest = (sizeAt, max) => {
    const rate = (sizeAt(64) - sizeAt(0)) / 64;
    let n = Math.max(0, Math.min(max, Math.floor((presets.ROOM - sizeAt(0)) / rate)));
    while (n > 0 && sizeAt(n) > presets.ROOM) { n -= 1; }
    while (n < max && sizeAt(n + 1) <= presets.ROOM) { n += 1; }
    return n;
  };
  // The longest value each fits with (fit), then the last one's longer still: each within
  // VALUE_MAX, which a longer one would be left out for (cleanValues).
  const fit = longest((n) => sizeOf(n, 0), presets.VALUE_MAX);
  return make(fit, longest((n) => sizeOf(fit, n), presets.VALUE_MAX - fit));
}

/**
 * A list that fits, but leaves room for less than a preset that costs `cost` beside it: one big
 * preset (listLeaving) leaving SPARE, which an addition leaves free, and half of the cost. Asserts
 * both, a test's premises.
 * @param {number} cost What the preset costs, in characters of ROOM (saved-presets.js packedSize).
 * @returns {Array<Object>} The list.
 */
function listShortOf(cost) {
  const big = listLeaving(presets.SPARE + Math.floor(cost / 2));
  assert.ok(presets.fits(big), 'premise: the list fits');
  assert.ok(presets.ROOM - presets.SPARE - presets.packedSize(big) < cost,
    'premise: it leaves room for less than ' + cost + ' characters');
  return big;
}

/**
 * A list that ends in one big preset and leaves about `left` characters of ROOM (as the page counts
 * them: saved-presets.js packedSize), a few more at most: values of random wide characters, which no
 * packer shortens, each within VALUE_MAX.
 * @param {number} left The characters of ROOM to leave.
 * @param {Array<Object>} [before] Presets before the big one.
 * @returns {Array<Object>} The list.
 */
function listLeaving(left, before) {
  const text = randomText(seeded(4242), Math.ceil(presets.ROOM / 4), WIDE);
  const make = (n) => {
    const values = {};
    for (let i = 0; i * presets.VALUE_MAX < n; i += 1) {
      values['fill' + i] = text.slice(i * presets.VALUE_MAX, Math.min(n, (i + 1) * presets.VALUE_MAX));
    }
    return (before || []).concat([{ name: 'Big', watch: 'emery', version: '3.7.0', build: 'dev', values: values }]);
  };
  let fit = 0;
  let over = text.length + 1;
  while (over - fit > 1) {
    const mid = Math.floor((fit + over) / 2);
    if (presets.packedSize(make(mid)) <= presets.ROOM - left) { fit = mid; } else { over = mid; }
  }
  return make(fit);
}

module.exports = { TEST_APP_PRESET, standIn, handOver, madeOf, formatOne, heaviestList, listLeaving, listShortOf };
