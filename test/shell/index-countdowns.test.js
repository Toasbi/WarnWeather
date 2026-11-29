// test/shell/index-countdowns.test.js
//
// The countdown alerts in the real index.js (docs/adr/0010): on a watch that shows countdowns,
// a countdown's plugin is read at the start, and what it heard goes to the watch in a message
// of its own (outbox.sendCountdowns) once the channel is free. A watch that shows none reads
// nothing for them and is sent none.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootIndex, HARNESS_NOW } = require('../helpers/index-harness.js');
const plugins = require('../../src/pkjs/alerts/domain/countdown-plugins.js');

const FLIGHTS = plugins.kindOf('flights').plugin;
const EMERY = { platform: 'emery', model: 'qemu_platform_emery', language: 'en' };

/**
 * Boot with a Pebble app that reads plugins: each subscription is kept for the test to answer.
 * @param {Object} t The test. @param {Object} watchInfo The watch.
 * @returns {{h: Object, subs: Array<Object>}} The harness, and each subscription's config.
 */
function bootWithPlugins(t, watchInfo) {
  const h = bootIndex(t, { watchInfo: watchInfo, settings: { countdownList: 'flights' } });
  const subs = [];
  global.Pebble.subscribeToSource = (config) => { subs.push(config); return { unsubscribe: () => {} }; };
  h.start();
  return { h: h, subs: subs };
}

/** @param {Object} dict An AppMessage. @returns {boolean} Whether it carries countdown entries. */
function isCountdowns(dict) {
  return Object.prototype.hasOwnProperty.call(dict, 'COUNTDOWN_ENTRIES_UINT8');
}

test('on emery: a flight heard is sent to the watch in a message of its own', (t) => {
  const { h, subs } = bootWithPlugins(t, EMERY);
  const flight = subs.filter((config) => config.plugin === FLIGHTS);
  assert.equal(flight.length, 1, 'read at the start');
  flight[0].onData({ pluginUuid: FLIGHTS, instances: [{ instanceId: 'LX318', properties: {
    departs_at: { timestamp: { value: (HARNESS_NOW + 2 * 3600 * 1000) / 1000 } },
    name: { shortText: { text: 'LX318' } } } }] });
  h.minutes(1);
  const sent = h.sends.filter(isCountdowns);
  assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0]), ['COUNTDOWN_ENTRIES_UINT8']);
  assert.ok(Buffer.from(sent[0].COUNTDOWN_ENTRIES_UINT8).toString('latin1').indexOf('LX318') !== -1);
  h.minutes(2);
  assert.equal(h.sends.filter(isCountdowns).length, 1, 'sent once while it stays the same');
  h.minutes(13);
  assert.equal(subs.filter((config) => config.plugin === FLIGHTS).length, 2, 'checked again on the tick');
});

test('on emery: a countdown turned on in the settings is read at their close', (t) => {
  const h = bootIndex(t, { watchInfo: EMERY, settings: { countdownList: '' } });
  const subs = [];
  global.Pebble.subscribeToSource = (config) => { subs.push(config); return { unsubscribe: () => {} }; };
  h.start();
  const kinds = plugins.KINDS.map((kind) => kind.plugin);
  assert.equal(subs.filter((config) => kinds.indexOf(config.plugin) !== -1).length, 0, 'none kept: none read');
  h.saveSettings({ countdownList: 'flights' });
  assert.equal(subs.filter((config) => config.plugin === FLIGHTS).length, 1);
});

test('on basalt: no countdown is read and none is sent', (t) => {
  const { h, subs } = bootWithPlugins(t, { platform: 'basalt', model: 'qemu_platform_basalt', language: 'en' });
  assert.equal(subs.filter((config) => config.plugin === FLIGHTS).length, 0);
  h.minutes(2);
  h.saveSettings({});
  h.minutes(1);
  assert.equal(h.sends.filter(isCountdowns).length, 0, 'not even at a close of the settings');
});
