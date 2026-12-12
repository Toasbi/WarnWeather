'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { installFakeStorage, COLORS } = require('../../helpers/clay-harness.js');

test('seedDefaults writes defaults when none stored', () => {
  installFakeStorage();
  // Reload against the freshly-installed storage rather than relying on this
  // being the first require of the module in the process (the other tests below
  // already do this) — otherwise a shared-process test run that loaded
  // clay-settings earlier hands back a stale module bound to another store.
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.provider, 'wunderground');
  assert.equal(read.colorSunday, COLORS.folly);
});

test('seedDefaults backfills missing keys without clobbering set ones', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['clay-settings'] = JSON.stringify({ provider: 'dwd' });
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.provider, 'dwd');          // preserved
  assert.equal(read.temperatureUnits, 'c');     // backfilled
});

// 2.2.0 changed four defaults: Bluetooth vibrate on, wind and gusts on the Both pair
// without a unit. A fresh install takes them; an existing install keeps its look.
const CHANGED_222 = ['vibe', 'windSlotDisplay', 'gustSlotDisplay', 'windSlotUnit', 'gustSlotUnit'];
// 2.6.0 changed four more: a new install starts on the Default screen alone (the rain alert's
// radar, no health) and 2.6's Clean graph (no third line, the high and low on the graph).
const CHANGED_260 = ['radarMode', 'healthMode', 'thirdLine', 'forecastAxisNumbers'];
// Then that graph's length: a new install looks as far ahead as the feed reaches (emery's
// long span; every other watch draws 24 hours whatever the key holds).
const CHANGED_SPAN = ['forecastHours'];
// Then Bold values (11 Dec): a new install prints its values bold, an existing one keeps them
// regular.
const CHANGED_BOLD = ['statusBoldAll'];
// Then the rain radar's Bars from (11 Dec): a new install hangs its bars from the top, an existing
// one keeps them standing on the bottom.
const CHANGED_RADAR = ['radarBarFrom'];
// Then Chance of rain's colours on the dark theme (12 Dec): a new install draws a Cyan line over a
// Duke blue fill, Oxford blue at night; an existing one keeps the Picton blue, Cobalt blue and Duke
// blue it drew.
const CHANGED_PRECIP = ['gcPrecipLineDark', 'gcPrecipFillDark', 'gcPrecipNightDark'];
const CHANGED = CHANGED_222.concat(CHANGED_260, CHANGED_SPAN, CHANGED_BOLD, CHANGED_RADAR, CHANGED_PRECIP);

test('a fresh install seeds the 2.2.0 defaults: vibrate on, wind and gusts on Both without a unit', () => {
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.strictEqual(read.vibe, true);
  assert.equal(read.windSlotDisplay, 'both');
  assert.equal(read.gustSlotDisplay, 'both');
  assert.strictEqual(read.windSlotUnit, false);
  assert.strictEqual(read.gustSlotUnit, false);
  assert.strictEqual(read.windSlotDirection, true, 'the wind arrow stays on');
  assert.strictEqual(read.gustSlotDirection, false, 'the gust arrow stays off');
});

test('an existing install missing a changed key backfills its old look, not the new default', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  // A blob from before the keys existed (or one a hand edit thinned out).
  store['clay-settings'] = JSON.stringify({ provider: 'dwd' });
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.strictEqual(read.vibe, false);
  assert.equal(read.windSlotDisplay, 'current');
  assert.equal(read.gustSlotDisplay, 'current');
  assert.strictEqual(read.windSlotUnit, true, 'wind printed kph before the toggle');
  assert.strictEqual(read.gustSlotUnit, true);
  assert.strictEqual(read.pressureSlotUnit, true, 'an unchanged default backfills as before');
  assert.deepEqual(Object.keys(claySettings.upgradeBackfill()).sort(), CHANGED.slice().sort(),
    'exactly the changed defaults backfill a legacy value');
});

test('a fresh install starts on the Default screen alone, the rain alert on, and 2.6\'s Clean graph', () => {
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const M = require('../../../src/pkjs/layout/domain/screens.js');
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.deepEqual([read.radarMode, read.healthMode, read.thirdLine, read.forecastAxisNumbers],
    ['countdown', 'off', 'off', 'graph']);
  assert.equal(read.forecastHours, '48', 'the new install\'s long span (emery\'s; dormant elsewhere)');
  assert.strictEqual(read.statusBoldAll, true, 'a new install prints its values bold');
  assert.equal(read.radarBarFrom, 'top', 'a new install\'s rain radar hangs its bars from the top (the owner, 11 Dec)');
  assert.deepEqual([read.gcPrecipLineDark, read.gcPrecipFillDark, read.gcPrecipNightDark], [0x00FFFF, 0x0000AA, 0x000055],
    'a new install\'s Chance of rain on the dark theme: Cyan over Duke blue, Oxford blue at night (the owner, 12 Dec)');
  const env = { platform: 'basalt', radar: true, health: true, onDemand: true };
  assert.equal(VC.resolveViewCycle(read, env).length, 1, 'the Default screen alone');
  assert.deepEqual(M.screensOf(read, env), [[{ k: 'strip' }, { k: 'cal', rows: '2' }, { k: 'clock' }, { k: 'fcbar' },
    { k: 'fc', size: 'fill' }]], 'today\'s compact calendar Default');
  assert.deepEqual(M.deriveModes(read, env), { radarMode: 'countdown', healthMode: 'off' },
    'the modes the screens work out are the shipped ones: Rain ticked on the Watch bar fetches the radar');
});

test('an existing install that lacks the 2.6 keys keeps its three screens and its graph', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
  store['clay-settings'] = JSON.stringify({ provider: 'dwd' });
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  // What 2.5 shipped, and so what its seedDefaults wrote into a blob without them.
  assert.deepEqual([read.radarMode, read.healthMode, read.thirdLine, read.forecastAxisNumbers],
    ['graph', 'all', 'uv', 'axis']);
  assert.equal(read.forecastHours, '24', 'the 24 hours it drew, not a new install\'s long span');
  assert.strictEqual(read.statusBoldAll, false, 'the regular weight it drew, not a new install\'s bold');
  assert.equal(read.radarBarFrom, 'bottom', 'its radar bars standing on the bottom, as it drew them');
  assert.deepEqual([read.gcPrecipLineDark, read.gcPrecipFillDark, read.gcPrecipNightDark], [0x55AAFF, 0x0055AA, 0x0000AA],
    'the Picton blue line over the Cobalt blue fill, Duke blue at night, that it drew');
  const env = { platform: 'basalt', radar: true, health: true, onDemand: true };
  assert.equal(VC.resolveViewCycle(read, env).length, 3, 'the Default, Health and Rain radar screens');
});

test('an existing install that stores the changed keys keeps them either way', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  const stored = { vibe: true, windSlotDisplay: 'max', gustSlotDisplay: 'both', windSlotUnit: false,
    gustSlotUnit: true, radarMode: 'status', healthMode: 'slot', thirdLine: 'wind', forecastAxisNumbers: 'off',
    forecastHours: '12', statusBoldAll: true, radarBarFrom: 'top',
    gcPrecipLineDark: '#00FFFF', gcPrecipFillDark: '#0055AA', gcPrecipNightDark: '#550055' };
  store['clay-settings'] = JSON.stringify(stored);
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  CHANGED.forEach((k) => assert.deepEqual(read[k], stored[k], k));
});

test('the backfilled legacy values are what a blob without the keys already renders', () => {
  const slotText = require('../../../src/pkjs/status-bars/domain/slot-text.js');
  const wireUnits = require('../../../src/pkjs/wire/domain/wire-units.js');
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  const legacy = claySettings.upgradeBackfill();
  assert.strictEqual(legacy.windSlotUnit, slotText.unitEnabled({}, 'windSlotUnit'));
  assert.strictEqual(legacy.gustSlotUnit, slotText.unitEnabled({}, 'gustSlotUnit'));
  // An absent Value selection prints Now alone, as 'current' does.
  const payload = { WIND_TREND_UINT8: [12], WIND_DAY_PEAKS: [30, 0, 10] };
  assert.deepEqual(wireUnits.dayMaxShown('wind', payload, {}),
    wireUnits.dayMaxShown('wind', payload, { windSlotDisplay: legacy.windSlotDisplay }));
  assert.equal(wireUnits.dayMaxShown('wind', payload, {}).peak, null, 'Now alone');
  assert.equal(wireUnits.dayMaxShown('wind', payload, { windSlotDisplay: 'both' }).peak, 30,
    'where the new default would add the peak');
  // An absent Bold values prints regular, as off does (boldAll, which the graph's high and low read too).
  const statusThresholds = require('../../../src/pkjs/alerts/domain/status-thresholds.js');
  assert.strictEqual(legacy.statusBoldAll, statusThresholds.boldAll({}));
  // An absent radar Bars from stands the bars on the bottom, as Bottom does (draw-from.js, which the
  // wire and the radar's picture read).
  const drawFrom = require('../../../src/pkjs/forecast-graphs/domain/draw-from.js');
  assert.strictEqual(drawFrom.barsFromTop({ radarBarFrom: legacy.radarBarFrom }, 'radar'), drawFrom.barsFromTop({}, 'radar'));
  assert.strictEqual(drawFrom.barsFromTop({}, 'radar'), false, 'from the bottom');
});

test('seedDefaults only backfills: a stored On demand list keeps its ticks, whatever else the blob holds', () => {
  // The boot pass rewrites no stored value; a key no schema row has stays until the
  // page's next Save, which writes schema keys only.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['clay-settings'] = JSON.stringify({
    provider: 'dwd',
    statusTopOnDemandRight: 'off', statusTopOnDemandRightItems: 'battery,rain,uv'
  });
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.statusTopOnDemandRightItems, 'battery,rain,uv');
  assert.equal(read.statusTopOnDemandRight, 'off');
});

test('an existing Custom layout gains the size/Position keys at boot and still compiles to ext 0', () => {
  // A 1.16-era custom user: their blob has every per-view key the editor wrote then,
  // none of the three v2 keys. seedDefaults (PKJS boot) backfills them from the schema's
  // hidden items, and the compiled wire words keep an all-zero high half — the watch
  // sees nothing change until the user edits the layout.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  store['clay-settings'] = JSON.stringify({
    layoutPreset: 'custom', customLayoutSeeded: true, healthMode: 'off', radarMode: 'graph',
    viewCount: '2',
    viewTop0: 'cal2', viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'off', viewOrder0: 'TACB',
    viewTop1: 'none', viewBody1: 'radar', viewUpper1: 'radar', viewLower1: 'off', viewOrder1: 'CTAB',
    viewClockOff1: false, viewStripOff1: true
  });
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  for (let i = 0; i < 3; i++) {
    assert.equal(read['viewTopSize' + i], '3', 'viewTopSize' + i);
    assert.equal(read['viewBodySize' + i], 'fill', 'viewBodySize' + i);
    assert.equal(read['viewAlign' + i], 'clock', 'viewAlign' + i);
  }
  assert.equal(read.viewOrder1, 'CTAB', 'the user\'s own keys are untouched');
  vc.buildCustomCycle(read).forEach((s) => assert.equal(vc.packWire(s), vc.packSpec(s)));
});

test('save round-trips through read', () => {
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  claySettings.save({ provider: 'openweathermap', location: 'Berlin' });
  assert.deepEqual(claySettings.read(), { provider: 'openweathermap', location: 'Berlin' });
});

test('seedDefaults backfills sleep keys into existing installs that lack them', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  // Simulate a pre-upgrade install: user had custom provider+font but no sleep keys.
  store['clay-settings'] = JSON.stringify({ provider: 'dwd', timeFont: 'bitham' });
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  // Backfill must seed the night-pause default for the existing user.
  assert.equal(read.sleepNightEnabled, true);
  assert.equal(read.sleepStartHour, '0');
  assert.equal(read.sleepEndHour, '7');
  // Pre-existing custom values must be preserved (backfill only fills missing keys).
  assert.equal(read.provider, 'dwd');
  assert.equal(read.timeFont, 'bitham');
});

test('shouldReset triggers when the Reset toggle is exactly true', () => {
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  assert.equal(claySettings.shouldReset({ reset: true }), true);
  assert.equal(claySettings.shouldReset({ reset: false }), false);
  assert.equal(claySettings.shouldReset({}), false);
  assert.equal(claySettings.shouldReset(null), false);
});

test('resetAll wipes the settings blob and every cache key for a fresh start', () => {
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  localStorage.setItem('clay-settings', JSON.stringify({ provider: 'dwd' }));
  localStorage.setItem('newsCache', '{"items":[]}');
  localStorage.setItem('lastSentForecast', '{"a":1}');

  claySettings.resetAll([]);

  assert.equal(claySettings.hasStored(), false, 'settings blob gone');
  assert.equal(localStorage.getItem('newsCache'), null, 'news cache gone');
  assert.equal(localStorage.getItem('lastSentForecast'), null, 'resend cache gone');
});

test('resetAll refuses to wipe without the reset-safe marker list', () => {
  // A caller that forgot the list would leave those migrations unmarked, and the
  // next boot would re-run them over what the page saved after the reset.
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  localStorage.setItem('clay-settings', JSON.stringify({ provider: 'dwd' }));

  assert.throws(() => claySettings.resetAll(), /reset-safe migration markers/);
  assert.equal(claySettings.hasStored(), true, 'nothing was wiped');
});

test('after a reset the defaults are available WITHOUT repopulating storage', () => {
  // The reset path hands these to the in-memory settings so the still-armed
  // scheduler tick pushes DEFAULTS to the watch instead of the settings the user
  // just erased — while storage stays empty so the wizard still reopens.
  // Regression: the tick used to re-send the stale in-memory copy about a minute
  // after the wipe, so reset looked right on the phone and silently reverted on
  // the watch.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ timeFont: 'bitham', reset: true });
  claySettings.resetAll([]);
  assert.equal(claySettings.read(), null, 'storage is empty so the wizard reopens');

  const defaults = claySettings.getDefaults(COLORS);
  assert.ok(defaults && Object.keys(defaults).length > 20, 'defaults are a full blob');
  assert.notEqual(defaults.timeFont, 'bitham', 'the erased choice is gone');
  assert.equal(claySettings.read(), null, 'getDefaults must not write storage back');
});

test('reset keeps the credentials the user typed, and nothing else', () => {
  // "Reset watchface" is about the FACE. Making someone dig out an API key again --
  // one they may have paid for or waited on activation for -- is a different and
  // far more annoying reset than the one they asked for.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({
    owmApiKey: 'owm-secret', yandexApiKey: 'ya-secret', tomorrowioApiKey: 'tio-secret',
    timeFont: 'bitham', provider: 'dwd'
  });
  store['wundergroundApiKey'] = 'wu-scraped';
  store['lastSentClaySettings'] = 'stale';

  const kept = claySettings.resetAll([]);

  // The blob is gone, so the wizard still reopens.
  assert.equal(claySettings.read(), null, 'settings blob must stay absent');
  assert.equal(store['lastSentClaySettings'], undefined, 'caches are still wiped');
  // The WU key never lived in the blob and simply stays put.
  assert.equal(store['wundergroundApiKey'], 'wu-scraped');
  // The typed keys are handed back for the live session AND parked for the next boot.
  assert.deepEqual(kept, {
    owmApiKey: 'owm-secret', yandexApiKey: 'ya-secret', tomorrowioApiKey: 'tio-secret'
  });
  assert.ok(store['preservedApiKeys'], 'credentials are parked for the next boot');

  // Next boot: they come back, and non-credential settings do NOT.
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.owmApiKey, 'owm-secret');
  assert.equal(read.yandexApiKey, 'ya-secret');
  assert.equal(read.tomorrowioApiKey, 'tio-secret');
  assert.notEqual(read.timeFont, 'bitham', 'the erased font must NOT come back');
  assert.notEqual(read.provider, 'dwd', 'the erased provider must NOT come back');
  assert.equal(store['preservedApiKeys'], undefined, 'the parking slot is cleared after use');
});

test('reset parks nothing when the user had no keys', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['clay-settings'] = JSON.stringify({ timeFont: 'bitham', owmApiKey: '' });
  assert.deepEqual(claySettings.resetAll([]), {});
  assert.equal(store['preservedApiKeys'], undefined, 'no empty parking slot left behind');
});

test('a malformed parking slot is discarded rather than throwing', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['preservedApiKeys'] = '{not json';
  claySettings.seedDefaults(COLORS);
  assert.ok(claySettings.read().provider, 'seeding still completes');
  assert.equal(store['preservedApiKeys'], undefined, 'the bad slot is cleared');
});

test('a key entered AFTER the reset is never clobbered by the parked one', () => {
  // The likeliest thing to do right after a reset is to type a fresh key. The
  // parked copy must fill a gap, never overwrite a choice — the failure was
  // invisible: the settings page's Test button passed against the newly typed key,
  // then the next boot restored the old one underneath and every fetch was rejected.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ tomorrowioApiKey: 'OLD-KEY', owmApiKey: 'OLD-OWM' });
  claySettings.resetAll([]);
  assert.ok(store['preservedApiKeys'], 'both keys parked');

  // The user reopens settings and types a new tomorrow.io key; the page saves.
  claySettings.save({ tomorrowioApiKey: 'NEW-KEY', provider: 'tomorrowio' });

  // Next boot.
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.tomorrowioApiKey, 'NEW-KEY', 'the key the user just entered must win');
  assert.equal(read.owmApiKey, 'OLD-OWM', 'a key they did NOT re-enter is still restored');
  assert.equal(store['preservedApiKeys'], undefined, 'the parking slot is cleared either way');
});

test('an empty string does not count as a value worth keeping', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['clay-settings'] = JSON.stringify({ owmApiKey: 'KEEP-ME' });
  claySettings.resetAll([]);
  // A blob whose field exists but is blank (the schema default) is still a gap.
  claySettings.save({ owmApiKey: '' });
  claySettings.seedDefaults(COLORS);
  assert.equal(claySettings.read().owmApiKey, 'KEEP-ME');
});

test('a second reset in one session must not destroy the keys the first one parked', () => {
  // Between a reset and the next boot the parked slot is the ONLY copy of the
  // keys. Reopening settings in the same PKJS session hydrates the page from
  // read()=null — every key field is '' — so a second Reset save finds nothing
  // in the blob to park and used to localStorage.clear() the parking slot away,
  // permanently, while the toggle's hint promises "Your API keys are kept."
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ owmApiKey: 'owm-secret', tomorrowioApiKey: 'tio-secret' });
  claySettings.resetAll([]);
  assert.ok(store['preservedApiKeys'], 'reset #1 parks the keys');

  // Same session: the page saves a reset response whose key fields are all ''.
  claySettings.save({ reset: true, owmApiKey: '', tomorrowioApiKey: '' });
  const kept = claySettings.resetAll([]);

  assert.deepEqual(kept, { owmApiKey: 'owm-secret', tomorrowioApiKey: 'tio-secret' },
    'reset #2 hands the parked keys back for the live session');
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.owmApiKey, 'owm-secret', 'the next boot still restores them');
  assert.equal(read.tomorrowioApiKey, 'tio-secret');
});

test('a key typed between two resets wins over its parked predecessor', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ owmApiKey: 'OLD-OWM', tomorrowioApiKey: 'OLD-TIO' });
  claySettings.resetAll([]);
  // The user types a fresh tomorrow.io key and resets again.
  claySettings.save({ reset: true, tomorrowioApiKey: 'NEW-TIO', owmApiKey: '' });
  const kept = claySettings.resetAll([]);

  assert.equal(kept.tomorrowioApiKey, 'NEW-TIO', 'the key just typed wins');
  assert.equal(kept.owmApiKey, 'OLD-OWM', 'a key not retyped still survives from reset #1');
});

test('fillFromPreserved fills empty key fields from the parked slot, never overwrites', () => {
  // The live session's counterpart to seedDefaults' boot-time restore: a save that
  // arrives between the reset and the next boot carries '' for every key the user
  // did not retype (the page hydrated from an absent blob), and persisting that ''
  // would leave fetches running against an empty key until the next PKJS boot.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ owmApiKey: 'owm-secret', yandexApiKey: 'ya-secret' });
  claySettings.resetAll([]);

  const blob = claySettings.fillFromPreserved(
    { provider: 'owm', owmApiKey: 'NEW-KEY', yandexApiKey: '', tomorrowioApiKey: '' });
  assert.equal(blob.owmApiKey, 'NEW-KEY', 'a typed key is never overwritten');
  assert.equal(blob.yandexApiKey, 'ya-secret', 'the empty field is filled from the parked copy');
  assert.equal(blob.tomorrowioApiKey, '', 'a key that was never parked stays as it came');
  assert.equal(blob.provider, 'owm', 'non-credential fields pass through untouched');
  // CONSUMED, not left parked: from this save on, the blob owns the keys and the
  // page shows them — a still-live slot would refill a key the user then
  // deliberately cleared, permanently reinstating a removed credential.
  assert.equal(store['preservedApiKeys'], undefined, 'the parking slot is consumed by the fill');
});

test('a deliberate key clear after the post-reset save sticks', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ owmApiKey: 'owm-secret' });
  claySettings.resetAll([]);
  // Save #1 (e.g. finishing the reopened wizard): the '' field is refilled.
  claySettings.save(claySettings.fillFromPreserved({ owmApiKey: '' }));
  assert.equal(claySettings.read().owmApiKey, 'owm-secret');
  // The user reopens settings — the key is visible now — deletes it, and saves.
  claySettings.save(claySettings.fillFromPreserved({ owmApiKey: '' }));
  assert.equal(claySettings.read().owmApiKey, '', 'the explicit clear must not be undone');
  // And the next boot must not resurrect it either.
  claySettings.seedDefaults(COLORS);
  assert.equal(claySettings.read().owmApiKey, '', 'nor may the boot restore');
});

test('a non-object parking slot is discarded, not laundered into junk keys', () => {
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  // JSON-valid but not an object — only external corruption produces this; a
  // for-in over it would iterate string indices into {"0":"s","1":"n",...}.
  store['preservedApiKeys'] = JSON.stringify('sneaky-string');
  const blob = claySettings.fillFromPreserved({ owmApiKey: '' });
  assert.deepEqual(blob, { owmApiKey: '' }, 'a junk slot fills nothing');

  store['preservedApiKeys'] = JSON.stringify(['a', 'b']);
  store['clay-settings'] = JSON.stringify({ owmApiKey: 'KEEP-ME' });
  const kept = claySettings.resetAll([]);
  assert.deepEqual(kept, { owmApiKey: 'KEEP-ME' },
    'only real credentials are parked — no laundered index keys');
});

test('reset keeps the Rainbow (own key) radar key, and a post-reset save fills it back', () => {
  // The radar key is a credential like the forecast keys: someone signed up for it.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');

  store['clay-settings'] = JSON.stringify({ rainbowApiKey: 'rbw-secret', radarProvider: 'rainbowkey', timeFont: 'bitham' });
  const kept = claySettings.resetAll([]);
  assert.deepEqual(kept, { rainbowApiKey: 'rbw-secret' }, 'handed back for the live session');
  assert.equal(claySettings.read(), null, 'settings blob must stay absent');
  assert.ok(store['preservedApiKeys'], 'parked for the next boot');

  // A save between the reset and the next boot carries '' for the untyped key.
  const blob = claySettings.fillFromPreserved({ provider: 'openmeteo', rainbowApiKey: '' });
  assert.equal(blob.rainbowApiKey, 'rbw-secret', 'the empty field is filled from the parked copy');
  assert.equal(store['preservedApiKeys'], undefined, 'the parking slot is consumed by the fill');

  // And the boot restore brings it back too.
  store['clay-settings'] = JSON.stringify({ rainbowApiKey: 'rbw-secret' });
  claySettings.resetAll([]);
  claySettings.seedDefaults(COLORS);
  const read = claySettings.read();
  assert.equal(read.rainbowApiKey, 'rbw-secret');
  assert.notEqual(read.timeFont, 'bitham', 'the erased font must NOT come back');
});

test('fillFromPreserved is a pass-through when nothing is parked', () => {
  installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  const blob = { provider: 'dwd', owmApiKey: '' };
  assert.equal(claySettings.fillFromPreserved(blob), blob);
  assert.equal(blob.owmApiKey, '');
});

test('the restore is whitelist-only: a foreign key in the parking slot never lands', () => {
  // Only PRESERVED_SETTING_KEYS are ever parked, so anything else in the slot is
  // corruption or tampering — it must not ride the restore into the blob (the
  // old for-in restore would have folded it over the fresh defaults).
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['preservedApiKeys'] = JSON.stringify({ owmApiKey: 'KEEP-ME', provider: 'evil' });
  claySettings.seedDefaults(COLORS);
  const blob = claySettings.read();
  assert.equal(blob.owmApiKey, 'KEEP-ME', 'the whitelisted credential restores');
  assert.equal(blob.provider, 'wunderground', 'the foreign key must not override the default');
});

test('the boot restore discards a non-object parking slot too, not laundered into junk keys', () => {
  // Same corruption as the fill/reset guards above, through the third reader: a
  // JSON-valid string slot for-in iterates its character indices, so an unguarded
  // boot restore would fold {"0":"s","1":"n",...} into the fresh blob — junk keys
  // that then persist and ride every future save.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  store['preservedApiKeys'] = JSON.stringify('sneaky-string');
  claySettings.seedDefaults(COLORS);
  const blob = claySettings.read();
  assert.ok(!('0' in blob), 'no laundered index keys in the seeded blob');
  assert.equal(store['preservedApiKeys'], undefined, 'the junk slot is dropped');
});

test('boot-only dev-config keys never persist into the settings blob', () => {
  // The denylist had drifted before: four boot-only keys (the update-check trio
  // and devPhoneBattery) leaked into the persisted blob, where they stayed even
  // after being deleted from dev-config.js. Pin every known boot-only key.
  const store = installFakeStorage();
  delete require.cache[require.resolve('../../../src/pkjs/settings/adapter/clay-settings')];
  const claySettings = require('../../../src/pkjs/settings/adapter/clay-settings');
  claySettings.seedDefaults(COLORS);
  claySettings.applyDevConfig({
    clearPkjsStorageOnBoot: true,
    forceShowReleaseNotificationOnBoot: '1.0.0',
    maxNotifiedVersion: '1.0.0',
    resetV134WeekendHolidayColorMigration: true,
    resetV140HolidayRegionKeyMigration: true,
    resetUpdateNotifiedVersion: true,
    forceUpdateCheckOnBoot: true,
    overrideLatestStoreVersions: ['9.9.9'],
    devPhoneBattery: { level: 62 },
    provider: 'dwd',            // a REAL Clay key still applies
  });
  const blob = claySettings.read();
  assert.equal(blob.provider, 'dwd');
  ['clearPkjsStorageOnBoot', 'forceShowReleaseNotificationOnBoot', 'maxNotifiedVersion',
    'resetV134WeekendHolidayColorMigration', 'resetV140HolidayRegionKeyMigration',
    'resetUpdateNotifiedVersion', 'forceUpdateCheckOnBoot',
    'overrideLatestStoreVersions', 'devPhoneBattery'].forEach((k) => {
    assert.ok(!(k in blob), k + ' must stay boot-only, never persisted');
  });
});
