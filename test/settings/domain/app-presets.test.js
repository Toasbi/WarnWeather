// test/settings/domain/app-presets.test.js
// The app's presets (settings/domain/app-presets.js): the module's own list, read back whole, no
// heavier than the presets the URL budget test stands in for them, and holding no colour re-tuned
// since its texts were made (settings/domain/migrations/saved-presets.js); the list a page starts
// with when nothing is stored; and the app's presets the phone hands a page for Restore. Restore's
// rules are test/settings/domain/saved-presets.test.js's, the page's
// test/page/settings/saved-presets-page.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const { isDeepStrictEqual } = require('node:util');
const migrations = require('../../../src/pkjs/settings/domain/migrations/saved-presets.js');
const { TEST_APP_PRESET, standIn } = require('../../helpers/app-presets.js');
const { rainPreset } = require('../../helpers/precip-presets.js');
const { heavyEntries } = require('../../helpers/heavy-look.js');

/**
 * One of the app's presets for a test, as the module holds one.
 * @param {string} id Its id. @param {string} name Its name. @param {Object} [values] Its values.
 * @returns {{id: string, text: string}}
 */
function entry(id, name, values) {
  return { id: id, text: presets.toText({ name: name, watch: 'basalt', version: '3.6.1', build: 'release',
    values: values || { theme: 'light' } }) };
}

const A = entry('a', 'Alpha');
const B = entry('b', 'Bravo');
const C = entry('c', 'Charlie');

test('the app\'s own presets read back whole, each under an id and a name of its own, and fit a list', () => {
  const ids = appPresets.ENTRIES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'one id each');
  appPresets.ENTRIES.forEach((e) => {
    assert.equal(presets.cleanPreset({ id: e.id }).id, e.id, e.id + ': an id of the shape a list keeps');
    const read = presets.fromText(e.text);
    assert.equal(read.error, '', e.id + ' reads');
    assert.equal(presets.toText(read.preset).trim(), e.text.trim(), e.id + ': the text Copy gives, whole');
  });
  const all = appPresets.all();
  assert.equal(all.length, appPresets.ENTRIES.length, 'none is left out');
  assert.equal(new Set(all.map((p) => p.name)).size, all.length, 'one name each');
  assert.ok(all.length < presets.MAX_PRESETS, 'room for one of the user\'s own');
  assert.deepEqual(presets.cleanList(all), all, 'a list keeps them all, within ROOM');
});

/**
 * The app's presets whose text holds a colour re-tuned after it was made (a built-in moved:
 * settings/domain/migrations/saved-presets.js): Apply and Import would put another colour on the page
 * than the text names.
 * @param {Array<{id: string, text: string}>} entries The app's presets.
 * @returns {string[]} Their ids.
 */
function retunedSince(entries) {
  return entries.filter((e) => {
    const preset = presets.fromText(e.text).preset;
    // migrate takes the values as the settings hold them (the graphs as their JSON text).
    const values = presets.settingsValues(preset.values);
    return !isDeepStrictEqual(migrations.migrate({ version: preset.version, values: values }), values);
  }).map((e) => e.id);
}

test('no preset of the app\'s holds a colour re-tuned since its text was made', (t) => {
  t.mock.method(console, 'log', () => {});
  assert.deepEqual(retunedSince(appPresets.ENTRIES), [],
    'apply it on this build, save it as a preset, and paste the text Copy gives in its place');
  // The check finds one: a text made before 3.7.0 that holds Chance of rain's old dark colours. Made
  // by 3.7.0, they are colours picked on purpose, and Apply keeps them.
  assert.deepEqual(retunedSince([{ id: 'before', text: presets.toText(rainPreset('3.6.1', 'emery')) },
    { id: 'since', text: presets.toText(rainPreset('3.7.0', 'emery')) }, TEST_APP_PRESET]), ['before']);
});

test('the entries are read once for each list of them, and every call hands out presets of its own', (t) => {
  standIn(t, [TEST_APP_PRESET, B]);
  const reads = t.mock.method(presets, 'fromText');
  const first = appPresets.all();
  appPresets.startList();
  appPresets.forRestore([]);
  assert.equal(reads.mock.callCount(), 2, 'each entry read once');
  first[0].name = 'Changed';
  first[0].values.timeFont = 'gothic';
  assert.equal(appPresets.all()[0].name, 'Rain test', 'a caller\'s change stays the caller\'s');
  assert.equal(appPresets.all()[0].values.timeFont, 'bitham', 'its values too');
  standIn(t, [B]);
  assert.deepEqual(appPresets.all().map((p) => p.id), ['b'], 'a new list of entries is read anew');
  assert.equal(reads.mock.callCount(), 3);
});

test('the app\'s own presets cost the settings page\'s URL no more than the heavy ones the budget test stands in', () => {
  // The URL budget test (test/settings/adapter/settings-url-budget.test.js) hands the page five heavy
  // presets in their place, beside a full list: each costs what any preset does (saved-presets.js sizeOf).
  const heavy = heavyEntries().map((e) => presets.fromText(e.text).preset);
  assert.ok(presets.usedRoom(appPresets.all()) <= presets.usedRoom(heavy), presets.usedRoom(appPresets.all())
    + ' URL characters, the heavy ones ' + presets.usedRoom(heavy));
});

test('a list with nothing stored starts with the app\'s presets, each with its id', (t) => {
  standIn(t, [TEST_APP_PRESET, B]);
  const list = appPresets.startList();
  assert.deepEqual(list.map((p) => [p.id, p.name]), [['test-rain', 'Rain test'], ['b', 'Bravo']]);
  assert.equal(list[0].watch, 'emery');
  assert.equal(list[0].values.viewBody1, 'radar');
  list[0].name = 'Changed';
  assert.equal(appPresets.startList()[0].name, 'Rain test', 'each call hands out presets of its own');
  standIn(t, [A, { id: 'Not an id!', text: B.text }, { id: 'broken', text: 'no preset' }]);
  assert.deepEqual(appPresets.startList().map((p) => p.id), ['a'], 'an entry that doesn\'t read is left out');
});

test('for Restore, a page gets each of the app\'s presets its list lacks whole, and those it holds by id and name', (t) => {
  standIn(t, [A, B, C]);
  const [a, b, c] = appPresets.startList();
  const renamed = Object.assign({}, b, { name: 'B, renamed' });
  assert.deepEqual(appPresets.forRestore([renamed, { id: '', name: 'Charlie', watch: '', version: '', build: '',
    values: {} }]), [a, { id: 'b', name: 'Bravo' }, c], 'in the app\'s order; a renamed one by the app\'s name; a '
    + 'preset of the user\'s own under one\'s name isn\'t it');
  assert.deepEqual(appPresets.forRestore([a, b, c]), [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Bravo' },
    { id: 'c', name: 'Charlie' }], 'the start list: each once, in the list');
  assert.deepEqual(appPresets.forRestore([]), [a, b, c], 'an emptied list: each whole');
});
