'use strict';
// Bold is one setting in 3.5.0 (the owner, 5 Dec): the Bold values switch, the last row of the
// Watchface tab's Screens card, in place of the Bold card's choice (Off, Each, All) and every slot's,
// alert's and countdown's own Bold row. The migration (migrations/bold.js migrateToBoldAllValues)
// turns All on and anything else off, and deletes the Bold rows' settings, which nothing reads.
const test = require('node:test');
const assert = require('node:assert/strict');
const bold = require('../../../../src/pkjs/settings/domain/migrations/bold.js');
const registry = require('../../../../src/pkjs/settings/domain/migrations/registry.js');
const KEYS = require('../../../../src/pkjs/settings/domain/storage-keys.js');
const th = require('../../../../src/pkjs/alerts/domain/status-thresholds.js');
const wire = require('../../../../src/pkjs/alerts/domain/status-wire.js');
const countdownPlugins = require('../../../../src/pkjs/alerts/domain/countdown-plugins.js');
const countdownSettings = require('../../../../src/pkjs/alerts/domain/countdown-settings.js');

const migrate = bold.migrateToBoldAllValues;

test.beforeEach((t) => { t.mock.method(console, 'log', () => {}); });

test('the Bold card\'s All turns the Bold values switch on; Off, Each and anything else turn it off', () => {
  const all = { statusBoldAll: 'all' };
  assert.deepEqual(migrate(all), { changed: true, send: true });
  assert.deepEqual(all, { statusBoldAll: true });
  ['off', 'perSlot', 'All', 'bogus', 'true', 1, null].forEach((v) => {
    const blob = { statusBoldAll: v };
    assert.deepEqual(migrate(blob), { changed: true, send: true }, String(v));
    assert.deepEqual(blob, { statusBoldAll: false }, String(v));
  });
  // The switch's own values, and none at all (its default, off), stay as they are.
  [{ statusBoldAll: true }, { statusBoldAll: false }, {}].forEach((blob) => {
    const kept = Object.assign({}, blob);
    assert.deepEqual(migrate(blob), { changed: false, send: false }, JSON.stringify(kept));
    assert.deepEqual(blob, kept);
  });
});

test('every kind\'s and alert\'s own Bold goes, and every other setting stays', () => {
  const others = { threshUvOn: true, threshUvWarn: '6', threshUvWarnLook: 'fill', alertUvDisplay: 'value',
    rainAlertDisplay: 'minutes', batteryLowDisplay: 'value', batteryLowLevel: '20', statusTopLeft: 'temp',
    secondaryLineStyle: 'bold', threshBold: 'always', BoldMode: 'always', threshUvBoldModes: 'always' };
  const blob = Object.assign({ rainAlertBold: 'always', batteryLowBold: 'off',
    // The phone battery's second key, from before its two items were one (3.3.0).
    threshPhoneBatteryPlainBoldMode: 'always' }, others);
  th.KINDS.forEach((kind) => { blob['thresh' + kind.key + 'BoldMode'] = 'always'; });
  assert.ok(Object.keys(blob).length > Object.keys(others).length + 20, 'every kind\'s Bold mode');
  assert.deepEqual(migrate(blob), { changed: true, send: true });
  assert.deepEqual(blob, others);
});

test('each countdown\'s own Bold is emptied, and every other field it holds kept', () => {
  assert.ok(countdownPlugins.KINDS.length > 5);
  countdownPlugins.KINDS.forEach((kind) => {
    const key = countdownSettings.keyOf(kind.id);
    const blob = { [key]: '1!!0!a!1' };
    assert.deepEqual(migrate(blob), { changed: true, send: true }, kind.id);
    assert.deepEqual(blob, { [key]: '1!!0!a' }, kind.id);
    const alone = { [key]: '!!!!1' };
    migrate(alone);
    assert.deepEqual(alone, { [key]: '' }, kind.id + ': at its defaults, written as nothing');
  });
  const none = { countdownTimer: '1!!0!a!!arrives_at', countdownList: 'timer~flights' };
  assert.deepEqual(migrate(none), { changed: false, send: false }, 'a countdown with no Bold of its own');
  assert.deepEqual(none, { countdownTimer: '1!!0!a!!arrives_at', countdownList: 'timer~flights' });
});

test('the watch prints as the Bold card made it: every value bold for All, at its level for Off and Each', () => {
  const look = { rainAlertDisplay: 'minutes', batteryLowDisplay: 'value', threshTempBoldMode: 'always',
    rainAlertBold: 'always', batteryLowBold: 'always' };
  const pack = (boldValues) => {
    const blob = Object.assign({ statusBoldAll: boldValues }, look);
    migrate(blob);
    return wire.buildSettingsBlob(blob);
  };
  const plain = wire.buildSettingsBlob({ rainAlertDisplay: 'minutes', batteryLowDisplay: 'value' });
  const every = pack('all');
  assert.deepEqual(every.slice(wire.BOLD_OFFSET, wire.ALERTS_OFFSET), [0xAA, 0xAA, 0xAA, 0xAA, 0xAA],
    'Always in every bold cell');
  assert.ok(every[wire.ALERTS_OFFSET] & wire.RAIN_BOLD_BIT, 'the rain alert\'s text');
  assert.ok(every[wire.BATTERY_OFFSET] & wire.BATTERY_BOLD_BIT, 'the Battery item\'s value');
  assert.deepEqual(every, wire.buildSettingsBlob(Object.assign({ statusBoldAll: true },
    { rainAlertDisplay: 'minutes', batteryLowDisplay: 'value' })));
  // Off and Each: a value prints bold at its warn or danger level alone, whatever its own Bold
  // row said (the owner: all bold, or off).
  ['off', 'perSlot', undefined].forEach((v) => assert.deepEqual(pack(v), plain, String(v)));
});

test('it runs once more to no effect, and never trips over an odd value', () => {
  const blob = { statusBoldAll: 'all', threshWindBoldMode: 'warn', countdownTimer: '!!!!1' };
  migrate(blob);
  assert.deepEqual(blob, { statusBoldAll: true, countdownTimer: '' });
  assert.deepEqual(migrate(blob), { changed: false, send: false });
  assert.deepEqual(migrate({ countdownTimer: 7, countdownFlights: null }), { changed: false, send: false });
});

test('the ledger runs it after the retired weather slots, marks it at once and counts it reset-safe', () => {
  const at = registry.findIndex((entry) => entry.key === KEYS.BOLD_ALL_VALUES_MIGRATION_KEY);
  assert.equal(registry[at].key, 'v3.5.0_bold_all_values_migration');
  assert.equal(registry[at - 1].key, KEYS.RETIRED_WEATHER_SLOTS_MIGRATION_KEY);
  assert.equal(registry[at].run, migrate);
  assert.deepEqual([registry[at].markOn, registry[at].markOnReset], ['now', true]);
});
