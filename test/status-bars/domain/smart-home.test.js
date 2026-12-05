'use strict';
// The Smart home slot (smart-home.js, app-slots.js APPS smartHome): a value of Hue's or Google
// Home's plugin, built like the Stock slot (the owner's Q3). Its Show row picks which of the seven
// values Add values offers of the two, each of one plugin's item, so the slot reads that plugin, and
// its Updates are that plugin's. A slot starts on Any light on, or on the first value the phone's
// plugins serve.
const test = require('node:test');
const assert = require('node:assert/strict');
const smartHome = require('../../../src/pkjs/status-bars/domain/smart-home.js');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const knownValues = require('../../../src/pkjs/status-bars/domain/known-values.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');

const app = appSlots.appOf('smartHome');
const SLOT = 'statusTopMid';
const KEYS = catalog.pluginValueKeys(SLOT);
const HUE = smartHome.HUE;
const GOOGLE_HOME = smartHome.GOOGLE_HOME;

/**
 * @param {string} show A Show choice's id.
 * @returns {Object} The slot it writes, at the first entry.
 */
function built(show) {
  return Object.assign({ app: 'smartHome' }, appSlots.build(app, { show, place: appSlots.FIRST, decimals: '' }));
}

test('the Smart home: Hue\'s and Google Home\'s items, read every 15 minutes, its Show row first', () => {
  assert.deepEqual([HUE, GOOGLE_HOME], ['6f9c1a44-3d1e-4b8a-9c2f-0d5e7a1b3c40', 'd93ea4f2-6bb2-4f51-a766-29dbe481c170'],
    'the two apps\' uuids, as their manifests have them');
  assert.deepEqual(app.plugins.map((plugin) => [plugin.uuid, plugin.name]), [[HUE, 'Hue'], [GOOGLE_HOME, 'Google Home']]);
  assert.deepEqual([app.look, app.icon, app.every, app.pickBy], ['icon', 'switch', '15', true]);
  assert.equal(app.lead.label, 'Show');
  assert.deepEqual(app.lead.choices.map((choice) => choice.name), ['Any light on', 'Room lights on', 'Light on',
    'Device on', 'Device locked', 'Room temperature', 'Thermostat setting'], 'the owner\'s seven (Q3), in that order');
  app.lead.choices.forEach((choice) => {
    const [category, item] = choice.item.split('/');
    assert.equal(knownValues.nameOf(category, item, choice.property), choice.name, choice.id + ': as Add values names it');
    assert.ok(knownValues.supports(category, item, choice.property), choice.id + ': a value WarnWeather supports');
  });
  assert.deepEqual(app.lead.choices.map((choice) => choice.hint), ['From Hue.', 'From Hue.', 'From Hue.',
    'From Google Home.', 'From Google Home.', 'From Google Home.', 'From Google Home.']);
  app.lead.choices.forEach((choice) => assert.equal(appSlots.showsIn(app, choice.id).length, 1,
    choice.id + ': one Show choice, the value itself'));
  assert.deepEqual([appSlots.everyDefault(HUE), appSlots.everyDefault(GOOGLE_HOME)], ['15', '15']);
});

test('each Show choice writes its own plugin\'s value, alone, and reads back', () => {
  assert.deepEqual([built('anyLight').text, pluginSlots.formatValues(built('anyLight').values)],
    ['{1}', HUE + '!home/home_lights/on!1']);
  assert.equal(pluginSlots.formatValues(built('roomLights').values), HUE + '!home/room_lights/on!1');
  assert.equal(pluginSlots.formatValues(built('locked').values), GOOGLE_HOME + '!home/device/locked!1');
  assert.equal(pluginSlots.formatValues(built('roomTemperature').values),
    GOOGLE_HOME + '!home/device/ambient_temperature!1');
  app.shows.forEach((show) => {
    const slot = built(show.id);
    assert.equal(appSlots.choiceOf(app, slot).show, show.id, show.id);
    assert.equal(appSlots.leadOf(app, slot), show.id, show.id + '\'s Show');
    assert.equal(appSlots.fits(app, slot.values), true, show.id + ': the app\'s');
  });
  assert.equal(appSlots.pluginOfSlot(app, built('locked')).name, 'Google Home', 'its Updates are Google Home\'s');
  assert.equal(appSlots.pluginOfSlot(app, built('light')).name, 'Hue');
  assert.equal(appSlots.pluginOfSlot(app, { values: [] }).name, 'Hue', 'none: the app\'s first');
});

test('a value is the Smart home\'s only where its plugin serves its item', () => {
  const value = (source, path) => ({ source, path, position: 1, id: '', name: '', format: '', decimals: '' });
  assert.equal(appSlots.ownsValue(app, value(HUE, 'home/light/on')), true);
  assert.equal(appSlots.ownsValue(app, value(GOOGLE_HOME, 'home/device/setpoint')), true);
  assert.equal(appSlots.ownsValue(app, value(HUE, 'home/device/on')), false, 'Hue serves no devices');
  assert.equal(appSlots.ownsValue(app, value(GOOGLE_HOME, 'home/light/on')), false);
  assert.equal(appSlots.ownsValue(app, value(appSlots.STOCKS, 'home/light/on')), false);
  const S = { [SLOT]: 'smartHome', [KEYS.text]: '{1}', [KEYS.values]: GOOGLE_HOME + '!home/device/on!2' };
  assert.equal(appSlots.leadOf(app, appSlots.slotOf(S, SLOT)), 'deviceOn', 'the 2nd device: still Device on');
  S[KEYS.text] = 'Lamp {1}';
  assert.equal(appSlots.leadOf(app, appSlots.slotOf(S, SLOT)), 'deviceOn',
    'a text of its own: the choice of its value\'s item, not Hue\'s Any light on');
  S[KEYS.values] = HUE + '!home/light/brightness!2';
  assert.equal(appSlots.leadOf(app, appSlots.slotOf(S, SLOT)), '', 'a light\'s brightness: no Show reads it, none');
  S[KEYS.values] = HUE + '!home/light/on!2~' + HUE + '!home/light/brightness!2';
  assert.equal(appSlots.leadOf(app, appSlots.slotOf(S, SLOT)), '', 'nor a light on with its brightness');
});

test('a Show picked of another item starts at its first entry: a room\'s place or id is no light\'s or device\'s', () => {
  /**
   * @param {string} show A Show choice's id. @param {Object} place The entry it shows.
   * @returns {Object} The slot it writes.
   */
  const at = (show, place) => Object.assign({ app: 'smartHome' }, appSlots.build(app, { show, place, decimals: '' }));
  const second = { position: 2, id: '', name: '' };
  const kitchen = { position: 0, id: 'room-3', name: 'Kitchen' };
  const lock = { position: 0, id: 'device-7', name: 'Front door' };
  assert.deepEqual(appSlots.choiceIn(app, at('roomLights', second), 'anyLight'),
    { show: 'anyLight', place: appSlots.FIRST, decimals: '' }, 'Any light on: the whole home\'s, one entry');
  assert.deepEqual(appSlots.choiceIn(app, at('roomLights', kitchen), 'anyLight').place, appSlots.FIRST);
  assert.deepEqual(appSlots.choiceIn(app, at('roomLights', kitchen), 'light').place, appSlots.FIRST,
    'a light: no room\'s id');
  assert.deepEqual(appSlots.choiceIn(app, at('light', second), 'roomLights').place, appSlots.FIRST,
    'a room: no light\'s place');
  assert.deepEqual(appSlots.choiceIn(app, at('roomLights', second), 'deviceOn').place, appSlots.FIRST,
    'Google Home\'s device: no Hue room\'s place');
  assert.deepEqual(appSlots.choiceIn(app, at('deviceOn', lock), 'locked').place, lock, 'the same device, locked');
  assert.deepEqual(appSlots.choiceIn(app, at('locked', second), 'roomTemperature').place, second,
    'the 2nd device still');
  const own = { app: 'smartHome', text: 'Lamp {1}', values: at('light', kitchen).values };
  assert.deepEqual(appSlots.choiceIn(app, own, 'light').place, kitchen, 'a text of its own: its light kept');
  assert.deepEqual(appSlots.choiceIn(app, own, 'deviceOn').place, appSlots.FIRST);
  const home = { app: 'smartHome', text: 'Home {1}', values: at('anyLight', second).values };
  assert.deepEqual(appSlots.choiceIn(app, home, 'anyLight').place, appSlots.FIRST,
    'the whole home: always its one entry, even from a text of its own at the 2nd');
  const station = appSlots.appOf('station');
  const module = Object.assign({ app: 'station' }, appSlots.build(station, { show: 'co2Short', place: second,
    decimals: '1' }));
  assert.deepEqual(appSlots.choiceIn(station, module, 'pressure').place, second,
    'the Weather station: one item, its 2nd module kept');
});

test('a slot starts on Any light on, or on the first value the phone\'s plugins serve', () => {
  assert.deepEqual(pluginSlots.formatValues(appSlots.startOf(app).values), HUE + '!home/home_lights/on!1');
  const onlyGoogleHome = (show) => show.plugin === GOOGLE_HOME;
  assert.equal(appSlots.startChoice(app, onlyGoogleHome).show, 'deviceOn');
  assert.deepEqual([appSlots.startOf(app, onlyGoogleHome).look, appSlots.startOf(app, onlyGoogleHome).icon],
    ['icon', 'switch'], 'an on or off value, on the Icon look with the Switch');
  assert.equal(appSlots.startChoice(app, () => false).show, 'anyLight', 'none served: the app\'s own start');
  assert.equal(appSlots.startChoice(appSlots.appOf('stock'), () => true).show, 'change', 'another app: its start');
});

test('the Smart home slot: its own place in the list, after Battery, without a head of its own', () => {
  const item = catalog.byCode('smartHome');
  assert.deepEqual([item.label, item.listLine, item.category, item.kind, item.boldKind, item.app, item.notAplite],
    ['Smart home', 'Lights and devices from Hue or Google Home', 'smarthome', catalog.KINDS.PLUGIN_TEXT, 'pluginValue',
      true, true]);
  assert.equal(catalog.editSheet('smartHome', SLOT), 'threshSmartHome:' + SLOT);
  const env = { color: true, platform: 'basalt', health: true, plugins: true, phoneBattery: true };
  const codes = catalog.slotOptions({}, env, { slotKey: SLOT, position: 'mid' }).map((o) => o[1]);
  const at = codes.indexOf('smartHome');
  assert.deepEqual([codes[at - 1], codes[at + 1]], ['phoneBattery', '__hdr_other'], 'between Battery and Other');
  assert.equal(codes.indexOf('__hdr_smarthome'), -1, 'a group of one: no head');
});
