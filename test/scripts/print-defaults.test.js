'use strict';
// test/scripts/print-defaults.test.js — the defaults overview (`mise defaults`) is only worth
// reading if it cannot drift from the code: what it prints for a finished setup must equal what
// the REAL wizard leaves on that watch, and no key nothing seeds may be missing.
const test = require('node:test');
const assert = require('node:assert/strict');

// Same registry boot as test/page/settings/wizard/config-wizard.test.js: blocks.js registers the
// statusSlotDefault resolver the schema's defaultFrom items resolve through.
require('../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../src/pkjs/lib/color.js');
require('../../src/pkjs/config-ui/lib/engine.js');
require('../../src/pkjs/page/settings/blocks.js');
require('../../src/pkjs/page/status-bars/reset-status-defaults.js');
const schema = require('../../src/pkjs/page/settings/schema.js');
const eng = require('../../src/pkjs/config-ui/lib/engine.js');
const platformLib = require('../../src/pkjs/config-ui/lib/platform.js');
const { deriveDefaults } = require('../../src/pkjs/config-ui/lib/defaults.js');
const { eachItem } = require('../../src/pkjs/config-ui/lib/schema-walk.js');
const FINISH = require('../../src/pkjs/page/settings/wizard/wizard-finish.js');
const report = require('../../scripts/print-defaults.js');

const OUT = report.render();

test('the "setup finished" column is what the real wizard leaves, on every platform', () => {
  const setup = report.SCENARIOS[1];
  report.PLATFORMS.forEach((platform) => {
    const S = eng.hydrate(schema, {}, platformLib.computeEnv({ platform: platform }));
    FINISH.applyWizardDefaults(S, 'save');
    Object.keys(setup.sets).forEach((key) => {
      assert.equal(report.resolveScenario(platform, setup)[key], S[key], key + ' on ' + platform);
      assert.ok(OUT.includes(key), key + ' is missing from the overview');
    });
  });
});

test('the unseeded section lists exactly the schema keys deriveDefaults skips', () => {
  const fromSchema = [];
  eachItem(schema, (it) => {
    if (it.messageKey && (it.defaultFrom || it.sticky === false)) { fromSchema.push(it.messageKey); }
  });
  const listed = report.unseededItems().map((row) => row.key);
  assert.deepEqual(listed.slice().sort(), fromSchema.slice().sort());
  const seeded = deriveDefaults(schema);
  listed.forEach((key) => {
    assert.ok(!Object.prototype.hasOwnProperty.call(seeded, key),
      key + ' is both seeded and listed as unseeded');
    assert.ok(OUT.includes(key), 'unseeded key missing from the printed report: ' + key);
  });
});

test('step and sleep goals stay off in every scenario (they are nobody\'s choice)', () => {
  report.PLATFORMS.forEach((platform) => {
    report.SCENARIOS.forEach((sc) => {
      const state = report.resolveScenario(platform, sc);
      assert.equal(state.threshStepsOn, false, 'step goal switched on: ' + platform + '/' + sc.id);
      assert.equal(state.threshSleepOn, false, 'sleep goal switched on: ' + platform + '/' + sc.id);
    });
  });
});

test('the report reads in a terminal — no line wider than 100 columns', () => {
  OUT.split('\n').forEach((line, i) => {
    assert.ok(line.length <= 100, 'line ' + (i + 1) + ' is ' + line.length + ' cols: ' + line);
  });
});
