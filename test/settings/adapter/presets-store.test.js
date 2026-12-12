// test/settings/adapter/presets-store.test.js
// The phone's copy of the saved presets (settings/adapter/presets-store.js): read as untrusted,
// handed to the page only when there are some, and taken out of a Save's settings whenever the
// Save carries them, stored only when the page edited the list.
const test = require('node:test');
const assert = require('node:assert/strict');

/**
 * presets-store.js over a fresh fake localStorage (installed before the module loads).
 * @param {Object} [store] What storage holds.
 * @returns {{store: Object, ps: Object, KEY: string}} The storage, the module and its key.
 */
function load(store) {
  store = store || {};
  global.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const ps = require('../../../src/pkjs/settings/adapter/presets-store.js');
  const KEY = require('../../../src/pkjs/settings/domain/storage-keys.js').SETTINGS_PRESETS_KEY;
  return { store, ps, KEY };
}

test.afterEach(() => { delete global.localStorage; });

const RAIN = { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { radarColor: 'white' } };

test('the stored list is read as untrusted, and the page gets it only when there is one', () => {
  const { store, ps, KEY } = load();
  assert.equal(KEY, 'settingsPresets');
  assert.deepEqual(ps.read(), []);
  assert.equal(ps.forPage(), null, 'nothing rides the page\'s URL for no presets');
  store[KEY] = '{not json';
  assert.deepEqual(ps.read(), []);
  store[KEY] = JSON.stringify({ name: 'not a list' });
  assert.deepEqual(ps.read(), []);
  store[KEY] = JSON.stringify([RAIN, 'junk', { name: 'Leaky', values: { owmApiKey: 'SECRET', location: '1,2', theme: 'light' } }]);
  assert.deepEqual(ps.forPage(), [RAIN, { name: 'Leaky', watch: '', version: '', build: '', values: { theme: 'light' } }]);
});

test('a Save\'s presets are taken out of its settings and stored apart', () => {
  const { store, ps, KEY } = load();
  const blob = { theme: 'light', presets: [RAIN, { name: '', values: { owmApiKey: 'SECRET' } }] };
  assert.equal(ps.takeFrom(blob), blob, 'the same settings, to store');
  assert.deepEqual(blob, { theme: 'light' }, 'the settings keep no presets');
  assert.deepEqual(JSON.parse(store[KEY]), [RAIN, { name: 'Preset 2', watch: '', version: '', build: '', values: {} }]);
});

test('a Save that didn\'t touch the list leaves the stored one, and an emptied list is removed', () => {
  const { store, ps, KEY } = load({ settingsPresets: JSON.stringify([RAIN]) });
  const untouched = { theme: 'light', presets: '' };
  assert.deepEqual(ps.takeFrom(untouched), { theme: 'light' }, 'the untouched setting is taken out too');
  assert.deepEqual(ps.takeFrom({ theme: 'light' }), { theme: 'light' });
  assert.deepEqual(JSON.parse(store[KEY]), [RAIN]);
  assert.deepEqual(ps.takeFrom({ presets: [] }), {});
  assert.equal(KEY in store, false);
  assert.equal(ps.takeFrom(null), null);
});
