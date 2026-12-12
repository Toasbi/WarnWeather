// test/shell/index-startup-clay.test.js — the boot-time Clay send, driven through the REAL
// index.js (ready handler, clay-migrations, the channel scheduler's first tick and
// the outbox) under test/helpers/index-runtime.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { installIndexRuntime } = require('../helpers/index-runtime');

const COLORS = { white: 0xFFFFFF, folly: 0xFF0055, holiday: 0x0055FF };

// The v1.16.0 light-theme migration moves 'multicolor' bars to Solid and marks itself
// only when a Clay send carrying the result is ACKed. If the boot send NACKs and the
// user then deliberately picks Multicolor again in the same session, that save's ACKed
// Clay has to commit the marker — otherwise the next launch re-runs the migration and
// silently reverts the choice the watch already shows.
const OLDER_MARKERS = ['WEEKEND_HOLIDAY_COLOR_MIGRATION_KEY', 'HOLIDAY_WHITE_TO_TOGGLE_MIGRATION_KEY',
  'HOLIDAY_REGION_KEY_MIGRATION_KEY', 'STATUS_LINE_HEALTH_DEFAULTS_MIGRATION_KEY',
  'STATUS_TOP_RIGHT_BATTERY_MIGRATION_KEY', 'RADAR_VIEW_MODE_MIGRATION_KEY',
  'GRAPH_NIGHT_COLORS_MIGRATION_KEY', 'CARRIED_GRAPH_NIGHT_TINT_MIGRATION_KEY',
  'LIGHT_GRAPH_COLOR_RETUNE_MIGRATION_KEY'];

/**
 * A light-theme install upgrading into the solid-bars migration: every older
 * marker set, both bar modes still the seeded 'multicolor'.
 *
 * @param {Object} h Harness.
 * @returns {Object} storage-keys.
 */
function seedLightUpgrade(h) {
  const KEYS = h.mod('settings/domain/storage-keys.js');
  const cs = h.mod('settings/adapter/clay-settings.js');
  cs.seedDefaults(COLORS);
  OLDER_MARKERS.forEach((name) => { h.store[KEYS[name]] = '1'; });
  cs.save(Object.assign(cs.read(), { theme: 'light', rainBarColor: 'multicolor',
    radarColor: 'multicolor', holidayCountry: 'none' }));
  return KEYS;
}

test('a choice saved after a NACKed migration send survives the next launch', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 8, 23, 12, 0, 0).getTime() });
  t.after(h.restore);
  h.quietNetwork();
  const KEYS = seedLightUpgrade(h);
  const stored = () => JSON.parse(h.store['clay-settings']);

  h.policy = () => 'nack';             // boot 1: the migration Clay NACKs
  h.boot().ready({});
  assert.equal(stored().rainBarColor, 'white', 'the migration ran');
  assert.equal(h.store[KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY], undefined, 'no marker on a NACK');

  h.policy = () => 'ack';              // same session: the user picks Multicolor again
  h.closeSettings({ rainBarColor: 'multicolor', radarColor: 'multicolor' });
  assert.equal(h.sent[h.sent.length - 1].outcome, 'ack', 'the watch has the user\'s choice');
  assert.equal(h.store[KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY], '1',
    'the ACKed save committed the deferred marker');

  h.boot().ready({});                  // boot 2: the watchface relaunches
  assert.equal(stored().rainBarColor, 'multicolor', 'the migration re-ran and reverted the choice');
  assert.equal(stored().radarColor, 'multicolor');
});

test('a NACKed migration send is re-delivered on the next minute tick, not at midnight', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 8, 23, 12, 0, 0).getTime() });
  t.after(h.restore);
  h.quietNetwork();
  const KEYS = seedLightUpgrade(h);   // Theme switching stays off: no flip-path retry

  h.policy = () => 'hold';
  h.boot().ready({});
  assert.equal(h.claySends().length, 1, 'boot 1: the migration Clay');
  h.policy = () => 'ack';
  h.nack(h.claySends()[0]);            // it NACKs after the first tick, as on a phone
  assert.equal(h.store[KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY], undefined);

  h.advance(60 * 1000);
  const retried = h.claySends(1);
  assert.equal(retried.length, 1, 'the next tick resends the migrated settings');
  assert.equal(retried[0].outcome, 'ack');
  assert.ok(Object.prototype.hasOwnProperty.call(retried[0].dict, 'BAR_PALETTE_UINT8'),
    'the resend carries the migrated bar palette the watch never got');
  assert.equal(h.store[KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY], '1', 'its ACK commits the marker');
  h.advance(60 * 1000);
  assert.equal(h.claySends().length, 2, 'and nothing more is due');
});

test('Reset watchface after a NACKed migration send leaves no marker in the wiped store', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 8, 23, 12, 0, 0).getTime() });
  t.after(h.restore);
  h.quietNetwork();
  const KEYS = seedLightUpgrade(h);

  h.policy = () => 'nack';
  h.boot().ready({});
  h.policy = () => 'ack';
  h.closeSettings({ reset: true });
  assert.equal(h.store['clay-settings'], undefined, 'the reset wiped the settings');
  assert.equal(h.sent[h.sent.length - 1].outcome, 'ack', 'the default face went out');
  assert.equal(h.store[KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY], undefined,
    'a marker written now would skip that migration on the fresh install');
});

// The reset-safe markers are set by the reset path in index.js, which hands resetAll
// the ledger's list. Without them the next boot would run those migrations against
// what the page saved after the reset: a cleared no-rain text restored, a picked
// fourth-line stripeTop moved to 'x', a highlight switched off turned back on, a
// level pair dragged onto its seed blanked, a warn look or alert Look picked since
// the reset moved back onto the 2.0.1 defaults, an old battery item merged into its
// Look, a dark Chance of rain colour picked since the reset as one of the old
// built-ins moved onto the new one. (The Rainbow own-key move would find
// nothing to move there: it is marked so that it never has to look.)
test('Reset watchface marks the reset-safe migrations done in the wiped store', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 8, 23, 12, 0, 0).getTime() });
  t.after(h.restore);
  h.quietNetwork();
  const KEYS = seedLightUpgrade(h);
  const resetSafe = h.mod('settings/adapter/clay-migrations.js').RESET_SAFE_MARKERS;

  h.policy = () => 'ack';
  h.boot().ready({});
  h.closeSettings({ reset: true });
  assert.equal(h.store['clay-settings'], undefined, 'the reset wiped the settings');
  assert.deepEqual([KEYS.NORAIN_DEFAULT_TEXT_MIGRATION_KEY,
    KEYS.FIFTH_LINE_STYLE_DEFAULT_MIGRATION_KEY, KEYS.ALERT_LEVELS_MIGRATION_KEY,
    KEYS.ON_DEMAND_MIGRATION_KEY, KEYS.RAINBOW_OWN_KEY_SOURCE_MIGRATION_KEY,
    KEYS.ALERT_DEFAULTS_MIGRATION_KEY, KEYS.SLOT_DEFAULTS_2_7_MIGRATION_KEY,
    KEYS.CITY_SLOT_ICON_MIGRATION_KEY, KEYS.BATTERY_SLOTS_MERGE_MIGRATION_KEY,
    KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY, KEYS.PLUGIN_VALUE_TEXT_MIGRATION_KEY,
    KEYS.APP_SLOTS_MIGRATION_KEY, KEYS.RETIRED_SLOTS_MIGRATION_KEY,
    KEYS.BOLD_ALL_VALUES_MIGRATION_KEY, KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY],
  ['v1.23.0_norain_default_text_migration', 'v1.23.1_fifth_line_style_default_migration',
    'v1.24.0_warn_look_migration', 'v1.24.0_on_demand_migration',
    'v1.24.0_rainbow_own_key_source_migration', 'v2.0.1_alert_defaults_migration',
    'v2.7.0_slot_defaults_migration', 'v3.3.0_city_slot_icon_migration',
    'v3.3.0_battery_slots_merge_migration', 'v3.5.0_plugin_value_slots_migration',
    'v3.7.0_plugin_value_text_migration', 'v3.5.0_app_slots_migration',
    'v3.5.0_retired_weather_slots_migration', 'v3.5.0_bold_all_values_migration',
    'v3.7.0_dark_precip_colors_migration'],
  'the reset-safe marker strings are the shipped ones');
  assert.deepEqual(resetSafe.slice().sort(), [KEYS.NORAIN_DEFAULT_TEXT_MIGRATION_KEY,
    KEYS.FIFTH_LINE_STYLE_DEFAULT_MIGRATION_KEY, KEYS.ALERT_LEVELS_MIGRATION_KEY,
    KEYS.ON_DEMAND_MIGRATION_KEY, KEYS.RAINBOW_OWN_KEY_SOURCE_MIGRATION_KEY,
    KEYS.ALERT_DEFAULTS_MIGRATION_KEY, KEYS.SLOT_DEFAULTS_2_7_MIGRATION_KEY,
    KEYS.CITY_SLOT_ICON_MIGRATION_KEY, KEYS.BATTERY_SLOTS_MERGE_MIGRATION_KEY,
    KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY, KEYS.PLUGIN_VALUE_TEXT_MIGRATION_KEY,
    KEYS.APP_SLOTS_MIGRATION_KEY, KEYS.RETIRED_SLOTS_MIGRATION_KEY,
    KEYS.BOLD_ALL_VALUES_MIGRATION_KEY, KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY].sort(),
  'the ledger marks exactly these on a reset');
  resetSafe.forEach((key) => {
    assert.equal(h.store[key], '1', key + ' is marked done after the reset');
  });
  assert.equal(h.store[KEYS.LIGHT_SOLID_BARS_MIGRATION_KEY], undefined,
    'a migration that is not reset-safe still runs on the fresh install');
});

// A boot whose migrations need a Clay send, with Theme switching on: ready() sends
// the migration Clay and then runs the first scheduler tick synchronously, before
// any ACK can arrive. That tick's flip reconcile must not push the same ~500 B
// payload a second time while the first is still in flight.
test('a migration boot with Theme switching on sends ONE Clay message, not two', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 8, 23, 12, 0, 0).getTime() });
  t.after(h.restore);
  h.quietNetwork();
  const cs = h.mod('settings/adapter/clay-settings.js');
  cs.seedDefaults(COLORS);
  cs.save(Object.assign(cs.read(), { themeAuto: true, themeAutoMode: 'manual',
    themeAutoStartHour: '20', themeAutoEndHour: '7', holidayCountry: 'none' }));
  // No migration marker is set, so this boot's ledger requires a Clay send.
  h.policy = () => 'hold';

  h.boot().ready({});

  assert.equal(h.claySends().length, 1, 'the first tick doubled the in-flight startup Clay');
  h.ack(h.sent[0]);
  h.advance(60 * 1000);
  assert.equal(h.claySends().length, 1, 'nothing left to send once it was ACKed');
});

// --- 3.7.0: Chance of rain's dark colours, from a 3.6.1 install --------------------------------
// The registry's re-tune (settings/domain/migrations/precip-colors.js) as the phone runs it at
// boot: the blob a 3.6.1 phone stored and a watch holding what that phone sent it, then the first
// 3.7.0 boot. test/settings/adapter/clay-migrations.test.js pins the entry through the runner.

const OLD_DARK_PRECIP = { gcPrecipLineDark: 0x55AAFF, gcPrecipFillDark: 0x0055AA, gcPrecipNightDark: 0x0000AA };
const NEW_DARK_PRECIP = { gcPrecipLineDark: 0x00FFFF, gcPrecipFillDark: 0x0000AA, gcPrecipNightDark: 0x000055 };
// GColor8 argb of the line, the fill and the night area's base (CLAY_LINE_STYLE_UINT8 [0], [1]
// and [6], a graph record's [12], [13] and [18]): Picton blue, Cobalt blue and Duke blue before,
// Cyan, Duke blue and Oxford blue now.
const OLD_BYTES = [0xDB, 0xC6, 0xC2];
const NEW_BYTES = [0xCF, 0xC2, 0xC1];
const EMERY = { platform: 'emery', model: 'qemu_platform_emery', language: 'en' };
// A graph's own values (Pebble Time 2), as the settings page writes them: '#RRGGBB'.
const OLD_GRAPH = { secondaryLine: 'precip_prob', secondaryLineFill: true, dayNightShading: true,
  forecastHours: '48', gcPrecipLineDark: '#55AAFF', gcPrecipFillDark: '#0055AA', gcPrecipNightDark: '#0000AA' };
const RECORDS = ['CLAY_GRAPH_STYLE_1_UINT8', 'CLAY_GRAPH_STYLE_2_UINT8', 'CLAY_GRAPH_STYLE_3_UINT8'];

/**
 * @param {Object} values Settings, or one graph's values.
 * @returns {Object} Its three dark Chance of rain colours.
 */
function darkPrecipOf(values) {
  return { gcPrecipLineDark: values.gcPrecipLineDark, gcPrecipFillDark: values.gcPrecipFillDark,
    gcPrecipNightDark: values.gcPrecipNightDark };
}

/**
 * The line, fill and night base bytes a Clay message carries: its flat tuple's, then each graph
 * record's it carries (Pebble Time 2; an empty record clears its slot).
 *
 * @param {Object} dict The message.
 * @returns {number[][]} One [line, fill, night] per tuple.
 */
function precipBytes(dict) {
  const out = [[0, 1, 6].map((i) => dict.CLAY_LINE_STYLE_UINT8[i])];
  RECORDS.forEach((k) => {
    if (dict[k] && dict[k].length) { out.push([12, 13, 18].map((i) => dict[k][i])); }
  });
  return out;
}

/**
 * A 3.6.1 install's life: the old dark built-ins stored and a watch that took what the phone
 * sent it. Today's code stands in for the 3.6.1 phone, with every marker set, its own re-tune's
 * included; that marker is then dropped, as a 3.6.1 store never held it.
 *
 * @param {Object} h Harness.
 * @param {Object} [over] More settings (Pebble Time 2's screens and graphs).
 * @returns {{KEYS: Object, sent: Object[]}} storage-keys, and the Clay messages the watch took.
 */
function liveOn361(h, over) {
  const KEYS = h.mod('settings/domain/storage-keys.js');
  const cs = h.mod('settings/adapter/clay-settings.js');
  cs.seedDefaults(COLORS);
  h.mod('settings/domain/migrations/registry.js').forEach((e) => { h.store[e.key] = '1'; });
  cs.save(Object.assign(cs.read(), { theme: 'dark', holidayCountry: 'none', secondaryLine: 'precip_prob',
    secondaryLineFill: true, dayNightShading: true }, OLD_DARK_PRECIP, over || {}));
  h.policy = () => 'ack';
  h.boot().ready({});
  // The watch reports no config: the phone sends it the settings.
  h.listeners.appmessage({ payload: { WATCH_HAS_CONFIG: 0, WATCH_HAS_FORECAST_DATA: 1 } });
  delete h.store[KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY];
  return { KEYS: KEYS, sent: h.claySends() };
}

test('3.7.0 Chance of rain: a Pebble Time 2 on 3.6.1 boots onto the new colours, in every graph it sends', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 11, 14, 12, 0, 0).getTime(), watchInfo: EMERY });
  t.after(h.restore);
  h.quietNetwork();
  const GS = h.mod('forecast-graphs/domain/graph-styles.js');
  // Three screens: the first graph (the flat keys), graph 2 and a template graph.
  const screens = { layoutPreset: 'custom', radarMode: 'graph', healthMode: 'off', viewCount: '3',
    viewTop0: 'cal', viewTop1: 'none', viewTop2: 'none', viewBody0: 'forecast', viewBody1: 'forecast',
    viewBody2: 'forecast', viewStyle0: '1', viewStyle1: '2', viewStyle2: 't1' };
  screens.graphStyles = GS.withStyle(screens, 1, OLD_GRAPH);
  screens.graphStyles = GS.withTemplate(screens, 6, 'rain', OLD_GRAPH);
  const life = liveOn361(h, screens);
  assert.ok(life.sent.length > 0, 'premise: the watch took its settings');
  assert.deepEqual(precipBytes(life.sent[life.sent.length - 1].dict), [OLD_BYTES, OLD_BYTES, OLD_BYTES, OLD_BYTES],
    'premise: it holds the old colours, in the flat tuple and in each graph\'s record');

  const from = h.sent.length;
  h.policy = () => 'hold';
  h.boot().ready({});                  // the first 3.7.0 boot

  const stored = JSON.parse(h.store['clay-settings']);
  assert.deepEqual(darkPrecipOf(stored), NEW_DARK_PRECIP, 'the flat keys');
  const styles = GS.parse(stored).styles;
  [1, 6].forEach((k) => assert.deepEqual(darkPrecipOf(styles[k]),
    { gcPrecipLineDark: '#00FFFF', gcPrecipFillDark: '#0000AA', gcPrecipNightDark: '#000055' },
    (k === 1 ? 'graph 2' : 'the template graph') + ', as the strings it held'));
  const sends = h.claySends(from);
  assert.equal(sends.length, 1, 'one Clay message');
  assert.deepEqual(precipBytes(sends[0].dict), [NEW_BYTES, NEW_BYTES, NEW_BYTES, NEW_BYTES],
    'the watch is sent the new colours, in the flat tuple and in each graph\'s record');
  assert.equal(h.store[life.KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY], undefined, 'no marker while the send is in flight');
  h.ack(sends[0]);
  assert.equal(h.store[life.KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY], '1', 'the watch\'s ACK marks it');
});

test('3.7.0 Chance of rain: a colour watch on 3.6.1 is sent the new colours until the watch takes them', (t) => {
  const h = installIndexRuntime({ now: new Date(2026, 11, 14, 12, 0, 0).getTime() });
  t.after(h.restore);
  h.quietNetwork();
  const life = liveOn361(h);           // basalt: one graph, no graph records
  assert.deepEqual(precipBytes(life.sent[life.sent.length - 1].dict), [OLD_BYTES], 'premise: the watch holds the old colours');
  const MARKER = life.KEYS.DARK_PRECIP_COLORS_MIGRATION_KEY;

  let from = h.sent.length;
  h.policy = () => 'hold';
  h.boot().ready({});                  // the first 3.7.0 boot
  assert.deepEqual(darkPrecipOf(JSON.parse(h.store['clay-settings'])), NEW_DARK_PRECIP, 'stored');
  let sends = h.claySends(from);
  assert.equal(sends.length, 1);
  assert.deepEqual(precipBytes(sends[0].dict), [NEW_BYTES], 'sent');
  h.nack(sends[0]);                    // the watch NACKs it
  assert.equal(h.store[MARKER], undefined, 'a NACK leaves it unmarked');

  from = h.sent.length;
  h.policy = () => 'ack';
  h.boot().ready({});                  // the next boot: nothing left to move, sent again all the same
  sends = h.claySends(from);
  assert.equal(sends.length, 1, 'the watch never took them: they go again');
  assert.deepEqual(precipBytes(sends[0].dict), [NEW_BYTES]);
  assert.equal(h.store[MARKER], '1', 'its ACK marks it');
  assert.deepEqual(darkPrecipOf(JSON.parse(h.store['clay-settings'])), NEW_DARK_PRECIP);
});
