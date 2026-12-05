// test/page/alerts/alert-flick-page.test.js — After a flick on the settings page
// (docs/adr/0012-big-alerts-answer-a-flick.md): the rain alert's row in its dialog, right after
// Replaces the slot, while its Text look makes it a big alert, and a countdown's in its dialog's
// Show when card, for a big alert whose card prints its text. Both only on the Pebble Time 2
// (platform.js env.alertFlick, in lockstep with wscript's WW_ALERT_FLICK), with Keep and Icon and
// one hint by Double flick to switch. The rain alert's is a setting of its own, which Reset alert
// settings puts back; a countdown's is a field of its packed setting (countdown-settings.js flick),
// which its page-only row mirrors.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/config-ui/lib/ui.js');
// blocks.js requires alerts-page.js at the end of its body, which registers alertFlickHint.
require('../../../src/pkjs/page/settings/blocks.js');
const page = require('../../../src/pkjs/page/alerts/countdown-page.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const walk = require('../../../src/pkjs/config-ui/lib/schema-walk.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const thresholds = require('../../../src/pkjs/alerts/domain/status-thresholds.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { EMERY, alertsTab, openDialog } = require('../../helpers/countdown-page.js');

const PConf = global.PConf;

// The hints, the owner's words with a flick to switch screens (2026-12-05), and with Double flick;
// on a watchface of several screens, and of one, where a flick switches nothing.
const DISMISS = ' To dismiss it until the next one, flick 2 times in a row.';
const DOUBLE_DISMISS = ' To dismiss it until the next one, flick 3 times in a row.';
const HINTS = {
  keep: 'A flick switches screens, and the alert keeps its text.' + DISMISS,
  icon: 'A flick shrinks the alert to its icon until the next one, and a later flick switches screens.' + DISMISS
};
const DOUBLE_HINTS = {
  keep: 'A double flick switches screens, and the alert keeps its text.' + DOUBLE_DISMISS,
  icon: 'A double flick shrinks the alert to its icon until the next one, and a later double flick switches '
    + 'screens.' + DOUBLE_DISMISS
};
const ONE_SCREEN_HINTS = {
  keep: 'The alert keeps its text after a flick.' + DISMISS,
  icon: 'A flick shrinks the alert to its icon until the next one.' + DISMISS,
  doubleKeep: 'The alert keeps its text after a double flick.' + DOUBLE_DISMISS,
  doubleIcon: 'A double flick shrinks the alert to its icon until the next one.' + DOUBLE_DISMISS
};
// A watchface of one screen: with neither the radar nor Health, the default layout's other
// screens go (config-screens-page.test.js); a new install's, whose radar counts down. With the
// radar's graph, it has several.
const ONE_SCREEN = { radarMode: 'off', healthMode: 'off' };
const SCREENS = { radarMode: 'graph' };

/**
 * @param {Object} cfg Stored settings. @param {string} platformName The watch.
 * @returns {Object} The booted page with the rain alert's dialog open.
 */
function rainDialog(cfg, platformName) {
  const p = bootGeneratedPage(Object.assign({ provider: 'dwd' }, cfg), platformName);
  p.openTabSheet('alerts', 'alertRain');
  return p;
}

/**
 * @param {string} key A schema item's messageKey, as its dialog binds it.
 * @returns {Object} The item.
 */
function itemOf(key) {
  let found = null;
  walk.eachItem(schema, (it) => { if (it.messageKey === key) { found = it; } });
  assert.ok(found, key + ' is in the schema');
  return found;
}

test('the rain alert\'s After a flick follows Replaces the slot, Keep by default, on the Pebble Time 2', () => {
  const html = rainDialog(SCREENS, 'emery').modal.innerHTML;
  assert.ok(html.includes('data-k="rainAlertFlick" data-v="keep"') && html.includes('data-k="rainAlertFlick" data-v="icon"'));
  assert.ok(html.indexOf('data-k="rainAlertReplacesSlot"') < html.indexOf('data-k="rainAlertFlick"'),
    'after Replaces the slot');
  assert.ok(html.includes('>After a flick<'));
  assert.ok(html.includes(HINTS.keep), 'the Keep hint under it');
  const row = itemOf('rainAlertFlick');
  assert.equal(row.defaultValue, thresholds.rainAlert(null).flick, 'the default is the contract\'s');
  assert.deepEqual(row.options, [['Keep', 'keep'], ['Icon', 'icon']]);
  ['basalt', 'diorite', 'flint'].forEach((p) => {
    assert.ok(!rainDialog({}, p).modal.innerHTML.includes('data-k="rainAlertFlick"'), p + ' has no row');
  });
});

test('the rain alert\'s After a flick shows only while its Text look makes it a big alert', () => {
  ['icon', 'minutes'].forEach((look) => {
    assert.ok(!rainDialog({ rainAlertDisplay: look }, 'emery').modal.innerHTML.includes('data-k="rainAlertFlick"'),
      look + ' is no big alert');
  });
  const p = rainDialog({ rainAlertDisplay: 'icon' }, 'emery');
  p.tapSegment('rainAlertDisplay', 'text', 'modal');
  assert.ok(p.modal.innerHTML.includes('data-k="rainAlertFlick"'), 'Text brings it back');
});

test('Icon is stored and says what a flick does; Reset alert settings puts Keep back', () => {
  const p = rainDialog(SCREENS, 'emery');
  p.tapSegment('rainAlertFlick', 'icon', 'modal');
  assert.equal(p.stored().rainAlertFlick, 'icon');
  assert.ok(p.modal.innerHTML.includes(HINTS.icon));
  p.tapSegment('rainAlertFlick', 'keep', 'modal');
  assert.notEqual(p.stored().rainAlertFlick, 'icon');
  const S = { rainAlertFlick: 'icon' };
  PConf.actions.resetOnDemand(null, S, EMERY, (k) => (k === 'rainAlertFlick' ? 'keep' : undefined));
  assert.equal(S.rainAlertFlick, 'keep', 'Reset alert settings puts it back');
});

test('the hint: the owner\'s words with a flick to switch screens, and with Double flick', () => {
  const hint = PConf.hintResolvers.get('alertFlickHint');
  assert.equal(hint({}, EMERY, { value: 'keep' }), HINTS.keep);
  assert.equal(hint({}, EMERY, { value: 'icon' }), HINTS.icon);
  assert.equal(hint({ doubleFlick: false }, EMERY, { value: 'icon' }), HINTS.icon);
  assert.equal(hint({ doubleFlick: true }, EMERY, { value: 'keep' }), DOUBLE_HINTS.keep);
  assert.equal(hint({ doubleFlick: true }, EMERY, { value: 'icon' }), DOUBLE_HINTS.icon);
  assert.equal(hint(null, EMERY, { value: 'other' }), HINTS.keep, 'anything else reads as Keep');
  assert.ok(rainDialog(Object.assign({ doubleFlick: true }, SCREENS), 'emery').modal.innerHTML.includes(DOUBLE_HINTS.keep),
    'the row says it as Double flick has it');
});

test('the hint on a watchface of one screen, where a flick switches nothing', () => {
  const hint = PConf.hintResolvers.get('alertFlickHint');
  assert.equal(PConf.whenResolvers.get('manyScreens')(ONE_SCREEN, EMERY), false, 'one screen');
  assert.equal(hint(ONE_SCREEN, EMERY, { value: 'keep' }), ONE_SCREEN_HINTS.keep);
  assert.equal(hint(ONE_SCREEN, EMERY, { value: 'icon' }), ONE_SCREEN_HINTS.icon);
  const pairs = Object.assign({ doubleFlick: true }, ONE_SCREEN);
  assert.equal(hint(pairs, EMERY, { value: 'keep' }), ONE_SCREEN_HINTS.doubleKeep);
  assert.equal(hint(pairs, EMERY, { value: 'icon' }), ONE_SCREEN_HINTS.doubleIcon);
  assert.ok(rainDialog({}, 'emery').modal.innerHTML.includes(ONE_SCREEN_HINTS.keep), 'a new install\'s, in the dialog');
});

test('a countdown\'s After a flick: the big alerts\' dialogs alone, in Show when', () => {
  for (const kind of plugins.KINDS) {
    const html = openDialog(alertsTab(Object.assign({ countdownList: kind.id }, SCREENS)), kind.id);
    const key = settings.keyOf(kind.id) + 'Flick';
    const big = settings.isBigAlert(settings.countdownOf({}, kind.id));
    assert.equal(html.includes('data-k="' + key + '"'), big, kind.id);
    if (!big) { continue; }
    assert.ok(html.indexOf('>Show when<') < html.indexOf('data-k="' + key + '"'), kind.id + ': in Show when');
    assert.ok(html.includes(HINTS.keep), kind.id + ': Keep, and its hint');
  }
  assert.deepEqual(plugins.KINDS.filter((kind) => !settings.isBigAlert(settings.countdownOf({}, kind.id)))
    .map((kind) => kind.id), ['timer', 'pomodoro', 'tide', 'ukGrid', 'inpostor'],
  'no big alert at its first card: the timers, Tide, UK Grid, and Inpostor\'s Parcel and the time left');
});

test('a countdown\'s After a flick hides for a small card, and on a watch without it', () => {
  const keys = catalog.pluginValueKeys('countdownCalendar');
  const look = keys.look;
  const args = { key: 'countdownCalendar', what: 'flick' };
  assert.equal(page.has({}, EMERY, args), true);
  assert.equal(page.has({ [look]: 'both' }, EMERY, args), true);
  assert.equal(page.has({ [look]: 'text' }, EMERY, args), true);
  assert.equal(page.has({ [look]: 'icon' }, EMERY, args), false, 'its icon alone is no big alert');
  const timeLeft = settings.storedPreset(plugins.kindOf('calendar'), 2);
  assert.equal(page.has({ [keys.text]: timeLeft.text, [keys.values]: timeLeft.values }, EMERY, args), false,
    'nor the time left alone');
  assert.equal(page.has({}, EMERY, { key: 'countdownTimer', what: 'flick' }), false);
  const row = itemOf('countdownCalendarFlick');
  const ctx = (env) => Object.assign({ env: env }, {});
  assert.equal(PConf.showWhen.isVisible(row, ctx(EMERY)), true);
  assert.equal(PConf.showWhen.isVisible(row, ctx(Object.assign({}, EMERY, { alertFlick: false }))), false,
    'a watch whose big alerts take no flick');
  assert.equal(row.uiOnly, true, 'the row is the page\'s');
});

test('Icon packs into the countdown, the row mirrors it at each render, and a timer has none', () => {
  const p = alertsTab(SCREENS);
  openDialog(p, 'calendar');
  p.tapSegment('countdownCalendarFlick', 'icon', 'modal');
  assert.equal(settings.countdownOf(p.S, 'calendar').flick, 'icon');
  assert.ok(p.modal.innerHTML.includes(HINTS.icon));
  p.doneDialog();
  const stored = p.stored();
  assert.equal(settings.countdownOf(stored, 'calendar').flick, 'icon');
  assert.equal(stored.countdownCalendarFlick, undefined, 'the row itself is the page\'s');
  const S = { countdownCalendar: stored.countdownCalendar };
  page.syncMirrors({ S: S, env: EMERY });
  assert.equal(S.countdownCalendarFlick, 'icon');
  assert.equal(S.countdownFlightsFlick, 'keep');
  page.fieldPicked(S, 'icon', 'keep', EMERY, 'countdownCalendarFlick', { key: 'countdownCalendar', field: 'flick' });
  assert.equal(S.countdownCalendar, undefined, 'Keep is the default: stored as nothing');
  const timer = {};
  page.fieldPicked(timer, 'keep', 'icon', EMERY, 'countdownTimerFlick', { key: 'countdownTimer', field: 'flick' });
  assert.deepEqual(timer, {}, 'a timer is no big alert');
  page.fieldPicked(S, 'keep', 'shrink', EMERY, 'countdownCalendarFlick', { key: 'countdownCalendar', field: 'flick' });
  assert.equal(S.countdownCalendar, undefined, 'a value the field can\'t hold changes nothing');
});

test('Icon is greyed out while the card draws no icon, the row shows the Keep the watch gets, and the hint says why', () => {
  const look = catalog.pluginValueKeys('countdownCalendar').look;
  const row = itemOf('countdownCalendarFlick');
  const flickIcon = { key: 'countdownCalendar', what: 'flickIcon' };
  assert.equal(page.has({}, EMERY, flickIcon), true, 'Icon + text');
  assert.equal(page.has({ [look]: 'text' }, EMERY, flickIcon), false, 'Text');
  assert.deepEqual(row.optionDisabledWhen, { icon: { not: { when: 'countdownHas', args: flickIcon } } });
  const S = { countdownCalendar: '!!!!!!!!!!!!i', [look]: 'text' };
  page.syncMirrors({ S: S, env: EMERY });
  assert.equal(S.countdownCalendarFlick, 'keep', 'the watch gets Keep');
  S[look] = 'both';
  page.syncMirrors({ S: S, env: EMERY });
  assert.equal(S.countdownCalendarFlick, 'icon', 'Icon is kept, and back with an icon to shrink to');
  const hint = PConf.hintResolvers.get('countdownFlickHint');
  assert.equal(hint({ [look]: 'text' }, EMERY, { key: 'countdownCalendar', value: 'keep' }),
    HINTS.keep + ' To shrink it to its icon, set Look to Icon + text.');
  assert.equal(hint({}, EMERY, { key: 'countdownCalendar', value: 'icon' }), HINTS.icon);
  const p = alertsTab({ countdownCalendar: '!!!!!!!!!!!!i', [look]: 'text' });
  const html = openDialog(p, 'calendar');
  assert.ok(html.includes('To shrink it to its icon, set Look to Icon + text.'), 'in the dialog');
  assert.ok(html.includes('<button class="on" data-k="countdownCalendarFlick" data-v="keep">'), 'Keep shown');
  assert.ok(html.includes('<button class="" data-k="countdownCalendarFlick" data-v="icon" disabled>'), 'Icon greyed out');
});

test('env.alertFlick holds exactly where wscript defines WW_ALERT_FLICK', () => {
  const wscript = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'wscript'), 'utf8');
  const guard = /if platform (==|in) (\([^)]*\)|\[[^\]]*\]|'\w+'):\s*\n\s*ctx\.env\.CFLAGS \+= \['-DWW_ALERT_FLICK=1'\]/
    .exec(wscript);
  assert.ok(guard, 'wscript defines WW_ALERT_FLICK for a list of platforms');
  const flicked = guard[2].match(/'(\w+)'/g).map((name) => name.slice(1, -1));
  ['aplite', 'basalt', 'diorite', 'emery', 'flint'].forEach((p) => {
    assert.equal(platform.computeEnv({ platform: p }).alertFlick, flicked.indexOf(p) !== -1, p);
  });
  assert.equal(platform.computeEnv(null).alertFlick, false, 'an unknown watch has none');
});
