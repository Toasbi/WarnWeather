// test/settings/adapter/saved-presets-store.test.js
// The phone's copy of the saved presets (settings/adapter/saved-presets-store.js): stored packed, read
// as untrusted (a list the dev builds stored as JSON too), handed to the page as stored (none when
// nothing is), packed with every one of the app's presets for Discover presets, within ROOM, and taken
// out of a Save's settings whenever the Save carries them, stored only when the page edited the list,
// and never at the cost of the Save.
const test = require('node:test');
const assert = require('node:assert/strict');
const { installFakeStorage } = require('../../helpers/clay-harness.js');
const { TEST_APP_PRESET, standIn, heaviestList } = require('../../helpers/app-presets.js');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');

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

/**
 * What the page gets from the phone: the list and the app's presets (saved-presets.js pageLists).
 * @param {{presets: string}} userData pageData's or forPage's.
 * @returns {{list: Array<Object>, app: Array<Object>}}
 */
const handed = (userData) => presets.pageLists(userData.presets);

test.afterEach(() => { delete global.localStorage; });

const RAIN = { id: '', name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { radarColor: 'white' } };
const APP = { id: 'rain-focus', name: 'Renamed', watch: 'emery', version: '3.6.1', build: 'release', values: {} };
const LEAKY = { name: 'Leaky', values: { owmApiKey: 'SECRET', location: '1,2', theme: 'light' } };
const LEAKY_KEPT = { id: '', name: 'Leaky', watch: '', version: '', build: '', values: { theme: 'light' } };

test('the stored list is read as untrusted; nothing stored, or nothing readable, hands the page none, beside the app\'s '
  + 'presets', (t) => {
  standIn(t, [TEST_APP_PRESET]);
  const { store, ps, KEY } = load();
  const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
  // A new install's list starts empty (the owner, 13 Dec: "the all becomes my presets").
  const start = { list: [], app: appPresets.all() };
  assert.equal(KEY, 'settingsPresets');
  assert.deepEqual(Object.keys(ps.forPage()), ['presets'], 'one text: the list and the app\'s presets, packed');
  assert.match(ps.forPage().presets, /^~[A-Za-z0-9_-]+$/);
  assert.deepEqual(handed(ps.forPage()), start, 'nothing stored: no list, and every one of the app\'s presets, whole');
  assert.deepEqual(handed(ps.pageData(null)), start, 'as pageData hands a page them, with no list');
  ['{not json', JSON.stringify({ name: 'not a list' }), '~garbage', presets.packList([RAIN]).slice(0, -3),
    require('../../../src/pkjs/lib/text-pack.js').pack('{"name":"not a list"}')].forEach((held) => {
    store[KEY] = held;
    assert.deepEqual(handed(ps.forPage()), start, held.slice(0, 20));
  });
  const list = [RAIN, APP, 'junk', null, LEAKY];
  store[KEY] = presets.packList(list);
  assert.deepEqual(handed(ps.forPage()).list, [RAIN, APP, LEAKY_KEPT], 'each with its id, a renamed one of the app\'s too');
  assert.deepEqual(handed(ps.forPage()).app, appPresets.all(), 'Discover presets\': every one of the app\'s, whole');
  assert.deepEqual(ps.forPage(), ps.pageData(list), 'as pageData hands a page the list');
  store[KEY] = JSON.stringify(list);
  assert.deepEqual(handed(ps.forPage()).list, [RAIN, APP, LEAKY_KEPT], 'a list the dev builds stored as JSON reads too');
  store[KEY] = presets.packList([]);
  assert.deepEqual(handed(ps.forPage()), { list: [], app: appPresets.all() }, 'a list the user emptied stays empty');
  store[KEY] = '[]';
  assert.deepEqual(handed(ps.forPage()).list, [], 'stored empty by a dev build too');
});

test('a Save\'s presets are taken out of its settings and stored apart, packed', () => {
  const { store, ps, KEY } = load();
  const blob = { theme: 'light', presets: presets.packList([RAIN, APP, { name: '', values: { owmApiKey: 'SECRET' } }]) };
  assert.equal(ps.takeFrom(blob), blob, 'the same settings, to store');
  assert.deepEqual(blob, { theme: 'light' }, 'the settings keep no presets');
  assert.match(store[KEY], /^~[A-Za-z0-9_-]+$/, 'packed');
  assert.deepEqual(presets.unpackList(store[KEY]), [RAIN, APP,
    { id: '', name: 'Preset 3', watch: '', version: '', build: '', values: {} }]);
});

test('a Save that didn\'t touch the list leaves the stored one, and an emptied list is stored empty', () => {
  const { store, ps, KEY } = load({ settingsPresets: presets.packList([RAIN]) });
  const untouched = { theme: 'light', presets: '' };
  assert.deepEqual(ps.takeFrom(untouched), { theme: 'light' }, 'the untouched setting is taken out too');
  assert.deepEqual(ps.takeFrom({ theme: 'light' }), { theme: 'light' });
  assert.deepEqual(presets.unpackList(store[KEY]), [RAIN]);
  assert.deepEqual(ps.takeFrom({ presets: presets.packList([]) }), {});
  assert.deepEqual(presets.unpackList(store[KEY]), [], 'stored empty');
  assert.deepEqual(handed(ps.forPage()).list, []);
  assert.equal(ps.takeFrom(null), null);
});

test('a Save\'s list that doesn\'t read, or that storage can\'t take, leaves the stored one; the settings are saved anyway', (t) => {
  const logs = [];
  t.mock.method(console, 'log', (line) => { logs.push(String(line)); });
  let { store, ps, KEY } = load({ settingsPresets: presets.packList([RAIN]) });
  [presets.packList([APP]).slice(0, -2), '~broken', [APP], 42].forEach((bad) => {
    assert.deepEqual(ps.takeFrom({ theme: 'light', presets: bad }), { theme: 'light' });
    assert.deepEqual(presets.unpackList(store[KEY]), [RAIN], JSON.stringify(bad));
  });
  delete global.localStorage;
  ({ store, ps, KEY } = load({ settingsPresets: presets.packList([RAIN]) }, { failWrites: true }));
  assert.deepEqual(ps.takeFrom({ theme: 'light', presets: presets.packList([APP]) }), { theme: 'light' });
  assert.deepEqual(presets.unpackList(store[KEY]), [RAIN]);
  assert.deepEqual(logs, Array(5).fill('[!] Keeping the presets failed'), 'the log names no preset');
});

test('a list stored before, the graphs as their JSON text, reaches the page as the graphs, and is stored so after a Save', () => {
  const graphs = { names: ['', 'Week'], styles: [null, { secondaryLine: 'feels', forecastHours: '72', gridLines: true }] };
  const old = Object.assign({}, RAIN, { values: { radarColor: 'white', graphStyles: JSON.stringify(graphs) } });
  const { store, ps, KEY } = load({ settingsPresets: JSON.stringify([old]) });
  const list = handed(ps.forPage()).list;
  assert.deepEqual(list, [Object.assign({}, RAIN, { values: { radarColor: 'white', graphStyles: graphs } })]);
  assert.equal(store[KEY], JSON.stringify([old]), 'read, not rewritten: the list stays as it was until a Save edits it');
  ps.takeFrom({ presets: presets.packList(list) });
  assert.deepEqual(presets.unpackList(store[KEY]), list, 'stored packed, as the page holds it');
  assert.deepEqual(handed(ps.forPage()).list, list, 'and read back the same');
});

test('the heaviest list fills the page\'s ROOM beside the app\'s presets, and the phone stores it whole in less', (t) => {
  // MAX_PRESETS presets as little as the codec packs, every field at its longest (heaviestList).
  standIn(t, [TEST_APP_PRESET]);
  const { store, ps, KEY } = load();
  const app = require('../../../src/pkjs/settings/domain/app-presets.js').all();
  const list = heaviestList(app);
  assert.equal(list.length, presets.MAX_PRESETS);
  const text = ps.pageData(list).presets;
  assert.ok(text.length <= presets.ROOM && text.length > presets.ROOM - 8, text.length + ' characters: ROOM, filled');
  assert.deepEqual(handed(ps.pageData(list)).list.map((p) => p.id), list.map((p) => p.id), 'every one, ids and all');
  ps.takeFrom({ presets: presets.packList(list) });
  assert.deepEqual(presets.unpackList(store[KEY]).map((p) => p.id), list.map((p) => p.id), 'stored whole');
  assert.ok(store[KEY].length <= presets.ROOM, store[KEY].length + ' characters stored');
  // One preset longer, and the list the page gets is the longest start of it that fits.
  const longer = list.map((p, i) => (i === 50 ? Object.assign({}, p, { values: Object.assign({ more: p.name.repeat(5) },
    p.values) }) : p));
  assert.ok(!presets.fits(longer, app), 'premise: one preset longer, and the list doesn\'t fit');
  const cut = handed(ps.pageData(longer)).list;
  assert.ok(cut.length > 50 && cut.length < presets.MAX_PRESETS, cut.length + ' presets');
  assert.deepEqual(cut.map((p) => p.id), longer.slice(0, cut.length).map((p) => p.id), 'its start');
  assert.ok(!presets.fits(longer.slice(0, cut.length + 1), app), 'one more wouldn\'t fit');
});
