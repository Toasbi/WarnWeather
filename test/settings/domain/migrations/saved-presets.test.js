'use strict';
// The migrations a saved preset's values take (settings/domain/migrations/saved-presets.js): the
// registry's entries marked presets, each run over a copy of the values of a preset saved before
// its release. What Apply and Import make of them on the page: test/page/settings/saved-presets-look.test.js
// and, on the real page, test/page/settings/saved-presets-page.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const migrations = require('../../../../src/pkjs/settings/domain/migrations/saved-presets.js');
const registry = require('../../../../src/pkjs/settings/domain/migrations/registry.js');
const { OLD_PRECIP, NEW_PRECIP, PICKED, darkPrecipOf, rainPreset, graphsOf } = require('../../../helpers/precip-presets.js');

test.beforeEach((t) => { t.mock.method(console, 'log', () => {}); });

test('the list is the registry\'s entries marked presets, in the ledger\'s order, each with the release its marker names', () => {
  registry.forEach((e) => assert.ok(e.presets === undefined || e.presets === true, e.key + ': presets is true or absent'));
  const marked = registry.filter((e) => e.presets);
  assert.deepEqual(migrations.ENTRIES.map((e) => e.run), marked.map((e) => e.run), 'the same bodies, in order');
  migrations.ENTRIES.forEach((e, i) => assert.equal('v' + e.since + '_', marked[i].key.slice(0, e.since.length + 2),
    marked[i].key + ': since'));
  assert.ok(marked.length > 0, 'premise: the Chance of rain re-tune is one');
});

test('a preset was saved before a release by an older app, or by one that named no version', () => {
  [['3.6.1', true], ['3.6.10', true], ['2.9.9', true], ['3.7.0', false], ['3.7.1', false], ['3.10.0', false],
    ['4.0.0', false], ['', true], [undefined, true], ['dev', true], ['3.7', true]]
    .forEach(([version, before]) => assert.equal(migrations.savedBefore(version, '3.7.0'), before, String(version)));
});

test('a preset saved before 3.7.0 takes the new dark Chance of rain colours, in every graph, on a copy; a pick stays', () => {
  const preset = rainPreset('3.6.1', 'emery');
  preset.values.gcPrecipLineLight = '#55AAFF';
  const kept = JSON.parse(JSON.stringify(preset.values));
  const out = migrations.migrate(preset);
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  assert.deepEqual(preset.values, kept, 'the preset\'s values stay as they were');
  assert.deepEqual(darkPrecipOf(out), expected, 'the flat keys: the picked night stays');
  assert.deepEqual(graphsOf(out), [expected, expected], 'graph 2 and the template graph');
  assert.equal(out.gcPrecipLineLight, '#55AAFF', 'the light theme\'s colours stay: their built-ins did not move');
  assert.deepEqual(Object.keys(out).sort(), Object.keys(kept).sort(), 'nothing added or taken away');
  assert.deepEqual(darkPrecipOf(migrations.migrate(rainPreset('', 'basalt'))), expected, 'no version: from before');
});

test('a preset saved by 3.7.0 or later keeps an old built-in: there it is a pick', () => {
  ['3.7.0', '3.8.2'].forEach((version) => {
    const preset = rainPreset(version, 'emery');
    const out = migrations.migrate(preset);
    assert.deepEqual(out, preset.values, version);
    assert.deepEqual(darkPrecipOf(out), Object.assign({}, OLD_PRECIP, PICKED), version + ': premise, the old built-ins');
  });
});

test('each entry runs over a preset saved before its release, in the list\'s order', (t) => {
  const keep = migrations.ENTRIES;
  t.after(() => { migrations.ENTRIES = keep; });
  const append = (s) => (values) => { values.ran = (values.ran || '') + s; };
  migrations.ENTRIES = [{ since: '3.7.0', run: append('a') }, { since: '3.9.0', run: append('b') }];
  [['3.6.1', 'ab'], ['3.8.0', 'b'], ['3.9.0', undefined], ['', 'ab']].forEach(([version, ran]) =>
    assert.equal(migrations.migrate({ version: version, values: {} }).ran, ran, version || 'no version'));
});
