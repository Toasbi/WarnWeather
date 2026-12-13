// test/shell/index-presets.test.js
// The saved presets on a real phone: index.js hands the stored list (none, when none is stored) with
// the app's presets for Discover presets, packed together, and the build's profile to the settings
// page, and takes the list, packed, out of the page's Save, storing it packed apart from the settings,
// where Reset watchface leaves it. A list a dev build stored as JSON still reads. A dropped line would
// leave the presets empty, or a preset in the settings, the Clay message or the "Closing clay" log,
// while every page test (which sets userData itself) stayed green. Boots the REAL index.js
// (test/helpers/index-harness.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
const { bootIndex } = require('../helpers/index-harness.js');
const { injectedOf } = require('../helpers/settings-url.js');

const RAIN = { id: '', name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev',
  values: { statusBar4Name: 'Rain', radarColor: 'white' } };

/**
 * Open the settings page as the phone does, on a device's data: URL.
 * @param {Object} h The harness.
 * @returns {Object} What the page was handed (settings-url.js injectedOf).
 */
function openSettings(h) {
  const opened = [];
  global.Pebble.openURL = (url) => { opened.push(url); };
  h.listeners.showConfiguration({});
  assert.equal(opened.length, 1);
  return injectedOf(opened[0]);
}

/**
 * The presets a settings page was handed, as it reads them (saved-presets.js pageLists).
 * @param {Object} h The harness.
 * @returns {{list: Array<Object>, app: Array<Object>}} The list it opens on, and the app's presets.
 */
function handedTo(h) {
  const text = openSettings(h).INJECTED_USERDATA.presets;
  assert.equal(typeof text, 'string', 'the presets ride packed');
  return JSON.parse(JSON.stringify(presets.pageLists(text)));
}

/**
 * @param {Object} h The harness.
 * @returns {Array<Object>} The list the phone stores (packed: saved-presets.js packList).
 */
function storedIn(h) {
  assert.equal(typeof h.store.settingsPresets, 'string');
  assert.notEqual(h.store.settingsPresets.charAt(0), '[', 'packed, not as JSON');
  return presets.unpackList(h.store.settingsPresets);
}

test('the page gets the stored presets, cleaned, and the build\'s profile; a list a dev build stored as JSON reads', (t) => {
  const pkg = require('../../package.json');
  const leaky = { name: 'Leaky', values: { theme: 'light', owmApiKey: 'SECRET_KEY' } };
  [JSON.stringify([RAIN, leaky]), presets.packList([RAIN, leaky])].forEach((stored, i) => {
    const h = bootIndex(t, { store: { settingsPresets: stored } });
    h.ready();
    const page = openSettings(h);
    const handed = presets.pageLists(page.INJECTED_USERDATA.presets).list;
    assert.deepEqual(handed.map((p) => p.name), ['Rain focus', 'Leaky'], i ? 'packed' : 'as JSON');
    assert.deepEqual(handed[1].values, { theme: 'light' }, 'no API key reaches the page');
    assert.equal(page.INJECTED_ENV.buildProfile, pkg.buildProfile || '');
    assert.equal('presets' in page.INJECTED_CFG, false, 'the presets are no setting');
    assert.equal(page.INJECTED_USERDATA.appPresets, undefined, 'the app\'s ride with the list');
  });
});

test('with no presets stored, the page gets an empty list and the app\'s presets beside it; an emptied list rides as one',
  (t) => {
    const appPresets = require('../../src/pkjs/settings/domain/app-presets.js');
    const h = bootIndex(t);
    h.ready();
    const fresh = handedTo(h);
    assert.deepEqual(fresh.list, [], 'a new install\'s list starts empty');
    assert.deepEqual(fresh.app, appPresets.all(), 'Discover presets\': each whole');
    assert.ok(fresh.app.length > 0, 'premise: the app has presets');
    h.saveSettings({ theme: 'light', presets: presets.packList([fresh.app[0]]) });
    assert.deepEqual(handedTo(h).list, [fresh.app[0]], 'one added to My presets keeps its id');
    h.saveSettings({ theme: 'light', presets: presets.packList([]) });
    const emptied = handedTo(h);
    assert.deepEqual(emptied.list, [], 'emptied');
    assert.deepEqual(emptied.app, appPresets.all(), 'the app\'s presets beside it still, each whole');
  });

test('Reset watchface keeps the saved presets, as it keeps the API keys: the next settings page gets them', (t) => {
  const h = bootIndex(t, { store: { settingsPresets: presets.packList([RAIN]) } });
  h.ready();
  // The Save that resets may edit the list too: the list as it left it stays.
  const day = Object.assign({}, RAIN, { name: 'Daylight', values: { theme: 'light' } });
  h.saveSettings({ theme: 'light', reset: true, presets: presets.packList([RAIN, day]) });
  assert.equal(h.store['clay-settings'], undefined, 'the reset wiped the settings');
  assert.deepEqual(storedIn(h), [RAIN, day], 'and kept the presets');
  assert.deepEqual(handedTo(h).list, [RAIN, day]);
});

test('a Save\'s presets are stored apart and never reach the settings, the watch or the log', (t) => {
  const h = bootIndex(t);
  h.start();
  h.advance(1000);
  const before = h.sends.length;
  const packed = presets.packList([RAIN]);
  h.saveSettings({ theme: 'light', presets: packed });
  h.advance(1000);
  assert.deepEqual(storedIn(h), [RAIN]);
  assert.equal('presets' in JSON.parse(h.store['clay-settings']), false, 'the settings hold no presets');
  assert.equal(JSON.parse(h.store['clay-settings']).theme, 'light', 'the rest of the Save is stored');
  const sent = JSON.stringify(h.sends.slice(before));
  assert.ok(h.sends.length > before, 'the Save reached the watch');
  [['Rain focus', 'its name'], [packed.slice(1, 40), 'its text']].forEach(([what, which]) => {
    assert.equal(sent.indexOf(what), -1, 'no preset reaches the watch: ' + which);
    assert.equal(h.logs.join('\n').indexOf(what), -1, 'nor the log: ' + which);
  });
  // A later Save that didn't touch the list keeps it.
  h.saveSettings({ theme: 'dark' });
  assert.deepEqual(storedIn(h), [RAIN]);
});

test('a Save\'s list that doesn\'t read leaves the stored one, and the settings are saved', (t) => {
  const h = bootIndex(t, { store: { settingsPresets: presets.packList([RAIN]) } });
  h.ready();
  const packed = presets.packList([RAIN, RAIN]);
  [packed.slice(0, -3), JSON.stringify([RAIN]), [RAIN]].forEach((bad, i) => {
    h.saveSettings({ theme: i % 2 ? 'dark' : 'light', presets: bad });
    assert.deepEqual(storedIn(h), [RAIN], 'the stored list stays: ' + i);
    assert.equal(JSON.parse(h.store['clay-settings']).theme, i % 2 ? 'dark' : 'light', 'the settings are saved: ' + i);
    assert.equal('presets' in JSON.parse(h.store['clay-settings']), false);
  });
});
