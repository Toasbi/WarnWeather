// test/settings/adapter/saved-presets-store.test.js
// The phone's copy of the saved presets (settings/adapter/saved-presets-store.js): stored packed, read
// as untrusted (a list the dev builds stored as JSON too), handed to the page as stored (none when
// nothing is), within ROOM on every watch, and apart from it the app's presets of the page's watch for
// Discover presets; taken out of a Save's settings whenever the Save carries them, stored only when the
// page edited the list, and never at the cost of the Save. A clean text goes on as it came, never
// packed again.
const test = require('node:test');
const assert = require('node:assert/strict');
const { installFakeStorage } = require('../../helpers/clay-harness.js');
const { TEST_APP_PRESET, standIn, heaviestList } = require('../../helpers/app-presets.js');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const textPack = require('../../../src/pkjs/lib/text-pack.js');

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
 * What the page gets from the phone: the list, and apart from it the app's presets, each packed
 * (saved-presets.js unpackList).
 * @param {{presets: string, appPresets: string}} userData pageData's or forPage's.
 * @returns {{list: Array<Object>, app: Array<Object>}}
 */
const handed = (userData) => ({ list: presets.unpackList(userData.presets), app: presets.unpackList(userData.appPresets) });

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
  const start = { list: [], app: appPresets.forWatch('emery') };
  assert.equal(KEY, 'settingsPresets');
  assert.deepEqual(Object.keys(ps.forPage('emery')), ['presets', 'appPresets'], 'the list, and apart from it the app\'s');
  assert.match(ps.forPage('emery').presets, /^~[A-Za-z0-9_-]+$/);
  assert.match(ps.forPage('emery').appPresets, /^~[A-Za-z0-9_-]+$/);
  assert.deepEqual(handed(ps.forPage('emery')), start, 'nothing stored: no list, and the watch\'s app\'s presets, whole');
  assert.deepEqual(handed(ps.pageData(null, 'emery')), start, 'as pageData hands a page them, with no list');
  ['{not json', JSON.stringify({ name: 'not a list' }), '~garbage', presets.packList([RAIN]).slice(0, -3),
    require('../../../src/pkjs/lib/text-pack.js').pack('{"name":"not a list"}')].forEach((held) => {
    store[KEY] = held;
    assert.deepEqual(handed(ps.forPage('emery')), start, held.slice(0, 20));
  });
  const list = [RAIN, APP, 'junk', null, LEAKY];
  store[KEY] = presets.packList(list);
  assert.deepEqual(handed(ps.forPage('emery')).list, [RAIN, APP, LEAKY_KEPT], 'each with its id, a renamed one of the app\'s too');
  assert.deepEqual(handed(ps.forPage('emery')).app, appPresets.forWatch('emery'),
    'Discover presets\': the watch\'s app\'s presets, whole');
  assert.deepEqual(ps.forPage('emery'), ps.pageData(list, 'emery'), 'as pageData hands a page the list');
  // Each watch its own, beside the same list (app-presets.js forWatch).
  ['basalt', 'aplite', ''].forEach((watch) => {
    assert.deepEqual(handed(ps.forPage(watch)), { list: [RAIN, APP, LEAKY_KEPT], app: appPresets.forWatch(watch) }, watch);
    assert.deepEqual(ps.pageData(list, watch), { presets: presets.listText(list),
      appPresets: presets.packList(appPresets.forWatch(watch)) }, watch);
  });
  assert.deepEqual(handed(ps.forPage('aplite')).app, [], 'aplite: none');
  store[KEY] = JSON.stringify(list);
  assert.deepEqual(handed(ps.forPage('emery')).list, [RAIN, APP, LEAKY_KEPT], 'a list the dev builds stored as JSON reads too');
  store[KEY] = presets.packList([]);
  assert.deepEqual(handed(ps.forPage('emery')), { list: [], app: appPresets.forWatch('emery') },
    'a list the user emptied stays empty');
  store[KEY] = '[]';
  assert.deepEqual(handed(ps.forPage('emery')).list, [], 'stored empty by a dev build too');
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
  assert.deepEqual(handed(ps.forPage('emery')).list, []);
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
  const list = handed(ps.forPage('emery')).list;
  assert.deepEqual(list, [Object.assign({}, RAIN, { values: { radarColor: 'white', graphStyles: graphs } })]);
  assert.equal(store[KEY], JSON.stringify([old]), 'read, not rewritten: the list stays as it was until a Save edits it');
  ps.takeFrom({ presets: presets.packList(list) });
  assert.deepEqual(presets.unpackList(store[KEY]), list, 'stored packed, as the page holds it');
  assert.deepEqual(handed(ps.forPage('emery')).list, list, 'and read back the same');
});

test('the heaviest list fills ROOM on every watch, whatever its app\'s presets, and the phone stores it whole', (t) => {
  // MAX_PRESETS presets as little as the codec packs, every field at its longest (heaviestList). The
  // app's presets ride apart (userData.appPresets): the list's room is the same beside the Pebble Time
  // 2's, the most (test/settings/domain/app-presets.test.js), as beside aplite's, none.
  standIn(t, [TEST_APP_PRESET]);
  const { store, ps, KEY } = load();
  const list = heaviestList();
  assert.equal(list.length, presets.MAX_PRESETS);
  ['emery', 'basalt', 'aplite'].forEach((watch) => {
    const text = ps.pageData(list, watch).presets;
    assert.ok(text.length <= presets.ROOM && text.length > presets.ROOM - 8, watch + ': ' + text.length
      + ' characters: ROOM, filled');
    assert.deepEqual(handed(ps.pageData(list, watch)).list.map((p) => p.id), list.map((p) => p.id),
      watch + ': every one, ids and all');
  });
  ps.takeFrom({ presets: presets.packList(list) });
  assert.deepEqual(presets.unpackList(store[KEY]).map((p) => p.id), list.map((p) => p.id), 'stored whole');
  assert.ok(store[KEY].length <= presets.ROOM, store[KEY].length + ' characters stored');
  // One preset longer, and the list the page gets is the longest start of it that fits.
  const longer = list.map((p, i) => (i === 50 ? Object.assign({}, p, { values: Object.assign({ more: p.name.repeat(5) },
    p.values) }) : p));
  assert.ok(presets.packedSize(longer) > presets.ROOM, 'premise: one preset longer, and the list doesn\'t fit');
  const cut = handed(ps.pageData(longer, 'emery')).list;
  assert.ok(cut.length > 50 && cut.length < presets.MAX_PRESETS, cut.length + ' presets');
  assert.deepEqual(cut.map((p) => p.id), longer.slice(0, cut.length).map((p) => p.id), 'its start');
  assert.ok(presets.packedSize(longer.slice(0, cut.length + 1)) > presets.ROOM, 'one more wouldn\'t fit');
});

test('a stored list the phone keeps clean goes to the page as it is, and a Save\'s clean text is stored as it came: '
  + 'read, never packed again', (t) => {
  const list = presets.cleanList([RAIN, APP, LEAKY]);
  const text = presets.packList(list);
  const { store, ps, KEY } = load({ settingsPresets: text });
  const packs = t.mock.method(textPack, 'pack');
  assert.equal(ps.forPage('aplite').presets, text, 'the stored text');
  assert.equal(packs.mock.callCount(), 1, 'one pack: the app\'s presets, aplite\'s none');
  const day = presets.packList(presets.cleanList([APP, RAIN]));
  packs.mock.resetCalls();
  ps.takeFrom({ theme: 'light', presets: day });
  assert.equal(store[KEY], day, 'the Save\'s text');
  assert.equal(packs.mock.callCount(), 0, 'never packed again');
  // A text that isn't as the phone keeps one is cleaned, and packed, first.
  ps.takeFrom({ presets: presets.packList([LEAKY]) });
  assert.deepEqual(presets.unpackList(store[KEY]), [LEAKY_KEPT], 'no API key stored');
  assert.equal(packs.mock.callCount(), 2, 'packed for the test, then cleaned and packed again');
});
