'use strict';
// The Weather station slot (station.js, app-slots.js APPS station): a reading of the user's
// Netatmo station. Its Reading row picks which (temperature, CO₂, air pressure, …) and its Show row
// how (with its unit, without it, or short for a reading that reaches 1,000), each pair a Show
// choice that writes the slot's text and values. A slot starts on CO₂ shown short; a reading picked
// starts on its own way: air pressure with its unit. The Decimals row's digits are the short form's.
const test = require('node:test');
const assert = require('node:assert/strict');
const station = require('../../../src/pkjs/status-bars/domain/station.js');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const knownValues = require('../../../src/pkjs/status-bars/domain/known-values.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const { reading } = require('../../helpers/plugin-host.js');

const NOW = new Date(2026, 11, 5, 14, 30).getTime();
const SLOT = 'statusTopMid';
const KEYS = catalog.pluginValueKeys(SLOT);
const N = station.NETATMO + '!weather/netatmo/';
const CO2 = reading({ short: '1240 ppm', number: 1240, unit: 'ppm' });
const PRESSURE = reading({ short: '1013.2 hPa', number: 1013.2, unit: 'hPa' });
const app = appSlots.appOf('station');

/**
 * @param {string} show A Show choice's id. @param {string} [decimals] The Decimals row's choice.
 * @returns {Object} The slot it writes.
 */
function built(show, decimals = '1') {
  return Object.assign({ app: 'station' }, appSlots.build(app, { show, place: appSlots.FIRST, decimals }));
}

/**
 * @param {Object} slot The slot. @param {?Object} one Its value's reading.
 * @returns {string} What the watch shows of it, as baked.
 */
function onWatch(slot, one) {
  return pluginText.bakeSlot(slot, [one], catalog.CAPS.MID_TEXT_MAX, {}, NOW).text;
}

test('the Weather station: Netatmo Weather\'s item, read every 15 minutes, Reading before Show', () => {
  assert.equal(station.NETATMO, 'e85a04a2-6c15-4486-8ae3-2808fb447e3a', 'Netatmo Weather\'s uuid, as its manifest has it');
  assert.deepEqual(app.plugins, [{ uuid: station.NETATMO, name: 'Netatmo Weather' }]);
  assert.deepEqual(app.items, ['weather/netatmo']);
  assert.deepEqual([app.look, app.every, app.pickBy, app.updates], ['text', '15', false, undefined],
    'the Text look, read every 15 minutes with an Updates card; no Select by: each reading comes from the first '
    + 'module that measures it');
  assert.equal(app.lead.label, 'Reading');
  assert.deepEqual(app.lead.choices.map((choice) => choice.name), ['Temperature', 'Humidity', 'CO₂', 'Air pressure',
    'Rain in the last hour', 'Rain today', 'Today\'s high', 'Today\'s low']);
  app.lead.choices.forEach((choice) => assert.equal(knownValues.nameOf('weather', 'netatmo', choice.id), choice.name,
    choice.id + ': named as Add values names it'));
  assert.deepEqual(app.lead.choices.map((choice) => choice.hint), [
    'From your station\'s outdoor module, where it has one.', 'From your station\'s outdoor module, where it has one.',
    'From your station\'s indoor module.', 'From your station\'s indoor module.', 'From your station\'s rain gauge.',
    'From your station\'s rain gauge.', 'From your station\'s outdoor module, where it has one.',
    'From your station\'s outdoor module, where it has one.']);
  assert.deepEqual(appSlots.showsIn(app, 'co2').map((show) => show.name), ['With its unit', 'Without its unit', 'Short'],
    'the canvas\'s three for CO₂');
  assert.deepEqual(appSlots.showsIn(app, 'temperature').map((show) => show.name), ['With its unit', 'Without its unit'],
    'short only for a reading that reaches 1,000');
  assert.deepEqual(appSlots.showsIn(app, 'pressure').map((show) => show.name), ['With its unit', 'Without its unit',
    'Short']);
  assert.equal(new Set(app.shows.map((show) => show.id)).size, app.shows.length, 'each pair its own id');
  assert.equal(catalog.byCode('station').category, 'weather', 'under Weather');
  assert.equal(catalog.byCode('station').listLine, 'From Netatmo Weather');
});

test('a slot starts on CO₂ shown short, one digit after the point, as the canvas draws it', () => {
  const start = appSlots.build(app, appSlots.startChoice(app));
  assert.deepEqual([start.text, pluginSlots.formatValues(start.values)], ['CO2 {1}', N + 'co2!1!short!1']);
  assert.equal(onWatch(Object.assign({ app: 'station' }, start), CO2), 'CO2 1.2k');
});

test('each pair of Reading and Show writes its text and values, and reads back', () => {
  assert.deepEqual([built('co2Unit').text, pluginSlots.formatValues(built('co2Unit').values)], ['CO2 {1}', N + 'co2!1']);
  assert.deepEqual(pluginSlots.formatValues(built('co2Bare').values), N + 'co2!1!bare');
  assert.deepEqual([built('temperatureUnit').text, pluginSlots.formatValues(built('temperatureUnit').values)],
    ['{1}', N + 'temperature!1'], 'a reading whose unit says it has no word before it');
  assert.equal(onWatch(built('co2Unit'), CO2), 'CO2 1240 ppm');
  assert.equal(onWatch(built('co2Bare'), CO2), 'CO2 1240');
  assert.equal(onWatch(built('co2Short', '0'), CO2), 'CO2 1k');
  assert.equal(onWatch(built('co2Short', '2'), CO2), 'CO2 1.24k');
  assert.equal(onWatch(built('pressureUnit'), PRESSURE), '1013.2 hPa', 'as Netatmo Weather sends it');
  app.shows.forEach((show) => {
    const slot = built(show.id);
    assert.equal(appSlots.choiceOf(app, slot).show, show.id, show.id);
    assert.equal(appSlots.leadOf(app, slot), show.lead, show.id + '\'s Reading');
  });
});

test('a Reading picked starts on its own way: air pressure with its unit, CO₂ short; Decimals only for the short form', () => {
  const short = built('co2Short');
  assert.equal(appSlots.choiceIn(app, short, 'pressure').show, 'pressureUnit', 'air pressure reads better whole');
  assert.equal(appSlots.choiceIn(app, built('pressureBare'), 'co2').show, 'co2Short', 'CO₂ starts short');
  assert.equal(appSlots.choiceIn(app, short, 'humidity').show, 'humidityUnit');
  assert.equal(appSlots.choiceIn(app, built('co2Short', '2'), 'pressure').decimals, '2', 'the digits kept for later');
  assert.equal(appSlots.takesDecimals(app, short.values[0]), true, 'the short form takes the Decimals row\'s digits');
  assert.equal(appSlots.takesDecimals(app, built('co2Unit').values[0]), false, 'with its unit: as sent');
  assert.equal(appSlots.takesDecimals(app, built('co2Bare').values[0]), false);
  assert.equal(appSlots.choiceOf(app, built('co2Short', '2')).decimals, '2');
});

test('a slot holding the station keeps the values a Show choice writes; anything else is its own', () => {
  const S = { [SLOT]: 'station', [KEYS.text]: 'CO2 {1}', [KEYS.values]: N + 'co2!1!short!1' };
  assert.equal(appSlots.choiceOf(app, appSlots.slotOf(S, SLOT)).show, 'co2Short');
  S[KEYS.text] = 'Air {1}';
  assert.equal(appSlots.choiceOf(app, appSlots.slotOf(S, SLOT)).show, '', 'a text of its own: no Show choice');
  assert.equal(appSlots.leadOf(app, appSlots.slotOf(S, SLOT)), 'co2', 'its Reading: the one its value reads');
  S[KEYS.text] = '{1} {2}';
  S[KEYS.values] = N + 'temperature!1~' + N + 'humidity!1';
  assert.equal(appSlots.leadOf(app, appSlots.slotOf(S, SLOT)), '', 'two readings, which no Reading reads: none');
});
