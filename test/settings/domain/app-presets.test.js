// test/settings/domain/app-presets.test.js
// The app's presets (settings/domain/app-presets.js): the module's own list, read back whole,
// within what the settings page's URL keeps for it, and holding no colour re-tuned since its texts
// were made (settings/domain/migrations/saved-presets.js); the list a page starts with when nothing is
// stored; which of them a list lacks, by id; and what Restore puts back, where, and what it does
// without room. The module's list is empty until the owner's texts arrive, so the tests stand in
// their own (test/helpers/app-presets.js). The card that shows them: test/page/settings/saved-presets-page.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const { isDeepStrictEqual } = require('node:util');
const migrations = require('../../../src/pkjs/settings/domain/migrations/saved-presets.js');
const { TEST_APP_PRESET, standIn, urlCost } = require('../../helpers/app-presets.js');
const { rainPreset } = require('../../helpers/precip-presets.js');
const { heavyText } = require('../../helpers/heavy-look.js');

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
    // migrate answers the values as the settings hold them (the graphs as their JSON text).
    return !isDeepStrictEqual(migrations.migrate(preset), presets.settingsValues(preset.values));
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
  standIn(t, appPresets, [TEST_APP_PRESET, B]);
  const reads = t.mock.method(presets, 'fromText');
  const first = appPresets.all();
  appPresets.startList();
  appPresets.missing([]);
  appPresets.restore([]);
  assert.equal(reads.mock.callCount(), 2, 'each entry read once');
  first[0].name = 'Changed';
  first[0].values.timeFont = 'gothic';
  assert.equal(appPresets.all()[0].name, 'Rain test', 'a caller\'s change stays the caller\'s');
  assert.equal(appPresets.all()[0].values.timeFont, 'bitham', 'its values too');
  standIn(t, appPresets, [B]);
  assert.deepEqual(appPresets.all().map((p) => p.id), ['b'], 'a new list of entries is read anew');
  assert.equal(reads.mock.callCount(), 3);
});

test('the app\'s own presets cost the settings page\'s URL no more than it keeps for them', () => {
  assert.ok(urlCost(appPresets.ENTRIES) <= appPresets.URL_RESERVE,
    urlCost(appPresets.ENTRIES) + ' URL characters of ' + appPresets.URL_RESERVE);
  // The measure counts what a text costs the page: one as long as the reserve doesn't fit.
  assert.ok(urlCost([entry('big', 'Big', { graphStyles: 'x'.repeat(appPresets.URL_RESERVE) })]) > appPresets.URL_RESERVE);
});

/**
 * Five of the app's presets as heavy as users' heaviest (test/helpers/heavy-look.js).
 * @returns {Array<{id: string, text: string}>}
 */
function fiveHeavy() {
  return [1, 2, 3, 4, 5].map((n) => ({ id: 'heavy-look-' + n, text: heavyText('Heavy look ' + n) }));
}

test('urlCost counts what the page\'s script pays for the app\'s presets as terser writes them, at most', () => {
  const fs = require('fs');
  const path = require('path');
  const { minifyJs } = require('../../../src/pkjs/config-ui/scripts/build-page.js');
  const file = path.join(__dirname, '../../../src/pkjs/settings/domain/app-presets.js');
  const src = fs.readFileSync(file, 'utf8');
  // The list the module holds (empty, or the owner's presets, its closing bracket on a line of its own).
  const held = /var ENTRIES = \[(?:\];|[\s\S]*?\n {4}\];)/;
  assert.equal(src.split(held).length, 2, 'premise: the list the module starts with');
  // As the owner pastes them (app-presets.js): a line of the text a line of the source. Five of a heavy
  // look, and one of every character the script writes escaped.
  const odd = entry('odd', 'It\'s "odd"', { radarNoRainText: '</script> <!-- ' + '\''.repeat(20)
    + ' " \\ \t \u0001 é € \u{1F4A1} \u2028 -->' });
  const entries = fiveHeavy().concat([odd]);
  const source = (e) => '{ id: ' + JSON.stringify(e.id) + ',\n  text: '
    + e.text.split(/(?<=\n)/).map((line) => JSON.stringify(line)).join('\n    + ') + ' }';
  const minified = (list) => minifyJs(src.replace(held, () => 'var ENTRIES = [' + list.map(source).join(',\n')
    + '];'), file);
  const paid = encodeURIComponent(minified(entries)).length - encodeURIComponent(minified([])).length;
  assert.ok(paid <= urlCost(entries), paid + ' URL characters, counted ' + urlCost(entries));
  assert.ok(urlCost(entries) - paid < 100, 'and counted close: ' + paid + ' of ' + urlCost(entries));
});

test('the reserve holds 5 presets as heavy as users\' heaviest', () => {
  assert.ok(urlCost(fiveHeavy()) <= appPresets.URL_RESERVE, urlCost(fiveHeavy()) + ' URL characters of '
    + appPresets.URL_RESERVE);
});

test('a list with nothing stored starts with the app\'s presets, each with its id', (t) => {
  standIn(t, appPresets, [TEST_APP_PRESET, B]);
  const list = appPresets.startList();
  assert.deepEqual(list.map((p) => [p.id, p.name]), [['test-rain', 'Rain test'], ['b', 'Bravo']]);
  assert.equal(list[0].watch, 'emery');
  assert.equal(list[0].values.viewBody1, 'radar');
  list[0].name = 'Changed';
  assert.equal(appPresets.startList()[0].name, 'Rain test', 'each call hands out presets of its own');
  standIn(t, appPresets, [A, { id: 'Not an id!', text: B.text }, { id: 'broken', text: 'no preset' }]);
  assert.deepEqual(appPresets.startList().map((p) => p.id), ['a'], 'an entry that doesn\'t read is left out');
});

test('a preset of the app\'s is missing when no preset of the list has its id, whatever the names', (t) => {
  standIn(t, appPresets, [A, B, C]);
  const list = appPresets.startList();
  assert.deepEqual(appPresets.missing(list), []);
  list[1] = Object.assign({}, list[1], { name: 'My own name' });
  assert.deepEqual(appPresets.missing(list), [], 'a renamed one is still there');
  assert.deepEqual(appPresets.missing([list[0], { id: '', name: 'Bravo', values: {} }]).map((p) => p.id), ['b', 'c'],
    'a preset of the user\'s own under its name isn\'t it');
  assert.deepEqual(appPresets.missing([]).map((p) => p.id), ['a', 'b', 'c']);
});

test('Restore puts back what a list lacks, each after the app\'s presets before it, and leaves the rest', (t) => {
  standIn(t, appPresets, [A, B, C]);
  const [a, b, c] = appPresets.startList();
  const own = { id: '', name: 'Mine', watch: 'emery', version: '', build: '', values: { theme: 'light' } };
  const renamed = Object.assign({}, b, { name: 'B, renamed' });
  let r = appPresets.restore([renamed, own]);
  assert.deepEqual(r.list.map((p) => p.name), ['Alpha', 'B, renamed', 'Charlie', 'Mine']);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'c']);
  assert.deepEqual(r.left, []);
  assert.equal(r.list[1], renamed, 'one there stays as it is');
  r = appPresets.restore([own]);
  assert.deepEqual(r.list.map((p) => p.id), ['a', 'b', 'c', ''], 'all back at the top, in their order');
  r = appPresets.restore([a, own, c]);
  assert.deepEqual(r.list.map((p) => p.id), ['a', 'b', '', 'c'], 'after the one before it');
  r = appPresets.restore([a, b, c]);
  assert.deepEqual(r.restored, [], 'nothing to put back');
  assert.deepEqual(r.list, [a, b, c]);
  const list = [own];
  appPresets.restore(list);
  assert.deepEqual(list, [own], 'the list given stays as it was');
});

test('Restore gives a preset it puts back a name no other preset has', (t) => {
  standIn(t, appPresets, [A]);
  const r = appPresets.restore([{ id: '', name: 'Alpha', watch: '', version: '', build: '', values: {} }]);
  assert.deepEqual(r.list.map((p) => [p.id, p.name]), [['a', 'Alpha 2'], ['', 'Alpha']]);
});

test('Restore puts back only what fits: up to MAX_PRESETS, within ROOM; the rest stays missing', (t) => {
  standIn(t, appPresets, [A, B, C]);
  const own = (n) => ({ id: '', name: 'Own ' + n, watch: '', version: '', build: '', values: {} });
  const nine = [];
  for (let i = 0; i < presets.MAX_PRESETS - 1; i += 1) { nine.push(own(i)); }
  let r = appPresets.restore(nine);
  assert.deepEqual(r.restored.map((p) => p.id), ['a'], 'one place left: the first');
  assert.deepEqual(r.left.map((p) => p.name), ['Bravo', 'Charlie']);
  assert.equal(r.list.length, presets.MAX_PRESETS);
  r = appPresets.restore(r.list);
  assert.deepEqual(r.restored, [], 'a full list takes none');
  assert.deepEqual(r.left.map((p) => p.id), ['b', 'c']);
  // No room left in ROOM for Bravo's big values (each value at most VALUE_MAX), but for Charlie's.
  const heavy = { graphStyles: 'x'.repeat(presets.VALUE_MAX), statusBar4Name: 'x'.repeat(presets.VALUE_MAX),
    statusBar5Name: 'x'.repeat(presets.VALUE_MAX) };
  assert.ok(3 * presets.VALUE_MAX > presets.ROOM / 2);
  standIn(t, appPresets, [A, entry('b', 'Bravo', heavy), C]);
  const big = { id: '', name: 'Big', watch: '', version: '', build: '', values: heavy };
  r = appPresets.restore([big]);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'c']);
  assert.deepEqual(r.left.map((p) => p.id), ['b']);
  assert.ok(presets.usedRoom(r.list) <= presets.ROOM);
});
