'use strict';
// The Tide slot (tide.js, app-slots.js APPS tide): the Tide app's next high and low tide. Its Next
// row picks which tide (the next of either, or only high or only low tides) and its Show row how,
// each pair a Show choice that writes the slot's text and values. The next of either reads both
// tides and shows the one that comes first (soonerOf), as the watch writes it.
const test = require('node:test');
const assert = require('node:assert/strict');
const tide = require('../../../src/pkjs/status-bars/domain/tide.js');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const { reading } = require('../../helpers/plugin-host.js');

const MIN = 60 * 1000;
const NOW = new Date(2026, 11, 5, 14, 30).getTime();
const SLOT = 'statusTopMid';
const KEYS = catalog.pluginValueKeys(SLOT);
const T = tide.TIDE + '!tide/spot/';
/** High water in 2 h 12 min (16:42), low water in 8 h 20 min. */
const HIGH = reading({ short: '16:42', time: NOW + 132 * MIN });
const LOW = reading({ short: '22:50', time: NOW + 500 * MIN });

/**
 * @param {string[]} [values] The slot's values, as stored. @param {string} [text] Its text.
 * @returns {Object} Settings with SLOT holding the Tide.
 */
function holding(values, text) {
  const out = { [SLOT]: 'tide' };
  if (values) { out[KEYS.values] = values.join('~'); }
  if (text !== undefined) { out[KEYS.text] = text; }
  return out;
}

/**
 * What the watch shows of a Tide slot: what it draws (app-slots.js drawnOf), as baked, its marks
 * written out.
 * @param {Object} slot The slot. @param {Array<?Object>} readings Its values' readings.
 * @param {number} [now] Now.
 * @returns {string}
 */
function onWatch(slot, readings, now = NOW) {
  const drawn = appSlots.drawnOf(slot, readings, {}, now);
  return pluginText.expandMarks(pluginText.bakeSlot(drawn.slot, drawn.readings, catalog.CAPS.MID_TEXT_MAX, {}, now)
    .text, now);
}

test('the Tide: its plugin\'s item, read every 6 hours with no Updates card, Next before Show', () => {
  const app = appSlots.appOf('tide');
  assert.equal(tide.TIDE, 'a3b7c9d1-4e5f-6a8b-9c0d-1e2f3a4b5c6d', 'the Tide app\'s uuid, as its manifest has it');
  assert.deepEqual(app.plugins, [{ uuid: tide.TIDE, name: 'Tide' }]);
  assert.deepEqual(app.items, ['tide/spot']);
  assert.deepEqual([app.every, app.updates, app.pickBy], ['360', false, false],
    'read every 6 hours, and a minute after each tide it shows; no Select by: Tide has one spot');
  assert.equal(app.lead.label, 'Next');
  assert.deepEqual(app.lead.choices.map((choice) => choice.name), ['High or low tide', 'High tide', 'Low tide']);
  assert.deepEqual(appSlots.showsIn(app, 'either').map((show) => show.name),
    ['Tide and time left', 'Tide and time', 'Time left', 'Time'], 'the canvas\'s four, for each Next');
  assert.equal(app.shows.length, 12);
  assert.equal(new Set(app.shows.map((show) => show.id)).size, 12, 'each pair its own id');
  assert.equal(catalog.byCode('tide').category, 'weather', 'under Weather');
});

test('each pair of Next and Show writes its text and values, and reads back', () => {
  const app = appSlots.appOf('tide');
  const written = (lead, kind) => {
    const show = app.shows.find((one) => one.lead === lead && one.kind === kind);
    const built = appSlots.build(app, { show: show.id, place: appSlots.FIRST, decimals: '' });
    return [built.text, pluginSlots.formatValues(built.values)];
  };
  assert.deepEqual(written('either', 'wordLeft'), ['High {1} Low {2}', T + 'next_high!1!until~' + T + 'next_low!1!until']);
  assert.deepEqual(written('either', 'time'), ['{1} {2}', T + 'next_high!1!hm~' + T + 'next_low!1!hm']);
  assert.deepEqual(written('high', 'wordTime'), ['High {1}', T + 'next_high!1!hm']);
  assert.deepEqual(written('low', 'left'), ['{1}', T + 'next_low!1!until']);
  app.shows.forEach((show) => {
    const built = appSlots.build(app, { show: show.id, place: appSlots.FIRST, decimals: '' });
    const slot = Object.assign({ app: 'tide' }, built);
    assert.equal(appSlots.choiceOf(app, slot).show, show.id, show.id);
    assert.equal(appSlots.leadOf(app, slot), show.lead, show.id + '\'s Next');
  });
});

test('a slot that holds the Tide starts on the next of either tide, its word and the time until it, with the Tide icon', () => {
  const start = appSlots.slotOf(holding(), SLOT);
  assert.deepEqual([start.text, start.look, start.icon], ['High {1} Low {2}', 'both', 'tide']);
  assert.deepEqual(appSlots.readsOf(holding(), SLOT, start).map((read) => [read.source.key, read.every]),
    [[tide.TIDE + '/tide/spot/next_high', '360'], [tide.TIDE + '/tide/spot/next_low', '360']],
    'both tides, read together as their item is');
  assert.equal(onWatch(start, [HIGH, LOW]), 'High 2h12\'', 'the high tide comes first');
  assert.equal(onWatch(start, [Object.assign({}, HIGH, { time: NOW + 600 * MIN }), LOW]), 'Low 8h20\'');
  assert.equal(onWatch(start, [HIGH, LOW], NOW + 132 * MIN), 'High now', 'in its minute');
  assert.equal(onWatch(start, [HIGH, LOW], NOW + 133 * MIN), 'Low 6h07\'', 'then the next tide, without a read');
  assert.equal(onWatch(start, [null, LOW]), 'Low 8h20\'', 'only one tide read: that one');
  assert.equal(onWatch(start, [null, null]), '--');
  const time = appSlots.slotOf(holding([T + 'next_high!1!hm', T + 'next_low!1!hm'], '{1} {2}'), SLOT);
  assert.equal(onWatch(time, [HIGH, LOW]), '16:42', 'the time alone, of the next of either');
});

test('soonerOf: the tide still to come first, through its own minute; where both have passed, the later', () => {
  const at = (minutes) => reading({ time: NOW + minutes * MIN });
  assert.equal(tide.soonerOf([at(30), at(400)], NOW), 0);
  assert.equal(tide.soonerOf([at(400), at(30)], NOW), 1);
  assert.equal(tide.soonerOf([at(0), at(400)], NOW + 59 * 1000), 0, 'in its minute');
  assert.equal(tide.soonerOf([at(0), at(400)], NOW + MIN), 1, 'past it');
  assert.equal(tide.soonerOf([at(-400), at(-30)], NOW), 1, 'both past: the later');
  assert.equal(tide.soonerOf([null, at(30)], NOW), 1);
  assert.equal(tide.soonerOf([reading({ short: 'x' }), null], NOW), -1, 'no time: none');
});

test('Next: a slot\'s choice, read from its values where its own text makes none; another Next keeps the kind', () => {
  const app = appSlots.appOf('tide');
  const own = appSlots.slotOf(holding([T + 'next_low!1!until'], 'Ebb in {1}'), SLOT);
  assert.equal(appSlots.choiceOf(app, own).show, '', 'a text of its own, as one moved from a Plugin value slot keeps');
  assert.equal(appSlots.leadOf(app, own), 'low', 'its values read the low tide');
  assert.equal(onWatch(own, [LOW]), 'Ebb in 8h20\'', 'drawn as it is');
  const both = appSlots.slotOf(holding([T + 'next_high!1!until', T + 'next_low!1!until'], '{2} {1}'), SLOT);
  assert.equal(appSlots.leadOf(app, both), 'either');
  assert.equal(onWatch(both, [HIGH, LOW]), '8h20\' 2h12\'', 'its own text shows both');
  const named = appSlots.slotOf(holding([T + 'name!1', T + 'next_high!1!hm'], '{1} {2}'), SLOT);
  assert.equal(appSlots.leadOf(app, named), '', 'the spot\'s name and the high tide: no Next reads them, none');
  const time = appSlots.slotOf(holding([T + 'next_high!1!hm'], 'High {1}'), SLOT);
  assert.equal(appSlots.choiceIn(app, time, 'low').show, 'lowWordTime', 'the same kind, of the low tide');
  assert.equal(appSlots.choiceIn(app, time, 'either').show, 'wordTime');
  assert.equal(appSlots.choiceIn(app, own, 'high').show, 'highWordLeft', 'none of its kinds: the first');
  assert.equal(appSlots.choiceIn(app, own, 'nope').show, '', 'a Next it does not have');
  assert.equal(appSlots.leadOf(appSlots.appOf('stock'), appSlots.slotOf({ [SLOT]: 'stock' }, SLOT)), '',
    'an app without the row');
});
