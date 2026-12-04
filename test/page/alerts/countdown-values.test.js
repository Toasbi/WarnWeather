// test/page/alerts/countdown-values.test.js — a countdown dialog's Values card on the settings page
// (countdown-schema.js valuesCard, countdown-page.js): the kind's presets as radio buttons, and
// under More options Count down to, the text card's Look, Icon and Alert text (the Plugin value
// page's text card, which the countdown owns: plugin-value-page.js addOwner), Show seconds and
// Bold. A preset that names its time sets Count down to; the others count down to what it holds,
// and Count down to takes the text card along. The card's More options open by themselves for a
// countdown of the user's own, and Remove countdown puts the card back.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/config-ui/lib/ui.js');
const page = require('../../../src/pkjs/page/alerts/countdown-page.js');
const valuePage = require('../../../src/pkjs/page/status-bars/plugin-value-page.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const countdownText = require('../../../src/pkjs/alerts/domain/countdown-text.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { EMERY, alertsTab, openDialog } = require('../../helpers/countdown-page.js');
const { inOrder } = require('../../helpers/page-rows.js');
const { pluginValuePick } = require('../../helpers/status-slots.js');
const { reading } = require('../../helpers/plugin-host.js');

/** The Pebble app's own Calendar, as the phone lists it. */
const CALENDAR = { uuid: plugins.kindOf('calendar').plugin, name: 'Calendar', items: [{ category: 'calendar',
  item: 'event', multiple: true, properties: ['name', 'starts_at', 'ends_at', 'location'] }] };
/** UK Grid, whose two times are of two items. */
const UK_GRID = { uuid: plugins.kindOf('ukGrid').plugin, name: 'UK Grid', items: [
  { category: 'home', item: 'tariff', multiple: false, properties: ['cheapest_time', 'price'] },
  { category: 'home', item: 'grid', multiple: false, properties: ['greenest_time', 'carbon'] }] };

/**
 * The real settings page on an emery whose Pebble app reads plugins, a countdown's dialog open.
 * @param {string} id A kind's id. @param {Object} [cfg] Stored settings.
 * @param {Object} [userData] What the phone handed the page (its plugins).
 * @returns {Object} The harness's page (test/helpers/page-harness.js).
 */
function dialog(id, cfg, userData) {
  const list = plugins.startingIds().includes(id) ? {} : { countdownList: id };
  const p = alertsTab(Object.assign(list, cfg || {}), userData);
  openDialog(p, id);
  return p;
}

/**
 * @param {Object} S Settings. @param {string} id A kind's id.
 * @returns {Object} The countdown the settings keep.
 */
const kept = (S, id) => settings.countdownOf(S, id);

/**
 * @param {Object} S Settings. @param {string} id A kind's id.
 * @returns {{to: string, text: string, values: string[]}} What its countdown counts down to and
 *   its text card, each value as its path and Format.
 */
function cardOf(S, id) {
  const countdown = kept(S, id);
  return { to: countdown.to.id, text: countdown.text.text,
    values: countdown.text.values.map((v) => v.path + (v.format ? ':' + v.format : '')) };
}

/**
 * @param {Object} p A booted page. @param {string} id A kind's id.
 * @returns {number[]} The presets ticked in its dialog, by their place.
 */
function ticked(p, id) {
  const re = new RegExp('aria-checked="true" data-action="' + page.ACTS.preset + '" data-action-arg="'
    + settings.keyOf(id) + '/(\\d+)"', 'g');
  return [...p.modal.innerHTML.matchAll(re)].map((m) => Number(m[1]));
}

/**
 * Settings whose countdown keeps a text card of its own.
 * @param {string} id A kind's id. @param {string} text Its text.
 * @param {Array<Array>} values [property, Format, item?] each, of the kind's plugin.
 * @param {Object} [over] Settings over them.
 * @returns {Object} The settings.
 */
function ownCard(id, text, values, over) {
  const kind = plugins.kindOf(id);
  const keys = catalog.pluginValueKeys(settings.keyOf(id));
  const S = Object.assign({}, over || {});
  S[keys.text] = text;
  S[keys.values] = pluginSlots.formatValues(values.map((v) => ({ source: kind.plugin,
    path: kind.category + '/' + (v[2] || kind.item) + '/' + v[0], position: 1, id: '', name: '', format: v[1],
    decimals: '', pluginName: kind.name, valueName: 'Kept name' })));
  return S;
}

/**
 * Settings that keep a countdown with some of its fields changed.
 * @param {string} id A kind's id. @param {function(Object): void} change Changes its countdown.
 * @returns {Object} The settings.
 */
function packed(id, change) {
  const countdown = kept({}, id);
  change(countdown);
  return { [settings.keyOf(id)]: settings.formatFields(countdown) };
}

/**
 * Count down to picked, as the row's change runs it.
 * @param {Object} S Settings. @param {string} id A kind's id. @param {string} to The time picked.
 * @returns {void}
 */
function countTo(S, id, to) {
  const key = settings.keyOf(id);
  page.fieldPicked(S, '', to, EMERY, key + 'CountTo', { key: key, field: 'to' });
}

test('the Values card: the presets as radio buttons, then under More options Count down to, Look, Icon, Alert text, '
  + 'Show seconds and Bold', () => {
  const p = dialog('calendar');
  let html = p.modal.innerHTML;
  inOrder(html, ['>Disable<', '>Values<', '<div role="radiogroup" aria-label="Presets">',
    'class="vtick rad on" role="radio" aria-checked="true"', '>Name and time left<', '>Name and start time<',
    '>Time left<', 'More options', '>Show in<']);
  assert.ok(!html.includes('>Count down to<'), 'folded under More options');
  p.openAllMore('modal');
  html = p.modal.innerHTML;
  inOrder(html, ['aria-label="Presets"', '<div class="lbl">Count down to</div>',
    'Next event starts. Skips all-day events.', '<div class="lbl">Look</div>', '<div class="lbl">Icon</div>',
    'aria-label="Alert text"', '<div class="lbl">Show seconds</div>', page.SECONDS_HINTS.lastMinute,
    '<div class="lbl">Bold</div>', 'Fewer options', '>Show in<']);
  assert.ok(html.includes('data-k="countdownCalendarPluginValueLook" data-v="both"'));
  // A kind with several times lists them; its hint is what it skips, where it skips any.
  assert.deepEqual(page.toOptions({}, EMERY, { key: 'countdownFlights' }),
    [['Take-off', 'departs_at'], ['Landing', 'arrives_at']]);
  assert.equal(page.toHint({}, EMERY, { key: 'countdownFlights' }), 'Skips cancelled flights.');
  assert.equal(page.toHint({}, EMERY, { key: 'countdownTide' }), null);
  assert.equal(page.toHint({}, EMERY, { key: 'countdownInpostor' }),
    'Collect by. Counts only parcels that are ready to collect.');
  const flights = dialog('flights');
  flights.openAllMore('modal');
  assert.ok(flights.modal.innerHTML.includes('data-select="countdownFlightsCountTo"'));
  assert.equal(page.presetsBlock({}, EMERY, {}, { key: 'nope' }), '', 'no countdown, no presets');
});

test('a preset picked writes its text and values, its Look and icon stay; the first is stored as nothing', () => {
  const p = dialog('calendar');
  p.openAllMore('modal');
  p.tapSegment('countdownCalendarPluginValueLook', 'text', 'modal');
  p.tapAction(page.ACTS.preset, 'countdownCalendar/1', 'modal');
  assert.deepEqual(cardOf(p.S, 'calendar'), { to: 'starts_at', text: '{1} {2}',
    values: ['calendar/event/name', 'calendar/event/starts_at:hm'] });
  assert.deepEqual(ticked(p, 'calendar'), [1]);
  assert.equal(kept(p.S, 'calendar').text.look, 'text', 'its Look stays');
  p.tapAction(page.ACTS.preset, 'countdownCalendar/2', 'modal');
  assert.deepEqual(cardOf(p.S, 'calendar').values, ['calendar/event/starts_at:until']);
  assert.equal(cardOf(p.S, 'calendar').text, '{1}');
  p.doneDialog();
  const stored = p.stored();
  assert.equal(stored.countdownCalendarPluginValueText, '{1}');
  assert.equal(stored.countdownCalendarPluginValueLook, 'text');
  assert.equal(stored.countdownCalendarPluginValueIcon, undefined, 'the icon it starts with');
  p.openEditSheet('countdown:countdownCalendar');
  p.tapAction(page.ACTS.preset, 'countdownCalendar/0', 'modal');
  p.openAllMore('modal');
  p.tapSegment('countdownCalendarPluginValueLook', 'both', 'modal');
  p.doneDialog();
  assert.deepEqual(Object.keys(p.stored()).filter((k) => k.startsWith('countdownCalendar')), []);
  // A preset the kind doesn't have, or no countdown, changes nothing.
  ['countdownCalendar/3', 'countdownCalendar/-1', 'countdownCalendar/0.5', 'nope/0'].forEach((arg) =>
    assert.equal(page.presetPicked(arg, {}), null, arg));
});

test('a preset that names its time sets Count down to; the others count down to what it holds', () => {
  const tide = dialog('tide');
  tide.openAllMore('modal');
  tide.openModalSelect('countdownTideCountTo');
  tide.pickOption('countdownTideCountTo', 'next_low');
  assert.deepEqual(cardOf(tide.S, 'tide'), { to: 'next_low', text: 'Low {1}', values: ['tide/spot/next_low:until'] },
    'High water and time left gives way to Low water\'s');
  assert.deepEqual(ticked(tide, 'tide'), [1]);
  tide.tapAction(page.ACTS.preset, 'countdownTide/2', 'modal');
  assert.deepEqual(cardOf(tide.S, 'tide'), { to: 'next_low', text: '{1}', values: ['tide/spot/next_low:until'] },
    'Time left counts down to low water');
  assert.deepEqual(ticked(tide, 'tide'), [2]);
  tide.tapAction(page.ACTS.preset, 'countdownTide/0', 'modal');
  assert.deepEqual(cardOf(tide.S, 'tide'), { to: 'next_high', text: 'High {1}', values: ['tide/spot/next_high:until'] });
  assert.equal(tide.S.countdownTideCountTo, 'next_high', 'the row shows it');
  // Flights: the time left follows Landing; take-off time is take-off's.
  const S = {};
  countTo(S, 'flights', 'arrives_at');
  assert.deepEqual(cardOf(S, 'flights').values, ['travel/flight/name', 'travel/flight/arrives_at:until']);
  assert.equal(page.presetAt(kept(S, 'flights')), 0, 'still Flight and time left');
  page.presetPicked('countdownFlights/3', S);
  assert.deepEqual(cardOf(S, 'flights'), { to: 'arrives_at', text: '{1} {2}',
    values: ['travel/flight/gate', 'travel/flight/arrives_at:until'] });
  page.presetPicked('countdownFlights/1', S);
  assert.deepEqual(cardOf(S, 'flights'), { to: 'departs_at', text: '{1} {2}',
    values: ['travel/flight/name', 'travel/flight/departs_at:hm'] });
  // UK Grid: Greenest is of another item, which Count down to reads from then.
  const grid = {};
  page.presetPicked('countdownUkGrid/1', grid);
  assert.deepEqual(cardOf(grid, 'ukGrid'), { to: 'greenest_time', text: 'Green {1}',
    values: ['home/grid/greenest_time:until'] });
  page.presetPicked('countdownUkGrid/2', grid);
  assert.deepEqual(cardOf(grid, 'ukGrid'), { to: 'cheapest_time', text: '{1}', values: ['home/tariff/cheapest_time:until'] },
    'Time left is of the tariff');
  countTo(grid, 'ukGrid', 'greenest_time');
  assert.deepEqual(cardOf(grid, 'ukGrid'), { to: 'greenest_time', text: 'Green {1}',
    values: ['home/grid/greenest_time:until'] }, 'another item\'s time takes its preset');
});

test('Count down to keeps a text of your own, its time moved to the new one unless it shows that already', () => {
  const S = ownCard('flights', 'Gate {1} {2}', [['gate', ''], ['departs_at', 'until']]);
  countTo(S, 'flights', 'arrives_at');
  assert.deepEqual(cardOf(S, 'flights'), { to: 'arrives_at', text: 'Gate {1} {2}',
    values: ['travel/flight/gate', 'travel/flight/arrives_at:until'] });
  const values = kept(S, 'flights').text.values;
  assert.deepEqual(values.map((v) => v.valueName), ['Kept name', ''], 'the moved one is named as the phone lists it');
  const both = ownCard('tide', 'H {1} L {2}', [['next_high', 'hm'], ['next_low', 'hm']]);
  countTo(both, 'tide', 'next_low');
  assert.deepEqual(cardOf(both, 'tide'), { to: 'next_low', text: 'H {1} L {2}',
    values: ['tide/spot/next_high:hm', 'tide/spot/next_low:hm'] });
  // A time the kind doesn't have, or the one it counts down to, changes nothing.
  const before = JSON.stringify(both);
  countTo(both, 'tide', 'nope');
  countTo(both, 'tide', 'next_low');
  assert.equal(JSON.stringify(both), before);
});

test('Show seconds and Bold are the countdown\'s, packed in its setting; each choice says what it does', () => {
  const p = dialog('timer');
  p.openAllMore('modal');
  p.tapSegment('countdownTimerSeconds', 'always', 'modal');
  assert.ok(p.modal.innerHTML.includes(page.SECONDS_HINTS.always));
  p.tapSegment('countdownTimerBold', 'always', 'modal');
  assert.ok(p.modal.innerHTML.includes('The alert text shows in bold.'));
  assert.equal(kept(p.S, 'timer').seconds, 'always');
  assert.equal(kept(p.S, 'timer').bold, true);
  p.doneDialog();
  assert.equal(p.stored().countdownTimer, settings.formatFields(kept(p.S, 'timer')));
  assert.equal(p.stored().countdownTimerSeconds, undefined, 'the rows are the page\'s');
  ['never', 'lastMinute', 'always'].forEach((choice) =>
    assert.equal(page.secondsHint({}, EMERY, { value: choice }), page.SECONDS_HINTS[choice], choice));
  assert.equal(page.secondsHint({}, EMERY, { value: 'nope' }), null);
  assert.equal(page.boldHint({}, EMERY, { value: 'off' }), null);
  // A choice the rows don't offer changes nothing.
  const S = {};
  page.fieldPicked(S, '', 'sometimes', EMERY, 'countdownTimerSeconds', { key: 'countdownTimer', field: 'seconds' });
  page.fieldPicked(S, '', 'on', EMERY, 'countdownTimerBold', { key: 'countdownTimer', field: 'bold' });
  assert.deepEqual(S, {});
});

test('the Look and Icon start at the kind\'s: its icon where the watch draws it, else Text', () => {
  const p = dialog('calendar');
  assert.equal(p.S.countdownCalendarPluginValueLook, 'both');
  assert.equal(p.S.countdownCalendarPluginValueIcon, 'calendar');
  assert.equal(page.cardDefault(EMERY, { key: 'countdownCalendar', part: 'icon' }), 'calendar');
  assert.equal(page.cardDefault(EMERY, { key: 'countdownTimer', part: 'look' }),
    settings.storedPreset(plugins.kindOf('timer'), 0).look);
  assert.equal(page.cardDefault(EMERY, { key: 'nope', part: 'look' }), undefined);
});

/** Timer's plugin as the phone lists it: its time, its state and its time left, none on or off. */
const TIMER = { uuid: plugins.kindOf('timer').plugin, name: 'Timer', items: [{ category: 'activity', item: 'session',
  multiple: false, properties: ['deadline', 'state', 'duration'] }] };
/** The Look row's hint where its Icon is greyed out (plugin-value-page.js LOOK_NEITHER_HINT). */
const LOOK_NEITHER = 'The Icon look is available only for values that can be on or off.';

/**
 * Hold the Timer's card as it starts, in a countdown's settings or a Plugin value slot's alike.
 * @param {Object} S Settings (written). @param {string} key The card's key.
 * @returns {{slotKey: string}} Its dialog's args.
 */
function timerCard(S, key) {
  const keys = catalog.pluginValueKeys(key);
  const start = settings.storedPreset(plugins.kindOf('timer'), 0);
  settings.CARD_PARTS.forEach((part) => { S[keys[part]] = start[part]; });
  return { slotKey: key };
}

test('a countdown\'s icon that turns is never held off: it is on while the countdown runs, off while it is paused',
  (t) => {
    global.INJECTED_USERDATA = { plugins: [TIMER] };
    t.after(() => { delete global.INJECTED_USERDATA; });
    const S = {};
    const timer = timerCard(S, 'countdownTimer');
    const slot = timerCard(S, 'statusTopLeft');
    const greyed = (args) => valuePage.iconOptions(S, EMERY, args)
      .filter((o) => o[2] && o[2].disabled && !o[2].groupHeader).map((o) => o[1]);
    assert.deepEqual(greyed(slot), ['switch', 'wifi', 'bluetooth'], 'a slot: its time is neither on nor off');
    assert.deepEqual(greyed(timer), [], 'the countdown\'s: none');
    assert.equal(valuePage.iconHint(S, EMERY, slot), 'This value can\'t be on or off, so the icon always shows as off.');
    assert.equal(valuePage.iconHint(S, EMERY, timer), 'The icon shows as off while the countdown is paused.');
    const fit = global.PConf.onChange.get('pluginValueFit');
    [slot, timer].forEach((args) => fit(S, 'text', 'both', EMERY, catalog.pluginValueKeys(args.slotKey).look, args));
    assert.deepEqual([S[catalog.pluginValueKeys('statusTopLeft').icon], S[catalog.pluginValueKeys('countdownTimer').icon]],
      ['plug', 'timer'], 'as the Look turns to Icon + text, a slot takes Plug; the countdown keeps the Stopwatch');
  });

test('a countdown\'s card says how an icon that turns shows: off while it is paused, or always on where it can\'t be',
  (t) => {
    global.INJECTED_USERDATA = { plugins: [TIMER] };
    t.after(() => { delete global.INJECTED_USERDATA; });
    /**
     * @param {string} key A card's key. @param {string} icon The icon it holds.
     * @returns {Array} Its Icon row's hint, and the notes in its list: the one under the icons that turn.
     */
    const words = (key, icon) => {
      const keys = catalog.pluginValueKeys(key);
      const S = { [keys.look]: 'both', [keys.icon]: icon };
      return [valuePage.iconHint(S, EMERY, { slotKey: key }),
        valuePage.iconOptions(S, EMERY, { slotKey: key }).filter((o) => o[2] && o[2].desc).map((o) => o[2].desc)];
    };
    const PAUSES = ['The icon shows as off while the countdown is paused.',
      ['These icons show as off while the countdown is paused.']];
    const RUNS = ['This countdown can\'t be paused, so the icon always shows as on.',
      ['This countdown can\'t be paused, so these icons always show as on.']];
    assert.deepEqual(plugins.KINDS.filter((kind) => kind.paused).map((kind) => kind.id), ['timer', 'pomodoro']);
    plugins.KINDS.forEach((kind) =>
      assert.deepEqual(words(settings.keyOf(kind.id), 'switch'), kind.paused ? PAUSES : RUNS, kind.id));
    assert.equal(words('countdownFlights', 'plane')[0], null, 'an icon that stays the same: no hint');
    assert.deepEqual(words('statusTopLeft', 'wifi'), ['The icon turns on and off with the value.',
      ['These icons turn on and off with the value.']], 'a Plugin value slot\'s, as before');
  });

test('a countdown\'s card offers every Look whatever its values are; a slot with the same values greys out Icon, as before',
  (t) => {
    global.INJECTED_USERDATA = { plugins: [TIMER] };
    t.after(() => { delete global.INJECTED_USERDATA; });
    const neither = global.PConf.whenResolvers.get('pluginValueNeither');
    const hint = global.PConf.hintResolvers.get('pluginValueLookHint');
    const fit = global.PConf.onChange.get('pluginValueFit');
    const S = {};
    const timer = timerCard(S, 'countdownTimer');
    const slot = timerCard(S, 'statusTopLeft');
    assert.deepEqual([neither(S, EMERY, timer), hint(S, EMERY, timer)], [false, null], 'the countdown\'s Icon look');
    assert.deepEqual([neither(S, EMERY, slot), hint(S, EMERY, slot)], [true, LOOK_NEITHER], 'the slot\'s');
    // The Icon look picked: the countdown keeps it, the slot goes back to Text.
    [timer, slot].forEach((args) => {
      const keys = catalog.pluginValueKeys(args.slotKey);
      S[keys.look] = 'icon';
      fit(S, 'both', 'icon', EMERY, keys.look, args);
    });
    assert.deepEqual([S[catalog.pluginValueKeys('countdownTimer').look], S[catalog.pluginValueKeys('statusTopLeft').look]],
      ['icon', 'text']);
    // In the Timer's dialog: Icon + text, Text and Icon, none greyed out and no hint, and Icon picked stays.
    const p = dialog('timer', {}, { plugins: [TIMER] });
    p.openAllMore('modal');
    const html = p.modal.innerHTML;
    ['both', 'text', 'icon'].forEach((look) =>
      assert.ok(html.includes('data-k="countdownTimerPluginValueLook" data-v="' + look + '"'), look));
    assert.ok(!html.includes('data-k="countdownTimerPluginValueLook" data-v="icon" disabled'), 'Icon not greyed out');
    assert.ok(!html.includes(LOOK_NEITHER), 'no hint');
    p.tapSegment('countdownTimerPluginValueLook', 'icon', 'modal');
    assert.equal(p.S.countdownTimerPluginValueLook, 'icon');
    assert.equal(p.S.countdownTimerPluginValueIcon, 'timer', 'the Stopwatch, which turns with the countdown');
  });

test('a countdown\'s card offers every icon in the Icon look, and keeps one that stays the same; a slot offers the icons that turn, as before',
  (t) => {
    global.INJECTED_USERDATA = { plugins: [TIMER] };
    t.after(() => { delete global.INJECTED_USERDATA; });
    const S = {};
    const timer = timerCard(S, 'countdownTimer');
    const slot = timerCard(S, 'statusTopLeft');
    [timer, slot].forEach((args) => { S[catalog.pluginValueKeys(args.slotKey).look] = 'icon'; });
    /**
     * @param {{slotKey: string}} args A card's dialog args.
     * @returns {string[]} The groups its Icon row lists.
     */
    const groups = (args) => valuePage.iconOptions(S, EMERY, args).filter((o) => o[2] && o[2].groupHeader)
      .map((o) => o[0]);
    assert.deepEqual(groups(timer), ['On or off', 'Phone and home', 'Countdowns', 'Weather', 'Sun and moon', 'Health'],
      'the countdown\'s: its icon alone shows while the countdown does');
    assert.deepEqual(groups(slot), ['On or off'], 'the slot\'s: an icon that stays the same would show nothing of the value');
    // In the Flights dialog, the Icon look keeps the Plane, which stays the same.
    const p = dialog('flights');
    p.openAllMore('modal');
    p.tapSegment('countdownFlightsPluginValueLook', 'icon', 'modal');
    assert.deepEqual([p.S.countdownFlightsPluginValueLook, p.S.countdownFlightsPluginValueIcon], ['icon', 'plane']);
  });

test('More options open by themselves for a countdown of your own; Show in\'s while Replace slot text is off', () => {
  const values = { key: 'countdownFlights', card: 'values' };
  assert.equal(page.own({}, EMERY, values), false, 'as the kind starts');
  const keys = catalog.pluginValueKeys('countdownFlights');
  const own = (over) => page.own(Object.assign({}, over), EMERY, values);
  assert.equal(own({ [keys.text]: 'Flight {1} {2}' }), true, 'its own text');
  assert.equal(own({ [keys.look]: 'text' }), true, 'its own Look');
  assert.equal(own({ [keys.icon]: 'train' }), true, 'its own icon');
  const flights = plugins.kindOf('flights');
  assert.equal(own(packed('flights', (c) => { c.to = plugins.toOf(flights, 'arrives_at'); })), true, 'another time');
  assert.equal(own(packed('flights', (c) => { c.seconds = 'always'; })), true, 'Show seconds');
  assert.equal(own(packed('flights', (c) => { c.bold = true; })), true, 'Bold');
  assert.equal(own(packed('flights', (c) => { c.lead = 45; })), false, 'not Show when: its card is another');
  const preset = {};
  page.presetPicked('countdownFlights/2', preset);
  assert.equal(own(preset), false, 'another preset is the kind\'s');
  assert.equal(page.own({}, EMERY, { key: 'countdownFlights', card: 'showIn' }), false);
  assert.equal(page.own(packed('flights', (c) => { c.replace = false; }), EMERY,
    { key: 'countdownFlights', card: 'showIn' }), true);
  assert.equal(page.own({}, EMERY, { key: 'nope', card: 'values' }), false);
  const fold = (p) => /data-more="dlg:countdown:countdownFlights\/1#more" aria-expanded="(\w+)"/.exec(p.modal.innerHTML)[1];
  assert.equal(fold(dialog('flights')), 'false');
  assert.equal(fold(dialog('flights', packed('flights', (c) => { c.seconds = 'always'; }))), 'true');
});

test('Remove countdown puts its text card back to the kind\'s', () => {
  const S = ownCard('tide', 'H {1}', [['next_high', 'hm']],
    Object.assign({ countdownList: 'tide' }, packed('tide', (c) => { c.seconds = 'always'; })));
  S[catalog.pluginValueKeys('countdownTide').look] = 'text';
  page.removePicked('countdownTide', S);
  const start = settings.storedPreset(plugins.kindOf('tide'), 0);
  const keys = catalog.pluginValueKeys('countdownTide');
  settings.CARD_PARTS.forEach((part) => assert.equal(S[keys[part]], start[part], part));
  assert.equal(S.countdownTide, undefined);
});

test('the text card is the countdown\'s: Alert text, and Add value opens its own Add values of the item it reads',
  () => {
    const p = dialog('calendar', {}, { plugins: [CALENDAR] });
    p.openAllMore('modal');
    let html = p.modal.innerHTML;
    inOrder(html, ['data-edit-sheet="' + valuePage.ADD + ':countdownCalendar"', '>Add value<',
      'aria-label="Alert text"', 'In a narrow slot, the watch shortens a long name so that the time fits.']);
    assert.match(html, /data-edit-sheet="pluginValueValue:countdownCalendar\/2"[^>]*>\s*<span class="vn">Time left<\/span>/,
      'its time as Time until is Time left');
    p.openNestedSheet(valuePage.ADD + ':countdownCalendar');
    html = p.modal.innerHTML;
    inOrder(html, ['<span class="dlg-kick">Calendar</span>', '>Add values<', '>Name<', 'Already in the alert text',
      '>Starts<', '>Ends<', '>Location<', 'Select the values to show.']);
    assert.ok(!html.includes('data-select="countdownCalendarPluginValueAddPlugin"'), 'no plugin to pick');
    assert.ok(!html.includes('Quick setup'), 'the countdown\'s presets are its own');
    p.tapAction('pluginValueAddTick', 'countdownCalendar/v0.3.p1', 'modal');
    p.doneDialog();
    assert.deepEqual(cardOf(p.S, 'calendar'), { to: 'starts_at', text: '{1} {2} {3}',
      values: ['calendar/event/name', 'calendar/event/starts_at:until', 'calendar/event/location'] });
    assert.ok(p.modal.innerHTML.includes('id="esheet-ttl-countdown:countdownCalendar"'), 'back in its dialog');
    // UK Grid's Add values lists the item Count down to reads.
    const grid = dialog('ukGrid', {}, { plugins: [UK_GRID] });
    grid.openAllMore('modal');
    grid.openNestedSheet(valuePage.ADD + ':countdownUkGrid');
    assert.ok(grid.modal.innerHTML.includes('>Price<') && !grid.modal.innerHTML.includes('>Carbon<'));
    const greenest = dialog('ukGrid', packed('ukGrid', (c) => { c.to = plugins.toOf(plugins.kindOf('ukGrid'),
      'greenest_time'); }), { plugins: [UK_GRID] });
    greenest.openAllMore('modal');
    greenest.openNestedSheet(valuePage.ADD + ':countdownUkGrid');
    assert.ok(greenest.modal.innerHTML.includes('>Carbon<') && !greenest.modal.innerHTML.includes('>Price<'));
  });

test('Add value is greyed out with why while the phone doesn\'t list the countdown\'s plugin', () => {
  const p = dialog('timer', {}, { plugins: [CALENDAR] });
  p.openAllMore('modal');
  const html = p.modal.innerHTML;
  assert.ok(html.includes('WarnWeather can\'t find Timer on your phone. To add values, install or update it, and then '
    + 'open the settings again.'), html);
  assert.match(html, /<button type="button" class="thr-btn" disabled aria-disabled="true"><span>Add value<\/span>/);
});

test('a countdown\'s value: its time as Time until is Time left, its screen says which entry, its text fits its '
  + 'Show seconds', () => {
  const S = {};
  const time = kept(S, 'calendar').text.values[1];
  assert.equal(page.cardName(S, 'countdownCalendar', time, 'Calendar: Starts'), page.TIME_LEFT);
  assert.equal(page.cardName(S, 'countdownCalendar', Object.assign({}, time, { format: 'hm' }), 'Starts'), 'Starts');
  assert.equal(page.cardFoot(S, 'countdownCalendar'), 'The countdown shows this value for the event it counts down to.');
  assert.equal(page.cardFoot(S, 'countdownTimer'), 'The countdown shows this value for the active timer.');
  assert.equal(page.cardCap(S, 'countdownTimer'), countdownText.capOf('lastMinute'));
  assert.equal(page.cardCap(packed('timer', (c) => { c.seconds = 'always'; }), 'countdownTimer'),
    countdownText.capOf('always'));
  const p = dialog('calendar', {}, { plugins: [CALENDAR] });
  p.openAllMore('modal');
  p.openNestedSheet('pluginValueValue:countdownCalendar/2');
  inOrder(p.modal.innerHTML, ['<span class="dlg-kick">Calendar</span>', '>Time left</span>',
    'The countdown shows this value for the event it counts down to.', 'Remove value']);
});

test('a countdown\'s value has no Format and Decimals, on its screen nor ticked to add, though it has a reading',
  () => {
    const now = Date.now();
    const hour = 60 * 60 * 1000;
    const heard = { calendar: { source: 'calendar/event/starts_at,ends_at,all_day,name', at: now, validUntil: null,
      items: [{ id: 'a', to: now + hour, end: now + 2 * hour, left: null, since: now, readings: {
        name: reading({ short: 'Dentist' }), starts_at: reading({ time: now + hour }),
        ends_at: reading({ time: now + 2 * hour }) } }] } };
    const p = dialog('calendar', {}, { plugins: [CALENDAR], countdownValues: heard });
    p.openAllMore('modal');
    assert.match(p.modal.innerHTML, /<span class="vn">Time left<\/span><span class="vv">1h00&#39;<\/span>/, 'read');
    p.openNestedSheet('pluginValueValue:countdownCalendar/2');
    assert.ok(p.modal.innerHTML.includes('>Time left</span>'), 'its screen');
    assert.ok(!p.modal.innerHTML.includes('aria-label="Format"'));
    assert.ok(!p.modal.innerHTML.includes('aria-label="Decimals"'));
    p.backDialog();
    p.openNestedSheet(valuePage.ADD + ':countdownCalendar');
    p.tapAction('pluginValueAddTick', 'countdownCalendar/v0.2.p1', 'modal');
    assert.match(p.modal.innerHTML, /aria-checked="true"[^>]*data-action-arg="countdownCalendar\/v0\.2\.p1"/,
      'Ends ticked to add');
    assert.ok(!p.modal.innerHTML.includes('aria-label="Format"'));
  });

test('a countdown\'s values show none of what a Plugin value slot read: the countdown reads its own entry', () => {
  const name = kept({}, 'calendar').text.values[0];
  const source = pluginSlots.sourceOfValue(name);
  const read = { [source.key]: { source: source.key, reading: reading({ short: 'Team sync' }), at: Date.now(),
    validUntil: null } };
  const p = dialog('calendar', {}, { plugins: [CALENDAR], pluginValues: read });
  p.openAllMore('modal');
  assert.ok(!p.modal.innerHTML.includes('Team sync'), 'not the slot\'s read');
  assert.match(p.modal.innerHTML, /<span class="vn">Name<\/span><span class="vv">--<\/span>/);
  // The same value in a slot shows the read: the page has it.
  const slot = bootGeneratedPage(Object.assign({ provider: 'dwd', statusTopLeft: 'pluginValue' },
    pluginValuePick('statusTopLeft', { plugin: CALENDAR.uuid, id: 'calendar/event/name' })), 'emery',
  { env: { plugins: true }, userData: { plugins: [CALENDAR], pluginValues: read } });
  slot.clickTab('watch');
  slot.openEditSheet(catalog.editSheet('pluginValue', 'statusTopLeft'));
  assert.ok(slot.modal.innerHTML.includes('Team sync'));
});
