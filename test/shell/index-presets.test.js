// test/shell/index-presets.test.js
// The saved presets on a real phone: index.js hands the stored list (or the app's presets, when none
// is), the app's presets for Restore and the build's profile to the settings page, and takes the
// list out of the page's Save, storing it apart from the settings, where Reset watchface leaves it.
// A dropped line would leave the presets empty, or a preset in the settings, the Clay
// message or the "Closing clay" log, while every page test (which sets userData itself) stayed
// green. Boots the REAL index.js (test/helpers/index-harness.js).
const test = require('node:test');
const assert = require('node:assert/strict');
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

test('the page gets the stored presets, cleaned, and the build\'s profile', (t) => {
  const pkg = require('../../package.json');
  const h = bootIndex(t, { store: { settingsPresets: JSON.stringify([RAIN,
    { name: 'Leaky', values: { theme: 'light', owmApiKey: 'SECRET_KEY' } }]) } });
  h.ready();
  const page = openSettings(h);
  const handed = JSON.parse(JSON.stringify(page.INJECTED_USERDATA.presets));
  assert.deepEqual(handed.map((p) => p.name), ['Rain focus', 'Leaky']);
  assert.deepEqual(handed[1].values, { theme: 'light' }, 'no API key reaches the page');
  assert.equal(page.INJECTED_ENV.buildProfile, pkg.buildProfile || '');
  assert.equal('presets' in page.INJECTED_CFG, false, 'the presets are no setting');
});

test('with no presets stored, the page gets the app\'s presets; an emptied list rides as one, with them for Restore', (t) => {
  const appPresets = require('../../src/pkjs/settings/domain/app-presets.js');
  const h = bootIndex(t);
  h.ready();
  const fresh = JSON.parse(JSON.stringify(openSettings(h).INJECTED_USERDATA));
  assert.deepEqual(fresh.presets, appPresets.startList(), 'the list starts with the app\'s presets');
  assert.deepEqual(fresh.appPresets, appPresets.all().map((p) => ({ id: p.id, name: p.name })),
    'Restore\'s: each by its id and name, as the list holds it');
  h.saveSettings({ theme: 'light', presets: [] });
  const emptied = JSON.parse(JSON.stringify(openSettings(h).INJECTED_USERDATA));
  assert.deepEqual(emptied.presets, [], 'emptied: the app\'s presets don\'t come back by themselves');
  assert.deepEqual(emptied.appPresets, appPresets.all(), 'Restore puts them back: each whole');
});

test('Reset watchface keeps the saved presets, as it keeps the API keys: the next settings page gets them', (t) => {
  const h = bootIndex(t, { store: { settingsPresets: JSON.stringify([RAIN]) } });
  h.ready();
  // The Save that resets may edit the list too: the list as it left it stays.
  const day = Object.assign({}, RAIN, { name: 'Daylight', values: { theme: 'light' } });
  h.saveSettings({ theme: 'light', reset: true, presets: [RAIN, day] });
  assert.equal(h.store['clay-settings'], undefined, 'the reset wiped the settings');
  assert.equal(typeof h.store.settingsPresets, 'string', 'and kept the presets');
  assert.deepEqual(JSON.parse(h.store.settingsPresets), [RAIN, day]);
  assert.deepEqual(JSON.parse(JSON.stringify(openSettings(h).INJECTED_USERDATA.presets)), [RAIN, day]);
});

test('a Save\'s presets are stored apart and never reach the settings, the watch or the log', (t) => {
  const h = bootIndex(t);
  h.start();
  h.advance(1000);
  const before = h.sends.length;
  h.saveSettings({ theme: 'light', presets: [RAIN] });
  h.advance(1000);
  assert.deepEqual(JSON.parse(h.store.settingsPresets), [RAIN]);
  assert.equal('presets' in JSON.parse(h.store['clay-settings']), false, 'the settings hold no presets');
  assert.equal(JSON.parse(h.store['clay-settings']).theme, 'light', 'the rest of the Save is stored');
  const sent = JSON.stringify(h.sends.slice(before));
  assert.ok(h.sends.length > before, 'the Save reached the watch');
  assert.equal(sent.indexOf('Rain focus'), -1, 'no preset reaches the watch');
  assert.equal(h.logs.join('\n').indexOf('Rain focus'), -1, 'nor the log');
  // A later Save that didn't touch the list keeps it.
  h.saveSettings({ theme: 'dark' });
  assert.deepEqual(JSON.parse(h.store.settingsPresets), [RAIN]);
});
