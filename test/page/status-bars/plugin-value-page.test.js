// test/page/status-bars/plugin-value-page.test.js — the Plugin value slots' dialogs on the
// settings page, one per slot: the Look and Icon rows' lists, their hints and the Icon row's
// pictures, the text card with the slot's values and its slot text, Updates, Add value's lists
// (the plugins the phone listed as the page opened, userData.plugins), a value's screen, the
// Edit button that opens a slot's dialog, what a save stores, the slot reset and the bars'
// pictures (the values read last, userData.pluginValues).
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
const { inOrder } = require('../../helpers/page-rows.js');
const { placeOf } = require('../../helpers/schema-places.js');
const { PREFERENCES, UNPRINTABLE, ICON_FORMS, iconsThat, MAX_POSITION } =
  require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const { reading } = require('../../helpers/plugin-host.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');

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
/** A slot's Plugin value settings, in the catalog's order, and what each is on where the slot starts. */
const PARTS = Object.keys(KEYS);
// No value and no text, the Look and icon a slot starts on, and none of what a slot kept before
// 3.5.0, which only the move onto values reads (migrations/status-slots.js movePluginValueOntoValues).
const PARTS_AT_START = PARTS.map((part) => ({ look: 'text', icon: 'switch' })[part]);

/**
 * Settings that pick for a slot.
 * @param {Object} pick Its parts by name (test/helpers/status-slots.js pluginValuePick): {plugin,
 *   id, instance, position, text, look, icon, every}, any of them.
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

const fromMuninn = inSlot(page.fromMuninn);
const iconOptions = inSlot(page.iconOptions);
const iconHint = inSlot(page.iconHint);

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
 * A row's change to a choice, as the engine runs it: it stores the choice, then runs the hooks
 * with the one the slot held.
 * @param {Object} S Settings (mutated).
 * @param {string} part The row's part of the slot's settings (catalog.pluginValueKeys: 'look', ...).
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

test('a property\'s name made readable, after its item\'s where the plugin serves more than one', () => {
  [['battery_level', 'Battery level'], ['daysRemaining', 'Days remaining'], ['UVIndex', 'UV index'],
    ['uv_index', 'UV index'], ['5G', '5G'], ['mobile_data', 'Mobile data'], ['HTTPStatus', 'HTTP status'],
    ['wifi', 'Wifi'], ['a-b c', 'A b c'], ['location: uv_index', 'Location: UV index'], ['a: UVIndex', 'A: UV index'],
    ['stats: daysRemaining', 'Stats: days remaining'], ['aqi', 'AQI'], ['co2Level', 'CO2 level'], ['uvula', 'Uvula']]
    .forEach(([name, label]) => assert.equal(page.labelOf(name), label, name));
});

// --- the bars' pictures ---------------------------------------------------------

/**
 * @param {number} days Days after NOW's, here.
 * @returns {Date} 13:40 here on that day.
 */
function twentyTo2(days) {
  const today = new Date(NOW);
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, 13, 40, 0);
}

test('the bars\' pictures print a moment as the watch does: a clock time in the user\'s format', (t) => {
  clock(t, NOW);
  const at = twentyTo2(0).getTime();
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ time: at, number: at })) });
  const S = Object.assign({ [SLOT]: 'pluginValue', axisTimeFormat: '12h', timeShowAmPm: true }, LEVEL);
  const edge = (state) => sample('pluginValue', state, { cap: catalog.CAPS.EDGE_TEXT_MAX, env: BASALT, slotKey: SLOT });
  assert.equal(edge(S), '1:40p');
  assert.equal(edge(Object.assign({ [SLOT]: 'pluginValue' }, LEVEL)), '13:40', '24 hours');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: true }));
  assert.equal(edge(S), 'on');
});

test('the bars\' pictures print a moment on another day with its day, as the watch does', (t) => {
  clock(t, NOW);
  const tomorrow = twentyTo2(1);
  const day = 'SunMonTueWedThuFriSat'.substr(tomorrow.getDay() * 3, 3);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ time: tomorrow.getTime() })) });
  const S = Object.assign({ [SLOT]: 'pluginValue' }, LEVEL);
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.MID_TEXT_MAX, env: BASALT, slotKey: SLOT }), day + ' 13:40');
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.EDGE_TEXT_MAX, env: BASALT, slotKey: SLOT }),
    day.slice(0, 2) + ' 13:40', 'an edge: its weekday in two letters');
});

test('the bars\' pictures print the value read last at each slot\'s room, else --', (t) => {
  clock(t, NOW);
  userData(t, { plugins: PLUGINS, pluginValues: handed(kept({ number: 12345, unit: 'kWh' })) });
  const S = Object.assign({ [SLOT]: 'pluginValue' }, LEVEL);
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.EDGE_TEXT_MAX, env: BASALT, slotKey: SLOT }), '12345');
  assert.equal(sample('pluginValue', S, { cap: catalog.CAPS.MID_TEXT_MAX, env: BASALT, slotKey: SLOT }), '12345 kWh');
  assert.equal(page.barText(Object.assign({}, S, pickIn({ plugin: PHONE, id: 'phone/phone_state/cell' })), 19, SLOT),
    '--', 'another value\'s');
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

test('the bars\' pictures show the value the phone hands for a complication\'s place, by the place', (t) => {
  // The phone hands the page a complication's value only while its place names the reading it
  // was read from (plugin-value-source.js forPage), so the page judges it by the place alone.
  clock(t, NOW);
  userData(t, { plugins: withPrefs(COMPLICATIONS), pluginValues: handed(kept({ short: '21°' },
    { source: PREFERENCES + '/preferences/complications/0/weather/location/0/temperature' }),
  PREFERENCES + '/preferences/complications/0') });
  const S = Object.assign({ [SLOT]: 'pluginValue' }, PLACE(0));
  assert.equal(page.barText(S, 8, SLOT), '21°');
  assert.equal(page.barText(PLACE(1), 8, SLOT), '--', 'another place\'s');
});

test('the Edit button opens each slot\'s own dialog, in every bar, not on aplite', () => {
  const resolve = PConf.sheetResolvers.get('statusSlotEditSheet');
  const sheets = new Set();
  catalog.everySlotKey().forEach((slotKey) => {
    const S = { [slotKey]: 'pluginValue' };
    const sheet = resolve(S, { thresholds: true }, { messageKey: slotKey });
    assert.equal(sheet, catalog.editSheet('pluginValue', slotKey), slotKey);
    const dialog = walk.sectionsOf(placeOf(schema, 'watchface:bars')).find((sec) => sec.sheetId === sheet);
    assert.ok(dialog, slotKey + ': its dialog is in the schema');
    assert.ok(dialog.items.some((it) => it.messageKey === catalog.pluginValueKeys(slotKey).look),
      slotKey + ': its Look row is the slot\'s');
    sheets.add(sheet);
    assert.equal(resolve(S, { thresholds: false }, { messageKey: slotKey }), null, slotKey + ' on aplite');
  });
  assert.equal(sheets.size, 21, 'the dialog opened for each slot, each slot\'s own');
  assert.equal(catalog.editSheet('pluginValue', 'statusTopRight'), 'threshPluginValue:statusTopRight');
});

test('every Plugin value slot\'s Edit button badges nothing: Bold values says how its text prints', () => {
  const badge = PConf.badgeResolvers.get('thresholdPenState');
  const env = { thresholds: true };
  const state = (S, slotKey) => badge(Object.assign({ [slotKey]: 'pluginValue' }, S), env, { messageKey: slotKey });
  ['statusTopLeft', 'statusBar6Right'].forEach((slotKey) => {
    const look = catalog.pluginValueKeys(slotKey).look;
    [{}, { statusBoldAll: true }, { statusBoldAll: true, [look]: 'both' }, { statusBoldAll: true, [look]: 'icon' }]
      .forEach((S) => assert.deepEqual(state(S, slotKey), { label: 'Edit', ariaNote: '', dots: [] },
        slotKey + ' ' + JSON.stringify(S)));
  });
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

test('a value of Muninn\'s: a note above the dialog\'s rows says the Watch battery slot shows its estimate by itself', (t) => {
  userData(t, { plugins: PLUGINS });
  const days = pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining' });
  assert.equal(fromMuninn(days), true, 'a plugin serving Muninn\'s category');
  assert.equal(fromMuninn(LEVEL), false, 'the Phone plugin');
  assert.equal(fromMuninn({}), false, 'no value');
  assert.equal(fromMuninn(pickIn({ plugin: 'aaaaaaaa-0000-0000-0000-00000000000f', id: 'muninn/stats/daysRemaining' })),
    false, 'a plugin the phone does not list');
  assert.equal(fromMuninn(pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining' }, 'statusTopRight')), false,
    'another slot\'s value');
  const muninn = dialogHtml(slotSettings(days));
  const at = muninn.indexOf('<div class="card info"><div class="cardHdr"><span class="ttlwrap"><span class="ttl">Days left from Muninn</span>');
  assert.ok(at !== -1, 'a card of its own in the info look');
  const text = muninn.indexOf('The Watch battery slot can show Muninn\'s estimate of the days your watch has left');
  assert.ok(text > at, 'with what to do');
  const card = muninn.indexOf('<span>Values</span>');
  assert.ok(card > text, 'above the text card');
  assert.ok(muninn.slice(text, card).indexOf('<div class="card nohdr">') !== -1, 'which is in a plain card of its own');
  [dialogHtml(slotSettings(LEVEL)), dialogHtml(slotSettings())].forEach((html, i) => {
    assert.equal(html.indexOf('card info'), -1, i ? 'none while the slot has no value' : 'none for another plugin');
    assert.ok(html.indexOf('<div class="card nohdr"><div><div class="row') !== -1, 'the rows\' card opens the dialog');
  });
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

test('Reset status bars puts each slot\'s Plugin value back: no value, no text, the Look and icon a slot starts on', () => {
  const S = Object.assign(pickIn({ look: 'both', icon: 'wifi', text: 'Lamp {1}' }), LEVEL,
    pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', look: 'icon', icon: 'plug' }, 'statusHealthRight'),
    // What a slot kept before 3.5.0, which only the move onto values reads.
    { [KEYS.plugin]: PHONE, [KEYS.id]: 'phone/phone_state/cell', [KEYS.label]: 'Lamp', [KEYS.every]: '15' });
  PConf.actions.resetStatusSlots(null, S, BASALT, defaultOf);
  ['statusTopLeft', 'statusHealthRight'].forEach((slotKey) => {
    const keys = catalog.pluginValueKeys(slotKey);
    assert.deepEqual(PARTS.map((name) => S[keys[name]]), PARTS_AT_START, slotKey);
    assert.deepEqual(pluginSlots.slotOf(S, slotKey), { text: '{1}', values: [], look: 'text', icon: 'switch' },
      slotKey + ': as a slot starts');
  });
});

test('Reset status bars puts bars 4 to 6 back too, the bars staying with their names', () => {
  const EMERY = Object.assign(platform.computeEnv({ platform: 'emery' }), { plugins: true, phoneBattery: true });
  const S = Object.assign({ statusBar4Made: true, statusBar4Name: 'Garden', statusBar4Left: 'phoneBattery',
    statusBar4LeftPhoneBatteryLook: 'text', statusBar4Mid: 'pluginValue', statusBar6Right: 'countdown',
    statusBar6RightCountdown: '2026-12-24' },
  pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', look: 'icon', icon: 'plug', text: 'Lamp {1}' },
    'statusBar4Mid'));
  PConf.actions.resetStatusSlots(null, S, EMERY, defaultOf);
  // Every slot's item and phone battery Look: config-thresholds.test.js, battery-slots.test.js.
  const keys = catalog.pluginValueKeys('statusBar4Mid');
  assert.deepEqual(PARTS.map((name) => S[keys[name]]), PARTS_AT_START, 'the Plugin value\'s');
  assert.equal(S.statusBar4Made, true, 'the bar stays on its screens');
  assert.equal(S.statusBar4Name, 'Garden', 'with its name');
  assert.equal(S.statusBar6RightCountdown, '2026-12-24', 'a countdown date stays, as in the other bars');
});

test('a save stores a slot\'s Look and icon only off their defaults, and never what a slot kept before 3.5.0', () => {
  const S = slotSettings(LEVEL);
  const stored = (state) => PConf.engine.serialize(schema, state, BASALT);
  const all = catalog.everySlotKey().reduce((keys, slotKey) => keys.concat(catalog.pluginValueKeyList(slotKey)), []);
  assert.equal(all.length, 189, 'nine for each of the 21 slots');
  assert.deepEqual(all.filter((key) => key in stored(S)), [KEYS.values], 'the slot\'s values');
  S[KEYS.look] = 'both';
  S[KEYS.icon] = 'wifi';
  assert.deepEqual(all.filter((key) => key in stored(S)), [KEYS.values, KEYS.look, KEYS.icon],
    'a Look and an icon picked are stored');
  S[KEYS.look] = 'text';
  S[KEYS.icon] = 'switch';
  assert.deepEqual(all.filter((key) => key in stored(S)), [KEYS.values], 'and go once they are the defaults again');
  Object.assign(S, { [KEYS.plugin]: PHONE, [KEYS.id]: 'phone/phone_state/cell', [KEYS.label]: 'Lamp', [KEYS.every]: '15' });
  assert.deepEqual(all.filter((key) => key in stored(S)), [KEYS.values], 'no row writes what a slot kept before');
});

// 3.5.0's test builds marked a calendar slot that moved to the Next event as keeping its own words
// (PluginValueOwn): the slot went before the release, and so did its mark.
test('a save drops the mark a test build kept of a slot\'s own words, which nothing reads', () => {
  const S = slotSettings(LEVEL);
  S[SLOT + 'PluginValueOwn'] = true;
  assert.equal(SLOT + 'PluginValueOwn' in PConf.engine.serialize(schema, S, BASALT), false);
  assert.equal('own' in pluginSlots.slotOf(S, SLOT), false);
});

// --- the icon --------------------------------------------------------------------

/** The Phone plugin as the phone lists it with Wi-Fi, which is on or off (plugin-value-list.js onOff). */
const WITH_WIFI = [{ uuid: PHONE, name: 'Phone', items: [{ category: 'phone', item: 'phone_state', multiple: false,
  properties: ['battery_level', 'wifi'], onOff: 2 }] }].concat(PLUGINS.slice(1));
const WIFI = pickIn({ plugin: PHONE, id: 'phone/phone_state/wifi' });
const WIFI_KEY = PHONE + '/phone/phone_state/wifi';
const TURNS = ['switch', 'wifi', 'bluetooth', 'timer'];
// The Icon row's groups and the icons in each, as its list holds them.
const ICON_GROUPS = [
  ['On or off', TURNS],
  ['Phone and home', ['plug', 'phone', 'calendar', 'tide']],
  ['Countdowns', ['pomodoro', 'flag', 'plane', 'train', 'ball', 'parcel']],
  ['Weather', ['temperature', 'dewPoint', 'uv', 'wind', 'gust', 'airQuality', 'pollen', 'sun', 'clearNight',
    'sunCloud', 'moonCloud', 'cloud', 'fog', 'haze', 'drizzle', 'rain', 'sleet', 'snow', 'hail', 'thunder']],
  ['Sun and moon', ['dawn', 'dusk', 'newMoon', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'fullMoon',
    'waningGibbous', 'lastQuarter', 'waningCrescent']],
  ['Health', ['steps', 'distance', 'sleep', 'heartRate']]];

/**
 * @param {Array<Array>} options An Icon row's list.
 * @returns {string[]} The icons greyed out in it.
 */
const greyed = (options) => options.filter((o) => o[2] && o[2].disabled && !o[2].groupHeader).map((o) => o[1]);

/**
 * @param {Array<Array>} options An Icon row's list.
 * @returns {Array<Array>} Its groups: each header's label and the icons under it.
 */
const groupsOf = (options) => options.reduce((groups, o) => {
  if (o[2] && o[2].groupHeader) {
    groups.push([o[0], []]);
  } else if (groups.length) {
    groups[groups.length - 1][1].push(o[1]);
  }
  return groups;
}, []);

test('the Icon row lists None, then every icon in its group, those that turn first; the Icon look, those alone', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const both = iconOptions(Object.assign(pickIn({ look: 'both' }), WIFI));
  assert.deepEqual(both[0], ['None', page.NO_ICON], 'None first, in no group');
  assert.deepEqual(groupsOf(both), ICON_GROUPS);
  assert.deepEqual([].concat(...ICON_GROUPS.map(([, names]) => names)), Object.keys(ICON_FORMS),
    'every icon once, in the order of the Icon row\'s choices');
  assert.deepEqual(TURNS, iconsThat(true), 'the first group: the icons that turn');
  assert.deepEqual(both.slice(1, 6), [
    ['On or off', '__hdr_turns', { disabled: true, groupHeader: true, desc: 'These icons turn on and off with the value.' }],
    ['Switch', 'switch', { groupChild: true, groupEnd: false }],
    ['Wi-Fi', 'wifi', { groupChild: true, groupEnd: false }],
    ['Bluetooth', 'bluetooth', { groupChild: true, groupEnd: false }],
    ['Stopwatch', 'timer', { groupChild: true, groupEnd: true }]], 'with a note on how they turn');
  assert.equal(both.filter((o) => o[2] && o[2].desc).length, 1, 'the other groups need none');
  both.slice(1).filter((o) => !o[2] || !o[2].groupHeader).forEach((o) =>
    assert.ok(typeof o[0] === 'string' && /^[A-Z]/.test(o[0]), o[1] + ': named'));
  const labelOf = (name) => both.filter((o) => o[1] === name)[0][0];
  assert.deepEqual(ICON_GROUPS[2][1].map(labelOf), ['Pomodoro', 'Flag', 'Plane', 'Train', 'Football', 'Parcel'],
    'the countdown icons, each named after its picture');
  const alone = iconOptions(Object.assign(pickIn({ look: 'icon' }), WIFI));
  assert.deepEqual(alone[0], ['None', page.NO_ICON]);
  assert.deepEqual(groupsOf(alone), ICON_GROUPS.slice(0, 1), 'alone, an icon that stays the same would show nothing of the value');
});

test('None turns the Look to Text and keeps the icon the slot holds for a Look that draws one again', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const S = Object.assign(pickIn({ look: 'both', icon: 'tide' }), WIFI);
  rowPicked(S, 'icon', page.NO_ICON);
  assert.deepEqual([S[KEYS.look], S[KEYS.icon]], ['text', 'tide']);
  rowPicked(S, 'icon', 'rain');
  assert.deepEqual([S[KEYS.look], S[KEYS.icon]], ['text', 'rain'], 'an icon picked is stored, its Look left alone');
  const start = Object.assign(pickIn({ look: 'icon' }), WIFI);
  rowPicked(start, 'icon', page.NO_ICON);
  assert.deepEqual([start[KEYS.look], start[KEYS.icon]], ['text', undefined], 'the Switch a slot starts on, kept as it was');
});

test('the Icon row opens a grid of the pictures; its button shows the icon picked', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const S = slotSettings(Object.assign(pickIn({ look: 'both', icon: 'rain' }), WIFI));
  const row = dialogHtml(S);
  assert.ok(row.indexOf('<i class="sel-pic" aria-hidden="true">' + page.iconPicture(S, BASALT, { value: 'rain' })
    + '</i><span>Rain</span>') !== -1, 'the picture before the name');
  const html = PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: catalog.editSheet('pluginValue', SLOT), openPick: KEYS.icon, selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
  assert.ok(html.indexOf('class="isel-list ssel-gridlist"') !== -1, 'a grid');
  inOrder(html, ['data-select-pick="' + page.NO_ICON + '"', '>None<', '<span>On or off</span>',
    '<div class="ssel-grid-note">These icons turn on and off with the value.</div>', '<span>Phone and home</span>',
    '<span>Countdowns</span>', '<span>Weather</span>', 'class="ssel-opt ssel-tile on" role="option" aria-selected="true" data-select-pick="rain"',
    '<span>Sun and moon</span>', '<span>Health</span>', '>Heart rate<']);
  assert.equal(html.split('class="ssel-opt ssel-tile').length - 1, Object.keys(ICON_FORMS).length + 1,
    'a tile for each icon and None');
});

test('the icons that turn are greyed out for a value that is neither on nor off, but the one the settings hold', (t) => {
  userData(t, { plugins: WITH_WIFI.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [], complications: [
    { position: 0, property: 'wifi', category: 'phone', onOff: true },
    { position: 1, property: 'battery_level', category: 'phone' }] }]) });
  const plug = pickIn({ look: 'both', icon: 'plug' });
  const level = Object.assign({}, plug, LEVEL);
  assert.deepEqual(greyed(iconOptions(level)), TURNS, 'a number: such an icon would stay off');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, level, { [KEYS.icon]: 'wifi' }))),
    ['switch', 'bluetooth', 'timer'], 'the one the settings hold stays pickable');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, level, { [KEYS.icon]: undefined }))),
    ['wifi', 'bluetooth', 'timer'], 'the Switch a slot starts on is the one it holds');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, WIFI))), [], 'Wi-Fi is on or off');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, pickIn({ plugin: PHONE, id: 'phone/phone_state/gone' })))),
    [], 'a value the phone no longer lists: not known, so nothing is held back');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, PLACE(0)))), [], 'a complication that is on or off');
  assert.deepEqual(greyed(iconOptions(Object.assign({}, plug, PLACE(1)))), TURNS, 'one that is neither');
});

test('the Icon row\'s hint says how an icon that turns follows the value; none for the rest', (t) => {
  userData(t, { plugins: WITH_WIFI });
  assert.equal(iconHint(Object.assign(pickIn({ icon: 'wifi' }), WIFI)), 'The icon turns on and off with the value.');
  assert.equal(iconHint(Object.assign(pickIn({ icon: 'switch' }), LEVEL)),
    'This value can\'t be on or off, so the icon always shows as off.');
  iconsThat(false).forEach((icon) =>
    assert.equal(iconHint(Object.assign(pickIn({ icon: icon }), WIFI)), null, icon));
  assert.equal(iconHint(WIFI), 'The icon turns on and off with the value.', 'the Switch, as a slot starts');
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
    assert.equal(hint(S), is ? 'The Icon look is available only for values that can be on or off.' : null, 'case ' + i);
  });
  const html = dialogHtml(slotSettings(LEVEL));
  assert.ok(html.indexOf('data-k="' + KEYS.look + '" data-v="icon" disabled') !== -1, 'Icon greyed out');
  assert.ok(html.indexOf('data-k="' + KEYS.look + '" data-v="both">') !== -1, 'Icon + text stays');
  assert.ok(html.indexOf('The Icon look is available only for values that can be on or off.') !== -1, 'under the row');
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

test('a value that is neither on nor off takes the first icon that stays the same as the Look turns to Icon + text', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const S = Object.assign(pickIn({ icon: 'wifi' }), WIFI);
  rowPicked(S, 'look', 'both');
  assert.equal(S[KEYS.icon], 'wifi', 'Wi-Fi is on or off');
  const level = Object.assign(pickIn({ icon: 'wifi' }), LEVEL);
  assert.deepEqual([level[KEYS.look], level[KEYS.icon]], [undefined, 'wifi'], 'the Text look draws no icon: kept');
  rowPicked(level, 'look', 'both');
  assert.deepEqual([level[KEYS.look], level[KEYS.icon]], ['both', 'plug'], 'until a Look draws it');
  const phone = Object.assign(pickIn({ icon: 'phone' }), LEVEL);
  rowPicked(phone, 'look', 'both');
  assert.equal(phone[KEYS.icon], 'phone', 'an icon that stays the same fits any value');
  const gone = Object.assign(pickIn({ icon: 'switch' }), pickIn({ plugin: PHONE, id: 'phone/phone_state/gone' }));
  rowPicked(gone, 'look', 'both');
  assert.equal(gone[KEYS.icon], 'switch', 'a value the phone no longer lists: kept');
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
  const level = Object.assign(pickIn({ look: 'both', icon: 'bluetooth' }), LEVEL);
  rowPicked(level, 'look', 'icon');
  assert.deepEqual([level[KEYS.look], level[KEYS.icon]], ['text', 'bluetooth'], 'alone, the icon would show nothing');
  const gone = Object.assign(pickIn({ look: 'both', icon: 'plug' }), pickIn({ plugin: PHONE, id: 'phone/phone_state/gone' }));
  rowPicked(gone, 'look', 'icon');
  PConf.engine.snapShownOptions(schema, gone, BASALT);
  assert.deepEqual([gone[KEYS.look], gone[KEYS.icon]], ['icon', 'switch'], 'a value the phone no longer lists');
});

test('an Icon option\'s picture: the page\'s outline of the icon as it is while the value is on', () => {
  const picture = (value) => page.iconPicture({}, BASALT, { value });
  assert.equal(picture('switch'), OUTLINES.switchOn);
  assert.equal(picture('wifi'), OUTLINES.wifi);
  assert.equal(picture('bluetooth'), OUTLINES.bluetooth, 'the Alerts rows\' rune');
  assert.equal(picture('plug'), OUTLINES.plug);
  assert.equal(picture('phone'), OUTLINES.phoneBattery, 'the Phone battery slot\'s');
  assert.equal(picture('calendar'), OUTLINES.countdown, 'the Countdown slot\'s');
  assert.equal(picture('tide'), OUTLINES.tide);
  assert.equal(picture('timer'), OUTLINES.timer, 'the Stopwatch running');
  ['pomodoro', 'flag', 'plane', 'train', 'ball', 'parcel'].forEach((name) => assert.equal(picture(name), OUTLINES[name], name));
  assert.equal(picture('temperature'), OUTLINES.temp, 'the Temperature slot\'s');
  assert.equal(picture('heartRate'), OUTLINES.hr, 'the Heart rate slot\'s');
  assert.equal(picture('dusk'), OUTLINES.dusk, 'the Dawn and dusk Shows\' sample');
  assert.equal(picture('dawn'), OUTLINES.dawn);
  assert.equal(picture('fullMoon'), OUTLINES.moonFull, 'the Moon phase\'s');
  assert.equal(picture('rain'), require('../../../src/pkjs/page/weather/condition-icons.js').svg('RAIN'),
    'the weather condition\'s');
  // Every icon the row offers has an outline, so a new one needs its own.
  const all = Object.keys(ICON_FORMS).map(picture);
  all.forEach((svg, i) => {
    assert.ok(svg.indexOf('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"') === 0,
      Object.keys(ICON_FORMS)[i] + ': an outline, as the rows\' other icons are');
    assert.equal(svg.split('</svg>').length, 2, Object.keys(ICON_FORMS)[i] + ': one');
  });
  assert.equal(new Set(all).size, all.length, 'each its own');
  assert.equal(picture(page.NO_ICON), '—', 'None: a dash');
  ['__hdr_turns', '__hdr_home', '__hdr_countdowns', 'none', 'toString'].forEach((v) => assert.equal(picture(v), '', v));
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
  assert.equal(slot.icon, OUTLINES.wifi, 'the bars\' glyph: its outline');
  const timer = Object.assign({}, S, { [MID.icon]: 'timer' });
  const timerSlot = () => barSlots(timer, BASALT, 'top', true, new Date(NOW))[1];
  assert.deepEqual([timerSlot().drawing, timerSlot().icon], ['TIMER', OUTLINES.timer], 'the Stopwatch on');
  global.INJECTED_USERDATA.pluginValues = handed(kept({ state: false, short: 'Home' }, { source: WIFI_KEY }));
  assert.equal(drawingOf(S), 'WIFI_OFF', 'off');
  assert.equal(barSlots(S, BASALT, 'top', true, new Date(NOW))[1].icon, OUTLINES.wifiOff, 'its outline off');
  assert.deepEqual([timerSlot().drawing, timerSlot().icon], ['TIMER_PAUSED', OUTLINES.timerPaused],
    'the Stopwatch off: paused, as the Switch is off');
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

// --- two slots, two values -------------------------------------------------------

test('two slots, two dialogs: each says and shows what its own values do', (t) => {
  clock(t, NOW);
  const days = kept({ short: '5 d', number: 5, unit: 'd' }, { source: MUNINN + '/muninn/stats/daysRemaining' });
  userData(t, { plugins: WITH_WIFI, pluginValues: Object.assign(handed(kept({ short: '87%' })), handed(days)) });
  const S = Object.assign({ statusTopLeft: 'pluginValue', statusTopRight: 'pluginValue' }, LEVEL,
    pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', look: 'both', icon: 'calendar' }, 'statusTopRight'));
  assert.deepEqual([fromMuninn(S), fromMuninn(S, 'statusTopRight')], [false, true]);
  assert.deepEqual([iconHint(Object.assign({}, S, { [KEYS.icon]: 'switch' })), iconHint(S, 'statusTopRight')],
    ['This value can\'t be on or off, so the icon always shows as off.', null]);
  const slots = barSlots(S, BASALT, 'top', true, new Date(NOW));
  assert.deepEqual([slots[0].text, slots[0].drawing], ['87%', null], 'the left slot: its value alone');
  assert.deepEqual([slots[2].text, slots[2].drawing], ['5 d', 'COUNTDOWN'], 'the right slot: its value, its icon');
  const right = dialogHtml(S, 'statusTopRight');
  const names = (html) => html.match(/<span class="vn">[^<]*<\/span><span class="vv">[^<]*<\/span>/g);
  assert.ok(right.indexOf('data-vf="statusTopRight"') !== -1, 'the right slot\'s dialog holds its own text card');
  assert.equal(right.indexOf('data-vf="' + SLOT + '"'), -1, 'and none of the left slot\'s');
  assert.deepEqual([names(dialogHtml(S)), names(right)], [['<span class="vn">Phone: Battery level</span><span class="vv">87%</span>'],
    ['<span class="vn">Muninn: Days left</span><span class="vv">5 d</span>']], 'each lists its own values');
  assert.ok(right.indexOf('Days left from Muninn') !== -1 && dialogHtml(S).indexOf('Days left from Muninn') === -1,
    'the Muninn note in the dialog of the slot that holds Muninn\'s value alone');
});

test('a row\'s change touches its own slot alone', (t) => {
  userData(t, { plugins: WITH_WIFI });
  const RIGHT = catalog.pluginValueKeys('statusTopRight');
  const S = Object.assign(pickIn({ look: 'icon', icon: 'wifi' }), WIFI,
    pickIn({ plugin: MUNINN, id: 'muninn/stats/daysRemaining', icon: 'wifi' }, 'statusTopRight'));
  rowPicked(S, 'look', 'both', 'statusTopRight');
  assert.deepEqual([S[RIGHT.look], S[RIGHT.icon]], ['both', 'plug'], 'the right slot\'s icon fits its value');
  assert.deepEqual([S[KEYS.look], S[KEYS.icon]], ['icon', 'wifi'], 'the left slot keeps its Look and icon');
  rowPicked(S, 'look', 'both');
  assert.deepEqual([S[KEYS.look], S[KEYS.icon], S[RIGHT.icon]], ['both', 'wifi', 'plug'],
    'Wi-Fi is on or off: the left slot keeps its icon, the right slot its own');
});

// --- the text card and Updates (plugin-value-slots.js) ------------------------------------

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
/** A plugin of the user's own whose lamp is on or off, which WarnWeather has no Quick setup for. */
const LIGHTS = { uuid: 'aaaaaaaa-0000-0000-0000-0000000000b1', name: 'Lights', items: [{ category: 'home',
  item: 'lamp', multiple: false, properties: ['on'], onOff: 1 }] };
const LAMP = LIGHTS.uuid + '!home/lamp/on!1';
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
/** Muninn's estimates, one per watch, by the item, and the names the last read brought of them. */
const ESTIMATES = MUNINN + '/muninn/estimate';
const NAMED = { [ESTIMATES]: [{ id: 'w-1', name: 'Time 2' }, { id: 'w-2', name: 'Pebble 2 Duo' }] };

test('the text card: each value\'s row with what it shows now, the slot text with its chips, what the watch shows', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  const html = dialogHtml(onValues([PRICE, BATTERY], '{1} · {2}'), MID);
  [MID_KEYS.plugin, MID_KEYS.id, MID_KEYS.instance, MID_KEYS.label, MID_KEYS.every].forEach((key) =>
    assert.equal(html.indexOf('data-select="' + key + '"'), -1, key + ': no row writes what a slot kept before 3.5.0'));
  assert.equal(html.indexOf('>Last value<'), -1, 'each value\'s row says what it shows now');
  inOrder(html, ['data-k="' + MID_KEYS.look + '"', '<span>Values</span>',
    'data-edit-sheet="pluginValueValue:' + MID + '/1" role="button"',
    '<span class="vn">Stocks: Share price, 1st</span><span class="vv">$190</span>',
    'data-edit-sheet="pluginValueValue:' + MID + '/2" role="button"',
    '<span class="vn">Phone: Battery level</span><span class="vv">87%</span>', 'data-vf="' + MID + '"',
    'data-vt="1"><span class="vo" data-edit-sheet="pluginValueValue:' + MID + '/1">Stocks: Share price</span>'
      + '<span class="vp">1st</span>', ' · ',
    'data-vt="2"><span class="vo" data-edit-sheet="pluginValueValue:' + MID + '/2">Phone: Battery level</span><button',
    'On the watch: <b>$190 · 87%</b> (11 of 19 characters).', 'You can enter your own text around them.',
    'data-select="' + MID + 'PluginValueUpdates1"',
    'How often WarnWeather reads Stocks. Phone sends changes to WarnWeather as they happen.']);
  assert.equal(html.indexOf('More options'), -1, 'nothing waits under More options');
  assert.equal(html.indexOf('threshPluginValueBoldMode'), -1, 'no Bold row: Bold is one setting, Bold values');
});

test('the dialog: Look, the text card, then Updates; the Icon row in a Look with an icon', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED.concat([LIGHTS]), pluginValues: READ });
  const S = onValues([LAMP]);
  assert.deepEqual([S[MID_KEYS.look], S[MID_KEYS.icon]], ['text', 'switch'],
    'the text alone, and the Switch for a Look with an icon');
  const html = dialogHtml(S, MID);
  inOrder(html, ['data-k="' + MID_KEYS.look + '"', 'Icon + text', '>Text<', '>Icon<', '<span>Values</span>',
    '<span>Add value</span>', '<span class="vn">Lights: ', 'data-vf="' + MID + '"',
    'data-select="' + MID + 'PluginValueUpdates1"', 'Every hour']);
  assert.ok(html.indexOf('data-k="' + MID_KEYS.look + '" data-v="text"') !== -1, 'the Look picks the slot\'s own');
  assert.equal(html.indexOf('data-select="' + MID_KEYS.icon + '"'), -1, 'no Icon row in the Text look');
  const both = dialogHtml(onValues([LAMP], '{1}', { [MID_KEYS.look]: 'both', [MID_KEYS.icon]: 'plug' }), MID);
  inOrder(both, ['data-k="' + MID_KEYS.look + '"', 'data-select="' + MID_KEYS.icon + '"', 'Plug', '<span>Values</span>',
    'data-select="' + MID + 'PluginValueUpdates1"']);
  const alone = dialogHtml(onValues([LAMP], '{1}', { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'switch' }), MID);
  inOrder(alone, ['data-k="' + MID_KEYS.look + '"', 'data-select="' + MID_KEYS.icon + '"', 'Switch',
    '<span>Values</span>', 'data-select="' + MID + 'PluginValueUpdates1"']);
  assert.equal(html.indexOf('More options') + both.indexOf('More options') + alone.indexOf('More options'), -3,
    'nothing waits under More options');
  assert.equal(html.indexOf('>Bold<') + both.indexOf('>Bold<') + alone.indexOf('>Bold<'), -3,
    'no Bold row in any Look: Bold is one setting, Bold values');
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
  assert.deepEqual(chipOf(NEXT_EVENT), { name: 'Calendar: Name', place: 'next',
    row: 'Calendar: Name, next event' }, 'the first event is the next');
  assert.deepEqual(chipOf(OWN_CALENDAR + '!calendar/event/starts_at!2'), { name: 'Calendar: Starts', place: 'after next',
    row: 'Calendar: Starts, event after next' }, 'its row and its chip name the event as the value\'s screen does');
  assert.deepEqual(chipOf(OWN_CALENDAR + '!calendar/event/starts_at!3'), { name: 'Calendar: Starts', place: '3rd event',
    row: 'Calendar: Starts, 3rd event' }, '"3rd" alone beside Starts would read as a date');
  assert.deepEqual(chipOf('c1'), { name: 'Complication 2: Battery level', place: '', row: 'Complication 2: Battery level' });
  assert.deepEqual(chipOf(MUNINN + '!muninn/estimate/batteryLife!=w-2=Duo'),
    { name: 'Muninn: Estimate: battery life', place: 'Pebble 2 Duo', row: 'Muninn: Estimate: battery life, Pebble 2 Duo' },
    'an exact item by the name its last read brought');
  assert.deepEqual(chipOf(MUNINN + '!muninn/estimate/batteryLife!=w-9='), { name: 'Muninn: Estimate: battery life',
    place: 'your selection', row: 'Muninn: Estimate: battery life, your selection' },
  'one that neither the read nor the value names, in lower case as inside a sentence');
  assert.deepEqual(chipOf('9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil_moisture!2!!!Garden/Soil'),
    { name: 'Garden: Soil', place: '2nd', row: 'Garden: Soil, 2nd' }, 'a plugin not on this phone: the names it kept');
  assert.deepEqual(chipOf('9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil_moisture!1'),
    { name: 'A plugin: Soil moisture', place: '', row: 'A plugin: Soil moisture' }, 'and without them');
  assert.deepEqual(page.chipOf(null), { name: 'Unknown value', place: '', row: 'Unknown value' });
});

test('a calendar value names its event even while the phone has not listed its plugins', (t) => {
  userData(t, { plugins: null });
  // As Add values stores them: with the names the plugin list gave them then.
  const chipOf = (stored) => page.chipOf(pluginSlots.valuesOf(stored)[0]);
  assert.deepEqual(chipOf(NEXT_EVENT + '!!!Calendar/Name'), { name: 'Calendar: Name', place: 'next',
    row: 'Calendar: Name, next event' }, 'the event\'s Name says which event without the list');
  assert.deepEqual(chipOf(OWN_CALENDAR + '!calendar/event/starts_at!2!!!Calendar/Starts'), { name: 'Calendar: Starts',
    place: 'after next', row: 'Calendar: Starts, event after next' });
  assert.deepEqual(chipOf(PRICE + '!!!Stocks/Share price'), { name: 'Stocks: Share price', place: '',
    row: 'Stocks: Share price' }, 'another plugin\'s first entry has no place without the list that says it lists several');
});

test('the line under the slot text: what the watch shows, of how many of the slot\'s characters, and a cut', (t) => {
  clock(t, NOW);
  const STARTS = OWN_CALENDAR + '/calendar/event/starts_at';
  const WIFI_READ = handed(kept({ state: true, short: 'On' }, { source: WIFI_KEY }));
  userData(t, { plugins: LISTED, pluginValues: Object.assign({}, READ, handed(kept({ time: NOW + 25 * MIN },
    { source: STARTS }))) });
  const card = (values, text, slotKey = MID, over = {}) => page.cardOf(onValues(values, text, over, slotKey), slotKey);
  assert.equal(card([PRICE], 'AAPL {1}').watch, 'On the watch: <b>AAPL $190</b> (9 of 19 characters).');
  assert.equal(card([PRICE], 'AAPL {1}', SLOT).watch,
    'On the watch: <b>AAP $190</b> (8 of 8 characters). Shortened to fit the slot.', 'a side slot\'s 8 letters');
  const UNTIL = OWN_CALENDAR + '!calendar/event/starts_at!1!until';
  assert.equal(card([UNTIL], 'in {1}').watch, 'On the watch: <b>in 25&#39;</b> (9 of 19 characters).',
    'a countdown as the watch writes it now, in the room its longest form takes');
  assert.equal(card([UNTIL], 'Meeting in {1}', SLOT).watch, 'On the watch: <b>M 25&#39;</b> (8 of 8 characters). '
    + 'Shortened to fit the slot. Countdowns always stay whole.');
  const icon = { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'wifi' };
  const waits = card([WIFI_VALUE], '{1}', MID, icon);
  assert.deepEqual([waits.watch, waits.pieces, waits.help],
    ['On the watch: <b>--</b> next to the icon until WarnWeather reads a value.', null, ''], 'the Icon look: no field, no help');
  global.INJECTED_USERDATA.pluginValues = WIFI_READ;
  assert.equal(card([WIFI_VALUE], '{1}', MID, icon).watch, 'On the watch: icon only.');
});

test('supported values: the Look, the Icon and the values in view, and nothing under More options', (t) => {
  userData(t, { plugins: LISTED });
  const both = { [MID_KEYS.look]: 'both', [MID_KEYS.icon]: 'calendar' };
  const look = 'data-k="' + MID_KEYS.look + '"';
  const iconRow = 'data-select="' + MID_KEYS.icon + '"';
  const supported = dialogHtml(onValues([NEXT_EVENT], 'Dentist {1}', both), MID);
  inOrder(supported, [look, iconRow, '<span>Values</span>', 'data-vf="' + MID + '"']);
  const alone = dialogHtml(onValues([WIFI_VALUE], '{1}', { [MID_KEYS.look]: 'icon', [MID_KEYS.icon]: 'wifi' }), MID);
  inOrder(alone, [look, iconRow, '<span>Values</span>', 'data-vw="' + MID + '"']);
  [supported, alone].forEach((html) => {
    assert.equal(html.indexOf('More options'), -1, 'nothing to fold');
    assert.equal(html.indexOf('threshPluginValueBoldMode'), -1, 'no Bold row: Bold values');
  });
  assert.equal(page.quickSetup, undefined, 'the fold that held Bold is gone');
});

test('Updates: a row for each plugin the slot reads on a schedule, named once there are several', (t) => {
  userData(t, { plugins: LISTED });
  const S = onValues([PRICE, DAYS_LEFT, BATTERY], '{1} {2} {3}');
  assert.deepEqual([1, 2, 3, 4].map((n) => page.updatesShown(S, BASALT, updatesRow(S, n))), [true, true, false, false]);
  assert.deepEqual([1, 2].map((n) => page.updatesLabel(S, BASALT, updatesRow(S, n))), ['Updates: Stocks', 'Updates: Muninn']);
  assert.deepEqual([1, 2].map((n) => page.updatesHint(S, BASALT, updatesRow(S, n))), ['How often WarnWeather reads Stocks.',
    'How often WarnWeather reads Muninn. Phone sends changes to WarnWeather as they happen.'],
  'the Pebble app\'s own plugins under the last row');
  assert.equal(page.updatesNoted(S, BASALT, slotArgs), false, 'a row to pick: no note');
  const one = onValues([PRICE, STOCKS + '!finance/stock/day_change_percent!2'], '{1} {2}');
  assert.deepEqual([page.updatesShown(one, BASALT, updatesRow(one, 2)), page.updatesLabel(one, BASALT, updatesRow(one, 1))],
    [false, 'Updates'], 'two values of one plugin: one row');
  const complications = onValues(['c0', 'c1'], '{1} {2}');
  assert.equal(page.updatesHint(complications, BASALT, updatesRow(complications, 1)),
    'How often WarnWeather reads your complications.');
  const gone = onValues(['9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil!1!!!Garden/Soil']);
  assert.equal(page.updatesHint(gone, BASALT, updatesRow(gone, 1)), 'How often WarnWeather reads Garden.',
    'a plugin not on this phone, by the name its value kept');
  const unnamed = onValues(['9a9a9a9a-0000-4000-8000-000000000001!garden/bed/soil!1', PRICE], '{1} {2}');
  assert.deepEqual([page.updatesHint(unnamed, BASALT, updatesRow(unnamed, 1)), page.updatesLabel(unnamed, BASALT,
    updatesRow(unnamed, 1))], ['How often WarnWeather reads this plugin.', 'Updates: This plugin'],
  'nor a name kept: lower case inside the sentence, capitalized on the label');
  const html = dialogHtml(S, MID);
  inOrder(html, ['data-select="' + MID + 'PluginValueUpdates1"', 'Updates: Stocks', 'data-select="' + MID
    + 'PluginValueUpdates2"', 'Updates: Muninn']);
  assert.equal(html.indexOf('data-select="' + MID + 'PluginValueUpdates3"'), -1);
});

test('Updates: no row for Tide, which the Tide slot reads every 6 hours whatever Updates says', (t) => {
  userData(t, { plugins: LISTED });
  const HIGH = require('../../../src/pkjs/status-bars/domain/tide.js').TIDE + '!tide/spot/next_high!1';
  const S = onValues([HIGH, PRICE], '{1} {2}');
  assert.deepEqual([1, 2].map((n) => page.updatesShown(S, BASALT, updatesRow(S, n))), [true, false]);
  assert.equal(page.updatesLabel(S, BASALT, updatesRow(S, 1)), 'Updates', 'Stocks\' row alone');
  assert.equal(page.updatesHint(S, BASALT, updatesRow(S, 1)), 'How often WarnWeather reads Stocks.');
  const tide = onValues([HIGH]);
  assert.deepEqual([page.updatesShown(tide, BASALT, updatesRow(tide, 1)), page.updatesNoted(tide, BASALT, slotArgs)],
    [false, false], 'Tide alone: no row, and no note');
});

test('Updates for the Pebble app\'s own plugins alone: a note in place of the rows', (t) => {
  userData(t, { plugins: LISTED });
  const phone = onValues([BATTERY]);
  assert.deepEqual([page.updatesShown(phone, BASALT, updatesRow(phone, 1)), page.updatesNoted(phone, BASALT, slotArgs)],
    [false, true]);
  assert.equal(page.updatesNote(phone, BASALT, slotArgs),
    'As soon as a value changes. Phone is part of the Pebble app and sends changes directly, which uses almost no battery.');
  const calendar = onValues([NEXT_EVENT]);
  assert.equal(page.updatesNote(calendar, BASALT, slotArgs), 'As soon as an event starts, ends, or moves. Calendar is '
    + 'part of the Pebble app and sends changes directly, which uses almost no battery.');
  assert.equal(page.updatesNote(onValues([NEXT_EVENT, BATTERY], '{1} {2}'), BASALT, slotArgs), 'As soon as a value changes. '
    + 'Calendar and Phone are part of the Pebble app and send changes directly, which uses almost no battery.');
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

test('an Updates pick drops the choices of plugins no slot reads at their Updates', (t) => {
  userData(t, { plugins: LISTED });
  const S = onValues([PRICE], '{1}', { [pluginSlots.EVERY_KEY]: LIGHTS.uuid + '=180~' + MUNINN + '=15' });
  page.syncUpdates({ S });
  page.updatesPicked(S, '60', '15', BASALT, MID + 'PluginValueUpdates1', updatesRow(S, 1));
  assert.equal(S[pluginSlots.EVERY_KEY], STOCKS + '=15', 'Lights and Muninn, which no slot reads, go');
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
  assert.equal(watch.innerHTML, 'On the watch: <b>$190 at 87%</b> (11 of 19 characters).', 'the watch line drawn again');
  assert.equal(barSlots(S, BASALT, 'top', true, new Date(NOW))[1].text, '$190 at 87%', 'the bars\' pictures follow');
  assert.equal(pins, 1, 'and drawn again');
  page.textTyped(ctx, host, MID, 'at {2}');
  assert.deepEqual([S[MID_KEYS.text], S[MID_KEYS.values]], ['at {1}', BATTERY], 'a chip taken out takes its value');
  assert.ok(rows.innerHTML.indexOf('Stocks') === -1 && rows.innerHTML.indexOf('Phone: Battery level') !== -1,
    'the rows drawn again');
  page.textTyped(ctx, host, 'nope', '{1}');
  assert.equal(pins, 2, 'nor a key that is no slot\'s');
});

test('typing past the slot text\'s room: what was typed goes, every chip stays; the field drawn anew', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  const S = onValues([PRICE, BATTERY], '{1} {2}');
  const field = { innerHTML: 'as typed' };
  const host = { querySelector: (sel) => (sel === '[data-vf="' + MID + '"]' ? field : null) };
  const ctx = { S, repaintPin: () => {} };
  const room = pluginSlots.TEXT_MAX;
  const typed = '{1} ' + 'x'.repeat(room - 6) + ' {2}';
  page.textTyped(ctx, host, MID, typed, room - 2, true);
  const kept = '{1} ' + 'x'.repeat(room - 8) + ' {2}';
  assert.deepEqual([S[MID_KEYS.text], S[MID_KEYS.values]], [kept, PRICE + '~' + BATTERY], 'the last chip stays, and its value');
  assert.equal(field.innerHTML, 'as typed', 'not while the keyboard writes its word');
  page.textTyped(ctx, host, MID, typed, room - 2, false);
  assert.ok(field.innerHTML.indexOf('</span> ' + 'x'.repeat(room - 8) + ' <span class="vchip"') !== -1);
  assert.equal(field.innerHTML.split('data-vt=').length, 3, 'with both chips');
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
});

/** The key of MID's Add values' Plugin row, which the text card's Add value opens the list of. */
const ADD_PLUGIN = MID + page.ADD_PLUGIN_PART;
/** What the phone lists, with the Preferences plugin's complications and a plugin with no presets. */
const MUSIC = '3c0a0000-0000-4000-8000-00000000000a';
const ALL_LISTED = LISTED.concat([{ uuid: PREFERENCES, name: 'Preferences', items: [], complications: COMPLICATIONS },
  { uuid: MUSIC, name: 'music', items: [{ category: 'music', item: 'now_playing', multiple: false,
    properties: ['title'] }] }]);

test('Add value on the Values head, greyed out with why where nothing can be added', (t) => {
  clock(t, NOW);
  userData(t, { plugins: ALL_LISTED });
  const html = dialogHtml(onValues([PRICE]), MID);
  assert.ok(html.indexOf('<span>Values</span><button type="button" class="thr-btn" data-select="' + ADD_PLUGIN
    + '" data-vadd="' + MID + '"><span>Add value</span></button>') !== -1);
  const off = (S) => { const card = page.cardOf(S, MID); return [card.add.off, card.help.split(/[.\u2026](?: |$)/)[0]]; };
  assert.deepEqual(off(onValues([PRICE])), [false, 'To insert values from your plugins at the cursor, tap Add value']);
  assert.deepEqual(off(onValues([PRICE, PRICE, PRICE, PRICE], '{1}{2}{3}{4}')), [true, 'A slot can show up to 4 values']);
  assert.equal(page.cardOf(onValues([PRICE, PRICE, PRICE, PRICE], '{1}{2}{3}{4}'), MID).help,
    'A slot can show up to 4 values. To add another, remove one.', 'greyed out, the help says only why and how to fix it');
  assert.deepEqual(off(onValues([PRICE], 'x'.repeat(46) + '{1}')), [true, 'The slot text has no room for another value']);
  userData(t, { plugins: [] });
  assert.deepEqual(off(onValues([])), [true, 'No app on your phone offers a value that this slot can show']);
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

test('a value\'s screen: its title and kicker, then Select by, the read, a row for each place, Format, Decimals', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  const asked = phoneLine(t, () => QUOTES_READ);
  const S = onValues([PRICE, CHANGE], '{1} {2}');
  let html = screenHtml(S, MID + '/2');
  screenHtml(S, MID + '/2');
  assert.deepEqual(asked, [], 'the read waits for the line\'s ping');
  inOrder(html, ['<span class="dlg-kick">Plugin value slot · Stocks</span>', 's change in %</',
    '<div class="lbl">Select by</div>', 'Reading values from Stocks…',
    '<span class="vpl">1st</span><span class="vpv">…</span>']);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: STOCKS, category: 'finance', item: 'stock' }],
    'the item read once, by its plugin, category and item, a draw while it is asked asking nothing more');
  html = screenHtml(S, MID + '/2');
  inOrder(html, ['class="on" data-action="pluginValuePickBy" data-action-arg="' + MID + '/2/list" aria-pressed="true">List position',
    '3 stocks, updated just now', 'data-action="pluginValueReadAgain" data-action-arg="' + MID + '/2">',
    '<span class="vpl">1st<span class="vnow">now Apple Inc.</span></span><span class="vpv">+1.23%</span>',
    '<span class="vpl">2nd<span class="vnow">now Microsoft</span></span><span class="vpv">-2.87%</span>',
    '<span class="vpl">3rd<span class="vnow">now Alphabet</span></span><span class="vpv">+0.42%</span>',
    '<div class="lbl">Format</div><div class="hint">Show the value with or without the % sign.</div>',
    'data-action-arg="' + MID + '/2/" aria-pressed="true">+1.23%', 'data-action-arg="' + MID + '/2/bare" aria-pressed="false">+1.23',
    '<div class="lbl">Decimals</div>', 'As sent shows the value as the plugin sends it, currently +1.23%.',
    'aria-pressed="true">As sent', '>+1%<', '>+1.2%<', '>+1.23%<',
    'The slot shows this value for whichever stock is 1st in your Stocks list.', '>Remove value<']);
  assert.equal(html.split('role="radio"').length - 1, 3, 'a row for each stock the read brought');
  assert.ok(html.indexOf('aria-checked="true" data-action="pluginValuePlace" data-action-arg="' + MID + '/2/p1"') !== -1,
    'the 1st, where the value is');
  screenHtml(S, MID + '/1');
  await answered();
  assert.equal(asked.length, 1, 'another value of the item shows from the same read');
  assert.deepEqual(page.cardOf(S, MID).rows.map((row) => row.shown), ['$189.84', '+1.23%'],
    'the text card\'s rows show the read too');
});

test('a value\'s screen: Refresh reads the item anew; a read that fails says why', async (t) => {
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
  assert.deepEqual(model.read, { text: 'WarnWeather doesn\'t have permission to read Stocks. If your phone asks for permission, allow it, and '
    + 'then tap Refresh.', again: true, wait: false });
  assert.deepEqual(model.places.map((p) => [p.name, p.now, p.shown, p.on]), [['1st', '', '$190', true]],
    'the place the value takes, with the value read last');
  answer = QUOTES_READ;
  assert.equal(page.readAgain(MID + '/1', S), true);
  assert.equal(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).read.again, false, 'no Refresh while it reads');
  page.readAgain(MID + '/1', S);
  await answered();
  assert.equal(asked.length, 2, 'a second tap while it reads asks nothing more');
  model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.read.text, '3 stocks, updated just now');
  answer = { error: 'TIMEOUT' };
  page.readAgain(MID + '/1', S);
  await answered();
  assert.equal(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).read.text,
    'Stocks didn\'t respond. Wait a moment, and then tap Refresh.');
});

// The phone side sends no more entries than a value has places for (plugin-value-list.js
// MAX_INSTANCES), and the page keeps no more of an answer all the same (readItem): its read line
// counts the places it lists.
test('a read of more stocks than a value has places for: MAX_POSITION places, and the read line counts them', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED });
  phoneLine(t, () => ({ at: NOW, instances: Array.from({ length: MAX_POSITION + 1 }, (_, i) => ({ id: 'S' + (i + 1),
    name: 'Stock ' + (i + 1), values: { price: reading({ short: '$' + (i + 1) }) } })) }));
  const S = onValues([PRICE]);
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  await answered();
  const model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.places.length, MAX_POSITION);
  assert.equal(model.read.text, MAX_POSITION + ' stocks, updated just now', 'not the ' + (MAX_POSITION + 1)
    + ' the answer brought');
});

test('the 1st place reads the first entry that brings the value, as the phone does: a station\'s CO₂ indoors', async (t) => {
  clock(t, NOW);
  const NETATMO = 'e85a04a2-6c15-4486-8ae3-2808fb447e3a';
  userData(t, { plugins: LISTED.concat([{ uuid: NETATMO, name: 'Netatmo Weather', items: [{ category: 'weather',
    item: 'netatmo', multiple: true, properties: ['temperature', 'co2'] }] }]) });
  phoneLine(t, () => ({ at: NOW, instances: [
    { id: 'garden', name: 'Garden', values: { temperature: reading({ short: '8.4°C' }) } },
    { id: 'living', name: 'Living room', values: { temperature: reading({ short: '21.3°C' }),
      co2: reading({ short: '1240 ppm' }) } }] }));
  const S = onValues([NETATMO + '!weather/netatmo/co2!1']);
  screenHtml(S, MID + '/1');
  await answered();
  assert.deepEqual(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).places.map((p) => [p.name, p.now, p.shown, p.on]),
    [['1st', 'now Living room', '1240 ppm', true], ['2nd', 'now Living room', '1240 ppm', false]],
    'the outdoor module, listed first, measures no CO₂');
  assert.deepEqual(page.cardOf(S, MID).rows.map((row) => row.shown), ['1240 ppm']);
  const temperature = onValues([NETATMO + '!weather/netatmo/temperature!1']);
  assert.deepEqual(page.screenModel(temperature, page.valueAt(temperature, MID + '/1'), NOW).places.map((p) => p.now),
    ['now Garden', 'now Living room'], 'a value the first entry brings: the first');
});

test('a value\'s screen while its item is read: the read line with a spinner, no Refresh', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: READ });
  phoneLine(t, () => QUOTES_READ);
  const S = onValues([PRICE]);
  page.screenCard(S, BASALT, {}, { value: MID + '/1' });
  assert.deepEqual(page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).read,
    { text: 'Reading values from Stocks\u2026', again: false, wait: true });
  inOrder(screenHtml(S, MID + '/1'), ['<div class="row vread', '"><span class="hint"><span class="spin" aria-hidden="true">'
    + '</span>Reading values from Stocks\u2026</span></div>']);
});

test('the read line counts the entries in the plural of the item\'s noun', () => {
  assert.deepEqual(['stock', 'battery', 'day', 'switch', 'box', 'room lights'].map(page.pluralOf),
    ['stocks', 'batteries', 'days', 'switches', 'boxes', 'room lights'], 'one that ends in s is plural already');
});

// --- the plugins, asked for as the page opens (loadPlugins) ----------------------------------------

/**
 * @param {Object} S Settings. @param {Object} [env] The watch (BASALT).
 * @returns {?Object} MID's Edit button's badge (blocks.js thresholdPenState).
 */
const editBadge = (S, env = BASALT) => PConf.badgeResolvers.get('thresholdPenState')(S, env, { messageKey: MID });
/**
 * The page's answer from the phone side (plugin-value-page-list.js), with the entries Stocks
 * brought last and the Flights countdown's value last heard (countdown-source.js forPage).
 */
const LIST_ANSWER = { plugins: LISTED, values: READ,
  instances: { [STOCKS + '/finance/stock']: [{ id: 'AAPL', name: 'Apple Inc.' }] },
  countdowns: { flights: { source: 'flights/flight/departs_at,status,name', at: NOW - 60000, validUntil: null,
    items: [{ id: 'lx318', to: NOW + 3600000, end: null, left: null, since: NOW - 60000, readings: {} }] } } };
/**
 * @param {Object} S Settings. @returns {string} The first of the help's lines under MID's text card:
 *   why Add value is greyed out, where it is.
 */
const whyOff = (S) => page.cardOf(S, MID).help.split(/[.\u2026](?: |$)/)[0];

test('as the page opens it asks the phone for the plugins, once; meanwhile the Plugin value slots\' Edit buttons wait', async (t) => {
  clock(t, NOW);
  userData(t, {});
  const asked = phoneLine(t, () => LIST_ANSWER);
  const S = onValues([PRICE]);
  const drawn = [];
  PConf.hooks.runReady({ render: () => drawn.push('render'), S, repaintPin: () => {} });
  assert.equal(page.pluginsLoading(), false, 'nothing asked before the page draws');
  PConf.hooks.runRender({ S, env: BASALT });
  PConf.hooks.runRender({ S, env: BASALT });
  assert.equal(page.pluginsLoading(), true);
  assert.deepEqual(editBadge(S), { waits: 'Edit, loading your plugins' });
  assert.deepEqual([page.cardOf(S, MID).add.off, whyOff(S)], [true, 'Loading your plugins']);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginList' }], 'once, however often the page draws');
  assert.deepEqual(drawn, ['render'], 'the answer draws the page again');
  assert.equal(page.pluginsLoading(), false);
  assert.deepEqual([global.INJECTED_USERDATA.plugins, global.INJECTED_USERDATA.pluginValues,
    global.INJECTED_USERDATA.pluginInstances, global.INJECTED_USERDATA.countdownValues],
  [LISTED, READ, LIST_ANSWER.instances, LIST_ANSWER.countdowns], 'the answer joins the page\'s userData');
  assert.equal(editBadge(S).waits, undefined, 'the Edit button opens the dialog now');
  assert.equal(page.cardOf(S, MID).add.off, false);
  PConf.hooks.runRender({ S, env: BASALT });
  await answered();
  assert.equal(asked.length, 1, 'a draw after the answer asks nothing more');
});

/**
 * A document whose listeners the page wires as it is ready, with the element that has the focus.
 * @param {Object} t The test. @param {Object} focus The element with the focus first.
 * @returns {{doc: Object, fire: function(string): void}} It, and a way to fire an event at it.
 */
function focusDoc(t, focus) {
  const listeners = {};
  const doc = { activeElement: focus,
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); } };
  global.document = doc;
  t.after(() => { delete global.document; });
  return { doc, fire: (type) => (listeners[type] || []).forEach((fn) => fn({ type })) };
}

test('an answer while a field is typed in waits for the next render, or for the field left and its tap', async (t) => {
  clock(t, NOW);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  userData(t, {});
  phoneLine(t, () => LIST_ANSWER);
  const { doc, fire } = focusDoc(t, { tagName: 'DIV', isContentEditable: true });
  const S = onValues([PRICE]);
  const drawn = [];
  PConf.hooks.runReady({ render: () => drawn.push('render'), S, repaintPin: () => {} });
  PConf.hooks.runRender({ S, env: BASALT });
  await answered();
  assert.deepEqual(drawn, [], 'not while the slot text is typed in');
  doc.activeElement = { tagName: 'INPUT', type: 'search' };
  fire('focusout');
  fire('click');
  t.mock.timers.tick(0);
  assert.deepEqual(drawn, [], 'nor in the search box the tap went to');
  doc.activeElement = { tagName: 'BUTTON' };
  fire('focusout');
  t.mock.timers.tick(499);
  assert.deepEqual(drawn, [], 'not before the tap lands');
  fire('click');
  t.mock.timers.tick(0);
  assert.deepEqual(drawn, ['render'], 'once it has');
  t.mock.timers.tick(1000);
  assert.deepEqual(drawn, ['render'], 'once');
  page.readAgain(MID + '/1', S);
  doc.activeElement = { tagName: 'INPUT', type: 'text' };
  await answered();
  PConf.hooks.runRender({ S, env: BASALT });
  doc.activeElement = null;
  fire('focusout');
  t.mock.timers.tick(1000);
  assert.deepEqual(drawn, ['render'], 'a render in the meantime drew it');
  page.readAgain(MID + '/1', S);
  await answered();
  assert.deepEqual(drawn, ['render', 'render'], 'and with no field typed in, at once');
});

test('an ask with no answer: the Edit button opens, and Add value says why it is greyed out', async (t) => {
  clock(t, NOW);
  userData(t, {});
  phoneLine(t, () => ({ error: 'NO_ANSWER' }));
  const S = onValues([PRICE]);
  PConf.hooks.runRender({ S, env: BASALT });
  await answered();
  assert.equal(editBadge(S).waits, undefined);
  assert.equal(global.INJECTED_USERDATA.plugins, undefined);
  assert.deepEqual([page.cardOf(S, MID).add.off, whyOff(S)],
    [true, 'WarnWeather couldn\'t load your plugins']);
  PConf.hooks.runRender({ S, env: BASALT });
  assert.equal(page.pluginsLoading(), false, 'not asked again in this page\'s life');
});

test('no ask where the plugins came with the page, the page has no line, or the slot is left out', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED });
  const asked = phoneLine(t, () => LIST_ANSWER);
  const S = onValues([PRICE]);
  PConf.hooks.runRender({ S, env: BASALT });
  userData(t, {});
  PConf.hooks.runRender({ S, env: Object.assign({}, BASALT, { platform: 'aplite' }) });
  PConf.hooks.runRender({ S, env: Object.assign({}, BASALT, { plugins: false }) });
  await answered();
  assert.deepEqual(asked, [], 'a preview\'s plugins; aplite; a Pebble app that reads no plugins');
  delete global.window;
  PConf.hooks.runRender({ S, env: BASALT });
  assert.equal(page.pluginsLoading(), false, 'no line: nothing to wait for');
  assert.equal(editBadge(S).waits, undefined);
  assert.deepEqual([page.cardOf(S, MID).add.off, whyOff(S)],
    [true, 'This version of the Pebble app can\'t list your plugins here']);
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

test('Select by and the places: a list position, an exact item by its name, and back', async (t) => {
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
  assert.equal(model.foot, 'The slot shows this value for Alphabet, wherever it is in your Stocks list.');
  assert.equal(page.placePicked(MID + '/1/iMSFT', S), true);
  assert.deepEqual([valuesIn(S)[0].id, valuesIn(S)[0].name], ['MSFT', 'Microsoft']);
  assert.equal(page.placePicked(MID + '/1/iNOPE', S), false, 'an id the read did not bring picks nothing');
  assert.equal(page.pickByPicked(MID + '/1/list', S), true, 'List position takes the stock\'s place now');
  assert.deepEqual([valuesIn(S)[0].position, valuesIn(S)[0].id], [2, '']);
  assert.equal(page.placePicked(MID + '/1/p17', S), false, 'past MAX_POSITION');
  model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.foot, 'The slot shows this value for whichever stock is 2nd in your Stocks list.');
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

test('an exact item the slot has no room for is greyed out, and picking it changes nothing', (t) => {
  clock(t, NOW);
  const long = '\u20ac'.repeat(60);
  userData(t, { plugins: LISTED, pluginValues: READ, pluginInstances: { [STOCKS + '/finance/stock']:
    [{ id: 'AAPL', name: 'Apple Inc.' }, { id: 'MSFT', name: 'Microsoft' }, { id: long, name: 'Long' }] } });
  const S = onValues([STOCKS + '!finance/stock/price!=AAPL=Apple Inc.']);
  let model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.deepEqual(model.places.map((p) => [p.name, p.off]), [['Apple Inc.', false], ['Microsoft', false], ['Long', true]]);
  assert.ok(/ Some options are unavailable because there isn't enough space left in this slot\. To make space, remove another value\.$/.test(model.foot), model.foot);
  assert.ok(page.screenCard(S, BASALT, {}, { value: MID + '/1' }).indexOf('data-action-arg="' + MID + '/1/i' + long
    + '" disabled>') !== -1, 'its row drawn greyed out');
  const before = S[MID_KEYS.values];
  assert.equal(page.placePicked(MID + '/1/i' + long, S), false);
  assert.equal(S[MID_KEYS.values], before);
  assert.equal(page.placePicked(MID + '/1/iMSFT', S), true, 'another that fits');
  const third = onValues([STOCKS + '!finance/stock/price!3']);
  model = page.screenModel(third, page.valueAt(third, MID + '/1'), NOW);
  assert.deepEqual(model.pickBy, { exact: false, off: true }, 'Exact item would take the one at 3rd: greyed out');
  assert.ok(/enough space left/.test(model.foot));
  assert.equal(page.pickByPicked(MID + '/1/item', third), false);
  assert.equal(page.screenModel(onValues([PRICE]), page.valueAt(onValues([PRICE]), MID + '/1'), NOW).foot
    .indexOf('no room'), -1, 'room enough: no word of it');
});

test('Format and Decimals: each chip the reading written so; a pick the reading does not offer changes nothing', (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED, pluginValues: handed(kept({ number: 6012.28, unit: 'USD', short: '$6012.28' },
    { source: STOCKS + '/finance/stock/price' })) });
  const S = onValues([PRICE]);
  let model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.deepEqual(model.format.chips.map((c) => [c.label, c.on, c.pick]), [['$6012.28', true, ''],
    ['6012.28', false, 'bare'], ['6k', false, 'short']]);
  assert.equal(model.format.hint, 'Show the value with or without the currency. Values of 1,000 or more can show as short numbers, for '
    + 'example 1.2k.');
  assert.deepEqual(model.decimals.chips.map((c) => c.label), ['As sent', '$6012', '$6012.3', '$6012.28']);
  assert.equal(page.formatPicked(MID + '/1/short', S), true);
  model = page.screenModel(S, page.valueAt(S, MID + '/1'), NOW);
  assert.equal(model.decimals.hint, 'The number of decimal places in the short number.');
  assert.deepEqual(model.decimals.chips.map((c) => [c.label, c.on]), [['6k', true], ['6.0k', false], ['6.01k', false]],
    'no As sent in the short form: its digits on the chip that writes the same');
  assert.equal(page.decimalsPicked(MID + '/1/2', S), true);
  assert.deepEqual([valuesIn(S)[0].format, valuesIn(S)[0].decimals], ['short', '2']);
  assert.equal(page.formatPicked(MID + '/1/until', S), false, 'a price has no Time until');
  assert.equal(page.decimalsPicked(MID + '/1/4', S), false);
  assert.deepEqual([valuesIn(S)[0].format, valuesIn(S)[0].decimals], ['short', '2']);
});

test('the calendar\'s events: no Select by, places by their order, and a time\'s formats by name', async (t) => {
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
  assert.equal(model.read.text, '3 events, updated just now');
  assert.deepEqual(model.places.map((p) => [p.name, p.now, p.shown]), [['Next event', 'now Dentist', '1h20\''],
    ['Event after next', 'now Team call', '2h50\''], ['3rd event', 'now Gym', '4h20\'']]);
  assert.deepEqual(model.format.chips.map((c) => [c.label, c.on]).filter((c, i) => i === 0 || i === 5),
    [['Auto', false], ['Time until', true]]);
  assert.equal(model.decimals, null);
  assert.ok(model.foot.indexOf('Events are in time order, so Next event is always the soonest one. Time until shows how '
    + 'long') === 0);
});

test('Add values names the calendar\'s values for what they show, under the event each place takes', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: LISTED });
  const START = Date.UTC(2026, 10, 23, 13, 20);
  phoneLine(t, () => ({ at: NOW, instances: ['Dentist', 'Team call'].map((name, i) => ({ id: null, name,
    values: { name: reading({ short: name }), starts_at: reading({ time: START + i * 90 * MIN }) } })) }));
  const S = openAdd(onValues([]), OWN_CALENDAR);
  page.valuesCard(S, BASALT, {}, slotArgs);
  await answered();
  tap(S, 'fold', 'f0.p2');
  const rows = valueRows(S);
  assert.deepEqual(rows.filter((r) => r.kind === 'place').map((r) => [r.name, r.open]),
    [['Next event', true], ['Event after next', true]]);
  assert.deepEqual(rows.filter((r) => r.kind === 'tick').map((r) => r.name), ['Name', 'Starts', 'Name', 'Starts'],
    'the event is its place\'s, so the values under Event after next are no next event\'s');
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
  assert.equal(model.foot, 'You set up complications in the Pebble app, in Settings \u203a Plugins \u203a Complications. '
    + 'The slot shows whatever Complication 2 is set to there.', 'the complication at its place, by its number');
  assert.deepEqual([page.screenTitle(S, BASALT, args(2)), page.screenKicker(S, BASALT, args(2))], ['Unknown value', '']);
  model = page.screenModel(S, page.valueAt(S, MID + '/2'), NOW);
  assert.equal(model.foot, 'WarnWeather can\'t read this value. To remove it, tap Remove value, or delete it from '
    + 'the slot text.');
  assert.ok(screenHtml(S, MID + '/2').indexOf('<span class="dlg-kick">Plugin value slot</span>') !== -1,
    'the kicker where the screen opened from');
  assert.equal(page.screenTitle(S, BASALT, args(3)), '', 'no third value');
  assert.equal(page.valueAt(S, 'statusTopLeft/1'), null, 'a slot on the settings it kept before has no screens');
});

test('a value the phone did not list: no longer offered where the list came, else why the page has none', async (t) => {
  clock(t, NOW);
  const foot = (S) => page.screenModel(S, page.valueAt(S, MID + '/1'), NOW).foot;
  userData(t, { plugins: LISTED });
  assert.equal(foot(onValues(['aaaaaaaa-0000-4000-8000-0000000000f1!garden/pond/level!1'])),
    'The plugin no longer offers this value. Until it does again, the slot shows <b>--</b>.');
  userData(t, {});
  assert.equal(foot(onValues([PRICE])), 'This version of the Pebble app can\'t list your plugins here. To add values, update '
    + 'the Pebble app to version 2.0.0 or later.', 'no line to ask over');
  userData(t, {});
  phoneLine(t, () => ({ error: 'NO_ANSWER' }));
  const S = onValues([PRICE]);
  PConf.hooks.runRender({ S, env: BASALT });
  await answered();
  assert.equal(foot(S), 'WarnWeather couldn\'t load your plugins. To try again, close the settings and open them again.', 'no answer');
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
  assert.equal(foot, 'The slot shows this value for &lt;b&gt;Evil&lt;/b&gt;, wherever it is in your '
    + '&lt;i&gt;Stocks&lt;/i&gt; list.');
});

// --- Add values (presetsModel, valuesModel; the canvas's AltAddValues) ---------------------------

/** MID's Add values: its sheet id, which a pick in its plugin list opens. */
const ADD_SHEET = page.ADD + ':' + MID;
/** Each plugin's option opens Add values over the slot's dialog. */
const OPENS_ADD = { sheet: ADD_SHEET };
const IN_GROUP = (end) => Object.assign({ groupChild: true, groupEnd: end }, OPENS_ADD);
/** Stocks as the phone lists it: each stock's ticker, name, price and changes, by its place in the user's list. */
const TICKERS = [{ uuid: STOCKS, name: 'Stocks', items: [{ category: 'finance', item: 'stock', multiple: true,
  properties: ['ticker', 'name', 'price', 'day_change', 'day_change_percent'] }] }];
/** The page's read of them (plugin-value-page-read.js answerOf). */
const TICKERS_READ = { at: NOW, instances: QUOTES.map(([id, name, price, change]) => ({ id, name,
  values: { ticker: reading({ short: id }), name: reading({ short: name }), price: reading({ short: price }),
    day_change_percent: reading({ short: change }) } })) };
const NAME_VALUE = STOCKS + '!finance/stock/name!1';
const TICKER = STOCKS + '!finance/stock/ticker!1';
/** The stocks' names, as the last read of Stocks brought them (userData.pluginInstances). */
const TICKERS_NAMED = { [STOCKS + '/finance/stock']: QUOTES.map(([id, name]) => ({ id, name })) };

/** A document the text cards' fields listen to, as the page's onReady wires them (wireFields). */
const fieldsDoc = (() => {
  const listeners = {};
  require('../../../src/pkjs/page/status-bars/value-cards.js').wireFields({
    addEventListener: (type, fn) => { listeners[type] = fn; }, getSelection: () => null }, () => {});
  return listeners;
})();

/**
 * Press a slot's Add value, its field's caret where the value added last left it, or at `at`.
 * @param {string} slotKey The slot. @param {number} [at] The count of its text's characters before the caret.
 * @returns {void}
 */
function pressAdd(slotKey, at) {
  const add = { getAttribute: (k) => (k === 'data-vadd' ? slotKey : null) };
  if (at !== undefined) { require('../../../src/pkjs/page/status-bars/value-cards.js').placeCaret(slotKey, at); }
  fieldsDoc.click({ type: 'click', target: { closest: (sel) => (sel === '[data-vadd]' ? add : null) } });
}

/**
 * Open MID's Add values for a plugin, as a pick in its plugin list does: the plugin kept, then the
 * row's change (the engine's setValue).
 * @param {Object} S Settings (onValues). @param {string} plugin The plugin picked.
 * @param {string} [oldV] The plugin before: '' from the text card's Add value.
 * @returns {Object} The settings.
 */
function openAdd(S, plugin, oldV = '') {
  S[ADD_PLUGIN] = plugin;
  PConf.onChange.get(rowOf(ADD_PLUGIN).onChange)(S, oldV, plugin, BASALT, ADD_PLUGIN, rowOf(ADD_PLUGIN).onChangeArgs);
  return S;
}

/**
 * A tap in MID's Add values, as the engine runs its action.
 * @param {Object} S Settings. @param {string} act Its action's name in page.ADD_ACTS. @param {string} pick What it picks.
 * @returns {*} The action's answer.
 */
const tap = (S, act, pick) => PConf.actions[page.ADD_ACTS[act]](MID + '/' + pick, S, BASALT);
/** @param {Object} S Settings. @returns {Array<Object>} MID's Add values' presets' rows. */
const presetRows = (S) => page.presetsModel(S, MID, NOW).rows;
/** @param {Object} S Settings. @returns {Array<Object>} MID's Add values' values' rows. */
const valueRows = (S) => page.valuesModel(S, MID, NOW).model.rows;

/**
 * Add values' rows as lines: a box by its name, ✓ where it is ticked, what it shows after '=', its
 * note in brackets and 'off' where it is greyed out, indented under its place; a place's head (#)
 * or fold (▾ open, ▸ shut) with the entry there now; an item's name in capitals; Select by; the read.
 * @param {Array<Object>} rows value-cards.js TicksModel rows.
 * @returns {string[]}
 */
function linesOf(rows) {
  return rows.map((r) => {
    if (r.kind === 'tick') {
      return (r.under ? '  ' : '') + r.name + (r.on ? ' ✓' : '') + (r.shown ? ' = ' + r.shown : '')
        + (r.note ? ' (' + r.note + ')' : '') + (r.off ? ' off' : '');
    }
    if (r.kind === 'head' || r.kind === 'place') {
      return (r.kind === 'head' ? '# ' : r.open ? '▾ ' : '▸ ') + r.name + (r.now ? ' · ' + r.now : '');
    }
    if (r.kind === 'title') { return r.text.toUpperCase(); }
    if (r.kind === 'read') { return '[' + r.text + ']'; }
    return 'Select by ' + (r.exact ? 'Exact item' : 'List position') + (r.off ? ' (Exact item off)' : '');
  });
}

/**
 * MID's Add values as the engine draws it open over the slot's dialog.
 * @param {Object} S Settings.
 * @param {Object} [moreOpen] The page's folds, kept from one draw to the next (a fresh map if none).
 * @returns {string} The dialog's HTML.
 */
function addHtml(S, moreOpen) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: ADD_SHEET, selectQuery: '', collapsed: {}, editKicker: 'Plugin value', editNested: true,
    evalCtx: Object.assign({}, S, { env: BASALT }), moreOpen });
}

/** An app's option in Add value's list, which leads to its slot of its own in place of the slot's dialog. */
const OWN_SLOT = (line, sheet, end) => ({ groupChild: true, groupEnd: end, desc: line, sheet: sheet,
  replace: catalog.editSheet('pluginValue', MID) });

test('Add value lists the complications, then the other plugins, then the apps with slots of their own', (t) => {
  userData(t, { plugins: ALL_LISTED });
  assert.deepEqual(page.addPlugins(onValues([PRICE]), BASALT, slotArgs), [
    ['Complications', PREFERENCES, Object.assign({ desc: 'The ones you set in the Pebble app' }, OPENS_ADD)],
    ['Plugins', '__hdr_plugins', { disabled: true, groupHeader: true }],
    ['Calendar', OWN_CALENDAR, Object.assign({ desc: 'The events in your phone\'s calendar' }, IN_GROUP(false))],
    ['music', MUSIC, IN_GROUP(false)],
    ['Phone', PHONE, IN_GROUP(false)],
    ['Stocks', STOCKS, Object.assign({ desc: 'Already in this slot' }, IN_GROUP(true))],
    ['With slots of their own', '__hdr_own', { disabled: true, groupHeader: true }],
    ['Muninn', 'slot:' + MUNINN, OWN_SLOT('Watch battery slot', 'threshBatteryPct', true)]],
  'by name, in any case; a plugin\'s pick opens Add values, an app\'s its slot\'s dialog; no Quick setup; the '
    + 'Calendar a plugin, with no slot of its own');
  userData(t, { plugins: WITH_WIFI.slice(0, 1).concat([{ uuid: STOCKS, name: 'Stocks', items: [{ category: 'finance',
    item: 'stock', multiple: true, properties: ['ticker'] }] }]) });
  assert.deepEqual(page.addPlugins(onValues([]), BASALT, slotArgs).map((o) => o[0]), ['Plugins', 'Phone', 'Stocks'],
    'a group with none is left out; the Phone stays a plugin where the phone doesn\'t report its charge');
});

test('the apps with slots of their own: each names its slot, and its countdown where the watch shows those', (t) => {
  const NETATMO = 'e85a04a2-6c15-4486-8ae3-2808fb447e3a';
  const HUE = '6f9c1a44-3d1e-4b8a-9c2f-0d5e7a1b3c40';
  const GOOGLE_HOME = 'd93ea4f2-6bb2-4f51-a766-29dbe481c170';
  const TIDE = 'a3b7c9d1-4e5f-6a8b-9c0d-1e2f3a4b5c6d';
  const REAL_STOCKS = '2c4b7f10-9a3d-4e6b-8f21-5d0c7e9a1b34';
  const BUILT_IN = (n) => '00000000-0000-0000-0001-00000000000' + n;
  const plugin = (uuid, name, category, item, properties) => ({ uuid, name, items: [{ category, item,
    multiple: false, properties }] });
  userData(t, { plugins: [plugin(NETATMO, 'Netatmo Weather', 'weather', 'netatmo', ['co2']),
    plugin(HUE, 'Hue', 'home', 'light', ['on']), plugin(GOOGLE_HOME, 'Google Home', 'home', 'device', ['on']),
    plugin(TIDE, 'Tide', 'tide', 'spot', ['state']), plugin(REAL_STOCKS, 'Stocks', 'finance', 'stock', ['price']),
    plugin(BUILT_IN(1), 'Phone', 'phone', 'phone_state', ['battery_level', 'cell']),
    plugin(BUILT_IN(4), 'Calendar', 'calendar', 'event', ['name']),
    plugin(BUILT_IN(3), 'Music', 'music', 'now_playing', ['title'])] });
  const EMERY = Object.assign(platform.computeEnv({ platform: 'emery' }), { plugins: true, phoneBattery: true });
  const listed = (env) => page.addPlugins(onValues([]), env, slotArgs).filter((o) => !o[2].groupHeader)
    .map((o) => [o[0], o[2].desc || '', o[2].sheet]);
  assert.deepEqual(listed(EMERY), [
    ['Calendar', 'The events in your phone\'s calendar', ADD_SHEET],
    ['Music', 'What\'s playing on your phone', ADD_SHEET],
    ['Google Home', 'Smart home slot', catalog.editSheet('smartHome', MID)],
    ['Hue', 'Smart home slot', catalog.editSheet('smartHome', MID)],
    ['Netatmo Weather', 'Weather station slot', catalog.editSheet('station', MID)],
    ['Phone', 'Phone battery slot', catalog.editSheet('phoneBattery', MID)],
    ['Stocks', 'Stock slot', catalog.editSheet('stock', MID)],
    ['Tide', 'Tide slot, and a countdown', catalog.editSheet('tide', MID)]],
  'the Pebble app\'s Music and Calendar say what they offer, as plugins; the Phone leads to its slot where the '
    + 'phone reports its charge');
  assert.deepEqual(listed(BASALT).filter((o) => o[0] === 'Tide' || o[0] === 'Phone').map((o) => o.slice(0, 2)),
    [['Phone', ''], ['Tide', 'Tide slot']], 'no countdowns on the watch, and no Phone battery: the Phone a plugin');
});

test('an app picked in Add value\'s list turns the slot into its own, and the Plugin row holds no plugin', (t) => {
  require('../../../src/pkjs/page/status-bars/reset-status-defaults.js');
  userData(t, { plugins: ALL_LISTED });
  const S = onValues([PRICE], '{1}', { statusTopLeft: 'battery', statusTopRight: 'temp' });
  openAdd(S, 'slot:' + MUNINN);
  assert.deepEqual([S[MID], S.statusTopLeft, S[ADD_PLUGIN]], ['battery', 'empty', ''],
    'the Watch battery moves to it, as the slot\'s own list moves it');
  assert.equal(pluginSlots.slotOf(S, MID).values.length, 1, 'its values are left for × to put back');
  const calendar = openAdd(onValues([PRICE]), OWN_CALENDAR);
  assert.deepEqual([calendar[MID], calendar[ADD_PLUGIN]], ['pluginValue', OWN_CALENDAR],
    'the Calendar, which has no slot of its own: Add values, as for any plugin');
  const kept = openAdd(onValues([PRICE]), 'slot:' + PHONE);
  assert.deepEqual([kept[MID], kept[ADD_PLUGIN]], ['pluginValue', ''], 'one whose slot this slot can\'t show: nothing');
  const plain = openAdd(onValues([PRICE]), STOCKS);
  assert.deepEqual([plain[MID], plain[ADD_PLUGIN]], ['pluginValue', STOCKS], 'a plugin\'s pick opens Add values, as before');
});

test('the plugin list rises over the slot\'s dialog with its lead and search, nothing ticked, a pick naming Add values', (t) => {
  clock(t, NOW);
  userData(t, { plugins: ALL_LISTED });
  const S = onValues([PRICE]);
  const html = PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null,
    openSelect: null, openEdit: catalog.editSheet('pluginValue', MID), openPick: ADD_PLUGIN, selectQuery: '',
    collapsed: {}, evalCtx: Object.assign({}, S, { env: BASALT }) });
  inOrder(html, ['aria-labelledby="psheet-ttl-' + ADD_PLUGIN + '"', '>Plugin</span>',
    '<div class="ssel-lead">Select a plugin, then its values. The apps WarnWeather supports have slots of their own, '
      + 'listed last: select one to use its slot here instead.</div>',
    'data-select-search="' + ADD_PLUGIN + '"', 'data-ssel-list="' + ADD_PLUGIN + '"',
    'data-select-pick="' + PREFERENCES + '" data-k="' + ADD_PLUGIN + '" data-select-sheet="' + ADD_SHEET + '"',
    '<span>Plugins</span>', '>Calendar<', '>Stocks<', '<span>With slots of their own</span>',
    'data-select-pick="slot:' + MUNINN + '" data-k="' + ADD_PLUGIN + '" data-select-sheet="threshBatteryPct" '
      + 'data-select-replace="' + catalog.editSheet('pluginValue', MID) + '"', '>Muninn<', 'Watch battery slot']);
  assert.equal(html.indexOf('ssel-opt on'), -1, 'nothing ticked');
  assert.equal(S[ADD_PLUGIN], '', 'and nothing picked by the drawing');
});

test('Add values: the presets at each place in the plugin\'s list, the slot\'s ticked, each showing the page\'s read', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS });
  const asked = phoneLine(t, () => TICKERS_READ);
  const S = openAdd(onValues([PRICE]), STOCKS);
  page.presetsCard(S, BASALT, {}, slotArgs);
  page.valuesCard(S, BASALT, {}, slotArgs);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: STOCKS, category: 'finance', item: 'stock' }], 'read once');
  assert.deepEqual(linesOf(presetRows(S)), [
    '# 1st · Apple Inc.',
    '  Ticker and today\'s change = AAPL +1.2%', '  Ticker and share price = AAPL $190',
    '  Share price ✓ = $190 (Already in this slot)', '  Today\'s change in % = +1.2%',
    '# 2nd · Microsoft',
    '  Ticker and today\'s change = MSFT -2.9%', '  Ticker and share price = MSFT $402', '  Share price = $402',
    '  Today\'s change in % = -2.9%',
    '# 3rd · Alphabet',
    '  Ticker and today\'s change = GOOGL +0.4%', '  Ticker and share price = GOOGL $171', '  Share price = $171',
    '  Today\'s change in % = +0.4%']);
  assert.equal(page.presetsModel(S, MID, NOW).foot, 'Presets follow the order of your Stocks list, so the presets under '
    + '1st always show whichever stock is first. To insert a preset at the cursor, select it and tap Done. Presets that are already in '
    + 'the slot text are selected. To remove one, deselect it and tap Done.');
  inOrder(page.presetsCard(S, BASALT, {}, slotArgs), ['<div class="vplace"><span class="vpl">1st</span>',
    'class="vtick on in" role="checkbox" aria-checked="true" data-action="pluginValueAddTick" data-action-arg="'
      + MID + '/P0.2.p1"']);
});

test('Add values while the phone reads the plugin: the read line with a spinner first, the foot says how long', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS });
  phoneLine(t, () => TICKERS_READ);
  const S = openAdd(onValues([PRICE]), STOCKS);
  page.presetsCard(S, BASALT, {}, slotArgs);
  const model = page.presetsModel(S, MID, NOW);
  assert.deepEqual(linesOf(model.rows).slice(0, 3), ['[Reading values from Stocks\u2026]', '# 1st',
    '  Ticker and today\'s change = \u2026']);
  assert.equal(model.rows[0].wait, true);
  assert.equal(model.foot, 'Reading values from Stocks usually takes a few seconds. If your phone asks for permission '
    + 'to read Stocks, answer the prompt.');
  inOrder(page.presetsCard(S, BASALT, {}, slotArgs), ['<div class="row vread nbl"><span class="hint"><span class="spin" '
    + 'aria-hidden="true"></span>Reading values from Stocks\u2026</span></div>', '<div class="vplace">']);
  await answered();
  assert.equal(linesOf(presetRows(S))[0], '# 1st \u00b7 Apple Inc.', 'the read line goes once the read is in');
  assert.equal(page.presetsModel(S, MID, NOW).foot.indexOf('Presets follow the order'), 0);
});

test('a tick refused where the slot\'s values would cost the settings more than they may; Done drops names first', (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS, pluginInstances: TICKERS_NAMED });
  const exact = (n) => STOCKS + '!finance/stock/price!=' + '\u20ac'.repeat(10) + n + '=x';
  const heavy = openAdd(onValues([exact(1), exact(2), exact(3)], '{1}{2}{3}'), STOCKS);
  const lines = linesOf(presetRows(heavy));
  assert.equal(lines.slice(lines.indexOf('# 2nd \u00b7 Microsoft')).find((l) => l.indexOf('  Share price') === 0),
    '  Share price (There isn\'t enough space left in this slot. To make space, remove a value.) off');
  assert.equal(tap(heavy, 'tick', 'P0.2.p2'), false);
  const n = (k) => 'n'.repeat(pluginSlots.NAME_MAX - 1) + k;
  const named = (k) => STOCKS + '!finance/stock/price!=s' + k + '=' + n(k) + '!!!' + n(k) + '/' + n(k);
  const S = openAdd(onValues([named(1), named(2), named(3)], '{1}{2}{3}'), STOCKS);
  assert.equal(tap(S, 'tick', 'P0.2.p2'), true, 'room for it once the names the page keeps go');
  page.addDone(MID, S);
  assert.deepEqual(valuesIn(S).map((v) => [v.id, Boolean(v.pluginName)]), [['s1', true], ['s2', true], ['s3', false],
    ['', false]], 'the last values\' names went');
  assert.ok(pluginSlots.costOf(valuesIn(S)) <= pluginSlots.VALUES_COST);
});

test('a tick refused: past four values, or past the room in the slot text; one the slot holds counts once', (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS, pluginInstances: TICKERS_NAMED });
  const three = openAdd(onValues([TICKER, PRICE, CHANGE], '{1}{2}{3}'), STOCKS);
  /** @returns {string} The line of a preset at a place. */
  const line = (S, place, name) => {
    const lines = linesOf(presetRows(S));
    return lines.slice(lines.findIndex((l) => l.indexOf('# ' + place) === 0)).filter((l) => l.indexOf('  ' + name) === 0)[0];
  };
  assert.equal(line(three, '1st', 'Ticker and share price'), '  Ticker and share price ✓ (Already in this slot)');
  assert.equal(line(three, '2nd', 'Ticker and share price'), '  Ticker and share price (A slot can show up to 4 values. To add another, remove one.) off');
  assert.equal(line(three, '2nd', 'Share price'), '  Share price', 'one more is the fourth');
  assert.equal(tap(three, 'tick', 'P0.1.p2'), false, 'two more would be five');
  assert.equal(tap(three, 'tick', 'P0.2.p2'), true);
  assert.deepEqual(linesOf(presetRows(three)).filter((l) => /^ /.test(l) && !/ ✓/.test(l) && !/ off$/.test(l)), [],
    'every preset not ticked now greyed out');
  const words = openAdd(onValues([PRICE], 'x'.repeat(43) + '{1}'), STOCKS);
  assert.equal(line(words, '1st', 'Today\'s change in %'),
    '  Today\'s change in % (The slot text has no room for another value. To add one, shorten the text.) off');
  assert.equal(line(words, '1st', 'Ticker and share price'), '  Ticker and share price (The slot text has no room for '
    + 'another value. To add one, shorten the text.) off', 'a pair whose share price the slot holds: its ticker alone has no room');
  assert.equal(tap(words, 'tick', 'P0.3.p1'), false);
  assert.equal(tap(words, 'tick', 'P0.2.p1'), true, 'unticking always goes');
  assert.equal(line(words, '1st', 'Today\'s change in %'), '  Today\'s change in %', 'its room made by the one unticked');
  assert.equal(tap(words, 'tick', 'P0.3.p1'), true);
});

test('Done takes out the ones unticked, then puts the new ones in at the caret, each after the last', (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS, pluginInstances: TICKERS_NAMED });
  const S = onValues([PRICE, CHANGE], 'AAPL {1} and {2}');
  pressAdd(MID, 12);
  openAdd(S, STOCKS);
  assert.equal(tap(S, 'tick', 'P0.2.p1'), true, 'the share price at 1st unticked');
  assert.equal(tap(S, 'tick', 'P0.1.p2'), true, 'the 2nd\'s ticker and share price ticked');
  assert.equal(tap(S, 'tick', 'P0.1.p2'), true, 'and unticked, both');
  assert.equal(linesOf(presetRows(S)).filter((l) => / ✓/.test(l)).length, 1, 'only the change at 1st');
  tap(S, 'tick', 'P0.1.p2');
  assert.equal(S[MID_KEYS.text], 'AAPL {1} and {2}', 'nothing in the slot before Done');
  page.addDone(MID, S);
  assert.equal(S[MID_KEYS.text], 'AAPL and {2} {3} {1}', 'the caret after "and" kept its place');
  assert.deepEqual(valuesIn(S).map((v) => [v.path, v.position, v.decimals]), [
    ['finance/stock/day_change_percent', 1, ''], ['finance/stock/ticker', 2, ''], ['finance/stock/price', 2, '0']],
  'each value with the digits its preset shows');
  assert.equal(S[ADD_PLUGIN], '', 'Add values lets go of its plugin');
  assert.deepEqual(presetRows(S), [], 'and of its ticks');
  pressAdd(MID);
  openAdd(S, STOCKS);
  tap(S, 'tick', 'P0.3.p3');
  page.addDone(MID, S);
  assert.equal(S[MID_KEYS.text], 'AAPL and {2} {3} {4} {1}', 'the next after the last added');
  const untouched = openAdd(onValues([PRICE], 'A {1}'), STOCKS);
  page.addDone(MID, untouched);
  assert.deepEqual([untouched[MID_KEYS.text], untouched[MID_KEYS.values]], ['A {1}', PRICE], 'no tick: no change');
});

test('Add values\' values: Select by, the read, each place a fold over its values, a new one with its Format', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS });
  const asked = phoneLine(t, () => TICKERS_READ);
  const S = openAdd(onValues([PRICE]), STOCKS);
  page.valuesCard(S, BASALT, {}, slotArgs);
  await answered();
  assert.deepEqual(linesOf(valueRows(S)), ['Select by List position', '[3 stocks, updated just now]',
    '▾ 1st · Apple Inc.', '  Ticker = AAPL', '  Name = Apple Inc.', '  Share price ✓ = $189.84 (Already in this slot)',
    '  Today\'s change = --', '  Today\'s change in % = +1.23%', '▸ 2nd · Microsoft', '▸ 3rd · Alphabet']);
  assert.equal(page.valuesCard(S, BASALT, {}, slotArgs).rows, 4, 'More options counts Select by and the places');
  assert.equal(tap(S, 'fold', 'f0.p2'), true);
  assert.equal(tap(S, 'fold', 'f0.p1'), true);
  assert.deepEqual(linesOf(valueRows(S)).filter((l) => /^[▾▸]/.test(l)), ['▸ 1st · Apple Inc.', '▾ 2nd · Microsoft',
    '▸ 3rd · Alphabet'], 'each fold as the user left it');
  assert.equal(tap(S, 'tick', 'v0.2.p2'), true);
  const row = valueRows(S).filter((r) => r.pick === 'v0.2.p2')[0];
  assert.deepEqual([row.on, row.format.chips[0], row.decimals.chips[0].label],
    [true, { label: '$402.10', on: true, pick: '' }, 'As sent'], 'a value ticked to add carries its Format and Decimals');
  assert.equal(valueRows(S).filter((r) => r.pick === 'v0.0.p2')[0].format, null, 'one not ticked carries none');
  assert.equal(tap(S, 'format', 'v0.2.p2/bare'), true);
  assert.equal(tap(S, 'format', 'v0.2.p2/until'), false, 'a format its reading does not offer');
  assert.equal(tap(S, 'decimals', 'v0.2.p2/0'), true);
  assert.equal(tap(S, 'decimals', 'v0.0.p2/0'), false, 'a value not ticked to add');
  assert.equal(tap(S, 'read', 'r0'), true);
  await answered();
  assert.equal(asked.length, 2, 'Refresh reads the item anew');
  page.addDone(MID, S);
  assert.deepEqual(valuesIn(S).map((v) => [v.path, v.position, v.format, v.decimals]),
    [['finance/stock/price', 1, '', ''], ['finance/stock/price', 2, 'bare', '0']]);
});

test('Select by Exact item lists each stock by its name, the names left out; a value ticked there picks that stock', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS });
  const S = openAdd(onValues([PRICE]), STOCKS);
  assert.equal(linesOf(valueRows(S))[0], 'Select by List position (Exact item off)', 'no read, no names: off');
  assert.equal(tap(S, 'pickBy', 'item'), false);
  phoneLine(t, () => TICKERS_READ);
  page.valuesCard(S, BASALT, {}, slotArgs);
  await answered();
  assert.equal(tap(S, 'pickBy', 'item'), true);
  assert.deepEqual(linesOf(valueRows(S)), ['Select by Exact item', '[3 stocks, updated just now]',
    '▾ Apple Inc.', '  Ticker = AAPL', '  Share price = $189.84', '  Today\'s change = --',
    '  Today\'s change in % = +1.23%', '▸ Microsoft', '▸ Alphabet', '▾ 1st · Apple Inc.', '  Ticker = AAPL',
    '  Name = Apple Inc.', '  Share price ✓ = $189.84 (Already in this slot)', '  Today\'s change = --',
    '  Today\'s change in % = +1.23%'], 'the list position the slot holds a value at, after the stocks');
  assert.equal(tap(S, 'tick', 'v0.2.iMSFT'), true);
  assert.equal(tap(S, 'pickBy', 'list'), true);
  page.addDone(MID, S);
  assert.deepEqual(valuesIn(S).map((v) => [v.path, v.position, v.id, v.name]),
    [['finance/stock/price', 1, '', ''], ['finance/stock/price', 0, 'MSFT', 'Microsoft']]);
  openAdd(S, STOCKS);
  assert.equal(linesOf(valueRows(S))[0], 'Select by Exact item', 'a slot that holds an exact item opens on Exact item');
});

test('a value ticked at the other Select by\'s place stays listed, so Done adds only what the dialog shows', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS });
  phoneLine(t, () => TICKERS_READ);
  const S = openAdd(onValues([]), STOCKS);
  page.valuesCard(S, BASALT, {}, slotArgs);
  await answered();
  assert.equal(tap(S, 'tick', 'v0.2.p1'), true, 'the 1st\'s share price ticked to add');
  assert.equal(tap(S, 'pickBy', 'item'), true);
  let lines = linesOf(valueRows(S));
  assert.deepEqual(lines.slice(0, 3), ['Select by Exact item', '[3 stocks, updated just now]', '▾ Apple Inc.'],
    'the first stock open, as no stock is ticked');
  assert.deepEqual(lines.slice(lines.indexOf('▸ Alphabet') + 1, lines.indexOf('▸ Alphabet') + 5),
    ['▾ 1st · Apple Inc.', '  Ticker = AAPL', '  Name = Apple Inc.', '  Share price ✓ = $189.84'],
    'the list position ticked, open after the stocks');
  assert.equal(tap(S, 'fold', 'f0.p1'), true, 'it folds as the others do');
  assert.equal(linesOf(valueRows(S)).indexOf('▸ 1st · Apple Inc.') !== -1, true);
  assert.equal(tap(S, 'tick', 'v0.2.p1'), true, 'and is unticked there');
  assert.equal(linesOf(valueRows(S)).indexOf('▸ 1st · Apple Inc.'), -1, 'gone once nothing is held or ticked there');
  assert.equal(tap(S, 'tick', 'v0.2.iMSFT'), true);
  assert.equal(tap(S, 'pickBy', 'list'), true);
  lines = linesOf(valueRows(S));
  assert.deepEqual(lines.slice(lines.indexOf('▸ 3rd · Alphabet') + 1, lines.indexOf('▸ 3rd · Alphabet') + 4),
    ['▾ Microsoft', '  Ticker = MSFT', '  Share price ✓ = $402.10'], 'an exact item ticked, under List position too');
  page.addDone(MID, S);
  assert.deepEqual(valuesIn(S).map((v) => [v.path, v.position, v.id]), [['finance/stock/price', 0, 'MSFT']],
    'only Microsoft\'s, the 1st\'s unticked');
});

test('Add values lists the complications by their places, each by what it shows, one it may not read greyed out', (t) => {
  clock(t, NOW);
  userData(t, { plugins: withPrefs(COMPLICATIONS) });
  const S = openAdd(onValues([], ''), PREFERENCES);
  assert.deepEqual(linesOf(valueRows(S)), ['1 · Temperature (weather)', '2 · Battery level (phone)',
    '3 · Starts (calendar) (Requires the Calendar permission, which WarnWeather doesn\'t request) off',
    '4 · Days left (muninn)', '5 · Ringing (phone) (WarnWeather can\'t read this complication) off']);
  assert.deepEqual(presetRows(S), [], 'no presets');
  assert.equal(tap(S, 'tick', 'c2'), false, 'one it may not read');
  assert.equal(tap(S, 'tick', 'c0'), true);
  page.addDone(MID, S);
  assert.deepEqual([S[MID_KEYS.values], S[MID_KEYS.text]], ['c0', '{1}'], 'a complication by its place alone');
  assert.equal(page.chipOf(valuesIn(S)[0]).name, 'Complication 1: Temperature');
  const notes = (list) => {
    global.INJECTED_USERDATA.plugins = withPrefs(list);
    return valueRows(openAdd(onValues([], ''), PREFERENCES)).map((r) => r.name + (r.note ? ': ' + r.note : ''));
  };
  assert.deepEqual(notes([{ position: 1, property: 'battery_level', category: 'phone' }]), ['2 · Battery level (phone)'],
    'an empty place is not listed: the others keep their numbers');
  assert.deepEqual(notes([{ position: 0, property: 'hourly_UV_index', category: 'smartHome' }]),
    ['1 · Hourly UV index (smart home)'], 'names made readable');
  assert.deepEqual(notes([{ position: 0, property: 'state', category: 'lights', why: 'ReadWatchSettings' }]),
    ['1 · State (lights): Requires the Read watch settings permission, which WarnWeather doesn\'t request']);
  assert.deepEqual(notes([{ position: 0, property: 'state', category: 'lights', why: pluginReads.ANOTHER_APPS }]),
    ['1 · State (lights): Requires a permission from another app'], 'one another app\'s plugin defines');
  assert.deepEqual(notes([{ position: 0, property: 'level', category: 'tides', why: 'Internet' }]),
    ['1 · Level (tides): Requires internet access that WarnWeather doesn\'t have'], 'Internet, for its own sites only');
  assert.deepEqual(notes([{ position: 0, property: 'hourly_temperature', category: 'weather', why: UNPRINTABLE }]),
    ['1 · Hourly temperature (weather): WarnWeather can\'t show this type of value'], 'a series of hours');
  [[], null, undefined, 'x'].forEach((list) => assert.deepEqual(notes(list), [], String(list)));
});

test('Add values names a value WarnWeather knows by its name for it, and a plugin\'s several items by theirs', (t) => {
  clock(t, NOW);
  const WEATHER = 'aaaaaaaa-0000-4000-8000-0000000000c1';
  const GARDEN = 'aaaaaaaa-0000-4000-8000-0000000000c2';
  userData(t, { plugins: [{ uuid: WEATHER, name: 'Weather', items: [{ category: 'weather', item: 'location',
    multiple: true, properties: ['precipitation', 'high', 'temperature'] }] }, { uuid: GARDEN, name: 'Garden', items: [
    { category: 'garden', item: 'bed', multiple: false, properties: ['precipitation'] },
    { category: 'garden', item: 'pond', multiple: false, properties: ['level'] }] }] });
  assert.deepEqual(linesOf(valueRows(openAdd(onValues([]), WEATHER))), ['Select by List position (Exact item off)',
    '▾ 1st', '  Chance of precipitation', '  Today\'s high', '  Temperature'], 'one it does not know by its property\'s');
  assert.deepEqual(linesOf(valueRows(openAdd(onValues([]), GARDEN))), ['BED', 'Precipitation', 'POND', 'Level'],
    'the same property of another source: not the value WarnWeather knows');
  assert.equal(page.valuesModel(openAdd(onValues([]), GARDEN), MID, NOW).count, 2, 'More options counts the values');
});

test('presets of an item of one entry are flat, of one in time order at its first place, under the item\'s name', (t) => {
  clock(t, NOW);
  const WEATHER = 'aaaaaaaa-0000-4000-8000-0000000000c1';
  userData(t, { plugins: ALL_LISTED.concat([{ uuid: WEATHER, name: 'Weather', items: [{ category: 'weather',
    item: 'location', multiple: false, properties: ['temperature', 'humidity', 'high'] }, { category: 'home',
    item: 'light', multiple: false, properties: ['on'], onOff: 1 }] }]) });
  assert.deepEqual(linesOf(presetRows(openAdd(onValues([]), WEATHER))), ['LOCATION', 'Today\'s high', 'Humidity',
    'LIGHT', 'Light on'], 'in the order WarnWeather lists them, each item under its name');
  assert.deepEqual(linesOf(presetRows(openAdd(onValues([]), OWN_CALENDAR))), ['Next event and its start', 'Next event',
    'Next event\'s start'], 'the next event: no places');
  const music = openAdd(onValues([]), MUSIC);
  assert.deepEqual([presetRows(music), page.addQuick(music, BASALT, slotArgs)], [[], false], 'a plugin with none');
  assert.equal(page.addQuick(openAdd(onValues([]), OWN_CALENDAR), BASALT, slotArgs), true);
});

test('Add values over the slot\'s dialog: its kicker and title, the Plugin row, then Values with More options', (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS.concat([ALL_LISTED[ALL_LISTED.length - 1]]), pluginInstances: TICKERS_NAMED });
  let html = addHtml(openAdd(onValues([PRICE]), STOCKS));
  inOrder(html, ['<span class="dlg-kick">Plugin value slot</span>', '>Add values<', 'data-dlg-done>Done<', '>Plugin<',
    'Select a plugin to see its values.', '>Stocks<', '<span class="ttl">Values</span>', '<span class="vpl">1st</span>',
    'Share price', 'More options', '4 more']);
  assert.equal(html.indexOf('Select by'), -1, 'the values wait under More options');
  html = addHtml(openAdd(onValues([NAME_VALUE]), STOCKS));
  inOrder(html, ['<span class="ttl">Values</span>', 'Share price', 'Select by', 'Name', 'Fewer options'],
    'a value of the slot no preset shows opens them by itself');
  html = addHtml(openAdd(onValues([]), MUSIC));
  inOrder(html, ['<span class="ttl">Values</span>', '>Title<', 'Select the values to show. For some values, you can also select a format.']);
  assert.equal(html.indexOf('More options'), -1, 'a plugin with no presets lists its values right away');
  assert.equal(html.indexOf('Quick setup lists'), -1);
});

test('Add values\' More options are judged anew for each plugin the Plugin row picks', (t) => {
  clock(t, NOW);
  const WEATHER = 'aaaaaaaa-0000-4000-8000-0000000000c1';
  userData(t, { plugins: TICKERS.concat([{ uuid: WEATHER, name: 'Weather', items: [{ category: 'weather',
    item: 'location', multiple: false, properties: ['high', 'temperature'] }] }]), pluginInstances: TICKERS_NAMED });
  const moreOpen = {};
  const S = openAdd(onValues([NAME_VALUE]), WEATHER);
  assert.match(addHtml(S, moreOpen), /aria-expanded="false"><span class="more-lbl">More options/,
    'the slot holds nothing of the weather plugin\'s that its presets don\'t show');
  openAdd(S, STOCKS, WEATHER);
  inOrder(addHtml(S, moreOpen), ['<span class="ttl">Values</span>', 'Select by', 'Name', 'Fewer options'],
    'Stocks: a value of the slot no preset shows opens them');
});

test('the same plugin picked again in Add values keeps its ticks, another starts anew; a save stores none of it', (t) => {
  clock(t, NOW);
  userData(t, { plugins: ALL_LISTED });
  const S = openAdd(onValues([PRICE]), STOCKS);
  tap(S, 'tick', 'P0.1.p1');
  openAdd(S, STOCKS, STOCKS);
  assert.equal(linesOf(presetRows(S)).filter((l) => / ✓/.test(l)).length, 2, 'the same plugin: its ticks kept');
  const blob = PConf.engine.serialize(schema, S, BASALT);
  assert.equal(Object.keys(blob).filter((key) => /PluginValueAdd/.test(key)).length, 0, 'Add values is the page\'s');
  openAdd(S, PHONE, STOCKS);
  openAdd(S, STOCKS, PHONE);
  assert.equal(linesOf(presetRows(S)).filter((l) => / ✓/.test(l)).length, 1, 'another plugin in between: anew');
  tap(S, 'tick', 'P0.1.p1');
  S[ADD_PLUGIN] = '';
  assert.deepEqual(presetRows(S), [], 'Add values put back (×): no ticks');
  openAdd(S, STOCKS);
  assert.equal(linesOf(presetRows(S)).filter((l) => / ✓/.test(l)).length, 1, 'opened again from the slot: anew');
});

test('the first value starts an empty slot on its own Look and icon; a later one, or the user\'s own, keeps them', (t) => {
  clock(t, NOW);
  // A plugin of tides that isn't the Tide app, which has a slot of its own.
  const TIDES = 'aaaaaaaa-0000-4000-8000-0000000000c3';
  userData(t, { plugins: ALL_LISTED.concat([{ uuid: TIDES, name: 'Tides', items: [{ category: 'tide', item: 'spot',
    multiple: false, properties: ['next_high', 'state'] }] }]) });
  const S = openAdd(onValues([], ''), TIDES);
  tap(S, 'tick', 'P0.0.p1');
  page.addDone(MID, S);
  assert.deepEqual([S[MID_KEYS.look], S[MID_KEYS.icon], S[MID_KEYS.text]], ['both', 'tide', '{1}']);
  openAdd(S, STOCKS);
  tap(S, 'tick', 'P0.0.p1');
  page.addDone(MID, S);
  assert.deepEqual([S[MID_KEYS.look], S[MID_KEYS.icon]], ['both', 'tide'], 'the second keeps the first one\'s');
  const own = openAdd(onValues([], '', { [MID_KEYS.look]: 'both', [MID_KEYS.icon]: 'plug' }), TIDES);
  tap(own, 'tick', 'P0.0.p1');
  page.addDone(MID, own);
  assert.deepEqual([own[MID_KEYS.look], own[MID_KEYS.icon]], ['both', 'plug'], 'the user\'s own picks stay');
  const lit = openAdd(onValues([], '', { [MID_KEYS.look]: 'icon' }), STOCKS);
  tap(lit, 'tick', 'P0.0.p1');
  page.addDone(MID, lit);
  assert.equal(lit[MID_KEYS.look], 'text', 'an icon that turns would stay off for a price: Text (fitSlot)');
});

test('a value added carries its plugin\'s name and its own for the chip, each cut to NAME_MAX', (t) => {
  clock(t, NOW);
  const LONG = '3c0a0000-0000-4000-8000-00000000000b';
  userData(t, { plugins: [{ uuid: LONG, name: 'Long '.repeat(10), items: [{ category: 'music',
    item: 'now_playing', multiple: false, properties: ['title'] }] }] });
  const S = openAdd(onValues([], ''), LONG);
  assert.equal(tap(S, 'tick', 'v0.0.p1'), true);
  page.addDone(MID, S);
  const added = valuesIn(S)[0];
  assert.equal(added.pluginName, 'Long '.repeat(10).slice(0, pluginSlots.NAME_MAX));
  assert.ok(added.valueName && added.valueName.length <= pluginSlots.NAME_MAX, added.valueName);
});

test('Add values reads the items with several entries or presets, each once, never the complications', async (t) => {
  clock(t, NOW);
  userData(t, { plugins: ALL_LISTED });
  const asked = phoneLine(t, () => ({ at: NOW, instances: [] }));
  const draw = (plugin) => {
    const S = openAdd(onValues([]), plugin);
    page.presetsCard(S, BASALT, {}, slotArgs);
    page.valuesCard(S, BASALT, {}, slotArgs);
  };
  [MUSIC, PREFERENCES, PHONE, STOCKS, STOCKS, MUNINN].forEach(draw);
  await answered();
  [STOCKS, MUNINN].forEach(draw);
  await answered();
  assert.deepEqual(asked.map((m) => m.plugin + ' ' + m.item), [STOCKS + ' stock', MUNINN + ' estimate'],
    'one of no presets and one entry is not read (the phone\'s, whose Wi-Fi is no preset); Muninn\'s days left, nor');
});

test('a tap in Add values that names nothing changes nothing', (t) => {
  clock(t, NOW);
  userData(t, { plugins: TICKERS });
  const S = openAdd(onValues([PRICE]), STOCKS);
  ['P9.0.p1', 'v0.9.p1', 'P0.9.p1', 'v0.0.p99', 'v0.0.iNOPE', 'c0', 'x', ''].forEach((pick) => {
    assert.equal(tap(S, 'tick', pick), false, pick);
  });
  assert.equal(PConf.actions[page.ADD_ACTS.tick]('statusNope/P0.0.p1', S, BASALT), false, 'no such slot');
  assert.deepEqual([tap(S, 'fold', 'f0.p9'), tap(S, 'fold', 'x'), tap(S, 'read', 'r9'), tap(S, 'pickBy', 'nope'),
    tap(S, 'pickBy', 'list')], [false, false, false, false, false]);
  S[ADD_PLUGIN] = '';
  assert.equal(tap(S, 'tick', 'P0.0.p1'), false, 'no plugin');
  page.addDone('statusNope', S);
  assert.equal(S[MID_KEYS.values], PRICE);
});
