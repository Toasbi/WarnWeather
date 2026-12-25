// test/scripts/watch-rig.test.js
// scripts/watch-rig/ (mise compare-watch, mise watch-cost, mise check-watch-cost) is Python, as the
// emulator's tools are, and so are the tests of what in it needs no emulator: watch_rig_test.py.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('the watch rig reads traces, compares pictures and checks ceilings', () => {
  const run = spawnSync('python3', ['-B', path.join(__dirname, 'watch_rig_test.py')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.error ? String(run.error) : run.stderr);
});
