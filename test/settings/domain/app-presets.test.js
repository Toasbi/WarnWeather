// test/settings/domain/app-presets.test.js
// The app's presets (settings/domain/app-presets.js): the owner's, read back whole; those made for
// each watch (app-presets.generated.js), each watch's own, under ids that name the same idea on every
// watch, with names the switcher shows on one line; each watch's packed within the room a list leaves
// them, and none holding a colour re-tuned since it was made (settings/domain/migrations/saved-presets.js);
// and how they are read out, each with its id, each watch its own. That the generated module is what
// the settings page makes now is test/settings/domain/app-presets-generated.test.js's. What the phone
// hands a page beside the list is test/settings/adapter/saved-presets-store.test.js's; Discover presets
// on the page is test/page/settings/saved-presets-page.test.js's and saved-presets-window.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const { isDeepStrictEqual } = require('node:util');
const migrations = require('../../../src/pkjs/settings/domain/migrations/saved-presets.js');
const { TEST_APP_PRESET, standIn } = require('../../helpers/app-presets.js');
const { rainPreset } = require('../../helpers/precip-presets.js');
const fs = require('node:fs');
const path = require('node:path');
const gen = require('../../../scripts/gen-app-presets.js');

/**
 * The presets made for a watch, as the module holds them (app-presets.js MADE): its list unpacked.
 * @param {string} watch The watch, '' for one the page doesn't know.
 * @returns {Array<Object>}
 */
function madeOf(watch) {
  return appPresets.MADE[watch] ? presets.unpackList(appPresets.MADE[watch]) : [];
}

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
  assert.deepEqual(presets.cleanList(all), all, 'a list keeps them all, within ROOM');
  // Each text's header names the watch its preset was saved on: what forWatch and offeredOn sort them
  // by before any is read (saved-presets.js headerWatch).
  appPresets.ENTRIES.forEach((e, i) => assert.equal(presets.headerWatch(e.text), all[i].watch, e.id + '\'s header'));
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

test('each watch\'s app\'s presets pack within APP_ROOM, the room the URL budget counts them at', () => {
  // The phone hands the page a watch's app's presets packed as a list of their own, apart from the
  // user's (saved-presets-store.js pageData, userData.appPresets): the URL budget test counts them at
  // APP_ROOM, beside the user's list at ROOM. What they take, the user's list never gives up: its room
  // is its own, the same on every watch.
  gen.WATCHES.forEach((w) => {
    const size = presets.packList(appPresets.forWatch(w)).length;
    assert.ok(size <= presets.APP_ROOM, (w || '\'\'') + ': ' + size + ' of ' + presets.APP_ROOM
      + ' characters; to make room for more, raise saved-presets.js APP_ROOM, within the URL budget');
  });
});

test('each watch has the presets made for it: a Default of each forecast length it has, alone and with Health, Rain '
  + 'radar or both, then a few elegant ones; aplite none, and a watch the page doesn\'t know those made for one', () => {
  const four = (d) => [d, d + '-health', d + '-radar', d + '-health-radar'];
  const ids = {};
  gen.WATCHES.forEach((w) => { ids[w] = madeOf(w).map((p) => p.id); });
  // The ids never change (app-presets.js: a copy in My presets keeps its id): pinned here.
  const elegant = ['elegant-hours-24', 'elegant-no-calendar', 'elegant-health-radar'];
  assert.deepEqual(ids, {
    aplite: [],
    basalt: four('hours-24').concat(four('no-calendar'), elegant),
    diorite: four('hours-24').concat(four('no-calendar'), elegant),
    emery: four('hours-24').concat(four('days-3'), four('days-5'),
      ['elegant-hours-24', 'elegant-days-3', 'elegant-days-5', 'elegant-health-radar']),
    flint: four('hours-24').concat(four('no-calendar'), elegant),
    '': four('hours-24').concat(four('no-calendar'), elegant)
  });
  assert.deepEqual(Object.keys(appPresets.MADE).sort(), gen.WATCHES.slice().sort(), 'every watch the app is built for, '
    + 'and one the page doesn\'t know');
  const names = {};
  gen.WATCHES.forEach((w) => madeOf(w).forEach((p) => {
    assert.equal(presets.cleanPreset(p).id, p.id, p.id + ': an id of the shape a list keeps');
    assert.ok(p.id.length <= presets.ID_MAX, p.id);
    assert.equal(p.watch, w, p.id + ': saved on its own watch');
    assert.equal(p.version, gen.presetVersion(), p.id + ': named by the release the page made it in');
    assert.equal(p.build, 'release', p.id);
    // The same idea has the same id, and the same name, on every watch.
    assert.equal(names[p.id] || p.name, p.name, p.id + ': one name on every watch');
    names[p.id] = p.name;
  }));
  assert.deepEqual(Object.keys(names).map((id) => names[id]), ['24 hours', '24 hours + Health', '24 hours + Radar',
    '24 hours + Health + Radar', 'No calendar', 'No calendar + Health', 'No calendar + Radar',
    'No calendar + Health + Radar', 'Elegant 24 hours', 'Elegant, no calendar', 'Elegant + Health + Radar', '3 days',
    '3 days + Health', '3 days + Radar', '3 days + Health + Radar', '5 days', '5 days + Health', '5 days + Radar',
    '5 days + Health + Radar', 'Elegant 3 days', 'Elegant 5 days'], 'the owner\'s style: "Weathergraph + Health"');
  gen.WATCHES.forEach((w) => {
    const all = appPresets.forWatch(w);
    assert.equal(new Set(all.map((p) => p.id)).size, all.length, (w || '\'\'') + ': one id each, the owner\'s too');
    assert.equal(new Set(all.map((p) => p.name)).size, all.length, (w || '\'\'') + ': one name each');
    assert.ok(all.length < presets.MAX_PRESETS, 'room for one of the user\'s own');
  });
});

test('on the Pebble Time 2 WarnWeather creator\'s daily comes first, before those made for it, and the owner\'s others '
  + 'after them', () => {
  // The owner, 13 Dec: "Move the creator preset to the top".
  assert.deepEqual(appPresets.ENTRIES.filter((e) => e.first).map((e) => e.id), ['creators-daily'], 'the one marked first');
  const others = appPresets.ENTRIES.filter((e) => !e.first).map((e) => e.id);
  assert.deepEqual(appPresets.forWatch('emery').map((p) => p.id), ['creators-daily'].concat(madeOf('emery').map((p) => p.id),
    others), 'first, then those made for it, then the owner\'s others, in their order');
  assert.equal(appPresets.forWatch('emery')[0].name, 'WarnWeather creator\'s daily');
});

test('each elegant preset is the one it is made from with the Bitham clock and Bold values off, and nothing else, '
  + 'after the others', () => {
  // The owner, 13 Dec: "Also add a few presets that are more elegant.. The other clock font, and no bold values".
  assert.deepEqual(gen.ELEGANT_LOOK, { timeFont: 'bitham', statusBoldAll: false });
  let seen = 0;
  gen.WATCHES.forEach((w) => {
    const all = appPresets.forWatch(w);
    const at = (id) => all.findIndex((p) => p.id === id);
    gen.ELEGANT.forEach((e) => {
      if (at(e.id) === -1) {
        assert.equal(at(e.of), -1, (w || '\'\'') + ': ' + e.id + ' wherever ' + e.of + ' is');
        return;
      }
      seen += 1;
      const p = all[at(e.id)];
      const of = all[at(e.of)];
      assert.notEqual(of.values.timeFont, 'bitham', 'premise: ' + e.of + ' draws another clock');
      assert.deepEqual(p.values, Object.assign({}, of.values, gen.ELEGANT_LOOK), p.id + ' on ' + (w || '\'\'') + ': '
        + e.of + '\'s values but the clock font and Bold values');
      assert.equal(p.name, e.name, p.id);
    });
    const made = madeOf(w).map((p) => p.id);
    const elegant = made.filter((id) => id.indexOf('elegant-') === 0);
    assert.deepEqual(made.slice(made.length - elegant.length), elegant, (w || '\'\'') + ': after the others, before the '
      + 'owner\'s others (forWatch)');
  });
  assert.equal(seen, 4 + 3 * 4, 'four on the Pebble Time 2, three on every other watch but aplite');
});

// The switcher's name (page/settings/saved-presets-window.js .prs-name: Inter, which the page carries,
// bold at 15 px), measured in Chromium: each character's advance, in px, which add up to a name's
// width within a pixel. A character not listed counts as the widest one listed, the W.
const ADVANCE = { ' ': 3.56, '\'': 5.09, '+': 10.19, ',': 5.01, '2': 9.45, '3': 9.69, '4': 10.15, '5': 9.34,
  'B': 9.93, 'C': 11.1, 'D': 10.84, 'E': 9.12, 'H': 11.21, 'K': 10.79, 'N': 11.44, 'O': 11.56, 'R': 9.86, 'T': 10.02,
  'W': 15.57, 'a': 8.71, 'b': 9.46, 'c': 8.83, 'd': 9.46, 'e': 8.94, 'g': 9.48, 'h': 9.34, 'i': 4.07, 'l': 4.07,
  'm': 13.69, 'n': 9.34, 'o': 9.2, 'p': 9.46, 'r': 6.11, 's': 8.41, 't': 5.5, 'u': 9.34, 'w': 12.76, 'y': 9.04 };
// The name's room in the switcher on a 320 px screen, the narrowest the page is laid out for, as
// Chromium lays it out: the pinned watch's width less the two 40 px arrows, the switcher reaching
// 10 px past it on each side.
const NAME_ROOM_320 = 228;

test('each name of a watch\'s app\'s presets fits the switcher on one line at 320 px, as Chromium draws it', () => {
  // What the room above was measured with: the switcher's margins, its arrows and the name's font.
  const css = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'pkjs', 'page', 'settings',
    'saved-presets-window.js'), 'utf8');
  ['.prs{display:flex;align-items:center;margin:2px -10px 6px}', 'justify-content:center;width:40px;height:40px;',
    '.prs-name{font:700 15px/1.3 Inter,'].forEach((rule) => assert.ok(css.indexOf(rule) !== -1, rule));
  const widest = Math.max.apply(null, Object.keys(ADVANCE).map((c) => ADVANCE[c]));
  const widthOf = (name) => name.split('').reduce((sum, c) => sum + (ADVANCE[c] || widest), 0);
  // The measure holds: the longest name, as Chromium drew it, 213.97 px.
  assert.ok(Math.abs(widthOf('No calendar + Health + Radar') - 213.97) < 1, String(widthOf('No calendar + Health + Radar')));
  // Those made for each watch, and the owner's.
  gen.WATCHES.forEach((w) => appPresets.forWatch(w).forEach((p) => {
    assert.ok(widthOf(p.name) <= NAME_ROOM_320, p.name + ': ' + Math.ceil(widthOf(p.name)) + ' px of ' + NAME_ROOM_320);
  }));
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
    assert.deepEqual(Object.keys(appPresets).sort(), ['ENTRIES', 'MADE', 'all', 'forWatch', 'offeredOn', 'withId'],
      'nothing hands them out as a list to start');
  });

test('each watch gets its own: the owner\'s marked first, those made for it, then the owner\'s others saved on it; '
  + 'aplite none, a watch the page doesn\'t know those made for one', (t) => {
  const made = (watch, id) => ({ id: id, name: id, watch: watch, version: '3.7.0', build: 'release',
    values: { theme: 'light' } });
  const basaltOwn = entry('basalt-own', 'Basalt own');
  const basaltFirst = Object.assign({ first: true }, entry('basalt-first', 'Basalt first'));
  standIn(t, [TEST_APP_PRESET, basaltOwn, basaltFirst], { emery: [made('emery', 'e-1'), made('emery', 'e-2')],
    basalt: [made('basalt', 'b-1')], aplite: [], '': [made('', 'u-1')] });
  const ids = (w) => appPresets.forWatch(w).map((p) => p.id);
  assert.deepEqual(ids('emery'), ['e-1', 'e-2', 'test-rain'], 'made first, then the owner\'s saved on it');
  assert.deepEqual(ids('basalt'), ['basalt-first', 'b-1', 'basalt-own'], 'one marked first before those made for it, '
    + 'whatever its place among the owner\'s');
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
  standIn(t, [basaltFirst], { aplite: [] });
  assert.equal(appPresets.offeredOn('basalt'), true, 'one marked first alone');
  // A watch's own are the only ones read, by the watch their header names; whether it has any reads none.
  standIn(t, [TEST_APP_PRESET, basaltOwn, basaltFirst], { aplite: [] });
  const reads = t.mock.method(presets, 'fromText');
  assert.deepEqual(ids('emery'), ['test-rain']);
  assert.equal(reads.mock.callCount(), 1, 'the Pebble Time 2\'s one');
  assert.deepEqual([appPresets.offeredOn('emery'), appPresets.offeredOn('chalk')], [true, false]);
  assert.equal(reads.mock.callCount(), 1, 'none read to say whether it has any');
  reads.mock.restore();
  // A made preset whose id a list doesn't keep is a bug in the generated module: it throws.
  standIn(t, [], { emery: [made('emery', 'Not an id!')] });
  assert.throws(() => appPresets.forWatch('emery'), { message: 'The app\'s preset Not an id! doesn\'t read as one' });
});
