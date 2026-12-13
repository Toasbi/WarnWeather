// test/page/settings/saved-presets-page.test.js
// The Presets card (page/settings/saved-presets-page.js) on the real generated page, on every watch:
// Save as preset, Apply, Copy, Delete, Import and their Undo, the app's presets a list with nothing
// stored starts with, Restore, and what Save then hands the phone. What a preset holds and what
// Apply and Import make of the settings is test/page/settings/saved-presets-look.test.js's; the text and
// the stored list test/settings/domain/saved-presets.test.js's, the app's presets and Restore's rules
// test/settings/domain/app-presets.test.js's; the phone's side test/shell/index-presets.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { TEST_APP_PRESET, standInPage } = require('../../helpers/app-presets.js');
const { OLD_PRECIP, NEW_PRECIP, PICKED, darkPrecipOf, rainPreset, graphsOf } = require('../../helpers/precip-presets.js');
const { heavySettings } = require('../../helpers/heavy-look.js');

// What index.js adds to a watch's env on a phone with plugins and a readable battery, on a dev build.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'dev' };
// Each status slot's Countdown date (status-line-catalog.js countdownKey).
const COUNTDOWN_DATES = catalog.everySlotKey().map(catalog.countdownKey);

test('the page loads the presets\' files after the modules they read', () => {
  // APP_FILES holds absolute paths.
  const at = (f) => APP_FILES.findIndex((p) => p.endsWith('/' + f));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/settings/domain/app-presets.js', 'src/pkjs/config-ui/lib/platform.js',
    'src/pkjs/settings/domain/migrations/precip-colors.js', 'src/pkjs/settings/domain/migrations/saved-presets.js',
    'src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/page/settings/saved-presets-page.js']
    .forEach((f) => assert.ok(at(f) !== -1, f + ' is on the page'));
  // The migrations a preset's values take, after what their bodies read (lib/color.js, PConf.color,
  // is one of the library files ahead of every app file).
  ['src/pkjs/forecast-graphs/domain/line-style.js', 'src/pkjs/forecast-graphs/domain/graph-styles.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/settings/domain/migrations/precip-colors.js'),
      f + ' before migrations/precip-colors.js'));
  assert.ok(at('src/pkjs/settings/domain/migrations/precip-colors.js')
    < at('src/pkjs/settings/domain/migrations/saved-presets.js'), 'the bodies before the list that runs them');
  ['src/pkjs/status-bars/domain/status-line-catalog.js', 'src/pkjs/status-bars/domain/plugin-value-slots.js',
    'src/pkjs/weather/domain/weather-tab-model.js', 'src/pkjs/alerts/domain/countdown-plugins.js',
    'src/pkjs/alerts/domain/countdown-settings.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/settings/domain/private-settings.js'),
      f + ' before private-settings.js'));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/status-bars/domain/plugin-values.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/settings/domain/saved-presets.js'), f + ' before saved-presets.js'));
  assert.ok(at('src/pkjs/settings/domain/saved-presets.js') < at('src/pkjs/settings/domain/app-presets.js'));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/config-ui/lib/platform.js', 'src/pkjs/status-bars/domain/status-line-catalog.js',
    'src/pkjs/alerts/domain/status-thresholds.js', 'src/pkjs/settings/domain/migrations/saved-presets.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/page/settings/saved-presets-look.js'),
      f + ' before saved-presets-look.js'));
  ['src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/settings/domain/app-presets.js',
    'src/pkjs/page/layout/screens-page.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/page/settings/saved-presets-page.js'),
      f + ' before saved-presets-page.js'));
});

// ── The card on the real page ─────────────────────────────────────────────

const SAVED = [
  { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { layoutPreset: 'custom',
    viewCount: '2', viewName1: 'Rain', viewBody1: 'radar', radarColor: 'white', statusTopLeft: 'uv' } },
  { name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev', values: { theme: 'light', timeFont: 'bitham' } }
];

/** The tests whose timers page() put on a clock of their own: once a test. */
const MOCKED = new WeakSet();

/**
 * The real page, on emery unless asked, on a dev build, with the presets the phone handed over. Its
 * timers run on the test's clock, so the Undo toast's 8 s never hold the test; Save moves the clock
 * past the page's own wait.
 * @param {Object} t The test. @param {Object} [opts] {cfg, userData, env, platform, apps: the
 *   app's presets the page holds (none unless given)}.
 * @returns {Object} The harness, with `html()` (#scroll's markup).
 */
function page(t, opts) {
  opts = opts || {};
  if (!MOCKED.has(t)) {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    MOCKED.add(t);
  }
  // The presets as the phone hands them over: cleaned (saved-presets-store.js forPage).
  const userData = Object.assign({ appVersion: '3.6.0', presets: SAVED }, opts.userData || {});
  if (Array.isArray(userData.presets)) { userData.presets = presets.cleanList(userData.presets); }
  const h = bootGeneratedPage(opts.cfg || { provider: 'dwd' }, opts.platform || 'emery',
    { env: Object.assign({}, PHONE, opts.env || {}), beforeBoot: standInPage(opts.apps || []), userData: userData });
  const save = h.save;
  h.save = () => {
    const saved = save();
    t.mock.timers.tick(350);
    return saved;
  };
  h.html = () => h.scroll.innerHTML;
  return h;
}

/** @param {Object} h The harness. @param {string} field data-preset-field. @param {string} value What's typed. */
function type(h, field, value) {
  h.docDispatch('input', { target: { getAttribute: (n) => (n === 'data-preset-field' ? field : null), value: value } });
}

/** The Restore link at the card's top, as the engine draws a card head's labelAction. */
const RESTORE = '<button type="button" class="lbl-act" data-action="presetRestore" data-action-arg="" '
  + 'aria-label="Restore deleted presets">Restore</button>';
/** @param {string} s Markup. @returns {string} Its text, as the page escaped it (html.js esc). */
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'')
  .replace(/&amp;/g, '&');
/** @param {Object} h The harness. @returns {string[]} The presets' names, as the card's rows' Apply name them. */
const namesOn = (h) => Array.from(h.html().matchAll(/data-action="presetApply" data-action-arg="\d+" aria-label="Apply ([^"]*)"/g),
  (m) => unesc(m[1]));
/** @param {Object} h The harness. @returns {string[][]} Each row's name and the line under it, as the card shows them. */
const linesOn = (h) => Array.from(h.html().matchAll(/<span class="pr-txt"><span class="ui-n">([^<]*)<\/span><span class="ui-d">([^<]*)<\/span>/g),
  (m) => [unesc(m[1]), unesc(m[2])]);

// The other tests boot a dev build (PHONE), this one a release build.
test('the card shows on every build and every watch, and saves, applies and stores presets there', async (t) => {
  for (const watch of ['aplite', 'basalt', 'chalk', 'diorite', 'flint', 'emery']) {
    const h = page(t, { platform: watch, env: { buildProfile: 'release' }, userData: { presets: null },
      apps: [TEST_APP_PRESET] });
    assert.ok(h.html().indexOf('<span class="ttl">Presets</span>') !== -1, watch + ': the card');
    assert.ok(h.html().indexOf('>Rain test<') !== -1, watch + ': the app\'s preset');
    h.tapAction('presetApply', 0);
    assert.equal(h.S.timeFont, 'bitham', watch + ': Apply sets what the watch has');
    h.tapAction('presetSave');
    h.tapAction('presetNameOk');
    const blob = await h.save();
    assert.deepEqual(blob.presets.map((p) => [p.id, p.name, p.watch]),
      [['test-rain', 'Rain test', 'emery'], ['', 'Preset 2', watch]], watch + ': Save hands the list over');
    assert.equal(blob.presets[1].values.timeFont, 'bitham', watch + ': the new preset holds the look');
    assert.equal(blob.timeFont, 'bitham', watch + ': and the page saves the look');
  }
});

test('a list with nothing stored starts with the app\'s presets; a stored list, even an empty one, doesn\'t', async (t) => {
  const fresh = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  assert.deepEqual(namesOn(fresh), ['Rain test']);
  assert.ok(fresh.html().indexOf('>Pebble Time 2 · 2 screens<') !== -1, 'shown as any preset');
  assert.ok(fresh.html().indexOf('1 of 10 presets') !== -1, 'counted as any preset');
  assert.equal('presets' in await fresh.save(), false, 'a Save that didn\'t touch the list stores none');
  assert.deepEqual(namesOn(page(t, { userData: { presets: [] }, apps: [TEST_APP_PRESET] })), [], 'emptied');
  assert.deepEqual(namesOn(page(t, { apps: [TEST_APP_PRESET] })), ['Rain focus', 'Daylight'], 'stored');
});

test('Restore shows only while one of the app\'s presets is missing', (t) => {
  assert.equal(page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] }).html().indexOf(RESTORE), -1,
    'the list starts with them all');
  assert.equal(page(t, { apps: [] }).html().indexOf('data-action="presetRestore"'), -1, 'the app has none');
  const h = page(t, { apps: [TEST_APP_PRESET] });
  assert.ok(h.html().indexOf(RESTORE) !== -1, 'a stored list without it: at the card\'s top');
  assert.ok(h.html().indexOf('<span class="ttl">Presets</span></span>' + RESTORE) !== -1, 'beside the title');
});

test('Restore puts back a deleted preset of the app\'s, at its place, with an Undo, until Save', async (t) => {
  const h = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  h.tapAction('presetSave');
  h.tapAction('presetNameOk');
  h.tapAction('presetDelete', 0);
  assert.deepEqual(namesOn(h), ['Preset 2']);
  assert.ok(h.html().indexOf(RESTORE) !== -1, 'Restore shows once it is gone');
  h.tapAction('presetRestore');
  assert.deepEqual(namesOn(h), ['Rain test', 'Preset 2'], 'back at the top');
  assert.ok(h.html().indexOf('Rain test restored.') !== -1);
  assert.equal(h.html().indexOf(RESTORE), -1, 'nothing left to restore');
  h.tapAction('presetUndo');
  assert.deepEqual(namesOn(h), ['Preset 2'], 'Undo takes it out again');
  h.tapAction('presetRestore');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => [p.id, p.name]), [['test-rain', 'Rain test'], ['', 'Preset 2']]);
  assert.equal(blob.presets[0].values.viewName1, 'Rain', 'whole');
});

test('a renamed preset of the app\'s still counts: Restore adds nothing', async (t) => {
  const h = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  h.tapAction('presetRename', 0);
  type(h, 'name', 'My rain');
  h.tapAction('presetNameOk');
  assert.deepEqual(namesOn(h), ['My rain']);
  assert.equal(h.html().indexOf(RESTORE), -1, 'no Restore');
  h.tapAction('presetRestore');
  assert.deepEqual(namesOn(h), ['My rain'], 'Restore adds nothing');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => [p.id, p.name]), [['test-rain', 'My rain']], 'its id goes with it');
});

test('Restore with no room for a preset says which, and how to make room', (t) => {
  const ten = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { ten.push({ name: 'P' + i, watch: 'emery', values: {} }); }
  const h = page(t, { userData: { presets: ten }, apps: [TEST_APP_PRESET] });
  assert.ok(h.html().indexOf(RESTORE) !== -1, 'it shows: one is missing');
  h.tapAction('presetRestore');
  assert.equal(namesOn(h).length, presets.MAX_PRESETS, 'nothing added');
  assert.ok(h.html().indexOf('There&#39;s no room to restore Rain test. To make room, delete a preset, and then tap '
    + 'Restore.') !== -1 || h.html().indexOf('There\'s no room to restore Rain test. To make room, delete a preset, '
    + 'and then tap Restore.') !== -1);
  h.tapAction('presetDelete', 9);
  assert.equal(h.html().indexOf('no room to restore'), -1, 'gone with the next tap');
  h.tapAction('presetRestore');
  assert.deepEqual(namesOn(h).slice(0, 2), ['Rain test', 'P0'], 'now it fits');
  // Room for one of two: the first goes back, the card names the other, and Undo forgets both.
  const calm = { id: 'test-calm', text: presets.toText({ name: 'Calm test', watch: 'basalt', values: { theme: 'light' } }) };
  const two = page(t, { userData: { presets: ten.slice(1) }, apps: [TEST_APP_PRESET, calm] });
  two.tapAction('presetRestore');
  assert.deepEqual(namesOn(two).slice(0, 2), ['Rain test', 'P1']);
  assert.ok(two.html().indexOf('Rain test restored.') !== -1);
  assert.ok(/There(&#39;|')s no room to restore Calm test\./.test(two.html()));
  two.tapAction('presetUndo');
  assert.equal(namesOn(two).length, presets.MAX_PRESETS - 1);
  assert.equal(two.html().indexOf('no room to restore'), -1, 'Undo takes the note too');
});

test('the card lists each saved preset with where it was saved, its Apply and Copy, and how many there are', (t) => {
  const h = page(t);
  const html = h.html();
  assert.ok(html.indexOf('A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
    + 'It leaves out how the watch behaves and your own settings, such as your location, API keys, and goals.') !== -1);
  assert.deepEqual(linesOn(h), [['Rain focus', 'Pebble Time 2 · 2 screens'], ['Daylight', 'Pebble Time']],
    'a preset of a built-in layout: the watch alone');
  assert.ok(html.indexOf('aria-label="Apply Rain focus"') !== -1 && html.indexOf('aria-label="Copy Daylight"') !== -1);
  assert.ok(html.indexOf('2 of 10 presets') !== -1);
  assert.ok(html.indexOf('data-action="presetImport"') !== -1);
  const more = page(t, { userData: { presets: [{ name: 'Flicks', watch: 'emery', values: { theme: 'light' } },
    { name: 'Classic', watch: 'aplite', values: { layoutPreset: 'custom' } }, { name: 'Anywhere', watch: '', values: {} }] } });
  assert.deepEqual(linesOn(more), [['Flicks', 'Pebble Time 2'], ['Classic', 'Pebble Classic'], ['Anywhere', '']],
    'a built-in layout\'s flicks follow other settings, and the Classic\'s screens are its layout\'s: no count');
});

test('Save as preset keeps the page\'s look under a name, and Save hands the list to the phone', async (t) => {
  const h = page(t);
  h.S.theme = 'light';
  h.S.owmApiKey = 'OWM_SECRET';
  h.tapAction('presetSave');
  assert.ok(h.html().indexOf('placeholder="Preset 3"') !== -1, 'the name field, on the next free name');
  type(h, 'name', '  Night\n owl ');
  h.tapAction('presetNameOk');
  const blob = await h.save();
  assert.equal(blob.presets.length, 3);
  assert.equal(blob.presets[2].name, 'Night owl');
  assert.equal(blob.presets[2].watch, 'emery');
  assert.equal(blob.presets[2].version, '3.6.0');
  assert.equal(blob.presets[2].values.theme, 'light');
  assert.equal(JSON.stringify(blob.presets).indexOf('OWM_SECRET'), -1, 'no API key in a preset');
});

test('a preset saved on settings saved on an earlier day holds no countdown date', async (t) => {
  // Each slot's Countdown date starts on the day the page opens (its default), and a Save stores
  // it: settings saved on an earlier day hold that day in every slot.
  const fresh = await page(t, { userData: { presets: [] } }).save();
  COUNTDOWN_DATES.forEach((k) => assert.match(String(fresh[k]), /^\d{4}-\d{2}-\d{2}$/, k + ' is stored'));
  const earlier = Object.assign({}, fresh);
  COUNTDOWN_DATES.forEach((k) => { earlier[k] = '2026-01-01'; });
  const h = page(t, { cfg: earlier, userData: { presets: [] } });
  h.tapAction('presetSave');
  h.tapAction('presetNameOk');
  const blob = await h.save();
  assert.equal(blob.presets.length, 1);
  assert.deepEqual(Object.keys(blob.presets[0].values).filter((k) => COUNTDOWN_DATES.indexOf(k) !== -1), [],
    'no slot\'s date: it is the day of the user\'s own event');
  assert.equal(blob.statusTopLeftCountdown, '2026-01-01', 'the settings keep theirs');
});

test('Apply of a preset that holds countdown dates leaves the user\'s own', async (t) => {
  const older = { name: 'Older', watch: 'emery', version: '3.7.0', build: 'dev',
    values: { theme: 'light', statusTopLeftCountdown: '2027-05-01' } };
  const h = page(t, { cfg: { provider: 'dwd', statusTopLeftCountdown: '2026-12-24' }, userData: { presets: [older] } });
  h.tapAction('presetApply', 0);
  assert.equal(h.S.theme, 'light');
  assert.equal(h.S.statusTopLeftCountdown, '2026-12-24');
  assert.equal((await h.save()).statusTopLeftCountdown, '2026-12-24');
});

test('a Save that didn\'t touch the list hands the phone none, so the stored list stays', async (t) => {
  const h = page(t);
  h.S.theme = 'light';
  const blob = await h.save();
  assert.equal('presets' in blob, false);
});

test('Apply puts a preset\'s look on the page until Save, with an Undo; nothing else changes', async (t) => {
  const h = page(t, { cfg: { provider: 'dwd', location: '52.52,13.40', owmApiKey: 'OWM_SECRET', theme: 'light' } });
  h.tapAction('presetApply', 0);
  assert.equal(h.S.viewName1, 'Rain');
  assert.equal(h.S.radarColor, 'white');
  assert.equal(h.S.theme, 'dark', 'the theme the preset left out is back at its default');
  assert.equal(h.S.provider, 'dwd');
  assert.equal(h.S.location, '52.52,13.40');
  assert.ok(h.html().indexOf('Applied Rain focus. To keep it, tap Save.') !== -1);
  h.tapAction('presetUndo');
  assert.equal(h.S.theme, 'light', 'Undo puts the page back');
  assert.notEqual(h.S.viewName1, 'Rain');
  h.tapAction('presetApply', 1);
  const blob = await h.save();
  assert.equal(blob.theme, 'light');
  assert.equal(blob.timeFont, 'bitham');
  assert.equal(blob.owmApiKey, 'OWM_SECRET', 'the key stays as it was');
  assert.equal('presets' in blob, false, 'Apply doesn\'t change the list');
});

test('an Apply that fails on the way leaves the page\'s settings as they were', (t) => {
  const h = page(t);
  const opened = h.stored();
  h.window.ScreensPage.applyModes = () => { throw new Error('the modes failed'); };
  assert.throws(() => h.tapAction('presetApply', 0), /the modes failed/);
  assert.deepEqual(h.stored(), opened, 'nothing half-applied');
});

test('Apply takes a deleted screen\'s Undo with it: a tap on that Undo then writes back nothing', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', radarMode: 'graph', healthMode: 'all' } });
  h.tapAction('deleteScreen', 1);
  assert.ok(h.html().indexOf('data-action="undoDeleteScreen"') !== -1, 'the screen\'s Undo shows');
  h.tapAction('presetApply', 0);
  const applied = h.stored();
  assert.equal(h.html().indexOf('data-action="undoDeleteScreen"'), -1, 'the Apply takes it');
  h.tapAction('undoDeleteScreen');
  assert.deepEqual(h.stored(), applied, 'an Undo tapped anyway changes nothing');
});

test('Revert takes the Apply\'s Undo with it: a tap on that Undo then brings back nothing Revert put back', (t) => {
  const h = page(t);
  const opened = h.stored();
  h.S.temperatureUnits = 'f';   // a change before the Apply, which its Undo would bring back
  h.tapAction('presetApply', 0);
  assert.ok(h.html().indexOf('data-action="presetUndo"') !== -1, 'the Apply\'s Undo shows');
  h.revert();
  assert.deepEqual(h.stored(), opened, 'every setting back');
  assert.equal(h.html().indexOf('data-action="presetUndo"'), -1, 'the Undo goes with the change it undid');
  h.tapAction('presetUndo');
  assert.deepEqual(h.stored(), opened, 'an Undo tapped anyway changes nothing');
});

test('Copy hands the preset\'s text to the clipboard and shows it in a box to select', (t) => {
  const h = page(t);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  h.tapAction('presetCopy', 1);
  assert.deepEqual(copied, [presets.toText(SAVED[1])]);
  const html = h.html();
  assert.ok(html.indexOf('<textarea class="pr-box" readonly') !== -1);
  assert.ok(html.indexOf('WarnWeather preset, format 1, v3.6.0 dev, watch basalt') !== -1);
  assert.ok(html.indexOf('The preset is copied. To share it, paste it where you want it.') !== -1);
  h.tapAction('presetCopyClose');
  assert.equal(h.html().indexOf('readonly'), -1);
});

test('Delete takes a preset off the list, with an Undo', async (t) => {
  const h = page(t);
  h.tapAction('presetDelete', 0);
  assert.equal(h.html().indexOf('>Rain focus<'), -1);
  assert.ok(h.html().indexOf('Rain focus deleted.') !== -1);
  h.tapAction('presetUndo');
  assert.ok(h.html().indexOf('>Rain focus<') !== -1);
  h.tapAction('presetDelete', 1);
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => p.name), ['Rain focus']);
});

test('Import adds a pasted preset, and says why it can\'t where it can\'t', async (t) => {
  const h = page(t);
  h.tapAction('presetImport');
  assert.ok(h.html().indexOf('Paste the text of a preset that you copied, and then tap Add.') !== -1);
  type(h, 'text', 'WarnWeather preset, format 1\n{"name": "Broken"');
  h.tapAction('presetImportAdd');
  assert.ok(h.html().indexOf('WarnWeather couldn&#39;t read this preset. Copy the whole text of the preset, including '
    + 'its first line, and paste it again.') !== -1 || h.html().indexOf('WarnWeather couldn\'t read this preset.') !== -1);
  type(h, 'text', '{"format": 2, "values": {}}');
  h.tapAction('presetImportAdd');
  assert.ok(/This preset is from a newer version of WarnWeather/.test(h.html()));
  type(h, 'text', 'From a friend:\n' + presets.toText({ name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev',
    values: { theme: 'light', owmApiKey: 'THEIR_KEY', location: '48.1,11.5', provider: 'owm' } }));
  h.tapAction('presetImportAdd');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => p.name), ['Rain focus', 'Daylight', 'Daylight 2'], 'a name no other has');
  assert.deepEqual(blob.presets[2].values, { theme: 'light' }, 'only the look, nothing private');
});

test('an error the card has no words for fails loudly, not as a box that says nothing', (t) => {
  const h = page(t);
  h.window.SavedPresetsLook.fromText = () => ({ preset: null, error: 'bogus' });
  h.tapAction('presetImport');
  type(h, 'text', 'WarnWeather preset, format 1\n{"format": 1, "values": {}}');
  assert.throws(() => h.tapAction('presetImportAdd'), /no words for the error bogus/);
});

test('the card stops adding at 10 presets', (t) => {
  const ten = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { ten.push({ name: 'P' + i, watch: 'emery', values: {} }); }
  const h = page(t, { userData: { presets: ten } });
  assert.equal(h.html().indexOf('Save as preset'), -1);
  assert.equal(h.html().indexOf('data-action="presetImport"'), -1);
  assert.ok(h.html().indexOf('You have 10 presets, the most there can be. To save or add another, delete one first.') !== -1);
});

test('a hostile name the phone hands over is escaped on the card', (t) => {
  // The phone cleans the stored list as it reads it (test/settings/adapter/saved-presets-store.test.js): a
  // name is any text.
  const h = page(t, { userData: { presets: [{ name: '<img src=x onerror=alert(1)>', watch: 'emery',
    values: { theme: 'light' } }] } });
  const html = h.html();
  assert.equal(html.indexOf('<img src=x'), -1, 'the name is escaped');
  assert.ok(html.indexOf('&lt;img src=x onerror=alert(1)&gt;') !== -1);
  assert.ok(html.indexOf('1 of 10 presets') !== -1);
});

// ── Heavy presets ──────────────────────────────────────────────────────────────
// A look with five graphs (test/helpers/heavy-look.js): the page stores each graph whole. A preset
// saved before held that store's text, so 4 of them filled the list's room while the card said
// "4 of 10 presets"; a preset now holds each graph's values off their default (saved-presets-look.js).

test('4 heavy presets saved before leave room for 6 more: the 10th saves, and then the card says the list is full', async (t) => {
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const lean = look.makePreset(schema, stored, env, '', '3.7.0');
  // As the phone stored them before: the graphs' JSON text, every value of each.
  const old = ['One', 'Two', 'Three', 'Four'].map((name) => Object.assign({}, lean, { name: name,
    values: Object.assign({}, lean.values, { graphStyles: stored.graphStyles }) }));
  const h = page(t, { cfg: stored, userData: { presets: old } });
  assert.deepEqual(namesOn(h), ['One', 'Two', 'Three', 'Four'], 'the phone hands over every one');
  assert.ok(h.html().indexOf('4 of 10 presets') !== -1);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  h.tapAction('presetCopy', 0);
  h.tapAction('presetCopyClose');
  assert.deepEqual(copied, [presets.toText(Object.assign({}, lean, { name: 'One' }))],
    'Copy of one saved before gives the text a preset saved now would');
  for (let n = 5; n <= presets.MAX_PRESETS; n += 1) {
    h.tapAction('presetSave');
    h.tapAction('presetNameOk');
    assert.equal(namesOn(h).length, n, 'preset ' + n + ' saved');
    assert.equal(h.html().indexOf('no room'), -1, 'preset ' + n + ': no word of room');
    if (n < presets.MAX_PRESETS) { assert.ok(h.html().indexOf(n + ' of 10 presets') !== -1, n + ' of 10'); }
  }
  assert.ok(h.html().indexOf('You have 10 presets, the most there can be. To save or add another, delete one first.')
    !== -1, 'the card says the list is full');
  const blob = await h.save();
  assert.equal(blob.presets.length, presets.MAX_PRESETS);
  assert.ok(presets.usedRoom(presets.cleanList(blob.presets)) <= presets.ROOM, 'the phone keeps them all');
  // Apply of one saved before and of the last, on a page of another look: the graphs as the page stored them.
  const other = page(t, { userData: { presets: blob.presets } });
  assert.notEqual(other.stored().graphStyles, h.stored().graphStyles, 'premise: another look');
  [0, presets.MAX_PRESETS - 1].forEach((i) => {
    other.tapAction('presetApply', 0);
    other.tapAction('presetApply', i);
    assert.equal(other.stored().graphStyles, h.stored().graphStyles, blob.presets[i].name + ': the graphs as they were');
  });
});

test('Save as preset says before the tap when the list has no room for the look, and how to make room', (t) => {
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const cost = presets.sizeOf(look.makePreset(schema, stored, env, '', ''));
  // One preset from a text fills the room but for half of what the look costs ('€' costs the URL nine).
  const fill = Math.ceil((presets.ROOM - cost / 2 - presets.sizeOf({ values: { radarNoRainText: '' } })) / 9);
  const big = { name: 'Big', watch: 'emery', values: { radarNoRainText: '€'.repeat(fill) } };
  assert.ok(presets.usedRoom([big]) <= presets.ROOM, 'premise: it fits');
  assert.ok(presets.ROOM - presets.usedRoom([big]) < cost, 'premise: room for less than the look');
  const h = page(t, { cfg: stored, userData: { presets: [big] } });
  assert.deepEqual(namesOn(h), ['Big']);
  assert.equal(h.html().indexOf('Save as preset'), -1, 'no Save as preset that would fail');
  assert.ok(/There(&#39;|')s no room to save how the watch looks as a preset\. To make room, delete a preset\./
    .test(h.html()));
  h.tapAction('presetDelete', 0);
  assert.ok(h.html().indexOf('0 of 10 presets') !== -1, 'room again: Save as preset is back');
  assert.equal(h.html().indexOf('no room to save'), -1);
});

// ── A colour re-tuned since the preset was saved ───────────────────────────────
// A preset saved before 3.7.0 holds Chance of rain's old dark built-ins (test/helpers/precip-presets.js);
// the stored settings moved off them at boot (settings/domain/migrations/precip-colors.js).

test('Apply and Import of a preset saved before 3.7.0 put the new dark Chance of rain colours on the page, in every graph', async (t) => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  const old = rainPreset('3.6.1', 'emery');
  const h = page(t, { userData: { presets: [old] } });
  h.tapAction('presetApply', 0);
  assert.deepEqual(darkPrecipOf(h.S), expected, 'Apply: the flat keys; the picked night stays');
  assert.deepEqual(graphsOf(h.S), [expected, expected], 'Apply: graph 2 and the template graph');
  h.tapAction('presetImport');
  type(h, 'text', presets.toText(old));
  h.tapAction('presetImportAdd');
  const blob = await h.save();
  assert.deepEqual(darkPrecipOf(blob), expected, 'Save hands the phone the new colours');
  assert.deepEqual(graphsOf(blob), [expected, expected]);
  assert.deepEqual(blob.presets.map((p) => p.name), ['Rain', 'Rain 2']);
  assert.deepEqual(darkPrecipOf(blob.presets[1].values), expected, 'Import: the flat keys');
  // A preset holds each graph's values off their default: the graphs as Apply sets them.
  assert.deepEqual(graphsOf(h.window.SavedPresetsLook.settingValues(h.ctx.schema, blob.presets[1].values, h.ctx.ENV)),
    [expected, expected], 'Import: graph 2 and the template graph');
  assert.deepEqual(darkPrecipOf(blob.presets[0].values), Object.assign({}, OLD_PRECIP, PICKED),
    'the stored preset stays as it was saved: Apply takes it anew each time');
});

test('the app\'s presets take the same re-tune as they are applied', (t) => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  const h = page(t, { userData: { presets: null }, apps: [{ id: 'old-rain', text: presets.toText(rainPreset('3.6.1', 'emery')) }] });
  h.tapAction('presetApply', 0);
  assert.deepEqual(darkPrecipOf(h.S), expected, 'the flat keys');
  assert.deepEqual(graphsOf(h.S), [expected, expected], 'graph 2 and the template graph');
});
