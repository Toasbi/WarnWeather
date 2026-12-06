// The countdown alerts the user keeps (countdown-settings.js, docs/adr/0010): the list, each
// countdown's own fields and its text card, read with the kind's defaults and written back with
// only what differs from them.
const test = require('node:test');
const assert = require('node:assert/strict');
const settingsLib = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const slots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');

/**
 * @param {Object} card A text card (plugin-value-slots.js SlotModel).
 * @returns {Object} What it shows: its text, each value's source, path, format and place, its
 *   Look and its icon, as the bake reads them.
 */
function shown(card) {
  return { text: card.text, values: card.values.map((v) => [v.source, v.path, v.format, v.position]),
    look: pluginValues.lookOf(card), icon: pluginValues.iconName(card) };
}

/**
 * @param {string} id A kind's id. @param {string} fields Its fields as stored.
 * @returns {Object} The countdown the settings keep with those fields.
 */
function read(id, fields) {
  const s = {};
  s[settingsLib.keyOf(id)] = fields;
  return settingsLib.countdownOf(s, id);
}

test('each kind keeps its fields under its own key, which its text card hangs off', () => {
  assert.equal(settingsLib.keyOf('timer'), 'countdownTimer');
  assert.equal(settingsLib.keyOf('swissTrains'), 'countdownSwissTrains');
  assert.equal(catalog.pluginValueKeys(settingsLib.keyOf('tide')).text, 'countdownTidePluginValueText');
  const keys = plugins.KINDS.map((kind) => settingsLib.keyOf(kind.id));
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) { assert.ok(!catalog.everySlotKey().includes(key), key); }
});

test('the list: the starting kinds while not set, none when emptied, else each kind once', () => {
  assert.deepEqual(settingsLib.listOf(null), plugins.startingIds());
  assert.deepEqual(settingsLib.listOf({}), plugins.startingIds());
  assert.deepEqual(settingsLib.listOf({ countdownList: 7 }), plugins.startingIds());
  assert.deepEqual(settingsLib.listOf({ countdownList: '' }), []);
  assert.deepEqual(settingsLib.listOf({ countdownList: 'tide~timer~nope~timer~toString' }), ['tide', 'timer']);
});

test('a list that names Calendar Enhanced, out until a later release, reads as if it weren\'t there', () => {
  // The owner, 2026-12-04: its kind left the catalog, while an install may have stored it in its
  // list and kept its own fields and text card.
  const S = { countdownList: 'timer~calendarEnhanced~flights', countdownCalendarEnhanced: '!top.1',
    countdownCalendarEnhancedPluginValueText: '{1}' };
  assert.deepEqual(settingsLib.listOf(S), ['timer', 'flights']);
  assert.deepEqual(settingsLib.countdownsOf(S).map((c) => c.kind.id), ['timer', 'flights']);
  assert.equal(settingsLib.countdownOf(S, 'calendarEnhanced'), null);
  assert.equal(settingsLib.formatList(['calendarEnhanced', 'flights']), 'flights', 'written without it');
  assert.equal(settingsLib.formatList(['calendarEnhanced', 'calendar']), null, 'the starting list, which is not set');
});

test('the list as written: the catalog\'s order, each kind once, nothing while it is the starting kinds', () => {
  assert.equal(settingsLib.formatList(plugins.startingIds()), null);
  assert.equal(settingsLib.formatList(plugins.startingIds().slice().reverse()), null);
  assert.equal(settingsLib.formatList([]), '');
  assert.equal(settingsLib.formatList(['tide', 'timer', 'nope', 'timer']), 'timer~tide');
  const added = plugins.startingIds().concat(['tide']);
  const stored = settingsLib.formatList(added);
  assert.deepEqual(settingsLib.listOf({ countdownList: stored }).slice().sort(), added.slice().sort());
  assert.deepEqual(settingsLib.listOf({ countdownList: settingsLib.formatList(['flights']) }), ['flights']);
});

test('countdownsOf reads the list\'s countdowns in its order', () => {
  const list = settingsLib.countdownsOf({ countdownList: 'flights~timer' });
  assert.deepEqual(list.map((c) => c.kind.id), ['flights', 'timer']);
});

test('a countdown with nothing stored is its kind\'s defaults', () => {
  const timer = settingsLib.countdownOf({}, 'timer');
  assert.equal(timer.kind, plugins.kindOf('timer'));
  assert.equal(timer.off, false);
  assert.deepEqual(timer.showIn, [{ bar: 'top', slots: [0, 1] }]);
  assert.equal(timer.replace, true);
  assert.equal(timer.seconds, 'lastMinute');
  assert.equal('bold' in timer, false, 'Bold is one setting, Bold values');
  assert.equal(timer.to.id, 'deadline');
  assert.equal(timer.lead, null);
  assert.equal(timer.whileOn, null);
  assert.equal(timer.check, 'auto');
  assert.equal(timer.every, 30);
  assert.deepEqual(timer.days, [true, true, true, true, true, false, false]);
  assert.deepEqual(timer.hours, [[420, 510], [1020, 1110]]);
  assert.deepEqual(shown(timer.text), shown(settingsLib.presetSlot(plugins.kindOf('timer'), 0)));

  const calendar = settingsLib.countdownOf(null, 'calendar');
  assert.deepEqual(calendar.showIn, [{ bar: 'top', slots: [1, 0, 2] }]);
  assert.equal(calendar.lead, 30);
  assert.equal(calendar.whileOn, 'left');
  assert.equal(calendar.check, null);
  assert.equal(calendar.every, 60);
  assert.equal(settingsLib.countdownOf({}, 'nope'), null);
});

test('defaults are fresh copies: changing one changes no other countdown', () => {
  const a = settingsLib.countdownOf({}, 'timer');
  a.showIn[0].slots.push(2);
  a.hours[0][0] = 0;
  a.days[6] = true;
  const b = settingsLib.countdownOf({}, 'timer');
  assert.deepEqual(b.showIn, [{ bar: 'top', slots: [0, 1] }]);
  assert.deepEqual(b.hours[0], [420, 510]);
  assert.equal(b.days[6], false);
  assert.deepEqual(plugins.kindOf('timer').showIn, [{ bar: 'top', slots: [0, 1] }]);
});

test('every field written and read back gives the same countdown', () => {
  const c = settingsLib.countdownOf({}, 'flights');
  Object.assign(c, {
    off: true, showIn: [{ bar: 'bar4', slots: [2] }, { bar: 'top', slots: [1, 0, 2] }], replace: false,
    seconds: 'always', to: plugins.toOf(c.kind, 'arrives_at'), lead: 45, check: 'schedule',
    every: 600, days: [false, true, false, true, false, true, true], hours: [[0, 1440], [1380, 60]], flick: 'icon'
  });
  const fields = settingsLib.formatFields(c);
  // The fifth field is the retired Bold, always empty.
  assert.equal(fields, '1!bar4.2,top.102!0!a!!arrives_at!45!!schedule!600!0101011!0000-2400.2300-0100!i');
  assert.deepEqual(read('flights', fields), c);
});

test('every Show seconds is written as its own code and read back', () => {
  for (const seconds of ['never', 'lastMinute', 'always']) {
    const c = settingsLib.countdownOf({}, 'timer');
    c.seconds = seconds;
    assert.equal(read('timer', settingsLib.formatFields(c)).seconds, seconds, seconds);
  }
  const c = settingsLib.countdownOf({}, 'timer');
  c.seconds = 'never';
  assert.equal(settingsLib.formatFields(c), '!!!n');
});

test('a countdown at its defaults is written as nothing, and the empty fields at the end go', () => {
  for (const kind of plugins.KINDS) {
    assert.equal(settingsLib.formatFields(settingsLib.countdownOf({}, kind.id)), '', kind.id);
  }
  const c = settingsLib.countdownOf({}, 'calendar');
  c.whileOn = 'hide';
  assert.equal(settingsLib.formatFields(c), '!!!!!!!hide');
  c.showIn = [];
  assert.equal(settingsLib.formatFields(c), '!-!!!!!!hide');
  assert.deepEqual(read('calendar', '!-!!!!!!hide').showIn, []);
});

test('a Show in the user picked is kept, even one that was Calendar\'s default before its right slot', () => {
  // Calendar's default gained the right slot (the owner, 2026-12-06). A Show in at the default is
  // written as nothing and takes the new one; a Show in of the user's own is written out and kept.
  const c = settingsLib.countdownOf({}, 'calendar');
  c.showIn = [{ bar: 'top', slots: [1, 0] }];
  assert.equal(settingsLib.formatFields(c), '!top.10');
  assert.deepEqual(read('calendar', '!top.10').showIn, [{ bar: 'top', slots: [1, 0] }]);
  assert.deepEqual(read('calendar', '').showIn, [{ bar: 'top', slots: [1, 0, 2] }]);
});

test('a field that is not well-formed reads as its default and costs no other field', () => {
  const defaults = settingsLib.countdownOf({}, 'swissTrains');
  const cases = {
    showIn: ['top.3', 'top.', '.0', 'nope.0', 'top.00', 'top.0123', 'top.0,top.1', 'top.0,', 'top-0'],
    seconds: ['x', 'never', 'A', 'toString', 'constructor'],
    to: ['nope', 'deadline', 'toString'],
    lead: ['0', '1441', 'x', '-5', '1.5', '0030'.repeat(2)],
    check: ['x', 'Auto', 'toString'],
    every: ['179', '21601', 'x', ''],
    days: ['111', '11111111', '1111102'],
    hours: ['0700-0700', '2500-0100', '0760-0800', '2400-0100', '0700', '0700-0800.', 'a',
      '0100-0200.0300-0400.0500-0600.0700-0800.0900-1000'],
    flick: ['I', 'icon', 'k', 'toString']
  };
  const at = { showIn: 1, seconds: 3, to: 5, lead: 6, check: 8, every: 9, days: 10, hours: 11, flick: 12 };
  for (const field of Object.keys(cases)) {
    for (const bad of cases[field]) {
      // The fifth field, the retired Bold, holds an earlier build's '1', which reads nothing.
      const fields = ['1', '', '0', '', '1', '', '', '', '', '', '', ''];
      fields[at[field]] = bad;
      const c = read('swissTrains', fields.join('!'));
      assert.deepEqual(c[field], defaults[field], field + ' ' + JSON.stringify(bad));
      assert.equal(c.off, true, field + ' ' + JSON.stringify(bad));
      assert.equal(c.replace, false, field + ' ' + JSON.stringify(bad));
    }
  }
});

test('withoutBold empties the Bold an earlier build kept and leaves every other field as it is', () => {
  const kept = '1!bar4.2,top.102!0!a!1!arrives_at!45!!schedule!600!0101011!0000-2400.2300-0100!i';
  const left = settingsLib.withoutBold(kept);
  assert.equal(left, '1!bar4.2,top.102!0!a!!arrives_at!45!!schedule!600!0101011!0000-2400.2300-0100!i');
  assert.deepEqual(read('flights', left), read('flights', kept), 'it reads as the countdown did');
  // The empty fields at the end go, as formatFields writes them.
  assert.equal(settingsLib.withoutBold('!!!n!1'), '!!!n');
  assert.equal(settingsLib.withoutBold('!!!!1'), '');
  // A setting with no Bold, or none at all, is left as it is.
  ['', '!!!n', '!!!!!arrives_at', undefined, null, 7].forEach((stored) =>
    assert.equal(settingsLib.withoutBold(stored), stored, String(stored)));
});

test('the edges that are well-formed are kept', () => {
  const trains = plugins.kindOf('swissTrains');
  assert.equal(read('swissTrains', '!!!!!!1').lead, 1);
  assert.equal(read('swissTrains', '!!!!!!' + plugins.LEAD_MAX).lead, plugins.LEAD_MAX);
  assert.equal(read('swissTrains', '!!!!!!!!!' + trains.check.fastest).every, trains.check.fastest);
  assert.equal(read('swissTrains', '!!!!!!!!!' + plugins.EVERY_MAX).every, plugins.EVERY_MAX);
  assert.deepEqual(read('swissTrains', '!!!!!!!!!!!0000-2400').hours, [[0, 1440]]);
  assert.deepEqual(read('swissTrains', '!!!!!!!!!!!2330-0030').hours, [[1410, 30]]);
  assert.deepEqual(read('swissTrains', '!!!!!!!!!!!0100-0200.0300-0400.0500-0600.0700-0800').hours.length, 4);
});

test('After a flick: Keep by default and written as nothing, Icon as its code; none for a kind that is no big alert', () => {
  const c = settingsLib.countdownOf({}, 'calendar');
  assert.equal(c.flick, 'keep');
  c.flick = 'icon';
  assert.equal(settingsLib.formatFields(c), '!!!!!!!!!!!!i');
  assert.equal(read('calendar', '!!!!!!!!!!!!i').flick, 'icon');
  c.flick = 'keep';
  assert.equal(settingsLib.formatFields(c), '');
  for (const kind of plugins.KINDS) {
    const one = read(kind.id, '!!!!!!!!!!!!i');
    assert.equal(one.flick, kind.flick ? 'icon' : null, kind.id);
    assert.equal(settingsLib.formatFields(one), kind.flick ? '!!!!!!!!!!!!i' : '', kind.id + ' writes back what it keeps');
  }
});

/**
 * @param {string} id A kind's id. @param {number} preset Its text card's preset.
 * @param {Object} [over] Fields over the countdown's: look over its card's Look.
 * @returns {Object} The countdown with that preset's card.
 */
function withPreset(id, preset, over) {
  const c = settingsLib.countdownOf({}, id);
  c.text = Object.assign(settingsLib.presetSlot(c.kind, preset), over && over.look ? { look: over.look } : {});
  if (over && over.flick) { c.flick = over.flick; }
  return c;
}

test('a big alert is a card that names something: a value of its item besides the times it counts to and ends at', () => {
  const big = {};
  for (const kind of plugins.KINDS) {
    big[kind.id] = kind.presets.map((preset, i) => settingsLib.isBigAlert(withPreset(kind.id, i)));
  }
  assert.deepEqual(big, {
    timer: [false, false, false], pomodoro: [false, false, false],
    calendar: [true, true, false], countdowns: [true, false],
    flights: [true, true, true, true], swissTrains: [true, true, false], stroyCommute: [true, true, false],
    laLiga: [true, true], tide: [false, false, false], ukGrid: [false, false, false], inpostor: [false, true]
  }, 'the name, a destination, a line, a gate or a sender; never a kind that is no big alert, nor the time left alone');
  assert.equal(settingsLib.isBigAlert(withPreset('calendar', 0, { look: 'text' })), true, 'its text alone');
  assert.equal(settingsLib.isBigAlert(withPreset('calendar', 0, { look: 'icon' })), false, 'its icon alone is small');
  const ends = withPreset('calendar', 2);
  ends.text.values[0] = Object.assign({}, ends.text.values[0], { path: 'calendar/event/ends_at' });
  assert.equal(settingsLib.isBigAlert(ends), false, 'the time it ends at names nothing');
  const other = withPreset('swissTrains', 0);
  other.text.values[0] = Object.assign({}, other.text.values[0], { source: 'another-plugin' });
  assert.equal(settingsLib.isBigAlert(other), false, 'another plugin\'s value shows --');
});

test('the After a flick the watch gets: Icon only with a card that draws one, Keep else, none for no big alert', () => {
  assert.equal(settingsLib.flickOf(withPreset('calendar', 0)), 'keep', 'Keep by default');
  assert.equal(settingsLib.flickOf(withPreset('calendar', 0, { flick: 'icon' })), 'icon', 'Icon + text');
  assert.equal(settingsLib.flickOf(withPreset('calendar', 0, { flick: 'icon', look: 'text' })), 'keep',
    'its text alone has no icon to shrink to');
  assert.equal(settingsLib.flickOf(withPreset('calendar', 2, { flick: 'icon' })), null, 'the time left alone');
  assert.equal(settingsLib.flickOf(withPreset('calendar', 0, { flick: 'icon', look: 'icon' })), null, 'its icon alone');
  assert.equal(settingsLib.flickOf(withPreset('timer', 0)), null, 'a timer');
});

test('a kind without a lead, an end or a Check when keeps none, whatever is stored', () => {
  const timer = read('timer', '!!!!!!45!hide');
  assert.equal(timer.lead, null);
  assert.equal(timer.whileOn, null);
  const calendar = read('calendar', '!!!!!!!!always!600');
  assert.equal(calendar.check, null);
  assert.equal(calendar.every, 60);
});

test('a kind without Updates checks as it starts, whatever Check when and interval are stored', () => {
  for (const id of ['timer', 'pomodoro']) {
    const kind = plugins.kindOf(id);
    const c = read(id, '!!!!!!!!always!600');
    assert.deepEqual([c.check, c.every], [kind.check.mode, kind.check.every], id);
    assert.deepEqual([read(id, '!!!!!!!!schedule!3600').check, read(id, '!!!!!!!!!7200').every],
      [kind.check.mode, kind.check.every], id);
  }
  const flights = read('flights', '!!!!!!!!always!600');
  assert.deepEqual([flights.check, flights.every], ['always', 600], 'a kind with Updates keeps its own');
});

test('fields past the last one are not read', () => {
  assert.deepEqual(read('tide', '!!!!!!!!!!!!extra!more'), settingsLib.countdownOf({}, 'tide'));
});

test('each of the text card\'s settings not set is the kind\'s first preset\'s', () => {
  const kind = plugins.kindOf('calendar');
  const first = shown(settingsLib.presetSlot(kind, 0));
  const s = {};
  const keys = catalog.pluginValueKeys(settingsLib.keyOf('calendar'));
  assert.deepEqual(shown(settingsLib.countdownOf(s, 'calendar').text), first);
  s[keys.text] = 'At {1}';
  assert.deepEqual(shown(settingsLib.countdownOf(s, 'calendar').text), Object.assign({}, first, { text: 'At {1}' }));
  s[keys.values] = slots.formatValues(settingsLib.presetSlot(kind, 1).values);
  let card = shown(settingsLib.countdownOf(s, 'calendar').text);
  assert.deepEqual(card.values.map((v) => [v[1], v[2]]), [['calendar/event/name', ''], ['calendar/event/starts_at', 'hm']]);
  assert.equal(card.look, 'both');
  assert.equal(card.icon, 'calendar');
  s[keys.look] = 'text';
  s[keys.icon] = 'wifi';
  card = shown(settingsLib.countdownOf(s, 'calendar').text);
  assert.equal(card.text, 'At {1}');
  assert.equal(card.look, 'text');
  assert.equal(card.icon, 'wifi');
  // Every value taken out is a card without values, not the preset again.
  s[keys.values] = '';
  assert.deepEqual(settingsLib.countdownOf(s, 'calendar').text.values, []);
});

test('a preset\'s stored settings are its text card as the settings keep it', () => {
  for (const kind of plugins.KINDS) {
    kind.presets.forEach((preset, i) => {
      const stored = settingsLib.storedPreset(kind, i);
      const keys = catalog.pluginValueKeys(settingsLib.keyOf(kind.id));
      const s = {};
      settingsLib.CARD_PARTS.forEach((part) => { s[keys[part]] = stored[part]; });
      assert.deepEqual(shown(settingsLib.countdownOf(s, kind.id).text), shown(settingsLib.presetSlot(kind, i)),
        kind.id + ' ' + i);
      assert.ok(pluginValues.formsOf(stored.icon).length > 0, kind.id + ' ' + i + ': an icon the Icon row offers');
    });
  }
});

test('a preset\'s values are the kind\'s plugin, its item, or another item where it names one', () => {
  const grid = plugins.kindOf('ukGrid');
  const green = settingsLib.presetSlot(grid, 1);
  assert.equal(green.text, 'Green {1}');
  assert.deepEqual(green.values.map((v) => [v.source, v.path, v.format, v.position]),
    [[grid.plugin, 'home/grid/greenest_time', 'until', 1]]);
  assert.deepEqual(settingsLib.presetSlot(grid, 0).values.map((v) => v.path), ['home/tariff/cheapest_time']);
  for (const value of green.values) {
    assert.deepEqual(slots.valuesOf(slots.formatValues([value]))[0].path, value.path);
  }
});

test('a preset shows the kind\'s icon where the watch draws it, else the text alone', () => {
  for (const kind of plugins.KINDS) {
    const preset = settingsLib.presetSlot(kind, 0);
    assert.deepEqual([preset.look, preset.icon], ['both', kind.icon], kind.id + ': the watch draws its icon');
  }
  const undrawn = settingsLib.presetSlot(Object.assign({}, plugins.kindOf('timer'), { icon: 'hourglass' }), 0);
  assert.equal(undrawn.look, 'text');
  assert.equal(undrawn.icon, '');
});

test('a countdown\'s own settings: its setting and its text card\'s, each set, which it is read from as it is', () => {
  const keys = catalog.pluginValueKeys(settingsLib.keyOf('calendar'));
  const S = { countdownCalendar: '!top.2', countdownTimer: '1', countdownList: 'calendar', statusTopLeft: 'battery' };
  S[keys.text] = '{1}';
  S[keys.values] = slots.formatValues(settingsLib.presetSlot(plugins.kindOf('calendar'), 2).values);
  S[keys.look] = undefined;
  S[keys.every] = '60';
  assert.deepEqual(settingsLib.ownSettings(S, 'calendar'),
    { countdownCalendar: '!top.2', [keys.text]: '{1}', [keys.values]: S[keys.values] });
  assert.deepEqual(settingsLib.countdownOf(settingsLib.ownSettings(S, 'calendar'), 'calendar'),
    settingsLib.countdownOf(S, 'calendar'));
  assert.deepEqual(settingsLib.ownSettings(null, 'calendar'), {});
  assert.deepEqual(settingsLib.ownSettings({}, 'tide'), {});
});

test('a countdown is read only while it may show: enabled, with a slot ticked', () => {
  const c = settingsLib.countdownOf({}, 'timer');
  assert.equal(settingsLib.wanted(c), true);
  assert.equal(settingsLib.wanted(Object.assign({}, c, { off: true })), false);
  assert.equal(settingsLib.wanted(Object.assign({}, c, { showIn: [] })), false);
  assert.equal(settingsLib.wanted(Object.assign({}, c, { showIn: [{ bar: 'top', slots: [] }] })), false);
});
