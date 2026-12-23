// test/page/settings/saved-presets-look.test.js
// What a saved preset holds and what it makes of the settings (page/settings/saved-presets-look.js): which
// settings a preset holds (lookKeys, the one place that says it, pinned per watch by
// test/saved-presets-look.golden.json), what a preset keeps of them (snapshot), what Apply makes of the
// page's settings (applyPlan) on this watch and on another, what Import lets in from a text, and a
// colour re-tuned since a preset was saved, which both take anew. The card that does it on the real
// page is test/page/settings/saved-presets-page.test.js's; the text and the stored list
// test/settings/domain/saved-presets.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const textPack = require('../../../src/pkjs/lib/text-pack.js');
const privateSettings = require('../../../src/pkjs/settings/domain/private-settings.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const walk = require('../../../src/pkjs/config-ui/lib/schema-walk.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { TEST_APP_PRESET, listShortOf, formatOne, madeOf } = require('../../helpers/app-presets.js');
const lookGolden = require('../../helpers/saved-presets-look-golden.js');
const migrations = require('../../../src/pkjs/settings/domain/migrations/saved-presets.js');
const { OLD_PRECIP, NEW_PRECIP, PICKED, darkPrecipOf, rainPreset, graphsOf } = require('../../helpers/precip-presets.js');
const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
const { GRAPH_PICKS, TEMP_COLOR_KEYS, heavySettings, withoutTempColors } = require('../../helpers/heavy-look.js');
// A watch's env on a phone with plugins and a readable battery, on a dev build.
const { envOf } = require('../../helpers/presets-page.js');

const engine = global.PConf.engine;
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
  const keys = look.lookKeys(schema, EMERY);
  ['layoutPreset', 'viewCount', 'viewBody1', 'viewDaily0', 'dailySummaryIcons', 'graphStyles',
    'statusTopLeft', 'statusBar4Left', 'statusTopOnDemandLeftItems', 'theme', 'colorTime', 'timeFont',
    'largeGraphFont', 'radarColor', 'radarNoRainText', 'radarMode', 'themeAuto', 'themeNight',
    'threshStepsWarnLook', 'threshStepsDangerColor', 'stepsSlotIcon']
    .forEach((k) => assert.ok(keys.indexOf(k) !== -1, k + ' is the look'));
  ['provider', 'temperatureUnits', 'fetchIntervalMin', 'location', 'owmApiKey', 'rainbowApiKey', 'holidayCountry',
    'holidayRegion', 'vibe', 'radarEnabled', 'radarProvider', 'warningsAck', 'featureTipsAck', 'onboardingDone',
    'configTheme', 'threshGustWarn', 'alertGustDisplay', 'batteryLowLevel', privateSettings.PRESETS_KEY,
    // A screen's name, which the page once stored: a screen is called by its place (screens.js nameOf).
    'viewName0', 'viewName1', 'viewName2']
    .concat(COUNTDOWN_DATES, Object.keys(NOT_THE_LOOK))
    .forEach((k) => assert.equal(keys.indexOf(k), -1, k + ' is not the look'));
});

test('Import keeps no countdown date of a text, and Apply leaves the user\'s own: the day of the user\'s event', () => {
  // A preset saved before the dates left the look holds them.
  const text = presets.toText({ name: 'Older', watch: 'emery', version: '3.7.0', build: 'dev', values: {
    theme: 'light', statusTopLeft: 'countdown', statusTopLeftCountdown: '2027-05-01',
    statusForecastMidCountdown: '2027-06-01' } });
  assert.deepEqual(look.fromText(schema, text, EMERY).preset.values, { theme: 'light', statusTopLeft: 'countdown' });
  const stored = engine.serialize(schema, stateOf(EMERY, { statusTopLeftCountdown: '2026-12-24' }), EMERY);
  const plan = look.applyPlan(schema, stored, presets.fromText(text).preset, EMERY);
  assert.equal(plan.next.statusTopLeft, 'countdown', 'the slot is the look');
  assert.equal(plan.next.statusTopLeftCountdown, '2026-12-24', 'its day is the user\'s');
  assert.equal(plan.next.statusForecastMidCountdown, stored.statusForecastMidCountdown);
  assert.equal(plan.next.theme, 'light');
});

test('a preset holds just the looks: nothing of how the watch behaves, or of the user\'s own values', () => {
  const S = stateOf(EMERY, Object.assign({ theme: 'light' }, NOT_THE_LOOK));
  assert.deepEqual(look.snapshot(schema, S, EMERY), { theme: 'light' }, 'New preset keeps none of them');
  // A preset saved before they left the look holds them.
  const text = presets.toText({ name: 'Older', watch: 'emery', version: '3.7.0', build: 'dev',
    values: Object.assign({ theme: 'light' }, NOT_THE_LOOK) });
  assert.deepEqual(look.fromText(schema, text, EMERY).preset.values, { theme: 'light' }, 'Import keeps none of a text\'s');
  const stored = engine.serialize(schema, stateOf(EMERY), EMERY);
  const plan = look.applyPlan(schema, stored, presets.fromText(text).preset, EMERY);
  Object.keys(NOT_THE_LOOK).forEach((k) => assert.deepEqual(plan.next[k], stored[k], 'Apply leaves the user\'s ' + k));
  assert.equal(plan.next.theme, 'light');
});

test('each watch\'s preset holds the settings the golden pins', () => {
  // test/saved-presets-look.golden.json: each setting a preset holds, with the watches it holds it on.
  assert.deepEqual(lookGolden.build(), lookGolden.read(), 'If the change is deliberate, rewrite the golden with '
    + '`node test/helpers/saved-presets-look-golden.js --write` and review its diff.');
});

test('no watch\'s preset holds a private setting, a page-only row, or a setting the schema doesn\'t have', () => {
  [EMERY, BASALT, APLITE, envOf('diorite'), envOf('flint')].forEach((env) => {
    look.lookKeys(schema, env).forEach((k) => {
      const it = itemOf(k);
      assert.ok(it, k + ' is a setting');
      assert.ok(!it.uiOnly, k + ' is no page-only row');
      assert.equal(privateSettings.isHidden(k), false, k + ' is private');
    });
  });
});

test('each watch\'s presets hold the settings it has, and every watch the layout', () => {
  const emery = look.lookKeys(schema, EMERY);
  const basalt = look.lookKeys(schema, BASALT);
  const aplite = look.lookKeys(schema, APLITE);
  ['largeGraphFont', 'statusBar4Left', 'forecastAxisScale'].forEach((k) => {
    assert.ok(emery.indexOf(k) !== -1, 'emery has ' + k);
    assert.equal(basalt.indexOf(k), -1, 'basalt doesn\'t have ' + k);
  });
  assert.ok(basalt.indexOf('dayNightShading') !== -1, 'basalt keeps Day / night shading in the graph\'s dialog');
  assert.equal(emery.indexOf('dayNightShading'), -1, 'emery keeps it per screen');
  assert.ok(aplite.length < basalt.length);
  [emery, basalt, aplite].forEach((keys) => assert.ok(keys.indexOf('layoutPreset') !== -1));
});

test('what a preset holds on a watch is worked out once a schema and an env, the env of a preset\'s watch too', (t) => {
  const env = envOf('emery');
  assert.equal(look.lookKeys(schema, env), look.lookKeys(schema, env), 'one list');
  assert.deepEqual(look.lookKeys(schema, envOf('emery')), look.lookKeys(schema, env), 'another env alike: the same keys');
  const computed = t.mock.method(platform, 'computeEnv');
  const list = [{ name: 'A', watch: 'basalt', values: { theme: 'light' } }, { name: 'B', watch: 'basalt', values: {} }];
  look.holdList(schema, list, env);
  look.holdList(schema, list, env);
  assert.equal(computed.mock.callCount(), 1, 'basalt\'s, once beside this watch\'s');
});

test('a setting on a pane a watch doesn\'t have is in no preset there: the pane\'s gate is its row\'s too', () => {
  const graphs = { id: 'graphs', panes: [{ id: 'radar', label: 'Rain radar', showWhen: { env: 'radar' } }],
    sections: [{ id: 'radarLook', pane: 'radar', items: [{ messageKey: 'radarOnly', type: 'toggle' }] },
      { id: 'lines', items: [{ messageKey: 'everyGraph', type: 'toggle' }] }] };
  const mini = { tabs: [graphs] };
  assert.deepEqual(look.lookKeys(mini, BASALT), ['radarOnly', 'everyGraph']);
  assert.deepEqual(look.lookKeys(mini, APLITE), ['everyGraph'], 'aplite has no Rain radar pane');
});

test('a preset keeps only the settings off their default, and none of the rest of the page', () => {
  assert.deepEqual(look.snapshot(schema, stateOf(EMERY), EMERY), {}, 'a fresh install holds nothing to keep');
  const S = stateOf(EMERY, { theme: 'light', timeFont: 'bitham', statusTopLeft: 'uv', provider: 'dwd',
    owmApiKey: 'OWM_SECRET', location: '52.52,13.40', holidayCountry: 'DE', temperatureUnits: 'c' });
  assert.deepEqual(look.snapshot(schema, S, EMERY), { theme: 'light', timeFont: 'bitham', statusTopLeft: 'uv' });
  const preset = look.makePreset(schema, S, EMERY, 'Light', '3.6.0');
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
    const text = presets.toText(look.makePreset(schema, stateOf(env, over), env, 'Mine', '3.6.0'));
    // What the text holds: its header line, and the JSON its letters pack (saved-presets.js toText).
    const lines = text.split('\n');
    const held = lines[0] + '\n' + textPack.unpack(textPack.fromLetters(lines[1]), presets.TEXT_MAX);
    assert.equal(held.indexOf('PRIVATE_'), -1, env.platform + ': no private value');
    privateSettings.HIDDEN_KEYS.forEach((k) => assert.equal(held.indexOf('"' + k + '"'), -1, env.platform + ': ' + k));
    assert.ok(held.indexOf('"timeFont":"bitham"') !== -1, env.platform + ': the look is in it');
  });
});

test('Apply sets what the preset holds, puts the look it left out back to its default, and leaves the rest', () => {
  const stored = engine.serialize(schema, stateOf(EMERY, { theme: 'light', colorTime: '#FF0000', provider: 'dwd',
    owmApiKey: 'OWM_SECRET', location: '52.52,13.40', temperatureUnits: 'c', holidayCountry: 'DE' }), EMERY);
  const plan = look.applyPlan(schema, stored, { watch: 'emery', values: { timeFont: 'bitham', statusTopLeft: 'uv' } }, EMERY);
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

test('what an Apply would change, looked at no further than it must, is what applyPlan changes; a row whose choices '
  + 'follow another setting is asked with the plan\'s settings in place', () => {
  /**
   * applyChanges' answer as applyPlan's settings after say it: the settings it changes, and whether
   * one of them ends the look.
   * @param {Object} next applyPlan's next. @param {Object} stored The settings before.
   * @param {function(string): boolean} ends @returns {string}
   */
  const answerOf = (next, stored, ends) => {
    const moved = Object.keys(Object.assign({}, stored, next)).filter((k) => next[k] !== stored[k]);
    return moved.some(ends) ? 'ends' : moved.length ? 'some' : 'none';
  };
  const ofValues = (values, watch) => ({ name: 'P', watch: watch || 'emery', version: '3.7.0', values });
  // A schema of two rows, the second's choices following the first's value (accepts-value.js
  // readsSettings): Box is one of a square's alone.
  const tiny = { tabs: [{ id: 'watchface', label: 'Watchface', sections: [{ id: 'look', items: [
    { type: 'select', messageKey: 'shape', defaultValue: 'round', options: [['Round', 'round'], ['Square', 'square']] },
    { type: 'select', messageKey: 'mark', defaultValue: 'dot',
      optionsFrom: { byKey: 'shape', map: { round: [['Dot', 'dot']], square: [['Dot', 'dot'], ['Box', 'box']] } } }
  ] }] }] };
  const stored = { shape: 'round', mark: 'dot' };
  const markEnds = (k) => k === 'mark';
  [[{ shape: 'square', mark: 'box' }, 'ends', 'Box fits the square the preset sets'],
    [{ mark: 'box' }, 'none', 'not the round one stored: put back'],
    [{ shape: 'triangle', mark: 'box' }, 'none', 'nor once the shape no row takes is put back'],
    [{ shape: 'square' }, 'some', 'the shape alone, which the caller lets pass']].forEach(([values, answer, why]) => {
    const p = ofValues(values);
    assert.equal(look.applyChanges(tiny, stored, p, EMERY, markEnds), answer, why);
    assert.equal(answerOf(look.applyPlan(tiny, stored, p, EMERY).next, stored, markEnds), answer, 'as applyPlan: ' + why);
  });
  // The schema's: the app's presets of each watch and of one the page doesn't know, and a heavy look's,
  // over a new install's settings and the heavy look's.
  const { stored: heavy } = heavySettings();
  const heavyOne = look.makePreset(schema, heavy, EMERY, 'Heavy', '3.7.0');
  const ends = [() => true, () => false, (k) => k.indexOf('view') !== 0];
  const seen = { none: 0, some: 0, ends: 0 };
  [EMERY, BASALT, APLITE].forEach((env) => {
    const list = appPresets.forWatch(env.platform).concat(appPresets.forWatch(''), [heavyOne, ofValues({}, env.platform)]);
    [engine.serialize(schema, stateOf(env), env), heavy].forEach((S, s) => list.forEach((p) => {
      const next = look.applyPlan(schema, S, p, env).next;
      ends.forEach((end, e) => {
        const answer = answerOf(next, S, end);
        assert.equal(look.applyChanges(schema, S, p, env, end), answer, env.platform + ', ' + s + ', ' + e + ': ' + p.name);
        seen[answer] += 1;
      });
    }));
  });
  assert.ok(seen.none > 5 && seen.some > 50 && seen.ends > 100, 'premise: every answer: ' + JSON.stringify(seen));
});

test('what Apply writes is worked out once a preset: a renamed one is the same, one of another watch or app is not', () => {
  const preset = { name: 'Day', watch: 'emery', version: '3.7.0', values: { theme: 'light', timeFont: 'leco' } };
  const renamed = Object.assign({}, preset, { name: 'Renamed' });
  assert.ok(look.samePreset(preset, renamed));
  assert.equal(look.planParts(schema, renamed, EMERY), look.planParts(schema, preset, EMERY), 'one plan');
  [{ watch: 'basalt' }, { version: '3.6.1' }].forEach((other) => {
    const p = Object.assign({}, preset, other);
    assert.ok(!look.samePreset(preset, p), JSON.stringify(other));
    assert.notEqual(look.planParts(schema, p, EMERY), look.planParts(schema, preset, EMERY), JSON.stringify(other));
  });
});

test('the plans kept are the last asked for of as many as a page shows: a full list\'s and the app\'s presets the page '
  + 'counted, with room for those an edit replaced', (t) => {
  const day = () => ({ name: 'Day', watch: 'emery', version: '3.7.0', values: { theme: 'light' } });
  /** @param {number} kept How many plans are kept: the first of one more is worked out anew. */
  const keeps = (kept) => {
    const first = day();
    const plan = look.planParts(schema, first, EMERY);
    for (let i = 0; i < kept - 1; i += 1) { look.planParts(schema, day(), EMERY); }
    assert.equal(look.planParts(schema, first, EMERY), plan, 'kept beside ' + (kept - 1) + ' others');
    look.planParts(schema, day(), EMERY);
    const again = look.planParts(schema, first, EMERY);
    assert.notEqual(again, plan, 'one more pushes it out: worked out anew');
    assert.deepEqual(again, plan, 'to the same plan');
  };
  t.after(() => look.keepPlans(0));
  keeps(presets.MAX_PRESETS + look.PARTS_SPARE);
  look.keepPlans(30);
  keeps(presets.MAX_PRESETS + 30 + look.PARTS_SPARE);
});

test('a preset saved on emery and applied on basalt keeps only the settings basalt has, as basalt takes them', () => {
  // Larger graph fonts is on by default: a preset holds it off.
  const S = stateOf(EMERY, { theme: 'light', largeGraphFont: false, statusBar4Left: 'uv', statusTopLeft: 'hr', timeFont: 'leco' });
  const preset = look.makePreset(schema, S, EMERY, 'Emery', '3.6.0');
  ['largeGraphFont', 'statusBar4Left', 'statusTopLeft'].forEach((k) => assert.ok(k in preset.values, k + ' saved'));
  const text = presets.toText(preset);
  const read = look.fromText(schema, text, BASALT);
  assert.equal(read.error, '');
  assert.deepEqual(read.preset.values, preset.values, 'Import keeps what fits the watch it was saved on');
  const stored = engine.serialize(schema, stateOf(BASALT, { statusTopLeft: 'uv' }), BASALT);
  const plan = look.applyPlan(schema, stored, read.preset, BASALT);
  assert.equal(plan.next.theme, 'light');
  assert.equal(plan.next.timeFont, 'leco');
  assert.equal(plan.next.largeGraphFont, stored.largeGraphFont, 'basalt has no Larger graph fonts: its setting stays');
  assert.equal(plan.next.statusBar4Left, stored.statusBar4Left, 'nor a bar 4');
  assert.notEqual(plan.next.statusBar4Left, 'uv');
  assert.deepEqual(plan.skipped, ['statusTopLeft'], 'a heart rate slot basalt can\'t show');
  assert.equal(plan.next.statusTopLeft, 'uv', 'that slot keeps what basalt had');
  // And back: a basalt preset on emery leaves emery's own settings as they were.
  const back = look.applyPlan(schema, engine.serialize(schema, stateOf(EMERY, { largeGraphFont: false }), EMERY),
    look.makePreset(schema, stateOf(BASALT, { theme: 'light' }), BASALT, 'Basalt', '3.6.0'), EMERY);
  assert.equal(back.next.theme, 'light');
  assert.equal(back.next.largeGraphFont, false, 'a setting basalt doesn\'t have stays');
});

test('Import keeps only the values their settings can take', () => {
  const text = presets.toText({ name: 'Mixed', watch: 'emery', version: '3.6.0', build: 'dev', values: {
    theme: 'light', timeFont: 'comic-sans', radarColor: 'blue', colorTime: '#123456', colorToday: '#FF0000',
    largeGraphFont: 'yes', statusTopLeft: 'uv', statusTopRight: 'notASlot', provider: 'dwd', vibe: true,
    viewName1: 'Rain', viewCount: '2', madeUp: 'x', layoutPreset: 'custom' } });
  const read = look.fromText(schema, text, EMERY);
  assert.equal(read.error, '');
  assert.deepEqual(Object.keys(read.preset.values).sort(),
    ['colorToday', 'layoutPreset', 'statusTopLeft', 'theme', 'viewCount'].sort(), 'an old preset\'s screen name falls away');
  assert.equal(read.preset.name, 'Mixed');
  // Apply writes none either: a preset saved while screens had names applies as any other.
  const plan = look.applyPlan(schema, engine.serialize(schema, stateOf(EMERY), EMERY), presets.fromText(text).preset, EMERY);
  assert.deepEqual([plan.next.theme, plan.next.viewCount, plan.next.viewName1], ['light', '2', undefined]);
  assert.equal(look.fromText(schema, 'not a preset', EMERY).error, 'unreadable');
  assert.equal(look.fromText(schema, '{"format": 9, "values": {}}', EMERY).error, 'newer');
  assert.equal(look.fromText(schema, '', EMERY).error, 'empty');
});

test('Import and Apply refuse what a row\'s control doesn\'t take: a text too long, a range too narrow or out '
  + 'of bounds', () => {
  // Radar's no-rain text takes 24 characters (its field's maxlength).
  const text = (values) => presets.toText({ name: 'Mine', watch: 'emery', version: '3.7.0', build: 'dev', values });
  const long = { radarNoRainText: 'x'.repeat(25) };
  assert.deepEqual(look.fromText(schema, text(Object.assign({ theme: 'light' }, long)), EMERY).preset.values,
    { theme: 'light' }, 'Import refuses it');
  assert.deepEqual(look.fromText(schema, text({ radarNoRainText: 'x'.repeat(24) }), EMERY).preset.values,
    { radarNoRainText: 'x'.repeat(24) }, 'and keeps what the field takes');
  const stored = engine.serialize(schema, stateOf(EMERY, { radarNoRainText: 'Dry' }), EMERY);
  const plan = look.applyPlan(schema, stored, { watch: 'emery', values: Object.assign({ theme: 'light' }, long) }, EMERY);
  assert.deepEqual(plan.skipped, ['radarNoRainText'], 'Apply leaves it');
  assert.equal(plan.next.radarNoRainText, 'Dry');
  assert.equal(plan.next.theme, 'light');
  // No range is the look any more (the heart-rate scale and the goals are the user's own): a page of
  // one row like the heart-rate scale, which runs from 30 to 220 BPM with its ends at least 50 apart.
  const ranged = { tabs: [{ id: 'graphs', sections: [{ items: [
    Object.assign({}, itemOf('hrScale'), { messageKey: 'scale' })] }] }] };
  const scale = (v) => presets.toText({ name: 'Scale', watch: 'emery', values: { scale: v } });
  assert.deepEqual(look.fromText(ranged, scale('60-200'), EMERY).preset.values, { scale: '60-200' });
  ['100-110', '20-150', '40-250', '150-40', 'wide'].forEach((v) => {
    assert.deepEqual(look.fromText(ranged, scale(v), EMERY).preset.values, {}, v + ' is refused');
  });
  const scalePlan = look.applyPlan(ranged, { scale: '50-180' }, { watch: 'emery', values: { scale: '100-110' } }, EMERY);
  assert.deepEqual(scalePlan.skipped, ['scale'], 'Apply leaves it');
  assert.equal(scalePlan.next.scale, '50-180');
});

test('Import and Apply refuse a day the calendar doesn\'t have, as the date row reads it', () => {
  // No date row is the look any more (each slot's Countdown date is the user's own): a page of one.
  const dated = { tabs: [{ id: 'watchface', sections: [{ items: [
    { type: 'date', messageKey: 'eventDay', label: 'Day', defaultValue: '2026-01-01' }] }] }] };
  const text = (day) => presets.toText({ name: 'Day', watch: 'emery', values: { eventDay: day } });
  assert.deepEqual(look.fromText(dated, text('2026-02-28'), EMERY).preset.values, { eventDay: '2026-02-28' });
  ['2026-02-30', '2026-13-01', '2026-2-28'].forEach((day) => {
    assert.deepEqual(look.fromText(dated, text(day), EMERY).preset.values, {}, day + ' is refused');
  });
  const plan = look.applyPlan(dated, { eventDay: '2026-05-01' }, { watch: 'emery', values: { eventDay: '2026-02-30' } }, EMERY);
  assert.deepEqual(plan.skipped, ['eventDay']);
  assert.equal(plan.next.eventDay, '2026-05-01');
});

test('each of the app\'s presets keeps every value on the watch it was saved on, as Import reads it', () => {
  // Those made for each watch (app-presets.js MADE), on a release build as they were made, the one
  // made for a watch the page doesn't know on such a page; then the owner's.
  const made = Object.keys(appPresets.MADE).reduce((out, w) => out.concat(madeOf(w)
    .map((p) => ({ id: w + ':' + p.id, text: presets.toText(p), build: 'release' }))), []);
  assert.ok(made.length > 40, 'premise: every watch\'s');
  made.concat(appPresets.ENTRIES, [TEST_APP_PRESET]).forEach((e) => {
    const raw = presets.fromText(e.text).preset;
    const env = Object.assign({}, envOf(raw.watch), e.build ? { buildProfile: e.build } : {});
    const read = look.fromText(schema, e.text, env);
    assert.equal(read.error, '', e.id);
    // A colour re-tuned since the text was made is test/settings/domain/app-presets.test.js's.
    const migrated = migrations.migrate({ version: raw.version, values: presets.settingsValues(raw.values) });
    assert.deepEqual(read.preset.values, look.holdValues(schema, migrated, env),
      e.id + ': no value its watch can\'t take');
    assert.deepEqual(read.preset.values, raw.values, e.id + ': read back as it was');
  });
});

// ── A colour re-tuned since the preset was saved ───────────────────────────────
// 3.7.0 moved Chance of rain's dark colours onto new built-ins, and every install's stored settings
// with them (settings/domain/migrations/precip-colors.js). A preset saved before holds the old ones:
// in each graph it holds (graphStyles, kept whole), or in a text written then. Apply and Import take
// its values as this app holds the look (settings/domain/migrations/saved-presets.js).

test('Apply of a preset saved before 3.7.0 sets the new dark Chance of rain colours, in every graph; a picked one stays', () => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  [EMERY, BASALT].forEach((env) => {
    const preset = rainPreset('3.6.1', env.platform);
    const kept = JSON.parse(JSON.stringify(preset));
    const plan = look.applyPlan(schema, engine.serialize(schema, stateOf(env), env), preset, env);
    assert.deepEqual(plan.skipped, [], env.platform + ': every value fits');
    assert.deepEqual(darkPrecipOf(plan.next), expected, env.platform + ': the flat keys');
    assert.deepEqual(preset, kept, env.platform + ': the preset stays as it was saved');
    if (env === EMERY) {
      assert.deepEqual(graphsOf(plan.next), [expected, expected], 'graph 2 and the template graph');
      assert.deepEqual([plan.next.viewStyle1, plan.next.viewStyle2], ['2', 't1'], 'the screens show them');
    }
  });
});

test('Import of a text saved before 3.7.0 keeps the new dark Chance of rain colours, in every graph; a picked one stays', () => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  const read = look.fromText(schema, presets.toText(rainPreset('3.6.1', 'emery')), EMERY);
  assert.equal(read.error, '');
  assert.deepEqual(darkPrecipOf(read.preset.values), expected, 'the flat keys');
  // The graphs as Apply sets them: each value a graph holds at its default (the new built-ins) left out.
  assert.deepEqual(graphsOf(look.givenValues(schema, read.preset, EMERY)), [expected, expected],
    'graph 2 and the template graph');
  assert.deepEqual(graphsOf(read.preset.values), [PICKED, PICKED].map(darkPrecipOf), 'which hold just the pick');
  assert.equal(read.preset.version, '3.6.1', 'it still names the app that saved it');
  const basalt = look.fromText(schema, presets.toText(rainPreset('', 'basalt')), BASALT);
  assert.deepEqual(darkPrecipOf(basalt.preset.values), expected, 'a text that names no version: from before');
});

test('a preset saved by 3.7.0 keeps an old built-in it holds, through Apply and Import: there it is a pick', () => {
  const preset = rainPreset('3.7.0', 'emery');
  const expected = Object.assign({}, OLD_PRECIP, PICKED);
  const plan = look.applyPlan(schema, engine.serialize(schema, stateOf(EMERY), EMERY), preset, EMERY);
  const read = look.fromText(schema, presets.toText(preset), EMERY);
  [['Apply', plan.next], ['Import', read.preset.values]].forEach(([what, values]) => {
    assert.deepEqual(darkPrecipOf(values), expected, what + ': the flat keys');
    assert.deepEqual(graphsOf(values), [expected, expected], what + ': graph 2 and the template graph');
  });
});

// ── The graphs a preset holds ──────────────────────────────────────────────────
// The page stores every value of each graph (graph-styles.js GOVERNED), most at their default.
// A preset holds the graphs' item as the object it is, each graph with only its values off their
// default, as it holds every other setting: five such graphs hold a few dozen values, not every one,
// so a preset of them holds a fifth of what it did, and its text, Copy's, is the shorter.

let heavy = null;

/**
 * The heavy look on emery (test/helpers/heavy-look.js): five graphs beside the first, as the page
 * stores them, every value of each, a few picked; and a preset of it, as a preset holds it (lean) and
 * as presets held it before (asStored: the graphs' JSON text, every value of each). Made once: read
 * it, never change it.
 * @returns {{stored: Object, picks: Array<Object>, lean: Object, asStored: Object}} The settings as
 *   Save stores them, each graph's picks off their default (what lean holds of it), and the preset.
 */
function heavyLook() {
  if (!heavy) {
    const { stored } = heavySettings();
    const start = GS.valuesOf(stateOf(EMERY), 0);
    const picks = GRAPH_PICKS.map((pick) => Object.fromEntries(Object.entries(pick).filter(([k, v]) => v !== start[k])));
    const lean = look.makePreset(schema, stored, EMERY, 'Five graphs', '3.7.0');
    heavy = { stored, picks, lean,
      asStored: Object.assign({}, lean, { values: Object.assign({}, lean.values, { graphStyles: stored.graphStyles }) }) };
  }
  return heavy;
}

test('a preset holds each graph\'s values off their default, and Apply puts the graphs back as the page stored them', () => {
  const { stored, picks, lean: preset, asStored } = heavyLook();
  assert.equal(GS.parse(stored).styles.filter(Boolean).length, 5, 'premise: five graphs');
  assert.equal(Object.keys(GS.parse(stored).styles[1]).length, GS.GOVERNED.length, 'premise: every value of each');
  assert.deepEqual(preset.values.graphStyles.styles, [null].concat(picks), 'each graph holds its picks alone');
  assert.deepEqual(preset.values.graphStyles.names, GS.parse(stored).names);
  const json = (p) => JSON.stringify(p).length;
  assert.ok(json(preset) * 4 < json(asStored), json(preset) + ' characters of JSON, not ' + json(asStored));
  assert.ok(presets.toText(preset).length < presets.toText(asStored).length, 'its text the shorter');
  const plan = look.applyPlan(schema, engine.serialize(schema, stateOf(EMERY), EMERY), preset, EMERY);
  assert.deepEqual(plan.skipped, []);
  assert.equal(plan.next.graphStyles, stored.graphStyles, 'the graphs as stored, byte for byte');
  assert.equal(look.givenValues(schema, preset, EMERY).graphStyles, stored.graphStyles);
  // Its text, and Import of it, hold the same.
  assert.deepEqual(look.fromText(schema, presets.toText(preset), EMERY).preset.values, preset.values);
});

test('a preset from before holding the graphs as JSON, every value of each, imports and applies as it was', () => {
  // The text and the stored preset 3.6.1 made: the graphs' JSON text, every value of each.
  const { stored, picks, asStored: old } = heavyLook();
  const oldText = formatOne(old);
  const read = look.fromText(schema, oldText, EMERY);
  assert.equal(read.error, '');
  assert.deepEqual(read.preset.values.graphStyles.styles, [null].concat(picks), 'Import holds each graph\'s picks alone');
  const fresh = engine.serialize(schema, stateOf(EMERY), EMERY);
  [['the stored preset', presets.cleanList([old])[0]], ['its import', read.preset]].forEach(([what, preset]) => {
    const plan = look.applyPlan(schema, fresh, preset, EMERY);
    assert.deepEqual(plan.skipped, [], what);
    assert.equal(plan.next.graphStyles, stored.graphStyles, what + ': Apply sets the graphs as they were');
  });
});

test('a list stored before is held as presets are now: each graph\'s values off their default, on the preset\'s watch', () => {
  const { lean, asStored: old } = heavyLook();
  const other = { name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev', values: { theme: 'light' } };
  const list = presets.cleanList([old, other]);
  const held = look.holdList(schema, list, BASALT);
  assert.deepEqual(held, [lean, list[1]], 'each by its own watch\'s defaults, whichever watch the page is on');
  assert.notEqual(held[0], list[0], 'a copy');
  const json = (l) => JSON.stringify(l).length;
  assert.ok(json(held) * 3 < json(list), json(held) + ' characters of JSON, not ' + json(list));
  assert.ok(presets.packedSize(held) < presets.packedSize(list), 'of the room, the less');
  assert.equal(presets.toText(held[0]), presets.toText(lean), 'Copy gives the text New preset\'s would');
  assert.deepEqual(look.holdList(schema, held, EMERY), held, 'held stays held');
});

// ── A setting newer than the preset ────────────────────────────────────────────

test('a preset from before the temperature\'s colours applies whole and ends with them at their defaults, in every graph', () => {
  // The heavy look as 3.7.0 stored it: every value of each graph, but no word of the switch or the
  // colours. What a preset leaves out was at its default.
  const { asStored } = heavyLook();
  const older = Object.assign({}, asStored, { values: withoutTempColors(asStored.values) });
  assert.equal(Object.keys(JSON.parse(older.values.graphStyles).styles[1]).length,
    GS.GOVERNED.length - TEMP_COLOR_KEYS.length, 'premise: without their keys');
  /** @param {Object} S Settings. @returns {Array.<Array>} The switch and the colours as they store them, by graph. */
  const tempOf = (S) => [S].concat(GS.parse(S).styles.filter(Boolean)).map((s) => TEMP_COLOR_KEYS.map((k) => s[k]));
  const defaults = tempOf(engine.serialize(schema, stateOf(EMERY), EMERY))[0];
  assert.deepEqual([defaults[0], defaults.includes(undefined)], [true, false], 'premise: each has a default');
  // The page before the tap: the switch off and a colour picked, in graph 2 too.
  const S = stateOf(EMERY, { colorByTemp: false, gcTempColdLight: '#0055FF' });
  S.graphStyles = GS.withStyle(S, 1, GS.valuesOf(S, 0));
  const before = engine.serialize(schema, S, EMERY);
  assert.deepEqual(GS.parse(before).styles[1].colorByTemp, false, 'premise: off');
  // Applied as it is held, and as its text reads.
  const held = presets.cleanList([older])[0];
  [held, look.fromText(schema, presets.toText(held), EMERY).preset].forEach((preset) => {
    const plan = look.applyPlan(schema, before, preset, EMERY);
    assert.deepEqual(plan.skipped, [], 'every value fits');
    assert.deepEqual(tempOf(plan.next), new Array(6).fill(defaults));
  });
});

test('New preset knows before the tap whether the list has room for the look', () => {
  const { stored } = heavyLook();
  // Beside a list, as the page asks (saved-presets-page.js roomNow): the preset New preset would
  // save, beside what the list costs (saved-presets.js roomBeside).
  const roomBeside = (settings, list) => presets.roomBeside(list, presets.packedSize(list),
    look.makePreset(schema, settings, EMERY, presets.nextName(list), '3.7.0'));
  assert.equal(roomBeside(stored, []), '');
  // A list that leaves less room than the look packs to: one big preset of characters no packer
  // shortens, filling the rest.
  const big = listShortOf(presets.packList([look.makePreset(schema, stored, EMERY, 'Preset 2', '3.7.0')]).length);
  assert.equal(roomBeside(stored, big), 'room');
  assert.equal(roomBeside(stateOf(EMERY), big), '', 'a look that costs less fits');
  const full = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { full.push({ name: 'P' + i, values: {} }); }
  assert.equal(roomBeside(stored, full), 'full');
});
