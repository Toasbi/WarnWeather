// src/pkjs/config-ui/test/show-when.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../lib/show-when.js');
const platform = require('../../config-ui/lib/platform.js');
const ctx = { secondaryLine: 'wind', provider: 'dwd', devStatsEnabled: true, env: { color: false, platform: 'flint' } };

test('leaf operators: eq/ne/in/nin/truthy + env', () => {
  assert.equal(W.evaluate({ key: 'secondaryLine', eq: 'wind' }, ctx), true);
  assert.equal(W.evaluate({ key: 'secondaryLine', eq: 'precip_prob' }, ctx), false);
  assert.equal(W.evaluate({ key: 'provider', ne: 'openweathermap' }, ctx), true);
  assert.equal(W.evaluate({ key: 'provider', in: ['dwd','wunderground'] }, ctx), true);
  assert.equal(W.evaluate({ key: 'provider', nin: ['dwd'] }, ctx), false);
  assert.equal(W.evaluate({ key: 'devStatsEnabled' }, ctx), true);   // bare = truthy
  assert.equal(W.evaluate({ env: 'color' }, ctx), false);            // flint = b&w
  assert.equal(W.evaluate({ env: 'color', eq: false }, ctx), true);
});

test('combinators: all/any/not/array-shorthand', () => {
  assert.equal(W.evaluate({ all: [{ key: 'provider', eq: 'dwd' }, { env: 'color' }] }, ctx), false);
  assert.equal(W.evaluate({ any: [{ key: 'provider', eq: 'dwd' }, { env: 'color' }] }, ctx), true);
  assert.equal(W.evaluate({ not: { env: 'color' } }, ctx), true);
  assert.equal(W.evaluate([{ key: 'provider', eq: 'dwd' }, { key: 'devStatsEnabled' }], ctx), true);
});

test('decide: three answers, a leaf\'s null kept where the combinators can\'t tell', () => {
  // A leaf that tells only the env facts: a setting's value can't be told (null).
  const leaf = (p, c) => (Object.prototype.hasOwnProperty.call(p, 'env') ? Boolean(c[p.env]) : null);
  const env = { color: true, round: false };
  const open = { key: 'x' }, yes = { env: 'color' }, no = { env: 'round' };
  assert.equal(W.decide(null, leaf, env), true, 'no predicate');
  assert.equal(W.decide(open, leaf, env), null, 'a leaf that can\'t tell');
  assert.equal(W.decide({ all: [yes, open] }, leaf, env), null, 'all: can\'t tell while a part can\'t');
  assert.equal(W.decide({ all: [open, no] }, leaf, env), false, 'all: false at a false part');
  assert.equal(W.decide({ all: [yes, yes] }, leaf, env), true);
  assert.equal(W.decide({ any: [no, open] }, leaf, env), null, 'any: can\'t tell while a part can\'t');
  assert.equal(W.decide({ any: [open, yes] }, leaf, env), true, 'any: true at a true part');
  assert.equal(W.decide({ any: [no, no] }, leaf, env), false);
  assert.equal(W.decide({ not: open }, leaf, env), null, 'not keeps null');
  assert.equal(W.decide({ not: no }, leaf, env), true);
  assert.equal(W.decide([yes, open], leaf, env), null, 'an array is all');
  assert.equal(W.decide([yes, no], leaf, env), false);
  // evaluate is decide with every leaf told.
  const calls = [];
  assert.equal(W.decide({ any: [{ key: 'provider', eq: 'dwd' }, { env: 'color' }] },
    (p, c) => { calls.push(p); return W.evaluate(p, c); }, ctx), true);
  assert.deepEqual(calls, [{ key: 'provider', eq: 'dwd' }], 'stops at the first true part');
});

test('itemPredicate AND-merges COLOR capability; isVisible hides COLOR on b&w', () => {
  assert.deepEqual(W.itemPredicate({ capabilities: ['COLOR'] }), { env: 'color' });
  assert.deepEqual(W.itemPredicate({ showWhen: { key: 'barSource', eq: 'rain' }, capabilities: ['COLOR'] }),
    { all: [{ key: 'barSource', eq: 'rain' }, { env: 'color' }] });
  assert.equal(W.itemPredicate({ messageKey: 'x' }), null);
  assert.equal(W.isVisible({ capabilities: ['COLOR'] }, ctx), false);
  assert.equal(W.isVisible({ messageKey: 'x' }, ctx), true);
});

test('{ env: colorBacklight } gates an item to the one watch with an RGB backlight LED', () => {
  const item = { messageKey: 'dimBacklight', showWhen: { env: 'colorBacklight' } };
  const on = (plat) => W.isVisible(item, { env: platform.computeEnv({ platform: plat }) });
  assert.equal(on('emery'), true, 'emery is the only board with the LED driver');
  // basalt is the one that matters: a COLOUR watch whose backlight is white-only,
  // so the gate must not ride on env.color.
  ['basalt', 'aplite', 'diorite', 'flint'].forEach((p) =>
    assert.equal(on(p), false, p + ' has no colour backlight'));
  assert.equal(W.isVisible(item, { env: platform.computeEnv(null) }), false, 'unknown watch');
  assert.equal(W.isVisible(item, {}), false, 'no env at all: fail closed');
});

test('when: a leaf asks the named resolver; an unregistered name reads false', () => {
  // A stand-in for engine.js's registry (PConf.whenResolvers), on the PConf this file shares.
  const fns = {};
  global.PConf.whenResolvers = { register(id, fn) { fns[id] = fn; }, get(id) { return fns[id]; } };
  const calls = [];
  global.PConf.whenResolvers.register('drawsUv', function (state, env, args) {
    calls.push([state, env, args]);
    return state[args.picker] === 'uv' ? 1 : 0;
  });
  const c = { thirdLine: 'uv', env: { lineStyles: true } };
  assert.equal(W.evaluate({ when: 'drawsUv', args: { picker: 'thirdLine' } }, c), true, 'a truthy answer holds');
  assert.deepEqual(calls[0], [c, c.env, { picker: 'thirdLine' }], 'the context, its env and the args');
  assert.equal(W.evaluate({ when: 'drawsUv', args: { picker: 'fourthLine' } }, c), false, 'a falsy answer does not');
  W.evaluate({ when: 'drawsUv' }, c);
  assert.deepEqual(calls[2][2], {}, 'a leaf without args passes {}');
  assert.equal(W.evaluate({ not: { when: 'drawsUv', args: { picker: 'thirdLine' } } }, c), false);
  assert.equal(W.evaluate({ when: 'nobodyRegisteredThis' }, c), false, 'unregistered: fail closed');
  assert.equal(W.evaluate({ not: { when: 'nobodyRegisteredThis' } }, c), true);
  delete global.PConf.whenResolvers;
  assert.equal(W.evaluate({ when: 'drawsUv', args: { picker: 'thirdLine' } }, c), false, 'no registry: fail closed');
});

test('{ env: onDemand } hides On demand on aplite only', () => {
  const item = { messageKey: 'x', showWhen: { env: 'onDemand' } };
  const on = (plat) => W.isVisible(item, { env: platform.computeEnv({ platform: plat }) });
  assert.equal(on('aplite'), false);
  ['basalt', 'diorite', 'emery', 'flint', 'gabbro'].forEach((p) => assert.equal(on(p), true, p));
  assert.equal(W.isVisible(item, { env: platform.computeEnv(null) }), true,
    'an unknown watch counts as capable');
});
