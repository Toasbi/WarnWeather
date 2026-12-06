// The plugins a countdown alert counts down from (countdown-plugins.js, docs/adr/0010): one kind
// for each, each read the way its plugin's manifest declares it. These pins hold every kind to
// the rules the reads, the entries and the page take for granted.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const slots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const valueFormat = require('../../../src/pkjs/status-bars/domain/value-format.js');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ANY_FORMAT = Object.keys(valueFormat.FORMATS).reduce(function (all, shape) {
  return all.concat(valueFormat.FORMATS[shape]);
}, []);

test('each kind has an id and a plugin of its own, a source and something to count down to', () => {
  const ids = plugins.KINDS.map((kind) => kind.id);
  const uuids = plugins.KINDS.map((kind) => kind.plugin);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(uuids).size, uuids.length);
  for (const kind of plugins.KINDS) {
    assert.match(kind.id, /^[a-z][A-Za-z]*$/, kind.id);
    assert.match(kind.plugin, UUID, kind.id);
    assert.ok(kind.name && kind.group && kind.category && kind.item, kind.id);
    assert.ok(kind.to.length >= 1, kind.id);
    assert.equal(new Set(kind.to.map((to) => to.id)).size, kind.to.length, kind.id);
    for (const to of kind.to) { assert.ok(to.id && to.name, kind.id); }
  }
});

test('only the Pebble app\'s own Calendar is pushed, and it alone has no Check when', () => {
  for (const kind of plugins.KINDS) {
    assert.equal(kind.live, pluginValues.isBuiltIn(kind.plugin), kind.id);
    assert.equal(kind.check === null, kind.live, kind.id);
  }
  assert.equal(plugins.kindOf('calendar').plugin, plugins.OWN_CALENDAR);
});

test('Updates only where you choose when your phone checks: not the timers, nor the pushed Calendar', () => {
  for (const kind of plugins.KINDS) {
    assert.equal(typeof kind.updates, 'boolean', kind.id);
    if (kind.updates) {
      // A Check when to choose, and something to come for its read line (countdown-page.js
      // readLine): it never pauses, and has no end to be on till.
      assert.ok(kind.check !== null && !kind.live, kind.id);
      assert.ok(kind.show !== 'active' && kind.paused === null && kind.end === null, kind.id);
    } else {
      assert.ok(kind.check === null || kind.check.mode === 'auto', kind.id + ' checks by itself, Automatic');
    }
  }
  assert.deepEqual(plugins.KINDS.filter((kind) => !kind.updates).map((kind) => kind.id), ['timer', 'pomodoro', 'calendar']);
});

test('the big alerts, which answer a flick, are the kinds whose text takes a lot of room', () => {
  assert.deepEqual(plugins.KINDS.filter((kind) => kind.flick).map((kind) => kind.id),
    ['calendar', 'countdowns', 'flights', 'swissTrains', 'stroyCommute', 'laLiga', 'inpostor']);
  for (const kind of plugins.KINDS) { assert.equal(typeof kind.flick, 'boolean', kind.id); }
});

test('only the Calendar\'s source asks a permission, one this app declares, so the settings page has it read', () => {
  const uses = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'package.template.json'), 'utf8'))
    .pebble.usesPermissions;
  const declared = uses.map((p) => p.name);
  for (const kind of plugins.KINDS) {
    assert.ok(kind.permission === null || declared.indexOf(kind.permission) !== -1, kind.id);
  }
  assert.deepEqual(plugins.KINDS.filter((kind) => kind.permission).map((kind) => [kind.id, kind.permission]),
    [['calendar', 'Calendar']]);
  assert.equal(uses.filter((p) => p.name === 'Calendar')[0].reason, 'Calendar events in your status bars',
    'its reason names what the Calendar countdown shows too, not the complications alone');
});

test('each Check when starts within its plugin\'s own refresh and the longest wait', () => {
  for (const kind of plugins.KINDS.filter((k) => k.check)) {
    assert.ok(plugins.CHECKS.includes(kind.check.mode), kind.id);
    assert.ok(kind.check.fastest > 0, kind.id);
    assert.ok(kind.check.every >= kind.check.fastest, kind.id);
    assert.ok(kind.check.every <= plugins.EVERY_MAX, kind.id);
  }
});

test('Show when: While it\'s active has no lead; the others start within the longest lead', () => {
  for (const kind of plugins.KINDS) {
    assert.ok(['active', 'before', 'hours'].includes(kind.show), kind.id);
    if (kind.show === 'active') {
      assert.equal(kind.lead, null, kind.id);
    } else {
      assert.ok(kind.lead >= 1 && kind.lead <= plugins.LEAD_MAX, kind.id);
    }
  }
});

test('a kind with an end, a pause or rules names them in full', () => {
  for (const kind of plugins.KINDS) {
    assert.ok(kind.end === null || typeof kind.end === 'string', kind.id);
    if (kind.paused) {
      assert.ok(kind.paused.property && kind.paused.left, kind.id);
      assert.ok(['s', 'min'].includes(kind.paused.unit), kind.id);
    }
    for (const rule of kind.need) {
      assert.ok(rule.property, kind.id);
      assert.equal([rule.is, rule.not, rule.notLike].filter((r) => r !== undefined).length, 1, kind.id);
    }
  }
});

test('each kind starts in slots of a bar the watch has, each slot once', () => {
  for (const kind of plugins.KINDS) {
    assert.ok(kind.showIn.length >= 1, kind.id);
    for (const one of kind.showIn) {
      assert.ok(catalog.ALL_LINES.includes(catalog.lineById(one.bar)), kind.id);
      assert.ok(one.slots.length >= 1 && one.slots.every((s) => s === 0 || s === 1 || s === 2), kind.id);
      assert.equal(new Set(one.slots).size, one.slots.length, kind.id);
    }
  }
});

test('each preset names each of its values in its text, each in a format the slot offers', () => {
  for (const kind of plugins.KINDS) {
    assert.ok(kind.presets.length >= 1, kind.id);
    for (const preset of kind.presets) {
      const tokens = slots.piecesOf(preset.text).filter((p) => p.token).map((p) => p.token).sort();
      assert.deepEqual(tokens, preset.values.map((v, i) => i + 1), kind.id + ' ' + preset.name);
      for (const v of preset.values) {
        assert.ok(ANY_FORMAT.includes(v[1]), kind.id + ' ' + preset.name);
        assert.ok(v[2] === undefined || kind.to.some((to) => to.item === v[2]), kind.id + ' ' + preset.name);
      }
    }
  }
});

test('a preset that names its time counts down to it; each time has a preset of its own or of its item', () => {
  for (const kind of plugins.KINDS) {
    for (const preset of kind.presets.filter((one) => one.to)) {
      const to = plugins.toOf(kind, preset.to);
      assert.ok(to, kind.id + ' ' + preset.name + ' names a Count down to choice');
      assert.ok(preset.values.some((v) => v[0] === to.id && (v[2] || kind.item) === plugins.itemOf(kind, to)),
        kind.id + ' ' + preset.name + ' shows the time it names');
    }
    for (const to of kind.to) {
      // What the page's Count down to writes for a card that can't keep its values (page/alerts/
      // countdown-page.js presetFor).
      assert.ok(kind.presets.some((preset) => preset.to === to.id
        || (!preset.to && ((preset.values[0] && preset.values[0][2]) || kind.item) === plugins.itemOf(kind, to))),
      kind.id + ' ' + to.id + ' has a preset');
    }
  }
  assert.deepEqual(plugins.kindOf('tide').presets.map((preset) => preset.to || null), ['next_high', 'next_low', null]);
});

test('each kind\'s first preset counts down to its first Count down to', () => {
  for (const kind of plugins.KINDS) {
    const counts = kind.presets[0].values.filter((v) => v[1] === 'until').map((v) => v[0]);
    assert.deepEqual(counts, [kind.to[0].id], kind.id);
  }
});

test('a new install starts with the Pebble app\'s own Calendar alone', () => {
  // The owner, 2026-12-04: "By default only the Pebble calendar is enabled." The timers,
  // Countdowns, Flights and Inpostor wait under Add a plugin countdown like the others.
  assert.deepEqual(plugins.startingIds(), ['calendar']);
  assert.equal(plugins.kindOf('calendar').plugin, plugins.OWN_CALENDAR);
});

test('Calendar starts in the Watch bar\'s middle, then its left, then its right; the others in two slots', () => {
  // The owner, 2026-12-06: the right slot is Calendar's third place. The timers start on the left
  // and the other events in the middle, each with the one beside it.
  assert.deepEqual(plugins.kindOf('calendar').showIn, [{ bar: 'top', slots: [1, 0, 2] }]);
  for (const kind of plugins.KINDS.filter((k) => k.id !== 'calendar')) {
    const first = kind.id === 'timer' || kind.id === 'pomodoro' ? [0, 1] : [1, 0];
    assert.deepEqual(kind.showIn, [{ bar: 'top', slots: first }], kind.id);
  }
});

test('kindOf knows only the catalog\'s kinds', () => {
  assert.equal(plugins.kindOf('tide').name, 'Tide');
  for (const id of ['', 'Tide', 'toString', '__proto__', 'hasOwnProperty', null, undefined, 3, {}]) {
    assert.equal(plugins.kindOf(id), null, String(id));
  }
});

test('kindOfPlugin finds the kind that counts down from a plugin, its uuid in either case', () => {
  for (const kind of plugins.KINDS) {
    assert.equal(plugins.kindOfPlugin(kind.plugin), kind, kind.id);
    assert.equal(plugins.kindOfPlugin(kind.plugin.toUpperCase()), kind, kind.id + ', in upper case');
  }
  for (const uuid of ['', 'calendar', '00000000-0000-0000-0001-000000000001', 'toString', '__proto__', null,
    undefined, 3, {}]) {
    assert.equal(plugins.kindOfPlugin(uuid), null, String(uuid));
  }
});

test('toOf finds a kind\'s Count down to choice; itemOf reads its item or the kind\'s', () => {
  const grid = plugins.kindOf('ukGrid');
  assert.equal(plugins.toOf(grid, 'greenest_time').name, 'Greenest half-hour');
  assert.equal(plugins.toOf(grid, 'deadline'), null);
  assert.equal(plugins.toOf(grid, undefined), null);
  assert.equal(plugins.itemOf(grid, plugins.toOf(grid, 'greenest_time')), 'grid');
  assert.equal(plugins.itemOf(grid, plugins.toOf(grid, 'cheapest_time')), 'tariff');
});

test('propertyOf: the property of the countdown\'s item a value reads; none of another plugin or item', () => {
  const grid = plugins.kindOf('ukGrid');
  const cheapest = { kind: grid, to: plugins.toOf(grid, 'cheapest_time') };
  const greenest = { kind: grid, to: plugins.toOf(grid, 'greenest_time') };
  const value = (path, source) => ({ source: source || grid.plugin, path: path, position: 1, id: '', name: '',
    format: '', decimals: '', pluginName: '', valueName: '' });
  assert.equal(plugins.propertyOf(cheapest, value('home/tariff/price')), 'price');
  assert.equal(plugins.propertyOf(greenest, value('home/tariff/price')), null, 'the tariff\'s, while it reads the grid');
  assert.equal(plugins.propertyOf(greenest, value('home/grid/carbon')), 'carbon');
  assert.equal(plugins.propertyOf(cheapest, value('home/tariff/price', plugins.kindOf('tide').plugin)), null,
    'another plugin\'s');
  assert.equal(plugins.propertyOf(cheapest, value('home/tariff/a/b')), null, 'no property of the item');
  assert.equal(plugins.propertyOf(cheapest, value('home/tariff/')), null);
  assert.equal(plugins.propertyOf(cheapest, value('home/tariff/constructor')), null, 'a name every Object has');
  assert.equal(plugins.propertyOf(cheapest, null), null);
});

test('fastestOf is the plugin\'s own refresh, a minute for the pushed Calendar', () => {
  assert.equal(plugins.fastestOf(plugins.kindOf('timer')), 30);
  assert.equal(plugins.fastestOf(plugins.kindOf('stroyCommute')), 120);
  assert.equal(plugins.fastestOf(plugins.kindOf('calendar')), 60);
});
