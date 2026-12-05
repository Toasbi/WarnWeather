'use strict';
// 3.5.0 gave the apps WarnWeather supports slots of their own (status-bars/domain/app-slots.js).
// On the update, a Plugin value slot whose values all come from one of those apps moves to the app's
// slot (migrations/status-slots.js moveAppValuesIntoAppSlots, the owner's Q4), keeping its values,
// text, Look and icon; a slot of mixed values, a weather plugin's, a complication's, or one the app's
// slot can't show stays a Plugin value slot.
const test = require('node:test');
const assert = require('node:assert/strict');
const statusSlots = require('../../../../src/pkjs/settings/domain/migrations/status-slots.js');
const registry = require('../../../../src/pkjs/settings/domain/migrations/registry.js');
const KEYS = require('../../../../src/pkjs/settings/domain/storage-keys.js');
const catalog = require('../../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const statusLines = require('../../../../src/pkjs/status-bars/domain/status-lines.js');
const appSlots = require('../../../../src/pkjs/status-bars/domain/app-slots.js');
const { PREFERENCES } = require('../../../../src/pkjs/status-bars/domain/plugin-values.js');
const { NETATMO } = require('../../../../src/pkjs/status-bars/domain/station.js');
const { TIDE } = require('../../../../src/pkjs/status-bars/domain/tide.js');
const { HUE, GOOGLE_HOME } = require('../../../../src/pkjs/status-bars/domain/smart-home.js');
const { CALENDAR } = require('../../../../src/pkjs/status-bars/domain/next-event.js');

const move = statusSlots.moveAppValuesIntoAppSlots;
const STOCKS = appSlots.STOCKS;
const PHONE = '00000000-0000-0000-0001-000000000001';
const WEATHER_PLUGIN = 'a1b2c3d4-0000-4000-8000-000000000001';
const SLOT = 'statusTopMid';
const KEYS_OF = catalog.pluginValueKeys(SLOT);

/**
 * @param {string[]} values The slot's values, as stored. @param {Object} [over] Its other settings.
 * @returns {Object} Settings with SLOT a Plugin value slot showing them, in Icon + text with a plug.
 */
function holding(values, over) {
  return Object.assign({ [SLOT]: 'pluginValue', [KEYS_OF.values]: values.join('~'), [KEYS_OF.text]: '{1} {2}',
    [KEYS_OF.look]: 'both', [KEYS_OF.icon]: 'plug' }, over);
}

test.beforeEach((t) => { t.mock.method(console, 'log', () => {}); });

test('a Plugin value slot of one supported app moves to its slot, keeping its values, text, Look and icon', () => {
  [[[STOCKS + '!finance/stock/ticker!2', STOCKS + '!finance/stock/price!2!!0'], 'stock'],
    [[TIDE + '!tide/spot/next_high!1!until', TIDE + '!tide/spot/state!1'], 'tide'],
    [[NETATMO + '!weather/netatmo/co2!1!short!1'], 'station'],
    [[HUE + '!home/room_lights/on!1', HUE + '!home/light/on!3'], 'smartHome'],
    [[GOOGLE_HOME + '!home/device/ambient_temperature!1'], 'smartHome']].forEach(([values, code]) => {
    const blob = holding(values, { statusTopLeft: 'temp' });
    const before = Object.assign({}, blob);
    assert.deepEqual(move(blob), { changed: true, send: false }, code);
    assert.deepEqual(blob, Object.assign({}, before, { [SLOT]: code }), code + ': the slot alone changes');
    assert.equal(appSlots.slotOf(blob, SLOT).values.length, values.length, code + ': its values kept as they are');
  });
});

/**
 * @param {Object} settings Settings.
 * @returns {Array<Array>} What the slots read, each [slot, source, Updates], as the phone reads it.
 */
const reads = (settings) => statusLines.wantedPluginValues(settings, { platform: 'basalt' })
  .map((slot) => [slot.slotKey, slot.source.key, slot.every]);

test('a moved slot reads what it read: the same values, of the same plugins, as often', () => {
  const blob = holding([STOCKS + '!finance/stock/ticker!1', STOCKS + '!finance/stock/day_change_percent!1!!1']);
  const before = reads(blob);
  move(blob);
  assert.equal(blob[SLOT], 'stock');
  assert.deepEqual(reads(blob), before);
});

test('a slot that read an app\'s plugin hourly before 3.5.0 still does, moved or not', () => {
  // 3.4's Plugin value: one set for every slot, read hourly where its Updates was not set
  // (plugin-values.js EVERY_DEFAULT), though Stocks is read every 15 minutes by default now.
  [{}, { pluginValueEvery: '60' }].forEach((every) => {
    [['finance/stock/price', 'stock'], ['finance/index/price', 'pluginValue']].forEach(([id, code]) => {
      const blob = Object.assign({ statusTopLeft: 'pluginValue', pluginValuePlugin: STOCKS, pluginValueId: id }, every);
      const from = registry.findIndex((entry) => entry.key === KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY);
      registry.slice(from).forEach((entry) => entry.run(blob, {}));
      assert.equal(blob.statusTopLeft, code, id);
      assert.deepEqual(reads(blob), [['statusTopLeft', STOCKS + '/' + id, '60']], JSON.stringify(every) + ': ' + id);
    });
  });
});

test('a Tide slot that moves reads Tide as the Tide slot does, so the Updates Tide had goes', () => {
  const blob = holding([TIDE + '!tide/spot/next_high!1!until'], { pluginValueEvery: TIDE + '=15~' + STOCKS + '=30' });
  move(blob);
  assert.equal(blob[SLOT], 'tide');
  assert.equal(blob.pluginValueEvery, STOCKS + '=30', 'another plugin\'s Updates stays');
  assert.deepEqual(reads(blob), [[SLOT, TIDE + '/tide/spot/next_high', '360']], 'every 6 hours, as a tide passes too');
  const stays = holding([TIDE + '!tide/spot/next_high!1', STOCKS + '!finance/stock/price!1'],
    { pluginValueEvery: TIDE + '=15' });
  move(stays);
  assert.deepEqual([stays[SLOT], stays.pluginValueEvery], ['pluginValue', TIDE + '=15'], 'no move, no change');
});

test('a calendar slot moves to the Next event where it shows the next event, which it then shows as it did', () => {
  let blob = holding([CALENDAR + '!calendar/event/name!1', CALENDAR + '!calendar/event/starts_at!1!hm']);
  move(blob);
  assert.deepEqual([blob[SLOT], blob.nextEventWindow, blob.nextEventAllDay], ['nextEvent', 'any', 'show'],
    'the first event however far off, all day or not, as the Plugin value slot showed it');
  assert.equal(blob[KEYS_OF.own], true, 'its words its own, though they read as the Name and start time choice');
  assert.deepEqual([appSlots.choiceOf(appSlots.APPS.nextEvent, appSlots.slotOf(blob, SLOT)).show,
    appSlots.slotOf(blob, SLOT).own], ['nameStart', true]);
  blob = holding([CALENDAR + '!calendar/event/name!1'], { nextEventWindow: '60', nextEventAllDay: 'skip' });
  move(blob);
  assert.deepEqual([blob[SLOT], blob.nextEventWindow, blob.nextEventAllDay], ['nextEvent', '60', 'skip'],
    'the rows set stay');
  [holding([CALENDAR + '!calendar/event/name!2']), holding([CALENDAR + '!calendar/event/name!=e-7=Dentist']),
    holding([CALENDAR + '!calendar/event/location!1']),
    holding([CALENDAR + '!calendar/event/name!1', CALENDAR + '!calendar/event/location!1'])].forEach((stored) => {
    const kept = Object.assign({}, stored);
    assert.deepEqual(move(stored), { changed: false, send: false },
      'the event after next, one exact event, or a property the Next event doesn\'t read: ' + stored[KEYS_OF.values]);
    assert.deepEqual(stored, kept);
  });
});

test('a slot stays a Plugin value slot where its values are mixed, none, or no supported app\'s', () => {
  [holding([STOCKS + '!finance/stock/ticker!1', PHONE + '!phone/phone_state/battery_level!1']),
    holding([HUE + '!home/home_lights/on!1', GOOGLE_HOME + '!home/device/on!1']),
    holding([WEATHER_PLUGIN + '!weather/location/humidity!1']),
    holding([PREFERENCES + '!preferences/complications/2!1']),
    holding(['d008a08a-6e34-4cc4-98dc-bae02ce5e087!muninn/stats/batteryLife!1']),
    holding([STOCKS + '!finance/index/price!1']),
    holding([HUE + '!home/device/on!1']),
    holding([]),
    holding(['not a value', STOCKS + '!finance/stock/price!1']),
    { [SLOT]: 'stock', [KEYS_OF.values]: STOCKS + '!finance/stock/price!1' },
    { [SLOT]: 'temp', [KEYS_OF.values]: STOCKS + '!finance/stock/price!1' }].forEach((stored) => {
    const blob = Object.assign({}, stored);
    assert.deepEqual(move(blob), { changed: false, send: false }, JSON.stringify(stored));
    assert.deepEqual(blob, stored);
  });
});

test('every slot of every bar moves, once', () => {
  const values = STOCKS + '!finance/stock/price!1';
  const blob = {};
  catalog.everySlotKey().forEach((slotKey) => {
    blob[slotKey] = 'pluginValue';
    blob[catalog.pluginValueKeys(slotKey).values] = values;
  });
  move(blob);
  catalog.everySlotKey().forEach((slotKey) => assert.equal(blob[slotKey], 'stock', slotKey));
  const once = Object.assign({}, blob);
  assert.deepEqual(move(blob), { changed: false, send: false });
  assert.deepEqual(blob, once);
});

test('the ledger runs it right after the move onto values, marks it at once and counts it reset-safe', () => {
  const at = registry.findIndex((entry) => entry.key === KEYS.APP_SLOTS_MIGRATION_KEY);
  assert.equal(registry[at].key, 'v3.5.0_app_slots_migration');
  assert.equal(registry[at - 1].key, KEYS.PLUGIN_VALUE_TEXT_MIGRATION_KEY);
  assert.equal(registry[at].run, move);
  assert.deepEqual([registry[at].markOn, registry[at].markOnReset], ['now', true]);
});

test('an install from before 3.5.0 whose Plugin value slot showed a share price shows it in a Stock slot', () => {
  const blob = { statusTopLeft: 'pluginValue', pluginValuePlugin: STOCKS, pluginValueId: 'finance/stock/price',
    pluginValueEvery: '30' };
  const from = registry.findIndex((entry) => entry.key === KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY);
  registry.slice(from).forEach((entry) => entry.run(blob, {}));
  assert.equal(blob.statusTopLeft, 'stock');
  assert.deepEqual(statusLines.wantedPluginValues(blob, { platform: 'basalt' }).map((slot) => [slot.slotKey,
    slot.source.key, slot.every]), [['statusTopLeft', STOCKS + '/finance/stock/price', '30']]);
});
