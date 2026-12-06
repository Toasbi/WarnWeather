'use strict';
// The status slots' Icon picks (slot-icons.js): the drawing every slot of an item draws in place of
// the item's own, picked in the Icon row of the item's dialog (schema.js slotIconRow), and how the
// bake packs it at no wire byte (status-lines.js packLine, status_line.h STATUS_KIND_DRAWN): a text
// slot's in its kind byte with the drawn bit, its icon byte its item's own, which says whose slot it
// is; a live slot's in its icon byte. Every watch but aplite draws picks (platform.js
// SLOT_ICON_PLATFORMS, in lockstep with wscript's WW_SLOT_ICONS); aplite and a watch that didn't
// say are sent none. The watch's side: test/c/status_line_test.c and test/c/slot_icon_test.c.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The bake asks phone-battery.js for the phone's charge, out of localStorage: install the mock
// before the modules load (AGENTS.md).
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};

const slotIcons = require('../../../src/pkjs/status-bars/domain/slot-icons.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { ICON_FORMS } = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const statusLines = require('../../../src/pkjs/status-bars/domain/status-lines.js');
const { decodeLine } = require('../../helpers/status-line-bytes.js');
const { NOTHING_PLACED, placeOn } = require('../../helpers/on-demand.js');

const I = catalog.ICONS;
const K = catalog.KINDS;
const PLATFORMS = ['aplite', 'basalt', 'diorite', 'emery', 'flint'];
const env = (p) => platform.computeEnv({ platform: p });
// The items with one fixed drawing, in the catalog's order: the plan's sixteen (K4).
const PICKABLE = ['temp', 'highLow', 'humidity', 'dew', 'wind', 'gust', 'pressure', 'rainAmount', 'uv', 'aqi',
  'pollen', 'dayLength', 'steps', 'distance', 'hr', 'sleep'];

test('env.slotIcons holds exactly where wscript defines WW_SLOT_ICONS', () => {
  const wscript = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'wscript'), 'utf8');
  const guard = wscript.match(/if platform != '(\w+)':\s*\n\s*ctx\.env\.CFLAGS \+= \['-DWW_SLOT_ICONS=1'\]/);
  assert.ok(guard, 'wscript no longer defines WW_SLOT_ICONS for every platform but one');
  PLATFORMS.forEach((p) => assert.equal(env(p).slotIcons, p !== guard[1], p));
  assert.equal(guard[1], 'aplite', 'every watch but aplite, whose frozen lean row draws each slot\'s own icon');
  assert.equal(platform.computeEnv(null).slotIcons, false, 'an unknown watch is sent none');
});

test('the items with one fixed drawing take a pick, each under its own key; no other does', () => {
  // Every item the Pebble Time 2's slot lists offer (it has every one but aplite's own).
  const S = { healthMode: 'slot', radarProvider: 'rainbow', radarMode: 'graph' };
  const offered = catalog.slotOptions(S, Object.assign(env('emery'), { plugins: true, phoneBattery: true }),
    { slotKey: 'statusTopMid', position: 'mid' }).filter((o) => o[2] === undefined || !o[2].groupHeader)
    .map((o) => o[1]);
  const takes = offered.filter((code) => slotIcons.takesPick(code));
  assert.deepEqual(takes.slice().sort(), PICKABLE.slice().sort());
  assert.deepEqual(catalog.slotIconKeys().slice().sort(), takes.map((code) => code + 'SlotIcon').sort(),
    'one key per item');
  assert.ok(!catalog.slotIconKeys().includes('citySlotIcon'), 'not the City\'s own Weather icon switch');
  // Not the items whose drawing shows the reading, those without an icon, the batteries, the
  // countdown, and the slots that hold values, which have an Icon row of their own.
  ['condition', 'moon', 'sun', 'city', 'date', 'week', 'battery', 'phoneBattery', 'countdown', 'pluginValue',
    'empty', 'nope'].forEach((code) => assert.equal(slotIcons.takesPick(code), false, code));
  PICKABLE.forEach((code) => assert.notEqual(catalog.byCode(code).kind, K.EMPTY, code));
});

test('a pick holds a Plugin value icon with one form: the icons that turn have nothing to turn with', () => {
  const names = slotIcons.names();
  assert.deepEqual(names, Object.keys(ICON_FORMS).filter((name) => ICON_FORMS[name].length === 1),
    'in the Plugin value\'s order');
  assert.equal(names.length, 44);
  ['switch', 'wifi', 'bluetooth', 'timer'].forEach((name) => assert.ok(!names.includes(name), name));
  names.forEach((name) => assert.ok(ICON_FORMS[name][0] < catalog.KIND_DRAWN, name + ': an id below the drawn bit'));
});

test('pickOf: the id of the icon picked, on a watch that draws it; nothing for Default or a name it has not', () => {
  const S = { tempSlotIcon: 'rain', stepsSlotIcon: 'heartRate', humiditySlotIcon: '', dewSlotIcon: 'wifi',
    uvSlotIcon: 'nope', windSlotIcon: '__proto__', gustSlotIcon: 'constructor', aqiSlotIcon: 7,
    conditionSlotIcon: 'rain' };
  assert.equal(slotIcons.DEFAULT, '');
  ['basalt', 'diorite', 'emery', 'flint'].forEach((p) => {
    assert.equal(slotIcons.pickOf('temp', S, env(p)), I.COND_RAIN, p + ': a text slot');
    assert.equal(slotIcons.pickOf('steps', S, env(p)), I.HR, p + ': a live slot');
  });
  assert.equal(slotIcons.pickOf('temp', S, env('aplite')), null, 'aplite: none');
  assert.equal(slotIcons.pickOf('temp', S, platform.computeEnv(null)), null, 'an unknown watch: none');
  assert.equal(slotIcons.pickOf('temp', S, null), null, 'no env: none');
  const basalt = env('basalt');
  assert.equal(slotIcons.pickOf('humidity', S, basalt), null, 'Default: the item\'s own');
  assert.equal(slotIcons.pickOf('pressure', S, basalt), null, 'nothing stored: the item\'s own');
  assert.equal(slotIcons.pickOf('dew', S, basalt), null, 'an icon that turns is no pick');
  ['uv', 'wind', 'gust', 'aqi'].forEach((code) => assert.equal(slotIcons.pickOf(code, S, basalt), null,
    code + ': a name no icon has'));
  assert.equal(slotIcons.pickOf('condition', S, basalt), null, 'an item without an Icon row');
  assert.equal(slotIcons.pickOf('temp', null, basalt), null, 'no settings');
});

test('None: the pick of no drawing, id 0, for every item with an Icon row on a watch that draws picks', () => {
  assert.equal(slotIcons.NONE, '__none');
  assert.ok(!Object.prototype.hasOwnProperty.call(ICON_FORMS, slotIcons.NONE) && !slotIcons.names().includes(slotIcons.NONE),
    'no icon\'s name');
  ['basalt', 'diorite', 'emery', 'flint'].forEach((p) => PICKABLE.forEach((code) => {
    assert.equal(slotIcons.pickOf(code, { [code + 'SlotIcon']: slotIcons.NONE }, env(p)), I.NONE, p + ': ' + code);
  }));
  const S = { tempSlotIcon: slotIcons.NONE, stepsSlotIcon: slotIcons.NONE };
  assert.equal(slotIcons.pickOf('temp', S, env('aplite')), null, 'aplite: none');
  assert.equal(slotIcons.pickOf('steps', S, platform.computeEnv(null)), null, 'an unknown watch: none');
  assert.equal(slotIcons.pickOf('condition', { conditionSlotIcon: slotIcons.NONE }, env('basalt')), null,
    'an item without an Icon row');
  // A text slot's kind byte is the drawn bit alone, its icon byte its own; a live slot's icon byte 0.
  assert.deepEqual(slotIcons.packed(K.TEXT, I.TEMP, I.NONE), { kind: catalog.KIND_DRAWN, icon: I.TEMP });
  assert.deepEqual(slotIcons.packed(K.LIVE_STEPS, I.STEPS, I.NONE), { kind: K.LIVE_STEPS, icon: I.NONE });
});

test('packed: a text slot\'s pick rides its kind byte, a live slot\'s its icon byte', () => {
  assert.deepEqual(slotIcons.packed(K.TEXT, I.TEMP, I.COND_RAIN), { kind: catalog.KIND_DRAWN | I.COND_RAIN, icon: I.TEMP });
  assert.deepEqual(slotIcons.packed(K.LIVE_STEPS, I.STEPS, I.HR), { kind: K.LIVE_STEPS, icon: I.HR });
  assert.deepEqual(slotIcons.packed(K.TEXT, I.TEMP, null), { kind: K.TEXT, icon: I.TEMP }, 'no pick: as before');
  assert.deepEqual(slotIcons.packed(K.LIVE_HR, I.HR, null), { kind: K.LIVE_HR, icon: I.HR });
  assert.equal(catalog.KIND_DRAWN, 0x80);
});

/**
 * The Watch bar as a bake sends it.
 * @param {Object} settings Settings.
 * @param {?string} p The watch's platform; null for one that didn't say.
 * @returns {Array<{kind: number, icon: number, text: string}>} Its three slots.
 */
function watchBar(settings, p) {
  const payload = { CITY: 'Berlin' };
  statusLines.buildStatusLines(payload, settings, p === null ? null : { platform: p }, new Date(2026, 11, 5, 12, 0));
  return decodeLine(payload[catalog.lineById('top').wireKey]);
}

test('the bake packs each slot of an item with its pick, at no byte, and every watch but aplite gets it', () => {
  const S = { statusTopLeft: 'temp', statusTopMid: 'steps', statusTopRight: 'humidity', tempSlotIcon: 'rain',
    stepsSlotIcon: 'heartRate' };
  ['basalt', 'diorite', 'emery', 'flint'].forEach((p) => {
    const slots = watchBar(S, p);
    assert.deepEqual(slots.map((s) => [s.kind, s.icon]), [[catalog.KIND_DRAWN | I.COND_RAIN, I.TEMP],
      [K.LIVE_STEPS, I.HR], [K.TEXT, I.DEWPOINT]], p + ': the temperature\'s in its kind byte, the steps\' in its icon byte, '
      + 'the humidity on Default');
    const plain = watchBar(Object.assign({}, S, { tempSlotIcon: '', stepsSlotIcon: '' }), p);
    assert.deepEqual(slots.map((s) => s.text), plain.map((s) => s.text), p + ': the same text');
    assert.deepEqual(plain.map((s) => [s.kind, s.icon]), [[K.TEXT, I.TEMP], [K.LIVE_STEPS, I.STEPS], [K.TEXT, I.DEWPOINT]],
      p + ': Default draws the items\' own');
  });
  // Every slot set to the item draws the pick: one pick per item.
  const both = watchBar({ statusTopLeft: 'temp', statusTopMid: 'humidity', statusTopRight: 'temp', tempSlotIcon: 'plug' },
    'basalt');
  assert.deepEqual([both[0].kind, both[2].kind], [catalog.KIND_DRAWN | I.PV_PLUG, catalog.KIND_DRAWN | I.PV_PLUG]);
  // aplite's walk refuses the drawn bit and draws each slot's own icon; a watch that didn't say gets
  // none either.
  [['aplite', 'aplite'], [null, 'a watch that didn\'t say']].forEach(([p, what]) => {
    const slots = watchBar({ statusTopLeft: 'temp', tempSlotIcon: 'rain' }, p);
    assert.deepEqual([slots[0].kind, slots[0].icon], [K.TEXT, I.TEMP], what + ': the item\'s own');
  });
});

test('the bake packs a slot on None with no drawing, at no byte, with its text as on Default', () => {
  const NONE = slotIcons.NONE;
  const S = { statusTopLeft: 'temp', statusTopMid: 'steps', statusTopRight: 'pressure', tempSlotIcon: NONE,
    stepsSlotIcon: NONE, pressureSlotIcon: NONE };
  const plainS = Object.assign({}, S, { tempSlotIcon: '', stepsSlotIcon: '', pressureSlotIcon: '' });
  const line = (settings, p) => {
    const payload = { CITY: 'Berlin' };
    statusLines.buildStatusLines(payload, settings, { platform: p }, new Date(2026, 11, 5, 12, 0));
    return payload[catalog.lineById('top').wireKey];
  };
  ['basalt', 'diorite', 'emery', 'flint'].forEach((p) => {
    const slots = watchBar(S, p);
    assert.deepEqual(slots.map((s) => [s.kind, s.icon]), [[catalog.KIND_DRAWN, I.TEMP], [K.LIVE_STEPS, I.NONE],
      [catalog.KIND_DRAWN, I.PRESSURE]], p + ': a text slot keeps its own id, a live slot its kind');
    assert.deepEqual(slots.map((s) => s.text), watchBar(plainS, p).map((s) => s.text), p + ': the same text');
    assert.equal(line(S, p).length, line(plainS, p).length, p + ': no byte more');
  });
  [['aplite', 'aplite'], [null, 'a watch that didn\'t say']].forEach(([p, what]) => {
    const slots = watchBar({ statusTopLeft: 'temp', tempSlotIcon: NONE }, p);
    assert.deepEqual([slots[0].kind, slots[0].icon], [K.TEXT, I.TEMP], what + ': the item\'s own');
  });
  // Heart rate, a live slot, on the Pebble Time 2.
  const hr = watchBar({ statusTopRight: 'hr', hrSlotIcon: NONE }, 'emery')[2];
  assert.deepEqual([hr.kind, hr.icon], [K.LIVE_HR, I.NONE]);
});

test('Today\'s high and low draws no icon on Default, the thermometer one pick away (the owner, 6 Dec)', () => {
  const emery = env('emery');
  assert.equal(slotIcons.ownByDefault('highLow'), false);
  PICKABLE.filter((code) => code !== 'highLow').forEach((code) =>
    assert.equal(slotIcons.ownByDefault(code), true, code + ': its own icon on Default'));
  [[{}, 'nothing stored'], [{ highLowSlotIcon: slotIcons.DEFAULT }, 'Default'], [null, 'no settings'],
    [{ highLowSlotIcon: 'nope' }, 'a name no icon has'], [{ highLowSlotIcon: slotIcons.NONE }, 'None']]
    .forEach(([S, what]) => assert.equal(slotIcons.pickOf('highLow', S, emery), I.NONE, what + ': no drawing'));
  assert.equal(slotIcons.pickOf('highLow', { highLowSlotIcon: 'temperature' }, emery), I.TEMP,
    'Temperature: the thermometer');
  assert.equal(slotIcons.pickOf('highLow', {}, env('aplite')), null, 'a watch that draws no pick: its own');
  // The bake: the drawn bit alone in its kind byte and its own id in the icon byte, as on None, with
  // the text the thermometer has.
  const bake = (settings) => {
    const payload = { CITY: 'Berlin', TEMP_DAY_RANGE: { today: [69.8, 51.8], tomorrow: null,
      ends: [new Date(2026, 11, 6).getTime() / 1000, new Date(2026, 11, 7).getTime() / 1000] } };
    statusLines.buildStatusLines(payload, settings, { platform: 'emery' }, new Date(2026, 11, 5, 12, 0));
    return decodeLine(payload[catalog.lineById('top').wireKey])[0];
  };
  const plain = bake({ statusTopLeft: 'highLow' });
  const thermo = bake({ statusTopLeft: 'highLow', highLowSlotIcon: 'temperature' });
  assert.deepEqual([plain.kind, plain.icon], [catalog.KIND_DRAWN, I.TEMP], 'no drawing, its own id');
  assert.deepEqual([thermo.kind, thermo.icon], [catalog.KIND_DRAWN | I.TEMP, I.TEMP], 'the thermometer, picked');
  assert.ok(plain.text.length > 0 && plain.text === thermo.text, 'the same high and low');
});

test('a pick keeps what the slot is: its own id stays in the icon byte the watch reads it by', () => {
  // Air pressure draws no icon of its own (text-only): a pick gives it one.
  const pressure = watchBar({ statusTopLeft: 'pressure', pressureSlotIcon: 'tide' }, 'basalt')[0];
  assert.deepEqual([pressure.kind, pressure.icon], [catalog.KIND_DRAWN | I.PV_TIDE, I.PRESSURE]);
  // The weather slots that take another item's kind keep the glyph that names it in the icon byte
  // (their bold kind, their short forms), the pick in the kind byte.
  const rain = watchBar({ statusTopMid: 'rainAmount', rainAmountSlotIcon: 'sun' }, 'basalt')[1];
  assert.deepEqual([rain.kind, rain.icon], [catalog.KIND_DRAWN | I.COND_SUN, I.COND_RAIN]);
  // The live kinds say whose slot they are by their kind.
  const hr = watchBar({ statusTopRight: 'hr', hrSlotIcon: 'steps' }, 'emery')[2];
  assert.deepEqual([hr.kind, hr.icon], [K.LIVE_HR, I.STEPS]);
});

// Every bar in wire order: the Forecast, Radar and Watch bars, the Health bar and bars 4 to 6.
const BARS = ['forecast', 'radar', 'top', 'health', 'bar4', 'bar5', 'bar6'];

/**
 * A bake's bars and weather alerts, as the watch is sent them.
 * @param {Object} settings Settings.
 * @param {string} p The watch's platform.
 * @param {Object} [weather] The readings the bake reads, beside the City.
 * @returns {{bars: Object<string, Array<{kind: number, icon: number, text: string}>>, entries: ?number[]}}
 *     Each bar sent, by its id, with its three slots; ALERT_ENTRIES_UINT8.
 */
function bake(settings, p, weather) {
  const payload = Object.assign({ CITY: 'Berlin' }, weather || {});
  statusLines.buildStatusLines(payload, settings, { platform: p }, new Date(2026, 11, 5, 12, 0));
  const bars = {};
  BARS.forEach((bar) => {
    const key = catalog.lineById(bar).wireKey;
    if (payload[key]) { bars[bar] = decodeLine(payload[key]); }
  });
  return { bars, entries: payload.ALERT_ENTRIES_UINT8 };
}

// Three screens that show every bar: bars 4 to 6 made, which only the Pebble Time 2 has.
const EVERY_BAR = { layoutPreset: 'custom', viewCount: '3',
  viewTop0: 'none', viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'radar',
  viewTop1: 'none', viewBody1: 'forecast', viewUpper1: 'health', viewLower1: 'bar4',
  viewTop2: 'none', viewBody2: 'forecast', viewUpper2: 'bar5', viewLower2: 'bar6',
  statusBar4Made: true, statusBar5Made: true, statusBar6Made: true };

test('the bake packs the picks on every bar it sends, not on the Watch bar alone', () => {
  [['emery', BARS], ['basalt', ['forecast', 'radar', 'top', 'health']]].forEach(([p, sent]) => {
    const S = Object.assign({ tempSlotIcon: 'rain', stepsSlotIcon: 'heartRate', pressureSlotIcon: 'tide' }, EVERY_BAR);
    BARS.forEach((bar) => {
      const keys = catalog.lineById(bar).slots;
      S[keys[0]] = 'temp';
      S[keys[1]] = 'steps';
      S[keys[2]] = 'pressure';
    });
    const picked = bake(S, p).bars;
    const plain = bake(Object.assign({}, S, { tempSlotIcon: '', stepsSlotIcon: '', pressureSlotIcon: '' }), p).bars;
    assert.deepEqual(Object.keys(picked), sent, p + ': the bars sent');
    sent.forEach((bar) => {
      assert.deepEqual(picked[bar].map((s) => [s.kind, s.icon]), [[catalog.KIND_DRAWN | I.COND_RAIN, I.TEMP],
        [K.LIVE_STEPS, I.HR], [catalog.KIND_DRAWN | I.PV_TIDE, I.PRESSURE]], p + ', ' + bar + ': each slot draws its pick');
      assert.deepEqual(plain[bar].map((s) => [s.kind, s.icon]), [[K.TEXT, I.TEMP], [K.LIVE_STEPS, I.STEPS],
        [K.TEXT, I.PRESSURE]], p + ', ' + bar + ': Default draws the items\' own');
      assert.deepEqual(picked[bar].map((s) => s.text), plain[bar].map((s) => s.text), p + ', ' + bar + ': the same text');
    });
  });
});

// The weather alert's entry carries no icon (status-wire.js alertHeader): the watch draws an On demand
// item by its own table (alert_set.c alert_set_item_icon, test/c/alert_set_test.c), and a slot that
// merges the alert keeps its pick (slot-merge.test.js).
test('an On demand placement keeps its own icon, while a slot that shows its item draws the pick', () => {
  // UV now 3, today's peak 8 (warn at the seed 6): its alert, ticked on the Watch bar's right, takes
  // the edge as an item of its own, as the middle slot never merges one.
  const UV = { UV_TREND_UINT8: [30], UV_DAY_PEAKS: [80, 60, 0] };
  const S = placeOn(Object.assign({ statusTopLeft: 'empty', statusTopMid: 'uv', statusTopRight: 'empty',
    alertUvDisplay: 'value', uvSlotIcon: 'sun' }, NOTHING_PLACED), 'top', 'right', 'uv');
  ['basalt', 'diorite', 'emery', 'flint'].forEach((p) => {
    const picked = bake(S, p, UV);
    const plain = bake(Object.assign({}, S, { uvSlotIcon: '' }), p, UV);
    assert.equal(picked.entries.length, 2, p + ': premise, the UV entry with its value');
    assert.deepEqual(bake(Object.assign({}, S, NOTHING_PLACED), p, UV).entries, [], p + ': premise, the placement\'s');
    assert.deepEqual(picked.entries, plain.entries, p + ': the entry is the same, so the item draws its own icon');
    assert.deepEqual(picked.bars.top.map((s) => [s.kind, s.icon]), [[K.EMPTY, I.NONE],
      [catalog.KIND_DRAWN | I.COND_SUN, I.UV], [K.EMPTY, I.NONE]], p + ': the UV slot draws the pick');
    assert.deepEqual(plain.bars.top.map((s) => [s.kind, s.icon]), [[K.EMPTY, I.NONE], [K.TEXT, I.UV],
      [K.EMPTY, I.NONE]], p + ': and Default its own');
  });
});
