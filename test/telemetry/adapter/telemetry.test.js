// test/telemetry/adapter/telemetry.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSettingsSnapshot } = require('../../../src/pkjs/telemetry/adapter/telemetry.js');

test('buildSettingsSnapshot includes forecast and radar display settings', () => {
  const snapshot = buildSettingsSnapshot({
    secondaryLine: 'wind',
    secondaryLineFill: true,
    windScale: 'high',
    thirdLine: 'gust',
    barSource: 'rain',
    rainBarColor: 'white',
    radarProvider: 'dwd',
    radarColor: 'multicolor',
    devStatsEnabled: true
  });

  assert.equal(snapshot.secondaryLine, 'wind');
  assert.equal(snapshot.secondaryLineFill, true);
  assert.equal(snapshot.windScale, 'high');
  assert.equal(snapshot.thirdLine, 'gust');
  assert.equal(snapshot.barSource, 'rain');
  assert.equal(snapshot.rainBarColor, 'white');
  assert.equal(snapshot.radarProvider, 'dwd');
  assert.equal(snapshot.radarColor, 'multicolor');
  assert.equal(snapshot.devStatsEnabled, true);
});

// pressureScale is windScale's sibling (graph scale for the pressure line, added
// alongside it); per this repo's rule a telemetry setting must be added in BOTH the
// watch-side snapshot here AND the Deno .strip() schema
// (supabase/functions/telemetry-ingest/handler.ts) or it's silently dropped end to end.
test('buildSettingsSnapshot reports each line style in effect: no stripe on feels, dew or pressure', () => {
  // Stripes are for intensity metrics only (line-style.js metricAllowsStripe); a stored
  // stripe on another metric reaches the watch as the line's non-stripe style, and the
  // report says what the watch draws, not what the blob holds.
  const snapshot = buildSettingsSnapshot({
    secondaryLine: 'pressure', thirdLine: 'feels', fourthLine: 'dew', fifthLine: 'cloud',
    secondaryLineStyle: 'stripeTop', thirdLineStyle: 'stripeBottom', fourthLineStyle: 'stripeTop',
    fifthLineStyle: 'stripeBottom'
  });
  assert.equal(snapshot.secondaryLineStyle, 'line');
  assert.equal(snapshot.thirdLineStyle, 'dots');
  assert.equal(snapshot.fourthLineStyle, 'x');
  assert.equal(snapshot.fifthLineStyle, 'stripeBottom', 'cloud keeps its stripe');
});

test('buildSettingsSnapshot includes pressureScale', () => {
  const snapshot = buildSettingsSnapshot({ pressureScale: 'low' });
  assert.equal(snapshot.pressureScale, 'low');
});

test('buildSettingsSnapshot coerces toggle settings to real booleans', () => {
  const snapshot = buildSettingsSnapshot({});

  assert.equal(snapshot.secondaryLineFill, false);
  assert.equal(snapshot.thirdLine, undefined);
  assert.equal(snapshot.devStatsEnabled, false);
});

test('snapshot includes healthMode', () => {
    assert.strictEqual(buildSettingsSnapshot({ healthMode: 'all' }).healthMode, 'all');
    assert.strictEqual(buildSettingsSnapshot({ healthMode: 'status' }).healthMode, 'status');
    assert.strictEqual(buildSettingsSnapshot({ healthMode: 'slot' }).healthMode, 'slot');
    assert.strictEqual(buildSettingsSnapshot({}).healthMode, 'off'); // defaults to off when unset
});

test('snapshot includes rainCountdownHorizon as an int', () => {
  assert.strictEqual(buildSettingsSnapshot({ rainCountdownHorizon: '60' }).rainCountdownHorizon, 60);
  assert.strictEqual(buildSettingsSnapshot({}).rainCountdownHorizon, undefined);
});

// What only aplite reads: its quiet-time and low-battery-only toggles (every other watch
// has On demand) and its Layout radio (every other watch keeps its screens as a custom
// layout). Elsewhere they are leftovers or a constant, so they report nothing there; an
// unknown watch answers like basalt, as it does for onDemand.
test('showQt, batteryLowOnly and layoutPreset are reported on aplite only', () => {
  const set = { showQt: true, batteryLowOnly: true, layoutPreset: 'fullCal' };
  const aplite = buildSettingsSnapshot(set, { platform: 'aplite' });
  assert.strictEqual(aplite.showQt, true);
  assert.strictEqual(aplite.batteryLowOnly, true);
  assert.strictEqual(aplite.layoutPreset, 'fullCal', 'the preset as stored');
  const off = buildSettingsSnapshot({ showQt: false }, { platform: 'aplite' });
  assert.strictEqual(off.showQt, false);
  assert.strictEqual(off.batteryLowOnly, false, 'an absent toggle reads off, its default');
  assert.strictEqual(off.layoutPreset, undefined, 'unseeded: absent');
  [{ platform: 'basalt' }, { platform: 'diorite' }, { platform: 'emery' }, undefined].forEach((watchInfo) => {
    const snap = buildSettingsSnapshot(set, watchInfo);
    ['showQt', 'batteryLowOnly', 'layoutPreset'].forEach((k) => {
      assert.strictEqual(snap[k], undefined, k + ' on ' + JSON.stringify(watchInfo));
      assert.ok(Object.prototype.hasOwnProperty.call(snap, k), k + ' must still be emitted as a key');
    });
    assert.strictEqual(typeof snap.onDemand, 'string', 'On demand says what this watch draws instead');
  });
});

test('snapshot includes viewResetMin as an int', () => {
  assert.strictEqual(buildSettingsSnapshot({ viewResetMin: '5' }).viewResetMin, 5);
  assert.strictEqual(buildSettingsSnapshot({}).viewResetMin, undefined);
});

test('snapshot includes theme as a string', () => {
  assert.strictEqual(buildSettingsSnapshot({ theme: 'light' }).theme, 'light');
  assert.strictEqual(buildSettingsSnapshot({}).theme, undefined);
});

test('snapshot includes aqiScale', () => {
  assert.equal(buildSettingsSnapshot({ aqiScale: 'us' }).aqiScale, 'us');
  assert.equal(buildSettingsSnapshot({ aqiScale: 'european' }).aqiScale, 'european');
});

// Lockstep: it is also in the Deno .strip() schema (telemetry-ingest/handler.ts).
test('snapshot includes the reading picks', () => {
  const picks = { weatherSourceUv: 'openmeteo', weatherSourceWind: 'dwd', weatherSourceDew: '' };
  assert.strictEqual(buildSettingsSnapshot(picks).weatherSources, 'wind:dwd,uv:openmeteo', 'in the readings\' order');
  assert.strictEqual(buildSettingsSnapshot({}).weatherSources, '');
  assert.strictEqual(buildSettingsSnapshot({}).weatherSourceMode, undefined, 'no Weather from mode any more');
});

// Lockstep: it is also in the Deno .strip() schema (telemetry-ingest/handler.ts).
test('snapshot includes Open-Meteo\'s weather model while it is the Provider', () => {
  const model = (S) => buildSettingsSnapshot(S).openMeteoModel;
  assert.strictEqual(model({ provider: 'openmeteo', openMeteoModel: 'chmi_aladin_seamless' }), 'chmi_aladin_seamless');
  assert.strictEqual(model({ provider: 'openmeteo' }), 'ecmwf_ifs025', 'the default');
  assert.strictEqual(model({ provider: 'openmeteo', openMeteoModel: 'retired_model' }), 'ecmwf_ifs025',
    'the model the fetch answers with');
  assert.strictEqual(model({ provider: 'dwd', openMeteoModel: 'chmi_aladin_seamless' }), undefined,
    'none with another Provider');
  assert.ok(Object.prototype.hasOwnProperty.call(buildSettingsSnapshot({}), 'openMeteoModel'), 'the key is always there');
});

test('snapshot includes aqiSource', () => {
  assert.strictEqual(buildSettingsSnapshot({ aqiSource: 'waqi' }).aqiSource, 'waqi');
  assert.strictEqual(buildSettingsSnapshot({ aqiSource: 'auto' }).aqiSource, 'auto');
  assert.strictEqual(buildSettingsSnapshot({}).aqiSource, undefined);
});

test('snapshot includes tempSlotDisplay as a string', () => {
  assert.strictEqual(buildSettingsSnapshot({ tempSlotDisplay: 'both' }).tempSlotDisplay, 'both');
  assert.strictEqual(buildSettingsSnapshot({}).tempSlotDisplay, undefined);
});

test('snapshot includes uvSlotDisplay as a string', () => {
  assert.strictEqual(buildSettingsSnapshot({ uvSlotDisplay: 'both' }).uvSlotDisplay, 'both');
  assert.strictEqual(buildSettingsSnapshot({}).uvSlotDisplay, undefined);
});

// The snapshot is an allowlist: what a user typed or saved never leaves the phone in it —
// a custom pair separator, or a place the Weather tab keeps (it reports only how many).
test('snapshot never carries free text or a saved place', () => {
  const snap = buildSettingsSnapshot({
    tempSlotSeparator: 'custom', tempSlotSeparatorCustom: 'Hi!', uvSlotSeparatorCustom: ' ~ ',
    savedLocation1: JSON.stringify({ name: 'Placeville', lat: 47.123, lon: 8.456, country: 'CH' })
  });
  ['tempSlotSeparatorCustom', 'uvSlotSeparatorCustom', 'savedLocation1']
    .forEach((k) => assert.ok(!(k in snap), k));
  const json = JSON.stringify(snap);
  ['Hi!', 'Placeville', '47.123', '8.456'].forEach((s) => assert.equal(json.indexOf(s), -1, s));
  assert.strictEqual(snap.weatherTabPlaces, 1);
});

// The date slot's two format picks, raw like tempSlotDisplay above — same lockstep
// rule (watch-side snapshot AND the Deno .strip() schema, or ingest drops them).
test('snapshot includes the two date-slot format picks as strings', () => {
  assert.strictEqual(
    buildSettingsSnapshot({ dateSlotMonthFormat: 'name' }).dateSlotMonthFormat, 'name');
  assert.strictEqual(
    buildSettingsSnapshot({ dateSlotFullFormat: 'textyear' }).dateSlotFullFormat, 'textyear');
  assert.strictEqual(buildSettingsSnapshot({}).dateSlotMonthFormat, undefined);
  assert.strictEqual(buildSettingsSnapshot({}).dateSlotFullFormat, undefined);
});

// The gust slot's direction toggle. Same lockstep rule as pressureScale above:
// watch-side snapshot AND the Deno .strip() schema, or ingest silently drops it.
test('snapshot includes the gust direction toggle as a real boolean', () => {
  assert.strictEqual(buildSettingsSnapshot({ gustSlotDirection: true }).gustSlotDirection, true);
  assert.strictEqual(buildSettingsSnapshot({}).gustSlotDirection, false);
});

// The three reported "Show unit" toggles (wind, gusts, temperature), same lockstep rule
// again.
const UNIT_FIELDS = ['windSlotUnit', 'gustSlotUnit', 'tempSlotUnit'];

test('snapshot includes the wind, gust and temperature Show unit toggles as real booleans', () => {
  UNIT_FIELDS.forEach((key) => {
    assert.strictEqual(buildSettingsSnapshot({ [key]: true })[key], true, key + ' reports on');
    assert.strictEqual(buildSettingsSnapshot({ [key]: false })[key], false, key + ' reports off');
  });
});

// Drift guard for an absent key: the snapshot reads it as the bake does (slot-text.js
// unitEnabled, over the catalog's UNIT_TOGGLES table, which the settings schema's rows
// also default from), so flipping a default can never leave telemetry reporting the old
// one, and a column cannot lie about a default. seedDefaults backfills the keys at boot,
// so this is belt and braces.
test('an absent Show unit key reports what it renders, not false', () => {
  const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
  const snap = buildSettingsSnapshot({});
  UNIT_FIELDS.forEach((key) => {
    assert.ok(catalog.UNIT_TOGGLES.some((t) => t.key === key), key + ' is a catalog toggle');
    // The bake's own reading of an absent key: the legacy look where a default changed
    // after the key shipped (wind and gusts), else the schema default.
    assert.strictEqual(snap[key], catalog.unitToggleAbsent(key), key + ' must report what the slot renders');
  });
});

test('snapshot includes windUnits and distanceUnits', () => {
  assert.equal(buildSettingsSnapshot({ windUnits: 'mph' }).windUnits, 'mph');
  assert.equal(buildSettingsSnapshot({ distanceUnits: 'imperial' }).distanceUnits, 'imperial');
});

// The Units tab's feels-like formula, raw like tempSlotDisplay (absent = the default).
// Lockstep: it is also in the Deno .strip() schema (telemetry-ingest/handler.ts).
test('snapshot includes feelsFormula raw', () => {
  assert.equal(buildSettingsSnapshot({ feelsFormula: 'steadman' }).feelsFormula, 'steadman');
  assert.equal(buildSettingsSnapshot({}).feelsFormula, undefined);
});

test('snapshot carries the twelve status slot selections', () => {
  const snap = buildSettingsSnapshot({
    statusForecastLeft: 'temp', statusForecastMid: 'city', statusForecastRight: 'sun',
    statusRadarLeft: 'temp', statusRadarMid: 'city', statusRadarRight: 'sun',
    statusTopLeft: 'empty', statusTopMid: 'date', statusTopRight: 'uv',
    statusHealthLeft: 'steps', statusHealthMid: 'sleep', statusHealthRight: 'hr'
  });
  assert.equal(snap.statusForecastLeft, 'temp');
  assert.equal(snap.statusForecastMid, 'city');
  assert.equal(snap.statusRadarMid, 'city');
  assert.equal(snap.statusTopMid, 'date');
  assert.equal(snap.statusTopRight, 'uv');
  assert.equal(snap.statusHealthRight, 'hr');
});

// On demand: where each item is ticked, 40 letters read like the bake reads the sides, the later
// items apart (on-demand.js telemetryCode and telemetryMoreCode, pinned in
// test/status-bars/domain/on-demand.test.js); the Battery item's
// warn level as stored and its look.
test('snapshot reports onDemand, batteryLowLevel and batteryLowDisplay', () => {
  const fresh = buildSettingsSnapshot({});
  assert.equal(fresh.onDemand, 'RLLLLRRR-R' + '-'.repeat(30),
    'untouched: the default ticks, all on the Watch Status Bar');
  assert.strictEqual(fresh.onDemandMore, undefined, 'no later item ticked');
  assert.ok(Object.prototype.hasOwnProperty.call(fresh, 'onDemandMore'), 'still emitted as a key');
  assert.equal(fresh.batteryLowLevel, undefined, 'unseeded: absent, read as the default');
  assert.equal(fresh.batteryLowDisplay, undefined);

  const moved = buildSettingsSnapshot({ statusTopOnDemandRightItems: '',
    statusForecastOnDemandLeftItems: 'uv', statusRadarOnDemandRightItems: 'aqi', radarMode: 'off' });
  assert.equal(moved.onDemand.slice(0, 10), '-LLLL-----', 'nothing ticked on the right');
  assert.equal(moved.onDemand.slice(10, 20), '------L---', 'the forecast bar\'s ten letters');
  assert.equal(moved.onDemand.slice(20, 30), '-------r--', 'a bar the radar mode removes reports lower case');
  assert.equal(moved.onDemand, require('../../../src/pkjs/status-bars/domain/on-demand.js').telemetryCode(
    { statusTopOnDemandRightItems: '', statusForecastOnDemandLeftItems: 'uv',
      statusRadarOnDemandRightItems: 'aqi', radarMode: 'off' }, require('../../../src/pkjs/config-ui/index').computeEnv()),
  'the shared reading, nothing of its own');

  assert.equal(buildSettingsSnapshot({}, { platform: 'aplite' }).onDemand, undefined,
    'a known aplite has no On demand: absent');

  // The level as STORED, not the 10 % step a non-emery watch rounds it to.
  const battery = buildSettingsSnapshot({ batteryLowLevel: '15', batteryLowDisplay: 'value' },
    { platform: 'basalt' });
  assert.strictEqual(battery.batteryLowLevel, 15);
  assert.equal(battery.batteryLowDisplay, 'value');
});

// The Rain alert dialog's "Replaces the slot": read like the thresholds blob packs it
// (status-thresholds.js rainAlert), absent where onDemand is. 3.2.0's alertsReplaceSlot
// is no longer sent.
test('snapshot reports rainReplacesSlot where On demand exists', () => {
  assert.strictEqual(buildSettingsSnapshot({}).rainReplacesSlot, true, 'absent: on');
  assert.strictEqual(buildSettingsSnapshot({ rainAlertReplacesSlot: false }).rainReplacesSlot, false);
  assert.strictEqual(buildSettingsSnapshot({ rainAlertReplacesSlot: 'soon' }).rainReplacesSlot, true,
    'only a stored false is off, as the blob packs it');
  const aplite = buildSettingsSnapshot({ rainAlertReplacesSlot: false }, { platform: 'aplite' });
  assert.strictEqual(aplite.rainReplacesSlot, undefined, 'a known aplite has no On demand');
  assert.ok(Object.prototype.hasOwnProperty.call(aplite, 'rainReplacesSlot'), 'still emitted as a key');
  assert.ok(!Object.prototype.hasOwnProperty.call(buildSettingsSnapshot({ alertsReplaceSlot: 'now' }),
    'alertsReplaceSlot'), 'the 3.2.0 field is gone');
});

// The watch battery's Look and what its text shows, read as the bake reads them
// (slot-text.js batteryLook, battery-days.js display), absent on aplite. Lockstep: they are
// also in the Deno .strip() schema (telemetry-ingest/handler.ts). The phone battery's Look
// is each slot's own and is not reported; 3.3.0's batteryPctSlotShow never shipped.
test('snapshot reports the watch battery\'s Look and what its text shows', () => {
  const fresh = buildSettingsSnapshot({}, { platform: 'basalt' });
  assert.equal(fresh.batterySlotLook, 'icon', 'absent: the drawn battery');
  assert.equal(fresh.batterySlotDisplay, 'percent');
  const set = buildSettingsSnapshot({ batterySlotLook: 'text', batterySlotDisplay: 'both' }, { platform: 'basalt' });
  assert.deepEqual([set.batterySlotLook, set.batterySlotDisplay], ['text', 'both']);
  assert.equal(buildSettingsSnapshot({ batterySlotLook: 'both' }, { platform: 'basalt' }).batterySlotLook, 'both',
    'the Icon + text look');
  assert.equal(buildSettingsSnapshot({ batterySlotDisplay: 'days' }, { platform: 'basalt' }).batterySlotDisplay, 'days');
  const junk = buildSettingsSnapshot({ batterySlotLook: 7, batterySlotDisplay: 'weeks' }, { platform: 'basalt' });
  assert.deepEqual([junk.batterySlotLook, junk.batterySlotDisplay], ['icon', 'percent'],
    'anything unknown reads as the default, as the bake reads it');
  const aplite = buildSettingsSnapshot({ batterySlotLook: 'text', batterySlotDisplay: 'both' }, { platform: 'aplite' });
  ['batterySlotLook', 'batterySlotDisplay'].forEach((key) => {
    assert.strictEqual(aplite[key], undefined, key + ': aplite draws its one battery slot its own way');
  });
  ['batteryPctSlotShow', 'phoneBatterySlotLook'].forEach((key) => {
    assert.ok(!Object.prototype.hasOwnProperty.call(set, key), key + ' is not sent');
  });
  // The server keeps what the phone sends: each field is in the function's schema.
  const handler = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..',
    'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  ['batterySlotLook', 'batterySlotDisplay'].forEach((key) => {
    assert.ok(handler.indexOf('    ' + key + ': z.string().optional(),') !== -1, key + ' is in handler.ts');
  });
  assert.equal(handler.indexOf('batteryPctSlotShow'), -1);
});

// The Moon phase slot's Look, Shows and Name (slot-text.js moonLook, moonShows, moonName) while a
// bar the watch is sent shows the slot, and the On demand Moon phase item's Show, Days and
// Tomorrow's mark (on-demand.js moonItem) while a bar shows the item, read as the bake reads them.
// Absent on aplite, which has neither. Lockstep with the Deno .strip() schema.
// The Shows the Sunrise/sunset slots take (slot-text.js sunShows), each once in the row's order,
// while a bar the watch is sent shows such a slot; absent on aplite, which has no Shows.
test('snapshot reports the Shows the Sunrise/sunset slots the watch is sent take', () => {
  // The Forecast bar's right slot holds Sunrise/sunset by default: NONE takes it out.
  const NONE = { statusForecastRight: 'wind' };
  const at = (settings, platform) => buildSettingsSnapshot(Object.assign({}, NONE, settings),
    { platform: platform || 'basalt' }).sunSlotShows;
  assert.equal(buildSettingsSnapshot({}, { platform: 'basalt' }).sunSlotShows, 'sun', 'the default layout\'s');
  assert.strictEqual(at({}), undefined, 'no Sunrise/sunset slot on a bar the watch is sent');
  assert.equal(at({ statusTopLeft: 'sun' }), 'sun', 'the default');
  assert.equal(at({ statusTopLeft: 'sun', statusTopLeftSunShows: 'both', statusTopRight: 'sun',
    statusTopRightSunShows: 'twilight', statusTopMid: 'sun', statusTopMidSunShows: 'both' }), 'twilight,both',
  'each once, in the row\'s order');
  assert.equal(at({ statusTopLeft: 'sun', statusTopLeftSunShows: 'dusk' }), 'sun', 'junk reads as the default');
  assert.strictEqual(at({ statusTopLeft: 'wind', statusTopLeftSunShows: 'both' }), undefined,
    'a Shows left behind by a slot that holds something else');
  assert.strictEqual(at({ statusHealthLeft: 'sun', statusHealthLeftSunShows: 'both' }), undefined,
    'a bar no screen shows');
  const aplite = buildSettingsSnapshot({ statusTopLeft: 'sun', statusTopLeftSunShows: 'both' }, { platform: 'aplite' });
  assert.strictEqual(aplite.sunSlotShows, undefined, 'aplite has no Shows');
  assert.ok(Object.prototype.hasOwnProperty.call(aplite, 'sunSlotShows'), 'still emitted as a key');
});

test('snapshot reports the Moon phase slot\'s and the Moon phase item\'s settings while the watch shows them', () => {
  const SLOT = ['moonSlotLook', 'moonSlotShows', 'moonSlotName'];
  const ITEM = ['moonItemShow', 'moonItemDays', 'moonItemNextDayMark'];
  const pick = (snap, keys) => keys.map((key) => snap[key]);
  // The Watch bar, which every watch is sent, with the slot on its right and the item on its right edge.
  const SHOWN = { statusTopRight: 'moon', statusTopOnDemandRightItems: 'moon' };
  const unused = buildSettingsSnapshot({ moonSlotLook: 'text', moonItemShow: 'always' }, { platform: 'basalt' });
  SLOT.concat(ITEM).forEach((key) => {
    assert.strictEqual(unused[key], undefined, key + ': neither shows, so neither reports');
    assert.ok(Object.prototype.hasOwnProperty.call(unused, key), key + ' is still emitted as a key');
  });
  assert.strictEqual(unused.onDemandMore, undefined, 'the item is on no bar: no code for the later items');
  const fresh = buildSettingsSnapshot(SHOWN, { platform: 'basalt' });
  assert.equal(fresh.onDemandMore, 'R---', 'the item on the Watch bar\'s right edge');
  assert.equal(fresh.onDemand.length, 40, 'the onDemand code keeps the length the dashboard reads');
  assert.deepEqual(pick(fresh, SLOT), ['both', 'phase', 'short'], 'the defaults');
  assert.deepEqual(pick(fresh, ITEM), ['full', 'today', 'raquo'], 'the defaults');
  assert.equal(fresh.statusTopRight, 'moon', 'the status slots\' field names the slot');
  const set = buildSettingsSnapshot(Object.assign({ moonSlotLook: 'text', moonSlotShows: 'full', moonSlotName: 'full',
    moonItemShow: 'always', moonItemDays: 'tomorrow', moonItemNextDayMark: 'star' }, SHOWN), { platform: 'emery' });
  assert.deepEqual(pick(set, SLOT), ['text', 'full', 'full']);
  assert.deepEqual(pick(set, ITEM), ['always', 'tomorrow', 'star']);
  const junk = buildSettingsSnapshot(Object.assign({ moonSlotLook: 'big', moonSlotShows: 3, moonSlotName: 'long',
    moonItemShow: 'blue', moonItemDays: 'week', moonItemNextDayMark: '!' }, SHOWN), { platform: 'basalt' });
  assert.deepEqual(pick(junk, SLOT.concat(ITEM)), ['both', 'phase', 'short', 'full', 'today', 'raquo'],
    'anything unknown reads as the default, as the bake reads it');
  // A bar no screen shows sends no line: its slot does not count, and neither does the item there.
  assert.deepEqual(pick(buildSettingsSnapshot({ statusHealthLeft: 'moon' }, { platform: 'basalt' }), SLOT),
    [undefined, undefined, undefined], 'a bar no screen shows');
  assert.deepEqual(pick(buildSettingsSnapshot({ statusHealthOnDemandLeftItems: 'moon' }, { platform: 'basalt' }), ITEM),
    [undefined, undefined, undefined], 'the item on a bar no screen shows');
  // A screen without the Forecast bar (on-demand.js barExists counts that bar whatever the screens
  // show): the item there reports nothing, and on the Radar bar the same screen shows, it reports.
  const NO_FORECAST = { layoutPreset: 'custom', viewCount: '1', viewTop0: 'none', viewBody0: 'forecast',
    viewUpper0: 'radar', viewLower0: 'health' };
  assert.deepEqual(pick(buildSettingsSnapshot(Object.assign({ statusForecastOnDemandRightItems: 'moon' }, NO_FORECAST),
    { platform: 'basalt' }), ITEM), [undefined, undefined, undefined], 'the item on a Forecast bar no screen shows');
  assert.deepEqual(pick(buildSettingsSnapshot(Object.assign({ statusRadarOnDemandRightItems: 'moon' }, NO_FORECAST),
    { platform: 'basalt' }), ITEM), ['full', 'today', 'raquo'], 'the item on the Radar bar that screen shows');
  const aplite = buildSettingsSnapshot(Object.assign({ moonSlotLook: 'text', moonItemShow: 'always' }, SHOWN),
    { platform: 'aplite' });
  SLOT.concat(ITEM).forEach((key) => {
    assert.strictEqual(aplite[key], undefined, key + ': aplite has no Moon phase');
    assert.ok(Object.prototype.hasOwnProperty.call(aplite, key), key + ' is still emitted as a key');
  });
  // The server keeps what the phone sends: each field is in the function's schema.
  const handler = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..',
    'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  SLOT.concat(ITEM).forEach((key) => {
    assert.ok(handler.indexOf('    ' + key + ': z.string().optional(),') !== -1, key + ' is in handler.ts');
  });
});

// The Plugin value slots: whether one shows a value, how many do, their Looks and the icons they
// draw (status-lines.js wantedPluginValues, plugin-values.js lookOf and iconName). The plugin and
// its value never leave the phone. Absent on aplite. Lockstep with the Deno .strip() schema.
const MUNINN = 'd008a08a-6e34-4cc4-98dc-bae02ce5e087';
const { pluginValueSlot } = require('../../helpers/status-slots.js');
/**
 * @param {string} slot A slot's settings key. @param {string} [icon] Its Icon row's choice, which
 *   it draws in the Look Icon + text; none: the Text look a slot starts on.
 * @param {string} [look] Its Look row's choice, over the one the icon gives it.
 * @returns {Object} The settings that put the Plugin value in the slot, with Muninn's days left.
 */
function pluginSlot(slot, icon, look) {
  const drawn = icon ? { look: 'both', icon } : {};
  return pluginValueSlot(slot, Object.assign({ plugin: MUNINN, id: 'muninn/stats/daysRemaining' }, drawn,
    look ? { look } : {}));
}

test('snapshot reports how many Plugin value slots show a value, their Looks and icons, never which value', () => {
  const report = (settings, platform) => {
    const snap = buildSettingsSnapshot(settings, { platform: platform || 'basalt' });
    return [snap.pluginValue, snap.pluginValueSlots, snap.pluginValueLooks, snap.pluginValueIcons];
  };
  const shown = Object.assign(pluginSlot('statusTopRight', 'wifi'), pluginSlot('statusTopLeft'),
    { statusTopMid: 'pluginValue' });
  assert.deepEqual(report(shown), [true, 2, 'both,text', 'wifi'], 'the slot without a source is not counted');
  assert.deepEqual(report(Object.assign(pluginSlot('statusTopRight', 'wifi'), pluginSlot('statusTopLeft', 'wifi', 'icon'))),
    [true, 2, 'both,icon', 'wifi'], 'an icon once, in each Look with one');
  assert.deepEqual(report(Object.assign(pluginSlot('statusTopRight', 'wifi', 'text'), pluginSlot('statusTopLeft'))),
    [true, 2, 'text', ''], 'the Text look draws no icon: the one kept for another Look is not counted');
  const NONE = [false, undefined, undefined, undefined];
  assert.deepEqual(report({ statusTopRight: 'pluginValue' }), NONE, 'no source picked: pluginValue alone says so');
  const unheld = pluginSlot('statusTopRight');
  delete unheld.statusTopRight;
  assert.deepEqual(report(unheld), NONE, 'no slot holds it');
  assert.deepEqual(report(pluginSlot('statusHealthLeft')), NONE, 'a bar no screen shows');
  assert.deepEqual(report(shown, 'aplite'), [undefined, undefined, undefined, undefined], 'aplite has no such slot');
  assert.deepEqual(report(Object.assign({}, shown, { statusTopMid: 'stock' })), [true, 2, 'both,text', 'wifi'],
    'an app slot is not counted: its slot\'s item says it is used');
  assert.deepEqual(report({ statusTopMid: 'stock' }), NONE, 'nor alone');
  const sent = JSON.stringify(buildSettingsSnapshot(shown, { platform: 'basalt' }));
  ['d008a08a', 'muninn', 'daysRemaining'].forEach((part) => assert.equal(sent.indexOf(part), -1, part + ' stays on the phone'));
  const handler = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..',
    'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  ['    pluginValue: z.boolean().optional(),', '    pluginValueSlots: z.number().int().min(0).max(21).optional(),',
    '    pluginValueLooks: z.string().optional(),', '    pluginValueIcons: z.string().optional(),',
    '    pluginValueLabel: z.boolean().optional(),'].forEach((line) => {
    assert.ok(handler.indexOf(line) !== -1, line.trim() + ' is in handler.ts');
  });
});

test('snapshot reports whether a Plugin value slot prints words of the user\'s, never the words', () => {
  const label = (settings) => buildSettingsSnapshot(settings, { platform: 'basalt' }).pluginValueLabel;
  const lamp = (more) => pluginValueSlot('statusTopRight', Object.assign({ plugin: MUNINN, id: 'muninn/stats/daysRemaining',
    look: 'both', icon: 'switch', text: 'Grandma\'s lamp {1}' }, more));
  assert.equal(label(lamp()), true);
  assert.equal(label(lamp({ look: 'text' })), true, 'the Text look prints them too');
  assert.equal(label(lamp({ look: 'icon' })), false, 'words the Look does not print');
  assert.equal(label(lamp({ text: '{1}' })), false, 'the value alone');
  assert.equal(label(lamp({ text: ' {1} ' })), false, 'blanks are no words');
  assert.equal(label(lamp({ plugin: '' })), undefined, 'no source picked: no slot shows one');
  assert.equal(buildSettingsSnapshot(lamp(), { platform: 'aplite' }).pluginValueLabel, undefined, 'aplite');
  assert.equal(JSON.stringify(buildSettingsSnapshot(lamp(), { platform: 'basalt' })).indexOf('Grandma'), -1,
    'nothing typed leaves the phone');
});

// Each slot's Look and icon (plugin-values.js lookOf, iconName): this app's own choices, the
// defaults for one it does not know, so nothing typed ever leaves the phone.
test('snapshot reports the Plugin value slots\' Looks and icons by their choice, the defaults for others', () => {
  const pv = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
  const snap = (icon, look) => buildSettingsSnapshot(pluginSlot('statusTopRight', icon, look), { platform: 'emery' });
  Object.keys(pv.ICON_FORMS).forEach((name) => assert.strictEqual(snap(name).pluginValueIcons, name));
  pv.LOOKS.forEach((look) => assert.strictEqual(snap('plug', look).pluginValueLooks, look));
  assert.deepEqual([snap('Grandma\'s lamp').pluginValueIcons, snap('plug', 'Grandma\'s lamp').pluginValueLooks],
    ['switch', 'text'], 'never a text of the user\'s');
  assert.strictEqual(HEAVIEST_ICONS.length, HEAVIEST_PLUGIN_SLOTS.length - 1,
    'the heaviest header draws an icon in each of its slots but the one in the Text look');
});

// The values those slots read (plugin-value-slots.js valuesOf): how many, from how many plugins
// (the user's complications from one, the Complications entry, as its Updates row counts them)
// and the formats they keep but Auto, each once, in value-format.js FORMATS' order. Counts and the
// app's own codes only: no uuid, path, entry or name the values setting keeps leaves the phone.
test('snapshot reports how many values the Plugin value slots read, from how many plugins, and their formats', () => {
  const TIDE = '4b0c8f8e-1d1a-4c55-9a43-0c8f0e2b7d10';
  const slot = (key, values) => ({ [key]: 'pluginValue', [pluginValueKeys(key).values]: values.join('~') });
  const report = (settings, platform) => {
    const snap = buildSettingsSnapshot(settings, { platform: platform || 'basalt' });
    return [snap.pluginValueValues, snap.pluginValuePlugins, snap.pluginValueFormats];
  };
  const read = Object.assign(
    slot('statusTopLeft', [TIDE + '!tide/next/time!1!until', TIDE + '!tide/next/height!=h1=High%20tide!bare!1!Tide/Height',
      'c0!!!hm']),
    slot('statusTopRight', [MUNINN + '!muninn/stats/daysRemaining!1!short', 'not a value', 'c1']),
    slot('statusHealthLeft', [MUNINN + '!muninn/stats/daysRemaining!1!dhm']));
  assert.deepEqual(report(read), [5, 3, 'bare,short,hm,until'],
    'Tide\'s two, Muninn\'s and two complications; none that is not well-formed, none of a bar no screen shows');
  assert.deepEqual(report(slot('statusTopRight', [MUNINN + '!muninn/stats/daysRemaining!1', 'c0!!!d',
    TIDE + '!tide/next/day!2!d'])), [3, 3, 'd'], 'Auto is no format; a time\'s and a day\'s d are one code');
  assert.deepEqual(report({ statusTopRight: 'pluginValue' }), [undefined, undefined, undefined],
    'a slot with no value: no slot shows one');
  assert.deepEqual(report(read, 'aplite'), [undefined, undefined, undefined], 'aplite has no such slot');
  const sent = JSON.stringify(buildSettingsSnapshot(read, { platform: 'basalt' }));
  ['4b0c8f8e', 'd008a08a', 'tide/', 'Tide', 'High', 'Height', 'muninn', 'daysRemaining', 'c0', 'c1'].forEach((part) => {
    assert.equal(sent.indexOf(part), -1, part + ' stays on the phone');
  });
  const handler = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..',
    'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  ['    pluginValueValues: z.number().int().min(0).max(84).optional(),',
    '    pluginValuePlugins: z.number().int().min(0).max(84).optional(),',
    '    pluginValueFormats: z.string().optional(),'].forEach((line) => {
    assert.ok(handler.indexOf(line) !== -1, line.trim() + ' is in handler.ts');
  });
});

// The countdown alerts the watch is sent (countdown-settings.js wanted: on, with a slot ticked),
// on a watch that shows them (platform.js isCountdownPlatform: emery for now): how many, whether
// the Calendar countdown is one, and the Looks, Show seconds and Check when they take. Counts and
// the app's own codes: no other kind, plugin, value or word of a text card leaves the phone.
// Lockstep with the Deno .strip() schema.
const countdownSettings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const countdownPlugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const { countdown } = require('../../helpers/countdown-fixtures.js');
const COUNTDOWN_FIELDS = ['countdowns', 'countdownCalendar', 'countdownLooks', 'countdownSeconds', 'countdownChecks'];
/**
 * @param {Object<string, Object>} kept The countdowns kept, by their kinds' ids: each the fields
 *   that change it (countdown-settings.js Countdown), and `look`, its text card's Look row.
 * @returns {Object} The settings that keep them so, as the settings page stores them.
 */
function countdownsKept(kept) {
  const settings = { [countdownSettings.LIST_KEY]: countdownSettings.formatList(Object.keys(kept)) };
  Object.keys(kept).forEach((id) => {
    const { look, ...fields } = kept[id];
    const key = countdownSettings.keyOf(id);
    settings[key] = countdownSettings.formatFields(countdown(id, fields));
    if (look) { settings[pluginValueKeys(key).look] = look; }
  });
  return settings;
}

test('snapshot reports the countdowns the watch is sent, the Calendar among them, their Looks, seconds and checks', () => {
  const report = (settings, watchInfo) => {
    const snap = buildSettingsSnapshot(settings, watchInfo || { platform: 'emery' });
    return COUNTDOWN_FIELDS.map((key) => snap[key]);
  };
  assert.deepEqual(report({}), [1, true, 'both', 'lastMinute', ''], 'the Calendar alone, which a new install starts with');
  const kept = countdownsKept({ timer: { seconds: 'never' }, calendar: { look: 'icon' }, flights: { look: 'text' },
    swissTrains: {}, tide: { off: true, seconds: 'always' }, ukGrid: { showIn: [], seconds: 'always' } });
  assert.deepEqual(report(kept), [4, true, 'both,text,icon', 'lastMinute', 'auto,schedule'],
    'none disabled or with no slot ticked; Never counts in no seconds');
  assert.deepEqual(report(countdownsKept({ calendar: { off: true }, flights: { seconds: 'always' } })),
    [1, false, 'both', 'always', 'auto'], 'the Calendar disabled');
  assert.deepEqual(report(countdownsKept({ timer: { check: 'always' }, pomodoro: {}, calendar: {} })),
    [3, true, 'both', 'lastMinute', ''], 'the timers check by themselves and the Pebble app pushes the Calendar');
  assert.deepEqual(report(countdownsKept({})), [0, undefined, undefined, undefined, undefined],
    'none kept: the count alone says so');
  [{ platform: 'aplite' }, { platform: 'basalt' }, { platform: 'chalk' }, { platform: 'diorite' },
    { platform: 'flint' }, {}].forEach((watchInfo) => {
    assert.deepEqual(report(kept, watchInfo), COUNTDOWN_FIELDS.map(() => undefined),
      (watchInfo.platform || 'an unknown watch') + ' shows no countdowns');
  });
  const all = {};
  countdownPlugins.KINDS.forEach((kind) => { all[kind.id] = {}; });
  const sent = JSON.stringify(buildSettingsSnapshot(Object.assign(countdownsKept(all),
    { [pluginValueKeys(countdownSettings.keyOf('flights')).text]: 'Grandma\'s flight {1}' }), { platform: 'emery' }));
  countdownPlugins.KINDS.forEach((kind) => {
    [kind.plugin, kind.id, kind.name].filter((part) => COUNTDOWN_FIELDS.join().indexOf(part) === -1).forEach((part) => {
      assert.equal(sent.indexOf(part), -1, part + ' stays on the phone');
    });
  });
  assert.equal(sent.indexOf('Grandma'), -1, 'nothing typed leaves the phone');
  const fields = ingestSettingsSchema().fields;
  // handler.ts takes a count of up to 12, the kinds with Calendar Enhanced, which is out until a
  // later release: every count a build sends passes, and its return needs no deploy of the ingest.
  const most = /^z\.number\(\)\.int\(\)\.min\(0\)\.max\((\d+)\)\.optional\(\)$/.exec(fields.countdowns);
  assert.ok(most && Number(most[1]) >= countdownPlugins.KINDS.length, 'in handler.ts, a count of every kind at once');
  assert.deepEqual(COUNTDOWN_FIELDS.slice(1).map((key) => fields[key]), ['z.boolean().optional()',
    'z.string().optional()', 'z.string().optional()', 'z.string().optional()'], 'in handler.ts');
});

// After a flick (docs/adr/0012-big-alerts-answer-a-flick.md), on the one watch whose big alerts
// answer a flick (emery): the rain alert's while a bar the watch is sent shows it in its Text look,
// and the countdowns' while one of those the watch is sent is a big alert, each choice once.
test('snapshot reports After a flick of the big alerts the watch is sent, on emery alone', () => {
  const EMERY_WATCH = { platform: 'emery' };
  const rain = (settings, watchInfo) => buildSettingsSnapshot(settings, watchInfo || EMERY_WATCH).rainAlertFlick;
  assert.equal(rain({}), 'keep', 'the rain alert sits on the Watch bar, in its Text look, from the start');
  assert.equal(rain({ rainAlertFlick: 'icon' }), 'icon');
  assert.equal(rain({ rainAlertFlick: 'shrink' }), 'keep', 'read as the Clay message packs it');
  assert.equal(rain({ rainAlertFlick: 'icon', rainAlertDisplay: 'minutes' }), undefined, 'no big alert');
  assert.equal(rain({ rainAlertFlick: 'icon', statusTopOnDemandLeftItems: 'bt,qt,snooze' }), undefined,
    'on no bar');
  ['aplite', 'basalt', 'diorite', 'flint'].forEach((platform) => {
    assert.equal(rain({ rainAlertFlick: 'icon' }, { platform }), undefined, platform);
  });
  const flicks = (settings, watchInfo) => buildSettingsSnapshot(settings, watchInfo || EMERY_WATCH).countdownFlicks;
  assert.equal(flicks({}), 'keep', 'the Calendar, which a new install starts with');
  assert.equal(flicks(countdownsKept({ calendar: { flick: 'icon' }, flights: {}, timer: {} })), 'keep,icon');
  assert.equal(flicks(countdownsKept({ calendar: { flick: 'icon' }, timer: {} })), 'icon');
  assert.equal(flicks(countdownsKept({ timer: {}, tide: {} })), undefined, 'none is a big alert');
  assert.equal(flicks(countdownsKept({ calendar: { look: 'icon', flick: 'icon' } })), undefined,
    'a card of its icon alone is none');
  assert.equal(flicks(countdownsKept({ calendar: { look: 'text', flick: 'icon' } })), 'keep',
    'as the watch gets it: a card of text alone has no icon to shrink to');
  assert.equal(flicks(countdownsKept({ inpostor: { flick: 'icon' } })), undefined,
    'Inpostor\'s first card, Parcel and the time left, names nothing');
  assert.equal(flicks(countdownsKept({ calendar: { flick: 'icon', off: true } })), undefined, 'none sent');
  assert.equal(flicks(countdownsKept({ calendar: { flick: 'icon' } }), { platform: 'basalt' }), undefined);
  const fields = ingestSettingsSchema().fields;
  assert.deepEqual([fields.rainAlertFlick, fields.countdownFlicks], ['z.string().optional()', 'z.string().optional()'],
    'in handler.ts');
});

// Double flick to dismiss (the ADR's amendment of 2026-12-06) reports in a field of its own, as
// Double flick to switch does: false while it is off and the watch is sent a big alert, the one
// time it changes something, and absent otherwise. The After a flick fields keep their choices alone.
test('snapshot reports Double flick to dismiss off in a field of its own while a big alert is sent', () => {
  const EMERY_WATCH = { platform: 'emery' };
  const OFF = { alertFlickDismiss: false };
  const snap = (settings, watchInfo) => buildSettingsSnapshot(settings, watchInfo || EMERY_WATCH);
  const report = (s) => [s.rainAlertFlick, s.countdownFlicks, s.alertFlickDismiss];
  assert.deepEqual(report(snap(OFF)), ['keep', 'keep', false],
    'the rain alert and the Calendar, which a new install starts with, and the switch off');
  assert.deepEqual(report(snap(Object.assign({ rainAlertFlick: 'icon' },
    countdownsKept({ calendar: { flick: 'icon' }, flights: {} }), OFF))), ['icon', 'keep,icon', false],
  'the After a flick fields keep their choices alone');
  assert.deepEqual(report(snap(Object.assign(countdownsKept({ timer: {} }), OFF))), ['keep', undefined, false],
    'the rain alert the one big alert');
  assert.deepEqual(report(snap(Object.assign({ rainAlertDisplay: 'minutes' }, OFF))), [undefined, 'keep', false],
    'a countdown the one big alert');
  [true, 'false', 0, null, undefined].forEach((v) => {
    assert.deepEqual(report(snap({ alertFlickDismiss: v })), ['keep', 'keep', undefined], 'on: ' + String(v));
  });
  // No big alert sent: nothing it changes.
  const none = snap(Object.assign({ rainAlertDisplay: 'minutes' }, countdownsKept({ timer: {} }), OFF));
  assert.deepEqual(report(none), [undefined, undefined, undefined]);
  ['aplite', 'basalt', 'diorite', 'flint'].forEach((platform) => {
    assert.deepEqual(report(snap(OFF, { platform })), [undefined, undefined, undefined], platform);
  });
  assert.equal(ingestSettingsSchema().fields.alertFlickDismiss, 'z.boolean().optional()', 'in handler.ts');
});

test('buildSettingsSnapshot includes radarMode (default graph)', () => {
  assert.strictEqual(buildSettingsSnapshot({ radarMode: 'status' }).radarMode, 'status');
  assert.strictEqual(buildSettingsSnapshot({}).radarMode, 'graph');
});

// Rainbow on the user's own key needs no telemetry field of its own: radarProvider is
// 'rainbowkey' for "Rainbow (own key)" — the value the ingest already takes (any string;
// see its schemas_test.ts pin). What this also pins: the user's API key never leaves the
// phone in a snapshot (buildSettingsSnapshot is an explicit allowlist), and neither does
// rainbowFitBudget — parity with tomorrowioFitBudget, which is not reported either.
test('a Rainbow install on its own key reports the own-key radar source, never its key', () => {
  const snapshot = buildSettingsSnapshot({ radarProvider: 'rainbowkey', radarMode: 'graph',
    rainbowApiKey: 'SECRET-RBW', rainbowFitBudget: false }, null);
  assert.strictEqual(snapshot.radarProvider, 'rainbowkey');
  assert.ok(!Object.prototype.hasOwnProperty.call(snapshot, 'rainbowApiKey'),
    'the Rainbow API key must never be a snapshot field');
  assert.ok(!Object.prototype.hasOwnProperty.call(snapshot, 'rainbowFitBudget'),
    'rainbowFitBudget is not reported, like tomorrowioFitBudget');
  assert.ok(JSON.stringify(snapshot).indexOf('SECRET-RBW') === -1,
    'the key must not appear anywhere in the snapshot');
});

test('radarProvider reports the stored radar source', () => {
  const report = (s) => buildSettingsSnapshot(s, null).radarProvider;
  ['dwd', 'metno', 'rainbow', 'rainbowkey', 'tomorrowio'].forEach((p) => {
    assert.strictEqual(report({ radarProvider: p }), p, p);
    assert.strictEqual(report({ radarProvider: p, radarEnabled: true }), p, p + ', the radar on');
  });
  assert.strictEqual(report({}), undefined, 'unset stays unset');
});

// Setup's Rain radar Off (2.6) keeps the source apart from the switch; the report folds the
// two back into one field, with the Off the apps before 1.10 stored: 'disabled'.
test('radarProvider reports disabled while the rain radar is off, and radarEnabled is no field', () => {
  ['dwd', 'rainbowkey', undefined].forEach((p) => {
    const snap = buildSettingsSnapshot({ radarProvider: p, radarEnabled: false }, { platform: 'basalt' });
    assert.strictEqual(snap.radarProvider, 'disabled', String(p));
    assert.ok(!Object.prototype.hasOwnProperty.call(snap, 'radarEnabled'));
  });
  // On by default: only a stored false is Off.
  ['false', 0, null].forEach((v) => {
    assert.strictEqual(buildSettingsSnapshot({ radarProvider: 'dwd', radarEnabled: v }).radarProvider, 'dwd',
      JSON.stringify(v));
  });
});

// Bold values (Watchface › Screens), the one Bold setting, as the phone packs it
// (status-thresholds.js boldAll): true while every value prints bold, false (the default) while
// a value prints bold only at its warn or danger level. It took the place of the two Bold rows
// the snapshot reported, the phone battery's and the weather condition's, which only older apps
// send now (INGEST_ONLY_FIELDS). Absent on aplite, which bolds no value.
test('snapshot reports Bold values, and no Bold row, and nothing on aplite', () => {
  assert.strictEqual(buildSettingsSnapshot({ statusBoldAll: true }).statusBoldAll, true);
  assert.strictEqual(buildSettingsSnapshot({ statusBoldAll: false }).statusBoldAll, false);
  assert.strictEqual(buildSettingsSnapshot({}).statusBoldAll, false, 'unset: off, the default');
  assert.strictEqual(buildSettingsSnapshot({ statusBoldAll: true }, { platform: 'aplite' }).statusBoldAll, undefined,
    'aplite bolds no value');
  // The lockstep test below compares key SETS, and a key whose value is undefined is
  // still a key — so pin that the property exists at all, since dropping it is exactly
  // how a snapshot field goes missing without the set comparison noticing a shape change.
  assert.ok(Object.prototype.hasOwnProperty.call(buildSettingsSnapshot({}, { platform: 'aplite' }), 'statusBoldAll'),
    'the key must be emitted even where it has no value');
  ['threshPhoneBatteryBoldMode', 'threshConditionBoldMode'].forEach((key) => {
    assert.strictEqual(Object.prototype.hasOwnProperty.call(buildSettingsSnapshot({ [key]: 'always' }), key), false,
      key + ' is no longer sent');
  });
});

// --- the Nighttime card ------------------------------------------------------
// Three features, each owning its own hours: the battery saver
// (sleepStartHour/sleepEndHour), theme switching (themeAutoStartHour/EndHour, and
// only in manual mode) and the dim backlight (backlightDimStartHour/EndHour). There
// is no shared window and no mode key on two of the three, so each group reports its
// hours under its own switch — the "value in effect" rule, three times over.
const EMERY = { platform: 'emery' };

test("the battery saver reports its own window, gated on its own switch", () => {
  const snap = buildSettingsSnapshot({
    sleepNightEnabled: true, sleepStartHour: '23', sleepEndHour: '7'
  });
  assert.equal(snap.sleepStartHour, 23);
  assert.equal(snap.sleepEndHour, 7);
  // Saver off: the hours drive nothing, so they are not a value in effect. Their
  // PRESENCE is how a reader of the stored settings tells "saver on".
  const off = buildSettingsSnapshot({
    sleepNightEnabled: false, sleepStartHour: '23', sleepEndHour: '7'
  });
  assert.equal(off.sleepStartHour, undefined);
  assert.equal(off.sleepEndHour, undefined);
  // ...and nothing else in the card can make them report: no other feature reads them.
  [{ themeAuto: true, themeAutoMode: 'manual' }, { backlightDim: true }
  ].forEach(function (over) {
    assert.equal(buildSettingsSnapshot(Object.assign({
      sleepNightEnabled: false, sleepStartHour: '23', sleepEndHour: '7' }, over), EMERY)
      .sleepStartHour, undefined,
    JSON.stringify(over) + ' does not consume the saver hours');
  });
});

// Dim backlight is emery's alone — light_set_color_rgb888() drives an LED no other
// watch has — and the toggle ships ON, so an ungated Boolean() would report every
// basalt install as using it. The whole group is therefore absent without the
// hardware, the same convention the six graph colours use on a B&W watch.
test('Dim backlight is reported only on a watch that has the LED', () => {
  const settings = { backlightDim: true, backlightDimColor: '96,0,0',
    backlightDimStartHour: '1', backlightDimEndHour: '6' };
  const emery = buildSettingsSnapshot(settings, EMERY);
  assert.equal(emery.backlightDim, true);
  assert.equal(emery.backlightDimStartHour, 1);
  assert.equal(emery.backlightDimEndHour, 6);
  assert.equal(emery.backlightDimColor, '96,0,0', 'the stored r,g,b triple, not a hex colour');

  const basalt = buildSettingsSnapshot(settings, { platform: 'basalt' });
  assert.equal(basalt.backlightDim, undefined);
  assert.equal(basalt.backlightDimStartHour, undefined);
  assert.equal(basalt.backlightDimEndHour, undefined);
  assert.equal(basalt.backlightDimColor, undefined);
  // The key must still EXIST for the set-equality lockstep below — assigned
  // undefined, never deleted (the graph colours' rule).
  assert.ok(Object.prototype.hasOwnProperty.call(basalt, 'backlightDim'));
});

test('Dim backlight sub-settings follow the switch, with no mode to gate them', () => {
  // Off: the flag reports false and nothing under it does.
  const off = buildSettingsSnapshot({ backlightDim: false, backlightDimColor: '96,0,0',
    backlightDimStartHour: '1', backlightDimEndHour: '6' }, EMERY);
  assert.equal(off.backlightDim, false);
  assert.equal(off.backlightDimStartHour, undefined);
  assert.equal(off.backlightDimEndHour, undefined);
  assert.equal(off.backlightDimColor, undefined);
  // Unset reads as the shipped ON, not as a deliberate off (boolDefaultOn).
  assert.equal(buildSettingsSnapshot({}, EMERY).backlightDim, true);
  // On: the hours are unconditional — the From/To under the switch IS the window, so
  // an "on" row always carries one. A leftover backlightDimMode changes nothing.
  [{}, { backlightDimMode: 'night' }, { backlightDimMode: 'custom' }
  ].forEach(function (over) {
    const on = buildSettingsSnapshot(Object.assign({ backlightDim: true,
      backlightDimStartHour: '1', backlightDimEndHour: '6' }, over), EMERY);
    assert.equal(on.backlightDimStartHour, 1, JSON.stringify(over));
    assert.equal(on.backlightDimEndHour, 6, JSON.stringify(over));
  });
});

// --- the ingest lockstep -----------------------------------------------------
// The heaviest realistic snapshot: every reported setting on its longest realistic
// option, on a light-polarity colour theme so all the graph colours report (bw would
// report none of them), on emery so the Dim backlight group, the forecast span, the
// left axis options and Larger graph fonts report. The lockstep test below reads its
// VALUES (one per field) and the header test further down its BYTES. Three fields are
// aplite's alone (showQt, batteryLowOnly, layoutPreset): the same settings on an
// aplite give those their values.
const HEAVIEST_WATCH = { platform: 'emery' };
const APLITE_WATCH = { platform: 'aplite' };
// The reference time the fixtures are read at (buildSettingsSnapshot's nowMs), late enough
// for a three-digit Weather tab age off a stamp the page could have made.
const HEAVIEST_NOW = Date.UTC(2030, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;
const PLACE = (name) => JSON.stringify({ name: name, lat: -33.868, lon: 151.209, country: 'AU' });
const HEAVIEST_SETTINGS = {
  temperatureUnits: 'fahrenheit', tempSlotDisplay: 'both', uvSlotDisplay: 'current',
  feelsFormula: 'steadman', aqiScale: 'european',
  windSlotDisplay: 'current', gustSlotDisplay: 'current',
  dateSlotMonthFormat: 'name', dateSlotFullFormat: 'textyear',
  aqiSource: 'openmeteo', windUnits: 'beaufort', distanceUnits: 'imperial',
  // Every reading set to the longest provider id.
  weatherSourceCurrentTemp: 'openweathermap', weatherSourceCurrentFeels: 'openweathermap',
  weatherSourceCondition: 'openweathermap', weatherSourceTemperature: 'openweathermap',
  weatherSourceFeels: 'openweathermap', weatherSourceDew: 'openweathermap', weatherSourceRainChance: 'openweathermap',
  weatherSourceRainAmount: 'openweathermap', weatherSourceWind: 'openweathermap', weatherSourceGust: 'openweathermap',
  weatherSourceWindDir: 'openweathermap', weatherSourceUv: 'openweathermap', weatherSourceCloud: 'openweathermap',
  weatherSourcePressure: 'openweathermap',
  // Open-Meteo as the Provider, on the longest weather model id.
  provider: 'openmeteo', openMeteoModel: 'meteoswiss_icon_seamless',
  gustSlotDirection: true,
  statusBoldAll: false, dayNightShading: true,
  healthMode: 'status', fetchIntervalMin: '120',
  rainCountdownHorizon: '60', sleepNightEnabled: true, sleepStartHour: '23',
  // The weather alerts at their heaviest: every metric alert placed on a bar, every one
  // printing its value and looking ahead with a mark, and the rain alert in its Text look,
  // which reports its After a flick too (rainAlertFlick: longer than the Look's 'minutes' would
  // be), with Double flick to dismiss off, which reports a field of its own (alertFlickDismiss:
  // absent while it is on). (The alerts code is ten letters whatever they are; this sets every
  // letter anyway.)
  statusTopOnDemandRightItems: 'battery,rain,gust,uv,aqi,pollen,wind,moon',
  alertUvDisplay: 'value', alertWindDisplay: 'value', alertGustDisplay: 'value',
  alertAqiDisplay: 'value', alertPollenDisplay: 'value', rainAlertDisplay: 'text', rainAlertFlick: 'icon',
  alertFlickDismiss: false,
  alertUvDays: 'tomorrow', alertWindDays: 'tomorrow', alertGustDays: 'tomorrow',
  alertAqiDays: 'tomorrow', alertPollenDays: 'tomorrow',
  alertUvNextDayMark: 'raquo', alertWindNextDayMark: 'gt', alertGustNextDayMark: 'plus',
  alertAqiNextDayMark: 'star', alertPollenNextDayMark: 'none',
  // The Battery item on its longest look (the onDemand code is 40 letters whatever is
  // ticked on this emery).
  batteryLowLevel: '25', batteryLowDisplay: 'value',
  // The Moon phase item (on the Watch bar's right edge, above) and slot (statusHealthRight,
  // below) on their longest options: each reports its settings only while the watch shows it.
  moonItemShow: 'always', moonItemDays: 'tomorrow', moonItemNextDayMark: 'raquo',
  moonSlotLook: 'both', moonSlotShows: 'phase', moonSlotName: 'short',
  sleepEndHour: '7',
  // The Nighttime card at its heaviest: every one of the three features on, each
  // reporting its own window. Theme switching is on 'manual' because that is its
  // only mode that reports hours at all; the other two have no mode and report
  // theirs whenever the switch is on.
  backlightDim: true, backlightDimStartHour: '1',
  backlightDimEndHour: '6', backlightDimColor: '255,255,255',
  themeAuto: true, themeNight: 'bw-light', themeAutoMode: 'manual',
  themeAutoStartHour: '23', themeAutoEndHour: '7',
  axisTimeFormat: 'h12', timeFont: 'bitham', timeLeadingZero: true,
  timeShowAmPm: true, weekStartDay: 'monday', firstWeek: 'iso', showQt: true,
  batteryLowOnly: true, layoutPreset: 'compactDense',
  viewResetMin: '15', largeGraphFont: true, forecastHours: '120', vibe: true, btIcons: 'both',
  // The forecast's left axis options (emery: this fixture's watch) on their longer
  // values: false for the toggle, 'graph' for the numbers.
  forecastAxisNumbers: 'graph', forecastAxisScale: false,
  // Grid lines on (one digit whatever the values say).
  gridLines: true, gridValues: 'right',
  doubleFlick: false,  // false: the longer JSON value
  colorByTemp: true,  // on: the colors below freezing and from 30 °C up report too
  secondaryLine: 'precip_prob', secondaryLineFill: true, windScale: 'high',
  pressureScale: 'high', thirdLine: 'wind', barSource: 'precip_prob',
  // The third and fourth metric lines on their longest realistic options (the UI
  // resolver excludes the metrics already picked above), and every line on the
  // longest per-line style, 'stripeBottom'. Stripes are for intensity metrics only
  // (line-style.js metricAllowsStripe) and telemetry reports the style in effect, so
  // the heaviest pairs are stripe metrics: 'pressure' (8) could only report a 4-char
  // style, 'wind' (4) reports 'stripeBottom' (12).
  fourthLine: 'gust', fifthLine: 'cloud',
  // The three lines' Show on its longer value.
  windLineShow: 'alert', gustLineShow: 'alert', uvLineShow: 'alert',
  secondaryLineStyle: 'stripeBottom', thirdLineStyle: 'stripeBottom',
  fourthLineStyle: 'stripeBottom', fifthLineStyle: 'stripeBottom',
  // The longest radar source id ('rainbowkey', beside 'tomorrowio'; an Off radar reports
  // the shorter 'disabled').
  rainBarColor: 'white', radarProvider: 'rainbowkey', radarMode: 'countdown',
  radarColor: 'multicolor', devStatsEnabled: true, theme: 'light',
  statusForecastLeft: 'phone_battery', statusForecastMid: 'phone_battery',
  statusForecastRight: 'phone_battery', statusRadarLeft: 'phone_battery',
  statusRadarMid: 'phone_battery', statusTopLeft: 'phone_battery', statusTopMid: 'phone_battery',
  statusTopRight: 'phone_battery',
  // Sunrise/sunset in one slot, on its longest Shows (Dawn and dusk), so sunSlotShows reports
  // 'twilight': a slot's 'sun' is 10 B shorter than the phone battery's code, and a second or third
  // slot to name another Shows would give that up to add 5 or 4 ('both,', 'sun,'). Not on the
  // Health bar, whose left and middle slots hold the Plugin value (HEAVIEST_PLUGIN_SLOTS).
  statusRadarRight: 'sun', statusRadarRightSunShows: 'twilight', statusHealthRight: 'moon',
  colorTime: 0xFFFFFF, colorToday: 0xFF0000, colorSunday: 0xFF0000,
  colorSaturday: 0xFF0000, colorUSFederal: 0xFF0000,
  // The light-polarity colours for the four metrics selected above (precip_prob as
  // the secondary line, wind as the third, gust as the fourth, cloud as the
  // fifth), each moved off its built-in so all eight fields report the
  // seven-character form.
  gcPrecipLineLight: 0xFF00FF, gcPrecipFillLight: 0xAAFF55,
  gcWindLineLight: 0x00AAFF, gcGustLineLight: 0x55FF00, gcCloudLineLight: 0x00FF55,
  gcPrecipNightLight: 0xAA5500,
  gcNightHatchLight: 0xAAAAAA, gcNightBoundaryLight: 0xFF0000,
  // The Weather tab: the start toggle on its longer value (false), a three-digit age and
  // all three places saved.
  startOnWeatherTab: false, weatherTabSeenAt: HEAVIEST_NOW - 999.5 * DAY_MS,
  savedLocation1: PLACE('Sydney'), savedLocation2: PLACE('Perth'), savedLocation3: PLACE('Hobart')
};
// The Plugin value's icons, in the Icon row's order (plugin-values.js ICON_FORMS).
const PLUGIN_VALUES = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const ICON_NAMES = Object.keys(PLUGIN_VALUES.ICON_FORMS);
// Eight slots on the Plugin value, each with a source: each slot's code is two letters shorter
// than phone_battery's, and an icon's name outweighs that.
const HEAVIEST_PLUGIN_SLOTS = ['statusForecastLeft', 'statusForecastMid', 'statusForecastRight',
  'statusTopLeft', 'statusTopMid', 'statusTopRight', 'statusHealthLeft', 'statusHealthMid'];
/**
 * @param {string[]} names Icons' names.
 * @returns {string[]} The same, longest first.
 */
const longestFirst = (names) => names.slice().sort((a, b) => b.length - a.length);
// The icons the slots draw: the first alone, in the Icon look, which takes an icon that turns, so
// the longest of those; the next six the longest of the rest; the last slot in the Text look. So
// every Look reports, and the icons field is as long as eight slots make it.
const HEAVIEST_ICONS = longestFirst(PLUGIN_VALUES.iconsThat(true)).slice(0, 1)
  .concat(longestFirst(PLUGIN_VALUES.iconsThat(false)).slice(0, HEAVIEST_PLUGIN_SLOTS.length - 2));
HEAVIEST_PLUGIN_SLOTS.forEach((slot, i) => {
  Object.assign(HEAVIEST_SETTINGS, pluginSlot(slot, HEAVIEST_ICONS[i], i ? null : 'icon'));
});
// The formats a value keeps but Auto, each once, in value-format.js FORMATS' order.
const FORMAT_CODES = [...new Set(Object.values(require('../../../src/pkjs/status-bars/domain/value-format.js').FORMATS)
  .flat())].filter(Boolean);
const { pluginValueKeys } = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
// Each of those slots on four values, each of a plugin of its own, so both counts take two digits,
// and between them every format, so the formats field is as long as it gets.
const HEAVIEST_VALUES = 4;
HEAVIEST_PLUGIN_SLOTS.forEach((slot, i) => {
  HEAVIEST_SETTINGS[pluginValueKeys(slot).values] = Array.from({ length: HEAVIEST_VALUES }, (_, n) => i * HEAVIEST_VALUES + n)
    .map((at) => '00000000-0000-4000-8000-' + String(at).padStart(12, '0') + '!plugin/item/value!1!'
      + FORMAT_CODES[at % FORMAT_CODES.length]).join('~');
});
// Every countdown kept and on but the Calendar, so their count takes two digits and the Calendar's
// field its longer false; between them every Look, both Show seconds that count in seconds, every
// Check when (their kinds' own) and both After a flick.
const HEAVIEST_COUNTDOWNS = {};
countdownPlugins.KINDS.forEach((kind) => { HEAVIEST_COUNTDOWNS[kind.id] = {}; });
Object.assign(HEAVIEST_COUNTDOWNS, { calendar: { off: true }, flights: { look: 'text' }, tide: { look: 'icon' },
  laLiga: { seconds: 'always' }, swissTrains: { flick: 'icon' } });
Object.assign(HEAVIEST_SETTINGS, countdownsKept(HEAVIEST_COUNTDOWNS));
// The same watch on a custom layout: the six custom fields report too, each on its
// widest realistic number (three views, every one with a stacked order and a non-zero
// ext). This is the snapshot with a value in every field but aplite's three.
const HEAVIEST_CUSTOM = Object.assign({}, HEAVIEST_SETTINGS, {
  layoutPreset: 'custom', healthMode: 'all', radarMode: 'graph', viewCount: '3',
  viewTop0: 'cal3', viewBody0: 'none', viewUpper0: 'weather', viewLower0: 'radar',
  viewOrder0: 'ABCT', viewAlign0: 'bottom',
  viewTop1: 'radar', viewBody1: 'none', viewUpper1: 'health', viewLower1: 'weather',
  viewOrder1: 'ABCT', viewClockOff1: true, viewStripOff1: true, viewAlign1: 'bottom',
  viewTop2: 'cal2', viewBody2: 'none', viewUpper2: 'radar', viewLower2: 'health',
  viewOrder2: 'ACBT', viewClockOff2: false, viewStripOff2: true, viewAlign2: 'center',
  // Graph styles (emery): the flick screens' forecast graphs on styles 2 and 3, both at 5 days,
  // the longest option, so graphStyleCount and the screens' lengths report: the second screen's
  // its own, the third its style's stored one (docs/adr/0016). The Default draws none.
  viewBody1: 'forecast', viewStyle1: '2', viewLength1: '120', viewBody2: 'forecast', viewStyle2: '3',
  // Each flick's graph display (docs/adr/0017), a code of its own (3 digits whatever it is): the
  // second screen's own grid lines on Both, the third its style's.
  viewGridLines1: true, viewGridValues1: 'both',
  graphStyles: JSON.stringify({ names: ['', 'Long', 'Longer'], styles: [null,
    { forecastHours: '24' }, { forecastHours: '120' }] }),
  // Daily summary (ADR 0015) on every screen, so each screen's field reports a code of its own,
  // each with Stack high and low, its longest (6 digits; 5 with Bold values alone, 4 with neither).
  viewDaily0: '1', viewDailyDays0: '5', viewDailyIcons0: true, viewDailyWeekdays0: true, viewDailyBold0: true,
  viewDaily1: '0', viewDailyDays1: '3', viewDailyIcons1: false, viewDailyWeekdays1: true, viewDailyBold1: true,
  viewDaily2: '2', viewDailyDays2: '5', viewDailyIcons2: true, viewDailyWeekdays2: false, viewDailyBold2: true,
  viewDailyStack0: true, viewDailyStack1: true, viewDailyStack2: true
});
// The settings page's warnings at their longest: as many as the page lists (warnings.js
// MAX_SHOWN), every kind among them and a second of the first kinds, so the warnings field is a
// letter or a count's digit for each of them: one character a warning, the most it takes.
const WARNING_KINDS = Object.keys(require('../../../src/pkjs/notices/domain/warning-texts.js').KINDS);
const WARNINGS_MAX = require('../../../src/pkjs/notices/domain/warnings.js').MAX_SHOWN;
const HEAVIEST_WARNINGS = WARNING_KINDS.concat(WARNING_KINDS).slice(0, WARNINGS_MAX)
  .map((kind, i) => ({ id: kind + ':' + i, kind: kind, since: 1000 + i }));

/**
 * The ingest's settingsSchema, read out of handler.ts: each field's zod expression by
 * name, plus the source (for the constants other tests read off it).
 * @returns {{ts: string, fields: Object<string, string>}}
 */
function ingestSettingsSchema() {
  const fs = require('fs');
  const path = require('path');
  const ts = fs.readFileSync(
    path.resolve(__dirname, '..', '..', '..', 'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  // Slice the settingsSchema object literal: `const settingsSchema = z ... .strip()`.
  const start = ts.indexOf('const settingsSchema');
  assert.ok(start !== -1, 'settingsSchema not found in telemetry-ingest/handler.ts');
  const slice = ts.slice(start, ts.indexOf('.strip()', start));
  // Field lines look like `  fieldName: z.string().optional(),`; comment lines start
  // with `//`.
  const fields = {};
  slice.replace(/^\s*([A-Za-z0-9_]+):\s*(\S.*?),?\s*$/gm, function (m, name, expr) {
    fields[name] = expr;
    return m;
  });
  return { ts: ts, fields: fields };
}

// Each zod constructor the settingsSchema uses -> the JS type the snapshot must carry
// for it. A constructor missing here fails the test below until it is taught one.
const ZOD_TYPEOF = { 'z.string': 'string', 'z.number': 'number', 'z.boolean': 'boolean', 'z.enum': 'string' };

// The fields only a known aplite reports (telemetry-settings.js isAplite).
const APLITE_ONLY_FIELDS = ['batteryLowOnly', 'layoutPreset', 'showQt'];
// The fields an emery never reports and every other watch does: the one graph's Day / night shading,
// each screen's on emery (graphDisplay0..2: docs/adr/0017).
const NOT_EMERY_FIELDS = ['dayNightShading'];
// The fields the ingest takes only from older apps, which this build never sends, each with the
// type it keeps: the two Bold rows' modes the snapshot reported before the Bold values switch took
// their place (3.5.0), a graph style's stored length, forecastHours and graphStyle2Hours /
// graphStyle3Hours, before each screen's (graphLength0..2: docs/adr/0016), and the first graph's
// High and low and grid lines, forecastAxisNumbers and grid, before each screen's display
// (graphDisplay0..2: docs/adr/0017). The ingest keeps them, optional like any other, so those apps'
// rows still carry them.
const INGEST_ONLY = {
  threshConditionBoldMode: 'z.string().optional()',
  threshPhoneBatteryBoldMode: 'z.string().optional()',
  forecastHours: 'z.number().int().min(1).optional()',
  graphStyle2Hours: 'z.number().int().min(1).optional()',
  graphStyle3Hours: 'z.number().int().min(1).optional()',
  forecastAxisNumbers: 'z.string().optional()',
  grid: 'z.number().int().min(0).optional()'
};
const INGEST_ONLY_FIELDS = Object.keys(INGEST_ONLY);

// The two-place rule, checked in one table: every key buildSettingsSnapshot emits is a
// field of the ingest's .strip() schema and vice versa (a key missing there is stripped
// and silently lost; a field only there is a column nothing fills), and each field's
// zod type accepts the value the phone actually sends. A type mismatch is the costly
// half: it fails safeParse and 400s the WHOLE batch, the fetch outcomes with it, and
// nothing retries a 400 — the graph colours are '#RRGGBB'/'default' strings, never
// numbers, for exactly this reason.
test('settings snapshot and the Deno telemetry schema agree on keys and types (lockstep)', () => {
  const schema = ingestSettingsSchema();
  INGEST_ONLY_FIELDS.forEach((key) => assert.equal(schema.fields[key], INGEST_ONLY[key],
    key + ': the ingest still takes it from older apps'));
  const denoKeys = Object.keys(schema.fields).filter((key) => !INGEST_ONLY_FIELDS.includes(key));
  assert.ok(denoKeys.length >= 20, 'expected to parse the schema fields, got ' + denoKeys.length);

  // The heaviest emery snapshot, and the same settings on an aplite for the fields only it
  // reports: between them every field has a value whose type is checked.
  const snaps = [buildSettingsSnapshot(HEAVIEST_CUSTOM, HEAVIEST_WATCH, HEAVIEST_NOW, HEAVIEST_WARNINGS),
    buildSettingsSnapshot(HEAVIEST_SETTINGS, APLITE_WATCH, HEAVIEST_NOW, HEAVIEST_WARNINGS)];
  const keys = Object.keys(snaps[0]).sort();
  assert.deepEqual(keys, denoKeys.slice().sort(),
    'buildSettingsSnapshot (telemetry-settings.js) and the Deno settingsSchema must declare the same fields');
  // A field with no value in effect is assigned undefined, never deleted, so the key
  // set cannot depend on the settings or the watch: the emptiest snapshots (nothing set,
  // on a B&W watch and on an unknown one) declare exactly the same keys.
  [snaps[1], buildSettingsSnapshot({}, APLITE_WATCH), buildSettingsSnapshot({})].forEach((snap) => {
    assert.deepEqual(Object.keys(snap).sort(), keys, 'the snapshot key set must not depend on the settings');
  });
  // settingsTrimmed is set only on a header past the cap (fitHeader): the heaviest one fits whole,
  // so a header made to outgrow the cap gives it its value to check.
  assert.deepEqual(denoKeys.filter((key) => snaps[0][key] === undefined && key !== 'settingsTrimmed').sort(),
    APLITE_ONLY_FIELDS.concat(NOT_EMERY_FIELDS).sort(),
    'the heaviest fixture must give every other field a value, or its type goes unchecked');
  snaps.push(fitHeader(Object.assign(buildSettingsSnapshot(HEAVIEST_CUSTOM, HEAVIEST_WATCH, HEAVIEST_NOW,
    HEAVIEST_WARNINGS), { weatherSources: 'x'.repeat(MAX_SETTINGS_BYTES) })));
  assert.equal(snaps[2].settingsTrimmed, true);

  const members = (list) => list.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
  denoKeys.forEach((key) => {
    const expr = schema.fields[key];
    const ctor = /^(z\.[a-z]+)\b/.exec(expr);
    assert.ok(ctor && ZOD_TYPEOF[ctor[1]], key + ': teach ZOD_TYPEOF the type of `' + expr + '`');
    // An absent key serialises away (JSON.stringify drops undefined), so a required
    // field would 400 every batch whose snapshot has nothing in effect for it.
    assert.match(expr, /\.optional\(\)/, key + ' must be optional in the ingest');
    const values = snaps.map((snap) => snap[key]).filter((v) => v !== undefined);
    assert.ok(values.length > 0, key + ': no fixture gives it a value, so its type goes unchecked');
    values.forEach((v) => {
      assert.strictEqual(typeof v, ZOD_TYPEOF[ctor[1]],
        key + ' is sent as ' + typeof v + ' but the ingest declares `' + expr + '`');
      if (/\.int\(\)/.test(expr)) {
        assert.ok(Number.isInteger(v), key + ' must be sent as an integer');
      }
      // A number out of the ingest's range fails the whole batch as surely as a wrong type.
      const min = /\.min\((\d+)\)/.exec(expr);
      const max = /\.max\((0x[0-9A-Fa-f]+|\d+)\)/.exec(expr);
      if (min) { assert.ok(v >= Number(min[1]), key + ' = ' + v + ' is under the ingest\'s min'); }
      if (max) { assert.ok(v <= Number(max[1]), key + ' = ' + v + ' is over the ingest\'s max'); }
      if (/\.positive\(\)/.test(expr)) { assert.ok(v > 0, key + ' must be sent positive'); }
      if (ctor[1] === 'z.enum') {
        const allowed = members(/^z\.enum\(\[([^\]]*)\]\)/.exec(expr)[1]);
        assert.ok(allowed.indexOf(v) !== -1,
          key + ' = ' + JSON.stringify(v) + ' is not in the ingest enum ' + allowed.join('|'));
      }
    });
  });
});

test('custom layouts report customViewExt0-2 = packExt per view; presets report none', () => {
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const custom = {
    layoutPreset: 'custom', healthMode: 'off', radarMode: 'graph', viewCount: '2',
    viewTop0: 'cal2', viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'off', viewOrder0: 'TACB',
    viewTop1: 'cal2', viewBody1: 'none', viewUpper1: 'weather', viewLower1: 'off', viewOrder1: 'TACB',
    viewClockOff1: false, viewStripOff1: false, viewAlign1: 'bottom'
  };
  const snap = buildSettingsSnapshot(custom);
  const cycle = vc.buildCustomCycle(custom);
  assert.equal(snap.customViewExt0, 0, 'the Default keeps its graph');
  assert.equal(snap.customViewExt1, vc.packExt(cycle[1]));
  assert.equal(snap.customViewExt1, 3 << 7, 'Position bottom');
  assert.equal(snap.customViewExt2, 0, 'an absent view reports 0, like customView2');
  assert.equal(snap.customView1, vc.packSpec(cycle[1]), 'customView stays the 16-bit word');
  [0, 1, 2].forEach((i) => {
    const v = snap['customViewExt' + i];
    assert.ok(Number.isInteger(v) && v >= 0 && v <= 0x7FFF, 'within the ingest schema range');
  });
  const preset = buildSettingsSnapshot({ layoutPreset: 'compactCal' });
  assert.equal(preset.customViewExt0, undefined);
  assert.equal(preset.customViewExt1, undefined);
  assert.equal(preset.customViewExt2, undefined);
});

// Daily summary (ADR 0015): each screen's place as the watch draws it (1 + the bands above it),
// days, Weather icons, Weekdays, Bold values and Stack high and low in one number, while a screen
// shows it; nothing while none does, and nothing on a watch without it.
test('snapshot reports Daily summary per screen while a screen shows it: place, days, Weather icons, Weekdays, '
  + 'Bold values and Stack high and low', () => {
  /**
   * The three fields a snapshot reports.
   * @param {Object} s Settings.
   * @param {Object} [watchInfo] The watch (a known emery when left out; undefined for an unknown one).
   * @returns {Array}
   */
  function daily(s, watchInfo) {
    const snap = buildSettingsSnapshot(s, arguments.length > 1 ? watchInfo : { platform: 'emery' });
    return [snap.dailySummary0, snap.dailySummary1, snap.dailySummary2];
  }
  const S = { layoutPreset: 'custom', viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast',
    viewTop1: 'none', viewBody1: 'forecast', viewDaily0: 'none', viewDaily1: 'none' };
  assert.deepEqual(daily(S), [undefined, undefined, undefined], 'none shows it: nothing');
  assert.deepEqual(daily({}), [undefined, undefined, undefined], 'nor on a new install');
  // Under the flick's clock: the Watch bar's strip, then the clock, then it.
  S.viewDaily1 = '1';
  assert.deepEqual(daily(S), [0, 2511, 0], '5 days under one band, both on; 0 for the screens without it');
  Object.assign(S, { viewDailyDays1: '3', viewDailyIcons1: false });
  assert.deepEqual(daily(S), [0, 2301, 0]);
  Object.assign(S, { viewDailyIcons1: true, viewDailyWeekdays1: false });
  assert.deepEqual(daily(S), [0, 2310, 0]);
  // The first builds' Weather icons, one for every screen, until a screen has its own.
  Object.assign(S, { viewDaily0: '0', dailySummaryIcons: false });
  assert.deepEqual(daily(S), [1501, 2310, 0], 'over the calendar, the first builds\' icons off');
  // Bold values: 10000 more; the Bold values switch until a screen has its own.
  S.statusBoldAll = true;
  assert.deepEqual(daily(S), [11501, 12310, 0], 'the switch on');
  S.viewDailyBold1 = false;
  assert.deepEqual(daily(S), [11501, 2310, 0], 'a screen\'s own off');
  // Stack high and low: 100000 more, a screen's own alone (off until it is on).
  S.viewDailyStack1 = true;
  assert.deepEqual(daily(S), [11501, 102310, 0], 'the second screen stacked');
  S.viewDailyStack0 = true;
  assert.deepEqual(daily(S), [111501, 102310, 0], 'both stacked, the first bold too');
  S.viewDailyStack0 = 'true';
  assert.deepEqual(daily(S), [11501, 102310, 0], 'only a stored true stacks');
  // Only a known emery draws it.
  [{ platform: 'basalt' }, { platform: 'aplite' }, undefined].forEach((watchInfo) => {
    assert.deepEqual(daily(S, watchInfo), [undefined, undefined, undefined], JSON.stringify(watchInfo));
  });
});

test('snapshot reports 3 days and 5 days as 72 and 120 on emery, each screen\'s graph by its length', () => {
  // The days graphs (ADR 0014): their stored option, which forecast-span.js option() reads as 24.
  const lengths = (S) => {
    const snap = buildSettingsSnapshot(S, { platform: 'emery' });
    return [snap.graphLength0, snap.graphLength1, snap.graphLength2];
  };
  assert.deepEqual(lengths({ forecastHours: '72' }), [72, 0, 0], 'a preset\'s Default: the first graph\'s stored length');
  assert.deepEqual(lengths({ forecastHours: '120' }), [120, 0, 0]);
  const S = { layoutPreset: 'custom', viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1',
    viewTop1: 'none', viewBody1: 'forecast', viewStyle1: '2', forecastHours: '120',
    graphStyles: JSON.stringify({ names: ['', 'Days'], styles: [null, { forecastHours: '72' }] }) };
  assert.deepEqual(lengths(S), [120, 72, 0], 'stored before the length was the screen\'s: each style\'s');
  // docs/adr/0016: a screen's own length, whatever its graph stores.
  assert.deepEqual(lengths(Object.assign({}, S, { viewLength0: '12', viewLength1: '120' })), [12, 120, 0]);
  // Elsewhere a stored days value is no days graph, and reports nothing, as any span.
  assert.strictEqual(buildSettingsSnapshot({ forecastHours: '120' }, { platform: 'basalt' }).graphLength0, undefined);
});

test('snapshot reports each screen\'s length option on emery only, as an int: 12 / 24 / 48, not the hours sent', () => {
  // Categorical (forecast-span.js option()): 48 is the long span, whatever its label, which is
  // sent 68 hours; 12 is sent 14. Same values as forecastHours before them, so handler.ts holds.
  assert.strictEqual(buildSettingsSnapshot({ forecastHours: '48' }, { platform: 'emery' }).graphLength0, 48);
  assert.strictEqual(buildSettingsSnapshot({ forecastHours: '12' }, { platform: 'emery' }).graphLength0, 12);
  assert.strictEqual(buildSettingsSnapshot({}, { platform: 'emery' }).graphLength0, 24);
  // A graph style's stored length, which no longer says what a screen draws, is never sent.
  ['forecastHours', 'graphStyle2Hours', 'graphStyle3Hours'].forEach((key) =>
    assert.ok(!(key in buildSettingsSnapshot({ forecastHours: '48' }, { platform: 'emery' })), key));
  // Every other watch is sent 24 whatever is stored, so it reports no span at all.
  [{ platform: 'basalt' }, { platform: 'aplite' }, undefined].forEach((watchInfo) => {
    assert.strictEqual(buildSettingsSnapshot({ forecastHours: '48' }, watchInfo).graphLength0, undefined,
      JSON.stringify(watchInfo));
  });
});

// High/low includes feels-like & dew point: emery only, as chosen (forecast-axis.js scale: absent or
// junk reads the default), the Draw from precedent; every other watch, and an unknown one, reports
// nothing. The High and low it qualifies is each screen's (graphDisplay0..2, below).
test('snapshot reports the high and low\'s scale on emery only, as chosen, and the first graph\'s High and low no more', () => {
  const set = { forecastAxisNumbers: 'graph', forecastAxisScale: true };
  const emery = buildSettingsSnapshot(set, { platform: 'emery' });
  assert.strictEqual(emery.forecastAxisScale, true);
  assert.strictEqual(buildSettingsSnapshot({}, { platform: 'emery' }).forecastAxisScale, false);
  // As chosen: a dormant scale (no feels-like / dew point line) still reports what is stored.
  assert.strictEqual(buildSettingsSnapshot({ forecastAxisScale: true }, { platform: 'emery' })
    .forecastAxisScale, true);
  // The first graph's High and low and grid lines, which no longer say what a screen shows
  // (docs/adr/0017), are never sent; nor the betas' Axis line / Number outline, on any watch.
  const betas = Object.assign({ forecastAxisLine: false, forecastAxisOutline: false, gridLines: true }, set);
  [{ platform: 'emery' }, { platform: 'basalt' }, undefined].forEach((watchInfo) => {
    const snap = buildSettingsSnapshot(betas, watchInfo);
    ['forecastAxisLine', 'forecastAxisOutline', 'forecastAxisNumbers', 'grid'].forEach((k) =>
      assert.strictEqual(Object.prototype.hasOwnProperty.call(snap, k), false, k + ' on ' + JSON.stringify(watchInfo)));
  });
  [{ platform: 'basalt' }, { platform: 'aplite' }, undefined].forEach((watchInfo) =>
    assert.strictEqual(buildSettingsSnapshot(set, watchInfo).forecastAxisScale, undefined, JSON.stringify(watchInfo)));
});

// Each screen's graph display (docs/adr/0017), what its forecast graph shows, as chosen, in one
// number: High and low (1 On axis, 2 On graph, 3 Off) * 100 + the grid lines (0 off, else 1 + Grid
// line values' choice: 1 Auto, 2 Left, 3 Right, 4 Both, 5 Off) * 10 + 1 with Day / night shading;
// 0 for a screen without the forecast graph. Emery only, where Day / night shading is each screen's
// too; every other watch reports its one graph's shading.
test('snapshot reports each screen\'s graph display on emery, as chosen, in one number', () => {
  /**
   * The three fields a snapshot reports.
   * @param {Object} s Settings.
   * @param {Object} [watchInfo] The watch (a known emery when left out; undefined for an unknown one).
   * @returns {Array}
   */
  function display(s, watchInfo) {
    const snap = buildSettingsSnapshot(s, arguments.length > 1 ? watchInfo : { platform: 'emery' });
    return [snap.graphDisplay0, snap.graphDisplay1, snap.graphDisplay2];
  }
  assert.deepEqual(display({}), [101, 0, 0], 'a new install\'s Default: absent High and low reads On axis, shading on');
  assert.deepEqual(display({ forecastAxisNumbers: 'graph', dayNightShading: true }), [201, 0, 0]);
  assert.deepEqual(display({ forecastAxisNumbers: 'off', dayNightShading: false }), [300, 0, 0]);
  assert.deepEqual(display({ forecastAxisNumbers: 'junk' }), [101, 0, 0], 'junk reads On axis');
  assert.deepEqual(display({ forecastAxisNumbers: 'graph', gridLines: false, gridValues: 'both' }), [201, 0, 0],
    'grid lines off: their values dormant');
  [['auto', 1], ['left', 2], ['right', 3], ['both', 4], ['off', 5], ['middle', 1]].forEach(([v, code]) =>
    assert.deepEqual(display({ forecastAxisNumbers: 'graph', gridLines: true, gridValues: v }), [201 + code * 10, 0, 0], v));
  // Two screens on one graph, each with a display of its own over it, or none (its graph's).
  const S = { layoutPreset: 'custom', viewCount: '3', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1',
    viewTop1: 'none', viewBody1: 'forecast', viewStyle1: '1', viewTop2: 'cal', viewBody2: 'none',
    forecastAxisNumbers: 'graph', gridLines: true, gridValues: 'left' };
  assert.deepEqual(display(S), [221, 221, 0], 'the graph\'s, on both; 0 for the screen without the graph');
  Object.assign(S, { viewHighLow1: 'axis', viewGridLines1: false, viewShading1: false });
  assert.deepEqual(display(S), [221, 100, 0], 'the second\'s own');
  // A days graph's stored On axis is drawn On graph, and reported as chosen.
  assert.deepEqual(display(Object.assign({}, S, { viewLength1: '120' })), [221, 100, 0]);
  // On emery the first graph's shading says nothing; elsewhere it is the one graph's.
  assert.strictEqual(buildSettingsSnapshot({ dayNightShading: true }, { platform: 'emery' }).dayNightShading, undefined);
  [{ platform: 'basalt' }, { platform: 'aplite' }, undefined].forEach((watchInfo) => {
    assert.deepEqual(display(S, watchInfo), [undefined, undefined, undefined], JSON.stringify(watchInfo));
    assert.strictEqual(buildSettingsSnapshot({ dayNightShading: true }, watchInfo).dayNightShading, true, JSON.stringify(watchInfo));
  });
});

test('snapshot reports largeGraphFont as a real boolean, on emery only', () => {
  assert.strictEqual(buildSettingsSnapshot({ largeGraphFont: true }, EMERY).largeGraphFont, true);
  assert.strictEqual(buildSettingsSnapshot({}, EMERY).largeGraphFont, false);
  // Only emery offers the toggle, so a leftover anywhere else says nothing.
  [{ platform: 'basalt' }, { platform: 'aplite' }, undefined].forEach((watchInfo) => {
    assert.strictEqual(buildSettingsSnapshot({ largeGraphFont: true }, watchInfo).largeGraphFont, undefined,
      JSON.stringify(watchInfo));
  });
});

test('snapshot reports colorByTemp as a real boolean, on unless switched off, on the color watches alone', () => {
  // An unknown watch reads as a color one (platform.js), as for the graph colors.
  [{ platform: 'basalt' }, EMERY, undefined].forEach((watchInfo) => {
    [[{}, true], [{ colorByTemp: true }, true], [{ colorByTemp: false }, false]].forEach(([settings, want]) => {
      assert.strictEqual(buildSettingsSnapshot(settings, watchInfo).colorByTemp, want,
        JSON.stringify([watchInfo, settings]));
    });
  });
  // A black and white watch has no such switch, so a leftover says nothing; the key stays (the lockstep).
  ['diorite', 'flint', 'aplite'].forEach((platform) => {
    [{}, { colorByTemp: true }, { colorByTemp: false }].forEach((settings) => {
      const snap = buildSettingsSnapshot(settings, { platform });
      assert.strictEqual(snap.colorByTemp, undefined, platform + ' ' + JSON.stringify(settings));
      assert.ok(Object.prototype.hasOwnProperty.call(snap, 'colorByTemp'), platform);
    });
  });
});

test('snapshot includes doubleFlick as a real boolean', () => {
  assert.strictEqual(buildSettingsSnapshot({ doubleFlick: true }).doubleFlick, true);
  assert.strictEqual(buildSettingsSnapshot({}).doubleFlick, false);
});

// --- the Weather tab -----------------------------------------------------------
// The settings page's own tab, which the watch never sees: whether the page opens on it,
// how long ago the page last drew its graphs (weatherTabSeenAt, the page's Date.now()) and
// how many places it keeps. Never a place itself (the free-text test above).
const TAB_NOW = Date.UTC(2026, 10, 10, 12);

test('startOnWeatherTab reports on only for a stored true, as the page reads it', () => {
  assert.strictEqual(buildSettingsSnapshot({ startOnWeatherTab: true }).startOnWeatherTab, true);
  assert.strictEqual(buildSettingsSnapshot({}).startOnWeatherTab, false, 'ships off');
  ['true', 1, null].forEach((v) => {
    assert.strictEqual(buildSettingsSnapshot({ startOnWeatherTab: v }).startOnWeatherTab, false,
      JSON.stringify(v));
  });
});

test('weatherTabSeenDays is the whole days since the page last drew the tab', () => {
  const days = (stamp) => buildSettingsSnapshot({ weatherTabSeenAt: stamp }, null, TAB_NOW).weatherTabSeenDays;
  assert.strictEqual(days(TAB_NOW), 0, 'drawn just now');
  assert.strictEqual(days(TAB_NOW - DAY_MS + 1), 0, 'under a day is 0');
  assert.strictEqual(days(TAB_NOW - DAY_MS), 1);
  assert.strictEqual(days(TAB_NOW - 30.5 * DAY_MS), 30, 'rounded down');
  assert.strictEqual(days(String(TAB_NOW - 2 * DAY_MS)), 2, 'read with Number(), like the tab cache reads it');
});

test('weatherTabSeenDays is absent without a stamp the page could have made', () => {
  const floor = Date.UTC(2026, 8, 1);   // the stamp shipped with 1.23.0 (2026-09)
  [undefined, null, 0, '', 'garbage', NaN, true,
    TAB_NOW + 1,                  // the future: a phone clock that was ahead
    floor - 1,                    // before the stamp shipped
    Math.floor(TAB_NOW / 1000)    // seconds, not ms
  ].forEach((stamp) => {
    const snap = buildSettingsSnapshot({ weatherTabSeenAt: stamp }, null, TAB_NOW);
    assert.strictEqual(snap.weatherTabSeenDays, undefined, String(stamp));
    assert.ok(Object.prototype.hasOwnProperty.call(snap, 'weatherTabSeenDays'), 'still emitted as a key');
  });
  assert.strictEqual(buildSettingsSnapshot({ weatherTabSeenAt: floor }, null, TAB_NOW).weatherTabSeenDays,
    Math.floor((TAB_NOW - floor) / DAY_MS), 'the floor itself is a stamp');
});

test('weatherTabPlaces counts the saved places the tab can read', () => {
  const places = (s) => buildSettingsSnapshot(s).weatherTabPlaces;
  assert.strictEqual(places({}), 0);
  assert.strictEqual(places({ savedLocation1: PLACE('A'), savedLocation2: PLACE('B'), savedLocation3: PLACE('C') }), 3);
  assert.strictEqual(places({ savedLocation1: PLACE('A'), savedLocation3: PLACE('C') }), 2, 'a gap is no place');
  // A slot the tab cannot read is no place either (weather-tab-model.js parseSlot).
  assert.strictEqual(places({
    savedLocation1: '{', savedLocation2: '',
    savedLocation3: JSON.stringify({ name: 'Nowhere', lat: 91, lon: 0 })
  }), 0);
  assert.strictEqual(places({ savedLocation1: JSON.stringify({ lat: 1, lon: 1 }) }), 0, 'a slot needs a name');
});

// --- the settings page's warnings ----------------------------------------------
// The warnings field: how many warnings of each kind the settings page would list now, hidden ones
// aside, each kind by its letter (telemetry-settings.js WARNING_LETTERS), its count after it where
// there is more than one. Kinds and counts only: never what a warning is about.
const { warningsCode, WARNING_LETTERS } = require('../../../src/pkjs/telemetry/application/telemetry-settings.js');

/**
 * A warning as the page would list it (warnings.js track's list).
 * @param {string} kind Its kind. @param {number} at Its place, which makes its id its own.
 * @param {Object} [over] More of it: hidden, seen.
 * @returns {Object} The warning.
 */
function listed(kind, at, over) {
  return Object.assign({ id: kind + ':statusTopMid:' + at, kind: kind, slot: 'statusTopMid', value: at,
    since: 1000 + at }, over || {});
}

test('every kind of warning has a letter of its own, in the kinds\' order', () => {
  assert.deepEqual(WARNING_LETTERS.map((pair) => pair[0]), WARNING_KINDS,
    'a kind without a letter would go uncounted: give it one, never a letter another kind had');
  const letters = WARNING_LETTERS.map((pair) => pair[1]);
  letters.forEach((letter) => assert.match(letter, /^[a-z]$/, letter));
  assert.equal(new Set(letters).size, letters.length, 'each letter is one kind\'s');
});

test('the warnings field counts the warnings the page lists by kind, the hidden ones aside', () => {
  assert.strictEqual(warningsCode([]), '', 'none: the page lists no warning');
  assert.strictEqual(warningsCode([listed('keyMissing', 0)]), 'k');
  assert.strictEqual(warningsCode([listed('pluginGone', 0), listed('location', 1), listed('pluginGone', 2),
    listed('pluginGone', 3, { seen: true })]), 'lg3', 'in the kinds\' order, a count after a kind with more than one, '
    + 'the seen ones too');
  assert.strictEqual(warningsCode([listed('notifications', 0, { hidden: true, seen: true }), listed('itemGone', 1)]), 'i',
    'a warning hidden for good is no warning the page lists');
  assert.strictEqual(warningsCode([listed('noAnswer', 0), null, { id: 'x' }, listed('later', 1)]), 'n',
    'what is no warning of a kind with a letter counts nothing');
  const twelve = Array.from({ length: 12 }, (_, i) => listed('itemGone', i));
  assert.strictEqual(warningsCode(twelve), 'i12');
  assert.strictEqual(warningsCode(null), undefined, 'the phone didn\'t say');
  assert.strictEqual(warningsCode(undefined), undefined);
});

test('the snapshot reports the page\'s warnings by kind, and nothing of what they are about', () => {
  const list = [listed('itemGone', 0), listed('itemGone', 1), listed('countdownPermission', 2)];
  const snap = buildSettingsSnapshot({}, { platform: 'emery' }, HEAVIEST_NOW, list);
  assert.strictEqual(snap.warnings, 'i2w');
  assert.strictEqual(buildSettingsSnapshot({}, { platform: 'aplite' }, HEAVIEST_NOW, []).warnings, '',
    'every watch has the warnings, aplite too: none listed');
  const without = buildSettingsSnapshot({}, { platform: 'basalt' }, HEAVIEST_NOW);
  assert.strictEqual(without.warnings, undefined, 'without the list, no field');
  assert.ok(Object.prototype.hasOwnProperty.call(without, 'warnings'), 'its key stays: the lockstep reads the key set');
  const header = JSON.stringify(snap);
  [':statusTopMid', 'itemGone', 'countdownPermission'].forEach((word) => assert.equal(header.indexOf(word), -1, word));
});

// The six graph-colour FIELDS, pinned here by hand. They are named for the ELEMENT of the
// graph they colour, which is all the Deno schema and the dashboards know; the storage
// underneath is per metric and per polarity (gcWindLineDark, …), so there is no list in
// line-style to derive these from any more — the mapping element -> (metric, role) is
// telemetry-settings.js's own and this file is the thing that pins it.
//
// Telemetry reports ONE value per element: the colour for the metric that element is
// currently painted from, in the polarity the watch ACTUALLY renders, resolved through
// line-style.renderContextFor over config-ui computeEnv — the wire packer
// (forecast-graphs/domain/graph-wire.js) resolves through resolveGraphColors, which opens with the same
// call — so a telemetry row can never disagree with the wire. Same lockstep rule as
// pressureScale above: the watch snapshot AND the Deno .strip() schema, or it is
// silently dropped.
const GRAPH_COLOR_FIELDS = ['graphMainColor', 'graphFillColor', 'graphSecondColor',
                            'nightHatchColor', 'nightDayLineColor', 'nightFillColor'];

test('graph colours report as #RRGGBB, and default while still on the built-in', () => {
  const snap = buildSettingsSnapshot({
    theme: 'dark',
    secondaryLine: 'wind',
    thirdLine: 'uv',
    gcWindLineDark: 0xFFAA00,       // moved off the built-in Yellow
    gcWindFillDark: 0x555500,       // the built-in ArmyGreen, stored concretely
    gcUvLineDark: null,             // legacy: JSON persistence turned a NaN hexToInt into null
    gcNightHatchDark: '#00AAFF'     // a fixture blob carries the hex string, not the int
    // gcWindNightDark / gcNightBoundaryDark absent entirely
  });

  assert.strictEqual(snap.graphMainColor, '#FFAA00');
  assert.strictEqual(snap.graphFillColor, 'default');
  assert.strictEqual(snap.graphSecondColor, 'default');
  assert.strictEqual(snap.nightHatchColor, '#00AAFF');
  assert.strictEqual(snap.nightDayLineColor, 'default');
  assert.strictEqual(snap.nightFillColor, 'default');
  // Never a number and never null on the wire: the ingest types these z.string(), and a
  // number-typed field would fail safeParse and 400 the WHOLE event, with no retry.
  GRAPH_COLOR_FIELDS.forEach((field) => {
    assert.strictEqual(typeof snap[field], 'string', field + ' must serialize as a string');
  });
});

// The temperature line's colors, whatever the metrics on the lines are: its own always, and the
// two it takes at the steps while Color by temperature is on.
test('the temperature line\'s colours report, below freezing and from 30 °C up only with Color by temperature on', () => {
  const report = (settings, watchInfo) => {
    const snap = buildSettingsSnapshot(settings, watchInfo || EMERY);
    return ['tempLineColor', 'tempColdColor', 'tempHotColor'].map((field) => {
      assert.ok(Object.prototype.hasOwnProperty.call(snap, field), field + ' is always a key');
      return snap[field];
    });
  };
  const PICKS = { gcTempLineDark: 0x00FF00, gcTempColdDark: '#00AAFF', gcTempHotLight: 0xFF5500 };
  assert.deepEqual(report({ theme: 'dark' }), ['default', 'default', 'default']);
  assert.deepEqual(report(Object.assign({ theme: 'dark' }, PICKS)), ['#00FF00', '#00AAFF', 'default'], 'the dark picks');
  assert.deepEqual(report(Object.assign({ theme: 'light' }, PICKS)), ['default', 'default', '#FF5500'], 'the light ones');
  assert.deepEqual(report(Object.assign({ theme: 'dark', colorByTemp: false }, PICKS)), ['#00FF00', undefined, undefined],
    'off: the line\'s own alone');
  // Nothing painted in color, nothing reported.
  assert.deepEqual(report(Object.assign({ theme: 'bw' }, PICKS)), [undefined, undefined, undefined]);
  ['diorite', 'aplite'].forEach((platform) =>
    assert.deepEqual(report(PICKS, { platform }), [undefined, undefined, undefined], platform));
});

// The whole point of the 'default' encoding: with concrete defaults there is no sentinel
// left, so "still the built-in" has to be a comparison — and it is line-style's comparison
// (graphColorIsDefault), not a hex match here. gust's dark line is the case that proves it:
// its built-in follows rainBarColor, so BOTH greys read as untouched.
test('a colour equal to the built-in reports as default, including gust either way', () => {
  const gust = (extra) => buildSettingsSnapshot(
    Object.assign({ theme: 'dark', secondaryLine: 'gust' }, extra)).graphMainColor;

  assert.strictEqual(gust({ rainBarColor: 'white', gcGustLineDark: 0xFFFFFF }), 'default');
  assert.strictEqual(gust({ rainBarColor: 'white', gcGustLineDark: 0xAAAAAA }), 'default');
  assert.strictEqual(gust({ rainBarColor: 'multicolor', gcGustLineDark: 0xFFFFFF }), 'default');
  // A real pick still reports as one — the wart is only that White and LightGray cannot be
  // pinned deliberately on this one row.
  assert.strictEqual(gust({ rainBarColor: 'white', gcGustLineDark: 0xFF0000 }), '#FF0000');
});

// gust's dark line is the ONLY colour that holds a concrete value without having been
// chosen. A metric's night tint used to be a second one: the settings page wrote each new
// fill pick into the tint key, so the report had to guess by comparing the two — and got a
// deliberately fill-coloured tint wrong. The carry is derived at resolve time now
// (line-style.js' graphNightTint), so the tint key holds a value only when someone put it
// there, and this report is a straight "is it off its built-in?" again.
test('a night tint is reported on its own key, whatever the fill did', () => {
  const tint = (extra) => buildSettingsSnapshot(
    Object.assign({ theme: 'dark', secondaryLine: 'wind', thirdLine: 'off' }, extra)).nightFillColor;

  assert.strictEqual(tint({ gcWindFillDark: 0x00AA55 }), 'default',
    'a tint still on its built-in is untouched even though the fill moved — the cascade ' +
    'that paints the night band in the fill colour is a render rule, not a pick');
  assert.strictEqual(tint({ gcWindFillDark: 0x00AA55, gcWindNightDark: 0x00AA55 }), '#00AA55',
    'a tint deliberately set to the fill colour IS a pick, and is mined as one');
  assert.strictEqual(tint({ gcWindFillDark: 0x00AA55, gcWindNightDark: 0x550055 }), '#550055',
    'a tint chosen for itself is a pick too');
  // The fill is reported on its own terms in every one of those cases.
  assert.strictEqual(buildSettingsSnapshot({ theme: 'dark', secondaryLine: 'wind',
    gcWindFillDark: 0x00AA55, gcWindNightDark: 0x00AA55 }).graphFillColor, '#00AA55');
});

// The field names are per element, but the colours are stored per METRIC: which one
// graphMainColor reports is whichever metric is currently the secondary line. The metric
// itself rides the same snapshot (secondaryLine / thirdLine), so a query can slice by it.
test('the reported colour follows the metric each element is painted from', () => {
  const blob = { theme: 'dark', gcWindLineDark: 0x0000AA, gcUvLineDark: 0xFF0000 };

  assert.strictEqual(
    buildSettingsSnapshot(Object.assign({ secondaryLine: 'wind' }, blob)).graphMainColor, '#0000AA');
  assert.strictEqual(
    buildSettingsSnapshot(Object.assign({ secondaryLine: 'uv' }, blob)).graphMainColor, '#FF0000');
  assert.strictEqual(
    buildSettingsSnapshot(Object.assign({ secondaryLine: 'wind', thirdLine: 'uv' }, blob)).graphSecondColor,
    '#FF0000');
});

// No third line, no colour in effect — sleepStartHour's rule, and it keeps 'off' installs
// out of the sample when the third line's colours are ranked.
test('graphSecondColor reports nothing when the third line is off', () => {
  const off = buildSettingsSnapshot({
    theme: 'dark', secondaryLine: 'wind', thirdLine: 'off', gcUvLineDark: 0xFF0000 });
  assert.strictEqual(off.graphSecondColor, undefined);
  // Assigned undefined, never deleted — the key must survive for the set-equality lockstep.
  assert.ok(Object.prototype.hasOwnProperty.call(off, 'graphSecondColor'),
    'graphSecondColor must still be emitted as a key');
  // The other five are unaffected by the third line.
  assert.strictEqual(off.graphMainColor, 'default');
});

test('the reported graph colour is the pick for the polarity the watch renders', () => {
  const picks = {
    secondaryLine: 'wind',
    gcWindLineDark: 0x0000AA, gcWindLineLight: 0xFF0000,
    gcWindNightDark: 0x555555, gcWindNightLight: 0xAA5500
  };
  const dark = buildSettingsSnapshot(Object.assign({ theme: 'dark' }, picks), { platform: 'basalt' });
  assert.strictEqual(dark.graphMainColor, '#0000AA');
  assert.strictEqual(dark.nightFillColor, '#555555');

  const light = buildSettingsSnapshot(Object.assign({ theme: 'light' }, picks), { platform: 'basalt' });
  assert.strictEqual(light.graphMainColor, '#FF0000');
  // The night tint is selectable in BOTH polarities — a Light pick moved off the built-in
  // opts the watch into the night re-shade it otherwise skips — so it reports on light too.
  assert.strictEqual(light.nightFillColor, '#AA5500');

  // emery is the other colour platform, and it ships the light polarity, so a light
  // install there reports its Light picks like basalt does.
  const emery = buildSettingsSnapshot(Object.assign({ theme: 'light' }, picks), { platform: 'emery' });
  assert.strictEqual(emery.graphMainColor, '#FF0000');
});

// CHANGED, deliberately, from "aplite reports its Dark picks on a light theme". That
// pinned a divergence: this file had copied line-style's effectiveTheme fold but not its
// colour-display check, so a B&W watch reported picks the wire was already resolving away
// to GColorWhite — the dashboards would have counted a pick nobody could see. Both halves
// now come from line-style.renderContextFor (over config-ui computeEnv), so a B&W watch
// reports nothing, exactly like a B&W theme below. The aplite polarity fold still matters
// and is still tested — on the wire (test/forecast-graphs/domain/graph-wire.test.js), where it changes a colour
// that is actually painted.
test('a watch with no colour display reports no graph colours at all', () => {
  const picks = {
    theme: 'light', secondaryLine: 'wind', thirdLine: 'uv',
    gcWindLineDark: 0x0000AA, gcWindLineLight: 0xFF0000,
    gcWindNightDark: 0x555555, gcWindNightLight: 0xAA5500
  };
  ['aplite', 'diorite'].forEach((platform) => {
    const snap = buildSettingsSnapshot(picks, { platform });
    GRAPH_COLOR_FIELDS.forEach((field) => {
      assert.strictEqual(snap[field], undefined,
        platform + ' paints no colour, so ' + field + ' must report nothing');
      assert.ok(Object.prototype.hasOwnProperty.call(snap, field),
        field + ' must still be emitted as a key on ' + platform);
    });
  });
});

test('a Black & White theme reports no graph colours at all', () => {
  ['bw', 'bw-light'].forEach((theme) => {
    const snap = buildSettingsSnapshot({
      theme: theme, secondaryLine: 'wind', thirdLine: 'uv',
      gcWindLineDark: 0xFFAA00, gcWindFillDark: 0xFF0000,
      gcUvLineDark: 0x00FF00, gcNightHatchDark: 0x0000AA,
      gcNightBoundaryDark: 0xAAAAAA, gcWindNightDark: 0x555555
    });
    GRAPH_COLOR_FIELDS.forEach((field) => {
      assert.strictEqual(snap[field], undefined,
        theme + ' paints no colour, so ' + field + ' must report nothing');
      // Assigned undefined, never deleted: the key must still EXIST for the
      // set-equality lockstep above, which is what catches a one-sided edit.
      assert.ok(Object.prototype.hasOwnProperty.call(snap, field),
        field + ' must still be emitted as a key on ' + theme);
    });
  });
});

// The failure the split authority produced, pinned so it cannot come back: the value
// telemetry reports for an element and the colour the wire resolves for it have to agree
// about whether the pick survived at all.
test('the reported pick agrees with the wire on every platform', () => {
  const lineStyle = require('../../../src/pkjs/forecast-graphs/domain/line-style.js');
  const computeEnv = require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv;
  const settings = { theme: 'dark', secondaryLine: 'wind', thirdLine: 'off',
                     gcWindLineDark: 0xFF0000 };
  ['basalt', 'emery', 'diorite', 'aplite'].forEach((platform) => {
    const watchInfo = { platform };
    const reported = buildSettingsSnapshot(settings, watchInfo).graphMainColor;
    const painted = lineStyle.resolveGraphColors(settings, computeEnv(watchInfo)).secondary === 0xFF0000;
    assert.strictEqual(reported === '#FF0000', painted,
      platform + ' must not report a pick the wire resolved away (or vice versa)');
  });
});

// The other half of that agreement, which only became possible once "untouched" stopped
// being a sentinel and became a comparison: telemetry saying 'default' has to mean the wire
// is painting the built-in, on the gust row where the built-in is not even a constant.
test('reporting default agrees with the wire painting the built-in', () => {
  const lineStyle = require('../../../src/pkjs/forecast-graphs/domain/line-style.js');
  const computeEnv = require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv;
  [{ rainBarColor: 'white', stored: 0xFFFFFF, builtIn: 0xAAAAAA },
   { rainBarColor: 'multicolor', stored: 0xAAAAAA, builtIn: 0xFFFFFF }].forEach((c) => {
    const settings = { theme: 'dark', secondaryLine: 'gust', thirdLine: 'off',
                       rainBarColor: c.rainBarColor, gcGustLineDark: c.stored };
    assert.strictEqual(buildSettingsSnapshot(settings, { platform: 'basalt' }).graphMainColor,
      'default', 'a gust line on either built-in reads as untouched');
    assert.strictEqual(lineStyle.resolveGraphColors(settings, computeEnv({ platform: 'basalt' })).secondary,
      c.builtIn, 'and the wire paints the rainBarColor-correct built-in, not the stored byte');
  });
});

// The ingest refuses a batch whose settings header is over MAX_SETTINGS_BYTES with a 413
// (it copies the header into every row the batch writes, so the header keeps a bound of
// its own), and a 413 is terminal: send() logs the non-2xx and nothing retries it. So the
// heaviest realistic header has to stay under the cap with room left to grow.
// Ledger (MEASURED — read the count off this test's own console line, never arithmetic):
// the emery custom-layout header was 3258 of 4096, headroom 838, when the ingest stopped
// taking the single-event shape of the apps before 1.16 (whose envelope this test had
// measured too, long past the cap by then). Dropping the fields that read the same on
// every 2.6 watch, provider (every event carries its own) and the settings page's theme,
// and adding the Weather tab's three, made it 2745 of 4096, headroom 1351. The graph
// styles (graphStyleCount, graphStyle2Hours, graphStyle3Hours; 3.0.0, emery only, the
// custom fixture's flick screens on styles 2 and 3) made it 2810 of 4096, headroom 1286.
// The rain alert's Replaces the slot and the weather condition's Look and Bold made it
// 2896 of 4096, headroom 1200. Later fields made it 3394. The Plugin value slots' count and
// icons (seven slots, one with each icon, in place of one icon) made it 3438 of 4096,
// headroom 658. Their Looks made it 3469 of 4096, headroom 627. Their Label's field and the
// Tide icon made it 3497 of 4096, headroom 599. Open-Meteo's weather model made it 3541 of 4096,
// headroom 555. Later fields made it 3694 of 4096, headroom 402. The Icon row's 41 icons (the
// fixture's eight slots on the longest names they can draw) made it 3740 of 4096, headroom 356.
// The values those slots read, the plugins and the formats (four values in each slot, each of its
// own plugin, every format between them) made it 3841 of 4096, headroom 255. The countdowns (every
// kind kept and on but the Calendar, every Look, both Show seconds that count and every Check when
// between them) made it 3997 of 4096, headroom 99. Sending a 3.5.0 feature's own settings only
// while the watch shows it (the Moon phase slot's and item's, the Plugin value slots' and the
// countdowns' but their counts) took 303 B off a new install's header (basalt 2247 to 1944, emery
// 2581 to 2278); here, which shows them all, a Moon phase slot in place of a phone battery's made
// it 3988 of 4096, headroom 108. Keeping the onDemand code at the 40 letters the dashboard reads,
// with the Moon phase item's bars in onDemandMore, made it 4006 of 4096, headroom 90. An emery with
// that slot on a made bar 4 a screen shows (a bar no status field reports) keeps every status field
// on phone_battery, a few bytes more, which fitHeader covers. The Shows of Sunrise/sunset, the
// Bold rows and the big alerts' After a flick (both countdown values and the rain alert's) made it
// 4068 of 4096, headroom 28, with the fixture's Shows on slots the Plugin value took: one slot on
// Dawn and dusk reporting, the heaviest, made it 4073 of 4096, headroom 23. The weather slots and
// the app slots (the Next event's field) made it 4094 of 4096, headroom 2. The Bold values switch in place
// of the two Bold rows the header reported (the phone battery's and the weather condition's) made it
// 4043 of 4096, headroom 53. Today's high and low on the Pebble Time 2 alone, with its own Separator
// and Show unit, and the app slots' warnings, none of which the header reports, left it at 4043 of
// 4096, headroom 53. The status slots' Icon picks, which the header doesn't report either, left it
// there. The settings page's warnings, each kind's letter with its count after it, at their longest
// (the page's 20 warnings, every kind among them: one character each), made it 4077 of 4096,
// headroom 19. The Next event slot's going, its field with it (the owner, 6 Dec), made it 4056 of
// 4096, headroom 40. Double flick to dismiss off, ',off' after both big alerts' After a flick
// fields, made it 4064 of 4096, headroom 32. A field of its own in their place (alertFlickDismiss:
// false, the After a flick fields back to their choices alone) made it 4082 of 4096, headroom 14.
// Grid lines (ADR 0013) in one number (grid: the lines and their values' choice), which the
// 14 B left could take where two fields could not, made it 4091 of 4096, headroom 5. The days
// graphs (ADR 0014) reporting their own option, 72 or 120, where forecastHours and the styles'
// lengths read 24 before (the fixture's three graphs on 5 days, the longest), made it 4094 of 4096,
// headroom 2. Daily summary (ADR 0015) reported nothing of its own then. Its fields, a number per
// screen (dailySummary0 to dailySummary2: place, days, Weather icons and Weekdays; 4 digits on every
// screen that shows it, as the fixture's three do), made it 4157, and the cap went to 4608 with
// them (handler.ts deployed first): 4157 of 4608, headroom 451. Each screen's Bold values in its
// code (10000 with it: 5 digits, as the fixture's three are) made it 4160 of 4608, headroom 448.
// Each screen's Forecast length (docs/adr/0016: graphLength0..2, the fixture's flicks at 5 days,
// its Default without the graph) in the place of forecastHours and the styles' two, which a
// style's stored length no longer says, made it 4149 of 4608, headroom 459. Each screen's graph
// display (docs/adr/0017: graphDisplay0..2, a code of 3 digits on each flick, 0 on the Default
// without the graph) in the place of the first graph's forecastAxisNumbers and grid, and on emery
// dayNightShading, made it 4145 of 4608, headroom 463. Each screen's Stack high and low in its code
// (100000 with it: 6 digits, as the fixture's three are) made it 4148 of 4608, headroom 460.
// Color by temperature (colorByTemp) with the temperature line's three colors made it 4244 of 4608,
// headroom 364.
const { fitHeader, MAX_SETTINGS_BYTES } = require('../../../src/pkjs/telemetry/application/telemetry-settings.js');

// A header past the cap would be refused whole (a 413 that nothing retries, and the fetches the
// batch reports lost), so the phone sends it without its longest text fields, the longest first,
// until it fits, and says so.
test('a header past the ingest\'s cap leaves out its longest text fields, the longest first, and says so', () => {
  const under = { provider: 'openmeteo', count: 3 };
  assert.equal(fitHeader(under), under, 'a header under the cap goes as it is');
  assert.deepEqual(under, { provider: 'openmeteo', count: 3 }, 'untouched');
  const over = { short: 'abc', long: 'l'.repeat(MAX_SETTINGS_BYTES), middle: 'm'.repeat(300), count: 3, on: true };
  const fitted = fitHeader(over);
  assert.equal(fitted, over, 'the same header, fitted in place');
  assert.deepEqual(Object.keys(fitted), ['short', 'long', 'middle', 'count', 'on', 'settingsTrimmed'],
    'every key stays: the lockstep reads the key set');
  assert.deepEqual([fitted.long, fitted.middle, fitted.short, fitted.count, fitted.on, fitted.settingsTrimmed],
    [undefined, 'm'.repeat(300), 'abc', 3, true, true], 'only as much goes as the cap needs, the longest first');
  assert.ok(JSON.stringify(fitted).length <= MAX_SETTINGS_BYTES);
  const two = fitHeader({ a: 'a'.repeat(MAX_SETTINGS_BYTES / 2), b: 'b'.repeat(MAX_SETTINGS_BYTES / 2), c: 'c'.repeat(10) });
  assert.deepEqual([two.a, two.b === undefined, two.c], [undefined, false, 'c'.repeat(10)],
    'of two as long, the one first by name goes first');
  assert.ok(JSON.stringify(two).length <= MAX_SETTINGS_BYTES);
});

// buildSettingsSnapshot hands its header to fitHeader, so no install's settings can outgrow the cap.
test('a settings snapshot past the ingest\'s cap comes out fitted', () => {
  const snap = buildSettingsSnapshot({ theme: 't'.repeat(MAX_SETTINGS_BYTES) }, { platform: 'basalt' });
  assert.equal(snap.settingsTrimmed, true, 'it says some text went');
  assert.strictEqual(snap.theme, undefined, 'the overlong text goes');
  assert.ok(JSON.stringify(snap).length <= MAX_SETTINGS_BYTES);
  assert.ok(Object.prototype.hasOwnProperty.call(snap, 'theme'), 'its key stays');
  assert.strictEqual(buildSettingsSnapshot({}, { platform: 'basalt' }).settingsTrimmed, undefined,
    'a header under the cap says nothing');
});

test('the heaviest realistic telemetry batch header stays under MAX_SETTINGS_BYTES', () => {
  const cap = Number(/const MAX_SETTINGS_BYTES = (\d+)/.exec(ingestSettingsSchema().ts)[1]);
  assert.equal(cap, 4608, 'read the cap from the function, do not pin a stale copy here');

  // The custom layout's six fields report only under layoutPreset 'custom'.
  const settings = buildSettingsSnapshot(HEAVIEST_CUSTOM, HEAVIEST_WATCH, HEAVIEST_NOW, HEAVIEST_WARNINGS);
  [0, 1, 2].forEach((i) => {
    assert.ok(settings['customView' + i] > 0, 'customView' + i + ' reports');
    assert.ok(settings['customViewExt' + i] > 0, 'customViewExt' + i + ' reports');
  });
  // "Every reported setting" is checked, not claimed: a field left out of the fixture
  // serialises as undefined and drops out of the count. Aplite's three are the only
  // fields an emery never reports, and an aplite reports far less than they add;
  // settingsTrimmed reports only on a header past the cap.
  assert.deepEqual(Object.keys(settings).filter((key) => settings[key] === undefined),
    ['dayNightShading', 'showQt', 'batteryLowOnly', 'layoutPreset', 'settingsTrimmed'],
    'a snapshot field the fixture never sets understates the ledger — set it on its longest option');
  assert.equal(settings.settingsTrimmed, undefined, 'the heaviest realistic header fits whole: nothing left out');
  assert.equal(MAX_SETTINGS_BYTES, cap, 'the phone fits its header under the cap the ingest keeps');
  assert.deepEqual([settings.graphLength0, settings.graphLength1, settings.graphLength2, settings.graphStyleCount],
    [0, 120, 120, 3], 'the screens\' lengths report, each on its longest option, 5 days, where a screen has the graph');
  assert.deepEqual([settings.graphDisplay0, settings.graphDisplay1, settings.graphDisplay2], [0, 241, 231],
    'and their displays, a code of 3 digits on each screen with the graph');
  assert.deepEqual([settings.pluginValueSlots, settings.pluginValueLooks, settings.pluginValueIcons,
    settings.pluginValueLabel],
  [HEAVIEST_PLUGIN_SLOTS.length, 'both,text,icon', ICON_NAMES.filter((name) => HEAVIEST_ICONS.includes(name)).join(','),
    false],
  'every Plugin value slot of the fixture reports, with every Look and the icons it draws, and no label: false is longer');
  assert.deepEqual([settings.pluginValueValues, settings.pluginValuePlugins, settings.pluginValueFormats],
    [HEAVIEST_PLUGIN_SLOTS.length * HEAVIEST_VALUES, HEAVIEST_PLUGIN_SLOTS.length * HEAVIEST_VALUES,
      FORMAT_CODES.join(',')], 'every value reports, each of its own plugin, with every format but Auto');
  assert.deepEqual(COUNTDOWN_FIELDS.map((key) => settings[key]),
    [countdownPlugins.KINDS.length - 1, false, 'both,text,icon', 'lastMinute,always', 'auto,schedule,always'],
    'every countdown but the Calendar reports, with every Look, both Show seconds that count and every Check when');
  assert.deepEqual([settings.countdownFlicks, settings.rainAlertFlick, settings.alertFlickDismiss],
    ['keep,icon', 'icon', false], 'and both After a flick, the rain alert\'s, and Double flick to dismiss off');
  assert.equal(settings.sunSlotShows, 'twilight', 'the Sunrise/sunset slot reports its Shows, the longest');
  assert.deepEqual([settings.dailySummary0, settings.dailySummary1, settings.dailySummary2], [112511, 111301, 113510],
    'Daily summary on every screen, each with a code of its own, each bold and stacked');
  assert.equal(settings.warnings.length, WARNINGS_MAX,
    'the page\'s warnings at their longest: as many as it lists, one character each');

  // Measured as the ingest measures it: JSON.stringify(batch.settings).length.
  const header = JSON.stringify(settings).length;
  console.log('heaviest batch settings header: ' + header + ' of ' + cap
    + ' (headroom ' + (cap - header) + ')');
  assert.ok(header <= cap, 'settings header ' + header + ' must not exceed ' + cap);
  const aplite = JSON.stringify(buildSettingsSnapshot(HEAVIEST_SETTINGS, APLITE_WATCH, HEAVIEST_NOW,
    HEAVIEST_WARNINGS)).length;
  assert.ok(aplite < header, 'the aplite header (' + aplite + ') is the lighter one');
});

// --- batching ----------------------------------------------------------------
// One event used to mean one POST (~59 edge invocations per watch per day);
// events now queue in localStorage and drain as ONE batch when the queue is
// full enough (FLUSH_AT_EVENTS) or its head old enough (FLUSH_AT_AGE_MS).
// These tests drive the real client against fake localStorage/Pebble/XHR.
const createTelemetryClient = require('../../../src/pkjs/telemetry/adapter/telemetry.js');
const { TELEMETRY_BATCH } = createTelemetryClient;
const { TELEMETRY_QUEUE_KEY, TELEMETRY_SENDING_KEY } = require('../../../src/pkjs/settings/domain/storage-keys.js');

function batchHarness() {
  createTelemetryClient._resetBatchStateForTests();
  const store = {};
  global.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  global.Pebble = {
    getAccountToken: () => 'a'.repeat(32),
    getWatchToken: () => 'w'.repeat(32),
  };
  const requests = [];
  global.XMLHttpRequest = function FakeXhr() {
    const xhr = this;
    requests.push(xhr);
    xhr.open = (method, url) => { xhr.method = method; xhr.url = url; };
    xhr.setRequestHeader = () => {};
    xhr.send = (body) => { xhr.body = JSON.parse(body); };
    xhr.respond = (status) => { xhr.status = status; xhr.onload(); };
    xhr.fail = () => xhr.onerror();
    // What the runtime does once xhr.timeout elapses with no response.
    xhr.expire = () => xhr.ontimeout();
  };
  const client = createTelemetryClient({
    endpoint: 'https://example.test/ingest', appVersion: '9.9.9', buildProfile: 'test',
  });
  const queue = () => JSON.parse(store[TELEMETRY_QUEUE_KEY] || '[]');
  const track = (over) => client.trackWeatherFetch(Object.assign({
    provider: 'dwd', success: true, settings: {}, watchInfo: { platform: 'basalt' },
  }, over || {}));
  return { store, requests, client, queue, track };
}

test('events queue as slim records and nothing sends below both flush triggers', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS - 1; i++) { h.track(); }
  assert.equal(h.requests.length, 0, 'no request before either trigger');
  const q = h.queue();
  assert.equal(q.length, TELEMETRY_BATCH.FLUSH_AT_EVENTS - 1);
  const rec = q[0];
  assert.equal(typeof rec.t, 'number', 'client timestamp on every record');
  assert.equal(rec.provider, 'dwd');
  assert.equal(rec.error, null, 'success carries a null error');
  assert.ok(!('settings' in rec) && !('watchInfo' in rec) && !('accountToken' in rec),
    'records are SLIM — the heavy header rides the envelope once');
});

test('the count trigger drains the queue as one batch envelope', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  assert.equal(h.requests.length, 1, 'exactly one batch request at the threshold');
  const body = h.requests[0].body;
  assert.equal(body.eventType, 'weather_fetch_batch');
  assert.equal(body.events.length, TELEMETRY_BATCH.FLUSH_AT_EVENTS);
  assert.equal(body.accountToken, 'a'.repeat(32));
  assert.ok(body.settings && typeof body.settings === 'object', 'settings header once');
  assert.equal(body.watchInfo.platform, 'basalt');
  h.requests[0].respond(202);
  assert.equal(h.queue().length, 0, 'the ACK clears the sent head');
});

test('an ACK removes exactly the sent head — events queued mid-flight survive', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  // A fetch completes while the batch is in flight (no second request opens —
  // one batch in flight at a time, or the same head would post twice).
  h.track({ provider: 'openmeteo' });
  assert.equal(h.requests.length, 1, 'no concurrent second batch');
  h.requests[0].respond(202);
  const q = h.queue();
  assert.equal(q.length, 1, 'the mid-flight event survives the splice');
  assert.equal(q[0].provider, 'openmeteo');
});

test('a failed send keeps the queue but backs off — no per-fetch retry storm', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  h.requests[0].respond(500);
  assert.equal(h.queue().length, TELEMETRY_BATCH.FLUSH_AT_EVENTS, '5xx keeps the head');
  h.track();
  h.track();
  assert.equal(h.requests.length, 1,
    'tracks inside the backoff window must NOT retry — that would restore the '
    + 'one-POST-per-fetch rate against a struggling endpoint');
  createTelemetryClient._resetBatchStateForTests();   // the backoff window elapses
  h.track();
  assert.equal(h.requests.length, 2, 'after the backoff the next track retries');
  h.requests[1].fail();
  assert.equal(h.queue().length, TELEMETRY_BATCH.FLUSH_AT_EVENTS + 3, 'network error keeps it too');
  createTelemetryClient._resetBatchStateForTests();
  h.track();
  h.requests[2].respond(400);
  assert.equal(h.queue().length, 0, 'a 400 would fail identically forever — dropped');
});

test('the age trigger flushes a short queue once its head is old enough', () => {
  const h = batchHarness();
  const old = { t: Date.now() - TELEMETRY_BATCH.FLUSH_AT_AGE_MS - 1000, provider: 'dwd',
    success: true, error: null, countryCode: null, usedGpsCache: false,
    gpsErrorCode: null, locationMode: null, durationMs: null, attempt: null };
  h.store[TELEMETRY_QUEUE_KEY] = JSON.stringify([old]);
  h.track();
  assert.equal(h.requests.length, 1, 'an old head flushes without the count trigger');
  assert.equal(h.requests[0].body.events.length, 2);
});

test('stale events beyond the 72h clamp window are dropped, never sent', () => {
  const h = batchHarness();
  const stale = { t: Date.now() - TELEMETRY_BATCH.MAX_EVENT_AGE_MS - 1000, provider: 'dwd',
    success: true, error: null, countryCode: null, usedGpsCache: false,
    gpsErrorCode: null, locationMode: null, durationMs: null, attempt: null };
  h.store[TELEMETRY_QUEUE_KEY] = JSON.stringify([stale]);
  h.track();
  assert.equal(h.requests.length, 0, 'one fresh event alone meets no trigger');
  assert.equal(h.queue().length, 1, 'the stale record is gone, the fresh one queued');
});

test('the queue is bounded — oldest events drop past MAX_QUEUE_EVENTS', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.MAX_QUEUE_EVENTS + 30; i++) {
    h.track();
    // Answer every flush with a retryable failure so the queue keeps growing.
    if (h.requests.length && !h.requests[h.requests.length - 1].status) {
      h.requests[h.requests.length - 1].respond(500);
    }
  }
  assert.ok(h.queue().length <= TELEMETRY_BATCH.MAX_QUEUE_EVENTS,
    'queue stays bounded at ' + TELEMETRY_BATCH.MAX_QUEUE_EVENTS);
});

test('a flush never posts more than the ingest batch cap', () => {
  const h = batchHarness();
  const now = Date.now();
  const many = [];
  for (let i = 0; i < TELEMETRY_BATCH.MAX_BATCH_EVENTS + 40; i++) {
    many.push({ t: now - i, provider: 'dwd', success: true, error: null,
      countryCode: null, usedGpsCache: false, gpsErrorCode: null,
      locationMode: null, durationMs: null, attempt: null });
  }
  h.store[TELEMETRY_QUEUE_KEY] = JSON.stringify(many);
  h.track();
  assert.equal(h.requests[0].body.events.length, TELEMETRY_BATCH.MAX_BATCH_EVENTS,
    'the batch is capped; the remainder drains on later flushes');
});

test('client batch cap and ingest z.array max are in lockstep', () => {
  const fs = require('fs');
  const path = require('path');
  const ts = fs.readFileSync(
    path.resolve(__dirname, '..', '..', '..', 'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  assert.match(ts, /eventType: z\.literal\("weather_fetch_batch"\)/,
    'ingest accepts the batch shape');
  const cap = Number(/const MAX_BATCH_EVENTS = (\d+)/.exec(ts)[1]);
  assert.equal(cap, TELEMETRY_BATCH.MAX_BATCH_EVENTS,
    'a batch the client sends must never exceed what the ingest accepts');
  const age = Number(/const MAX_BATCH_EVENT_AGE_MS = (\d+) \* 60 \* 60 \* 1000/.exec(ts)[1]);
  assert.equal(age * 60 * 60 * 1000, TELEMETRY_BATCH.MAX_EVENT_AGE_MS,
    'the client drop window matches the ingest clamp window');
});

test('the heaviest batch envelope stays under the ingest batch body cap', () => {
  const fs = require('fs');
  const path = require('path');
  const ts = fs.readFileSync(
    path.resolve(__dirname, '..', '..', '..', 'supabase', 'functions', 'telemetry-ingest', 'handler.ts'), 'utf8');
  const cap = Number(/const MAX_BATCH_BODY_BYTES = (\d+)/.exec(ts)[1]);
  const events = [];
  for (let i = 0; i < TELEMETRY_BATCH.MAX_BATCH_EVENTS; i++) {
    events.push({ t: Date.now(), provider: 'openweathermap', success: false,
      error: 'e'.repeat(512), countryCode: 'DEU', usedGpsCache: true,
      gpsErrorCode: 2, locationMode: 'manual_coordinates', durationMs: 999999,
      attempt: 99 });
  }
  const envelope = {
    eventType: 'weather_fetch_batch',
    accountToken: 'a'.repeat(64), watchToken: 'b'.repeat(64),
    appVersion: '10.10.10', buildProfile: 'release',
    watchInfo: { platform: 'basalt', model: 'qemu_platform_basalt', language: 'en_US',
      firmware: { major: 4, minor: 4, patch: 4, suffix: 'beta10' } },
    // The largest header the ingest takes (MAX_SETTINGS_BYTES, the header test
    // above), whatever the heaviest snapshot measures today.
    settings: { pad: 'x'.repeat(Number(/const MAX_SETTINGS_BYTES = (\d+)/.exec(ts)[1])) },
    events,
  };
  const bytes = Buffer.byteLength(JSON.stringify(envelope));
  console.log('heaviest batch envelope: ' + bytes + ' B of ' + cap
    + ' B (headroom ' + (cap - bytes) + ')');
  assert.ok(bytes < cap, 'heaviest batch ' + bytes + ' B must stay under ' + cap + ' B');
});

test('records carry a unique id — what the ACK removes by', () => {
  const h = batchHarness();
  h.track(); h.track();
  const q = h.queue();
  assert.equal(typeof q[0].id, 'string');
  assert.notEqual(q[0].id, q[1].id, 'same-millisecond fetches must not collide');
});

test('ACK at the 200-cap removes ONLY the sent records (identity, not position)', () => {
  // The review-confirmed race: a full queue, a batch in flight, and a track
  // whose cap-splice drops a HEAD record that IS in the flight. A count-based
  // splice then destroyed one unsent record per mid-flight track.
  const h = batchHarness();
  const now = Date.now();
  const full = [];
  for (let i = 0; i < TELEMETRY_BATCH.MAX_QUEUE_EVENTS; i++) {
    full.push({ id: 'p' + i, t: now - (TELEMETRY_BATCH.MAX_QUEUE_EVENTS - i), provider: 'dwd',
      success: true, error: null, countryCode: null, usedGpsCache: false,
      gpsErrorCode: null, locationMode: null, durationMs: null, attempt: null });
  }
  h.store[TELEMETRY_QUEUE_KEY] = JSON.stringify(full);
  h.track();                       // opens the flight; cap drops p0 first
  assert.equal(h.requests.length, 1);
  const sentIds = h.requests[0].body.events.map((e) => e.id);
  h.track();                       // mid-flight: cap drops another head record
  h.requests[0].respond(202);
  const left = h.queue().map((r) => r.id);
  sentIds.forEach((id) => assert.ok(left.indexOf(id) === -1, id + ' was sent and must be gone'));
  left.forEach((id) => assert.ok(sentIds.indexOf(id) === -1,
    id + ' was never sent and must survive the ACK'));
});

test('a mark left by a session that died mid-send drops those records instead of resending', () => {
  const h = batchHarness();
  const now = Date.now();
  const rec = (id) => ({ id, t: now - 1000, provider: 'dwd', success: true, error: null,
    countryCode: null, usedGpsCache: false, gpsErrorCode: null, locationMode: null,
    durationMs: null, attempt: null });
  h.store[TELEMETRY_QUEUE_KEY] = JSON.stringify([rec('dead1'), rec('dead2'), rec('kept')]);
  h.store[TELEMETRY_SENDING_KEY] = JSON.stringify({ ids: ['dead1', 'dead2'] });
  h.track();
  assert.equal(h.requests.length, 0, 'two survivors meet no flush trigger');
  const ids = h.queue().map((r) => r.id);
  assert.ok(ids.indexOf('dead1') === -1 && ids.indexOf('dead2') === -1,
    'unknown-outcome records are dropped — a resend would duplicate rows server-side');
  assert.ok(ids.indexOf('kept') !== -1, 'unmarked records survive');
  assert.equal(h.store[TELEMETRY_SENDING_KEY], undefined, 'the mark is cleared');
});

test('a flush writes the mark before the POST and clears it on the outcome', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  const mark = JSON.parse(h.store[TELEMETRY_SENDING_KEY]);
  assert.equal(mark.ids.length, TELEMETRY_BATCH.FLUSH_AT_EVENTS, 'mark covers the flight');
  h.requests[0].respond(202);
  assert.equal(h.store[TELEMETRY_SENDING_KEY], undefined, 'cleared on ACK');
});

test('creating a disabled client purges any parked queue', () => {
  const h = batchHarness();
  h.track(); h.track();
  assert.equal(h.queue().length, 2);
  createTelemetryClient({ enabled: false, endpoint: 'https://example.test/ingest' });
  assert.equal(h.store[TELEMETRY_QUEUE_KEY], undefined,
    'the user turned telemetry off — pending events are purged, not parked');
});

test('a POST that never answers times out, releases the latch and backs off', () => {
  // A stalled network (no response, no error) used to hold the flush latch for
  // the whole PKJS session: no XHR timeout, and only onload/onerror cleared it.
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  assert.equal(h.requests.length, 1);
  const xhr = h.requests[0];
  assert.equal(xhr.timeout, TELEMETRY_BATCH.XHR_TIMEOUT_MS, 'the batch POST carries a timeout');
  assert.ok(xhr.timeout >= 20 * 1000,
    'generous enough for an edge-function cold start — a premature timeout re-POSTs a stored batch');
  assert.equal(typeof xhr.ontimeout, 'function', 'and a handler for it');
  xhr.expire();
  assert.equal(h.store[TELEMETRY_SENDING_KEY], undefined, 'the mark clears on the timeout');
  assert.equal(h.queue().length, TELEMETRY_BATCH.FLUSH_AT_EVENTS, 'nothing is dropped — it retries');
  h.track();
  assert.equal(h.requests.length, 1, 'a timeout backs off like onerror — no per-fetch retry');
  createTelemetryClient._resetBatchStateForTests();   // the backoff window elapses
  h.track();
  assert.equal(h.requests.length, 2, 'the latch is free — the next window flushes again');
  h.requests[1].respond(202);
  assert.equal(h.queue().length, 0);
});

test('a synchronous XHR throw releases the latch and backs off instead of wedging the session', () => {
  const h = batchHarness();
  const RealXhr = global.XMLHttpRequest;
  global.XMLHttpRequest = function ThrowingXhr() {
    this.open = () => {}; this.setRequestHeader = () => {};
    this.send = () => { throw new Error('boom'); };
  };
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  assert.equal(h.queue().length, TELEMETRY_BATCH.FLUSH_AT_EVENTS, 'nothing lost on the throw');
  assert.equal(h.store[TELEMETRY_SENDING_KEY], undefined, 'mark cleared on the throw');
  global.XMLHttpRequest = RealXhr;
  createTelemetryClient._resetBatchStateForTests();   // backoff elapses
  h.track();
  assert.equal(h.requests.length, 1, 'the latch is free — the next window flushes normally');
  h.requests[0].respond(202);
});

// --- settings-page triggers ----------------------------------------------------
// A new watch that left before its first ~12 h batch was never counted. A Save
// now sends at once until the install has reported; opening the settings sends
// once per UTC day after that. Both keep every other flush check.
const { TELEMETRY_REPORTED_KEY, TELEMETRY_OPEN_SEND_DAY_KEY } = require('../../../src/pkjs/settings/domain/storage-keys.js');
const PAGE_CONTEXT = { settings: { startOnWeatherTab: true, healthMode: 'all' },
  watchInfo: { platform: 'emery', model: 'pebble_time_2', language: 'de_DE' } };

/** A client made the way the Save makes one: fresh, nothing tracked through it. */
function saveClient() {
  return createTelemetryClient({
    endpoint: 'https://example.test/ingest', appVersion: '9.9.9', buildProfile: 'test',
  });
}

test('a Save on a never-reported install sends the queue at once, headed by the page settings', () => {
  const h = batchHarness();
  h.track();
  assert.equal(h.requests.length, 0);
  saveClient().onSettingsSaved(PAGE_CONTEXT);
  assert.equal(h.requests.length, 1, 'one event is enough');
  const body = h.requests[0].body;
  assert.equal(body.events.length, 1);
  assert.equal(body.settings.startOnWeatherTab, true,
    'the recreated client has tracked nothing: an empty header would replace the newest settings');
  assert.equal(body.settings.healthMode, 'all');
  assert.equal(body.watchInfo.platform, 'emery');
  assert.equal(h.store[TELEMETRY_REPORTED_KEY], undefined, 'not reported before the ACK');
  h.requests[0].respond(202);
  assert.equal(h.store[TELEMETRY_REPORTED_KEY], '1');
  assert.equal(h.queue().length, 0);
  h.track();
  saveClient().onSettingsSaved(PAGE_CONTEXT);
  assert.equal(h.requests.length, 1, 'once reported, a Save waits for the regular triggers');
});

test('a Save with nothing queued yet sends with the next fetch, then the owed report is settled', () => {
  const h = batchHarness();
  h.client.onSettingsSaved(PAGE_CONTEXT);
  assert.equal(h.requests.length, 0, 'an empty queue sends nothing');
  h.track();
  assert.equal(h.requests.length, 1, 'the next track sends the owed report');
  h.requests[0].respond(202);
  h.track();
  h.track();
  assert.equal(h.requests.length, 1, 'back to the regular triggers');
});

test('an owed report the ingest refuses is not forced again', () => {
  const h = batchHarness();
  h.track();
  h.client.onSettingsSaved(PAGE_CONTEXT);
  h.requests[0].respond(400);
  assert.equal(h.store[TELEMETRY_REPORTED_KEY], undefined, 'a 4xx is no report');
  h.track();
  h.track();
  assert.equal(h.requests.length, 1, 'forcing it again would POST on every fetch');
});

test('a failed owed report retries after the backoff, not on every fetch', () => {
  const h = batchHarness();
  h.track();
  h.client.onSettingsSaved(PAGE_CONTEXT);
  h.requests[0].respond(503);
  h.track();
  assert.equal(h.requests.length, 1, 'inside the backoff');
  const realNow = Date.now;
  Date.now = () => realNow() + TELEMETRY_BATCH.RETRY_BACKOFF_MS + 1000;
  try {
    h.track();
  } finally {
    Date.now = realNow;
  }
  assert.equal(h.requests.length, 2, 'still owed once the backoff is over');
  assert.equal(h.requests[1].body.events.length, 3);
});

test('a Save while a batch is in flight sends no second one', () => {
  const h = batchHarness();
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  h.track();
  saveClient().onSettingsSaved(PAGE_CONTEXT);
  assert.equal(h.requests.length, 1, 'the latch holds');
  h.requests[0].respond(202);
  h.track();
  assert.equal(h.requests.length, 1, 'the accepted batch settled the report');
});

test('opening the settings sends nothing before the install has reported', () => {
  const h = batchHarness();
  h.track();
  h.client.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 0, 'a new user is never sent before seeing the toggle');
  assert.equal(h.store[TELEMETRY_OPEN_SEND_DAY_KEY], undefined);
});

test('once reported, the first settings open of a UTC day sends the queue', () => {
  const h = batchHarness();
  h.store[TELEMETRY_REPORTED_KEY] = '1';
  h.track();
  saveClient().onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].body.settings.startOnWeatherTab, true, 'headed by the page settings');
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(h.store[TELEMETRY_OPEN_SEND_DAY_KEY], today);
  h.requests[0].respond(202);
  h.track();
  h.client.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 1, 'the second open that day sends nothing');
  h.store[TELEMETRY_OPEN_SEND_DAY_KEY] = '2000-01-01';
  h.client.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 2, 'a new day, a new send');
});

test('an open that sends nothing does not use up the day', () => {
  const h = batchHarness();
  h.store[TELEMETRY_REPORTED_KEY] = '1';
  h.client.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.store[TELEMETRY_OPEN_SEND_DAY_KEY], undefined, 'empty queue');
  for (let i = 0; i < TELEMETRY_BATCH.FLUSH_AT_EVENTS; i++) { h.track(); }
  h.track();
  h.client.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 1, 'a batch is in flight');
  assert.equal(h.store[TELEMETRY_OPEN_SEND_DAY_KEY], undefined, 'in flight');
  h.requests[0].respond(202);
  h.client.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 2, 'the event queued mid-flight goes on the next open');
});

test('a disabled client sends nothing on Save or open', () => {
  const h = batchHarness();
  h.track();
  const off = createTelemetryClient({ enabled: false, endpoint: 'https://example.test/ingest' });
  off.onSettingsSaved(PAGE_CONTEXT);
  h.store[TELEMETRY_REPORTED_KEY] = '1';
  off.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 0, 'telemetry turned off on the Save itself sends nothing');
  const noEndpoint = createTelemetryClient({ endpoint: '' });
  noEndpoint.onSettingsSaved(PAGE_CONTEXT);
  noEndpoint.onSettingsOpened(PAGE_CONTEXT);
  assert.equal(h.requests.length, 0);
});

/**
 * A client made the way index.js makes one, whose warnings hook answers `answer`.
 * @param {function(Object, Object, number): ?Array<Object>} answer The hook.
 * @returns {Object} The client.
 */
function warningsClient(answer) {
  return createTelemetryClient({
    endpoint: 'https://example.test/ingest', appVersion: '9.9.9', buildProfile: 'test', warnings: answer,
  });
}

// The header's warnings field comes from the client's warnings hook (index.js: warnings-store.js
// listNow), asked with the settings and the watch the header is built from.
test('the header counts the warnings the hook says the page would list, for the header\'s own settings', () => {
  const h = batchHarness();
  const asked = [];
  const client = warningsClient((settings, watchInfo, now) => {
    asked.push({ settings: settings, watchInfo: watchInfo, now: typeof now });
    return [listed('keyMissing', 0), listed('pluginGone', 1), listed('pluginGone', 2)];
  });
  client.onSettingsSaved(PAGE_CONTEXT);
  assert.equal(h.requests.length, 0, 'nothing queued yet');
  const fetched = { provider: 'dwd', success: true, settings: { healthMode: 'off' }, watchInfo: { platform: 'diorite' } };
  client.trackWeatherFetch(fetched);
  assert.equal(h.requests.length, 1, 'the owed report goes with the fetch');
  assert.equal(h.requests[0].body.settings.warnings, 'kg2');
  assert.deepEqual(asked[asked.length - 1], { settings: fetched.settings, watchInfo: fetched.watchInfo, now: 'number' },
    'the fetch\'s header: its settings and its watch');
  assert.deepEqual(asked[0], { settings: PAGE_CONTEXT.settings, watchInfo: PAGE_CONTEXT.watchInfo, now: 'number' },
    'and the Save\'s before it');
});

// The hook reads the phone's storage and its plugins (warnings-store.js listNow): a client that sends
// nothing, turned off or without an endpoint, never asks it.
test('a disabled client never asks the warnings hook', () => {
  const h = batchHarness();
  let asked = 0;
  const hook = () => { asked += 1; return [listed('keyMissing', 0)]; };
  const fetched = { provider: 'dwd', success: true, settings: { healthMode: 'off' }, watchInfo: { platform: 'basalt' } };
  [{ enabled: false, endpoint: 'https://example.test/ingest' }, { endpoint: '' }].forEach((options) => {
    const off = createTelemetryClient(Object.assign({ warnings: hook }, options));
    off.onSettingsSaved(PAGE_CONTEXT);
    off.trackWeatherFetch(fetched);
    h.store[TELEMETRY_REPORTED_KEY] = '1';
    off.onSettingsOpened(PAGE_CONTEXT);
    delete h.store[TELEMETRY_REPORTED_KEY];
  });
  assert.equal(asked, 0, 'not asked');
  assert.equal(h.requests.length, 0, 'and nothing sent');
  // Premise: an enabled client asks it.
  warningsClient(hook).onSettingsSaved(PAGE_CONTEXT);
  assert.equal(asked, 1);
});

test('a hook that fails leaves the warnings out of the header, never the batch, and logs no word of it', () => {
  const h = batchHarness();
  h.track();
  const logged = [];
  const log = console.log;
  console.log = (line) => { logged.push(String(line)); };
  try {
    warningsClient(() => { throw new Error('itemGone:statusTopMid:0 Stocks AAPL'); }).onSettingsSaved(PAGE_CONTEXT);
  } finally {
    console.log = log;
  }
  assert.equal(h.requests.length, 1, 'the batch goes');
  assert.equal(h.requests[0].body.settings.warnings, undefined, 'without the warnings field');
  assert.equal(h.requests[0].body.settings.healthMode, 'all', 'with the rest of the header');
  assert.ok(logged.some((line) => line.indexOf('warnings') !== -1), 'it says the warnings went uncounted');
  ['Stocks', 'AAPL', 'statusTopMid'].forEach((word) => assert.ok(logged.every((line) => line.indexOf(word) === -1), word));
  const plain = batchHarness();
  plain.track();
  saveClient().onSettingsSaved(PAGE_CONTEXT);
  assert.equal(plain.requests[0].body.settings.warnings, undefined, 'and a client without the hook has no field');
});

test('a clock-step durationMs queues as null; a real one as-is', () => {
  // durationMs is wall-clock (Date.now() - fetchStart), so a clock step inside a
  // fetch makes it huge or negative. Queued raw, a forward step past int4
  // (~1.7e12 after an RTC reset + network-time sync) 500'd the ingest insert and
  // wedged the queue head for 72 h; a backward step 400'd the whole batch.
  const h = batchHarness();
  const max = TELEMETRY_BATCH.MAX_DURATION_MS;
  [2300, 1700000000000, -8000, max + 1, max, 1234.9, NaN, Infinity, '1500', undefined]
    .forEach((durationMs) => h.track({ durationMs }));
  assert.deepEqual(h.queue().map((r) => r.durationMs),
    [2300, null, null, null, max, 1234, null, null, null, null]);
  assert.ok(max <= 2147483647, 'the phone-side bound sits inside the int4 column');
});

// The weather alerts: each metric alert's look, Days and tomorrow mark as one ten-letter
// code in the On demand order, and the rain alert's look — both what the watch is sent,
// never undefined: the code comes from the alert bake's own calls (a placed alert is on,
// read for THIS watch) and the look resolves like the blob byte, so an absent key
// reports the default in effect.
const { placedOnly } = require('../../helpers/on-demand.js');

test('the weather alerts report alerts and rainAlertDisplay', () => {
  const fresh = buildSettingsSnapshot({});
  assert.equal(fresh.alerts, 'VrVrVro-Vr',
    'untouched: the default ticks place gust, UV, AQI and wind, printing the value (Icon + value) and'
    + ' looking ahead with the »');
  assert.equal(fresh.rainAlertDisplay, 'text', 'no look stored: the countdown text');
  assert.ok(!('alertKinds' in fresh) && !('alertValueKinds' in fresh),
    'the two comma lists the code replaced are gone');
  assert.ok(!('alertBars' in fresh) && !('alertRain' in fresh), 'the retired placement and rain switch');

  const none = buildSettingsSnapshot(placedOnly([], { alertUvDisplay: 'value',
    alertUvDays: 'tomorrow', alertUvNextDayMark: 'star', rainAlertDisplay: 'text' }));
  assert.equal(none.alerts, 'o-o-o-o-o-', 'an unplaced alert\'s Look, Days and mark do not count');
  assert.equal(none.rainAlertDisplay, 'text');

  // A placed alert with nothing else stored looks ahead with the »: the contract's
  // defaults (alertDays 'tomorrow', alertNextDayMark 'raquo'), the ones it bakes with.
  const some = buildSettingsSnapshot(placedOnly(['aqi', 'uv'], { alertAqiDisplay: 'value',
    alertUvDisplay: 'icon', rainAlertDisplay: 'minutes' }));
  assert.equal(some.alerts, 'o-IrVro-o-', 'the On demand order, whatever the key order');
  assert.equal(some.rainAlertDisplay, 'minutes');

  // Days Today: lower case and no mark, whatever mark is stored (the bake never
  // reads it). An unknown Days or mark reports the default the bake reads.
  assert.equal(buildSettingsSnapshot(placedOnly(['uv', 'gust'], { alertUvDays: 'today', alertUvNextDayMark: 'gt',
    alertUvDisplay: 'icon', alertGustDisplay: 'value', alertGustDays: 'today' })).alerts, 'v-i-o-o-o-');
  assert.equal(buildSettingsSnapshot(placedOnly(['uv', 'wind', 'gust', 'aqi', 'pollen'], {
    alertUvNextDayMark: 'gt', alertWindNextDayMark: 'plus', alertGustNextDayMark: 'star',
    alertAqiNextDayMark: 'none', alertPollenDays: 'bogus', alertPollenNextDayMark: 'bogus' })).alerts,
  'VsVgVnVrVp', 'no Look stored: Icon + value, the default');
  // A known aplite has no On demand: nothing is placed there.
  assert.equal(buildSettingsSnapshot({}, { platform: 'aplite' }).alerts, 'o-o-o-o-o-');
});

// The alerts code against the contract: each letter pair is the alert bake's own
// reading of that alert — its placement, Look, Days and mark — across the whole matrix.
test('alerts agrees with the bake\'s reading of every alert setting', () => {
  const th = require('../../../src/pkjs/alerts/domain/status-thresholds.js');
  const MARK = { raquo: 'r', gt: 'g', plus: 'p', star: 's', none: 'n' };
  const at = th.ALERT_KINDS.findIndex((a) => a.code === 'wind') * 2;
  [undefined, 'wind', ''].forEach((items) => [undefined, 'icon', 'value'].forEach((look) =>
    [undefined, 'today', 'tomorrow', 'bogus'].forEach((days) =>
      [undefined, 'raquo', 'gt', 'plus', 'star', 'none', 'bogus'].forEach((mark) => {
        const s = { alertWindDisplay: look, alertWindDays: days, alertWindNextDayMark: mark };
        if (items !== undefined) { s.statusTopOnDemandRightItems = items; }
        const pair = buildSettingsSnapshot(s).alerts.slice(at, at + 2);
        let want = 'o-';
        if (th.alertOn(s, 'wind')) {
          // The bake shows the value unless the Look is Icon (absent: Icon + value).
          const l = s.alertWindDisplay === 'icon' ? 'i' : 'v';
          want = th.alertDays(s, 'wind') === 'tomorrow'
            ? l.toUpperCase() + MARK[th.alertNextDayMark(s, 'wind')] : l + '-';
        }
        assert.equal(pair, want, JSON.stringify(s));
      }))));
  assert.deepEqual(Object.keys(MARK), th.ALERT_NEXT_DAY_MARKS, 'every mark has its letter here');
});

// The rain look reported is the one the watch draws: the blob's alerts byte and the
// report both resolve through rainAlert, so an unknown value cannot read as a
// look the watch never got.
test('rainAlertDisplay agrees with the rain look the blob sends', () => {
  const thresholds = require('../../../src/pkjs/alerts/domain/status-thresholds.js');
  const wire = require('../../../src/pkjs/alerts/domain/status-wire.js');
  [undefined, 'text', 'icon', 'minutes', 'bogus', 3].forEach((look) => {
    const settings = { rainAlertDisplay: look };
    const reported = buildSettingsSnapshot(settings).rainAlertDisplay;
    assert.strictEqual(thresholds.RAIN_DISPLAY[reported],
      wire.buildSettingsBlob(settings)[wire.ALERTS_OFFSET] & 3, String(look));
  });
  assert.equal(buildSettingsSnapshot({ rainAlertDisplay: 'bogus' }).rainAlertDisplay, 'text');
});

// warnLooks and the alerts code's marks spell each value by its FIRST LETTER, so two
// values of one vocabulary sharing an initial would read as one value in the
// dashboards. A new look or mark that collides needs a new code, not a charAt(0). (The
// alerts code's '-' and its looks' o/i/v are fixed letters.)
test('the one-letter codes are unambiguous: first letters are unique per vocabulary', () => {
  const thresholds = require('../../../src/pkjs/alerts/domain/status-thresholds.js');
  [['WARN_LOOKS', Object.keys(thresholds.WARN_LOOKS)],
    ['ALERT_NEXT_DAY_MARKS', thresholds.ALERT_NEXT_DAY_MARKS]
  ].forEach((row) => {
    const initials = row[1].map((v) => v.charAt(0));
    assert.ok(initials.indexOf('-') === -1, row[0] + ': no value may start with the no-mark dash');
    assert.ok(initials.length >= 3, row[0] + ' has its values');
    assert.deepEqual(initials.filter((c, i) => initials.indexOf(c) !== i), [],
      row[0] + ' values must not share a first letter: ' + row[1].join(', '));
  });
});

// The warn box per paired kind: one letter per kind in wire order, RESOLVED with the
// platform default — fill on a colour watch, outline on B&W and for the goal kinds.
test('warnLooks reports the resolved warn look per paired kind', () => {
  assert.equal(buildSettingsSnapshot({}).warnLooks, 'ffffooof',
    'untouched colour watch (watchInfo absent reads as basalt)');
  assert.equal(buildSettingsSnapshot({}, { platform: 'diorite' }).warnLooks, 'oooooooo',
    'untouched B&W watch: outline everywhere');
  assert.equal(buildSettingsSnapshot({ threshAqiWarnLook: 'none', threshStepsWarnLook: 'fill',
    threshUvWarnLook: 'outline' }, { platform: 'emery' }).warnLooks, 'nffffooo');
  assert.equal(buildSettingsSnapshot({ threshWindWarnLook: 'bogus' }).warnLooks, 'ffffooof',
    'an unknown value reports the default the watch draws');
});
