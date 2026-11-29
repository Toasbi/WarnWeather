// test/page/status-bars/plugin-value-page.test.js — the Plugin value slots' dialogs on the
// settings page, one per slot: the Plugin, Value, Look and Icon rows' lists (the plugins the phone
// listed as the page opened, userData.plugins), their hints, the Icon row's pictures, the line
// with the value read last (userData.pluginValues), the rows' changes, the Edit button that opens
// a slot's dialog, what a save stores, the slot reset and the bars' pictures.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const walk = require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
// The page's outlines, registered in PConf.icons as the page registers them (the engine is loaded).
const OUTLINES = require('../../../src/pkjs/page/status-bars/status-slot-icons.js').ICONS;
const page = require('../../../src/pkjs/page/status-bars/plugin-value-page.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { sample, barSlots } = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
const pluginReads = require('../../../src/pkjs/status-bars/domain/plugin-reads.js');
const { pluginValuePick } = require('../../helpers/status-slots.js');
const { PREFERENCES, PICK_DEFAULTS, UNPRINTABLE, ICON_FORMS, iconsThat } =
  require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const { reading } = require('../../helpers/plugin-host.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');

// The Which row's first choice, as it describes itself.
const FIRST_DESC = 'The first the plugin lists with this value. If that one stops sending it, the slot shows --.';

const PConf = global.PConf;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 10, 23, 12, 0, 0);
const BASALT = Object.assign(platform.computeEnv({ platform: 'basalt' }), { plugins: true });
const PHONE = '00000000-0000-0000-0001-000000000001';
const MUNINN = 'd008a08a-6e34-4cc4-98dc-bae02ce5e087';
/** What the phone lists (plugin-value-list.js listOf). */
const PLUGINS = [
  { uuid: PHONE, name: 'Phone', items: [
    { category: 'phone', item: 'phone_state', multiple: false, properties: ['battery_level', 'cell'] }] },
  { uuid: MUNINN, name: 'Muninn', items: [
    { category: 'muninn', item: 'stats', multiple: false, properties: ['daysRemaining'] },
    { category: 'muninn', item: 'estimate', multiple: true, properties: ['batteryLife'] }] }];
/** The slot whose dialog the tests open, unless one names another: the Watch bar's left. */
const SLOT = 'statusTopLeft';
const KEYS = catalog.pluginValueKeys(SLOT);
/** A pick's parts, in the catalog's order, and what each is on where the slot starts. */
const PARTS = Object.keys(KEYS);
// The slot text and the values first, which no row of the dialog writes yet: they read as not set.
const PARTS_AT_START = [undefined, undefined, '', '', '', 'text', 'switch', '', '60'];
/** The Phone plugin's Wi-Fi, a value that is on or off, with the Switch beside its text. */
const WIFI_BOTH = { plugin: PHONE, id: 'phone/phone_state/wifi', look: 'both', icon: 'switch' };

/**
 * Settings that pick for a slot.
 * @param {Object} pick {plugin, id, look, icon, label, every}, any of them (plugin-values.js pickOf).
 * @param {string} [slotKey] The slot (SLOT).
 * @returns {Object} The slot's Plugin value settings holding that pick.
 */
function pickIn(pick, slotKey = SLOT) {
  return pluginValuePick(slotKey, pick);
}
const LEVEL = pickIn({ plugin: PHONE, id: 'phone/phone_state/battery_level' });
const LEVEL_KEY = PHONE + '/phone/phone_state/battery_level';

/**
 * A resolver of a slot's dialog as the engine calls it: (S, env, the dialog's args).
 * @param {Function} fn The resolver (plugin-value-page.js).
 * @returns {function(Object, string=): *} It over settings, for SLOT or the slot given.
 */
const inSlot = (fn) => (S, slotKey = SLOT) => fn(S, BASALT, { slotKey: slotKey });
const pluginOptions = inSlot(page.pluginOptions);
const valueOptions = inSlot(page.valueOptions);

/**
 * A list's options without its groups: no header, and no child's marks.
 * @param {Array<Array>} options [label, value, meta?] options.
 * @returns {Array<Array>} The options themselves, each with what else its meta says, if anything.
 */
const ungrouped = (options) => options.filter((o) => !(o[2] && o[2].groupHeader)).map((o) => {
  const meta = Object.assign({}, o[2]);
  delete meta.groupChild;
  delete meta.groupEnd;
  return Object.keys(meta).length ? [o[0], o[1], meta] : [o[0], o[1]];
});
const pluginHint = inSlot(page.pluginHint);
const valueHint = inSlot(page.valueHint);
const lastLine = inSlot(page.lastLine);
const fromMuninn = inSlot(page.fromMuninn);
const iconOptions = inSlot(page.iconOptions);
const iconHint = inSlot(page.iconHint);
const labelShown = inSlot(page.labelShown);

/**
 * @param {string} key A settings key.
 * @returns {?Object} The one row of the schema that writes it.
 */
function rowOf(key) {
  let found = null;
  PConf.schemaWalk.eachItem(schema, (it) => { if (it.messageKey === key) { found = it; } });
  return found;
}

/**
 * A row's change, as the engine runs it (engine.js runOnChange): its hooks with the row's key
 * and its onChangeArgs, which name its slot.
 * @param {Object} S Settings (mutated). @param {string} key The row's key.
 * @param {*} oldV The value before. @param {*} newV The value now.
 * @returns {void}
 */
function changed(S, key, oldV, newV) {
  const row = rowOf(key);
  [].concat(row.onChange).forEach((id) => PConf.onChange.get(id)(S, oldV, newV, BASALT, key, row.onChangeArgs || {}));
}

/**
 * The Plugin row's change, as the engine runs it.
 * @param {Object} S Settings (mutated). @param {string} oldV The plugin before.
 * @param {string} newV The plugin now. @param {string} [slotKey] The slot (SLOT).
 * @returns {void}
 */
const picked = (S, oldV, newV, slotKey = SLOT) => changed(S, catalog.pluginValueKeys(slotKey).plugin, oldV, newV);

/**
 * The Value row's change, as the engine runs it.
 * @param {Object} S Settings (mutated). @param {string} [slotKey] The slot (SLOT).
 * @returns {void}
 */
const valuePicked = (S, slotKey = SLOT) =>
  changed(S, catalog.pluginValueKeys(slotKey).id, null, S[catalog.pluginValueKeys(slotKey).id]);

/**
 * A row's change to a choice, as the engine runs it: it stores the choice, then runs the hooks
 * with the one the slot held.
 * @param {Object} S Settings (mutated).
 * @param {string} part The row's part of the pick (catalog.pluginValueKeys: 'id', 'look', ...).
 * @param {string} value The choice picked. @param {string} [slotKey] The slot (SLOT).
 * @returns {void}
 */
const rowPicked = (S, part, value, slotKey = SLOT) => {
  const key = catalog.pluginValueKeys(slotKey)[part];
  const before = S[key];
  S[key] = value;
  changed(S, key, before, value);
};

/**
 * The phone's userData for one test, the way the page reads it (INJECTED_USERDATA).
 * @param {Object} t The test context (its after hook clears it).
 * @param {Object} data userData.
 * @returns {void}
 */
function userData(t, data) {
  global.INJECTED_USERDATA = data;
  t.after(() => { delete global.INJECTED_USERDATA; });
}

/**
 * The page's clock, for one test.
 * @param {Object} t The test context.
 * @param {number} ms Now.
 * @returns {void}
 */
function clock(t, ms) {
  t.mock.method(Date, 'now', () => ms);
}

/**
 * A value as the phone hands it (plugin-value-source.js forPage).
 * @param {Object} fields Its reading's set fields.
 * @param {Object} [extra] Its other fields.
 * @returns {Object} The value.
 */
function kept(fields, extra) {
  return Object.assign({ source: LEVEL_KEY, reading: reading(fields), at: NOW - 5 * MIN, validUntil: null },
    extra || {});
}

/**
 * userData.pluginValues as the phone hands it: each value under the key of the source a slot
 * shows (plugin-value-source.js forPage), its own source's but for a complication's.
 * @param {Object} value A value (kept). @param {string} [key] The source's key (its own).
 * @returns {Object} The map.
 */
const handed = (value, key = value.source) => ({ [key]: value });

test('the Plugin row lists None, then each plugin the phone listed', (t) => {
  userData(t, { plugins: PLUGINS });
  assert.deepEqual(pluginOptions({}), [['None', ''], ['Phone', PHONE], ['Muninn', MUNINN]]);
  assert.deepEqual(pluginOptions(LEVEL), [['None', ''], ['Phone', PHONE], ['Muninn', MUNINN]]);
});

test('a plugin the settings hold that the phone no longer lists stays, said as such', (t) => {
  userData(t, { plugins: PLUGINS });
  assert.deepEqual(pluginOptions(pickIn({ plugin: 'gone' })).slice(-1), [['Not on this phone', 'gone']]);
  assert.equal(pluginHint(pickIn({ plugin: 'gone' })),
    'This plugin is not on this phone. Until it is, the slot shows --.');
});

test('a phone that lists no plugin: None alone, and the hint says why', (t) => {
  [{}, { plugins: [] }, { plugins: 'x' }, null].forEach((data) => {
    global.INJECTED_USERDATA = data;
    assert.deepEqual(pluginOptions({}), [['None', '']], JSON.stringify(data));
    assert.equal(pluginHint({}), 'No app on this phone offers a value this slot can show.');
  });
  delete global.INJECTED_USERDATA;
  userData(t, { plugins: PLUGINS });
  assert.equal(pluginHint(LEVEL), null, 'a listed plugin needs no words');
});

test('a property\'s name made readable, after its item\'s where the plugin serves more than one', () => {
  [['battery_level', 'Battery level'], ['daysRemaining', 'Days remaining'], ['UVIndex', 'UV index'],
    ['uv_index', 'UV index'], ['5G', '5G'], ['mobile_data', 'Mobile data'], ['HTTPStatus', 'HTTP status'],
    ['wifi', 'Wifi'], ['a-b c', 'A b c'], ['location: uv_index', 'Location: UV index'], ['a: UVIndex', 'A: UV index'],
    ['stats: daysRemaining', 'Stats: days remaining'], ['aqi', 'AQI'], ['co2Level', 'CO2 level'], ['uvula', 'Uvula']]
    .forEach(([name, label]) => assert.equal(page.labelOf(name), label, name));
});

test('a value WarnWeather knows goes by its name for it, by its source\'s category and item', (t) => {
  const weather = { uuid: 'w', name: 'Weather', items: [{ category: 'weather', item: 'location', multiple: true,
    properties: ['precipitation', 'high', 'temperature'] }] };
  const other = { uuid: 'o', name: 'Garden', items: [{ category: 'garden', item: 'bed', multiple: false,
    properties: ['precipitation'] }, { category: 'garden', item: 'pond', multiple: false, properties: ['level'] }] };
  userData(t, { plugins: [weather, other] });
  assert.deepEqual(ungrouped(valueOptions(pickIn({ plugin: 'w', id: 'weather/location/high' }))).map((o) => o[0]),
    ['Chance of precipitation', 'Today\'s high', 'Temperature'], 'one it does not know by its property\'s');
  assert.deepEqual(ungrouped(valueOptions(pickIn({ plugin: 'o', id: 'garden/bed/precipitation' }))).map((o) => o[0]),
    ['Bed: precipitation', 'Pond: level'], 'the same property of another source: not the value WarnWeather knows');
});

test('the Value row lists the picked plugin\'s values, and keeps one it no longer offers under its name', (t) => {
  userData(t, { plugins: PLUGINS });
  assert.deepEqual(ungrouped(valueOptions(LEVEL)), [['Network type', 'phone/phone_state/cell'],
    ['Battery level', 'phone/phone_state/battery_level']], 'the one WarnWeather supports first');
  assert.deepEqual(ungrouped(valueOptions(pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining' }))),
    [['Days left', 'muninn/stats/daysRemaining'], ['Estimate: battery life', 'muninn/estimate/batteryLife']],
    'a plugin that serves more than one item: each value after its item, but one WarnWeather knows by its name');
  const old = pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi_name' });
  assert.deepEqual(valueOptions(old).slice(-1),
    [['Wifi name', 'phone/phone_state/wifi_name', { desc: 'Not offered now' }]]);
  assert.equal(valueHint(old), 'The plugin no longer offers this value. Until it does, the slot shows --.');
  assert.equal(valueHint(pickIn({ plugin: PHONE, id: 'phone/phone_state/network_code' })),
    'WarnWeather can\'t show this kind of value, so the slot shows --.', 'one the phone never reads: no value to show');
  const gone = pickIn({ plugin: 'gone', id: 'muninn/stats/daysRemaining' });
  assert.deepEqual(valueOptions(gone), [['Days left', 'muninn/stats/daysRemaining', { desc: 'Not offered now' }]],
    'a plugin not on this phone: its value, under its name');
  assert.equal(valueHint(gone), null, 'the Plugin row says it');
  assert.deepEqual(valueOptions({}), [], 'None: no values');
});

test('the Value row lists the values WarnWeather supports under Supported, then the rest under Raw values', (t) => {
  const weather = { uuid: 'w', name: 'Weather', items: [{ category: 'weather', item: 'location', multiple: true,
    properties: ['temperature', 'humidity', 'uv_index', 'high'] }] };
  const stocks = { uuid: 's', name: 'Stocks', items: [{ category: 'finance', item: 'stock', multiple: true,
    properties: ['day_change'] }] };
  userData(t, { plugins: [weather, stocks] });
  assert.deepEqual(valueOptions(pickIn({ plugin: 'w', id: 'weather/location/high' })), [
    ['Supported', '__hdr_supported', { disabled: true, groupHeader: true }],
    ['Humidity', 'weather/location/humidity', { groupChild: true, groupEnd: false }],
    ['Today\'s high', 'weather/location/high', { groupChild: true, groupEnd: true }],
    ['Raw values', '__hdr_raw', { disabled: true, groupHeader: true }],
    ['Temperature', 'weather/location/temperature', { groupChild: true, groupEnd: false }],
    ['UV index', 'weather/location/uv_index', { groupChild: true, groupEnd: true }]],
  'each group in the plugin\'s order; the weather WarnWeather draws itself is raw');
  assert.deepEqual(valueOptions(pickIn({ plugin: 's', id: 'finance/stock/day_change' })).map((o) => o[1]),
    ['__hdr_raw', 'finance/stock/day_change'], 'a group with none is left out');
});

test('a value WarnWeather supports starts the slot on its Look and icon, where the slot holds the ones the '
  + 'value before started it on', (t) => {
  const phone = { uuid: PHONE, name: 'Phone', items: [{ category: 'phone', item: 'phone_state', multiple: false,
    properties: ['battery_level', 'cell', 'wifi', 'mobile_data'], onOff: 12 }] };
  const calendar = { uuid: 'c', name: 'Calendar', items: [{ category: 'calendar', item: 'event', multiple: true,
    properties: ['name', 'starts_at'] }] };
  userData(t, { plugins: [phone, calendar] });
  const shown = (S) => [S[KEYS.id], S[KEYS.look], S[KEYS.icon]];
  const S = pickIn({});
  S[KEYS.plugin] = PHONE;
  picked(S, '', PHONE);
  assert.deepEqual(shown(S), ['phone/phone_state/cell', 'text', 'switch'],
    'a new plugin starts on the first value WarnWeather supports, the text alone for a network\'s name');
  const pick = (id) => rowPicked(S, 'id', id);
  pick('phone/phone_state/wifi');
  assert.deepEqual(shown(S), ['phone/phone_state/wifi', 'icon', 'wifi'], 'Wi-Fi: its icon alone');
  pick('phone/phone_state/mobile_data');
  assert.deepEqual(shown(S), ['phone/phone_state/mobile_data', 'both', 'phone'], 'its words beside the phone');
  pick('phone/phone_state/battery_level');
  assert.deepEqual(shown(S), ['phone/phone_state/battery_level', 'text', 'switch'],
    'a raw value: where any slot starts');
  S[KEYS.look] = 'both';
  S[KEYS.icon] = 'plug';
  pick('phone/phone_state/wifi');
  assert.deepEqual(shown(S), ['phone/phone_state/wifi', 'both', 'plug'], 'a Look and an icon of the user\'s stay');
  S[KEYS.plugin] = 'c';
  picked(S, PHONE, 'c');
  assert.deepEqual(shown(S), ['calendar/event/name', 'both', 'plug'], 'another plugin too');
  const fresh = pickIn({ plugin: 'c' });
  picked(fresh, '', 'c');
  assert.deepEqual(shown(fresh), ['calendar/event/name', 'both', 'calendar'], 'the next event beside the calendar');
  S[KEYS.look] = 'text';
  S[KEYS.icon] = 'switch';
  pick('calendar/event/starts_at');
  assert.deepEqual(shown(S), ['calendar/event/starts_at', 'text', 'switch'],
    'where any slot starts, but not where the value before starts it: the user\'s pick');
});

test('the Value row says when the plugin offers the value for more than one thing and the slot shows the first', (t) => {
  userData(t, { plugins: MUNINN_NAMED.concat([CALENDAR]) });
  const FIRST = 'The plugin offers this for more than one thing. The slot shows the first.';
  assert.equal(valueHint(pickIn({ plugin: CAL, id: 'calendar/event/starts_at' })), FIRST, 'the next event: no Which');
  assert.equal(valueHint(pickIn({ plugin: CAL, id: 'calendar/event/name' })), FIRST);
  assert.equal(valueHint(pickIn({ plugin: MUNINN, id: 'muninn/estimate/name' })), FIRST, 'an instance\'s name: no Which');
  assert.equal(valueHint(pickIn({ plugin: MUNINN, id: 'muninn/estimate/batteryLife' })), null, 'the Which row says it');
  assert.equal(valueHint(pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining' })), null);
});

// --- Which -----------------------------------------------------------------------

/** A calendar, whose events come by their start: the next is the first (plugin-values.js whichMayOffer). */
const CAL = 'ca1e0000-0000-0000-0000-000000000001';
const CALENDAR = { uuid: CAL, name: 'Calendar', items: [
  { category: 'calendar', item: 'event', multiple: true, properties: ['name', 'starts_at'] }] };
/** Muninn as the phone lists it with its estimates' drain and names too (PLUGINS), and its phones. */
const MUNINN_NAMED = PLUGINS.map((p) => (p.uuid !== MUNINN ? p : Object.assign({}, p, { items: [p.items[0],
  Object.assign({}, p.items[1], { properties: ['batteryLife', 'lastWeekRate', 'name'] }),
  { category: 'muninn', item: 'phones', multiple: true, properties: ['drain'] }] })));
/** Muninn's estimates, one per watch, by the item, and the names the last read brought of them. */
const ESTIMATES = MUNINN + '/muninn/estimate';
const NAMED = { [ESTIMATES]: [{ id: 'w-1', name: 'Time 2' }, { id: 'w-2', name: 'Pebble 2 Duo' }] };
const DAYS = { plugin: MUNINN, id: 'muninn/estimate/batteryLife' };
/** @param {string} instance An estimate's id. @returns {Object} Settings: the slot picks its days per charge. */
const daysPick = (instance) => pickIn(Object.assign({ instance }, DAYS));
const whichShown = inSlot(page.whichShown);
const instanceOptions = inSlot(page.instanceOptions);
const instanceHint = inSlot(page.instanceHint);

test('the Which row: for a value the plugin offers for more than one thing, but where the first is the one that matters', (t) => {
  userData(t, { plugins: MUNINN_NAMED.concat([CALENDAR]) });
  assert.equal(whichShown(pickIn(DAYS)), true);
  [['one thing', { plugin: MUNINN, id: 'muninn/stats/daysRemaining' }],
    ['the next event', { plugin: CAL, id: 'calendar/event/starts_at' }],
    ['an instance\'s name, which labels it', { plugin: MUNINN, id: 'muninn/estimate/name' }],
    ['no value', { plugin: MUNINN, id: '' }], ['no plugin', {}],
    ['a value the plugin offers no more', { plugin: MUNINN, id: 'muninn/estimate/gone' }],
    ['a complication', { plugin: PREFERENCES, id: 'preferences/complications/0', instance: 'w-1' }]]
    .forEach(([why, pick]) => assert.equal(whichShown(pickIn(pick)), false, why));
  assert.equal(whichShown(pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', instance: 'w-1' })), true,
    'wherever the slot picks an instance, so the row can put it back on the first');
  assert.equal(whichShown(pickIn({ plugin: 'gone', id: 'a/b/c', instance: 'w-1' })), true, 'a plugin not on the phone too');
});

test('the Which row lists the first, then each instance the last read brought, by its name; then the slot\'s own', (t) => {
  userData(t, { plugins: PLUGINS, pluginInstances: NAMED });
  assert.deepEqual(instanceOptions(pickIn(DAYS)), [['The first', '', { desc: FIRST_DESC }],
    ['Time 2', 'w-1'], ['Pebble 2 Duo', 'w-2']]);
  assert.deepEqual(instanceOptions(daysPick('w-2')), instanceOptions(pickIn(DAYS)),
    'one it lists');
  assert.deepEqual(instanceOptions(daysPick('w-9')).slice(-1), [['Your pick', 'w-9']],
    'one the last read did not bring');
  assert.equal(instanceHint(daysPick('w-9')),
    'The plugin no longer sends this one. Until it does, the slot shows --.');
  assert.equal(instanceHint(pickIn(DAYS)), null);
  assert.equal(instanceHint(daysPick('w-2')), null);
  const upper = { [MUNINN.toUpperCase() + '/muninn/estimate']: NAMED[ESTIMATES] };
  userData(t, { plugins: PLUGINS, pluginInstances: upper });
  assert.equal(instanceOptions(pickIn(DAYS)).length, 1, 'the item\'s names are kept by its uuid in lower case');
});

test('the Which row numbers the instances that share a name, in the plugin\'s order, so each can be told apart', (t) => {
  userData(t, { plugins: PLUGINS, pluginInstances: { [ESTIMATES]: [{ id: 'l-1', name: 'Lamp' }, { id: 'd', name: 'Desk' },
    { id: 'l-2', name: 'Lamp' }, { id: 'c', name: 'constructor' }] } });
  assert.deepEqual(instanceOptions(pickIn(DAYS)), [['The first', '', { desc: FIRST_DESC }],
    ['Lamp (1)', 'l-1'], ['Desk', 'd'], ['Lamp (2)', 'l-2'], ['constructor', 'c']]);
});

test('the Which row before a read brought any names, or where the plugin sends none', (t) => {
  userData(t, { plugins: PLUGINS });
  const NONE_YET = 'The names come with the slot\'s next read. Open the settings again after it to pick one.';
  assert.deepEqual(instanceOptions(pickIn(DAYS)), [['The first', '', { desc: FIRST_DESC }]]);
  assert.equal(instanceHint(pickIn(DAYS)), NONE_YET);
  assert.deepEqual(instanceOptions(daysPick('w-1')).slice(-1), [['Your pick', 'w-1']]);
  assert.equal(instanceHint(daysPick('w-1')), NONE_YET, 'not gone: not read yet');
  userData(t, { plugins: PLUGINS, pluginInstances: { [ESTIMATES]: [] } });
  assert.equal(instanceHint(pickIn(DAYS)),
    'The plugin sends no names to pick from, so the slot shows the first it lists with this value.');
  userData(t, { plugins: PLUGINS, pluginInstances: { [ESTIMATES]: [null, { id: '', name: 'x' }, { id: 5, name: 'x' },
    { id: 'w-3' }, { id: 'w-4', name: '' }, { id: 'w'.repeat(65), name: 'Long' }, { id: 'w-1', name: 'Time 2' }] } });
  assert.deepEqual(instanceOptions(pickIn(DAYS)).slice(1), [['Time 2', 'w-1']],
    'one without an id a slot can pick or a name is left out');
  userData(t, { plugins: PLUGINS, pluginInstances: { [ESTIMATES]: 'w-1' } });
  assert.equal(instanceHint(pickIn(DAYS)), NONE_YET, 'a list that is none');
});

test('another plugin, or a value of another item, starts on the first; another value of the item keeps its instance', (t) => {
  userData(t, { plugins: MUNINN_NAMED, pluginInstances: NAMED });
  const S = daysPick('w-2');
  rowPicked(S, 'id', 'muninn/estimate/lastWeekRate');
  assert.equal(S[KEYS.instance], 'w-2', 'the same item\'s');
  rowPicked(S, 'id', 'muninn/estimate/name');
  assert.equal(S[KEYS.instance], '', 'its name, which offers no Which row');
  rowPicked(S, 'id', 'muninn/estimate/batteryLife');
  S[KEYS.instance] = 'w-2';
  rowPicked(S, 'id', 'muninn/phones/drain');
  assert.equal(S[KEYS.instance], '', 'another item\'s, though it offers Which too');
  rowPicked(S, 'id', 'muninn/estimate/batteryLife');
  S[KEYS.instance] = 'w-2';
  rowPicked(S, 'id', 'muninn/stats/daysRemaining');
  assert.equal(S[KEYS.instance], '', 'one that offers no Which');
  S[KEYS.id] = DAYS.id;
  S[KEYS.instance] = 'w-2';
  picked(S, MUNINN, PHONE);
  assert.equal(S[KEYS.instance], '', 'another plugin\'s');
});

test('the Which row sits right below the Value row and keeps nothing it does not pick', () => {
  const row = rowOf(KEYS.instance);
  assert.equal(row.label, 'Which');
  assert.equal(row.sticky, false);
  assert.equal(row.defaultValue, '');
  assert.deepEqual(row.showWhen, { all: [{ when: 'pluginValueOnOldKeys', args: { slotKey: SLOT } },
    { when: 'pluginValueWhichShown', args: { slotKey: SLOT } }] }, 'on the old keys alone');
  const rows = [];
  PConf.schemaWalk.eachItem(schema, (it) => { if (it.messageKey) { rows.push(it.messageKey); } });
  assert.equal(rows.indexOf(KEYS.instance), rows.indexOf(KEYS.id) + 1);
});

test('a new plugin starts on its first value; None on none', (t) => {
  userData(t, { plugins: PLUGINS });
  const S = Object.assign({}, LEVEL, { [KEYS.id]: 'phone/phone_state/cell' });
  picked(S, PHONE, PHONE);
  assert.equal(S[KEYS.id], 'phone/phone_state/cell', 'the same plugin keeps its value');
  picked(S, PHONE, MUNINN);
  assert.equal(S[KEYS.id], 'muninn/stats/daysRemaining');
  picked(S, MUNINN, '');
  assert.equal(S[KEYS.id], '');
  picked(S, '', 'gone');
  assert.equal(S[KEYS.id], '', 'a plugin the phone does not list');
});

test('the last line: the value read last, as a middle slot prints it, and how long ago', (t) => {
  clock(t, NOW);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ short: '87%', number: 87, unit: '%' })) });
  assert.equal(lastLine(LEVEL), '87% (5 min ago).');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ number: 12345, unit: 'kWh' }));
  assert.equal(lastLine(LEVEL), '12345 kWh (5 min ago).', 'the middle slot has room for the unit');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ short: '<b>87</b>' }));
  assert.equal(lastLine(LEVEL), '&lt;b&gt;87&lt;/b&gt; (5 min ago).', 'another app\'s text, escaped');
});

/**
 * @param {number} days Days after NOW's, here.
 * @returns {Date} 13:40 here on that day.
 */
function twentyTo2(days) {
  const today = new Date(NOW);
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, 13, 40, 0);
}

test('the last line and the bars\' pictures print a moment as the watch does: a clock time in the user\'s format', (t) => {
  clock(t, NOW);
  const at = twentyTo2(0).getTime();
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ time: at, number: at })) });
  const S = Object.assign({ [SLOT]: 'pluginValue', axisTimeFormat: '12h', timeShowAmPm: true }, LEVEL);
  assert.equal(lastLine(S), '1:40p (5 min ago).');
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.EDGE_TEXT_MAX, env: BASALT, slotKey: SLOT }), '1:40p');
  assert.equal(lastLine(LEVEL), '13:40 (5 min ago).', '24 hours');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: true }));
  assert.equal(lastLine(LEVEL), 'on (5 min ago).');
});

test('the last line and the bars\' pictures print a moment on another day with its day, as the watch does', (t) => {
  clock(t, NOW);
  const tomorrow = twentyTo2(1);
  const day = 'SunMonTueWedThuFriSat'.substr(tomorrow.getDay() * 3, 3);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ time: tomorrow.getTime() })) });
  const S = Object.assign({ [SLOT]: 'pluginValue' }, LEVEL);
  assert.equal(lastLine(S), day + ' 13:40 (5 min ago).');
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.MID_TEXT_MAX, env: BASALT, slotKey: SLOT }), day + ' 13:40');
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.EDGE_TEXT_MAX, env: BASALT, slotKey: SLOT }),
    day.slice(0, 2) + ' 13:40', 'an edge: its weekday in two letters');
});

test('the last line: a value too old to show says what the watch shows instead', (t) => {
  clock(t, NOW);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ short: '87%' }, { at: NOW - 4 * HOUR })) });
  assert.equal(lastLine(LEVEL),
    '87% (4 h ago). It is too old to show, so the watch shows -- until a new one comes in.');
});

test('the last line: nothing read yet for the source the rows pick, and nothing while none is picked', (t) => {
  clock(t, NOW);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ short: '87%' })) });
  const NOTHING = 'None yet. When you pick a value and save, the watch shows it within about a minute.';
  assert.equal(lastLine(Object.assign({}, LEVEL, { [KEYS.id]: 'phone/phone_state/cell' })), NOTHING,
    'another value\'s');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ short: '87%' }, { source: PHONE + '/phone/phone_state/cell' }),
    LEVEL_KEY);
  assert.equal(lastLine(LEVEL), NOTHING, 'a value of another source, under the source the rows pick');
  global.INJECTED_USERDATA.pluginValues = {};
  assert.equal(lastLine(LEVEL), NOTHING);
  global.INJECTED_USERDATA.pluginValues = null;
  assert.equal(lastLine(LEVEL), NOTHING);
  assert.equal(lastLine({}), '');
});

test('the bars\' pictures print the value read last at each slot\'s room, else --', (t) => {
  clock(t, NOW);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ number: 12345, unit: 'kWh' })) });
  const S = Object.assign({ [SLOT]: 'pluginValue' }, LEVEL);
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.EDGE_TEXT_MAX, env: BASALT, slotKey: SLOT }), '12345');
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.MID_TEXT_MAX, env: BASALT, slotKey: SLOT }), '12345 kWh');
  assert.equal(page.barText(Object.assign({}, S, { [KEYS.id]: 'phone/phone_state/cell' }), 19, SLOT), '--',
    'another value\'s');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ short: '87%' }, { at: NOW - 3 * HOUR }));
  assert.equal(page.barText(S, 19, SLOT), '--', 'too old for the watch to show');
  global.INJECTED_USERDATA = {};
  assert.equal(page.barText(S, 19, SLOT), '--', 'none read');
});

// --- the user's complications ---------------------------------------------------

/**
 * What the phone lists: Preferences among the plugins, with the user's complications.
 * @param {*} list Its complications (plugin-value-list.js complicationsFor).
 * @returns {Array<Object>} The plugins.
 */
const withPrefs = (list) => PLUGINS.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [], complications: list }]);
const COMPLICATIONS = [
  { position: 0, property: 'temperature', category: 'weather', item: 'location' },
  { position: 1, property: 'battery_level', category: 'phone', item: 'phone_state' },
  { position: 2, property: 'starts_at', category: 'calendar', item: 'event', why: 'Calendar' },
  { position: 3, property: 'daysRemaining', category: 'muninn', item: 'stats' },
  { position: 4, property: 'ringing', category: 'phone', item: 'find_my_phone', why: '' }];
const PLACE = (n) => pickIn({ plugin: PREFERENCES, id: 'preferences/complications/' + n });

test('the Preferences plugin is listed as Complications, right after None, wherever the phone lists it', (t) => {
  userData(t, { plugins: withPrefs(COMPLICATIONS) });
  const COMPLICATIONS_ENTRY = ['Complications', PREFERENCES, { desc: 'Your picks in the Pebble app' }];
  assert.deepEqual(pluginOptions({}),
    [['None', ''], COMPLICATIONS_ENTRY, ['Phone', PHONE], ['Muninn', MUNINN]]);
  assert.deepEqual(pluginOptions(PLACE(0)), [['None', ''], COMPLICATIONS_ENTRY, ['Phone', PHONE],
    ['Muninn', MUNINN]], 'picked');
  global.INJECTED_USERDATA.plugins = withPrefs(COMPLICATIONS).reverse();
  assert.deepEqual(pluginOptions({}),
    [['None', ''], COMPLICATIONS_ENTRY, ['Muninn', MUNINN], ['Phone', PHONE]], 'the others in the phone\'s order');
});

test('its values are the complications by their places, each by what it shows, none of the plumbing', (t) => {
  userData(t, { plugins: withPrefs(COMPLICATIONS) });
  assert.deepEqual(valueOptions(PLACE(0)), [
    ['1 · Temperature (weather)', 'preferences/complications/0'],
    ['2 · Battery level (phone)', 'preferences/complications/1'],
    ['3 · Next event\'s start (calendar)', 'preferences/complications/2', { disabled: true,
      desc: 'Needs the Calendar permission, which WarnWeather never asks for' }],
    ['4 · Days left (muninn)', 'preferences/complications/3'],
    ['5 · Ringing (phone)', 'preferences/complications/4', { disabled: true,
      desc: 'WarnWeather cannot read it here' }]]);
  assert.deepEqual(valueOptions(PLACE(1)).map((o) => o[1]), valueOptions(PLACE(0)).map((o) => o[1]),
    'the same list, whichever is picked');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 1, property: 'battery_level', category: 'phone' }]);
  assert.deepEqual(valueOptions(PLACE(1)), [['2 · Battery level (phone)', 'preferences/complications/1']],
    'an empty place is not listed: the others keep their numbers');
  assert.deepEqual(valueOptions(PLACE(3)), [['2 · Battery level (phone)', 'preferences/complications/1'],
    ['4 · Empty', 'preferences/complications/3']], 'one the settings hold where the place is empty now');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 0, property: 'hourly_UV_index', category: 'smartHome' }]);
  assert.equal(valueOptions(PLACE(0))[0][0], '1 · Hourly UV index (smart home)', 'names made readable');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 0, property: 'state', category: 'lights',
    why: 'ReadWatchSettings' }]);
  assert.equal(valueOptions(PLACE(0))[0][2].desc, 'Needs the Read watch settings permission, which WarnWeather '
    + 'never asks for');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 0, property: 'state', category: 'lights',
    why: pluginReads.ANOTHER_APPS }]);
  assert.equal(valueOptions(PLACE(0))[0][2].desc, 'Needs a permission of another app',
    'one another app\'s plugin defines: WarnWeather can never declare it');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 0, property: 'level', category: 'tides', why: 'Internet' }]);
  assert.equal(valueOptions(PLACE(0))[0][2].desc, 'Needs internet access WarnWeather doesn\'t have',
    'WarnWeather asks for Internet, for its own sites only');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 0, property: 'hourly_temperature', category: 'weather',
    why: UNPRINTABLE }]);
  assert.equal(valueOptions(PLACE(0))[0][2].desc, 'WarnWeather can\'t show this kind of value',
    'a series of hours: the slot prints one reading');
  [[], null, undefined, 'x'].forEach((list) => {
    global.INJECTED_USERDATA.plugins = withPrefs(list);
    assert.deepEqual(valueOptions(PLACE(0)), [['1 · Empty', 'preferences/complications/0']], String(list));
  });
});

test('the Value row\'s hint says where the complications are set, that the slot follows the one picked, '
  + 'and why it shows -- where it does', (t) => {
  userData(t, { plugins: withPrefs(COMPLICATIONS) });
  const hint = 'Your complications in the Pebble app (Settings › Plugins › Complications). The slot '
    + 'follows the one you pick when you change it there.';
  [PLACE(0), PLACE(3), pickIn({ plugin: PREFERENCES, id: '' })].forEach((S) =>
    assert.equal(valueHint(S), hint, S[KEYS.id]));
  assert.equal(valueHint(PLACE(2)), hint + ' Needs the Calendar permission, which WarnWeather never asks for, '
    + 'so the slot shows --.', 'one it may not read: the place\'s complication changed in the Pebble app since');
  assert.equal(valueHint(PLACE(4)), hint + ' WarnWeather cannot read it here, so the slot shows --.');
  assert.equal(valueHint(PLACE(9)), hint + ' This place is empty there, so the slot shows --.');
  global.INJECTED_USERDATA.plugins = withPrefs([]);
  assert.equal(valueHint(PLACE(0)), hint + ' This place is empty there, so the slot shows --.', 'none set up');
  assert.equal(valueHint(pickIn({ plugin: PREFERENCES, id: '' })), hint, 'none set up, none picked');
  global.INJECTED_USERDATA.plugins = withPrefs([{ position: 0, property: 'p', category: 'c', why: '<b>' }]);
  assert.equal(valueHint(PLACE(0)), hint + ' Needs the &lt;b&gt; permission, which WarnWeather never asks for, '
    + 'so the slot shows --.', 'another app\'s words, escaped: the hint is HTML');
});

test('a pick of the Preferences plugin\'s own reading, which 3.4.0 listed, is a value the plugin no longer offers', (t) => {
  userData(t, { plugins: withPrefs(COMPLICATIONS) });
  const S = pickIn({ plugin: PREFERENCES, id: 'preferences/weather_location/latitude' });
  assert.equal(valueHint(S), 'The plugin no longer offers this value. Until it does, the slot shows --.');
  assert.deepEqual(valueOptions(S).slice(-1),
    [['Latitude', 'preferences/weather_location/latitude', { desc: 'Not offered now' }]]);
});

test('picking Preferences starts on the first complication WarnWeather can read', (t) => {
  userData(t, { plugins: withPrefs(COMPLICATIONS.slice(2)) });
  const S = Object.assign({}, LEVEL);
  picked(S, PHONE, PREFERENCES);
  assert.equal(S[KEYS.id], 'preferences/complications/3', 'the calendar one is passed over');
  global.INJECTED_USERDATA.plugins = withPrefs([COMPLICATIONS[2]]);
  picked(S, PHONE, PREFERENCES);
  assert.equal(S[KEYS.id], '', 'none it can read');
  global.INJECTED_USERDATA.plugins = withPrefs([]);
  picked(S, PHONE, PREFERENCES);
  assert.equal(S[KEYS.id], '', 'none known');
});

test('Preferences picked where no complication can be read: the Value row holds None, never one greyed out', (t) => {
  userData(t, { plugins: withPrefs([COMPLICATIONS[2], COMPLICATIONS[4]]) });
  const S = slotSettings(LEVEL);
  S[KEYS.plugin] = PREFERENCES;
  picked(S, PHONE, PREFERENCES);
  assert.deepEqual(valueOptions(S).map((o) => o[1]), ['', 'preferences/complications/2',
    'preferences/complications/4'], 'None first');
  dialogHtml(S);
  assert.equal(S[KEYS.id], '', 'drawn, the row keeps None');
  PConf.engine.snapShownOptions(schema, S, BASALT);
  assert.equal(S[KEYS.id], '', 'and so does the snap of every shown row, which Save stores');
  global.INJECTED_USERDATA.plugins = withPrefs(COMPLICATIONS);
  dialogHtml(S);
  assert.equal(S[KEYS.id], '', 'None stays while one can be read now: the user picks it');
  assert.deepEqual(valueOptions(Object.assign({}, S, { [KEYS.id]: 'preferences/complications/0' }))[0],
    ['1 \u00b7 Temperature (weather)', 'preferences/complications/0'], 'no None once one is picked');
});

test('the last line and the bars\' pictures show the value the phone hands for a complication\'s place, by the place', (t) => {
  // The phone hands the page a complication's value only while its place names the reading it
  // was read from (plugin-value-source.js forPage), so the page judges it by the place alone.
  clock(t, NOW);
  userData(t, { plugins: withPrefs(COMPLICATIONS), pluginValues: handed(kept({ short: '21°' },
    { source: PREFERENCES + '/preferences/complications/0/weather/location/0/temperature' }),
  PREFERENCES + '/preferences/complications/0') });
  const S = Object.assign({ [SLOT]: 'pluginValue' }, PLACE(0));
  assert.equal(lastLine(S), '21° (5 min ago).');
  assert.equal(page.barText(S, 8, SLOT), '21°');
  assert.equal(page.barText(PLACE(1), 8, SLOT), '--', 'another place\'s');
  assert.equal(lastLine(PLACE(1)), 'None yet. When you pick a value and save, the watch shows it within about a minute.');
});

test('the Edit button opens each slot\'s own dialog, in every bar, not on aplite', () => {
  const resolve = PConf.sheetResolvers.get('statusSlotEditSheet');
  const sheets = new Set();
  catalog.everySlotKey().forEach((slotKey) => {
    const S = { [slotKey]: 'pluginValue' };
    const sheet = resolve(S, { thresholds: true }, { messageKey: slotKey });
    assert.equal(sheet, catalog.editSheet('pluginValue', slotKey), slotKey);
    const dialog = walk.sectionsOf(schema.tabs.find((tab) => tab.id === 'watch')).find((sec) => sec.sheetId === sheet);
    assert.ok(dialog, slotKey + ': its dialog is in the schema');
    assert.ok(dialog.items.some((it) => it.messageKey === catalog.pluginValueKeys(slotKey).plugin),
      slotKey + ': its Plugin row is the slot\'s');
    sheets.add(sheet);
    assert.equal(resolve(S, { thresholds: false }, { messageKey: slotKey }), null, slotKey + ' on aplite');
  });
  assert.equal(sheets.size, 21, 'the dialog opened for each slot, each slot\'s own');
  assert.equal(catalog.editSheet('pluginValue', 'statusTopRight'), 'threshPluginValue:statusTopRight');
});

test('the Edit button\'s B lights on every Plugin value slot while the item prints bold, but in the Icon look', () => {
  const badge = PConf.badgeResolvers.get('thresholdPenState');
  const env = { thresholds: true };
  const state = (S, slotKey) => badge(Object.assign({ [slotKey]: 'pluginValue' }, S), env, { messageKey: slotKey });
  ['statusTopLeft', 'statusBar6Right'].forEach((slotKey) => {
    const look = catalog.pluginValueKeys(slotKey).look;
    assert.equal(state({}, slotKey).bold, false, slotKey + ': Off by default');
    assert.equal(state({ threshPluginValueBoldMode: 'always' }, slotKey).bold, true, slotKey + ': Always');
    assert.equal(state({ statusBoldAll: 'all' }, slotKey).bold, true, slotKey + ': the master All');
    assert.equal(state({ statusBoldAll: 'off', threshPluginValueBoldMode: 'always' }, slotKey).bold, false,
      slotKey + ': the master Off');
    assert.equal(state({ threshPluginValueBoldMode: 'always', [look]: 'both' }, slotKey).bold, true,
      slotKey + ': Icon + text prints its text');
    assert.equal(state({ threshPluginValueBoldMode: 'always', [look]: 'icon' }, slotKey), null,
      slotKey + ': the icon alone has no text to print bold');
  });
  assert.equal(state({ threshPluginValueBoldMode: 'always', statusTopRightPluginValueLook: 'icon' }, 'statusTopLeft').bold,
    true, 'another slot\'s Look');
  assert.equal(badge({ statusTopLeft: 'pluginValue' }, { thresholds: false }, { messageKey: 'statusTopLeft' }), null,
    'aplite badges nothing');
});

/**
 * Settings with a Plugin value in the Watch bar's left slot, hydrated as the page holds them.
 * @param {Object} [over] Settings over the slot's.
 * @returns {Object} The settings.
 */
function slotSettings(over) {
  return PConf.engine.hydrate(schema, Object.assign({ [SLOT]: 'pluginValue' }, over), BASALT);
}

/**
 * A slot's Plugin value dialog as the engine draws it open over these settings.
 * @param {Object} state Settings (slotSettings).
 * @param {string} [slotKey] The slot whose dialog it is (SLOT).
 * @returns {string} The dialog's HTML.
 */
function dialogHtml(state, slotKey = SLOT) {
  return PConf.engine.renderEditModal(schema, { S: state, ENV: BASALT, USERDATA: {}, openColor: null,
    openSelect: null, openEdit: catalog.editSheet('pluginValue', slotKey), selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, state, { env: BASALT }) });
}

/**
 * @param {string} html A dialog's HTML. @param {string[]} texts What it shows, in its order.
 * @returns {void}
 */
function inOrder(html, texts) {
  let at = 0;
  texts.forEach((text) => {
    assert.ok(html.indexOf(text, at) !== -1, 'the dialog shows ' + text + ', in its place');
    at = html.indexOf(text, at);
  });
}

test('the dialog: Plugin with its list, then Value, Look, Updates, the last line and Bold once one is picked', (t) => {
  clock(t, NOW);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ short: '87%' })) });
  const S = slotSettings(LEVEL);
  assert.equal(S[KEYS.every], '60', 'every hour by default');
  assert.equal(S[KEYS.look], 'text', 'the text alone by default');
  assert.equal(S[KEYS.icon], 'switch', 'the Switch for a Look with an icon');
  const html = dialogHtml(S);
  inOrder(html, ['Plugin value slot', 'Plugin', 'Phone', 'Value', 'Battery level', 'Look', 'Icon + text',
    '>Text<', '>Icon<', 'Updates', 'Every hour', 'Last value', 'Bold', 'For every Plugin value slot.']);
  assert.ok(html.indexOf('data-k="' + KEYS.look + '" data-v="text"') !== -1, 'the Look picks the slot\'s own');
  assert.equal(html.indexOf('data-select="' + KEYS.icon + '"'), -1, 'no Icon row in the Text look');
  assert.ok(html.indexOf('<div class="lbl">Last value</div><div class="hint">87% (5 min ago).</div>') !== -1,
    'the last value is a row like the others: its label, the value in the hint\'s grey under it');
  assert.ok(html.indexOf('data-k="threshPluginValueBoldMode"') !== -1, 'Bold sets the item\'s one mode');
  const both = dialogHtml(slotSettings(Object.assign(pickIn({ look: 'both', icon: 'plug' }), LEVEL)));
  inOrder(both, ['Look', 'Icon + text', 'data-select="' + KEYS.icon + '"', 'Plug', 'Updates', 'Last value', 'Bold']);
  const alone = dialogHtml(slotSettings(Object.assign(pickIn({ look: 'icon', icon: 'switch' }), LEVEL)));
  inOrder(alone, ['Look', 'data-select="' + KEYS.icon + '"', 'Switch', 'Updates', 'Last value']);
  assert.equal(alone.indexOf('data-k="threshPluginValueBoldMode"'), -1, 'no Bold in the Icon look: it prints no text');
  const empty = dialogHtml(slotSettings());
  ['Value', 'Look', 'Icon', 'Updates', 'Last value', 'Bold'].forEach((text) =>
    assert.equal(empty.indexOf('>' + text + '<'), -1, 'no ' + text + ' while no plugin is picked'));
});

test('Muninn picked: a note above the Plugin row says the Watch battery slot shows its estimate by itself', (t) => {
  userData(t, { plugins: PLUGINS });
  assert.equal(fromMuninn(pickIn({ plugin: MUNINN })), true, 'a plugin serving Muninn\'s category');
  assert.equal(fromMuninn(LEVEL), false, 'the Phone plugin');
  assert.equal(fromMuninn({}), false, 'none picked');
  assert.equal(fromMuninn(pickIn({ plugin: 'gone' })), false, 'one the phone no longer lists');
  assert.equal(fromMuninn(pickIn({ plugin: MUNINN }, 'statusTopRight')), false, 'another slot\'s pick');
  const muninn = dialogHtml(slotSettings(pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining' })));
  const at = muninn.indexOf('<div class="card info"><div class="cardHdr"><span class="ttlwrap"><span class="ttl">Days left from Muninn</span>');
  assert.ok(at !== -1, 'a card of its own in the info look');
  const text = muninn.indexOf('The Watch battery slot can show Muninn\'s estimate by itself');
  assert.ok(text > at, 'with what to do');
  const rows = muninn.indexOf('data-select="' + KEYS.plugin + '"');
  assert.ok(rows > text, 'above the Plugin row');
  assert.ok(muninn.slice(text, rows).indexOf('<div class="card nohdr">') !== -1, 'which is in a plain card of its own');
  [dialogHtml(slotSettings(LEVEL)), dialogHtml(slotSettings())].forEach((html, i) => {
    assert.equal(html.indexOf('card info'), -1, i ? 'none while no plugin is picked' : 'none for another plugin');
    assert.ok(html.indexOf('<div class="card nohdr"><div><div class="row') !== -1, 'the rows\' card opens the dialog');
  });
});

test('a plugin the phone no longer lists is not swapped for another as the dialog draws', (t) => {
  userData(t, { plugins: PLUGINS });
  const S = slotSettings(pickIn({ plugin: 'gone', id: 'gone/item/value' }));
  dialogHtml(S);
  assert.deepEqual([S[KEYS.plugin], S[KEYS.id]], ['gone', 'gone/item/value']);
});

/**
 * @param {string} key A settings key.
 * @returns {*} Its default as the page's actions get it (engine.js defaultAsStored): the one row
 *   that writes it, its default for basalt.
 */
function defaultOf(key) {
  const found = rowOf(key);
  return found ? PConf.engine.storedDefault(found, BASALT) : undefined;
}

test('Reset status bars puts each slot\'s Plugin value source, instance, Look, icon, label and Updates back', () => {
  const S = Object.assign(pickIn({ every: '360', look: 'both', icon: 'wifi', label: 'Lamp', instance: 'room-2' }), LEVEL,
    pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', look: 'icon', icon: 'plug', every: '15' },
      'statusHealthRight'));
  PConf.actions.resetStatusSlots(null, S, BASALT, defaultOf);
  ['statusTopLeft', 'statusHealthRight'].forEach((slotKey) => {
    const keys = catalog.pluginValueKeys(slotKey);
    assert.deepEqual(PARTS.map((name) => S[keys[name]]), PARTS_AT_START, slotKey);
  });
  assert.deepEqual(PARTS.map((name) => defaultOf(KEYS[name])), PARTS.map((name) => PICK_DEFAULTS[name]),
    'what plugin-values.js reads for none');
});

test('Reset status bars puts bars 4 to 6 back too, the bars staying with their names', () => {
  const EMERY = Object.assign(platform.computeEnv({ platform: 'emery' }), { plugins: true, phoneBattery: true });
  const S = Object.assign({ statusBar4Made: true, statusBar4Name: 'Garden', statusBar4Left: 'phoneBattery',
    statusBar4LeftPhoneBatteryLook: 'text', statusBar4Mid: 'pluginValue', statusBar6Right: 'countdown',
    statusBar6RightCountdown: '2026-12-24' },
  pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', look: 'icon', icon: 'plug', label: 'Lamp', every: '15' },
    'statusBar4Mid'));
  PConf.actions.resetStatusSlots(null, S, EMERY, defaultOf);
  // Every slot's item and phone battery Look: config-thresholds.test.js, battery-slots.test.js.
  const keys = catalog.pluginValueKeys('statusBar4Mid');
  assert.deepEqual(PARTS.map((name) => S[keys[name]]), PARTS_AT_START, 'the Plugin value\'s');
  assert.equal(S.statusBar4Made, true, 'the bar stays on its screens');
  assert.equal(S.statusBar4Name, 'Garden', 'with its name');
  assert.equal(S.statusBar6RightCountdown, '2026-12-24', 'a countdown date stays, as in the other bars');
});

test('a save stores a slot\'s picks alone: never a row\'s default, and nothing of a slot without one', () => {
  const S = slotSettings(LEVEL);
  const stored = (state) => PConf.engine.serialize(schema, state, BASALT);
  const all = catalog.everySlotKey().reduce((keys, slotKey) => keys.concat(catalog.pluginValueKeyList(slotKey)), []);
  assert.equal(all.length, 189, 'nine for each of the 21 slots');
  // The slot text and the values, which no row of the dialog writes yet, are the page's to leave alone.
  const keys = all.filter((key) => !/PluginValue(Text|Values)$/.test(key));
  keys.forEach((key) => assert.ok(key in S, key + ': the page holds every row\'s value'));
  const blob = stored(S);
  assert.deepEqual(keys.filter((key) => key in blob), [KEYS.plugin, KEYS.id], 'the slot\'s plugin and value');
  S[KEYS.instance] = 'room-2';
  S[KEYS.look] = 'both';
  S[KEYS.icon] = 'wifi';
  S[KEYS.label] = 'Lamp';
  S[KEYS.every] = '15';
  assert.deepEqual(keys.filter((key) => key in stored(S)),
    [KEYS.plugin, KEYS.id, KEYS.instance, KEYS.look, KEYS.icon, KEYS.label, KEYS.every],
    'an instance, a Look, an icon, a label and Updates picked are stored');
  S[KEYS.instance] = '';
  S[KEYS.look] = 'text';
  S[KEYS.icon] = 'switch';
  S[KEYS.label] = '';
  S[KEYS.every] = '60';
  assert.deepEqual(keys.filter((key) => key in stored(S)), [KEYS.plugin, KEYS.id], 'and go once they are the defaults again');
});

// --- the icon --------------------------------------------------------------------

/** The Phone plugin as the phone lists it with Wi-Fi, which is on or off (plugin-value-list.js onOff). */
const WITH_WIFI = [{ uuid: PHONE, name: 'Phone', items: [{ category: 'phone', item: 'phone_state', multiple: false,
  properties: ['battery_level', 'wifi'], onOff: 2 }] }].concat(PLUGINS.slice(1));
const WIFI = pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi' });
const WIFI_KEY = PHONE + '/phone/phone_state/wifi';
const TURNS = ['switch', 'wifi', 'bluetooth'];

/**
 * @param {Array<Array>} options An Icon row's list.
 * @returns {string[]} The icons greyed out in it.
 */
const greyed = (options) => options.filter((o) => o[2] && o[2].disabled && !o[2].groupHeader).map((o) => o[1]);

const TURNING_OPTIONS = [
  ['Turns with a value that is on or off', '__hdr_turns', { disabled: true, groupHeader: true }],
  ['Switch', 'switch', { groupChild: true, groupEnd: false }],
  ['Wi-Fi', 'wifi', { groupChild: true, groupEnd: false }],
  ['Bluetooth', 'bluetooth', { groupChild: true, groupEnd: true }]];

test('the Icon row lists the icons that turn, then those that stay the same; the Icon look, those that turn', (t) => {
  userData(t, { plugins: WITH_WIFI });
  assert.deepEqual(iconOptions(Object.assign(pickIn({ look: 'both' }), WIFI)), TURNING_OPTIONS.concat([
    ['Always the same', '__hdr_same', { disabled: true, groupHeader: true }],
    ['Plug', 'plug', { groupChild: true, groupEnd: false }],
    ['Phone', 'phone', { groupChild: true, groupEnd: false }],
    ['Calendar', 'calendar', { groupChild: true, groupEnd: false }],
    ['Tide', 'tide', { groupChild: true, groupEnd: true }]]));
  assert.deepEqual(iconOptions(Object.assign(pickIn({ look: 'icon' }), WIFI)), TURNING_OPTIONS,
    'alone, an icon that stays the same would show nothing of the value');
});

test('the icons that turn are greyed out for a value that is neither on nor off, but the one the settings hold', (t) => {
  userData(t, { plugins: WITH_WIFI.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [], complications: [
    { position: 0, property: 'wifi', category: 'phone', onOff: true },
    { position: 1, property: 'battery_level', category: 'phone' }] }]) });
  const plug = pickIn({ look: 'both', icon: 'plug' });
  const level = Object.assign({}, plug, LEVEL);
  assert.deepEqual(greyed(iconOptions(level)), TURNS, 'a number: such an icon would stay off');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, level, { [KEYS.icon]: 'wifi' }))), ['switch', 'bluetooth'],
    'the one the settings hold stays pickable');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, level, { [KEYS.icon]: undefined }))), ['wifi', 'bluetooth'],
    'the Switch a slot starts on is the one it holds');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, WIFI))), [], 'Wi-Fi is on or off');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, pickIn({ plugin: PHONE, id: 'phone/phone_state/gone' })))),
    [], 'a value the phone no longer lists: not known, so nothing is held back');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, PLACE(0)))), [], 'a complication that is on or off');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, PLACE(1)))), TURNS, 'one that is neither');
});

test('the Icon row\'s hint says how an icon that turns follows the value; none for the rest', (t) => {
  userData(t, { plugins: WITH_WIFI });
  assert.equal(iconHint(Object.assign(pickIn({ icon: 'wifi' }), WIFI)), 'On while the value is on, off while it is off.');
  assert.equal(iconHint(Object.assign(pickIn({ icon: 'switch' }), LEVEL)),
    'This value is neither on nor off, so the icon stays off.');
  iconsThat(false).forEach((icon) =>
    assert.equal(iconHint(Object.assign(pickIn({ icon: icon }), WIFI)), null, icon));
  assert.equal(iconHint(WIFI), 'On while the value is on, off while it is off.', 'the Switch, as a slot starts');
});

test('the Look row greys out Icon for a value that is neither on nor off, and its hint says why', (t) => {
  userData(t, { plugins: WITH_WIFI.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [], complications: [
    { position: 0, property: 'wifi', category: 'phone', onOff: true },
    { position: 1, property: 'battery_level', category: 'phone' }] }]) });
  const neither = (S) => PConf.whenResolvers.get('pluginValueNeither')(S, BASALT, { slotKey: SLOT });
  const hint = (S) => PConf.hintResolvers.get('pluginValueLookHint')(S, BASALT, { slotKey: SLOT });
  [[LEVEL, true], [WIFI, false], [PLACE(0), false], [PLACE(1), true],
    [pickIn({ plugin: PHONE, id: 'phone/phone_state/gone' }), false], [{}, false]].forEach(([S, is], i) => {
    assert.equal(neither(S), is, 'case ' + i);
    assert.equal(hint(S), is ? 'The Icon look is for a value that is on or off.' : null, 'case ' + i);
  });
  const html = dialogHtml(slotSettings(LEVEL));
  assert.ok(html.indexOf('data-k="' + KEYS.look + '" data-v="icon" disabled') !== -1, 'Icon greyed out');
  assert.ok(html.indexOf('data-k="' + KEYS.look + '" data-v="both">') !== -1, 'Icon + text stays');
  assert.ok(html.indexOf('The Icon look is for a value that is on or off.') !== -1, 'under the row');
  assert.ok(dialogHtml(slotSettings(WIFI)).indexOf('data-k="' + KEYS.look + '" data-v="icon">') !== -1,
    'pickable for a value that is on or off');
});

const LEVEL_ID = 'phone/phone_state/battery_level';

test('the page makes a plugin\'s values once while the phone\'s list stays, and anew for a new list', (t) => {
  let reads = 0;
  const item = Object.assign({}, WITH_WIFI[0].items[0]);
  const properties = item.properties;
  Object.defineProperty(item, 'properties', { get: () => { reads += 1; return properties; } });
  const phone = Object.assign({}, WITH_WIFI[0], { items: [item] });
  userData(t, { plugins: [phone] });
  const S = slotSettings(Object.assign(pickIn({ look: 'both', icon: 'wifi' }), WIFI));
  dialogHtml(S);
  PConf.engine.snapShownOptions(schema, S, BASALT);
  dialogHtml(S);
  assert.equal(reads, 1, 'every row and render after the first reads the values made then');
  global.INJECTED_USERDATA = { plugins: [phone] };
  dialogHtml(S);
  assert.equal(reads, 2, 'a new list from the phone: made anew');
});

test('a value that is neither on nor off takes the first icon that stays the same in Icon + text', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const S = Object.assign(pickIn({ look: 'both', icon: 'wifi' }), WIFI);
  valuePicked(S);
  assert.equal(S[KEYS.icon], 'wifi', 'Wi-Fi is on or off');
  S[KEYS.id] = LEVEL_ID;
  valuePicked(S);
  assert.equal(S[KEYS.icon], 'plug', 'an icon that turns would stay off');
  S[KEYS.icon] = 'phone';
  valuePicked(S);
  assert.equal(S[KEYS.icon], 'phone', 'an icon that stays the same fits any value');
  const gone = Object.assign(pickIn({ look: 'both', icon: 'switch' }), WIFI, { [KEYS.id]: 'phone/phone_state/gone' });
  valuePicked(gone);
  assert.equal(gone[KEYS.icon], 'switch', 'a value the phone no longer lists: kept');
  const text = Object.assign(pickIn({ icon: 'wifi' }), WIFI, { [KEYS.id]: LEVEL_ID });
  valuePicked(text);
  assert.deepEqual([text[KEYS.look], text[KEYS.icon]], [undefined, 'wifi'], 'the Text look draws no icon: kept');
  rowPicked(text, 'look', 'both');
  assert.deepEqual([text[KEYS.look], text[KEYS.icon]], ['both', 'plug'], 'until a Look draws it');
});

test('the Icon look takes an icon that turns, and goes back to Text for a value that is neither on nor off', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const S = Object.assign(pickIn({ look: 'both', icon: 'calendar' }), WIFI);
  // Each render snaps the rows shown onto their lists, and so does Save (engine.js).
  rowPicked(S, 'look', 'icon');
  PConf.engine.snapShownOptions(schema, S, BASALT);
  assert.deepEqual([S[KEYS.look], S[KEYS.icon]], ['icon', 'switch'], 'the first that turns');
  S[KEYS.icon] = 'bluetooth';
  rowPicked(S, 'look', 'icon');
  PConf.engine.snapShownOptions(schema, S, BASALT);
  assert.equal(S[KEYS.icon], 'bluetooth', 'one that turns: kept');
  S[KEYS.id] = LEVEL_ID;
  valuePicked(S);
  assert.deepEqual([S[KEYS.look], S[KEYS.icon]], ['text', 'bluetooth'], 'alone, the icon would show nothing');
  const gone = Object.assign(pickIn({ look: 'both', icon: 'plug' }), WIFI, { [KEYS.id]: 'phone/phone_state/gone' });
  rowPicked(gone, 'look', 'icon');
  PConf.engine.snapShownOptions(schema, gone, BASALT);
  assert.deepEqual([gone[KEYS.look], gone[KEYS.icon]], ['icon', 'switch'], 'a value the phone no longer lists');
});

test('a new plugin starts on its first value, with a Look and an icon that fit it; Plugin None on the defaults', (t) => {
  userData(t, { plugins: WITH_WIFI });
  // The engine stores the new plugin, then runs the row's change.
  const other = Object.assign(pickIn({ look: 'both', icon: 'bluetooth' }), WIFI, { [KEYS.plugin]: MUNINN });
  picked(other, PHONE, MUNINN);
  assert.deepEqual([other[KEYS.id], other[KEYS.look], other[KEYS.icon]], ['muninn/stats/daysRemaining', 'both', 'plug'],
    'a number: Icon + text with an icon that stays the same');
  const alone = Object.assign(pickIn({ look: 'icon', icon: 'bluetooth' }), WIFI, { [KEYS.plugin]: MUNINN });
  picked(alone, PHONE, MUNINN);
  assert.deepEqual([alone[KEYS.look], alone[KEYS.icon]], ['text', 'bluetooth'], 'the Icon look goes back to Text');
  // Plugin None hides the Look and Icon rows, so they go back to where a slot starts.
  const off = Object.assign(pickIn({ look: 'icon', icon: 'wifi' }), WIFI, { [KEYS.plugin]: '' });
  picked(off, PHONE, '');
  assert.deepEqual([off[KEYS.id], off[KEYS.look], off[KEYS.icon]], ['', 'text', 'switch'], 'Plugin None');
  const same = Object.assign(pickIn({ look: 'both', icon: 'plug' }), WIFI);
  picked(same, PHONE, PHONE);
  assert.deepEqual([same[KEYS.look], same[KEYS.icon]], ['both', 'plug'], 'the same plugin again: kept');
});

test('an Icon option\'s picture: the page\'s outline of each form it takes, on before off', () => {
  const picture = (value) => page.iconPicture({}, BASALT, { value });
  assert.equal(picture('switch'), OUTLINES.switchOn + OUTLINES.switchOff);
  assert.equal(picture('wifi'), OUTLINES.wifi + OUTLINES.wifiOff);
  assert.equal(picture('bluetooth'), OUTLINES.bluetooth + OUTLINES.bluetoothOff, 'the Alerts rows\' rune, then struck');
  assert.equal(picture('plug'), OUTLINES.plug);
  assert.equal(picture('phone'), OUTLINES.phoneBattery, 'the Phone battery slot\'s');
  assert.equal(picture('calendar'), OUTLINES.countdown, 'the Countdown slot\'s');
  assert.equal(picture('tide'), OUTLINES.tide);
  // Every icon the row offers has an outline of each of its forms, so a new one needs its own.
  Object.keys(ICON_FORMS).forEach((name) => {
    const svgs = picture(name).split('</svg>').filter(Boolean);
    assert.equal(svgs.length, ICON_FORMS[name].length, name + ': an outline of each form');
    svgs.forEach((svg) => assert.ok(svg.indexOf('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"') === 0,
      name + ': an outline, as the rows\' other icons are'));
  });
  ['__hdr_turns', '__hdr_same', 'none', 'toString'].forEach((v) => assert.equal(picture(v), '', v));
});

test('the bars\' pictures draw the icon picked, in the form the value read last takes', (t) => {
  clock(t, NOW);
  // The drawing the watch pictures draw in the Watch bar's middle (preview-status-bars.js barSlots).
  const drawingOf = (S) => barSlots(S, BASALT, 'top', true, new Date(NOW))[1].drawing;
  userData(t, { plugins: WITH_WIFI, pluginValues: handed(kept({ state: true, short: 'Home' }, { source: WIFI_KEY })) });
  const MID = catalog.pluginValueKeys('statusTopMid');
  const S = Object.assign({ statusTopMid: 'pluginValue' },
    pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi', look: 'both', icon: 'wifi' }, 'statusTopMid'));
  assert.equal(drawingOf(S), 'WIFI', 'on');
  const slot = barSlots(S, BASALT, 'top', true, new Date(NOW))[1];
  assert.deepEqual([slot.code, slot.text, slot.drawing], ['pluginValue', 'Home', 'WIFI'], 'the watch pictures\' drawing');
  assert.equal(slot.icon, OUTLINES.wifi, 'the Status bars tab\'s glyph: its outline');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: false, short: 'Home' }, { source: WIFI_KEY }));
  assert.equal(drawingOf(S), 'WIFI_OFF', 'off');
  assert.equal(barSlots(S, BASALT, 'top', true, new Date(NOW))[1].icon, OUTLINES.wifiOff, 'its outline off');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: true }, { source: WIFI_KEY, at: NOW - 3 * HOUR }));
  assert.equal(drawingOf(S), 'WIFI_OFF', 'too old to show: off, as the watch shows it');
  global.INJECTED_USERDATA = { plugins: WITH_WIFI };
  assert.equal(drawingOf(S), 'WIFI_OFF', 'none read');
  const none = barSlots(Object.assign({}, S, { [MID.look]: 'icon' }), BASALT, 'top', true, new Date(NOW))[1];
  assert.deepEqual([none.text, none.drawing], ['--', 'WIFI_OFF'], 'the Icon look with none read: -- beside it');
  assert.equal(drawingOf(Object.assign({}, S, { [MID.icon]: 'plug' })), 'PLUG');
  const text = Object.assign({}, S, { [MID.look]: 'text' });
  assert.equal(drawingOf(text), null);
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: true, short: 'Home' }, { source: WIFI_KEY }));
  const bare = barSlots(text, BASALT, 'top', true, new Date(NOW))[1];
  assert.deepEqual([bare.text, bare.icon, bare.drawing], ['Home', null, null], 'the Text look: the value alone');
  const alone = barSlots(Object.assign({}, S, { [MID.look]: 'icon' }), BASALT, 'top', true, new Date(NOW))[1];
  assert.deepEqual([alone.text, alone.drawing], ['', 'WIFI'], 'the Icon look: the icon alone');
});

// --- the label ---------------------------------------------------------------------

test('the Label row shows where the slot prints it: Icon + text with an icon that turns, for a value that is on or off', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const shown = (more) => labelShown(pickIn(Object.assign({}, WIFI_BOTH, more)));
  assert.equal(shown({}), true);
  assert.equal(shown({ icon: 'bluetooth' }), true, 'any icon that turns');
  assert.equal(shown({ look: 'text' }), false, 'the Text look: the text shows the value');
  assert.equal(shown({ look: 'icon' }), false, 'the Icon look prints no text');
  assert.equal(shown({ icon: 'plug' }), false, 'an icon that stays the same shows no state');
  assert.equal(shown({ id: 'phone/phone_state/battery_level' }), false, 'a value that is neither on nor off');
  assert.equal(shown({ plugin: '' }), false, 'no plugin');
  const S = slotSettings(pickIn(WIFI_BOTH));
  assert.ok(dialogHtml(S).indexOf('>Label<') !== -1, 'in the dialog');
  assert.equal(dialogHtml(slotSettings(pickIn(Object.assign({}, WIFI_BOTH, { look: 'text' })))).indexOf('>Label<'), -1);
  assert.deepEqual([rowOf(KEYS.label).attributes.maxlength,
    rowOf(catalog.pluginValueKeys('statusTopMid').label).attributes.maxlength,
    rowOf(catalog.pluginValueKeys('statusBar6Right').label).attributes.maxlength],
  Array(3).fill(catalog.CAPS.MID_TEXT_MAX),
  'no longer than a middle slot prints: the one dialog serves every slot, and a side slot prints what fits of it');
});

test('another value or plugin takes no label typed for the one before; another Look keeps it', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const S = pickIn(Object.assign({}, WIFI_BOTH, { label: 'Lamp' }));
  rowPicked(S, 'look', 'text');
  assert.equal(S[KEYS.label], 'Lamp', 'another Look');
  rowPicked(S, 'id', 'phone/phone_state/wifi');
  assert.equal(S[KEYS.label], 'Lamp', 'the same value');
  rowPicked(S, 'id', 'phone/phone_state/battery_level');
  assert.equal(S[KEYS.label], '', 'another value');
  S[KEYS.label] = 'Lamp';
  picked(S, PHONE, MUNINN);
  assert.equal(S[KEYS.label], '', 'another plugin');
});

test('the bars\' pictures print the label beside the icon, whichever way the value is', (t) => {
  clock(t, NOW);
  userData(t, { plugins: WITH_WIFI, pluginValues: handed(kept({ state: true, short: 'Home' }, { source: WIFI_KEY })) });
  const S = Object.assign({ statusTopMid: 'pluginValue' }, pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi',
    look: 'both', icon: 'wifi', label: ' Garden\tlamp ' }, 'statusTopMid'));
  const slot = () => barSlots(S, BASALT, 'top', true, new Date(NOW))[1];
  assert.deepEqual([slot().text, slot().drawing], ['Garden lamp', 'WIFI'], 'on, on one line');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: false, short: 'Home' }, { source: WIFI_KEY }));
  assert.deepEqual([slot().text, slot().drawing], ['Garden lamp', 'WIFI_OFF'], 'off');
  global.INJECTED_USERDATA = { plugins: WITH_WIFI };
  assert.deepEqual([slot().text, slot().drawing], ['--', 'WIFI_OFF'], 'none read: --, as without a label');
});

// --- two slots, two values -------------------------------------------------------

test('two slots, two dialogs: each lists, says and shows what its own pick does', (t) => {
  clock(t, NOW);
  const days = kept({ short: '5 d', number: 5, unit: 'd' }, { source: MUNINN + '/muninn/stats/daysRemaining' });
  userData(t, { plugins: WITH_WIFI, pluginValues: Object.assign(handed(kept({ short: '87%' })), handed(days)) });
  const S = Object.assign({ statusTopLeft: 'pluginValue', statusTopRight: 'pluginValue' }, LEVEL,
    pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', look: 'both', icon: 'calendar' }, 'statusTopRight'));
  assert.deepEqual(ungrouped(valueOptions(S)).map((o) => o[1]), ['phone/phone_state/wifi',
    'phone/phone_state/battery_level']);
  assert.deepEqual(ungrouped(valueOptions(S, 'statusTopRight')).map((o) => o[1]), ['muninn/stats/daysRemaining',
    'muninn/estimate/batteryLife']);
  assert.deepEqual([fromMuninn(S), fromMuninn(S, 'statusTopRight')], [false, true]);
  assert.deepEqual([lastLine(S), lastLine(S, 'statusTopRight')], ['87% (5 min ago).', '5 d (5 min ago).']);
  assert.deepEqual([iconHint(Object.assign({}, S, { [KEYS.icon]: 'switch' })), iconHint(S, 'statusTopRight')],
    ['This value is neither on nor off, so the icon stays off.', null]);
  const slots = barSlots(S, BASALT, 'top', true, new Date(NOW));
  assert.deepEqual([slots[0].text, slots[0].drawing], ['87%', null], 'the left slot: its value alone');
  assert.deepEqual([slots[2].text, slots[2].drawing], ['5 d', 'COUNTDOWN'], 'the right slot: its value, its icon');
  const right = dialogHtml(S, 'statusTopRight');
  assert.ok(right.indexOf('data-select="' + catalog.pluginValueKeys('statusTopRight').plugin + '"') !== -1,
    'the right slot\'s dialog holds its own rows');
  assert.equal(right.indexOf('data-select="' + KEYS.plugin + '"'), -1, 'and none of the left slot\'s');
  assert.ok(right.indexOf('Days left from Muninn') !== -1 && dialogHtml(S).indexOf('Days left from Muninn') === -1,
    'the Muninn note in the dialog of the slot that picks Muninn alone');
});

test('a row\'s change touches its own slot alone', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const RIGHT = catalog.pluginValueKeys('statusTopRight');
  const S = Object.assign(pickIn({ look: 'icon', icon: 'wifi' }), WIFI,
    pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi', look: 'icon', icon: 'wifi' }, 'statusTopRight'));
  S[RIGHT.plugin] = MUNINN;
  picked(S, PHONE, MUNINN, 'statusTopRight');
  assert.deepEqual([S[RIGHT.id], S[RIGHT.look]], ['muninn/stats/daysRemaining', 'text'], 'the right slot starts anew');
  assert.deepEqual([S[KEYS.plugin], S[KEYS.id], S[KEYS.look], S[KEYS.icon]], [PHONE, 'phone/phone_state/wifi', 'icon',
    'wifi'], 'the left slot keeps its pick');
  rowPicked(S, 'look', 'both', 'statusTopRight');
  assert.deepEqual([S[RIGHT.icon], S[KEYS.icon]], ['plug', 'wifi'], 'the right slot\'s Look fits its icon alone');
  S[KEYS.id] = LEVEL_ID;
  valuePicked(S);
  assert.equal(S[KEYS.look], 'text', 'the left slot\'s Look fits its new value');
  Object.assign(S, pickIn({ plugin: PHONE, id: LEVEL_ID, look: 'both', icon: 'switch' }, 'statusTopRight'),
    pickIn({ id: 'phone/phone_state/wifi', look: 'both', icon: 'switch' }));
  valuePicked(S, 'statusTopRight');
  assert.deepEqual([S[RIGHT.icon], S[KEYS.icon]], ['plug', 'switch'],
    'the right slot\'s icon fits its value; the left slot\'s, on Wi-Fi, stays');
});

// --- a slot on its values setting (plugin-value-slots.js): its text card and its Updates -------

/** Stocks, another app's plugin, whose stocks come by their place in the user's list. */
const STOCKS = '5a0c4e11-0000-4000-8000-000000000001';
/** The Pebble app's own calendar, which tells WarnWeather itself (plugin-values.js readsLive). */
const OWN_CALENDAR = '00000000-0000-0000-0001-000000000004';
/** What the phone lists: the Phone plugin with Wi-Fi, Muninn, Stocks and the Pebble app's calendar. */
const LISTED = WITH_WIFI.concat([
  { uuid: STOCKS, name: 'Stocks', items: [{ category: 'finance', item: 'stock', multiple: true,
    properties: ['symbol', 'price', 'day_change_percent'] }] },
  { uuid: OWN_CALENDAR, name: 'Calendar', items: [{ category: 'calendar', item: 'event', multiple: true,
    properties: ['name', 'starts_at'] }] }]);
/** Values, as the values setting stores each (plugin-value-slots.js formatValue). */
const PRICE = STOCKS + '!finance/stock/price!1';
const BATTERY = PHONE + '!phone/phone_state/battery_level!1';
const WIFI_VALUE = PHONE + '!phone/phone_state/wifi!1';
const DAYS_LEFT = MUNINN + '!muninn/stats/daysRemaining!1';
const NEXT_EVENT = OWN_CALENDAR + '!calendar/event/name!1';
/** The Watch bar's middle slot, whose 19 letters hold two values side by side. */
const MID = 'statusTopMid';
const MID_KEYS = catalog.pluginValueKeys(MID);
/** The values read last of the share price and the phone's battery, as the phone hands them. */
const READ = Object.assign(handed(kept({ short: '$190' }, { source: STOCKS + '/finance/stock/price' })),
  handed(kept({ short: '87%' })));

/**
 * Settings whose slot keeps its values and its text in the values setting.
 * @param {string[]} values Its values, as the setting stores each.
 * @param {string} [text] Its slot text ('{1}').
 * @param {Object} [over] Settings over them.
 * @param {string} [slotKey] The slot (MID).
 * @returns {Object} The settings, hydrated as the page holds them.
 */
function onValues(values, text = '{1}', over = {}, slotKey = MID) {
  const keys = catalog.pluginValueKeys(slotKey);
  return slotSettings(Object.assign({ [slotKey]: 'pluginValue', [keys.values]: values.join('~'), [keys.text]: text },
    over));
}

/** @param {Object} S Settings. @param {number} n A row. @returns {{slotKey: string, n: number}} MID's n-th Updates row. */
const updatesRow = (S, n) => ({ slotKey: MID, n });
const slotArgs = { slotKey: MID };

test('a slot on its values setting: its text card in place of the Plugin, Value, Which, Label and Last value rows', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  const html = dialogHtml(onValues([PRICE, BATTERY], '{1} · {2}'), MID);
  [MID_KEYS.plugin, MID_KEYS.id, MID_KEYS.instance, MID_KEYS.label, MID_KEYS.every].forEach((key) =>
    assert.equal(html.indexOf('data-select="' + key + '"'), -1, key + ': no row of a slot on its values setting'));
  assert.equal(html.indexOf('>Last value<'), -1, 'each value\'s row says what it shows now');
  inOrder(html, ['data-k="' + MID_KEYS.look + '"', '<span>Values</span>',
    'data-edit-sheet="pluginValueValue:' + MID + '/1" role="button"',
    '<span class="vn">Stocks: Share price, 1st</span><span class="vv">$190</span>',
    'data-edit-sheet="pluginValueValue:' + MID + '/2" role="button"',
    '<span class="vn">Phone: Battery level</span><span class="vv">87%</span>', 'data-vf="' + MID + '"',
    'data-vt="1"><span class="vo" data-edit-sheet="pluginValueValue:' + MID + '/1">Stocks: Share price</span>'
      + '<span class="vp">1st</span>', ' · ',
    'data-vt="2"><span class="vo" data-edit-sheet="pluginValueValue:' + MID + '/2">Phone: Battery level</span><button',
    'On the watch: <b>$190 · 87%</b>, 11 of 19 letters.', 'Type your own words around the values.',
    'data-k="threshPluginValueBoldMode"', 'data-select="' + MID + 'PluginValueUpdates1"',
    'How often Stocks is read. Phone tells WarnWeather itself as soon as it changes.']);
  assert.equal(html.indexOf('More options'), -1, 'a share price is no Quick setup value: its Look and Bold in view');
  const old = dialogHtml(slotSettings(LEVEL));
  assert.equal(old.indexOf('data-vf='), -1, 'a slot on the settings it kept before keeps its rows, without the card');
  assert.ok(old.indexOf('data-select="' + KEYS.plugin + '"') !== -1);
});

test('a value\'s chip and row: its plugin\'s name and its own, with its place where its item lists several', (t) => {
  userData(t, { plugins: LISTED.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [],
    complications: COMPLICATIONS }]), pluginInstances: NAMED });
  const chipOf = (stored) => page.chipOf(pluginSlots.valuesOf(stored)[0]);
  assert.deepEqual(chipOf(PRICE), { name: 'Stocks: Share price', place: '1st', row: 'Stocks: Share price, 1st' });
  assert.deepEqual(chipOf(STOCKS + '!finance/stock/day_change_percent!3'),
    { name: 'Stocks: Today\'s change in %', place: '3rd', row: 'Stocks: Today\'s change in %, 3rd' });
  assert.deepEqual(chipOf(BATTERY), { name: 'Phone: Battery level', place: '', row: 'Phone: Battery level' },
    'an item with one entry: no place');
  assert.deepEqual(chipOf(NEXT_EVENT), { name: 'Calendar: Next event', place: 'next',
    row: 'Calendar: Next event, next event' }, 'the first event is the next');
  assert.deepEqual(chipOf(OWN_CALENDAR + '!calendar/event/starts_at!2').place, '2nd');
  assert.deepEqual(chipOf('c1'), { name: 'Complication 2: Battery level', place: '', row: 'Complication 2: Battery level' });
  assert.deepEqual(chipOf(MUNINN + '!muninn/estimate/batteryLife!=w-2=Duo'),
    { name: 'Muninn: Estimate: battery life', place: 'Pebble 2 Duo', row: 'Muninn: Estimate: battery life, Pebble 2 Duo' },
    'an exact item by the name its last read brought');
  assert.deepEqual(chipOf('9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil_moisture!2!!!Garden/Soil'),
    { name: 'Garden: Soil', place: '2nd', row: 'Garden: Soil, 2nd' }, 'a plugin not on this phone: the names it kept');
  assert.deepEqual(chipOf('9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil_moisture!1'),
    { name: 'A plugin: Soil moisture', place: '', row: 'A plugin: Soil moisture' }, 'and without them');
  assert.deepEqual(page.chipOf(null), { name: 'Unknown value', place: '', row: 'Unknown value' });
});

test('the line under the slot text: what the watch shows, of how many of the slot\'s letters, and a cut', (t) => {
  clock(t, NOW);
  const STARTS = OWN_CALENDAR + '/calendar/event/starts_at';
  const WIFI_READ = handed(kept({ state: true, short: 'On' }, { source: WIFI_KEY }));
  userData(t, { plugins: LISTED, pluginValues: Object.assign({}, READ, handed(kept({ time: NOW + 25 * MIN },
    { source: STARTS }))) });
  const card = (values, text, slotKey = MID, over = {}) => page.cardOf(onValues(values, text, over, slotKey), slotKey);
  assert.equal(card([PRICE], 'AAPL {1}').watch, 'On the watch: <b>AAPL $190</b>, 9 of 19 letters.');
  assert.equal(card([PRICE], 'AAPL {1}', SLOT).watch,
    'On the watch: <b>AAP $190</b>, 8 of 8 letters. Cut to fit the slot.', 'a side slot\'s 8 letters');
  const UNTIL = OWN_CALENDAR + '!calendar/event/starts_at!1!until';
  assert.equal(card([UNTIL], 'in {1}').watch, 'On the watch: <b>in 25&#39;</b>, 9 of 19 letters.',
    'a countdown as the watch writes it now, in the room its longest form takes');
  assert.equal(card([UNTIL], 'Meeting in {1}', SLOT).watch, 'On the watch: <b>M 25&#39;</b>, 8 of 8 letters. '
    + 'Cut to fit the slot. A countdown always stays whole.');
  const icon = { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'wifi' };
  const waits = card([WIFI_VALUE], '{1}', MID, icon);
  assert.deepEqual([waits.watch, waits.pieces, waits.help],
    ['On the watch: <b>--</b> beside the icon until a value is read.', null, ''], 'the Icon look: no field, no help');
  global.INJECTED_USERDATA.pluginValues = WIFI_READ;
  assert.equal(card([WIFI_VALUE], '{1}', MID, icon).watch, 'On the watch: the icon alone.');
});

test('Quick setup: values WarnWeather supports keep the Look, the Icon and Bold under More options', (t) => {
  userData(t, { plugins: LISTED });
  const quick = (S) => page.quickSetup(S, BASALT, slotArgs);
  const own = (S) => page.ownPicks(S, BASALT, slotArgs);
  const icon = { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'wifi' };
  const wifi = onValues([WIFI_VALUE], '{1}', icon);
  assert.equal(quick(wifi), true, 'Wi-Fi is a Quick setup value');
  assert.equal(quick(onValues([WIFI_VALUE, PRICE, NEXT_EVENT], '{1} {2} {3}')), true, 'a share price and the next event too');
  assert.equal(quick(onValues([WIFI_VALUE, BATTERY], '{1} {2}')), false, 'the phone\'s battery is not');
  assert.equal(quick(onValues(['c1'])), false, 'nor a complication');
  assert.equal(quick(onValues([])), false, 'nor no value');
  assert.equal(quick(slotSettings(pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi' }, MID))), false,
    'nor a slot on the settings it kept before');
  assert.equal(own(wifi), false, 'Wi-Fi\'s own Look and icon, the value alone');
  assert.equal(own(onValues([WIFI_VALUE, NEXT_EVENT], '{1} {2}', icon)), false, 'a blank between the values is no word');
  assert.equal(own(onValues([WIFI_VALUE], '{1}')), true, 'a Look other than the one Wi-Fi starts on');
  assert.equal(own(onValues([WIFI_VALUE], '{1}', { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'switch' })), true,
    'an icon other than its own');
  assert.equal(own(onValues([WIFI_VALUE], 'Wi-Fi {1}', icon)), true, 'words of the user\'s own');
  assert.equal(own(Object.assign({}, wifi, { threshPluginValueBoldMode: 'always' })), true, 'Bold on');
  const folded = dialogHtml(wifi, MID);
  inOrder(folded, ['<span>Values</span>', 'data-vw="' + MID + '"', 'More options', '2 more']);
  assert.equal(folded.indexOf('data-k="' + MID_KEYS.look + '"'), -1, 'the Look waits behind More options');
  const opened = dialogHtml(onValues([WIFI_VALUE], 'Wi-Fi {1}', icon), MID);
  inOrder(opened, ['<span>Values</span>', 'data-k="' + MID_KEYS.look + '"', 'data-select="' + MID_KEYS.icon + '"',
    'Fewer options']);
  const text = dialogHtml(onValues([NEXT_EVENT], '{1}', { [MID_KEYS.look]: 'both', [MID_KEYS.icon]: 'calendar' }), MID);
  inOrder(text, ['<span>Values</span>', 'data-vf="' + MID + '"', 'More options', '3 more']);
  assert.equal(text.indexOf('data-k="threshPluginValueBoldMode"'), -1, 'and Bold, where the slot prints text');
});

test('Updates: a row for each plugin the slot reads on a schedule, named once there are several', (t) => {
  userData(t, { plugins: LISTED });
  const S = onValues([PRICE, DAYS_LEFT, BATTERY], '{1} {2} {3}');
  assert.deepEqual([1, 2, 3, 4].map((n) => page.updatesShown(S, BASALT, updatesRow(S, n))), [true, true, false, false]);
  assert.deepEqual([1, 2].map((n) => page.updatesLabel(S, BASALT, updatesRow(S, n))), ['Updates: Stocks', 'Updates: Muninn']);
  assert.deepEqual([1, 2].map((n) => page.updatesHint(S, BASALT, updatesRow(S, n))), ['How often Stocks is read.',
    'How often Muninn is read. Phone tells WarnWeather itself as soon as it changes.'],
  'the Pebble app\'s own plugins under the last row');
  assert.equal(page.updatesNoted(S, BASALT, slotArgs), false, 'a row to pick: no note');
  const one = onValues([PRICE, STOCKS + '!finance/stock/day_change_percent!2'], '{1} {2}');
  assert.deepEqual([page.updatesShown(one, BASALT, updatesRow(one, 2)), page.updatesLabel(one, BASALT, updatesRow(one, 1))],
    [false, 'Updates'], 'two values of one plugin: one row');
  const complications = onValues(['c0', 'c1'], '{1} {2}');
  assert.equal(page.updatesHint(complications, BASALT, updatesRow(complications, 1)),
    'How often your complications are read.');
  const gone = onValues(['9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil!1!!!Garden/Soil']);
  assert.equal(page.updatesHint(gone, BASALT, updatesRow(gone, 1)), 'How often Garden is read.',
    'a plugin not on this phone, by the name its value kept');
  const html = dialogHtml(S, MID);
  inOrder(html, ['data-select="' + MID + 'PluginValueUpdates1"', 'Updates: Stocks', 'data-select="' + MID
    + 'PluginValueUpdates2"', 'Updates: Muninn']);
  assert.equal(html.indexOf('data-select="' + MID + 'PluginValueUpdates3"'), -1);
});

test('Updates for the Pebble app\'s own plugins alone: a note in place of the rows', (t) => {
  userData(t, { plugins: LISTED });
  const phone = onValues([BATTERY]);
  assert.deepEqual([page.updatesShown(phone, BASALT, updatesRow(phone, 1)), page.updatesNoted(phone, BASALT, slotArgs)],
    [false, true]);
  assert.equal(page.updatesNote(phone, BASALT, slotArgs),
    'As soon as it changes. Phone is part of the Pebble app and tells WarnWeather itself, at next to no battery cost.');
  const calendar = onValues([NEXT_EVENT]);
  assert.equal(page.updatesNote(calendar, BASALT, slotArgs), 'As soon as an event starts, ends or moves. Calendar is '
    + 'part of the Pebble app and tells WarnWeather itself, at next to no battery cost.');
  assert.equal(page.updatesNote(onValues([NEXT_EVENT, BATTERY], '{1} {2}'), BASALT, slotArgs), 'As soon as it changes. '
    + 'Calendar and Phone are part of the Pebble app and tell WarnWeather themselves, at next to no battery cost.');
  const html = dialogHtml(calendar, MID);
  assert.ok(html.indexOf('<div class="lbl">Updates</div><div class="rgt"></div><div class="hint">As soon as an event '
    + 'starts') !== -1, 'a row like the others, its line in the hint\'s grey');
  assert.equal(html.indexOf('data-select="' + MID + 'PluginValueUpdates'), -1, 'nothing to pick');
  assert.equal(page.updatesNoted(onValues([]), BASALT, slotArgs), false, 'no value, no note');
});

test('the Updates rows start on their plugins\' choices, and a pick sets it for every slot that reads the plugin', (t) => {
  userData(t, { plugins: LISTED });
  const RIGHT = catalog.pluginValueKeys('statusTopRight');
  const S = onValues([PRICE, DAYS_LEFT], '{1} {2}', { statusTopRight: 'pluginValue', [RIGHT.values]: DAYS_LEFT,
    [RIGHT.text]: '{1}', [pluginSlots.EVERY_KEY]: MUNINN.toUpperCase() + '=180' });
  page.syncUpdates({ S });
  assert.deepEqual([1, 2].map((n) => S[MID + 'PluginValueUpdates' + n]), ['60', '180'],
    'Stocks on the default, Muninn on its pick');
  assert.equal(S.statusTopRightPluginValueUpdates1, '180', 'the other slot\'s row for Muninn too');
  page.updatesPicked(S, '60', '15', BASALT, MID + 'PluginValueUpdates1', updatesRow(S, 1));
  assert.equal(S[pluginSlots.EVERY_KEY], STOCKS + '=15~' + MUNINN + '=180');
  page.updatesPicked(S, '180', '60', BASALT, 'statusTopRightPluginValueUpdates1', { slotKey: 'statusTopRight', n: 1 });
  assert.equal(S[pluginSlots.EVERY_KEY], STOCKS + '=15', 'the default is no pick');
  page.syncUpdates({ S });
  assert.deepEqual([S[MID + 'PluginValueUpdates1'], S[MID + 'PluginValueUpdates2'], S.statusTopRightPluginValueUpdates1],
    ['15', '60', '60']);
  page.updatesPicked(S, '15', '45', BASALT, MID + 'PluginValueUpdates1', updatesRow(S, 1));
  assert.equal(S[pluginSlots.EVERY_KEY], '', 'a choice the row never lists is none');
  page.updatesPicked(S, '60', '15', BASALT, MID + 'PluginValueUpdates3', updatesRow(S, 3));
  assert.equal(S[pluginSlots.EVERY_KEY], '', 'a row with no plugin sets nothing');
});

test('typing in the slot text: the text and the values it leaves, and the card and the bars drawn again in place', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  const S = onValues([PRICE, BATTERY], '{1} · {2}');
  const rows = { innerHTML: '' };
  const watch = { innerHTML: '' };
  const host = { querySelector: (sel) => ({ ['[data-vr="' + MID + '"]']: rows, ['[data-vw="' + MID + '"]']: watch })[sel]
    || null };
  let pins = 0;
  const ctx = { S, repaintPin: () => { pins += 1; } };
  page.textTyped(ctx, host, MID, '{1} at {2}');
  assert.deepEqual([S[MID_KEYS.text], S[MID_KEYS.values]], ['{1} at {2}', PRICE + '~' + BATTERY], 'the values stay');
  assert.equal(watch.innerHTML, 'On the watch: <b>$190 at 87%</b>, 11 of 19 letters.', 'the watch line drawn again');
  assert.equal(barSlots(S, BASALT, 'top', true, new Date(NOW))[1].text, '$190 at 87%', 'the bars\' pictures follow');
  assert.equal(pins, 1, 'and drawn again');
  page.textTyped(ctx, host, MID, 'at {2}');
  assert.deepEqual([S[MID_KEYS.text], S[MID_KEYS.values]], ['at {1}', BATTERY], 'a chip taken out takes its value');
  assert.ok(rows.innerHTML.indexOf('Stocks') === -1 && rows.innerHTML.indexOf('Phone: Battery level') !== -1,
    'the rows drawn again');
  const old = slotSettings(LEVEL);
  page.textTyped({ S: old, repaintPin: () => { pins += 1; } }, host, SLOT, 'x {1}');
  assert.equal(old[KEYS.text], undefined, 'a slot on the settings it kept before has no field');
  page.textTyped(ctx, host, 'nope', '{1}');
  assert.equal(pins, 2, 'nor a key that is no slot\'s');
});

test('Take out: the value goes with its tokens, the Look fits the values left; one that is not there, nothing', (t) => {
  userData(t, { plugins: LISTED });
  const S = onValues([WIFI_VALUE, BATTERY], '{1} {2}', { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'wifi' });
  const takeOut = PConf.actions.pluginValueTakeOut;
  assert.equal(takeOut(MID + '/1', S), true, 'the page is drawn again');
  assert.deepEqual([S[MID_KEYS.values], S[MID_KEYS.text]], [BATTERY, '{1}']);
  assert.equal(S[MID_KEYS.look], 'text', 'the Icon look is for a value that is on or off');
  [MID + '/2', MID + '/0', MID + '/1.5', 'nope/1', MID].forEach((arg) => assert.equal(takeOut(arg, S), false, arg));
  assert.deepEqual([S[MID_KEYS.values], S[MID_KEYS.text]], [BATTERY, '{1}'], 'nothing else went');
  assert.equal(takeOut(SLOT + '/1', slotSettings(LEVEL)), false, 'a slot on the settings it kept before has no chips');
});

test('a save stores a slot\'s values and text, and each plugin\'s Updates, never the Updates rows', (t) => {
  userData(t, { plugins: LISTED });
  const stored = (state) => PConf.engine.serialize(schema, state, BASALT);
  const S = onValues([PRICE], 'AAPL {1}');
  page.syncUpdates({ S });
  page.updatesPicked(S, '60', '15', BASALT, MID + 'PluginValueUpdates1', updatesRow(S, 1));
  const blob = stored(S);
  assert.deepEqual([blob[MID_KEYS.values], blob[MID_KEYS.text], blob[pluginSlots.EVERY_KEY]],
    [PRICE, 'AAPL {1}', STOCKS + '=15']);
  assert.deepEqual(Object.keys(blob).filter((key) => /PluginValueUpdates\d$/.test(key)), [], 'the rows are the page\'s');
  assert.equal(pluginSlots.EVERY_KEY in stored(onValues([PRICE])), false, 'no plugin\'s pick: none stored');
  assert.equal(KEYS.values in stored(slotSettings(LEVEL)), false, 'a slot on the settings it kept before: no values');
});

/** The keys of MID's Add a value lists: its plugins, then the values of the one picked. */
const ADD_PLUGIN = MID + page.ADD_PLUGIN_PART;
const ADD_VALUE = MID + page.ADD_VALUE_PART;
/** What the phone lists, with the Preferences plugin's complications and a plugin with no Quick setup value. */
const MUSIC = '3c0a0000-0000-4000-8000-00000000000a';
const ALL_LISTED = LISTED.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [], complications: COMPLICATIONS },
  { uuid: MUSIC, name: 'music', items: [{ category: 'music', item: 'now_playing', multiple: false,
    properties: ['title'] }] }]);
/**
 * Settings with MID's Add a value lists as a pick left them (page-only: hydrate seeds them empty).
 * @param {Object} S Settings (onValues). @param {string} plugin The plugin kept. @param {string} [value] The value picked.
 * @returns {Object} The settings.
 */
function withAdd(S, plugin, value = '') {
  return Object.assign(S, { [ADD_PLUGIN]: plugin, [ADD_VALUE]: value });
}
/** Each plugin's option hands on to MID's value list, its pick kept. */
const HANDS_ON = { next: ADD_VALUE, keep: true };
const IN_GROUP = (end) => Object.assign({ groupChild: true, groupEnd: end }, HANDS_ON);

/** A document the text cards' fields listen to, as the page's onReady wires them (wireFields). */
const fieldsDoc = (() => {
  const listeners = {};
  require('../../../src/pkjs/page/status-bars/value-cards.js').wireFields({
    addEventListener: (type, fn) => { listeners[type] = fn; }, getSelection: () => null }, () => {});
  return listeners;
})();

/**
 * Press a slot's Add a value, its field's caret where the value added last left it, or at `at`.
 * @param {string} slotKey The slot. @param {number} [at] The count of its text's characters before the caret.
 * @returns {void}
 */
function pressAdd(slotKey, at) {
  const add = { getAttribute: (k) => (k === 'data-vadd' ? slotKey : null) };
  if (at !== undefined) { require('../../../src/pkjs/page/status-bars/value-cards.js').placeCaret(slotKey, at); }
  fieldsDoc.click({ type: 'click', target: { closest: (sel) => (sel === '[data-vadd]' ? add : null) } });
}

test('Add a value lists the complications, then the Quick setup plugins and the others by name, the slot\'s saying so', (t) => {
  userData(t, { plugins: ALL_LISTED });
  assert.deepEqual(page.addPlugins(onValues([PRICE]), BASALT, slotArgs), [
    ['Complications', PREFERENCES, Object.assign({ desc: 'The ones you set in the Pebble app' }, HANDS_ON)],
    ['Quick setup', '__hdr_quick', { disabled: true, groupHeader: true }],
    ['Calendar', OWN_CALENDAR, IN_GROUP(false)],
    ['Phone', PHONE, IN_GROUP(false)],
    ['Stocks', STOCKS, Object.assign({ desc: 'Already shown in this slot' }, IN_GROUP(true))],
    ['Other plugins', '__hdr_other', { disabled: true, groupHeader: true }],
    ['Muninn', MUNINN, IN_GROUP(false)],
    ['music', MUSIC, IN_GROUP(true)]], 'by name, in any case');
  userData(t, { plugins: WITH_WIFI.slice(0, 1) });
  assert.deepEqual(page.addPlugins(onValues([]), BASALT, slotArgs).map((o) => o[0]), ['Quick setup', 'Phone'],
    'a group with no plugin is left out');
});

test('a plugin picked in Add a value lists its values, the slot\'s saying so, under the plugin\'s name', (t) => {
  userData(t, { plugins: ALL_LISTED });
  const S = withAdd(onValues([PRICE]), STOCKS);
  assert.deepEqual(page.addValues(S, BASALT, slotArgs), [
    ['Supported', '__hdr_supported', { disabled: true, groupHeader: true }],
    ['Share price', 'finance/stock/price', { groupChild: true, groupEnd: false, desc: 'Already shown in this slot' }],
    ['Today\'s change in %', 'finance/stock/day_change_percent', { groupChild: true, groupEnd: true }],
    ['Raw values', '__hdr_raw', { disabled: true, groupHeader: true }],
    ['Symbol', 'finance/stock/symbol', { groupChild: true, groupEnd: true }]]);
  assert.equal(page.addTitle(S, BASALT, slotArgs), 'Stocks');
  S[ADD_PLUGIN] = PREFERENCES;
  assert.equal(page.addTitle(S, BASALT, slotArgs), 'Complications');
  assert.deepEqual(greyed(page.addValues(S, BASALT, slotArgs)), greyed(valueOptions(slotSettings(PLACE(0)))),
    'the complications as the Value row lists them, one WarnWeather may not read greyed out');
  S[ADD_PLUGIN] = '';
  assert.deepEqual([page.addValues(S, BASALT, slotArgs), page.addTitle(S, BASALT, slotArgs)], [[], '']);
});

test('the value picked goes in last, its token where the caret was, else at the end; both lists start empty', (t) => {
  userData(t, { plugins: ALL_LISTED });
  const S = withAdd(onValues([PRICE], 'AAPL {1}'), PHONE, 'phone/phone_state/battery_level');
  page.addPicked(S, '', 'phone/phone_state/battery_level', BASALT, ADD_VALUE, slotArgs);
  assert.deepEqual([S[MID_KEYS.text], S[MID_KEYS.values]],
    ['AAPL {1} {2}', PRICE + '~' + PHONE + '!phone/phone_state/battery_level!1!!!Phone/Battery%20level']);
  assert.deepEqual([S[ADD_PLUGIN], S[ADD_VALUE]], ['', '']);
  pressAdd(MID, 4);
  S[ADD_PLUGIN] = PREFERENCES;
  page.addPicked(S, '', 'preferences/complications/0', BASALT, ADD_VALUE, slotArgs);
  assert.equal(S[MID_KEYS.text], 'AAPL {3} {1} {2}', 'where the caret was');
  assert.equal(S[MID_KEYS.values].split('~')[2], 'c0', 'a complication by its place alone');
  assert.equal(page.chipOf(pluginSlots.valuesOf(S[MID_KEYS.values])[2]).name, 'Complication 1: Temperature');
  pressAdd(MID);
  S[ADD_PLUGIN] = PHONE;
  page.addPicked(S, '', 'phone/phone_state/wifi', BASALT, ADD_VALUE, slotArgs);
  assert.equal(S[MID_KEYS.text], 'AAPL {3} {4} {1} {2}', 'the next one after the one just added');
});

test('a value added carries its plugin\'s name and its own for the chip, each cut to NAME_MAX', (t) => {
  const LONG = '3c0a0000-0000-4000-8000-00000000000b';
  userData(t, { plugins: [{ uuid: LONG, name: 'Long '.repeat(10), items: [{ category: 'music',
    item: 'now_playing', multiple: false, properties: ['title'] }] }] });
  const S = withAdd(onValues([], ''), LONG);
  page.addPicked(S, '', 'music/now_playing/title', BASALT, ADD_VALUE, slotArgs);
  const added = pluginSlots.valuesOf(S[MID_KEYS.values])[0];
  assert.equal(added.pluginName, 'Long '.repeat(10).slice(0, pluginSlots.NAME_MAX));
  assert.ok(added.valueName && added.valueName.length <= pluginSlots.NAME_MAX, added.valueName);
});

test('a value the slot cannot take goes nowhere: a fifth, one greyed out, one the plugin does not offer', (t) => {
  userData(t, { plugins: ALL_LISTED });
  const full = withAdd(onValues([PRICE, PRICE, PRICE, PRICE], '{1}{2}{3}{4}'), PHONE);
  page.addPicked(full, '', 'phone/phone_state/wifi', BASALT, ADD_VALUE, slotArgs);
  assert.equal(full[MID_KEYS.values].split('~').length, 4);
  const unread = COMPLICATIONS.findIndex((c) => typeof c.why === 'string');
  ['preferences/complications/' + unread, 'phone/phone_state/nope'].forEach((id) => {
    const S = withAdd(onValues([PRICE]), id.indexOf('preferences') === 0 ? PREFERENCES : PHONE);
    page.addPicked(S, '', id, BASALT, ADD_VALUE, slotArgs);
    assert.deepEqual([S[MID_KEYS.values], S[MID_KEYS.text], S[ADD_PLUGIN]], [PRICE, '{1}', ''], id);
  });
});

test('the first value starts an empty slot on its own Look and icon; a later one, or the user\'s own, keeps them', (t) => {
  userData(t, { plugins: ALL_LISTED });
  const S = withAdd(onValues([], ''), PHONE);
  page.addPicked(S, '', 'phone/phone_state/wifi', BASALT, ADD_VALUE, slotArgs);
  assert.deepEqual([S[MID_KEYS.look], S[MID_KEYS.icon], S[MID_KEYS.text]], ['icon', 'wifi', '{1}']);
  S[ADD_PLUGIN] = OWN_CALENDAR;
  page.addPicked(S, '', 'calendar/event/name', BASALT, ADD_VALUE, slotArgs);
  assert.deepEqual([S[MID_KEYS.look], S[MID_KEYS.icon]], ['icon', 'wifi'], 'the second keeps the first one\'s');
  const own = withAdd(onValues([], '', { [MID_KEYS.look]: 'both', [MID_KEYS.icon]: 'plug' }), PHONE);
  page.addPicked(own, '', 'phone/phone_state/wifi', BASALT, ADD_VALUE, slotArgs);
  assert.deepEqual([own[MID_KEYS.look], own[MID_KEYS.icon]], ['both', 'plug'], 'the user\'s own picks stay');
  const lit = withAdd(onValues([], '', { [MID_KEYS.look]: 'icon' }), STOCKS);
  page.addPicked(lit, '', 'finance/stock/price', BASALT, ADD_VALUE, slotArgs);
  assert.equal(lit[MID_KEYS.look], 'text', 'an icon that turns would stay off for a price: Text (fitSlot)');
});

test('Add a value on the Values head, greyed out with why where nothing can be added', (t) => {
  clock(t, NOW);
  userData(t, { plugins: ALL_LISTED });
  const html = dialogHtml(onValues([PRICE]), MID);
  assert.ok(html.indexOf('<span>Values</span><button type="button" class="thr-btn" data-select="' + ADD_PLUGIN
    + '" data-vadd="' + MID + '"><span>Add a value</span></button>') !== -1);
  const off = (S) => { const card = page.cardOf(S, MID); return [card.add.off, card.help.split('. ')[0]]; };
  assert.deepEqual(off(onValues([PRICE])), [false, 'Add a value picks a plugin, then one of its values, and puts it '
    + 'where the cursor is']);
  assert.deepEqual(off(onValues([PRICE, PRICE, PRICE, PRICE], '{1}{2}{3}{4}')), [true, 'A slot shows four values at most']);
  assert.deepEqual(off(onValues([PRICE], 'x'.repeat(46) + '{1}')), [true, 'The slot text has no room for another value']);
  userData(t, { plugins: [] });
  assert.deepEqual(off(onValues([])), [true, 'No app on this phone offers a value this slot can show']);
});

test('the lists open over the slot\'s dialog: the plugins with their lead and search, then the values of the one kept', (t) => {
  clock(t, NOW);
  userData(t, { plugins: ALL_LISTED });
  const S = onValues([PRICE]);
  const open = (pick) => PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null,
    openSelect: null, openEdit: catalog.editSheet('pluginValue', MID), openPick: pick, selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
  let html = open(ADD_PLUGIN);
  inOrder(html, ['aria-labelledby="psheet-ttl-' + ADD_PLUGIN + '"', '>Plugin</span>',
    '<div class="ssel-lead">Pick a plugin, then its value. Quick setup ones come first.</div>',
    'data-select-search="' + ADD_PLUGIN + '"', 'data-ssel-list="' + ADD_PLUGIN + '"',
    'data-select-pick="' + PREFERENCES + '" data-k="' + ADD_PLUGIN + '" data-select-next="' + ADD_VALUE
      + '" data-select-keep="1"', 'Quick setup', '>Stocks<']);
  assert.equal(html.indexOf('ssel-opt on'), -1, 'nothing ticked');
  assert.equal(S[ADD_PLUGIN], '', 'and nothing picked by the drawing');
  S[ADD_PLUGIN] = STOCKS;
  html = open(ADD_VALUE);
  inOrder(html, ['aria-labelledby="psheet-ttl-' + ADD_VALUE + '"', '>Stocks</span>', 'data-select-pick="finance/stock/price"']);
  assert.equal(html.indexOf('data-select-search'), -1, 'a plugin\'s values need no search');
});

test('the lists let go of the plugin kept once neither is open, and a save stores neither', (t) => {
  userData(t, { plugins: ALL_LISTED });
  const S = withAdd(onValues([PRICE]), STOCKS);
  page.syncAdd({ S, expanded: ADD_VALUE });
  assert.equal(S[ADD_PLUGIN], STOCKS, 'while its values are open');
  const blob = PConf.engine.serialize(schema, S, BASALT);
  assert.equal(Object.keys(blob).filter((key) => /PluginValueAdd/.test(key)).length, 0, 'the lists are the page\'s');
  page.syncAdd({ S, expanded: null });
  assert.equal(S[ADD_PLUGIN], '');
});

// --- a value's screen (screenModel; the canvas's AltValue) ---------------------------------------

/** The stocks the page's read of Stocks brings: each one's symbol, name, price and day change. */
const QUOTES = [['AAPL', 'Apple Inc.', '$189.84', '+1.23%'], ['MSFT', 'Microsoft', '$402.10', '-2.87%'],
  ['GOOGL', 'Alphabet', '$171.05', '+0.42%']];
/** The phone side's answer to the page's read of Stocks (plugin-value-page-read.js answerOf). */
const QUOTES_READ = { at: NOW, instances: QUOTES.map(([id, name, price, change]) => ({ id, name,
  values: { price: reading({ short: price }), day_change_percent: reading({ short: change }) } })) };
const CHANGE = STOCKS + '!finance/stock/day_change_percent!1';

/**
 * The page's line to the phone side, for one test (page/settings/phone-messages.js reads the
 * page's Pebble object at each question): a ping is answered, and each pluginRead with what
 * answer gives for it.
 * @param {Object} t The test context (its after hook takes the line away).
 * @param {function(Object): Object} answer The answer to a pluginRead message.
 * @returns {Object[]} The pluginRead messages the page sends, as it sends them.
 */
function phoneLine(t, answer) {
  const asked = [];
  global.window = { Pebble: { sendMessage: (target, message) => {
    if (message.type === 'ping') { return Promise.resolve({}); }
    asked.push(message);
    return Promise.resolve(answer(message));
  } } };
  t.after(() => { delete global.window; });
  return asked;
}

/** @returns {Promise<void>} Once the line's answers so far are in. */
const answered = () => new Promise((resolve) => setImmediate(resolve));

/**
 * A value's screen as the engine draws it open over the slot's dialog.
 * @param {Object} S Settings. @param {string} value The value's argument ('statusTopMid/1').
 * @returns {string} The dialog's HTML.
 */
function screenHtml(S, value) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: page.SCREEN + ':' + value, selectQuery: '', collapsed: {}, editKicker: 'Plugin value slot',
    editNested: true, evalCtx: Object.assign({}, S, { env: BASALT }) });
}

/**
 * @param {Object} S Settings. @param {string} [slotKey] The slot (MID).
 * @returns {Array<Object>} The slot's values as its settings hold them (plugin-value-slots.js slotOf).
 */
const valuesIn = (S, slotKey = MID) => pluginSlots.slotOf(S, slotKey).values;

test('a value\'s screen: its title and kicker, then Pick by, the read, a row for each place, Format, Decimals', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  const asked = phoneLine(t, () => QUOTES_READ);
  const S = onValues([PRICE, CHANGE], '{1} {2}');
  let html = screenHtml(S, MID + '/2');
  screenHtml(S, MID + '/2');
  assert.deepEqual(asked, [], 'the read waits for the line\'s ping');
  inOrder(html, ['<span class="dlg-kick">Plugin value slot · Stocks</span>', 's change in %</',
    '<div class="lbl">Pick by</div>', 'Reading Stocks on your phone…',
    '<span class="vpl">1st</span><span class="vpv">…</span>']);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: STOCKS, category: 'finance', item: 'stock' }],
    'the item read once, by its plugin, category and item, a draw while it is asked asking nothing more');
  html = screenHtml(S, MID + '/2');
  inOrder(html, ['class="on" data-action="pluginValuePickBy" data-action-arg="' + MID + '/2/list">List position',
    '3 stocks, read on your phone just now', 'data-action="pluginValueReadAgain" data-action-arg="' + MID + '/2">',
    '<span class="vpl">1st<span class="vnow">now Apple Inc.</span></span><span class="vpv">+1.23%</span>',
    '<span class="vpl">2nd<span class="vnow">now Microsoft</span></span><span class="vpv">-2.87%</span>',
    '<span class="vpl">3rd<span class="vnow">now Alphabet</span></span><span class="vpv">+0.42%</span>',
    '<div class="lbl">Format</div><div class="hint">With or without the % sign.</div>',
    'data-action-arg="' + MID + '/2/" aria-pressed="true">+1.23%', 'data-action-arg="' + MID + '/2/bare" aria-pressed="false">+1.23',
    '<div class="lbl">Decimals</div>', 'As sent keeps the ones Stocks sends, today +1.23%.',
    'aria-pressed="true">As sent', '>+1%<', '>+1.2%<', '>+1.23%<',
    'The slot shows this value of whichever stock is 1st in your list in Stocks.', '>Remove value<']);
  assert.equal(html.split('role="radio"').length - 1, 3, 'a row for each stock the read brought');
  assert.ok(html.indexOf('aria-checked="true" data-action="pluginValuePlace" data-action-arg="' + MID + '/2/p1"') !== -1,
    'the 1st, where the value is');
  screenHtml(S, MID + '/1');
  await answered();
  assert.equal(asked.length, 1, 'another value of the item shows from the same read');
  assert.deepEqual(page.cardOf(S, MID).rows.map((row) => row.shown), ['$189.84', '+1.23%'],
    'the text card\'s rows show the read too');
});

test('a value\'s screen: Read again reads the item anew; a read that fails says why', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  let answer = { error: 'PERMISSION_DENIED' };
  const asked = phoneLine(t, () => answer);
  const S = onValues([PRICE]);
  const drawn = [];
  PConf.hooks.runReady({ render: () => drawn.push('render'), S, repaintPin: () => {} });
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  await answered();
  assert.deepEqual(drawn, ['render'], 'the answer draws the page again');
  let model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.deepEqual(model.read, { text: 'Stocks did not let WarnWeather read it. If your phone asks, allow it there, '
    + 'then read again.', again: true });
  assert.deepEqual(model.places.map((p) => [p.name, p.now, p.shown, p.on]), [['1st', '', '$190', true]],
    'the place the value takes, with the value read last');
  answer = QUOTES_READ;
  assert.equal(page.readAgain(MID + '/1', S), true);
  assert.equal(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).read.again, false, 'no Read again while it reads');
  page.readAgain(MID + '/1', S);
  await answered();
  assert.equal(asked.length, 2, 'a second tap while it reads asks nothing more');
  model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.read.text, '3 stocks, read on your phone just now');
  answer = { error: 'TIMEOUT' };
  page.readAgain(MID + '/1', S);
  await answered();
  assert.equal(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).read.text,
    'Stocks did not answer. Read again in a moment.');
});

test('a value\'s screen without the line: the places by the names the item\'s last read brought, no read', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ, pluginInstances: { [STOCKS + '/finance/stock']:
    [{ id: 'AAPL', name: 'Apple Inc.' }, { id: 'MSFT', name: 'Microsoft' }] } });
  const S = onValues([PRICE]);
  const model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.read, null, 'no line: no read, nor its line');
  assert.deepEqual(model.places.map((p) => [p.name, p.now, p.shown]), [['1st', 'now Apple Inc.', '$190'],
    ['2nd', 'now Microsoft', '']], 'the value read last on its own place; nothing known of the others');
  assert.deepEqual(model.pickBy, { exact: false, off: false });
  assert.equal(page.screenCard(S, BASALT, {}, { value: MID + '/1' }).indexOf('vread'), -1);
  global.INJECTED_USERDATA = { plugins: LISTED, pluginValues: READ };
  assert.deepEqual(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).pickBy, { exact: false, off: true },
    'no names to pick a stock by: Exact item greyed out');
});

test('Pick by and the places: a list position, an exact item by its name, and back', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  phoneLine(t, () => QUOTES_READ);
  const S = onValues([PRICE]);
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  await answered();
  assert.equal(page.placePicked(MID + '/1/p3', S), true);
  assert.deepEqual([valuesIn(S)[0].position, valuesIn(S)[0].id], [3, '']);
  assert.equal(page.pickByPicked(MID + '/1/item', S), true, 'Exact item takes the stock at the place');
  assert.deepEqual([valuesIn(S)[0].position, valuesIn(S)[0].id, valuesIn(S)[0].name], [0, 'GOOGL', 'Alphabet']);
  let model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.deepEqual(model.places.map((p) => [p.name, p.shown, p.on, p.pick]), [['Apple Inc.', '$189.84', false, 'iAAPL'],
    ['Microsoft', '$402.10', false, 'iMSFT'], ['Alphabet', '$171.05', true, 'iGOOGL']], 'the stocks by their names');
  assert.equal(model.foot, 'The slot shows this value of Alphabet, wherever it is in your list in Stocks.');
  assert.equal(page.placePicked(MID + '/1/iMSFT', S), true);
  assert.deepEqual([valuesIn(S)[0].id, valuesIn(S)[0].name], ['MSFT', 'Microsoft']);
  assert.equal(page.placePicked(MID + '/1/iNOPE', S), false, 'an id the read did not bring picks nothing');
  assert.equal(page.pickByPicked(MID + '/1/list', S), true, 'List position takes the stock\'s place now');
  assert.deepEqual([valuesIn(S)[0].position, valuesIn(S)[0].id], [2, '']);
  assert.equal(page.placePicked(MID + '/1/p17', S), false, 'past MAX_POSITION');
  model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.foot, 'The slot shows this value of whichever stock is 2nd in your list in Stocks.');
});

test('an exact item the read no longer brings stays picked, by the name the value keeps', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED });
  phoneLine(t, () => QUOTES_READ);
  const S = onValues([STOCKS + '!finance/stock/price!=TSLA=Tesla']);
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  await answered();
  const places = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).places;
  assert.deepEqual(places.slice(-1).map((p) => [p.name, p.shown, p.on]), [['Tesla', '--', true]]);
  assert.equal(places.length, 4);
});

test('Format and Decimals: each chip the reading written so; a pick the reading does not offer changes nothing', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: handed(kept({ number: 6012.28, unit: 'USD', short: '$6012.28' },
    { source: STOCKS + '/finance/stock/price' })) });
  const S = onValues([PRICE]);
  let model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.deepEqual(model.format.chips.map((c) => [c.label, c.on, c.pick]), [['$6012.28', true, ''],
    ['6012.28', false, 'bare'], ['6k', false, 'short']]);
  assert.equal(model.format.hint, 'With or without the currency, or short from 1,000 up, like 1.2k.');
  assert.deepEqual(model.decimals.chips.map((c) => c.label), ['As sent', '$6012', '$6012.3', '$6012.28']);
  assert.equal(page.formatPicked(MID + '/1/short', S), true);
  model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.decimals.hint, 'Digits after the point, for the short form.');
  assert.deepEqual(model.decimals.chips.map((c) => [c.label, c.on]), [['6k', true], ['6.0k', false], ['6.01k', false]],
    'no As sent in the short form: its digits on the chip that writes the same');
  assert.equal(page.decimalsPicked(MID + '/1/2', S), true);
  assert.deepEqual([valuesIn(S)[0].format, valuesIn(S)[0].decimals], ['short', '2']);
  assert.equal(page.formatPicked(MID + '/1/until', S), false, 'a price has no Time until');
  assert.equal(page.decimalsPicked(MID + '/1/4', S), false);
  assert.deepEqual([valuesIn(S)[0].format, valuesIn(S)[0].decimals], ['short', '2']);
});

test('the calendar\'s events: no Pick by, places by their order, and a time\'s formats by name', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED });
  const START = Date.UTC(2026, 10, 23, 13, 20);
  phoneLine(t, () => ({ at: NOW, instances: ['Dentist', 'Team call', 'Gym'].map((name, i) => ({ id: null, name,
    values: { starts_at: reading({ time: START + i * 90 * MIN }) } })) }));
  const S = onValues([OWN_CALENDAR + '!calendar/event/starts_at!1!until']);
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  await answered();
  const model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.pickBy, null, 'events come in time order');
  assert.equal(model.read.text, '3 events, read on your phone just now');
  assert.deepEqual(model.places.map((p) => [p.name, p.now, p.shown]), [['Next event', 'now Dentist', '1h20\''],
    ['After that', 'now Team call', '2h50\''], ['3rd event', 'now Gym', '4h20\'']]);
  assert.deepEqual(model.format.chips.map((c) => [c.label, c.on]).filter((c, i) => i === 0 || i === 5),
    [['Auto', false], ['Time until', true]]);
  assert.equal(model.decimals, null);
  assert.ok(model.foot.indexOf('Events come in time order, so the next one is always 1st. Any time or date') === 0);
});

test('a complication\'s screen and a value WarnWeather cannot read: their names and their lines', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [],
    complications: COMPLICATIONS }]) });
  const S = onValues(['c1', 'nonsense'], '{1} {2}');
  const args = (n) => ({ value: MID + '/' + n });
  assert.deepEqual([page.screenTitle(S, BASALT, args(1)), page.screenKicker(S, BASALT, args(1))],
    ['Complication 2: Battery level', 'Plugin value slot · Complications']);
  let model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.deepEqual([model.pickBy, model.read, model.places], [null, null, []]);
  assert.ok(model.foot.indexOf('Your complications in the Pebble app') === 0);
  assert.deepEqual([page.screenTitle(S, BASALT, args(2)), page.screenKicker(S, BASALT, args(2))], ['Unknown value', '']);
  model = page.screenModel(S, page.valueAt(S, MID + '/2'), NOW);
  assert.equal(model.foot, 'WarnWeather can\'t read this value. Remove it here, or take its chip out of the slot text.');
  assert.ok(screenHtml(S, MID + '/2').indexOf('<span class="dlg-kick">Plugin value slot</span>') !== -1,
    'the kicker where the screen opened from');
  assert.equal(page.screenTitle(S, BASALT, args(3)), '', 'no third value');
  assert.equal(page.valueAt(S, 'statusTopLeft/1'), null, 'a slot on the settings it kept before has no screens');
});

test('Remove value takes the value out with its tokens, and steps back', (t) => {
  userData(t, { plugins: LISTED });
  const S = onValues([PRICE, BATTERY], 'A {1} B {2}');
  assert.deepEqual(page.removePicked(MID + '/1', S), { back: true });
  assert.deepEqual([S[MID_KEYS.text], valuesIn(S).length, valuesIn(S)[0].source], ['A B {1}', 1, PHONE]);
  assert.equal(page.removePicked(MID + '/2', S), false, 'no second value now');
  const blob = PConf.engine.serialize(schema, S, BASALT);
  assert.equal(blob[MID_KEYS.values], BATTERY, 'a save stores the values left');
});

test('a value\'s screen escapes the names another app sends in the line under it', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED.map((p) => (p.uuid !== STOCKS ? p : Object.assign({}, p, { name: '<i>Stocks</i>' }))) });
  phoneLine(t, () => ({ at: NOW, instances: [{ id: 'X', name: '<b>Evil</b>', values: {} }] }));
  const S = onValues([STOCKS + '!finance/stock/price!=X=x']);
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  await answered();
  const foot = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).foot;
  assert.equal(foot, 'The slot shows this value of &lt;b&gt;Evil&lt;/b&gt;, wherever it is in your list in '
    + '&lt;i&gt;Stocks&lt;/i&gt;.');
});
