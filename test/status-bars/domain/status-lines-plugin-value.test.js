'use strict';
// The Plugin value slots in a bake: each slot's own values other apps' plugins serve, in its slot
// text (plugin-value-text.js bakeSlot) on the Plugin value's own kind, after the icon its dialog
// picks (iconId), or with its own icon id, which loads no drawing. Offered only where the Pebble
// app reads plugins, and never on aplite.
const test = require('node:test');
const assert = require('node:assert/strict');
const statusLines = require('../../../src/pkjs/status-bars/domain/status-lines.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { decodeLine } = require('../../helpers/status-line-bytes.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const { reading } = require('../../helpers/plugin-host.js');
const { pluginValueSlot } = require('../../helpers/status-slots.js');

const NOW = new Date(2026, 10, 21, 12, 0, 0);
const HOUR = 60 * 60 * 1000;
const BASALT = { platform: 'basalt' };
const APLITE = { platform: 'aplite' };
const EMERY = { platform: 'emery' };
const PHONE = '00000000-0000-0000-0001-000000000001';
const ID = 'phone/phone_state/battery_level';
const KEY = PHONE + '/' + ID;
const TOP = ['statusTopLeft', 'statusTopMid', 'statusTopRight'];

/**
 * The settings of a slot that holds the Plugin value and picks a value of it.
 * @param {string} slotKey The slot. @param {Object} [more] Its pick's other parts ({icon, every}),
 *   or another id.
 * @returns {Object} Settings.
 */
function slot(slotKey, more) {
  return pluginValueSlot(slotKey, { plugin: PHONE, id: ID, ...more });
}

/**
 * @param {Object} [more] Each slot's pick's other parts (slot's more).
 * @returns {Object} The slot in all three of the Watch bar's places, each picking the same value.
 */
function everywhere(more) {
  return Object.assign({}, ...TOP.map((key) => slot(key, more)));
}
const EVERYWHERE = everywhere();
const KIND = catalog.KINDS.PLUGIN_TEXT;
const ICON = catalog.ICONS.PLUGIN_TEXT;

/** A payload the bake can read every slot from. */
function payload() {
  return { CITY: 'Bonn', CURRENT_TEMP: 68, FEELS_CURRENT: 66, SUN_EVENTS: [1, 0, 0, 0, 0] };
}

/**
 * A value as plugin-value-source.js keeps it.
 * @param {Object} fields Its reading's fields that are set.
 * @param {Object} [extra] Its other fields (source, at, validUntil).
 * @returns {Object} The value.
 */
function value(fields, extra) {
  return Object.assign({ source: KEY, reading: reading(fields), at: NOW.getTime() - 10 * 60 * 1000, validUntil: null },
    extra || {});
}

/**
 * Facts that hand out values by their source and note each source they are asked for.
 * @param {?Object} kept The value of every source (or null), or the values by source key.
 * @param {boolean} [available] Whether the Pebble app reads plugins (default true).
 * @returns {Object} The facts, with .asked (the sources' keys, in order).
 */
function facts(kept, available) {
  const f = { available: available !== false, asked: [] };
  const byKey = kept && !kept.reading ? kept : null;
  f.valueOf = (source) => {
    f.asked.push(source.key);
    return byKey ? byKey[source.key] || null : kept;
  };
  return f;
}

/**
 * Bake the Watch bar's line (STATUS_LINE_3_UINT8) and decode it.
 * @param {Object} settings Settings.
 * @param {?Object} plugin The Plugin value slot's facts (or null).
 * @param {Object} [watchInfo] The watch (basalt by default).
 * @param {Date} [now] The instant the bake is for (NOW by default).
 * @returns {{bytes: number[], slots: Object[]}}
 */
function bakeTop(settings, plugin, watchInfo, now) {
  const p = statusLines.buildStatusLines(payload(), settings, watchInfo || BASALT, now || NOW, { plugin: plugin });
  return { bytes: p.STATUS_LINE_3_UINT8, slots: decodeLine(p.STATUS_LINE_3_UINT8) };
}

test('the value on the Plugin value\'s own kind, with the icon id that loads no drawing, in every place of a bar', () => {
  const { slots } = bakeTop(EVERYWHERE, facts(value({ short: '87%', number: 87, unit: '%' })));
  assert.deepEqual(slots, [{ kind: KIND, icon: ICON, text: '87%' }, { kind: KIND, icon: ICON, text: '87%' },
    { kind: KIND, icon: ICON, text: '87%' }]);
});

test('the icon the Icon row picks, before the text in every place: one that turns in the form the value has', () => {
  const I = catalog.ICONS;
  const wifi = everywhere({ look: 'both', icon: 'wifi' });
  const icons = (settings, kept, now) => bakeTop(settings, facts(kept), BASALT, now).slots.map((s) => s.icon);
  assert.deepEqual(icons(wifi, value({ short: 'Home', state: true })), [I.PV_WIFI, I.PV_WIFI, I.PV_WIFI]);
  assert.deepEqual(icons(wifi, value({ short: 'Home', state: false })), [I.PV_WIFI_OFF, I.PV_WIFI_OFF, I.PV_WIFI_OFF]);
  assert.deepEqual(bakeTop(wifi, facts(value({ short: 'Home', state: true }))).slots[0],
    { kind: KIND, icon: I.PV_WIFI, text: 'Home' }, 'on its own kind, its text as before');
  const later = new Date(NOW.getTime() + 13 * HOUR);
  assert.deepEqual(icons(wifi, value({ short: 'Home', state: true }), later), [I.PV_WIFI_OFF, I.PV_WIFI_OFF, I.PV_WIFI_OFF],
    'a value grown too old: off, beside --');
  assert.deepEqual(icons(wifi, null), [I.PV_WIFI_OFF, I.PV_WIFI_OFF, I.PV_WIFI_OFF], 'not read: off');
  const plug = everywhere({ look: 'both', icon: 'plug' });
  assert.deepEqual(icons(plug, value({ number: 87, unit: '%' })), [I.PV_PLUG, I.PV_PLUG, I.PV_PLUG]);
  assert.deepEqual(icons(plug, null), [I.PV_PLUG, I.PV_PLUG, I.PV_PLUG], 'one that stays the same, read or not');
});

test('the Look: the text alone by default, the icon alone in the Icon look (-- beside it while there is no value), on its own kind either way', () => {
  const I = catalog.ICONS;
  const on = value({ short: 'Home', state: true });
  assert.deepEqual(bakeTop(everywhere({ icon: 'wifi' }), facts(on)).slots[0], { kind: KIND, icon: ICON, text: 'Home' },
    'an icon picked shows in no other Look than its own');
  assert.deepEqual(bakeTop(everywhere({ look: 'text', icon: 'wifi' }), facts(on)).slots[1],
    { kind: KIND, icon: ICON, text: 'Home' });
  const alone = everywhere({ look: 'icon', icon: 'wifi' });
  assert.deepEqual(bakeTop(alone, facts(on)).slots, [0, 1, 2].map(() => ({ kind: KIND, icon: I.PV_WIFI, text: '' })),
    'the icon alone: no text, in every place');
  assert.deepEqual(bakeTop(alone, facts(null)).slots[0], { kind: KIND, icon: I.PV_WIFI_OFF, text: '--' },
    'not read: --, so the icon off is not a value that is off');
  assert.deepEqual(bakeTop(alone, facts(on), BASALT, new Date(NOW.getTime() + 13 * HOUR)).slots[0],
    { kind: KIND, icon: I.PV_WIFI_OFF, text: '--' }, 'grown too old: the same');
  assert.deepEqual(bakeTop(everywhere({ look: 'icon' }), facts(on)).slots[0], { kind: KIND, icon: I.PV_SWITCH, text: '' },
    'no icon picked: the Switch');
});

test('each slot draws its value in its own Look; one with a plugin and no value of it shows -- in its Look', () => {
  const I = catalog.ICONS;
  const WIFI = 'phone/phone_state/wifi';
  const S = Object.assign(slot('statusTopLeft', { look: 'text' }), slot('statusTopMid', { look: 'both', icon: 'plug' }),
    slot('statusTopRight', { id: WIFI, look: 'icon', icon: 'wifi' }));
  const kept = { [KEY]: value({ short: '87%' }), [PHONE + '/' + WIFI]: value({ short: 'Home', state: true },
    { source: PHONE + '/' + WIFI }) };
  assert.deepEqual(bakeTop(S, facts(kept)).slots, [{ kind: KIND, icon: ICON, text: '87%' },
    { kind: KIND, icon: I.PV_PLUG, text: '87%' }, { kind: KIND, icon: I.PV_WIFI, text: '' }]);
  // A plugin none of whose values can be read leaves the Value on None: nothing is read for it.
  const none = Object.assign(pluginValueSlot('statusTopLeft', { plugin: PHONE, id: '', look: 'icon', icon: 'wifi' }),
    pluginValueSlot('statusTopMid', { plugin: PHONE, id: '', look: 'both', icon: 'plug' }),
    pluginValueSlot('statusTopRight', { plugin: PHONE, id: '' }));
  const asked = facts(null);
  assert.deepEqual(bakeTop(none, asked).slots, [{ kind: KIND, icon: I.PV_WIFI_OFF, text: '--' },
    { kind: KIND, icon: I.PV_PLUG, text: '--' }, { kind: KIND, icon: ICON, text: '--' }]);
  assert.deepEqual(asked.asked, [], 'no source to ask for');
});

test('a slot with its values set shows each in its Format in its slot text; a Time until goes as the mark the watch counts', () => {
  const TIDE = '5a1d3c2e-9b8f-4e7d-a6c5-b4a3f2e1d0c9';
  const TIDE_KEY = TIDE + '/tide/next_high/time';
  const keys = catalog.pluginValueKeys('statusTopMid');
  const at = NOW.getTime() + 80 * 60 * 1000;
  const settings = { statusTopLeft: 'empty', statusTopRight: 'empty', statusTopMid: 'pluginValue',
    [keys.values]: [PHONE + '!' + ID + '!1', TIDE + '!tide/next_high/time!1!until'].join('~'), [keys.text]: '{1} tide {2}' };
  const f = facts({ [KEY]: value({ short: '87%', number: 87, unit: '%' }),
    [TIDE_KEY]: value({ time: at, short: '13:20' }, { source: TIDE_KEY }) });
  const { slots } = bakeTop(settings, f);
  assert.deepEqual(slots[1], { kind: KIND, icon: ICON, text: '87% tide ' + pluginText.momentMark(at) });
  assert.equal(pluginText.expandMarks(slots[1].text, NOW.getTime()), '87% tide 1h20\'', 'as the watch writes it');
  assert.deepEqual(f.asked, [KEY, TIDE_KEY], 'each value\'s own source');
});

test('a watch that did not say which it is takes plain text, its countdown written at the bake: aplite prints that too', () => {
  const TIDE = '5a1d3c2e-9b8f-4e7d-a6c5-b4a3f2e1d0c9';
  const TIDE_KEY = TIDE + '/tide/next_high/time';
  const keys = catalog.pluginValueKeys('statusTopMid');
  const at = NOW.getTime() + 80 * 60 * 1000;
  const settings = { statusTopLeft: 'empty', statusTopRight: 'empty', statusTopMid: 'pluginValue',
    [keys.values]: TIDE + '!tide/next_high/time!1!until', [keys.text]: 'tide {1}', [keys.look]: 'both',
    [keys.icon]: 'plug' };
  const f = facts({ [TIDE_KEY]: value({ time: at, short: '13:20' }, { source: TIDE_KEY }) });
  [null, {}, { platform: '' }].forEach((watchInfo) => {
    const p = statusLines.buildStatusLines(payload(), settings, watchInfo, NOW, { plugin: f });
    assert.deepEqual(decodeLine(p.STATUS_LINE_3_UINT8)[1], { kind: catalog.KINDS.TEXT, icon: catalog.ICONS.PV_PLUG,
      text: 'tide 1h20\'' }, JSON.stringify(watchInfo));
  });
  assert.deepEqual(bakeTop(settings, f).slots[1], { kind: KIND, icon: catalog.ICONS.PV_PLUG,
    text: 'tide ' + pluginText.momentMark(at) }, 'a watch known to count it: the mark');
});

test('each place prints the value at its own room: a unit an edge has no room for is left off there', () => {
  const { slots } = bakeTop(EVERYWHERE, facts(value({ number: 12345, unit: 'kWh' })));
  assert.deepEqual(slots.map((s) => s.text), ['12345', '12345 kWh', '12345']);
});

test('a moment prints as a clock time in the user\'s format, as the sun slot prints sunrise', () => {
  const at = new Date(2026, 10, 21, 13, 40, 0).getTime();
  assert.deepEqual(bakeTop(EVERYWHERE, facts(value({ time: at, number: at }))).slots.map((s) => s.text),
    ['13:40', '13:40', '13:40']);
  assert.deepEqual(bakeTop(Object.assign({ axisTimeFormat: '12h', timeShowAmPm: true }, EVERYWHERE),
    facts(value({ time: at }))).slots.map((s) => s.text), ['1:40p', '1:40p', '1:40p']);
});

test('a moment on another day than the bake\'s carries its day: its weekday in the coming week, else its date', () => {
  // Years from the clock the tests run by, so only the bake's own instant can make its day today.
  const baked = new Date(2030, 2, 14, 12, 0, 0);
  const read = { at: baked.getTime() - 10 * 60 * 1000 };
  const today = new Date(2030, 2, 14, 9, 5, 0).getTime();
  const tomorrow = new Date(2030, 2, 15, 9, 5, 0).getTime();
  const weekOn = new Date(2030, 2, 21, 9, 5, 0).getTime();
  assert.deepEqual(bakeTop(EVERYWHERE, facts(value({ time: today }, read)), BASALT, baked).slots
    .map((s) => s.text), ['9:05', '9:05', '9:05']);
  assert.deepEqual(bakeTop(EVERYWHERE, facts(value({ time: tomorrow }, read)), BASALT, baked).slots
    .map((s) => s.text), ['Fri 9:05', 'Fri 9:05', 'Fri 9:05'], 'a Friday: 8 bytes, the edges too');
  assert.deepEqual(bakeTop(Object.assign({ axisTimeFormat: '12h', timeShowAmPm: true }, EVERYWHERE),
    facts(value({ time: tomorrow }, read)), BASALT, baked).slots.map((s) => s.text),
  ['Fr 9:05a', 'Fri 9:05a', 'Fr 9:05a'], 'its weekday in two letters at the edges, where three leave no room');
  assert.deepEqual(bakeTop(EVERYWHERE, facts(value({ time: weekOn }, read)), BASALT, baked).slots
    .map((s) => s.text), ['21 Mar', '9:05 21 Mar', '21 Mar'], 'a week on: Thursday would be today');
});

test('a state prints on or off', () => {
  assert.deepEqual(bakeTop(EVERYWHERE, facts(value({ state: false }))).slots.map((s) => s.text), ['off', 'off', 'off']);
});

test('a long text is cut to each place\'s bytes, with an ellipsis after it', () => {
  const { bytes, slots } = bakeTop(EVERYWHERE, facts(value({ long: 'Next: design review with the whole team' })));
  assert.deepEqual(slots.map((s) => s.text), ['Next\u2026', 'Next: design rev\u2026', 'Next\u2026']);
  assert.ok(bytes.length <= catalog.CAPS.LINE_MAX, bytes.length + ' bytes');
});

test('-- for no value, another source\'s, one too old, and one with nothing to print', () => {
  [null, value({ short: '87%' }, { source: PHONE + '/phone/phone_state/cell' }),
    value({ short: '87%' }, { at: NOW.getTime() - 3 * HOUR }), value({})].forEach((kept) => {
    const { slots } = bakeTop(EVERYWHERE, facts(kept));
    assert.deepEqual(slots[0], { kind: KIND, icon: ICON, text: '--' }, JSON.stringify(kept));
  });
  const { slots } = bakeTop(EVERYWHERE, facts(value({ short: '87%' }, { at: NOW.getTime() - 3 * HOUR + 1 })));
  assert.equal(slots[0].text, '87%', 'one just young enough');
});

test('where the Pebble app reads no plugins, and on aplite, the slot is empty and the value never read', () => {
  const empty = { kind: catalog.KINDS.EMPTY, icon: catalog.ICONS.NONE, text: '' };
  [[null, BASALT, 'no facts'], [facts(value({ short: '87%' }), false), BASALT, 'no plugins'],
    [facts(value({ short: '87%' })), APLITE, 'aplite']].forEach(([plugin, watch, why]) => {
    const { slots } = bakeTop(EVERYWHERE, plugin, watch);
    assert.deepEqual(slots[0], empty, why);
    if (plugin) { assert.deepEqual(plugin.asked, [], why); }
  });
});

test('each slot shows its own value, and the icon its own dialog picks', () => {
  const I = catalog.ICONS;
  const CELL = PHONE + '/phone/phone_state/cell';
  const settings = Object.assign(slot('statusTopLeft', { look: 'both', icon: 'wifi' }),
    slot('statusTopRight', { id: 'phone/phone_state/cell' }), { statusTopMid: 'date' });
  const { slots } = bakeTop(settings, facts({ [KEY]: value({ short: 'Home', state: true }),
    [CELL]: value({ short: 'LTE' }, { source: CELL }) }));
  assert.deepEqual([slots[0], slots[2]], [{ kind: KIND, icon: I.PV_WIFI, text: 'Home' }, { kind: KIND, icon: ICON, text: 'LTE' }]);
});

test('a value shows for its plugin\'s Updates, the same in every slot that holds it', () => {
  // Read 100 minutes ago: past three 30-minute Updates, within three hourly ones (three hours at least).
  const kept = value({ short: '87%' }, { at: NOW.getTime() - 100 * 60 * 1000 });
  const every = (choice) => Object.assign(slot('statusTopLeft', { every: choice }), slot('statusTopRight'),
    { statusTopMid: 'empty' });
  assert.deepEqual(bakeTop(every('30'), facts(kept)).slots.map((s) => s.text), ['87%', '', '87%'],
    'three hours at least, whatever the Updates');
  const older = value({ short: '87%' }, { at: NOW.getTime() - 4 * HOUR });
  assert.deepEqual(bakeTop(every('30'), facts(older)).slots.map((s) => s.text), ['--', '', '--'],
    'past three hours: neither slot');
  assert.deepEqual(bakeTop(every('360'), facts(older)).slots.map((s) => s.text), ['87%', '', '87%'],
    'a plugin read every 6 hours: both slots, 18 hours');
});

test('a slot without a source of its own shows --, beside one with', () => {
  const settings = Object.assign(slot('statusTopLeft'), { statusTopMid: 'empty', statusTopRight: 'pluginValue' });
  const f = facts(value({ short: '87%' }));
  assert.deepEqual(bakeTop(settings, f).slots.map((s) => s.text), ['87%', '', '--']);
  assert.deepEqual(f.asked, [KEY], 'nothing is asked for the slot without one');
});

test('the facts are asked for each slot it bakes, that slot\'s source, only when a bar it sends shows it', () => {
  const three = facts(value({ short: '87%' }));
  bakeTop(EVERYWHERE, three);
  assert.deepEqual(three.asked, [KEY, KEY, KEY], 'three places, each its own');
  const none = facts(value({ short: '87%' }));
  const unheld = slot('statusTopLeft');
  delete unheld.statusTopLeft;
  bakeTop(unheld, none);
  assert.deepEqual(none.asked, [], 'no slot holds it');
  const hidden = facts(value({ short: '87%' }));
  bakeTop(slot('statusHealthLeft'), hidden);
  assert.deepEqual(hidden.asked, [], 'a bar no screen shows is not baked');
});

test('wantedPluginValues: the slots of the bars the watch is sent that hold it with a source picked', () => {
  const wanted = (settings, watch) => statusLines.wantedPluginValues(settings, watch).map((s) => s.slotKey);
  assert.deepEqual(wanted(slot('statusTopLeft'), BASALT), ['statusTopLeft']);
  assert.deepEqual(wanted(slot('statusForecastMid'), BASALT), ['statusForecastMid']);
  const unheld = slot('statusTopLeft');
  delete unheld.statusTopLeft;
  assert.deepEqual(wanted(unheld, BASALT), [], 'no slot');
  assert.deepEqual(wanted(slot('statusHealthLeft'), BASALT), [], 'a bar no screen shows');
  assert.deepEqual(wanted(slot('statusTopLeft'), APLITE), []);
  assert.deepEqual(wanted(slot('statusTopLeft'), null), ['statusTopLeft'], 'an unknown watch may be one that shows it');
  assert.deepEqual(wanted({ statusTopLeft: 'pluginValue' }, BASALT), [],
    'no source picked: the slot shows --, and nothing is read for it');
  const bar4 = Object.assign({ layoutPreset: 'custom', viewCount: '1', viewTop0: 'none', viewBody0: 'forecast',
    viewUpper0: 'bar4', viewLower0: 'weather', statusBar4Made: true }, slot('statusBar4Left'));
  assert.deepEqual(wanted(bar4, EMERY), ['statusBar4Left'], 'a slot of bars 4 to 6 alone, on the watch that has them');
  assert.deepEqual(wanted(bar4, BASALT), [], 'none on another');
  const two = statusLines.wantedPluginValues(Object.assign(slot('statusForecastLeft', { every: '15' }),
    slot('statusTopRight', { id: 'phone/phone_state/cell' })), BASALT);
  assert.deepEqual(two.map((s) => [s.slotKey, s.source.key, s.every]),
    [['statusForecastLeft', KEY, '15'], ['statusTopRight', PHONE + '/phone/phone_state/cell', '15']],
    'each with its source and its plugin\'s Updates, in the lines\' order');
});

test('a slot with its values set: a read for each of its values, each at its plugin\'s Updates', () => {
  const TIDE = '5a1d3c2e-9b8f-4e7d-a6c5-b4a3f2e1d0c9';
  const TIDE_KEY = TIDE + '/tide/next_high/time';
  const keys = catalog.pluginValueKeys('statusTopMid');
  const settings = { statusTopLeft: 'empty', statusTopRight: 'empty', statusTopMid: 'pluginValue',
    [keys.values]: [PHONE + '!' + ID + '!1', TIDE + '!tide/next_high/time!1', PHONE + '!' + ID + '!3'].join('~'),
    [keys.text]: '{1} {2} {3}', [keys.every]: '15', pluginValueEvery: TIDE + '=180' };
  const reads = (S) => statusLines.wantedPluginValues(S, BASALT).map((r) => [r.slotKey, r.source.key, r.every]);
  assert.deepEqual(reads(settings), [['statusTopMid', KEY, undefined], ['statusTopMid', TIDE_KEY, '180'],
    ['statusTopMid', PHONE + '@3/' + ID, undefined]],
  'the plugin\'s Updates; the slot\'s own from before goes unread; the third entry in the list, its own source');
  assert.deepEqual(statusLines.pickedPluginValues(Object.assign({}, settings, { statusTopMid: 'empty',
    statusHealthLeft: 'pluginValue', [catalog.pluginValueKeys('statusHealthLeft').values]: PHONE + '!' + ID + '!1' }))
    .map((r) => [r.slotKey, r.source.key]), [['statusHealthLeft', KEY]], 'a slot of a bar no screen shows is picked');
  // Five hours on: within three of the Tide's Updates (9 hours), past the three hours the others keep a value.
  const read = { at: NOW.getTime() - 5 * HOUR };
  const f = facts({ [KEY]: value({ short: '87%' }, read),
    [TIDE_KEY]: value({ short: 'high' }, Object.assign({ source: TIDE_KEY }, read)) });
  assert.equal(bakeTop(settings, f).slots[1].text, '-- high --');
});

// --- the app slots (app-slots.js): Plugin value slots with their app fixed -------------------------

const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');

test('a Stock slot bakes as a Plugin value slot: its start, read every 15 minutes, on the Plugin value\'s kind', () => {
  const T = appSlots.STOCKS + '/finance/stock/';
  const settings = { statusTopLeft: 'empty', statusTopMid: 'stock', statusTopRight: 'empty' };
  assert.deepEqual(statusLines.wantedPluginValues(settings, BASALT).map((r) => [r.slotKey, r.source.key, r.every]),
    [['statusTopMid', T + 'ticker', '15'], ['statusTopMid', T + 'day_change_percent', '15']],
    'the ticker and today\'s change of the 1st stock, with no values of the slot\'s own yet');
  const f = facts({ [T + 'ticker']: value({ short: 'AAPL' }, { source: T + 'ticker' }),
    [T + 'day_change_percent']: value({ short: '+1.23%' }, { source: T + 'day_change_percent' }) });
  assert.deepEqual(bakeTop(settings, f).slots[1], { kind: KIND, icon: ICON, text: 'AAPL +1.2%' },
    'the watch bolds it by its kind, with the Plugin value\'s Bold: no byte more');
  assert.deepEqual(bakeTop(settings, facts(null)).slots[1], { kind: KIND, icon: ICON, text: '--' }, 'none read');
  const empty = { kind: catalog.KINDS.EMPTY, icon: catalog.ICONS.NONE, text: '' };
  assert.deepEqual(bakeTop(settings, f, APLITE).slots[1], empty, 'never on aplite');
  assert.deepEqual(bakeTop(settings, facts(null, false)).slots[1], empty, 'nor where the Pebble app reads no plugins');
  assert.deepEqual(statusLines.wantedPluginValues(settings, APLITE), []);
});
