'use strict';
// test/page/layout/screens-page-modes.test.js — the settings screens-page.js applyModes may write
// (MODE_KEYS: ensureCustom's and the modes), which the presets' on check leaves to its settle
// (page/settings/saved-presets-on.js settles): on every watch, from every layout, it writes no
// other.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const SP = require('../../../src/pkjs/page/layout/screens-page.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const engine = global.PConf.engine;
// Every watch, and one that didn't say what it is.
const ENVS = ['aplite', 'basalt', 'chalk', 'diorite', 'emery', 'flint', 'gabbro']
  .map((watch) => platform.computeEnv({ platform: watch })).concat([platform.computeEnv(null)]);
// The modes as an install may have stored them, beside the screens they no longer match.
const MODES = [{ radarMode: 'graph', healthMode: 'all' }, { radarMode: 'off', healthMode: 'off' },
  { radarMode: 'countdown', healthMode: 'all', swapClockStatus: true }];
// Every built-in layout, those stored before 2.6 too (view-cycle.js), and custom ones: three screens
// with Daily summary on the first, and one screen.
const LAYOUTS = ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly', 'classic', 'radarLast',
  'healthFirst', 'forecast'].map((layoutPreset) => ({ layoutPreset: layoutPreset })).concat([
  { layoutPreset: 'custom', viewCount: '3', viewTop0: 'forecast', viewBody0: 'none', viewDaily0: '1',
    viewBody1: 'radar', viewTop2: 'health', viewBody2: 'none', viewUpper2: 'health' },
  { layoutPreset: 'custom', viewCount: '1' }]);

test('applyModes writes only the settings screens-page.js lists (MODE_KEYS), on every watch, from every layout', () => {
  const written = new Set();
  ENVS.forEach((env) => LAYOUTS.forEach((layout) => MODES.forEach((modes) => {
    const S = engine.hydrate(schema, Object.assign({ onboardingDone: true }, layout, modes), env);
    const before = Object.assign({}, S);
    SP.applyModes(S, env);
    const moved = Object.keys(S).filter((k) => S[k] !== before[k])
      .concat(Object.keys(before).filter((k) => !(k in S)));
    moved.forEach((k) => {
      assert.ok(SP.MODE_KEYS.indexOf(k) !== -1, (env.platform || 'unknown') + ', ' + JSON.stringify(layout) + ': '
        + k + ' is listed');
      written.add(k);
    });
  })));
  // Premise: each kind of key it lists, written somewhere.
  ['layoutPreset', 'customLayoutSeeded', 'viewCount', 'radarMode', 'healthMode', 'viewTop2', 'viewShading2']
    .forEach((k) => assert.ok(written.has(k), k + ' is written'));
  assert.equal(new Set(SP.MODE_KEYS).size, SP.MODE_KEYS.length, 'each once');
});
