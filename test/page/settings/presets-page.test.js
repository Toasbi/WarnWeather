// test/page/settings/presets-page.test.js
// The Presets card (page/settings/presets-page.js): which settings a preset holds (lookKeys, the one
// place that says it), what a preset keeps of them (snapshot), what Apply makes of the page's
// settings (applyPlan) on this watch and on another, what Import lets in from a text, and the card
// itself on the real generated page, on every watch: Save as preset, Apply, Copy, Delete, Import
// and their Undo, the app's presets a list with nothing stored starts with, Restore, and what Save
// then hands the phone. The text and the stored list are test/settings/domain/presets.test.js's,
// the app's presets and Restore's rules test/settings/domain/app-presets.test.js's; the phone's
// side test/shell/index-presets.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const PP = require('../../../src/pkjs/page/settings/presets-page.js');
const presets = require('../../../src/pkjs/settings/domain/presets.js');
const privateSettings = require('../../../src/pkjs/settings/domain/private-settings.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const walk = require('../../../src/pkjs/config-ui/lib/schema-walk.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { TEST_APP_PRESET, standInPage } = require('../../helpers/app-presets.js');
const lookGolden = require('../../helpers/preset-look-golden.js');

const engine = global.PConf.engine;
// What index.js adds to a watch's env on a phone with plugins and a readable battery, on a dev build.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'dev' };
const envOf = (watch) => Object.assign(platform.computeEnv({ platform: watch }), PHONE);
const EMERY = envOf('emery');
const BASALT = envOf('basalt');
const APLITE = envOf('aplite');
// Each status slot's Countdown date (status-line-catalog.js countdownKey).
const COUNTDOWN_DATES = catalog.everySlotKey().map(catalog.countdownKey);
// What says how the watch behaves or holds the user's own values, which a preset leaves out (the
// owner, 12 Dec: "just the looks"), each at a value its row takes, off its default.
const NOT_THE_LOOK = { doubleFlick: true, viewResetMin: '5', sleepNightEnabled: false, sleepStartHour: '1',
  sleepEndHour: '6', backlightDim: false, backlightDimStartHour: '1', backlightDimEndHour: '6',
  backlightDimColor: '255,0,0', themeAutoMode: 'manual', themeAutoStartHour: '21', themeAutoEndHour: '6',
  threshStepsOn: true, threshStepsWarn: '8000', threshStepsDanger: '10000', threshStepsMax: '20000',
  threshSleepOn: true, threshSleepWarn: '7', threshSleepDanger: '8', threshSleepMax: '12', threshDistanceOn: true,
  threshDistanceWarn: '4', threshDistanceDanger: '6', threshDistanceMax: '10', hrScale: '50-180',
  weekStartDay: 'sun', axisTimeFormat: '12h' };

/** @param {Object} env A watch's env. @param {Object} [over] Stored settings. @returns {Object} The page's settings. */
function stateOf(env, over) {
  return engine.hydrate(schema, Object.assign({ onboardingDone: true }, over || {}), env);
}

/** @param {string} key A setting. @returns {?Object} Its schema item. */
function itemOf(key) {
  let found = null;
  walk.eachItem(schema, (it) => { if (it.messageKey === key) { found = it; } });
  return found;
}

test('a preset holds the look: the screens, graphs, status bars, Daily summary, theme, colors, fonts, and the radar\'s look', () => {
  const keys = PP.lookKeys(schema, EMERY);
  ['layoutPreset', 'viewCount', 'viewName1', 'viewBody1', 'viewDaily0', 'dailySummaryIcons', 'graphStyles',
    'statusTopLeft', 'statusBar4Left', 'statusTopOnDemandLeftItems', 'theme', 'colorTime', 'timeFont',
    'largeGraphFont', 'radarColor', 'radarNoRainText', 'radarMode', 'themeAuto', 'themeNight',
    'threshStepsWarnLook', 'threshStepsDangerColor', 'stepsSlotIcon']
    .forEach((k) => assert.ok(keys.indexOf(k) !== -1, k + ' is the look'));
  ['provider', 'temperatureUnits', 'fetchIntervalMin', 'location', 'owmApiKey', 'rainbowApiKey', 'holidayCountry',
    'holidayRegion', 'vibe', 'radarEnabled', 'radarProvider', 'warningsAck', 'featureTipsAck', 'onboardingDone',
    'configTheme', 'threshGustWarn', 'alertGustDisplay', 'batteryLowLevel', privateSettings.PRESETS_KEY]
    .concat(COUNTDOWN_DATES, Object.keys(NOT_THE_LOOK))
    .forEach((k) => assert.equal(keys.indexOf(k), -1, k + ' is not the look'));
});

test('Import keeps no countdown date of a text, and Apply leaves the user\'s own: the day of the user\'s event', () => {
  // A preset saved before the dates left the look holds them.
  const text = presets.toText({ name: 'Older', watch: 'emery', version: '3.7.0', build: 'dev', values: {
    theme: 'light', statusTopLeft: 'countdown', statusTopLeftCountdown: '2027-05-01',
    statusForecastMidCountdown: '2027-06-01' } });
  assert.deepEqual(PP.fromText(schema, text, EMERY).preset.values, { theme: 'light', statusTopLeft: 'countdown' });
  const stored = engine.serialize(schema, stateOf(EMERY, { statusTopLeftCountdown: '2026-12-24' }), EMERY);
  const plan = PP.applyPlan(schema, stored, presets.fromText(text).preset, EMERY);
  assert.equal(plan.next.statusTopLeft, 'countdown', 'the slot is the look');
  assert.equal(plan.next.statusTopLeftCountdown, '2026-12-24', 'its day is the user\'s');
  assert.equal(plan.next.statusForecastMidCountdown, stored.statusForecastMidCountdown);
  assert.equal(plan.next.theme, 'light');
});

test('a preset holds just the looks: nothing of how the watch behaves, or of the user\'s own values', () => {
  const S = stateOf(EMERY, Object.assign({ theme: 'light' }, NOT_THE_LOOK));
  assert.deepEqual(PP.snapshot(schema, S, EMERY), { theme: 'light' }, 'Save as preset keeps none of them');
  // A preset saved before they left the look holds them.
  const text = presets.toText({ name: 'Older', watch: 'emery', version: '3.7.0', build: 'dev',
    values: Object.assign({ theme: 'light' }, NOT_THE_LOOK) });
  assert.deepEqual(PP.fromText(schema, text, EMERY).preset.values, { theme: 'light' }, 'Import keeps none of a text\'s');
  const stored = engine.serialize(schema, stateOf(EMERY), EMERY);
  const plan = PP.applyPlan(schema, stored, presets.fromText(text).preset, EMERY);
  Object.keys(NOT_THE_LOOK).forEach((k) => assert.deepEqual(plan.next[k], stored[k], 'Apply leaves the user\'s ' + k));
  assert.equal(plan.next.theme, 'light');
});

test('each watch\'s preset holds the settings the golden pins', () => {
  // test/preset-look.golden.json: each setting a preset holds, with the watches it holds it on.
  assert.deepEqual(lookGolden.build(), lookGolden.read(), 'If the change is deliberate, rewrite the golden with '
    + '`node test/helpers/preset-look-golden.js --write` and review its diff.');
});

test('no watch\'s preset holds a private setting, a page-only row, or a setting the schema doesn\'t have', () => {
  [EMERY, BASALT, APLITE, envOf('diorite'), envOf('flint')].forEach((env) => {
    PP.lookKeys(schema, env).forEach((k) => {
      const it = itemOf(k);
      assert.ok(it, k + ' is a setting');
      assert.ok(!it.uiOnly, k + ' is no page-only row');
      assert.equal(privateSettings.isHidden(k), false, k + ' is private');
    });
  });
});

test('each watch\'s presets hold the settings it has, and every watch the layout', () => {
  const emery = PP.lookKeys(schema, EMERY);
  const basalt = PP.lookKeys(schema, BASALT);
  const aplite = PP.lookKeys(schema, APLITE);
  ['largeGraphFont', 'statusBar4Left', 'forecastAxisScale'].forEach((k) => {
    assert.ok(emery.indexOf(k) !== -1, 'emery has ' + k);
    assert.equal(basalt.indexOf(k), -1, 'basalt doesn\'t have ' + k);
  });
  assert.ok(basalt.indexOf('dayNightShading') !== -1, 'basalt keeps Day / night shading in the graph\'s dialog');
  assert.equal(emery.indexOf('dayNightShading'), -1, 'emery keeps it per screen');
  assert.ok(aplite.length < basalt.length);
  [emery, basalt, aplite].forEach((keys) => assert.ok(keys.indexOf('layoutPreset') !== -1));
});

test('a preset keeps only the settings off their default, and none of the rest of the page', () => {
  assert.deepEqual(PP.snapshot(schema, stateOf(EMERY), EMERY), {}, 'a fresh install holds nothing to keep');
  const S = stateOf(EMERY, { theme: 'light', timeFont: 'bitham', statusTopLeft: 'uv', provider: 'dwd',
    owmApiKey: 'OWM_SECRET', location: '52.52,13.40', holidayCountry: 'DE', temperatureUnits: 'c' });
  assert.deepEqual(PP.snapshot(schema, S, EMERY), { theme: 'light', timeFont: 'bitham', statusTopLeft: 'uv' });
  const preset = PP.makePreset(schema, S, EMERY, 'Light', '3.6.0');
  assert.deepEqual(preset, { id: '', name: 'Light', watch: 'emery', version: '3.6.0', build: 'dev',
    values: { theme: 'light', timeFont: 'bitham', statusTopLeft: 'uv' } });
});

test('an exported preset never holds an API key, the location, the user\'s words or another app\'s data', () => {
  // Every private setting the page has, at a value of its own; the look changed beside them.
  const over = { timeFont: 'bitham' };
  privateSettings.HIDDEN_KEYS.forEach((k) => { if (itemOf(k)) { over[k] = 'PRIVATE_' + k; } });
  ['owmApiKey', 'yandexApiKey', 'tomorrowioApiKey', 'rainbowApiKey', 'location']
    .forEach((k) => assert.ok(k in over, k + ' is a setting the page has'));
  [EMERY, BASALT, APLITE].forEach((env) => {
    const text = presets.toText(PP.makePreset(schema, stateOf(env, over), env, 'Mine', '3.6.0'));
    assert.equal(text.indexOf('PRIVATE_'), -1, env.platform + ': no private value');
    privateSettings.HIDDEN_KEYS.forEach((k) => assert.equal(text.indexOf('"' + k + '"'), -1, env.platform + ': ' + k));
    assert.ok(text.indexOf('"timeFont": "bitham"') !== -1, env.platform + ': the look is in it');
  });
});

test('Apply sets what the preset holds, puts the look it left out back to its default, and leaves the rest', () => {
  const stored = engine.serialize(schema, stateOf(EMERY, { theme: 'light', colorTime: '#FF0000', provider: 'dwd',
    owmApiKey: 'OWM_SECRET', location: '52.52,13.40', temperatureUnits: 'c', holidayCountry: 'DE' }), EMERY);
  const plan = PP.applyPlan(schema, stored, { watch: 'emery', values: { timeFont: 'bitham', statusTopLeft: 'uv' } }, EMERY);
  const fresh = engine.serialize(schema, stateOf(EMERY), EMERY);
  assert.equal(plan.next.timeFont, 'bitham');
  assert.equal(plan.next.statusTopLeft, 'uv');
  assert.equal(plan.next.theme, fresh.theme, 'the theme it left out is back at its default');
  assert.equal(plan.next.colorTime, fresh.colorTime, 'so is the time\'s color');
  ['provider', 'owmApiKey', 'location', 'temperatureUnits', 'holidayCountry']
    .forEach((k) => assert.equal(plan.next[k], stored[k], k + ' stays'));
  assert.deepEqual(plan.skipped, []);
  assert.notEqual(stored.theme, plan.next.theme, 'Apply worked on a copy');
});

test('a preset saved on emery and applied on basalt keeps only the settings basalt has, as basalt takes them', () => {
  // Larger graph fonts is on by default: a preset holds it off.
  const S = stateOf(EMERY, { theme: 'light', largeGraphFont: false, statusBar4Left: 'uv', statusTopLeft: 'hr', timeFont: 'leco' });
  const preset = PP.makePreset(schema, S, EMERY, 'Emery', '3.6.0');
  ['largeGraphFont', 'statusBar4Left', 'statusTopLeft'].forEach((k) => assert.ok(k in preset.values, k + ' saved'));
  const text = presets.toText(preset);
  const read = PP.fromText(schema, text, BASALT);
  assert.equal(read.error, '');
  assert.deepEqual(read.preset.values, preset.values, 'Import keeps what fits the watch it was saved on');
  const stored = engine.serialize(schema, stateOf(BASALT, { statusTopLeft: 'uv' }), BASALT);
  const plan = PP.applyPlan(schema, stored, read.preset, BASALT);
  assert.equal(plan.next.theme, 'light');
  assert.equal(plan.next.timeFont, 'leco');
  assert.equal(plan.next.largeGraphFont, stored.largeGraphFont, 'basalt has no Larger graph fonts: its setting stays');
  assert.equal(plan.next.statusBar4Left, stored.statusBar4Left, 'nor a bar 4');
  assert.notEqual(plan.next.statusBar4Left, 'uv');
  assert.deepEqual(plan.skipped, ['statusTopLeft'], 'a heart rate slot basalt can\'t show');
  assert.equal(plan.next.statusTopLeft, 'uv', 'that slot keeps what basalt had');
  // And back: a basalt preset on emery leaves emery's own settings as they were.
  const back = PP.applyPlan(schema, engine.serialize(schema, stateOf(EMERY, { largeGraphFont: false }), EMERY),
    PP.makePreset(schema, stateOf(BASALT, { theme: 'light' }), BASALT, 'Basalt', '3.6.0'), EMERY);
  assert.equal(back.next.theme, 'light');
  assert.equal(back.next.largeGraphFont, false, 'a setting basalt doesn\'t have stays');
});

test('Import keeps only the values their settings can take', () => {
  const text = presets.toText({ name: 'Mixed', watch: 'emery', version: '3.6.0', build: 'dev', values: {
    theme: 'light', timeFont: 'comic-sans', radarColor: 'blue', colorTime: '#123456', colorToday: '#FF0000',
    largeGraphFont: 'yes', statusTopLeft: 'uv', statusTopRight: 'notASlot', provider: 'dwd', vibe: true,
    viewName1: 'Rain', viewCount: '2', madeUp: 'x', layoutPreset: 'custom' } });
  const read = PP.fromText(schema, text, EMERY);
  assert.equal(read.error, '');
  assert.deepEqual(Object.keys(read.preset.values).sort(),
    ['colorToday', 'layoutPreset', 'statusTopLeft', 'theme', 'viewCount', 'viewName1'].sort());
  assert.equal(read.preset.name, 'Mixed');
  assert.equal(PP.fromText(schema, 'not a preset', EMERY).error, 'unreadable');
  assert.equal(PP.fromText(schema, '{"format": 9, "values": {}}', EMERY).error, 'newer');
  assert.equal(PP.fromText(schema, '', EMERY).error, 'empty');
});

test('Import and Apply refuse what a row\'s control doesn\'t take: a text too long, a range too narrow or out '
  + 'of bounds', () => {
  // Radar's no-rain text takes 24 characters (its field's maxlength).
  const text = (values) => presets.toText({ name: 'Mine', watch: 'emery', version: '3.7.0', build: 'dev', values });
  const long = { radarNoRainText: 'x'.repeat(25) };
  assert.deepEqual(PP.fromText(schema, text(Object.assign({ theme: 'light' }, long)), EMERY).preset.values,
    { theme: 'light' }, 'Import refuses it');
  assert.deepEqual(PP.fromText(schema, text({ radarNoRainText: 'x'.repeat(24) }), EMERY).preset.values,
    { radarNoRainText: 'x'.repeat(24) }, 'and keeps what the field takes');
  const stored = engine.serialize(schema, stateOf(EMERY, { radarNoRainText: 'Dry' }), EMERY);
  const plan = PP.applyPlan(schema, stored, { watch: 'emery', values: Object.assign({ theme: 'light' }, long) }, EMERY);
  assert.deepEqual(plan.skipped, ['radarNoRainText'], 'Apply leaves it');
  assert.equal(plan.next.radarNoRainText, 'Dry');
  assert.equal(plan.next.theme, 'light');
  // No range is the look any more (the heart-rate scale and the goals are the user's own): a page of
  // one row like the heart-rate scale, which runs from 30 to 220 BPM with its ends at least 50 apart.
  const ranged = { tabs: [{ id: 'graphs', sections: [{ items: [
    Object.assign({}, itemOf('hrScale'), { messageKey: 'scale' })] }] }] };
  const scale = (v) => presets.toText({ name: 'Scale', watch: 'emery', values: { scale: v } });
  assert.deepEqual(PP.fromText(ranged, scale('60-200'), EMERY).preset.values, { scale: '60-200' });
  ['100-110', '20-150', '40-250', '150-40', 'wide'].forEach((v) => {
    assert.deepEqual(PP.fromText(ranged, scale(v), EMERY).preset.values, {}, v + ' is refused');
  });
  const scalePlan = PP.applyPlan(ranged, { scale: '50-180' }, { watch: 'emery', values: { scale: '100-110' } }, EMERY);
  assert.deepEqual(scalePlan.skipped, ['scale'], 'Apply leaves it');
  assert.equal(scalePlan.next.scale, '50-180');
});

test('Import and Apply refuse a day the calendar doesn\'t have, as the date row reads it', () => {
  // No date row is the look any more (each slot's Countdown date is the user's own): a page of one.
  const dated = { tabs: [{ id: 'watchface', sections: [{ items: [
    { type: 'date', messageKey: 'eventDay', label: 'Day', defaultValue: '2026-01-01' }] }] }] };
  const text = (day) => presets.toText({ name: 'Day', watch: 'emery', values: { eventDay: day } });
  assert.deepEqual(PP.fromText(dated, text('2026-02-28'), EMERY).preset.values, { eventDay: '2026-02-28' });
  ['2026-02-30', '2026-13-01', '2026-2-28'].forEach((day) => {
    assert.deepEqual(PP.fromText(dated, text(day), EMERY).preset.values, {}, day + ' is refused');
  });
  const plan = PP.applyPlan(dated, { eventDay: '2026-05-01' }, { watch: 'emery', values: { eventDay: '2026-02-30' } }, EMERY);
  assert.deepEqual(plan.skipped, ['eventDay']);
  assert.equal(plan.next.eventDay, '2026-05-01');
});

test('the page loads the presets\' files after the modules they read', () => {
  // APP_FILES holds absolute paths.
  const at = (f) => APP_FILES.findIndex((p) => p.endsWith('/' + f));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/presets.js',
    'src/pkjs/settings/domain/app-presets.js', 'src/pkjs/config-ui/lib/platform.js',
    'src/pkjs/page/settings/presets-page.js']
    .forEach((f) => assert.ok(at(f) !== -1, f + ' is on the page'));
  ['src/pkjs/status-bars/domain/status-line-catalog.js', 'src/pkjs/status-bars/domain/plugin-value-slots.js',
    'src/pkjs/weather/domain/weather-tab-model.js', 'src/pkjs/alerts/domain/countdown-plugins.js',
    'src/pkjs/alerts/domain/countdown-settings.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/settings/domain/private-settings.js'),
      f + ' before private-settings.js'));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/status-bars/domain/plugin-values.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/settings/domain/presets.js'), f + ' before presets.js'));
  assert.ok(at('src/pkjs/settings/domain/presets.js') < at('src/pkjs/settings/domain/app-presets.js'));
  ['src/pkjs/settings/domain/app-presets.js', 'src/pkjs/config-ui/lib/platform.js', 'src/pkjs/page/layout/screens-page.js',
    'src/pkjs/alerts/domain/status-thresholds.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/page/settings/presets-page.js'), f + ' before presets-page.js'));
});

// ── The card on the real page ─────────────────────────────────────────────

const SAVED = [
  { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { layoutPreset: 'custom',
    viewCount: '2', viewName1: 'Rain', viewBody1: 'radar', radarColor: 'white', statusTopLeft: 'uv' } },
  { name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev', values: { theme: 'light', timeFont: 'bitham' } }
];

/**
 * The real page, on emery unless asked, on a dev build, with the presets the phone handed over.
 * @param {Object} t The test. @param {Object} [opts] {cfg, userData, env, platform, apps: the
 *   app's presets the page holds (none unless given)}.
 * @returns {Object} The harness, with `PP` (the page's PresetsPage) and `html()` (#scroll's markup).
 */
function page(t, opts) {
  opts = opts || {};
  // The presets as the phone hands them over: cleaned (presets-store.js forPage).
  const userData = Object.assign({ appVersion: '3.6.0', presets: SAVED }, opts.userData || {});
  if (Array.isArray(userData.presets)) { userData.presets = presets.cleanList(userData.presets); }
  const h = bootGeneratedPage(opts.cfg || { provider: 'dwd' }, opts.platform || 'emery',
    { env: Object.assign({}, PHONE, opts.env || {}), beforeBoot: standInPage(opts.apps || []), userData: userData });
  h.PP = h.window.PresetsPage;
  h.html = () => h.scroll.innerHTML;
  // The Undo toast's timer would hold the test 8 s.
  t.after(() => h.window.PConf.ui.unflash(h.PP.UI.toast));
  return h;
}

/** @param {Object} h The harness. @param {string} field data-preset-field. @param {string} value What's typed. */
function type(h, field, value) {
  h.docDispatch('input', { target: { getAttribute: (n) => (n === 'data-preset-field' ? field : null), value: value } });
}

/** The Restore link at the card's top, as the engine draws a card head's labelAction. */
const RESTORE = '<button type="button" class="lbl-act" data-action="presetRestore" data-action-arg="" '
  + 'aria-label="Restore deleted presets">Restore</button>';
/** @param {Object} h The harness. @returns {string[]} The presets' names, as the card lists them. */
const namesOn = (h) => Array.from(h.PP.listOf(h.S), (p) => p.name);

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

test('each of the app\'s presets keeps every value on the watch it was saved on, as Import reads it', () => {
  appPresets.ENTRIES.concat([TEST_APP_PRESET]).forEach((e) => {
    const raw = presets.fromText(e.text).preset;
    const read = PP.fromText(schema, e.text, envOf(raw.watch));
    assert.equal(read.error, '', e.id);
    assert.deepEqual(read.preset.values, raw.values, e.id + ': no value its watch can\'t take');
  });
});

test('the card lists each saved preset with where it was saved, its Apply and Copy, and how many there are', (t) => {
  const h = page(t);
  const html = h.html();
  assert.ok(html.indexOf('A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
    + 'It leaves out how the watch behaves and your own settings, such as your location, API keys, and goals.') !== -1);
  assert.ok(html.indexOf('>Rain focus<') !== -1 && html.indexOf('>Pebble Time 2 · 2 screens<') !== -1);
  assert.ok(html.indexOf('>Daylight<') !== -1 && html.indexOf('>Pebble Time<') !== -1,
    'a preset of a built-in layout: the watch alone');
  assert.ok(html.indexOf('aria-label="Apply Rain focus"') !== -1 && html.indexOf('aria-label="Copy Daylight"') !== -1);
  assert.ok(html.indexOf('2 of 10 presets') !== -1);
  assert.ok(html.indexOf('data-action="presetImport"') !== -1);
  assert.equal(h.PP.lineOf({ watch: 'emery', values: { theme: 'light' } }), 'Pebble Time 2',
    'a built-in layout\'s flicks follow other settings: no count');
  assert.equal(h.PP.lineOf({ watch: 'aplite', values: { layoutPreset: 'custom' } }), 'Pebble Classic');
  assert.equal(h.PP.lineOf({ watch: '', values: {} }), '');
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

test('the card stops adding at 10 presets', (t) => {
  const ten = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { ten.push({ name: 'P' + i, watch: 'emery', values: {} }); }
  const h = page(t, { userData: { presets: ten } });
  assert.equal(h.html().indexOf('Save as preset'), -1);
  assert.equal(h.html().indexOf('data-action="presetImport"'), -1);
  assert.ok(h.html().indexOf('You have 10 presets, the most there can be. To save or add another, delete one first.') !== -1);
});

test('a hostile name the phone hands over is escaped on the card', (t) => {
  // The phone cleans the stored list as it reads it (test/settings/adapter/presets-store.test.js): a
  // name is any text.
  const h = page(t, { userData: { presets: [{ name: '<img src=x onerror=alert(1)>', watch: 'emery',
    values: { theme: 'light' } }] } });
  const html = h.html();
  assert.equal(html.indexOf('<img src=x'), -1, 'the name is escaped');
  assert.ok(html.indexOf('&lt;img src=x onerror=alert(1)&gt;') !== -1);
  assert.ok(html.indexOf('1 of 10 presets') !== -1);
});
