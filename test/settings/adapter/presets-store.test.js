// test/settings/adapter/presets-store.test.js
// The phone's copy of the saved presets (settings/adapter/presets-store.js): read as untrusted,
// handed to the page as stored (null when nothing is: the page then starts with the app's
// presets; [] for a list the user emptied), and taken out of a Save's settings whenever the Save
// carries them, stored only when the page edited the list, and never at the cost of the Save.
const test = require('node:test');
const assert = require('node:assert/strict');

/**
 * presets-store.js over a fresh fake localStorage (installed before the module loads).
 * @param {Object} [store] What storage holds.
 * @param {Object} [opts] {failWrites: true}: every write throws, as a full storage does.
 * @returns {{store: Object, ps: Object, KEY: string}} The storage, the module and its key.
 */
function load(store, opts) {
  store = store || {};
  global.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => {
      if (opts && opts.failWrites) { throw new Error('QuotaExceededError'); }
      store[k] = String(v);
    },
    removeItem: (k) => { delete store[k]; }
  };
  const ps = require('../../../src/pkjs/settings/adapter/presets-store.js');
  const KEY = require('../../../src/pkjs/settings/domain/storage-keys.js').SETTINGS_PRESETS_KEY;
  return { store, ps, KEY };
}

test.afterEach(() => { delete global.localStorage; });

const RAIN = { id: '', name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { radarColor: 'white' } };
const APP = { id: 'rain-focus', name: 'Renamed', watch: 'emery', version: '3.6.1', build: 'release', values: {} };

test('the stored list is read as untrusted; nothing stored, or nothing readable, reads as none', () => {
  const { store, ps, KEY } = load();
  assert.equal(KEY, 'settingsPresets');
  assert.equal(ps.read(), null);
  assert.equal(ps.forPage(), null, 'nothing stored: the page starts with the app\'s presets');
  store[KEY] = '{not json';
  assert.equal(ps.forPage(), null);
  store[KEY] = JSON.stringify({ name: 'not a list' });
  assert.equal(ps.forPage(), null);
  store[KEY] = JSON.stringify([RAIN, APP, 'junk', { name: 'Leaky', values: { owmApiKey: 'SECRET', location: '1,2', theme: 'light' } }]);
  assert.deepEqual(ps.forPage(), [RAIN, APP, { id: '', name: 'Leaky', watch: '', version: '', build: '', values: { theme: 'light' } }],
    'each with its id, a renamed one of the app\'s too');
  store[KEY] = '[]';
  assert.deepEqual(ps.forPage(), [], 'a list the user emptied stays empty');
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
  assert.deepEqual(ps.forPage(), []);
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

test('the heaviest list the phone stores holds MAX_PRESETS presets in less than ROOM and their fields', () => {
  // The phone's storage holds the list as JSON: each character at most one of ROOM, which counts
  // a character's URL cost (presets.js sizeOf), and each preset's fields at their longest.
  const { store, ps, KEY } = load();
  const presets = require('../../../src/pkjs/settings/domain/presets.js');
  const list = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) {
    const p = { id: 'a'.repeat(presets.ID_MAX), name: 'n'.repeat(presets.NAME_MAX), watch: 'abcdefghijklmnop',
      version: '333.333.333', build: 'abcdefghijkl', values: { graphStyles: '' } };
    while (presets.sizeOf(p) + 1 <= presets.ROOM / presets.MAX_PRESETS) { p.values.graphStyles += 'x'; }
    list.push(p);
  }
  ps.takeFrom({ presets: list });
  assert.equal(JSON.parse(store[KEY]).length, presets.MAX_PRESETS);
  assert.ok(store[KEY].length <= presets.ROOM, store[KEY].length + ' characters stored');
});
