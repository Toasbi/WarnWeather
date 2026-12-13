'use strict';
// test/page/settings/saved-presets-on.test.js
// Which preset is on (page/settings/saved-presets-on.js): in Node, with no page, over the engine,
// the screens' page and the hooks the page hands it (saved-presets-page.js onCheck): what an Apply
// leaves, settled; which presets are on, and the work kept for a state of the settings; where the
// switcher is, its stops and the preset Discover presets tried; whether New preset has room. Then on
// the real page, that the check agrees with the page as it opens. The switcher and the windows that
// show it are test/page/settings/saved-presets-page.test.js's and saved-presets-window.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const SP = require('../../../src/pkjs/page/layout/screens-page.js');
const presetsOn = require('../../../src/pkjs/page/settings/saved-presets-on.js');
const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const { PRESETS_KEY } = require('../../../src/pkjs/settings/domain/private-settings.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { heavySettings } = require('../../helpers/heavy-look.js');
const { page, switcher } = require('../../helpers/presets-page.js');

const engine = global.PConf.engine;
const hooks = global.PConf.hooks;
const WATCHES = ['aplite', 'basalt', 'chalk', 'diorite', 'emery', 'flint'];
const EMERY = platform.computeEnv({ platform: 'emery' });

/**
 * A new install's settings on a watch, as the engine hydrates them, with any changes.
 * @param {Object} env The watch's env. @param {Object} [over] Settings over them.
 * @returns {Object}
 */
function fresh(env, over) {
  return Object.assign(engine.hydrate(schema, { onboardingDone: true }, env), { provider: 'dwd' }, over || {});
}

/**
 * The check as the page makes it (saved-presets-page.js onCheck), over a state of the switcher of its
 * own.
 * @param {Object} [deps] What to stand in for the engine, the screens' page or the hooks.
 * @returns {{ui: {went: ?Object, tried: ?Object, kept: ?Object}, on: Object}}
 */
function check(deps) {
  const ui = { went: null, tried: null, kept: null };
  return { ui, on: presetsOn.create(Object.assign({ engine, screens: SP, hooks, ui }, deps || {})) };
}

/**
 * @param {string} name Its name. @param {Object} values Its values. @param {string} [watch] Where it was saved.
 * @returns {Object} A preset.
 */
const preset = (name, values, watch) => ({ name, watch: watch || 'emery', version: '3.7.0', values });

// ── In Node ───────────────────────────────────────────────────────────────

test('an Apply settles as the page holds it: the screens\' page\'s modes first, then the engine\'s heals', () => {
  const calls = [];
  const { on } = check({
    screens: { MODE_KEYS: SP.MODE_KEYS, applyModes: (S, env) => { calls.push('modes'); SP.applyModes(S, env); } },
    engine: { heal: (sch, S, env) => { calls.push('heals'); engine.heal(sch, S, env); } }
  });
  const plan = on.appliedSettings(fresh(EMERY), preset('Calendar', { layoutPreset: 'fullCal' }), EMERY, schema);
  assert.deepEqual(calls, ['modes', 'heals']);
  assert.equal(plan.next.layoutPreset, 'custom', 'a built-in layout made custom, as a screen edit writes it');
  assert.ok(plan.set.indexOf('layoutPreset') !== -1, 'what the Apply set, as saved-presets-look.js applyPlan says');
});

test('a preset is on while an Apply of it would change none of the settings, each side settled, on every watch', () => {
  for (const watch of WATCHES) {
    const env = platform.computeEnv({ platform: watch });
    const { on } = check();
    const st = on.onState(fresh(env), env, schema);
    assert.equal(on.onFlag(st, preset('Fresh', {}, watch)), true, watch + ': a new install\'s look');
    assert.equal(on.onFlag(st, preset('Bitham', { timeFont: 'bitham' }, watch)), false, watch + ': a value off it');
    // Stored as a built-in layout, which the page holds as the screens' own on a watch with screens.
    const built = on.onState(fresh(env, { layoutPreset: 'fullCal' }), env, schema);
    assert.equal(built.base.layoutPreset, watch === 'aplite' ? 'fullCal' : 'custom', watch + ': premise, settled');
    assert.equal(on.onFlag(built, preset('Calendar', { layoutPreset: 'fullCal' }, watch)), true, watch + ': the layout');
    assert.equal(on.onFlag(built, preset('No calendar', { layoutPreset: 'noCal' }, watch)), false, watch + ': another');
  }
});

test('a setting a heal names is left to the settle: a preset of the look it heals is on', () => {
  // A heal the page doesn't have, as a page module registers one: Roboto is held as Bitham.
  const healing = { heal: (sch, S, env) => {
    engine.heal(sch, S, env);
    if (S.timeFont === 'roboto') { S.timeFont = 'bitham'; }
  } };
  const named = { runNormalize: hooks.runNormalize, healKeys: () => hooks.healKeys().concat(['timeFont']) };
  const S = fresh(EMERY, { timeFont: 'bitham' });
  const plain = preset('Plain', {});
  const { on } = check({ engine: healing, hooks: named });
  assert.equal(on.onFlag(on.onState(S, EMERY, schema), plain), true,
    'its Apply puts back the default, which the heal moves as the page holds it');
  const unnamed = check({ engine: healing }).on;
  assert.equal(unnamed.onFlag(unnamed.onState(S, EMERY, schema), plain), false,
    'premise: a setting no heal names rules the preset out at its default');
});

test('the check is worked out once for a state of the settings: the list aside, a renamed preset the same', (t) => {
  const applies = t.mock.method(look, 'applyPlan');
  const { on } = check();
  const S = fresh(EMERY, { theme: 'light' });
  const light = preset('Light', { theme: 'light' });
  const st = on.onState(S, EMERY, schema);
  assert.equal(on.onFlag(st, light), true);
  assert.equal(applies.mock.callCount(), 0, 'its Apply would change nothing: none worked out');
  const entry = on.entryOf(st, light);
  const listed = on.onState(Object.assign({}, S, { [PRESETS_KEY]: [light] }), EMERY, schema);
  assert.equal(on.entryOf(listed, light), entry, 'an edit of the list keeps it');
  const renamed = Object.assign({}, light, { name: 'Renamed' });
  assert.equal(on.entryOf(listed, renamed), entry, 'a renamed preset is the same');
  assert.equal(on.onFlag(listed, renamed), true);
  on.appliedOf(listed, light);
  assert.equal(applies.mock.callCount(), 1, 'its Apply worked out for the window\'s pictures');
  on.appliedOf(listed, renamed);
  assert.equal(applies.mock.callCount(), 1, 'once');
  assert.notEqual(on.entryOf(listed, preset('Dark', { theme: 'dark' })), entry, 'another look has its own');
  assert.equal(on.entryOf(listed, null), on.entryOf(listed, null), 'one for Your settings');
  // A setting the preset leaves out, off its default, and one of its own values off the settings:
  // it is off, with no Apply worked out (saved-presets-look.js applyChanges).
  assert.equal(on.onFlag(listed, preset('Bitham', { timeFont: 'bitham' })), false);
  assert.equal(on.onFlag(listed, preset('Light Bitham', { theme: 'light', timeFont: 'bitham' })), false);
  assert.equal(applies.mock.callCount(), 1, 'ruled out at once');
  // Ones whose Apply would change only settings settle may move: worked out and settled, once each.
  // A new install's built-in layout holds one screen, which settle keeps for a count alone; the
  // screens made custom keep two.
  const two = preset('Two screens', { theme: 'light', viewCount: '2' });
  const custom = preset('Two custom screens', { theme: 'light', layoutPreset: 'custom', viewCount: '2' });
  assert.deepEqual([on.onFlag(listed, two), on.onFlag(listed, custom)], [true, false]);
  assert.deepEqual([on.onFlag(listed, two), on.onFlag(listed, custom)], [true, false]);
  assert.equal(applies.mock.callCount(), 3, 'worked out and settled, once each');
  // A setting changed: worked out anew.
  const dark = on.onState(Object.assign({}, S, { theme: 'dark' }), EMERY, schema);
  assert.notEqual(on.entryOf(dark, light), entry, 'anew');
  assert.equal(on.onFlag(dark, light), false, 'off now');
});

test('the switcher is where an arrow went while the settings are as it left them or it is on, else at the first preset on', () => {
  const { ui, on } = check();
  const twins = [preset('Light', { theme: 'light' }), preset('Light too', { theme: 'light' })];
  const S = fresh(EMERY, { theme: 'light' });
  assert.equal(on.currentOf(on.onState(S, EMERY, schema), twins), 0, 'the first on');
  on.wentTo(S, twins[1]);
  assert.equal(on.currentOf(on.onState(S, EMERY, schema), twins), 1, 'the one it went to');
  assert.equal(on.currentOf(on.onState(Object.assign({}, S, { location: '52.52,13.40' }), EMERY, schema), twins), 1,
    'a change outside the look: on still');
  assert.equal(on.currentOf(on.onState(Object.assign({}, S, { theme: 'dark' }), EMERY, schema), twins), -1,
    'a look of its own: Your settings');
  // As the arrow left the settings: the one it went to though it isn't on.
  const bitham = preset('Bitham', { timeFont: 'bitham' });
  on.wentTo(S, bitham);
  assert.equal(on.currentOf(on.onState(S, EMERY, schema), twins.concat([bitham])), 2);
  assert.equal(on.currentOf(on.onState(S, EMERY, schema), twins), 0, 'gone from the list: the first on');
  on.wentTo(S, null);
  assert.equal(ui.went, null, 'Your settings keep none');
});

test('the switcher\'s stops: Your settings first while no preset is on and none is tried, or their look is kept, then '
  + 'every preset', () => {
  const { ui, on } = check();
  const list = [preset('One', {}), preset('Two', { theme: 'light' })];
  const tried = preset('Tried', { timeFont: 'bitham' });
  assert.deepEqual(on.stopsOf(list, -1, null), [-1, 0, 1]);
  assert.deepEqual(on.stopsOf(list, 1, null), [0, 1], 'a preset on');
  assert.deepEqual(on.stopsOf(list, -1, tried), [0, 1], 'a preset tried is no stop, and Your settings aren\'t on');
  ui.kept = fresh(EMERY);
  assert.deepEqual(on.stopsOf(list, 1, null), [-1, 0, 1], 'their look kept');
  assert.deepEqual(on.stopsOf(list, -1, tried), [-1, 0, 1], 'their look kept, a preset tried');
  assert.deepEqual(on.stopsOf([], -1, tried), [-1], 'My presets empty: their look alone');
});

test('a preset tried shows while the settings are as its Apply left them or it is on; going to a stop forgets it', () => {
  const { ui, on } = check();
  const S = fresh(EMERY, { theme: 'light' });
  const light = preset('Light', { theme: 'light' });
  on.wentTo(S, light);
  on.triedTo(S, light);
  assert.equal(ui.went, null, 'the preset the switcher went to before shows no more');
  assert.equal(on.triedOf(on.onState(S, EMERY, schema)), light);
  assert.equal(on.triedOf(on.onState(Object.assign({}, S, { location: '52.52,13.40' }), EMERY, schema)), light,
    'a change outside the look: on still');
  assert.equal(on.triedOf(on.onState(Object.assign({}, S, { theme: 'dark' }), EMERY, schema)), null,
    'a look of its own: none');
  // As its Apply left the settings, though it isn't on there (one saved on another watch may not be).
  const bitham = preset('Bitham', { timeFont: 'bitham' });
  on.triedTo(S, bitham);
  assert.equal(on.onFlag(on.onState(S, EMERY, schema), bitham), false, 'premise: not on');
  assert.equal(on.triedOf(on.onState(S, EMERY, schema)), bitham, 'the settings as it left them');
  on.wentTo(S, null);
  assert.equal(on.triedOf(on.onState(S, EMERY, schema)), null, 'going to Your settings forgets it');
  on.triedTo(S, bitham);
  on.wentTo(S, light);
  assert.deepEqual([ui.tried, ui.went.preset], [null, light], 'and so does going to a preset');
});

test('New preset\'s room: none at the most presets, else what the page says of the look beside the list, asked once',
  () => {
    // The page's count of the list's room (saved-presets-page.js roomToAdd), standing in: no room
    // beside two presets or more.
    const asked = [];
    const { on } = check({ version: () => '3.7.0', roomToAdd: (list, p) => {
      asked.push(p);
      return list.length > 1 ? 'room' : '';
    } });
    const list = [preset('One', {})];
    const st = on.onState(fresh(EMERY, { theme: 'light' }), EMERY, schema);
    assert.equal(on.roomNow(st, list), '');
    assert.equal(on.roomNow(st, list), '', 'again');
    assert.deepEqual(asked, [look.makePreset(schema, st.stored, EMERY, 'Preset 2', '3.7.0')],
      'once for the settings and the list: the preset New preset would save, under the name it starts with');
    assert.equal(on.roomNow(on.onState(fresh(EMERY), EMERY, schema), list), '', 'another look');
    assert.equal(asked.length, 2, 'asked for it');
    const more = list.concat([preset('Two', { theme: 'light' })]);
    assert.equal(on.roomNow(st, more), 'room', 'the page\'s answer');
    assert.equal(asked.length, 3, 'a new list, asked anew');
    const full = [];
    for (let i = 0; i < presets.MAX_PRESETS; i += 1) { full.push(preset('P' + i, {})); }
    assert.equal(on.roomNow(st, full), 'full');
    assert.equal(asked.length, 3, 'a full list asks never');
  });

test('the settings\' state leaves the list out, and a setting one side lacks matches undefined on the other', () => {
  assert.equal(presetsOn.sigOf({ theme: 'light', [PRESETS_KEY]: [preset('One', {})] }), presetsOn.sigOf({ theme: 'light' }));
  // The settings as they are, the list alone left out: a value of theirs keeps a key of its name.
  const S = fresh(EMERY, { [PRESETS_KEY]: [preset('One', {})], graphStyles: { [PRESETS_KEY]: 1 } });
  const lessList = Object.assign({}, S);
  delete lessList[PRESETS_KEY];
  assert.equal(presetsOn.sigOf(S), JSON.stringify(lessList));
  assert.equal(presetsOn.sameSettings({ theme: 'light', [PRESETS_KEY]: [] }, { theme: 'light' }), true);
  assert.equal(presetsOn.sameSettings({ theme: 'light', gridLines: undefined }, { theme: 'light' }), true);
  assert.equal(presetsOn.sameSettings({ theme: 'light' }, { theme: 'light', gridLines: undefined }), true);
  assert.equal(presetsOn.sameSettings({ theme: 'light' }, { theme: 'light', gridLines: false }), false);
  assert.equal(presetsOn.sameSettings({ theme: 'light' }, { theme: 'dark' }), false);
});

// ── On the real page ──────────────────────────────────────────────────────

test('a preset of a new install\'s look reads on as a new install opens, on every watch', (t) => {
  // What the page's load leaves (the Daily summaries' Bold values on the Pebble Time 2, the
  // Classic's modes) is what an Apply of it leaves too.
  for (const watch of WATCHES) {
    const h = page(t, { platform: watch, userData: { presets: [{ name: 'Fresh', watch: watch, values: {} }] } });
    assert.deepEqual(switcher(h), { name: 'Fresh', sub: '1 of 1', live: false, said: '' }, watch);
  }
});

test('on every watch the page\'s heals write only the keys they name, and run as it opens', (t) => {
  // The on check leaves what they name to the settle (saved-presets-on.js settles).
  for (const watch of WATCHES) {
    const h = page(t, { platform: watch, userData: { presets: [] } });
    const pageHooks = h.window.PConf.hooks;
    // Settings stored before the heals' rules: colours left to the theme, a list out of its order, the
    // modes the Classic doesn't draw, a graph stored before Grid lines were a graph's, its keys turned,
    // and no Daily summary's own Bold values.
    const stale = Object.assign({}, h.S, { theme: 'light', threshAqiWarnColor: '#FFFFFF', threshStepsWarnColor: '',
      statusTopOnDemandLeftItems: 'snooze,bt,bt', radarMode: 'graph', healthMode: 'all',
      graphStyles: JSON.stringify({ styles: [null, { thirdLine: 'cloud', secondaryLine: 'temp' }], names: ['', 'Old'] }) });
    delete stale.viewDailyBold0;
    const healed = Object.assign({}, stale);
    pageHooks.runHeal(healed, h.ctx.ENV);
    const moved = Object.keys(healed).filter((k) => healed[k] !== stale[k]);
    assert.ok(moved.length >= (watch === 'emery' ? 5 : 3), watch + ': premise, the heals moved ' + moved.join(', '));
    moved.forEach((k) => assert.ok(pageHooks.healKeys().indexOf(k) !== -1, watch + ': ' + k + ' is named'));
    const again = Object.assign({}, healed);
    pageHooks.runHeal(again, h.ctx.ENV);
    assert.deepEqual(again, healed, watch + ': idempotent');
    // As the page opens: the stored settings come back healed.
    const opened = page(t, { platform: watch, userData: { presets: [] }, cfg: h.window.PConf.engine.serialize(h.ctx.schema,
      stale, h.ctx.ENV) });
    ['threshAqiWarnColor', 'statusTopOnDemandLeftItems', 'graphStyles', 'radarMode']
      .forEach((k) => assert.deepEqual(opened.S[k], healed[k], watch + ': ' + k + ' healed as the page opens'));
  }
});

test('a preset of the page\'s own look reads on, five graphs and all, in whatever order their text holds them', (t) => {
  const { stored, schema: heavySchema, env } = heavySettings();
  const list = [look.makePreset(heavySchema, stored, env, 'Heavy', '3.7.0')];
  const h = page(t, { cfg: stored, userData: { presets: list } });
  assert.deepEqual(switcher(h), { name: 'Heavy', sub: '1 of 1', live: false, said: '' });
  // The graphs as settings stored before may hold them: the same, each object's keys the other way round.
  const turned = (v) => (Array.isArray(v) ? v.map(turned) : v && typeof v === 'object'
    ? Object.keys(v).reverse().reduce((o, k) => { o[k] = turned(v[k]); return o; }, {}) : v);
  const older = Object.assign({}, stored, { graphStyles: JSON.stringify(turned(JSON.parse(stored.graphStyles))) });
  assert.notEqual(older.graphStyles, stored.graphStyles, 'premise: another text');
  assert.equal(switcher(page(t, { cfg: older, userData: { presets: list } })).name, 'Heavy');
});

test('the check answers as the Apply worked out and settled does, over the app\'s presets and a heavy look\'s, with the '
  + 'page\'s every heal', (t) => {
  // presetIsOn answers at once where it can (saved-presets-look.js applyChanges): each answer is held
  // here to the Apply's, worked out and settled beside the settings settled (sameSettings), on the
  // real page, whose heals are all registered.
  const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
  const { stored: heavy, schema: heavySchema, env: heavyEnv } = heavySettings();
  const made = (over, name) => look.makePreset(heavySchema, Object.assign({}, heavy, over), heavyEnv, name, '3.7.0');
  // The heavy look as it is, a value apart, a value settle moves apart, and a graph apart.
  const heavyOnes = [made({}, 'Heavy'), made({ radarNoRainText: 'Dry' }, 'Dry'), made({ viewCount: '2' }, 'Two'),
    made({ graphStyles: JSON.stringify(Object.assign(JSON.parse(heavy.graphStyles), { names: ['', 'Weeks'] })) },
      'Weeks')];
  const answers = { true: 0, false: 0, settled: 0 };
  [['emery', heavy], ['basalt', null], ['aplite', null]].forEach(([watch, cfg]) => {
    const h = page(t, { platform: watch, cfg: cfg || { provider: 'dwd' }, userData: { presets: [] } });
    const W = h.window;
    const on = W.SavedPresetsOn.create({ engine: W.PConf.engine, screens: W.ScreensPage, hooks: W.PConf.hooks,
      ui: { went: null, tried: null, kept: null } });
    const list = appPresets.forWatch(watch).concat(appPresets.forWatch(''), heavyOnes,
      [preset('Fresh', {}, watch), preset('Bitham', { timeFont: 'bitham' }, watch)]);
    const first = on.onState(h.S, h.ctx.ENV, h.ctx.schema);
    // The settings as the page holds them, and as each fourth preset's Apply leaves them.
    const states = [first.stored].concat(list.filter((p, i) => i % 4 === 0)
      .map((p) => on.appliedSettings(first.stored, p, h.ctx.ENV, h.ctx.schema).next));
    const settles = t.mock.method(W.PConf.engine, 'heal');
    states.forEach((S, s) => {
      const st = on.onState(S, h.ctx.ENV, h.ctx.schema);
      list.forEach((p) => {
        settles.mock.resetCalls();
        const quick = on.onFlag(st, p);
        if (settles.mock.callCount() > 0) { answers.settled += 1; }
        const slow = W.SavedPresetsOn.sameSettings(on.appliedOf(st, p), st.base);
        assert.equal(quick, slow, watch + ', settings ' + s + ': ' + p.name);
        answers[quick] += 1;
      });
    });
  });
  assert.ok(answers.true > 20 && answers.false > 200, 'premise: both answers, often: ' + JSON.stringify(answers));
  const all = answers.true + answers.false;
  assert.ok(answers.settled > 10 && answers.settled < all / 2, 'premise: most answered at once, some worked out and '
    + 'settled: ' + JSON.stringify(answers));
});
