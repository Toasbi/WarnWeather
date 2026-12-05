// test/page/alerts/countdown-page.test.js — the Alerts tab's Countdowns on the settings page
// (countdown-schema.js, countdown-page.js; docs/adr/0010): the card, only where the watch shows
// countdowns and the Pebble app reads plugins, with a row for each countdown kept and what it
// shows when and where; Add a plugin countdown, whose pick keeps the kind and opens its dialog;
// and each countdown's dialog: Disable, Show in's numbered ticks, Replace slot text, Show
// when, While it's on, Updates (none for the timers and Calendar, which always check by
// themselves): Check when and its interval, Automatic's plan, On a schedule's days and time
// ranges and how often it checks; and Remove countdown. Every row writes the countdown's one
// packed setting (countdown-settings.js), and a countdown at its defaults is stored as nothing.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/config-ui/lib/ui.js');
// The Alerts tab's resolvers, which the page loads ahead of the countdowns' (blocks.js requires
// alerts-page.js): After a flick's hint is the rain alert's and a countdown's (alertFlickHint).
require('../../../src/pkjs/page/settings/blocks.js');
const page = require('../../../src/pkjs/page/alerts/countdown-page.js');
const countdownSchema = require('../../../src/pkjs/page/alerts/countdown-schema.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const walk = require('../../../src/pkjs/config-ui/lib/schema-walk.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const checks = require('../../../src/pkjs/alerts/domain/countdown-checks.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { EMERY, alertsTab, openDialog } = require('../../helpers/countdown-page.js');
const { HOUR, EVERY_DAY, countdown, phoneChecks } = require('../../helpers/countdown-fixtures.js');

const PConf = global.PConf;

/**
 * @param {Object} S Settings. @param {string} id A kind's id.
 * @returns {Object} The countdown the settings keep.
 */
const kept = (S, id) => settings.countdownOf(S, id);

test('the Countdowns card is there only where the watch shows countdowns and the Pebble app reads plugins', () => {
  const card = 'data-edit-sheet="countdown:countdownCalendar"';
  assert.ok(alertsTab().scroll.innerHTML.includes(card), 'the Calendar\'s row, the countdown a new install starts with');
  const noPlugins = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  noPlugins.clickTab('alerts');
  assert.ok(!noPlugins.scroll.innerHTML.includes(card), 'a Pebble app without plugins');
  for (const watch of ['basalt', 'diorite', 'chalk', 'aplite']) {
    const p = bootGeneratedPage({ provider: 'dwd' }, watch, { env: { plugins: true } });
    p.clickTab('alerts');
    assert.ok(!p.scroll.innerHTML.includes('Add a plugin countdown'), watch);
  }
});

test('the card: a row for each countdown kept, after About alerts, with Add a plugin countdown and the foot', () => {
  const html = alertsTab().scroll.innerHTML;
  const rows = plugins.KINDS.filter((kind) => html.includes('data-edit-sheet="countdown:' + settings.keyOf(kind.id) + '"'))
    .map((kind) => kind.id);
  assert.deepEqual(rows, plugins.startingIds());
  const at = (text) => html.indexOf(text);
  assert.ok(at('Reset alert settings to defaults') < at('>Countdowns<'), 'after About alerts');
  assert.ok(at('>Countdowns<') < at('countdown:countdownCalendar'));
  assert.ok(at('countdown:countdownCalendar') < at('Add a plugin countdown'));
  assert.ok(at('Add a plugin countdown') < at('Countdowns come from plugins on your phone.'));
  const withTide = alertsTab({ countdownList: 'tide~timer' }).scroll.innerHTML;
  assert.ok(withTide.includes('countdown:countdownTide') && withTide.includes('countdown:countdownTimer'));
  assert.ok(!withTide.includes('countdown:countdownCalendar"'));
});

test('each row leads with its kind\'s icon, the outline of the icon its card starts with', () => {
  const slotIcons = require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
  const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
  for (const kind of plugins.KINDS) {
    const outline = slotIcons.outlineOfIcon(pluginValues.ICON_FORMS[kind.icon][0]);
    assert.ok(outline, kind.id + ': an outline');
    assert.equal(PConf.icons.get(kind.icon), outline, kind.id);
  }
  const html = alertsTab({ countdownList: 'timer' }).scroll.innerHTML;
  assert.ok(html.includes('<span class="lbl-ico" aria-hidden="true">' + slotIcons.ICONS.timer + '</span>'),
    'the Timer\'s row: the Stopwatch');
});

test('a row says when and where its countdown shows, Disabled and in no bar dimmed', () => {
  const summary = (S, id) => page.summary(S, EMERY, { id: id });
  assert.equal(summary({}, 'timer'), 'While a timer is active · Watch bar, left, then middle, in the slot’s place');
  assert.equal(summary({}, 'calendar'),
    'From 30 min before your next event until it ends · Watch bar, middle, then left, in the slot’s place');
  assert.equal(summary({}, 'flights'), 'From 3 h before take-off · Watch bar, middle, then left, in the slot’s place');
  assert.equal(summary({}, 'swissTrains'), 'In the hours you set · Watch bar, middle, then left, in the slot’s place');
  const S = {};
  const c = kept(S, 'calendar');
  c.whileOn = 'hide';
  c.replace = false;
  c.showIn = [{ bar: 'top', slots: [2] }, { bar: 'forecast', slots: [0, 1] }];
  S[settings.keyOf('calendar')] = settings.formatFields(c);
  assert.equal(summary(S, 'calendar'),
    'From 30 min before your next event · Watch bar, right; Forecast bar, left, then middle');
  c.off = true;
  S[settings.keyOf('calendar')] = settings.formatFields(c);
  assert.equal(summary(S, 'calendar'), 'Disabled · Watch bar, right; Forecast bar, left, then middle');
  assert.equal(page.wanted(S, EMERY, { id: 'calendar' }), false);
  c.off = false;
  c.showIn = [];
  S[settings.keyOf('calendar')] = settings.formatFields(c);
  assert.equal(summary(S, 'calendar'), 'Not in any status bar');
  assert.equal(page.wanted(S, EMERY, { id: 'calendar' }), false);
  assert.equal(page.wanted({}, EMERY, { id: 'calendar' }), true);
  // A bar's own name is the user's, escaped.
  const named = { statusForecastName: '<Day>' };
  named[settings.keyOf('timer')] = '!forecast.0';
  assert.equal(summary(named, 'timer'), 'While a timer is active · &lt;Day&gt;, left, in the slot’s place');
});

test('Add a plugin countdown lists every kind under its group, with what it shows', () => {
  const options = page.addOptions({});
  const heads = options.filter((o) => o[2].groupHeader).map((o) => o[0]);
  assert.deepEqual(heads, plugins.KINDS.reduce((out, kind) => (out.includes(kind.group) ? out : out.concat(kind.group)), []));
  const kinds = options.filter((o) => !o[2].groupHeader);
  assert.deepEqual(kinds.map((o) => o[1]), plugins.KINDS.map((kind) => kind.id));
  for (const [name, id, meta] of kinds) {
    assert.equal(name, plugins.kindOf(id).name);
    assert.equal(meta.sheet, 'countdown:' + settings.keyOf(id));
    assert.match(meta.desc, /^(Added · )?(Shows|Counts down)/, id);
    assert.equal(meta.desc.startsWith('Added · '), plugins.startingIds().includes(id), id);
  }
});

test('a kind picked in Add a plugin countdown is kept and its dialog opens; its × takes the pick back', () => {
  const p = alertsTab();
  p.openSelect(countdownSchema.ADD_KEY);
  p.pickOption(countdownSchema.ADD_KEY, 'tide');
  assert.ok(p.modal.innerHTML.includes('id="esheet-ttl-countdown:countdownTide"'), 'the Tide dialog opens');
  assert.deepEqual(settings.listOf(p.S), plugins.startingIds().concat(['tide']).sort(
    (a, b) => plugins.KINDS.indexOf(plugins.kindOf(a)) - plugins.KINDS.indexOf(plugins.kindOf(b))));
  assert.equal(p.S[countdownSchema.ADD_KEY], '', 'the list picks nothing again');
  p.cancelDialog();
  assert.equal(p.modal.innerHTML, '');
  assert.deepEqual(settings.listOf(p.S), plugins.startingIds());
  assert.equal(p.stored().countdownList, undefined, 'the starting kinds are stored as nothing');
  p.openSelect(countdownSchema.ADD_KEY);
  p.pickOption(countdownSchema.ADD_KEY, 'tide');
  p.doneDialog();
  assert.equal(p.stored().countdownList, settings.formatList(settings.listOf(p.S)));
  assert.ok(p.scroll.innerHTML.includes('data-edit-sheet="countdown:countdownTide"'), 'its row on the card');
  // A kind kept already: its dialog opens and the list stays as it is.
  const before = p.S.countdownList;
  p.openSelect(countdownSchema.ADD_KEY);
  p.pickOption(countdownSchema.ADD_KEY, 'calendar');
  assert.ok(p.modal.innerHTML.includes('id="esheet-ttl-countdown:countdownCalendar"'));
  assert.equal(p.S.countdownList, before);
});

test('Remove countdown takes it out of the list, puts its settings back and closes its dialog', () => {
  const S = { countdownList: 'timer~tide' };
  S[settings.keyOf('tide')] = '1!top.2';
  assert.deepEqual(page.removePicked(settings.keyOf('tide'), S), { back: true });
  assert.deepEqual(settings.listOf(S), ['timer']);
  assert.equal(S[settings.keyOf('tide')], undefined);
  assert.equal(page.removePicked('nope', S), null);
  const p = alertsTab({ countdownList: 'calendar~flights~tide' });
  openDialog(p, 'flights');
  p.tapAction(page.ACTS.remove, settings.keyOf('flights'), 'modal');
  assert.equal(p.modal.innerHTML, '', 'the dialog closes');
  assert.deepEqual(settings.listOf(p.S), ['calendar', 'tide']);
  assert.ok(!p.scroll.innerHTML.includes('countdown:countdownFlights"'));
  assert.equal(p.stored().countdownList, 'calendar~tide');
  openDialog(p, 'tide');
  p.tapAction(page.ACTS.remove, settings.keyOf('tide'), 'modal');
  assert.deepEqual(settings.listOf(p.S), plugins.startingIds());
  assert.equal(p.stored().countdownList, undefined, 'the starting kinds are stored as nothing');
});

test('the dialog: its title, its intro and its rows in the canvas\'s order', () => {
  const html = openDialog(alertsTab(), 'calendar');
  assert.ok(html.includes('id="esheet-ttl-countdown:countdownCalendar">Calendar<'));
  assert.ok(html.includes('<div class="intro">' + page.INTROS.calendar + '</div>'));
  const order = ['>Disable<', '>Show in<', 'Select the slots in the order', '>Show when<',
    '<div class="lbl">While it’s on</div>', 'Remove countdown'];
  order.forEach((text) => assert.ok(html.includes(text), text));
  order.slice(1).forEach((text, i) => assert.ok(html.indexOf(order[i]) < html.indexOf(text), order[i] + ' before ' + text));
  for (const kind of plugins.KINDS) {
    assert.ok(page.INTROS[kind.id] && page.SHOWS[kind.id], kind.id + ' has its words');
  }
});

test('Disable: a tick that keeps the slots and settings, stored in the countdown', () => {
  const p = alertsTab({ countdownList: 'timer' });
  openDialog(p, 'timer');
  assert.ok(p.modal.innerHTML.includes('<span class="lbl">Disable</span><span class="hint">Its slots and settings stay '
    + 'as they are. WarnWeather doesn’t check its app while it’s disabled.</span>'));
  assert.ok(p.modal.innerHTML.includes('aria-checked="false" aria-label="Disable"'));
  p.tapAction(page.ACTS.off, settings.keyOf('timer'), 'modal');
  assert.ok(p.modal.innerHTML.includes('aria-checked="true" aria-label="Disable"'));
  assert.equal(kept(p.S, 'timer').off, true);
  assert.deepEqual(kept(p.S, 'timer').showIn, kept({}, 'timer').showIn);
  p.doneDialog();
  assert.equal(p.stored().countdownTimer, '1');
  assert.ok(p.scroll.innerHTML.includes('Disabled · Watch bar, left, then middle'));
});

test('Show in: a row for each bar the watch draws, the slots numbered in the order ticked', () => {
  const p = alertsTab({ countdownList: 'timer' });
  const html = openDialog(p, 'timer');
  assert.ok(html.includes('aria-label="Watch bar, Left, first"') && html.includes('aria-label="Watch bar, Middle, second"'));
  assert.match(html, /chk-tick on num"[^>]*aria-label="Watch bar, Left, first"[^>]*><span class="chk-box" aria-hidden="true">1</);
  assert.ok(html.includes('aria-label="Forecast bar, Right"'));
  assert.ok(!html.includes('aria-label="Radar bar,'), 'no Radar bar on the screens');
  assert.ok(html.includes('With none selected, it shows nowhere and WarnWeather stops checking its app.</div>'),
    'the note ends with what none selected does, in the words the note starts with');
  const tick = (bar, slot) => p.tapAction(page.ACTS.tick, settings.keyOf('timer') + '/' + bar + '/' + slot, 'modal');
  tick('top', 0);
  assert.deepEqual(kept(p.S, 'timer').showIn, [{ bar: 'top', slots: [1] }], 'the rest moves up');
  assert.ok(p.modal.innerHTML.includes('aria-label="Watch bar, Middle, first"'));
  tick('forecast', 2);
  tick('top', 0);
  assert.deepEqual(kept(p.S, 'timer').showIn, [{ bar: 'top', slots: [1, 0] }, { bar: 'forecast', slots: [2] }]);
  tick('top', 1);
  tick('top', 0);
  tick('forecast', 2);
  assert.deepEqual(kept(p.S, 'timer').showIn, [], 'none ticked');
  p.doneDialog();
  assert.equal(p.stored().countdownTimer, '!-');
  assert.ok(p.scroll.innerHTML.includes('Not in any status bar'));
  assert.equal(page.tickPicked('countdownTimer/nope/0', p.S), null, 'no such bar');
  assert.equal(page.tickPicked('countdownTimer/top/3', p.S), null, 'no such slot');
});

test('Replace slot text, under More options, is the countdown\'s', () => {
  const p = alertsTab();
  openDialog(p, 'calendar');
  p.openAllMore('modal');
  p.clickModalToggle('countdownCalendarReplace');
  assert.equal(kept(p.S, 'calendar').replace, false);
  p.doneDialog();
  assert.equal(p.stored().countdownCalendar, '!!0');
  assert.equal(p.stored().countdownCalendarReplace, undefined, 'the row itself is the page\'s');
});

test('Show when: from a time before, or while a timer is active; a train only in the hours below', () => {
  const p = alertsTab({ countdownList: 'flights' });
  const html = openDialog(p, 'flights');
  assert.ok(html.includes('From 3 h before'));
  const leads = page.leadOptions(p.S, EMERY, { key: 'countdownFlights' });
  assert.deepEqual(leads.slice(0, 3), [['From 5 min before', '5'], ['From 10 min before', '10'], ['From 15 min before', '15']]);
  assert.deepEqual(leads[leads.length - 1], ['From 24 h before', '1440']);
  p.openModalSelect('countdownFlightsLead');
  p.pickOption('countdownFlightsLead', '45');
  assert.equal(kept(p.S, 'flights').lead, 45);
  // A lead the list doesn't offer, kept from a stored setting, is among the choices.
  const odd = { countdownFlights: '!!!!!!50' };
  assert.ok(page.leadOptions(odd, EMERY, { key: 'countdownFlights' }).some((o) => o[1] === '50'));
  assert.equal(page.showWhenHint({}, EMERY, { key: 'countdownFlights' }), page.SHOW_WHEN['flights.departs_at']);
  const timer = openDialog(alertsTab({ countdownList: 'timer' }), 'timer');
  assert.ok(!timer.includes('data-select="countdownTimerLead"'));
  assert.ok(timer.includes('While it’s active: until the timer ends'));
  const train = openDialog(alertsTab({ countdownList: 'swissTrains' }), 'swissTrains');
  assert.ok(train.includes('data-select="countdownSwissTrainsLead"') && train.includes('only in the hours below'));
});

test('While it\'s on is Calendar\'s: the time left, the end time, or nothing', () => {
  const p = alertsTab();
  const html = openDialog(p, 'calendar');
  assert.ok(html.includes('Shows the time until it ends, like <b>Dentist 12\' left</b>.'));
  p.openModalSelect('countdownCalendarWhileOn');
  p.pickOption('countdownCalendarWhileOn', 'end');
  assert.equal(kept(p.S, 'calendar').whileOn, 'end');
  assert.ok(p.modal.innerHTML.includes('like <b>Dentist to 14:30</b>'));
  assert.ok(!openDialog(alertsTab({ countdownList: 'flights' }), 'flights').includes('While it’s on'));
});

test('Check when and its interval: from the plugin\'s fastest, the label by what it checks', () => {
  const p = alertsTab({ countdownList: 'flights' });
  openDialog(p, 'flights');
  assert.equal(page.everyLabel(p.S, EMERY, { key: 'countdownFlights' }), 'Interval while shown');
  const everies = page.everyOptions(p.S, EMERY, { key: 'countdownFlights' }).map((o) => o[0]);
  assert.equal(everies[0], 'Every 5 min');
  assert.equal(everies[everies.length - 1], 'Every 6 h');
  assert.deepEqual(page.everyOptions({}, EMERY, { key: 'countdownStroyCommute' }).slice(0, 2).map((o) => o[0]),
    ['Every 2 min', 'Every 3 min']);
  assert.equal(page.everyHint(p.S, EMERY, { key: 'countdownFlights' }),
    'Catches a delay or a new gate. Every 5 min at most, as often as Flights lets the Pebble app ask.');
  assert.deepEqual(page.checkOptions(p.S, EMERY, { key: 'countdownFlights' }).map((o) => o[1]), plugins.CHECKS);
  p.openModalSelect('countdownFlightsEvery');
  p.pickOption('countdownFlightsEvery', '600');
  assert.equal(kept(p.S, 'flights').every, 600);
  assert.ok(!p.modal.innerHTML.includes('>Days<'), 'no days for Automatic');
  p.openModalSelect('countdownFlightsCheck');
  p.pickOption('countdownFlightsCheck', 'schedule');
  assert.equal(kept(p.S, 'flights').check, 'schedule');
  assert.equal(page.everyLabel(p.S, EMERY, { key: 'countdownFlights' }), 'Check interval');
  assert.ok(p.modal.innerHTML.includes('>Days<') && p.modal.innerHTML.includes('Add time range'), 'On a schedule');
  // An interval faster than the plugin allows, a check it has none of, or either of a countdown
  // without Updates, changes nothing.
  const S = {};
  page.fieldPicked(S, '', '60', EMERY, 'countdownFlightsEvery', { key: 'countdownFlights', field: 'every' });
  page.fieldPicked(S, '', 'never', EMERY, 'countdownFlightsCheck', { key: 'countdownFlights', field: 'check' });
  page.fieldPicked(S, '', 'auto', EMERY, 'countdownCalendarCheck', { key: 'countdownCalendar', field: 'check' });
  page.fieldPicked(S, '', 'always', EMERY, 'countdownTimerCheck', { key: 'countdownTimer', field: 'check' });
  page.fieldPicked(S, '', '600', EMERY, 'countdownTimerEvery', { key: 'countdownTimer', field: 'every' });
  assert.deepEqual(S, {});
});

test('Timer, Pomodoro and Calendar have no Updates: they always check by themselves', () => {
  for (const id of ['timer', 'pomodoro', 'calendar']) {
    const html = openDialog(alertsTab({ countdownList: id }), id);
    const key = settings.keyOf(id);
    assert.ok(!html.includes('>Updates<'), id);
    assert.ok(!html.includes('data-select="' + key + 'Check"') && !html.includes('data-select="' + key + 'Every"'), id);
    assert.ok(!html.includes('Check interval') && !html.includes('Interval while'), id);
    assert.ok(!html.includes('your watch knows within a minute'), id + ': no note in their place');
    assert.ok(html.indexOf('>Show when<') < html.indexOf('Remove countdown'), id + ': Remove countdown after Show when');
    assert.equal(kept({}, id).check, id === 'calendar' ? null : 'auto', id + ': Automatic, or none for Calendar');
    assert.equal(page.checkOptions({}, EMERY, { key: key }).length, 0, id);
  }
  // Every other countdown keeps Updates, where you choose when your phone checks.
  for (const kind of plugins.KINDS.filter((k) => !['timer', 'pomodoro', 'calendar'].includes(k.id))) {
    const html = openDialog(alertsTab({ countdownList: kind.id }), kind.id);
    const at = (text) => html.indexOf(text);
    assert.ok(at('>Show when<') < at('>Updates<') && at('>Updates<') < at('data-select="' + settings.keyOf(kind.id)
      + 'Check"') && at('data-select="' + settings.keyOf(kind.id) + 'Check"') < at('Remove countdown'), kind.id);
  }
});

/**
 * @param {string} html A dialog's markup.
 * @returns {string} Its plan of Automatic's checks ('' for none).
 */
const planOf = (html) => {
  const at = html.indexOf('<div class="cd-plan">');
  return at === -1 ? '' : html.slice(at, html.indexOf('</dl></div>', at) + 11);
};

/**
 * @param {string} key A countdown's setting. @param {Object} fields Its fields to set.
 * @returns {Object} Settings that keep the countdown with those fields, the Battery saver on
 *   from 00:00 to 07:00.
 */
function withFields(key, fields) {
  const S = { sleepNightEnabled: true, sleepStartHour: '0', sleepEndHour: '7' };
  Object.keys(fields).forEach((field) => {
    page.fieldPicked(S, '', String(fields[field]), EMERY, key + field, { key: key, field: field.toLowerCase() });
  });
  return S;
}

test('Automatic\'s plan: its checks in the 24 h before a take-off at 18:00, and how often it checks', () => {
  const html = openDialog(alertsTab({ countdownList: 'flights' }), 'flights');
  const plan = planOf(html);
  const cap = 'Checks in the 24 h before take-off at 18:00';
  assert.ok(plan.startsWith('<div class="cd-plan"><div class="cd-cap">' + cap + '</div><svg class="cd-strip"'));
  assert.equal((plan.match(/class="cd-check"/g) || []).length, 17, 'the canvas\'s 17 checks');
  assert.ok(plan.includes('aria-label="' + cap + ': 17 checks"'));
  assert.ok(plan.includes('>Take-off</text>') && plan.includes('>24 h before</text>'));
  assert.equal((plan.match(/class="cd-saver"/g) || []).length, 1, 'the saver\'s hours, 00:00 to 07:00');
  assert.ok(plan.includes('>Battery saver</text>') && plan.includes('>Shows on the watch</text>'));
  assert.ok(plan.includes('<dt>Nothing coming</dt><dd>Twice a day</dd>'));
  assert.ok(plan.includes('<dt>Before it shows</dt><dd>More often as it comes nearer, from every 6\u00a0h down to '
    + 'every 15\u00a0min</dd>'), 'each number with its unit');
  assert.ok(plan.includes('<dt>Battery saver hours</dt><dd>None from 00:00 to 07:00 unless it shows then</dd>'));
  const at = (text) => html.indexOf(text);
  assert.ok(at('data-select="countdownFlightsEvery"') < at('<div class="cd-plan">'), 'below the interval');
  assert.ok(at('<div class="cd-plan">') < at('At each check, Flights asks its server.'), 'above the foot');
});

test('the plan without the Battery saver, with a long interval, and with a saver over its time', () => {
  const off = page.planBlock({ sleepNightEnabled: false }, EMERY, {}, { key: 'countdownFlights' });
  assert.ok(!off.includes('cd-saver') && !off.includes('Battery saver hours'));
  assert.equal((off.match(/class="cd-check"/g) || []).length, 18, 'one more in the night');
  const long = page.planBlock(withFields('countdownFlights', { Every: 21600 }), EMERY, {}, { key: 'countdownFlights' });
  assert.ok(long.includes('<dt>Before it shows</dt><dd>Every 6\u00a0h</dd>'));
  // A saver from 22:00 to 07:00 holds the time at 18:00 of neither day, but the night between.
  const night = page.planBlock({ sleepNightEnabled: true, sleepStartHour: '16', sleepEndHour: '7' }, EMERY, {},
    { key: 'countdownFlights' });
  assert.equal((night.match(/class="cd-saver"/g) || []).length, 2, 'from 16:00 the day before, and 16:00 to 18:00');
});

test('only Automatic plans, and only for a countdown that shows from a time before', () => {
  assert.equal(planOf(openDialog(alertsTab({ countdownList: 'timer' }), 'timer')), '', 'a timer shows while it is active');
  assert.equal(planOf(openDialog(alertsTab({ countdownList: 'swissTrains' }), 'swissTrains')), '', 'a train in its hours');
  assert.equal(planOf(openDialog(alertsTab({ countdownList: 'tide' }), 'tide')), '', 'Tide all the time');
  assert.equal(planOf(openDialog(alertsTab(), 'calendar')), '', 'Calendar tells WarnWeather itself');
  const p = alertsTab({ countdownList: 'flights' });
  openDialog(p, 'flights');
  p.openModalSelect('countdownFlightsCheck');
  p.pickOption('countdownFlightsCheck', 'schedule');
  assert.equal(planOf(p.modal.innerHTML), '', 'On a schedule');
});

test('the foot: what a check does, how many it makes by Check when, and that the watch counts down', () => {
  const foot = (S, id) => page.updatesFoot(S, EMERY, { key: settings.keyOf(id) });
  const saver = { sleepNightEnabled: true, sleepStartHour: '0', sleepEndHour: '7' };
  const COUNTS = 'Your watch counts the minutes down itself.';
  assert.equal(foot(saver, 'flights'), 'At each check, Flights asks its server. It checks twice a day with nothing '
    + 'coming, and about 17 times in the 24 h before take-off. ' + COUNTS);
  // All the time: its interval through the hours out of the saver's (17 h at 15 min).
  assert.equal(foot(saver, 'tide'), 'It checks about 68 times a day, and not in your Battery saver hours unless it '
    + 'shows then. ' + COUNTS);
  assert.equal(foot({ sleepNightEnabled: false }, 'tide'), 'It checks about 96 times a day. ' + COUNTS);
  // On a schedule: its interval through each range, 07:00 to 08:30 and 17:00 to 18:30 at 5 min.
  assert.equal(foot(saver, 'swissTrains'), 'At each check, Swiss Trains finds your position and asks its server. It '
    + 'checks about 36 times on each day you set, only in these hours. ' + COUNTS);
  // A train on Automatic checks all day.
  assert.equal(foot(withFields('countdownSwissTrains', { Check: 'auto' }), 'swissTrains'), 'At each check, Swiss '
    + 'Trains finds your position and asks its server. There’s always a next one, so Automatic checks all day: about '
    + '204 times a day. To check only on the days and in the hours you set, select On a schedule. ' + COUNTS);
  assert.equal(foot(saver, 'laLiga').split(' It checks')[0], 'At each check, La Liga Scores reads the matches its app '
    + 'saved last.');
  for (const id of ['timer', 'pomodoro', 'calendar']) { assert.equal(foot(saver, id), '', id + ' has no Updates'); }
});

test('On a schedule\'s count: each run of its hours from its start, past midnight as one, none in the saver\'s', () => {
  const at = (hours, every, sleep) => page.scheduleChecks({ hours: hours, every: every }, sleep);
  assert.equal(at([[420, 510], [1020, 1110]], 900, null), 12);
  assert.equal(at([[1320, 120]], 900, null), 16, '22:00 to 02:00');
  assert.equal(at([[1350, 30]], 3600, null), 2, '22:30 to 00:30 at 1 h: one run, from 22:30');
  assert.equal(at([[1320, 120]], 900, [0, 420]), 8, 'to midnight, the saver from then');
  assert.equal(at([[0, 1440]], 900, null), 96, 'all day');
  assert.equal(at([[420, 465], [465, 510]], 1800, null), 3, 'two ranges end to end are one run');
  assert.equal(at([[360, 480]], 900, [0, 420]), 4, 'from the saver\'s end');
  assert.equal(at([[60, 120]], 900, [0, 420]), 0);
});

test('On a schedule\'s count is the phone\'s own: its checks a day, or Automatic\'s with nothing coming where the saver holds its hours', () => {
  const DAY = 24 * HOUR;
  const day = new Date(2026, 11, 2).getTime();
  [[[[420, 510], [1020, 1110]], 900, null], [[[1320, 120]], 900, null], [[[1350, 30]], 3600, null],
    [[[1320, 120]], 900, [0, 420]], [[[360, 480]], 900, [0, 420]], [[[300, 360], [1080, 1140]], 900, [0, 420]],
    [[[1320, 120]], 900, [1380, 420]], [[[1200, 600]], 1200, [0, 420]], [[[300, 360]], 900, [0, 420]],
    [[[300, 360]], 900, [1080, 420]], [[[360, 540]], 900, [0, 420]], [[[300, 600]], 900, [1320, 420]],
    [[[300, 360], [1080, 1140]], 900, [1320, 420]]].forEach(([hours, every, sleep]) => {
    const c = countdown('swissTrains', { hours: hours, every: every, days: EVERY_DAY });
    const phone = phoneChecks(c, null, sleep, day - 3 * DAY, day + DAY).filter((at) => at >= day).length;
    const n = page.scheduleChecks(c, sleep);
    assert.equal(phone, n || checks.quietChecks(sleep), JSON.stringify([hours, every, sleep]) + ': ' + n);
  });
});

test('the foot of a schedule the saver cuts, or holds whole', () => {
  const S = withFields('countdownSwissTrains', {});
  const cut = Object.assign({}, S);
  page.timePicked(cut, '', '360', EMERY, 'countdownSwissTrainsFrom1', { key: 'countdownSwissTrains', n: 1, end: false });
  assert.deepEqual(kept(cut, 'swissTrains').hours[0], [360, 510]);
  assert.match(page.updatesFoot(cut, EMERY, { key: 'countdownSwissTrains' }), /It checks about 36 times on each day you set, only in these hours and not in your Battery saver hours unless it shows then\./);
  const whole = Object.assign({}, S);
  page.timePicked(whole, '', '360', EMERY, 'countdownSwissTrainsFrom1', { key: 'countdownSwissTrains', n: 1, end: false });
  page.timePicked(whole, '', '390', EMERY, 'countdownSwissTrainsTo1', { key: 'countdownSwissTrains', n: 1, end: true });
  page.rangeRemoved('countdownSwissTrains/2', whole);
  assert.match(page.updatesFoot(whole, EMERY, { key: 'countdownSwissTrains' }), /These hours are all in your Battery saver hours, so your phone checks twice a day at other times, and in these hours only while the countdown shows\. To check in these hours, change your Battery saver hours \(Watchface › Theme &amp; night\)\./);
  const longNight = Object.assign({}, whole, { sleepStartHour: '18' });
  assert.match(page.updatesFoot(longNight, EMERY, { key: 'countdownSwissTrains' }),
    /so your phone checks once a day at other times, and in these hours/, 'a saver that leaves less than 12 h');
});

test('Check when\'s hint: next to no phone battery for a plugin that reads only what it keeps', () => {
  const hint = (id) => page.checkHint({}, EMERY, { key: settings.keyOf(id) });
  ['countdowns', 'laLiga', 'tide'].forEach((id) => {
    assert.match(hint(id), /^Checking .+ uses next to no phone battery\.$/, id);
  });
  assert.equal(hint('timer'), '', 'no Updates');
  assert.equal(hint('flights'), 'Each check runs Flights on your phone and uses its battery.');
  assert.equal(hint('swissTrains'), 'Each check runs Swiss Trains on your phone and uses its battery, so it checks only '
    + 'on the days and in the hours you set.');
});

test('On a schedule\'s days: a chip each, Monday first; the last day on stays on', () => {
  const p = alertsTab({ countdownList: 'swissTrains' });
  openDialog(p, 'swissTrains');
  const day = (n) => p.tapAction(page.ACTS.day, 'countdownSwissTrains/' + n, 'modal');
  assert.ok(p.modal.innerHTML.includes('aria-pressed="false">Sat<'));
  day(5);
  assert.deepEqual(kept(p.S, 'swissTrains').days, [true, true, true, true, true, true, false]);
  [0, 1, 2, 3, 4, 5].forEach(day);
  assert.deepEqual(kept(p.S, 'swissTrains').days, [false, false, false, false, false, false, false].map((d, i) => i === 5));
  day(5);
  assert.deepEqual(kept(p.S, 'swissTrains').days, [false, false, false, false, false, true, false], 'Saturday stays');
  p.doneDialog();
  assert.equal(p.stored().countdownSwissTrains, '!!!!!!!!!!0000010');
});

test('the time ranges: added from the last one\'s end, taken out while another is left, at most 4', () => {
  const p = alertsTab({ countdownList: 'swissTrains' });
  openDialog(p, 'swissTrains');
  const key = 'countdownSwissTrains';
  const hours = () => kept(p.S, 'swissTrains').hours;
  assert.deepEqual(hours(), settings.HOURS_DEFAULT);
  p.tapAction(page.ACTS.addRange, key, 'modal');
  assert.deepEqual(hours()[2], [1110, 1170], 'an hour from 18:30');
  p.tapAction(page.ACTS.addRange, key, 'modal');
  assert.deepEqual(hours()[3], [1170, 1230]);
  assert.ok(!p.modal.innerHTML.includes('Add time range'), 'no room for a fifth');
  assert.equal(page.rangeAdded(key, p.S), null);
  [4, 3, 2].forEach((n) => p.tapAction(page.ACTS.removeRange, key + '/' + n, 'modal'));
  assert.deepEqual(hours(), [[420, 510]]);
  assert.ok(!p.modal.innerHTML.includes('aria-label="Remove 07:00 to 08:30"'), 'the last one has no ×');
  assert.equal(page.rangeRemoved(key + '/1', p.S), null);
  p.doneDialog();
  assert.equal(p.stored().countdownSwissTrains, '!!!!!!!!!!!0700-0830');
  // A range that would end past midnight wraps, and one from a range ending at midnight starts at 00:00.
  const late = { countdownSwissTrains: '!!!!!!!!!!!2330-2400' };
  page.rangeAdded(key, late);
  assert.deepEqual(kept(late, 'swissTrains').hours, [[1410, 1440], [0, 60]]);
  const night = { countdownSwissTrains: '!!!!!!!!!!!2300-2345' };
  page.rangeAdded(key, night);
  assert.deepEqual(kept(night, 'swissTrains').hours[1], [1425, 45]);
});

test('a range\'s times: every 15 min, the other end not pickable, a pick stored', () => {
  const p = alertsTab({ countdownList: 'swissTrains' });
  openDialog(p, 'swissTrains');
  const from = page.timeOptions(p.S, EMERY, { key: 'countdownSwissTrains', n: 1, end: false });
  const to = page.timeOptions(p.S, EMERY, { key: 'countdownSwissTrains', n: 1, end: true });
  assert.equal(from.length, 96);
  assert.deepEqual(from[0], ['00:00', '0']);
  assert.deepEqual(from[from.length - 1], ['23:45', '1425']);
  assert.deepEqual(to[0], ['00:15', '15']);
  assert.deepEqual(to[to.length - 1], ['24:00', '1440']);
  assert.deepEqual(from.find((o) => o[1] === '510'), ['08:30', '510', { disabled: true }], 'its own end');
  assert.deepEqual(to.find((o) => o[1] === '420'), ['07:00', '420', { disabled: true }], 'its own start');
  p.openModalSelect('countdownSwissTrainsTo1');
  p.pickOption('countdownSwissTrainsTo1', '540');
  assert.deepEqual(kept(p.S, 'swissTrains').hours[0], [420, 540]);
  assert.ok(p.modal.innerHTML.includes('aria-label="To, 09:00"'));
  // A time off the 15-minute steps, kept from a stored setting, is among the choices.
  const odd = { countdownSwissTrains: '!!!!!!!!!!!0710-0830' };
  assert.ok(page.timeOptions(odd, EMERY, { key: 'countdownSwissTrains', n: 1, end: false }).some((o) => o[1] === '430'));
  // The other end's time, or one out of the day, changes nothing.
  const S = {};
  page.timePicked(S, '', '510', EMERY, 'countdownSwissTrainsFrom1', { key: 'countdownSwissTrains', n: 1, end: false });
  page.timePicked(S, '', '1440', EMERY, 'countdownSwissTrainsFrom1', { key: 'countdownSwissTrains', n: 1, end: false });
  page.timePicked(S, '', '0', EMERY, 'countdownSwissTrainsTo1', { key: 'countdownSwissTrains', n: 1, end: true });
  page.timePicked(S, '', '600', EMERY, 'countdownSwissTrainsTo3', { key: 'countdownSwissTrains', n: 3, end: true });
  assert.deepEqual(S, {});
});

test('a countdown at its defaults is stored as nothing, and its page-only rows never', () => {
  const p = alertsTab();
  openDialog(p, 'calendar');
  p.tapAction(page.ACTS.off, settings.keyOf('calendar'), 'modal');
  p.tapAction(page.ACTS.off, settings.keyOf('calendar'), 'modal');
  p.doneDialog();
  const stored = p.stored();
  const own = [settings.LIST_KEY, countdownSchema.ADD_KEY].concat(plugins.KINDS.map((kind) => settings.keyOf(kind.id)));
  const countdownKeys = Object.keys(stored).filter((k) => own.some((key) => k.indexOf(key) === 0));
  assert.deepEqual(countdownKeys, []);
});

test('every render fills the dialog\'s rows from the packed setting, only on a watch that shows countdowns', () => {
  const S = { countdownFlights: '!!!!!!45!!schedule!600!!0900-1000' };
  page.syncMirrors({ S: S, env: EMERY });
  assert.equal(S.countdownFlightsLead, '45');
  assert.equal(S.countdownFlightsCheck, 'schedule');
  assert.equal(S.countdownFlightsEvery, '600');
  assert.equal(S.countdownFlightsFrom1, '540');
  assert.equal(S.countdownFlightsTo1, '600');
  assert.equal(S.countdownFlightsFrom2, '');
  assert.equal(S.countdownFlightsReplace, true);
  assert.equal(S.countdownTimerLead, '', 'a timer has no lead');
  const basalt = { countdownFlights: '!!!!!!45' };
  page.syncMirrors({ S: basalt, env: platform.computeEnv({ platform: 'basalt' }) });
  assert.deepEqual(basalt, { countdownFlights: '!!!!!!45' });
});

test('every resolver, block and action the countdown schema names is the page\'s', () => {
  const names = { hint: new Set(), when: new Set(), options: new Set(), display: new Set(), change: new Set(),
    block: new Set(), action: new Set(), defaults: new Set() };
  const sections = countdownSchema.cardSections().concat(countdownSchema.sheetSections());
  const leafWhens = (cond) => {
    if (!cond || typeof cond !== 'object') { return; }
    if (cond.when) { names.when.add(cond.when); }
    ['all', 'any'].forEach((k) => (cond[k] || []).forEach(leafWhens));
    if (cond.not) { leafWhens(cond.not); }
  };
  for (const sec of sections) {
    if (sec.titleBy) { names.display.add(sec.titleBy.resolver); }
    if (sec.introBy) { names.display.add(sec.introBy.resolver); }
    if (sec.kickerBy) { names.display.add(sec.kickerBy.resolver); }
    leafWhens(sec.moreOpenWhen);
    for (const it of sec.items) {
      ['hintFrom', 'textFrom', 'labelFrom'].forEach((k) => it[k] && names.hint.add(it[k].resolver));
      if (it.defaultFrom) { names.defaults.add(it.defaultFrom.resolver); }
      leafWhens(it.moreOpenWhen);
      if (it.optionsFrom) { names.options.add(it.optionsFrom.resolver); }
      if (it.onChange) { names.change.add(it.onChange); }
      if (it.block) { names.block.add(it.block); }
      if (it.action) { names.action.add(it.action); }
      leafWhens(it.showWhen);
      leafWhens(it.summaryFaintFrom);
    }
  }
  names.hint.forEach((n) => assert.equal(typeof PConf.hintResolvers.get(n), 'function', 'hint ' + n));
  names.when.forEach((n) => assert.equal(typeof PConf.whenResolvers.get(n), 'function', 'when ' + n));
  names.options.forEach((n) => assert.equal(typeof PConf.optionsResolvers.get(n), 'function', 'options ' + n));
  names.display.forEach((n) => assert.equal(typeof PConf.displayResolvers.get(n), 'function', 'display ' + n));
  names.change.forEach((n) => assert.equal(typeof PConf.onChange.get(n), 'function', 'onChange ' + n));
  names.block.forEach((n) => assert.equal(typeof PConf.blocks.get(n), 'function', 'block ' + n));
  names.action.forEach((n) => assert.equal(typeof PConf.actions[n], 'function', 'action ' + n));
  names.defaults.forEach((n) => assert.equal(typeof PConf.defaultsResolvers.get(n), 'function', 'defaults ' + n));
  assert.ok(names.when.has('countdownHas') && names.block.has('countdownShowIn'), 'the walk found them');
  assert.ok(names.when.has('countdownOwn') && names.defaults.has('countdownCard') && names.block.has('countdownPresets'),
    'the Values card\'s too');
  assert.ok(names.block.has('countdownPlan') && names.hint.has('countdownUpdatesFoot'), 'and Updates\' plan and foot');
});

// A card of its icon alone prints no text: Show seconds and Bold would change nothing, so they
// hide, as a slot's Bold row does for its icon look.
test('Show seconds and Bold hide for a card of its icon alone', () => {
  const look = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js')
    .pluginValueKeys('countdownCalendar').look;
  const text = { key: 'countdownCalendar', what: 'text' };
  assert.equal(page.has({}, EMERY, text), true, 'Icon + text');
  assert.equal(page.has({ [look]: 'text' }, EMERY, text), true, 'Text');
  assert.equal(page.has({ [look]: 'icon' }, EMERY, text), false, 'Icon');
  const shown = (cfg) => {
    const p = alertsTab(cfg);
    openDialog(p, 'calendar');
    p.openAllMore('modal');
    return ['countdownCalendarSeconds', 'countdownCalendarBold'].map((key) => p.modal.innerHTML.includes('data-k="' + key + '"'));
  };
  assert.deepEqual(shown({}), [true, true]);
  assert.deepEqual(shown({ [look]: 'icon' }), [false, false]);
});

// Bold values decides for every alert: a countdown's own Bold mutes under All and Off, as the
// slots' and the other alerts' do (countdown-entries.js sends what Bold values makes of it).
test('a countdown\'s Bold row mutes while Bold values decides for every alert', () => {
  const rows = countdownSchema.sheetSections().reduce((all, sec) => all.concat(sec.items), [])
    .filter((it) => it.messageKey === '@Bold');
  assert.ok(rows.length > 0, 'the dialogs have the row');
  rows.forEach((row) => [['all', true], ['off', true], ['perSlot', false], [undefined, false]].forEach(
    ([boldValues, muted]) => assert.equal(PConf.showWhen.evaluate(row.disabledWhen, { statusBoldAll: boldValues }), muted,
      String(boldValues))));
});

test('the countdowns\' own settings are the schema\'s: the list and each kind\'s, never their page-only rows', () => {
  const stored = new Set();
  walk.eachItem(schema, (it) => { if (it.messageKey && !it.uiOnly) { stored.add(it.messageKey); } });
  assert.ok(stored.has(settings.LIST_KEY));
  for (const kind of plugins.KINDS) { assert.ok(stored.has(settings.keyOf(kind.id)), kind.id); }
  for (const key of stored) {
    assert.ok(!/^countdown[A-Z]\w*(Replace|Lead|WhileOn|Check|Every|From\d|To\d|CountTo|Seconds|Bold|Flick)$/.test(key),
      key + ' is page-only');
  }
  assert.ok(!stored.has(countdownSchema.ADD_KEY));
});
