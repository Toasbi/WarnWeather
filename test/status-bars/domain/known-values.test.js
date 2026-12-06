'use strict';
// The plugin values WarnWeather knows (known-values.js): their names, the ones it supports (those
// with a start) and the Look and the icon a slot starts on for each. How the Value row lists them
// is plugin-value-page.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');
const known = require('../../../src/pkjs/status-bars/domain/known-values.js');
const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');

/** Values each read from a plugin known for them, which WarnWeather supports. */
const SUPPORTED = [['phone', 'phone_state', 'cell'], ['weather', 'location', 'precipitation'],
  ['calendar', 'event', 'starts_at'], ['muninn', 'stats', 'batteryLife'], ['home', 'room_lights', 'on'],
  ['weather', 'netatmo', 'pressure'], ['weather', 'netatmo', 'temperature'], ['finance', 'stock', 'price'],
  ['tide', 'spot', 'next_high'], ['tide', 'spot', 'state']];

test('a value is known by its source\'s category and item and its property, all three', () => {
  assert.equal(known.nameOf('weather', 'location', 'precipitation'), 'Chance of precipitation');
  assert.equal(known.nameOf('garden', 'bed', 'precipitation'), null, 'another source\'s');
  assert.equal(known.nameOf('weather', 'location', 'hasOwnProperty'), null, 'no name of the table\'s own');
  assert.equal(known.nameOf('muninn', 'stats', 'daysRemaining'), 'Days left', 'a raw value with a name of its own');
  assert.equal(known.startOf('muninn', 'stats', 'daysRemaining'), null, 'which the Watch battery slot shows');
  SUPPORTED.forEach((v) => assert.notEqual(known.startOf(...v), null, v.join('/')));
});

test('the phone\'s Wi-Fi and mobile data are no longer supported, but keep their names', () => {
  assert.deepEqual(['wifi', 'mobile_data'].map((p) => [known.supports('phone', 'phone_state', p),
    known.startOf('phone', 'phone_state', p)]), [[false, null], [false, null]],
  'Add value leads the Phone to its slot of its own: no preset of them, no Look or icon to start on');
  assert.equal(known.nameOf('phone', 'phone_state', 'wifi'), 'Wi-Fi', 'a slot that holds it names it as before');
  assert.equal(known.nameOf('phone', 'phone_state', 'mobile_data'), null, 'its property reads Mobile data by itself');
  assert.equal(known.nameOf('phone', 'phone_state', 'cell'), 'Network type');
});

test('supports names the values WarnWeather supports, by all three parts', () => {
  SUPPORTED.forEach((v) => assert.equal(known.supports(...v), true, v.join('/')));
  assert.equal(known.supports('muninn', 'stats', 'daysRemaining'), false, 'a raw value with a name of its own');
  assert.equal(known.supports('garden', 'bed', 'precipitation'), false, 'another source\'s');
  assert.equal(known.supports('weather', 'location', 'hasOwnProperty'), false, 'nothing of the table\'s own');
});

test('none of what changes by the minute, nor what WarnWeather draws itself, is supported', () => {
  [['phone', 'phone_state', 'battery_level'], ['music', 'track', 'title'],
    ['weather', 'location', 'temperature'], ['weather', 'location', 'condition'], ['weather', 'location', 'uv_index'],
    ['weather', 'location', 'wind_speed'], ['weather', 'location', 'sunrise'],
    ['weather', 'netatmo', 'wind_speed'], ['weather', 'netatmo', 'noise'], ['weather', 'netatmo', 'rain']].forEach((v) =>
    assert.equal(known.startOf(...v), null, v.join('/')));
});

test('a weather station\'s own readings are supported, and a share price, the owner\'s call', () => {
  assert.equal(known.nameOf('weather', 'netatmo', 'temperature'), 'Temperature');
  assert.equal(known.nameOf('weather', 'netatmo', 'co2'), 'CO\u2082');
  assert.equal(known.nameOf('weather', 'netatmo', 'rain_1h'), 'Rain in the last hour');
  assert.equal(known.nameOf('weather', 'netatmo', 'battery'), 'Module battery', 'a raw value: the module\'s, not the watch\'s');
  assert.equal(known.startOf('weather', 'netatmo', 'battery'), null);
  assert.equal(known.nameOf('finance', 'stock', 'price'), 'Share price');
  assert.equal(known.nameOf('finance', 'stock', 'day_change_percent'), 'Today\'s change in %');
  assert.equal(known.nameOf('finance', 'stock', 'day_change'), 'Today\'s change', 'raw, in money');
});

test('Tide\'s times are named as its estimates, and start beside the tide; its level changes too often', () => {
  assert.match(known.nameOf('tide', 'spot', 'next_high'), /^Next high tide .*estimate/);
  assert.match(known.nameOf('tide', 'spot', 'next_low'), /^Next low tide .*estimate/);
  ['next_high', 'next_low', 'state'].forEach((p) =>
    assert.deepEqual(known.startOf('tide', 'spot', p), { look: 'both', icon: 'tide' }, p));
  assert.equal(known.nameOf('tide', 'spot', 'level'), 'Tide level');
  assert.equal(known.startOf('tide', 'spot', 'level'), null, 'a raw value: a percent or so every four minutes');
});

test('each start is a Look and an icon the slot has, and an icon alone only one that turns', () => {
  Object.keys(known.SUPPORTED).map((key) => key.split('/')).forEach((v) => {
    assert.equal(v.length, 3, v.join('/'));
    const start = known.startOf(...v);
    assert.ok(start.look === undefined || pluginValues.LOOKS.includes(start.look), v.join('/'));
    assert.ok(start.icon === undefined || Object.keys(pluginValues.ICON_FORMS).includes(start.icon), v.join('/'));
    assert.ok(start.look !== 'icon' || pluginValues.turns(start.icon), v.join('/'));
  });
  assert.deepEqual(known.startOf('home', 'light', 'on'), { look: 'icon', icon: 'switch' });
  assert.deepEqual(known.startOf('weather', 'location', 'precipitation'), { look: undefined, icon: undefined },
    'the text alone, where any slot starts');
});

// Add values' presets (presetsOf): a pair first where an item has both its values (PAIRS), then a
// preset for each value WarnWeather supports that the item has, in SUPPORTED's order, each with
// the digits it shows; a value that says little alone (the ticker) only in a pair.
const STOCK = ['ticker', 'name', 'price', 'day_change', 'day_change_percent'];

test('presetsOf: Stocks\' pairs, then its share price and its change, each shown with the digits it suits', () => {
  assert.deepEqual(known.presetsOf('finance', 'stock', STOCK), [
    { id: 'ticker+day_change_percent', name: 'Ticker and today\'s change',
      values: [{ property: 'ticker', decimals: '' }, { property: 'day_change_percent', decimals: '1' }] },
    { id: 'ticker+price', name: 'Ticker and share price',
      values: [{ property: 'ticker', decimals: '' }, { property: 'price', decimals: '0' }] },
    { id: 'price', name: 'Share price', values: [{ property: 'price', decimals: '0' }] },
    { id: 'day_change_percent', name: 'Today\'s change in %', values: [{ property: 'day_change_percent', decimals: '1' }] }]);
  assert.equal(known.nameOf('finance', 'stock', 'ticker'), 'Ticker');
  assert.equal(known.supports('finance', 'stock', 'ticker'), true, 'a preset\'s value is a supported one');
});

test('the calendar\'s values are named for what they show, their presets for the next event they take', () => {
  assert.deepEqual(['name', 'starts_at', 'ends_at', 'calendar'].map((p) => known.nameOf('calendar', 'event', p)),
    ['Name', 'Starts', 'Ends', 'Calendar name'], 'the event is the place\'s that the row names beside them, and '
      + 'the calendar the event is in says so beside the event\'s Name');
  assert.deepEqual(known.presetsOf('calendar', 'event', ['name', 'starts_at']).map((p) => p.name),
    ['Next event and its start', 'Next event', 'Next event\'s start'], 'a preset shows no place beside it');
});

test('presetsOf: a pair only where the item has both values; a value it has not, never', () => {
  assert.deepEqual(known.presetsOf('finance', 'stock', ['ticker', 'price']).map((p) => p.id), ['ticker+price', 'price']);
  assert.deepEqual(known.presetsOf('calendar', 'event', ['name', 'starts_at']).map((p) => p.name),
    ['Next event and its start', 'Next event', 'Next event\'s start']);
  assert.deepEqual(known.presetsOf('phone', 'phone_state', ['cell', 'wifi', 'battery_level']).map((p) => p.id),
    ['cell'], 'the battery changes by the minute, and Wi-Fi is no preset');
  assert.deepEqual(known.presetsOf('garden', 'bed', ['precipitation']), [], 'another source\'s: no preset');
  assert.deepEqual(known.presetsOf('weather', 'location', ['hasOwnProperty']), []);
});

test('presetsOf: every value WarnWeather supports is a preset of its own, but the ones offered only in a pair', () => {
  Object.keys(known.SUPPORTED).forEach((key) => {
    const [category, item, property] = key.split('/');
    const own = known.presetsOf(category, item, [property]).filter((p) => p.id === property);
    assert.equal(own.length, known.SUPPORTED[key].alone === false ? 0 : 1, key);
  });
});
