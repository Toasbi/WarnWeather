'use strict';
// 3.5.0's test builds offered the Chance of precipitation and the Cloud cover as slots, which went
// before the release (the owner, 5 Dec: the radar tells the rain better), and the Next event slot,
// which went too (the owner, 6 Dec). A slot that holds one is Empty
// (migrations/status-slots.js emptyRetiredSlots), as the next bake packs it: without the move
// the settings page would put the slot's default in its place at the next Save.
const test = require('node:test');
const assert = require('node:assert/strict');
const statusSlots = require('../../../../src/pkjs/settings/domain/migrations/status-slots.js');
const registry = require('../../../../src/pkjs/settings/domain/migrations/registry.js');
const KEYS = require('../../../../src/pkjs/settings/domain/storage-keys.js');
const catalog = require('../../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const statusLines = require('../../../../src/pkjs/status-bars/domain/status-lines.js');
const { decodeLine } = require('../../../helpers/status-line-bytes.js');
const CALENDAR = require('../../../../src/pkjs/alerts/domain/countdown-plugins.js').OWN_CALENDAR;

const empty = statusSlots.emptyRetiredSlots;

/**
 * @param {Object} settings Stored settings. @param {Object} env The watch. @param {Date} date The bake's time.
 * @returns {Array<number>} The Watch bar's line as the bake packs it (STATUS_LINE_3_UINT8).
 */
function bake(settings, env, date) {
  return statusLines.buildStatusLines({ CITY: 'Bonn', SUN_EVENTS: [1, 0, 0, 0, 0] }, settings, env, date, {})
    .STATUS_LINE_3_UINT8;
}

test.beforeEach((t) => { t.mock.method(console, 'log', () => {}); });

test('a slot that holds the Chance of precipitation, the Cloud cover or the Next event is Empty, in every bar', () => {
  assert.deepEqual(statusSlots.RETIRED_SLOT_ITEMS, ['rainChance', 'cloud', 'nextEvent']);
  assert.equal(catalog.everySlotKey().length, 21, 'the four bars and bars 4 to 6');
  catalog.everySlotKey().forEach((key) => {
    ['rainChance', 'cloud', 'nextEvent'].forEach((code) => {
      const blob = { [key]: code };
      assert.deepEqual(empty(blob), { changed: true, send: false }, key + ' ' + code);
      assert.deepEqual(blob, { [key]: 'empty' }, key + ' ' + code);
    });
  });
});

test('every other item, the readings\' own settings and every other key stay as they are', () => {
  const stored = { statusForecastLeft: 'rainAmount', statusForecastMid: 'humidity', statusForecastRight: 'highLow',
    statusTopLeft: 'empty', secondaryLine: 'cloud', thirdLine: 'precip_prob', weatherSourceCloud: 'metno',
    weatherSourceRainChance: 'openmeteo', provider: 'rainChance', statusTopRightCountdown: 'cloud' };
  const blob = Object.assign({}, stored);
  assert.deepEqual(empty(blob), { changed: false, send: false });
  assert.deepEqual(blob, stored, 'the graph keeps its lines and their sources');
});

test('it runs once more to no effect, and never trips over an odd value', () => {
  const blob = { statusTopLeft: 'cloud', statusRadarMid: 'rainChance', statusBar5Right: 'cloud' };
  empty(blob);
  assert.deepEqual(blob, { statusTopLeft: 'empty', statusRadarMid: 'empty', statusBar5Right: 'empty' });
  assert.deepEqual(empty(blob), { changed: false, send: false });
  assert.deepEqual(empty({ statusTopRight: null, statusTopMid: 7, statusTopLeft: 'constructor' }),
    { changed: false, send: false });
});

test('the line bakes as it did: the watch already showed the slot empty', () => {
  const before = { statusTopLeft: 'cloud', statusTopMid: 'date', statusTopRight: 'rainChance' };
  const after = Object.assign({}, before);
  empty(after);
  const noon = new Date(2026, 11, 5, 12, 0, 0);
  const line = bake(after, { platform: 'basalt' }, noon);
  assert.deepEqual(line, bake(before, { platform: 'basalt' }, noon));
  assert.deepEqual([decodeLine(line)[0].kind, decodeLine(line)[2].kind], [catalog.KINDS.EMPTY, catalog.KINDS.EMPTY]);
});

test('a slot that held the Next event reads nothing, bakes Empty as before, and keeps its values', () => {
  const keys = catalog.pluginValueKeys('statusTopMid');
  const stored = { statusTopLeft: 'date', statusTopMid: 'nextEvent', statusTopRight: 'week',
    [keys.values]: CALENDAR + '!calendar/event/name!1~' + CALENDAR + '!calendar/event/starts_at!1!until',
    [keys.text]: '{1} {2}', [keys.look]: 'both', [keys.icon]: 'calendar' };
  const blob = Object.assign({}, stored);
  assert.deepEqual(empty(blob), { changed: true, send: false });
  assert.deepEqual(blob, Object.assign({}, stored, { statusTopMid: 'empty' }),
    'its values, text, Look and icon stay, as any slot that holds another item keeps its Plugin value\'s');
  const env = { platform: 'basalt', plugins: true };
  assert.deepEqual([statusLines.wantedPluginValues(stored, env), statusLines.wantedPluginValues(blob, env)], [[], []],
    'no read of the Calendar for it, before the move or after');
  const noon = new Date(2026, 11, 6, 12, 0, 0);
  const line = bake(blob, env, noon);
  assert.deepEqual(line, bake(stored, env, noon));
  assert.equal(decodeLine(line)[1].kind, catalog.KINDS.EMPTY);
});

test('the ledger runs it after the app slots\' move, marks it at once and counts it reset-safe', () => {
  const at = registry.findIndex((entry) => entry.key === KEYS.RETIRED_SLOTS_MIGRATION_KEY);
  assert.equal(registry[at].key, 'v3.5.0_retired_weather_slots_migration');
  assert.equal(registry[at - 1].key, KEYS.APP_SLOTS_MIGRATION_KEY);
  assert.equal(registry[at].run, empty);
  assert.deepEqual([registry[at].markOn, registry[at].markOnReset], ['now', true]);
});
