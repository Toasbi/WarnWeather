'use strict';
// 3.5.0 gave each Plugin value slot values and a slot text (migrations/status-slots.js
// movePluginValueOntoValues): a slot that kept the settings before them (its plugin, value, Which,
// label and Updates) takes its pick as its one value, its label as its words where it printed
// one, and each plugin the shortest Updates of the slots that read it. The old settings go.
const test = require('node:test');
const assert = require('node:assert/strict');
const statusSlots = require('../../../../src/pkjs/settings/domain/migrations/status-slots.js');
const registry = require('../../../../src/pkjs/settings/domain/migrations/registry.js');
const KEYS = require('../../../../src/pkjs/settings/domain/storage-keys.js');
const catalog = require('../../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const statusLines = require('../../../../src/pkjs/status-bars/domain/status-lines.js');
const pluginValues = require('../../../../src/pkjs/status-bars/domain/plugin-values.js');
const pluginSlots = require('../../../../src/pkjs/status-bars/domain/plugin-value-slots.js');

const move = statusSlots.movePluginValueOntoValues;
const HUE = 'aaaaaaaa-0000-0000-0000-000000000001';
const STOCKS = 'bbbbbbbb-0000-0000-0000-000000000002';
const CALENDAR = '00000000-0000-0000-0001-000000000002';
const EVERY = pluginSlots.EVERY_KEY;

/**
 * @param {string} slotKey A slot. @param {Object} parts Its Plugin value settings by part
 *   (catalog pluginValueKeys): plugin, id, instance, look, icon, label, every, text, values.
 * @returns {Object} Settings holding them under the slot's own keys.
 */
function own(slotKey, parts) {
  const keys = catalog.pluginValueKeys(slotKey);
  return Object.fromEntries(Object.keys(parts).map((part) => [keys[part], parts[part]]));
}

/**
 * @param {string} slotKey A slot holding the item. @param {Object} parts Its settings (own).
 * @returns {Object} Settings.
 */
function holding(slotKey, parts) {
  return { [slotKey]: 'pluginValue', ...own(slotKey, parts) };
}

test.beforeEach((t) => { t.mock.method(console, 'log', () => {}); });

test('a slot\'s pick becomes its one value at the first place, its Look and icon stay and the old settings go', () => {
  const blob = holding('statusTopMid', { plugin: HUE.toUpperCase(), id: 'home/room_lights/on', look: 'both',
    icon: 'plug' });
  assert.deepEqual(move(blob), { changed: true, send: false });
  assert.deepEqual(blob, holding('statusTopMid', { look: 'both', icon: 'plug',
    values: HUE + '!home/room_lights/on!1' }), 'the uuid in lower case, the slot text unset: the value alone');
  assert.deepEqual(pluginSlots.slotOf(blob, 'statusTopMid'), { text: '{1}', look: 'both', icon: 'plug',
    values: [{ source: HUE, path: 'home/room_lights/on', position: 1, id: '', name: '', format: '', decimals: '',
      pluginName: '', valueName: '' }] });
});

test('the entry it picked (Which) becomes an exact item, its id written so the values read it back', () => {
  const blob = holding('statusTopLeft', { plugin: STOCKS, id: 'finance/stock/price', instance: 'a!b~c/d' });
  move(blob);
  const value = pluginSlots.slotOf(blob, 'statusTopLeft').values[0];
  assert.deepEqual([value.position, value.id, value.name], [0, 'a!b~c/d', '']);
  assert.equal(pluginSlots.sourceOfValue(value).key,
    pluginValues.sourceOf({ plugin: STOCKS, id: 'finance/stock/price', instance: 'a!b~c/d' }).key,
    'the source it was read from: the value kept of it still shows');
});

test('a complication becomes the complication at its place', () => {
  const blob = holding('statusTopRight', { plugin: pluginValues.PREFERENCES, id: 'preferences/complications/2',
    every: '30' });
  move(blob);
  assert.deepEqual(blob, Object.assign(holding('statusTopRight', { values: 'c2' }),
    { [EVERY]: pluginValues.PREFERENCES + '=30' }), 'its Updates under the Preferences plugin');
});

test('a label printed beside an icon that turns becomes the slot\'s words, its value kept for the icon', () => {
  const blob = holding('statusTopMid', { plugin: HUE, id: 'home/room_lights/on', look: 'both', icon: 'wifi',
    label: ' Hall {lamp} ' });
  move(blob);
  assert.deepEqual(blob, holding('statusTopMid', { look: 'both', icon: 'wifi', values: HUE + '!home/room_lights/on!1',
    text: 'Hall {{lamp}}' }));
  const slot = pluginSlots.slotOf(blob, 'statusTopMid');
  assert.deepEqual(pluginSlots.piecesOf(slot.text), [{ words: 'Hall {lamp}' }], 'no token: the words alone');
  [{ look: 'text', icon: 'wifi' }, { look: 'both', icon: 'plug' }, { look: 'icon', icon: 'wifi' }].forEach((drawn) => {
    const shown = holding('statusTopMid', Object.assign({ plugin: HUE, id: 'home/room_lights/on', label: 'Hall' },
      drawn));
    move(shown);
    assert.equal(shown.statusTopMidPluginValueText, undefined, 'a label that did not show: ' + JSON.stringify(drawn));
    assert.equal(shown.statusTopMidPluginValueLabel, undefined);
  });
});

test('a label is the slot\'s words only where the value it read last was on or off, as it printed then', () => {
  const key = pluginValues.sourceOf({ plugin: HUE, id: 'home/room_lights/on' }).key;
  const parts = { plugin: HUE, id: 'home/room_lights/on', look: 'both', icon: 'wifi', label: 'Hall' };
  const kept = (reading) => ({ pluginValues: { [key]: { source: key, reading: reading, at: 1, validUntil: 0 } } });
  const on = holding('statusTopMid', parts);
  move(on, kept({ state: true, short: 'On' }));
  assert.equal(on.statusTopMidPluginValueText, 'Hall');
  const number = holding('statusTopMid', parts);
  move(number, kept({ number: 23, unit: '%' }));
  assert.equal(number.statusTopMidPluginValueText, undefined, 'it printed the number, as its slot text does now');
  assert.equal(number.statusTopMidPluginValueLabel, undefined, 'the label goes all the same');
  const words = holding('statusTopMid', parts);
  move(words, kept({ short: 'Away' }));
  assert.equal(words.statusTopMidPluginValueText, undefined, 'nor words');
  const unread = holding('statusTopMid', parts);
  move(unread, { pluginValues: {} });
  assert.equal(unread.statusTopMidPluginValueText, 'Hall', 'none read: its Label row was for a value on or off');
  const other = holding('statusTopMid', parts);
  move(other, { pluginValues: { [STOCKS + '/home/room_lights/on']: { reading: { number: 1 } } } });
  assert.equal(other.statusTopMidPluginValueText, 'Hall', 'another source\'s value says nothing of it');
});

test('each plugin takes the shortest Updates of the slots that read it on a schedule', () => {
  const blob = Object.assign(
    holding('statusTopLeft', { plugin: HUE, id: 'home/room_lights/on', every: '180' }),
    holding('statusTopMid', { plugin: HUE, id: 'home/room_lights/brightness', every: '30' }),
    holding('statusTopRight', { plugin: STOCKS, id: 'finance/stock/price', every: '360' }),
    holding('statusForecastLeft', { plugin: STOCKS, id: 'finance/stock/day_change', every: 'nonsense' }),
    holding('statusForecastMid', { plugin: CALENDAR, id: 'calendar/event/starts_at', every: '15' }),
    // A slot that no longer holds the item keeps its value for a later pick, but reads nothing now.
    { statusForecastRight: 'date' }, own('statusForecastRight', { plugin: HUE, id: 'home/room_lights/on', every: '15' }));
  move(blob);
  assert.equal(blob[EVERY], HUE + '=30', 'Stocks at the hour a slot starts on stores nothing; the Calendar is read '
    + 'live, and the slot that holds another item reads nothing');
  assert.equal(blob.statusForecastRightPluginValueValues, HUE + '!home/room_lights/on!1');
  assert.ok(Object.keys(blob).every((key) => !/PluginValue(Plugin|Id|Instance|Label|Every)$/.test(key)),
    'no old setting left');
});

test('a plugin a slot on its values already reads keeps the shorter of the two', () => {
  const blob = Object.assign(holding('statusTopLeft', { plugin: HUE, id: 'home/room_lights/on', every: '15' }),
    holding('statusTopMid', { plugin: STOCKS, id: 'finance/stock/price', every: '180' }),
    { [EVERY]: HUE + '=60~' + STOCKS + '=60' });
  move(blob);
  assert.equal(blob[EVERY], HUE + '=15~' + STOCKS + '=60');
});

test('a slot already on its values keeps them, and loses what is left of the old settings', () => {
  const blob = holding('statusTopLeft', { plugin: HUE, id: 'home/room_lights/on', label: 'x', every: '15',
    values: STOCKS + '!finance/stock/price!2', text: 'AAPL {1}' });
  assert.deepEqual(move(blob), { changed: true, send: false });
  assert.deepEqual(blob, holding('statusTopLeft', { values: STOCKS + '!finance/stock/price!2', text: 'AAPL {1}' }));
});

test('a slot that picked no value starts on none, its Look and icon kept', () => {
  const blob = holding('statusTopLeft', { plugin: HUE, id: '', look: 'icon', icon: 'wifi', every: '15' });
  move(blob);
  assert.deepEqual(blob, holding('statusTopLeft', { look: 'icon', icon: 'wifi', values: '' }));
});

test('with no old settings it changes nothing, and it runs once more to no effect', () => {
  [{}, { statusTopLeft: 'pluginValue' }, holding('statusTopLeft', { look: 'both', icon: 'plug' }),
    holding('statusTopLeft', { values: HUE + '!home/room_lights/on!1' })].forEach((stored) => {
    const blob = Object.assign({}, stored);
    assert.deepEqual(move(blob), { changed: false, send: false }, JSON.stringify(stored));
    assert.deepEqual(blob, stored);
  });
  const blob = holding('statusTopLeft', { plugin: HUE, id: 'home/room_lights/on', every: '15' });
  move(blob);
  const once = Object.assign({}, blob);
  assert.deepEqual(move(blob), { changed: false, send: false });
  assert.deepEqual(blob, once);
});

test('the ledger runs it between the 3.5.0 moves, marks it at once and counts it reset-safe', () => {
  const at = registry.findIndex((entry) => entry.key === KEYS.PLUGIN_VALUE_TEXT_MIGRATION_KEY);
  const entry = registry[at];
  assert.equal(entry.key, 'v3.7.0_plugin_value_text_migration');
  assert.equal(entry.run, move);
  assert.equal(registry[at - 1].key, KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY);
  assert.equal(registry[at + 1].key, KEYS.APP_SLOTS_MIGRATION_KEY, 'which reads the values this one writes');
  assert.equal(entry.markOn, 'now');
  assert.equal(entry.markOnReset, true);
});

test('an install from before 3.5.0 reads what it read after both moves: each slot its set\'s source', () => {
  const blob = { statusTopLeft: 'pluginValue', statusTopRight: 'pluginValue', pluginValuePlugin: HUE,
    pluginValueId: 'home/room_lights/on', pluginValueIcon: 'plug', pluginValueEvery: '30' };
  registry.filter((entry) => [KEYS.PLUGIN_VALUE_SLOTS_MIGRATION_KEY, KEYS.PLUGIN_VALUE_TEXT_MIGRATION_KEY]
    .indexOf(entry.key) !== -1).forEach((entry) => entry.run(blob, {}));
  const wanted = statusLines.wantedPluginValues(blob, { platform: 'basalt' });
  assert.deepEqual(wanted.map((slot) => [slot.slotKey, slot.source.key, slot.every]), [
    ['statusTopLeft', HUE + '/home/room_lights/on', '30'],
    ['statusTopRight', HUE + '/home/room_lights/on', '30']]);
  assert.deepEqual(['statusTopLeft', 'statusTopRight'].map((slotKey) => {
    const slot = pluginSlots.slotOf(blob, slotKey);
    return [slot.look, slot.icon, slot.text];
  }), [['both', 'plug', '{1}'], ['both', 'plug', '{1}']]);
});
