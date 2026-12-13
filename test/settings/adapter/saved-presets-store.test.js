// test/settings/adapter/saved-presets-store.test.js
// The phone's copy of the saved presets (settings/adapter/saved-presets-store.js): read as untrusted,
// handed to the page as stored (the app's presets when nothing is; [] for a list the user emptied),
// with every one of the app's presets for Restore, and taken out of a Save's settings whenever the
// Save carries them, stored only when the page edited the list, and never at the cost of the Save.
const test = require('node:test');
const assert = require('node:assert/strict');
const { installFakeStorage } = require('../../helpers/clay-harness.js');
const { TEST_APP_PRESET, standIn, heaviestList } = require('../../helpers/app-presets.js');

/**
 * saved-presets-store.js over a fresh fake localStorage (installed before the module loads).
 * @param {Object} [held] What storage holds.
 * @param {Object} [opts] {failWrites: true}: every write throws, as a full storage does.
 * @returns {{store: Object, ps: Object, KEY: string}} The storage, the module and its key.
 */
function load(held, opts) {
  const store = Object.assign(installFakeStorage(), held || {});
  if (opts && opts.failWrites) {
    global.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  }
  const ps = require('../../../src/pkjs/settings/adapter/saved-presets-store.js');
  const KEY = require('../../../src/pkjs/settings/domain/storage-keys.js').SETTINGS_PRESETS_KEY;
  return { store, ps, KEY };
}

test.afterEach(() => { delete global.localStorage; });

const RAIN = { id: '', name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { radarColor: 'white' } };
const APP = { id: 'rain-focus', name: 'Renamed', watch: 'emery', version: '3.6.1', build: 'release', values: {} };

test('the stored list is read as untrusted; nothing stored, or nothing readable, hands the page the app\'s presets', (t) => {
  standIn(t, [TEST_APP_PRESET]);
  const { store, ps, KEY } = load();
  const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
  const start = { presets: appPresets.startList(), appPresets: appPresets.all() };
  assert.equal(KEY, 'settingsPresets');
  assert.deepEqual(ps.forPage(), start, 'nothing stored: the app\'s presets, and Restore\'s, each whole');
  assert.deepEqual(ps.pageData(null), start, 'as pageData hands a page them, with no list');
  store[KEY] = '{not json';
  assert.deepEqual(ps.forPage(), start);
  store[KEY] = JSON.stringify({ name: 'not a list' });
  assert.deepEqual(ps.forPage(), start);
  store[KEY] = JSON.stringify([RAIN, APP, 'junk', null, { name: 'Leaky', values: { owmApiKey: 'SECRET', location: '1,2', theme: 'light' } }]);
  assert.deepEqual(ps.forPage().presets, [RAIN, APP, { id: '', name: 'Leaky', watch: '', version: '',
    build: '', values: { theme: 'light' } }], 'each with its id, a renamed one of the app\'s too');
  assert.deepEqual(ps.forPage().appPresets, appPresets.all(), 'Restore\'s: every one of the app\'s, whole');
  assert.deepEqual(ps.forPage(), ps.pageData(JSON.parse(store[KEY])), 'as pageData hands a page the list');
  store[KEY] = '[]';
  assert.deepEqual(ps.forPage(), { presets: [], appPresets: appPresets.all() }, 'a list the user emptied stays empty');
});

test('a Save\'s presets are taken out of its settings and stored apart', () => {
  const { store, ps, KEY } = load();
  const blob = { theme: 'light', presets: [RAIN, APP, { name: '', values: { owmApiKey: 'SECRET' } }] };
  assert.equal(ps.takeFrom(blob), blob, 'the same settings, to store');
  assert.deepEqual(blob, { theme: 'light' }, 'the settings keep no presets');
  assert.deepEqual(JSON.parse(store[KEY]), [RAIN, APP,
    { id: '', name: 'Preset 3', watch: '', version: '', build: '', values: {} }]);
});

test('a Save that didn\'t touch the list leaves the stored one, and an emptied list is stored empty', () => {
  const { store, ps, KEY } = load({ settingsPresets: JSON.stringify([RAIN]) });
  const untouched = { theme: 'light', presets: '' };
  assert.deepEqual(ps.takeFrom(untouched), { theme: 'light' }, 'the untouched setting is taken out too');
  assert.deepEqual(ps.takeFrom({ theme: 'light' }), { theme: 'light' });
  assert.deepEqual(JSON.parse(store[KEY]), [RAIN]);
  assert.deepEqual(ps.takeFrom({ presets: [] }), {});
  assert.equal(store[KEY], '[]', 'stored empty: the app\'s presets don\'t come back by themselves');
  assert.deepEqual(ps.forPage().presets, []);
  assert.equal(ps.takeFrom(null), null);
});

test('a list storage can\'t take leaves the stored one, and the settings are saved anyway', (t) => {
  const logs = [];
  t.mock.method(console, 'log', (line) => { logs.push(String(line)); });
  const { store, ps, KEY } = load({ settingsPresets: JSON.stringify([RAIN]) }, { failWrites: true });
  const blob = { theme: 'light', presets: [APP] };
  assert.deepEqual(ps.takeFrom(blob), { theme: 'light' });
  assert.deepEqual(JSON.parse(store[KEY]), [RAIN]);
  assert.deepEqual(logs, ['[!] Keeping the presets failed'], 'the log names no preset');
});

test('a list stored before, the graphs as their JSON text, reaches the page as the graphs, and is stored so after a Save', () => {
  const graphs = { names: ['', 'Week'], styles: [null, { secondaryLine: 'feels', forecastHours: '72', gridLines: true }] };
  const old = Object.assign({}, RAIN, { values: { radarColor: 'white', graphStyles: JSON.stringify(graphs) } });
  const { store, ps, KEY } = load({ settingsPresets: JSON.stringify([old]) });
  const handed = ps.forPage().presets;
  assert.deepEqual(handed, [Object.assign({}, RAIN, { values: { radarColor: 'white', graphStyles: graphs } })]);
  assert.equal(store[KEY], JSON.stringify([old]), 'read, not rewritten: the list stays as it was until a Save edits it');
  ps.takeFrom({ presets: handed });
  assert.deepEqual(JSON.parse(store[KEY]), handed, 'stored as the page holds it');
  assert.deepEqual(ps.forPage().presets, handed, 'and read back the same');
});

test('the heaviest list the phone stores holds MAX_PRESETS presets in less than ROOM and their fields', () => {
  // The phone's storage holds the list as JSON: each character at most one of ROOM, which counts
  // a character's URL cost (saved-presets.js sizeOf), and each preset's fields at their longest.
  const { store, ps, KEY } = load();
  const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
  const list = heaviestList('x');
  assert.equal(presets.usedRoom(list), presets.ROOM, 'the presets fill ROOM');
  ps.takeFrom({ presets: list });
  assert.deepEqual(JSON.parse(store[KEY]).map((p) => p.id), list.map((p) => p.id), 'every one, ids and all');
  assert.ok(store[KEY].length <= presets.ROOM, store[KEY].length + ' characters stored');
});
