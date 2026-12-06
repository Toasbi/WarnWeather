// test/page/alerts/alert-flick-page.test.js — After a flick on the settings page
// (docs/adr/0012-big-alerts-answer-a-flick.md): the rain alert's row in its dialog, right after
// Replaces the slot, while its Text look makes it a big alert, and a countdown's in its dialog's
// Show when card, for a big alert whose card prints its text. Both only on the Pebble Time 2
// (platform.js env.alertFlick, in lockstep with wscript's WW_ALERT_FLICK), with Keep and Icon and
// one hint by Double flick to switch. The rain alert's is a setting of its own, which Reset alert
// settings puts back; a countdown's is a field of its packed setting (countdown-settings.js flick),
// which its page-only row mirrors. Double flick to dismiss, one switch for every big alert on the
// About alerts card (the ADR's amendments of 2026-12-06), takes the dismissal out of their hints
// while it is off.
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
// Double flick to dismiss off: After a flick's hints keep what the flick that would switch screens
// does, and drop the dismissal.
const NO_DISMISS = { alertFlickDismiss: false };
/**
 * @param {string} hint One of the hints above. @returns {string} It without its dismissal.
 */
function undismissed(hint) {
  return hint.replace(DISMISS, '').replace(DOUBLE_DISMISS, '');
}
// Double flick to dismiss, on the About alerts card: its label says how many flicks in a row
// dismiss a big alert, three with Double flick to switch, and its hint what it dismisses, whether
// it is on or off (the owner, 6 Dec: keep it short).
const SWITCH_LABELS = { flicks2: 'Double flick to dismiss', flicks3: 'Triple flick to dismiss' };
const SWITCH_HINT = 'Dismisses a countdown or the rain alert until its next one.';
const SWITCH_OLD = {
  label: 'Flick to dismiss',
  on: 'To dismiss a big alert until the next one, flick 2 times in a row.',
  off: 'Flicks don’t dismiss big alerts, and the ones you dismissed show again.'
};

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

test('Double flick to dismiss: a switch on the About alerts card, before its reset, on the Pebble Time 2 alone', () => {
  const html = alertsTab(SCREENS).scroll.innerHTML;
  const row = html.indexOf('data-k="alertFlickDismiss" data-toggle="1"');
  assert.ok(row !== -1, 'a switch');
  assert.ok(html.indexOf('<span class="ttl">About alerts</span>') < row, 'on the About alerts card');
  assert.ok(row < html.indexOf('data-action="resetOnDemand"'), 'before its reset');
  assert.ok(html.includes('>' + SWITCH_LABELS.flicks2 + '<'), 'named for the 2 flicks in a row it takes');
  assert.ok(html.includes(SWITCH_HINT), 'and its hint under it');
  assert.ok(!html.includes('>' + SWITCH_OLD.label + '<') && !html.includes(SWITCH_OLD.on), 'the old name and hint are gone');
  assert.equal(itemOf('alertFlickDismiss').defaultValue, thresholds.flickDismisses(null), 'the default is the contract\'s');
  // The rain alert is a big alert without plugins: the switch needs none.
  const plain = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  plain.clickTab('alerts');
  assert.ok(plain.scroll.innerHTML.includes('data-k="alertFlickDismiss"'), 'a Pebble app without plugins');
  ['basalt', 'diorite', 'flint'].forEach((p) => {
    const other = bootGeneratedPage({ provider: 'dwd' }, p);
    other.clickTab('alerts');
    assert.ok(other.scroll.innerHTML.includes('data-action="resetOnDemand"'), p + ': the card shows');
    assert.ok(!other.scroll.innerHTML.includes('data-k="alertFlickDismiss"'), p + ' has no switch');
  });
});

test('Double flick to dismiss off is stored, keeps its name and hint, and Reset alert settings puts it back on', () => {
  const p = alertsTab(SCREENS);
  p.clickToggle('alertFlickDismiss');
  assert.strictEqual(p.stored().alertFlickDismiss, false);
  assert.ok(p.scroll.innerHTML.includes('>' + SWITCH_LABELS.flicks2 + '<') && p.scroll.innerHTML.includes(SWITCH_HINT));
  assert.ok(!p.scroll.innerHTML.includes(SWITCH_OLD.off), 'no hint of its own while off');
  p.clickToggle('alertFlickDismiss');
  assert.strictEqual(p.stored().alertFlickDismiss, true, 'on again');
  p.clickToggle('alertFlickDismiss');
  p.tapAction('resetOnDemand');
  assert.strictEqual(p.S.alertFlickDismiss, true, 'Reset alert settings puts it back on');
  assert.ok(p.scroll.innerHTML.includes(SWITCH_HINT));
});

test('the switch\'s label: Double flick to dismiss, Triple flick to dismiss while Double flick to switch is on', () => {
  const label = PConf.hintResolvers.get('alertFlickDismissLabel');
  assert.equal(label({}, EMERY, {}), SWITCH_LABELS.flicks2);
  assert.equal(label(null, EMERY, {}), SWITCH_LABELS.flicks2);
  assert.equal(label({ doubleFlick: false }, EMERY, {}), SWITCH_LABELS.flicks2);
  assert.equal(label({ doubleFlick: true }, EMERY, {}), SWITCH_LABELS.flicks3, 'a double flick switches, so 3 dismiss');
  assert.equal(label(Object.assign({ doubleFlick: true }, NO_DISMISS), EMERY, {}), SWITCH_LABELS.flicks3,
    'off too: the label names the switch');
  assert.equal(label(Object.assign({ doubleFlick: true }, ONE_SCREEN), EMERY, {}), SWITCH_LABELS.flicks3,
    'on a watchface of one screen too, as the watch follows Double flick to switch all the same');
  const pairs = alertsTab(Object.assign({ doubleFlick: true }, SCREENS)).scroll.innerHTML;
  assert.ok(pairs.includes('>' + SWITCH_LABELS.flicks3 + '<') && !pairs.includes('>' + SWITCH_LABELS.flicks2 + '<'),
    'the row says it as Double flick to switch has it');
  assert.ok(pairs.includes(SWITCH_HINT), 'with the same hint');
});

test('After a flick\'s hints stop promising a dismissal while Double flick to dismiss is off', () => {
  const hint = PConf.hintResolvers.get('alertFlickHint');
  assert.equal(hint(NO_DISMISS, EMERY, { value: 'keep' }), undismissed(HINTS.keep));
  assert.equal(hint(NO_DISMISS, EMERY, { value: 'icon' }), undismissed(HINTS.icon));
  const pairs = Object.assign({ doubleFlick: true }, NO_DISMISS);
  assert.equal(hint(pairs, EMERY, { value: 'keep' }), undismissed(DOUBLE_HINTS.keep));
  assert.equal(hint(pairs, EMERY, { value: 'icon' }), undismissed(DOUBLE_HINTS.icon));
  const one = Object.assign({}, ONE_SCREEN, NO_DISMISS);
  assert.equal(hint(one, EMERY, { value: 'keep' }), undismissed(ONE_SCREEN_HINTS.keep));
  assert.equal(hint(one, EMERY, { value: 'icon' }), undismissed(ONE_SCREEN_HINTS.icon));
  assert.equal(hint({ alertFlickDismiss: true }, EMERY, { value: 'icon' }), HINTS.icon, 'on: as before');
  // In the rain alert's dialog, and in a countdown's, which adds why Icon is greyed out.
  const rain = rainDialog(Object.assign({}, SCREENS, NO_DISMISS), 'emery').modal.innerHTML;
  assert.ok(rain.includes(undismissed(HINTS.keep)) && !rain.includes('To dismiss it'), 'the rain alert\'s dialog');
  const look = catalog.pluginValueKeys('countdownCalendar').look;
  assert.equal(PConf.hintResolvers.get('countdownFlickHint')(Object.assign({ [look]: 'text' }, NO_DISMISS), EMERY,
    { key: 'countdownCalendar', value: 'keep' }), undismissed(HINTS.keep) + ' To shrink it to its icon, set Look to Icon + text.');
  const countdown = openDialog(alertsTab(Object.assign({ countdownList: 'calendar' }, SCREENS, NO_DISMISS)), 'calendar');
  assert.ok(countdown.includes(undismissed(HINTS.keep)) && !countdown.includes('To dismiss it'), 'a countdown\'s dialog');
  // The switch flipped on the card: the dialog opened after it says so.
  const p = alertsTab(SCREENS);
  p.clickToggle('alertFlickDismiss');
  p.openEditSheet('alertRain');
  assert.ok(p.modal.innerHTML.includes(undismissed(HINTS.keep)) && !p.modal.innerHTML.includes('To dismiss it'),
    'a dialog opened after the switch went off');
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
