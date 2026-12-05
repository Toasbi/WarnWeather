'use strict';
// The app slots (app-slots.js): a slot of its own for each app WarnWeather supports, each a Plugin
// value slot with its app fixed. What a slot that holds an app shows (slotOf: its values, else the
// app's start), the choices its dialog writes and reads back (build, choiceOf), and how often its
// app's plugin is read (everyFor, everyDefault), and the slot of its own a plugin's app has (ownSlotOf).
const test = require('node:test');
const assert = require('node:assert/strict');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');

const STOCKS = appSlots.STOCKS;
const CALENDAR = require('../../../src/pkjs/status-bars/domain/next-event.js').CALENDAR;
const SLOT = 'statusTopMid';
const KEYS = catalog.pluginValueKeys(SLOT);
const PHONE = '00000000-0000-0000-0001-000000000001';
const TICKER = STOCKS + '!finance/stock/ticker!1';
const CHANGE = STOCKS + '!finance/stock/day_change_percent!1!!1';
const PRICE = STOCKS + '!finance/stock/price!1!!0';
const BATTERY = PHONE + '!phone/phone_state/battery_level!1';

/**
 * @param {string} code The slot's item. @param {string[]} [values] Its values, as stored.
 * @param {Object} [more] More settings.
 * @returns {Object} Settings with the slot holding the item and values.
 */
function holding(code, values, more) {
  const out = Object.assign({ [SLOT]: code }, more);
  if (values) { out[KEYS.values] = values.join('~'); }
  return out;
}

test('the apps: the Stock slot, Stocks\' item and its Show choices', () => {
  assert.deepEqual(appSlots.codes(), ['station', 'tide', 'nextEvent', 'smartHome', 'stock'], 'in the catalog\'s order');
  assert.equal(appSlots.appOf('pluginValue'), null, 'the Plugin value is no app\'s slot');
  assert.equal(appSlots.appOf('temp'), null);
  assert.equal(appSlots.appOf(undefined), null);
  const app = appSlots.appOf('stock');
  assert.equal(STOCKS, '2c4b7f10-9a3d-4e6b-8f21-5d0c7e9a1b34', 'the Stocks app\'s uuid, as its manifest has it');
  assert.deepEqual(app.plugins, [{ uuid: STOCKS, name: 'Stocks' }]);
  assert.deepEqual(app.items, ['finance/stock']);
  assert.deepEqual(app.shows.map((show) => show.name), ['Ticker and today\'s change', 'Ticker and share price',
    'Share price', 'Today\'s change'], 'the canvas\'s four, the first the start');
  assert.equal(app.every, '15', 'Updates every 15 minutes');
  assert.equal(catalog.byCode('stock').app, true);
});

test('a slot that holds an app with none of its values shows its start: the first Show at the first entry', () => {
  const start = appSlots.slotOf(holding('stock'), SLOT);
  assert.equal(start.app, 'stock');
  assert.equal(start.text, '{1} {2}');
  assert.equal(start.look, 'text', 'the text alone, as the canvas starts it');
  assert.equal(pluginSlots.formatValues(start.values), [TICKER, CHANGE].join('~'),
    'the ticker and today\'s change, of the first stock, one digit after the point');
  assert.equal(appSlots.needsStart(holding('stock'), SLOT), true);
  const other = appSlots.slotOf(holding('stock', [BATTERY], { [KEYS.text]: 'x {1}', [KEYS.look]: 'icon' }), SLOT);
  assert.equal(other.text, '{1} {2}', 'another plugin\'s values left by a Plugin value: the start');
  assert.equal(other.look, 'text');
  assert.equal(appSlots.needsStart(holding('stock', [TICKER, BATTERY]), SLOT), true, 'one of another plugin\'s');
});

test('a slot that holds an app with values all of it keeps them, its text, Look and icon', () => {
  const S = holding('stock', [PRICE], { [KEYS.text]: 'Share {1}', [KEYS.look]: 'both', [KEYS.icon]: 'flag' });
  const slot = appSlots.slotOf(S, SLOT);
  assert.deepEqual([slot.text, slot.look, slot.icon, slot.app], ['Share {1}', 'both', 'flag', 'stock']);
  assert.equal(pluginSlots.formatValues(slot.values), PRICE);
  assert.equal(appSlots.needsStart(S, SLOT), false);
  const pv = appSlots.slotOf(holding('pluginValue', [BATTERY]), SLOT);
  assert.equal(pv.app, undefined, 'a Plugin value slot as its settings keep it');
  assert.equal(pluginSlots.formatValues(pv.values), BATTERY);
  assert.equal(appSlots.needsStart(holding('pluginValue'), SLOT), false);
  assert.equal(appSlots.fits(appSlots.appOf('stock'), []), false, 'no values: none of the app\'s');
});

test('each Show choice writes its text and values, and reads back, at a place in the list or an exact item', () => {
  const app = appSlots.appOf('stock');
  const places = [appSlots.FIRST, { position: 3, id: '', name: '' }, { position: 0, id: 'MSFT', name: 'Microsoft' }];
  app.shows.forEach((show) => places.forEach((place) => ['0', '2'].forEach((decimals) => {
    const built = appSlots.build(app, { show: show.id, place, decimals });
    const choice = appSlots.choiceOf(app, Object.assign({ app: 'stock' }, built));
    const takes = show.values.some((v) => v.decimals === true);
    assert.deepEqual(choice, { show: show.id, place, decimals: takes ? decimals : app.decimals.start },
      show.id + ' at ' + JSON.stringify(place) + ' with ' + decimals);
  })));
  const change = appSlots.build(app, { show: 'change', place: { position: 0, id: 'MSFT', name: 'Microsoft' },
    decimals: '2' });
  assert.equal(pluginSlots.formatValues(change.values), STOCKS + '!finance/stock/ticker!=MSFT=Microsoft~'
    + STOCKS + '!finance/stock/day_change_percent!=MSFT=Microsoft!!2');
  assert.equal(appSlots.build(app, { show: 'nope', place: appSlots.FIRST, decimals: '1' }).text, '{1} {2}',
    'one it does not know: the first');
  assert.deepEqual(appSlots.choiceOf(app, { text: '{2} ({1})', values: change.values }),
    { show: '', place: { position: 0, id: 'MSFT', name: 'Microsoft' }, decimals: '2' },
    'a text of its own, as one moved from a Plugin value slot keeps: no Show choice');
});

test('the Decimals row: the values that take it, and the digits they hold, As sent kept', () => {
  const app = appSlots.appOf('stock');
  const values = (stored) => pluginSlots.valuesOf(stored);
  assert.equal(appSlots.takesDecimals(app, values(CHANGE)[0]), true, 'today\'s change');
  assert.equal(appSlots.takesDecimals(app, values(PRICE)[0]), false, 'the price, which every choice shows whole');
  assert.equal(appSlots.takesDecimals(app, values(BATTERY)[0]), false, 'another plugin\'s');
  assert.equal(appSlots.takesDecimals(app, null), false);
  assert.equal(appSlots.decimalsOf(app, values([TICKER, CHANGE].join('~'))), '1');
  assert.equal(appSlots.decimalsOf(app, values(STOCKS + '!finance/stock/day_change_percent!1')), '',
    'As sent, as a value moved from a Plugin value slot may keep it');
  assert.equal(appSlots.decimalsOf(app, values(PRICE)), '1', 'none that takes it: where the row starts');
});

test('Updates: an app\'s plugin is read at its app\'s where none is set, in any slot; the setting wins', () => {
  const stock = appSlots.slotOf(holding('stock'), SLOT);
  const ticker = stock.values[0];
  assert.equal(appSlots.everyDefault(STOCKS), '15');
  assert.equal(appSlots.everyDefault(STOCKS.toUpperCase()), '15', 'in either case');
  assert.equal(appSlots.everyDefault(PHONE), '60', 'any other plugin\'s: every hour');
  assert.equal(appSlots.everyFor(holding('stock'), stock, ticker), '15');
  assert.equal(appSlots.everyFor(holding('stock', null, { [pluginSlots.EVERY_KEY]: STOCKS + '=60' }), stock, ticker),
    '60', 'the plugin\'s Updates, one setting for every slot');
  const pv = appSlots.slotOf(holding('pluginValue', [PRICE]), SLOT);
  assert.equal(appSlots.everyFor(holding('pluginValue', [PRICE]), pv, pv.values[0]), '15',
    'a Plugin value slot that reads Stocks reads it as often');
  assert.equal(appSlots.everyFor({}, pv, pluginSlots.valuesOf(BATTERY)[0]), undefined, 'another plugin: the default');
  assert.deepEqual(appSlots.readsOf(holding('stock'), SLOT, stock).map((read) => [read.slotKey, read.source.key,
    read.every]), [[SLOT, STOCKS + '/finance/stock/ticker', '15'], [SLOT, STOCKS + '/finance/stock/day_change_percent',
    '15']], 'a read for each value, of its source');
});

test('Updates: Tide, whose slot has no Updates row, is read every 6 hours in any slot, whatever Updates is set', () => {
  const TIDE = require('../../../src/pkjs/status-bars/domain/tide.js').TIDE;
  const set = { [pluginSlots.EVERY_KEY]: TIDE + '=15~' + STOCKS + '=30' };
  const tide = appSlots.slotOf(holding('tide', null, set), SLOT);
  const pv = appSlots.slotOf(holding('pluginValue', [TIDE + '!tide/spot/next_low!1', PRICE], set), SLOT);
  assert.equal(appSlots.fixedEvery(TIDE), '360');
  assert.equal(appSlots.fixedEvery(TIDE.toUpperCase()), '360', 'in either case');
  assert.equal(appSlots.fixedEvery(STOCKS), null, 'an app whose slot has an Updates row');
  assert.equal(appSlots.fixedEvery(PHONE), null, 'no app\'s plugin');
  assert.deepEqual(appSlots.readsOf(holding('tide', null, set), SLOT, tide).map((read) => read.every), ['360', '360'],
    'its slot: the Updates set for Tide goes unread');
  assert.deepEqual(appSlots.readsOf(holding('pluginValue', null, set), SLOT, pv).map((read) => read.every),
    ['360', '30'], 'a Plugin value slot: Tide as its slot reads it, Stocks at its Updates');
});

test('what a slot draws of its reads is the slot and their readings', () => {
  const slot = appSlots.slotOf(holding('stock'), SLOT);
  const readings = [{ short: 'AAPL' }, null];
  assert.deepEqual(appSlots.drawnOf(slot, readings, {}, 0), { slot, readings });
});

test('the Next event slot: the Calendar\'s item, read whole once for the slot, its event picked as it draws', () => {
  const app = appSlots.appOf('nextEvent');
  assert.equal(CALENDAR, '00000000-0000-0000-0001-000000000004', 'the Pebble app\'s own Calendar');
  assert.deepEqual(app.plugins, [{ uuid: CALENDAR, name: 'Calendar' }]);
  assert.deepEqual(app.items, ['calendar/event']);
  assert.deepEqual(app.shows.map((show) => show.name), ['Name and time left', 'Name and start time', 'Time left', 'Name'],
    'the canvas\'s four, the first the start');
  assert.equal(app.every, undefined, 'no Updates: the Pebble app pushes its events');
  assert.equal(app.pickBy, false, 'no Select by: the event is the slot\'s pick');
  assert.equal(catalog.byCode('nextEvent').category, 'datelocation', 'with the date and the place');
  const start = appSlots.slotOf(holding('nextEvent'), SLOT);
  assert.deepEqual([start.text, start.look, start.icon], ['{1} {2}', 'both', 'calendar']);
  assert.equal(pluginSlots.formatValues(start.values), CALENDAR + '!calendar/event/name!1~' + CALENDAR
    + '!calendar/event/starts_at!1!until', 'the name and the time until it starts');
  const readsOfIt = appSlots.readsOf(holding('nextEvent'), SLOT, start);
  assert.deepEqual(readsOfIt.map((read) => [read.slotKey, read.source.key, read.source.list, read.every]),
    [[SLOT, CALENDAR + '*/calendar/event/name', ['name', 'starts_at', 'ends_at', 'all_day', 'calendar'], undefined]],
    'one read of the whole list, whatever the slot shows of it');
  assert.equal(appSlots.listSourceOf(app).key, readsOfIt[0].source.key);
  assert.deepEqual([appSlots.readsWhole(CALENDAR, 'calendar', 'event'),
    appSlots.readsWhole(CALENDAR.toUpperCase(), 'calendar', 'event'), appSlots.readsWhole(CALENDAR, 'calendar', 'task'),
    appSlots.readsWhole(STOCKS, 'finance', 'stock'), appSlots.readsWhole(PHONE, 'calendar', 'event')],
  [true, true, false, false, false], 'its item, read whole, in either case; no other item, nor another app\'s');
  const now = Date.UTC(2026, 11, 5, 12, 0);
  const list = { list: [{ id: '0', values: { name: { short: 'Dentist', time: null, number: null, unit: null,
    state: null, long: null }, starts_at: { short: '12:30', time: now + 30 * 60000, number: null, unit: null,
    state: null, long: null } } }] };
  assert.deepEqual(appSlots.drawnOf(start, [list], {}, now).readings.map((r) => r.short), ['Dentist', '12:30'],
    'the event it picks, by the time');
  assert.deepEqual(appSlots.drawnOf(start, [list], {}, now + 31 * 60000).slot.text, '', 'once it is over: none');
});

test('the slot of its own a plugin\'s app has, which Add value leads to: an app slot, or a battery\'s', () => {
  const listed = (uuid, category, item) => ({ uuid, name: 'x', items: [{ category, item, properties: ['p'] }] });
  assert.deepEqual([listed(STOCKS.toUpperCase(), 'finance', 'stock'), listed(CALENDAR, 'calendar', 'event'),
    listed('e85a04a2-6c15-4486-8ae3-2808fb447e3a', 'weather', 'netatmo'),
    listed('6f9c1a44-3d1e-4b8a-9c2f-0d5e7a1b3c40', 'home', 'light'),
    listed('d93ea4f2-6bb2-4f51-a766-29dbe481c170', 'home', 'device'),
    listed('a3b7c9d1-4e5f-6a8b-9c0d-1e2f3a4b5c6d', 'tide', 'spot')].map(appSlots.ownSlotOf),
  ['stock', 'nextEvent', 'station', 'smartHome', 'smartHome', 'tide'], 'an app slot\'s app, by its plugin, in either case');
  assert.equal(appSlots.ownSlotOf(listed('d008a08a-6e34-4cc4-98dc-bae02ce5e087', 'muninn', 'stats')), 'battery',
    'Muninn: the Watch battery, which shows its days left');
  assert.equal(appSlots.ownSlotOf(listed(PHONE, 'phone', 'phone_state')), 'phoneBattery', 'the phone\'s state');
  assert.deepEqual([listed('5a0c4e11-0000-4000-8000-000000000001', 'finance', 'stock'),
    listed('00000000-0000-0000-0001-000000000002', 'weather', 'location'),
    listed('50e9ef12-a5ab-4369-a3b5-3447bfba5151', 'activity', 'session'), null].map(appSlots.ownSlotOf),
  [null, null, null, null], 'another app\'s stocks, a weather plugin, a countdown\'s app: none');
});
