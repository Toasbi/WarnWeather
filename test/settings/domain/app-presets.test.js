// test/settings/domain/app-presets.test.js
// The app's presets (settings/domain/app-presets.js): the owner's, read back whole, packed into a
// small share of the room the page's URL leaves the presets, and holding no colour re-tuned since its
// texts were made (settings/domain/migrations/saved-presets.js); and how they are read out, each with
// its id, each watch its own: those made for it (app-presets.generated.js), then the owner's saved on
// it. That the generated module is what the settings page makes now is
// test/settings/domain/app-presets-generated.test.js's. What the phone hands a page beside the list is
// test/settings/adapter/saved-presets-store.test.js's; Discover presets on the page is
// test/page/settings/saved-presets-page.test.js's and saved-presets-window.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const { isDeepStrictEqual } = require('node:util');
const migrations = require('../../../src/pkjs/settings/domain/migrations/saved-presets.js');
const { TEST_APP_PRESET, standIn } = require('../../helpers/app-presets.js');
const { rainPreset } = require('../../helpers/precip-presets.js');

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

/**
 * A preset's text as the dev builds' Copy gave it (format 1): the header line, then the JSON, one
 * setting a line.
 * @param {Object} preset The preset. @returns {string}
 */
function formatOne(preset) {
  return 'WarnWeather preset, format 1' + (preset.version ? ', v' + preset.version + (preset.build ? ' ' + preset.build : '')
    : '') + (preset.watch ? ', watch ' + preset.watch : '') + '\n' + JSON.stringify({ format: 1, name: preset.name,
    watch: preset.watch, version: preset.version, build: preset.build, values: preset.values }, null, 1) + '\n';
}

test('the app\'s own presets read back whole, each under an id and a name of its own, and fit a list', () => {
  const ids = appPresets.ENTRIES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'one id each');
  appPresets.ENTRIES.forEach((e) => {
    assert.equal(presets.cleanPreset({ id: e.id }).id, e.id, e.id + ': an id of the shape a list keeps');
    const read = presets.fromText(e.text);
    assert.equal(read.error, '', e.id + ' reads');
    assert.ok([presets.toText(read.preset), formatOne(read.preset)].indexOf(e.text.trim() + '\n') !== -1,
      e.id + ': the text Copy gives, or the dev builds\' Copy gave, whole');
    assert.deepEqual(presets.fromText(presets.toText(read.preset)), read, e.id + ': its Copy reads back the same');
  });
  const all = appPresets.all();
  assert.equal(all.length, appPresets.ENTRIES.length, 'none is left out');
  assert.equal(new Set(all.map((p) => p.name)).size, all.length, 'one name each');
  assert.ok(all.length < presets.MAX_PRESETS, 'room for one of the user\'s own');
  assert.deepEqual(presets.cleanList(all, all), all, 'a list keeps them all, within ROOM');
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

test('the app\'s own presets pack into a small share of the room the page\'s URL leaves the presets', () => {
  // The phone hands the page the list and the app's presets packed together, ROOM characters at most
  // (saved-presets.js pageText): what the app's take, the user's list can't.
  const size = presets.packedSize([], appPresets.all());
  assert.ok(size <= presets.ROOM / 20, size + ' of ' + presets.ROOM + ' characters');
});

test('the app\'s presets read out in their order, each with its id and of its own at every call; a new list holds none',
  (t) => {
    standIn(t, [TEST_APP_PRESET, B]);
    const list = appPresets.all();
    assert.deepEqual(list.map((p) => [p.id, p.name]), [['test-rain', 'Rain test'], ['b', 'Bravo']]);
    assert.equal(list[0].watch, 'emery');
    assert.equal(list[0].values.viewBody1, 'radar');
    list[0].name = 'Changed';
    assert.equal(appPresets.all()[0].name, 'Rain test', 'each call hands out presets of its own');
    // An entry that doesn't read, or whose id a list doesn't keep, is a bug in the module: it throws.
    [{ id: 'Not an id!', text: B.text }, { id: 'broken', text: 'no preset' }].forEach((bad) => {
      standIn(t, [A, bad]);
      assert.throws(() => appPresets.all(), { message: 'The app\'s preset ' + bad.id + ' doesn\'t read as one' },
        bad.id);
    });
    // The owner, 13 Dec: "the all becomes my presets", the user's own; a new install's starts empty.
    assert.deepEqual(Object.keys(appPresets).sort(), ['ENTRIES', 'MADE', 'all', 'forWatch', 'offeredOn'],
      'nothing hands them out as a list to start');
  });

test('each watch gets its own: those made for it, then the owner\'s saved on it; aplite none, a watch the page '
  + 'doesn\'t know those made for one', (t) => {
  const made = (watch, id) => ({ id: id, name: id, watch: watch, version: '3.7.0', build: 'release',
    values: { theme: 'light' } });
  const basaltOwn = entry('basalt-own', 'Basalt own');
  standIn(t, [TEST_APP_PRESET, basaltOwn], { emery: [made('emery', 'e-1'), made('emery', 'e-2')],
    basalt: [made('basalt', 'b-1')], aplite: [], '': [made('', 'u-1')] });
  const ids = (w) => appPresets.forWatch(w).map((p) => p.id);
  assert.deepEqual(ids('emery'), ['e-1', 'e-2', 'test-rain'], 'made first, then the owner\'s saved on it');
  assert.deepEqual(ids('basalt'), ['b-1', 'basalt-own']);
  assert.deepEqual(ids('aplite'), [], 'aplite: none');
  ['', 'gabbro', undefined, null].forEach((w) => assert.deepEqual(ids(w), ['u-1'], String(w) + ': those made for a watch '
    + 'the page doesn\'t know'));
  assert.deepEqual(appPresets.forWatch('emery')[0], made('emery', 'e-1'), 'each whole, with its id');
  const first = appPresets.forWatch('emery');
  first[0].name = 'Changed';
  assert.equal(appPresets.forWatch('emery')[0].name, 'e-1', 'each call hands out presets of its own');
  // Whether Discover presets has any, told without unpacking them.
  assert.deepEqual(['emery', 'basalt', 'aplite', '', 'gabbro'].map(appPresets.offeredOn), [true, true, false, true, true]);
  standIn(t, [basaltOwn], { aplite: [] });
  assert.equal(appPresets.offeredOn('basalt'), true, 'the owner\'s alone');
  assert.equal(appPresets.offeredOn('emery'), false);
  // A made preset whose id a list doesn't keep is a bug in the generated module: it throws.
  standIn(t, [], { emery: [made('emery', 'Not an id!')] });
  assert.throws(() => appPresets.forWatch('emery'), { message: 'The app\'s preset Not an id! doesn\'t read as one' });
});
