// test/page/alerts/countdown-read.test.js — the settings page has a countdown's plugin read while
// it is open (countdown-page.js askRead; the phone's end is alerts/adapter/countdown-page-read.js),
// where the Pebble app asks the user for a permission to read its source (the Calendar's), so it
// asks under the page as the user enables the countdown: as its dialog opens while it is enabled,
// its first slot ticked, Disable cleared, or as it is added; and as the page opens, on any tab, where
// its lane on the phone waits for the Pebble app to ask (countdownWaits 'prompt'). Once a page
// visit, never for another kind, nor at another edit, nor while it is disabled or in no slot,
// unless its answer came too late: then at the next render. The answer is the countdown's last
// reading, which its presets show; a refused permission, where the dialog says to allow it, as it
// does with no read where the lane waits because the user refused it (countdownWaits 'denied').
// The warnings list reads what the page knows of the permission (permissionNow), and its Allow now
// has the plugin read again (allowNow).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/config-ui/lib/ui.js');
const page = require('../../../src/pkjs/page/alerts/countdown-page.js');
const countdownSchema = require('../../../src/pkjs/page/alerts/countdown-schema.js');
const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
const settings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { bootPage, openDialog } = require('../../helpers/countdown-page.js');
const { MIN, keptValue, keptEvent } = require('../../helpers/countdown-fixtures.js');
const { inOrder } = require('../../helpers/page-rows.js');

const CALENDAR = settings.keyOf('calendar');

/**
 * The real settings page on an emery whose Pebble app reads plugins, the Alerts tab in front, with
 * a line to the phone side (page/settings/phone-messages.js reads the page's Pebble object at each
 * question): a ping is answered, and each other message with what answer gives for it. The
 * plugins are in its userData, so the page asks for no list, unless userData says otherwise.
 * @param {Object} [cfg] Stored settings.
 * @param {function(Object): (Object|Promise<Object>)} [answer] The answer to a message;
 *   PERMISSION_DENIED where none.
 * @param {Object} [userData] The page's userData ({plugins: []}).
 * @returns {{p: Object, asked: Array<Object>}} The page (test/helpers/page-harness.js) and the
 *   messages it sends, as the phone side gets them (JSON).
 */
function alertsTab(cfg, answer, userData) {
  const p = bootPage(cfg, userData || { plugins: [] });
  const asked = [];
  p.window.setInterval = setInterval;
  p.window.clearInterval = clearInterval;
  p.window.Pebble = { sendMessage: (target, message) => {
    if (message.type === 'ping') { return Promise.resolve({ ok: true }); }
    asked.push(JSON.parse(JSON.stringify(message)));
    return Promise.resolve(answer ? answer(message) : { error: 'PERMISSION_DENIED' });
  } };
  p.clickTab('alerts');
  return { p, asked };
}

/** @returns {Promise<void>} Once the line's answers so far are in. */
const answered = () => new Promise((resolve) => setImmediate(resolve));

/**
 * @param {Object} S The page's settings.
 * @returns {Object} The message that asks for the Calendar countdown's read, as the page has it.
 */
const calendarRead = (S) => ({ type: 'countdownRead', kind: 'calendar', settings: settings.ownSettings(S, 'calendar') });

/**
 * @param {string} name An event's name. @param {number} [at] When the phone heard it (now).
 * @returns {Object} The Calendar countdown's value with that event, half an hour from now, to come
 *   (countdown-reads.js valueOf's).
 */
function heard(name, at) {
  const now = Date.now();
  return keptValue('calendar', [keptEvent(name, now + 30 * MIN, now + 60 * MIN, now)], at === undefined ? now : at);
}

test('the Calendar\'s dialog opened while it is enabled: its plugin read once a page visit, as the page has it', async () => {
  const { p, asked } = alertsTab();
  await answered();
  assert.deepEqual(asked, [], 'not as the page opens');
  openDialog(p, 'calendar');
  await answered();
  assert.deepEqual(asked, [calendarRead(p.S)]);
  const keys = catalog.pluginValueKeys(CALENDAR);
  assert.deepEqual(Object.keys(asked[0].settings).sort(), [keys.icon, keys.look, keys.text, keys.values].sort(),
    'its own settings: its text card\'s, and its setting while it holds anything');
  p.openModalSelect(CALENDAR + 'WhileOn');
  p.pickOption(CALENDAR + 'WhileOn', 'end');
  p.tapAction(page.ACTS.tick, CALENDAR + '/forecast/0', 'modal');
  p.doneDialog();
  openDialog(p, 'calendar');
  await answered();
  assert.equal(asked.length, 1, 'once a page visit: not at another edit, nor as it opens again');
});

test('Disable cleared in the dialog: the read then, none while it is disabled', async () => {
  const { p, asked } = alertsTab({ [CALENDAR]: '1' });
  openDialog(p, 'calendar');
  p.openModalSelect(CALENDAR + 'WhileOn');
  p.pickOption(CALENDAR + 'WhileOn', 'end');
  await answered();
  assert.deepEqual(asked, [], 'disabled: not as its dialog opens, nor at another edit');
  p.tapAction(page.ACTS.off, CALENDAR, 'modal');
  await answered();
  assert.deepEqual(asked, [calendarRead(p.S)]);
  assert.equal(settings.countdownOf(asked[0].settings, 'calendar').whileOn, 'end', 'as the page has it now');
});

test('the first slot ticked in Show in: the read then, none while it is in no slot', async () => {
  const { p, asked } = alertsTab({ [CALENDAR]: '!-' });
  openDialog(p, 'calendar');
  await answered();
  assert.deepEqual(asked, [], 'in no slot');
  p.tapAction(page.ACTS.tick, CALENDAR + '/top/2', 'modal');
  await answered();
  assert.deepEqual(asked, [calendarRead(p.S)]);
  assert.deepEqual(settings.countdownOf(asked[0].settings, 'calendar').showIn, [{ bar: 'top', slots: [2] }]);
});

test('the Calendar added in Add a plugin countdown: the read as its dialog opens', async () => {
  const { p, asked } = alertsTab({ countdownList: 'timer' });
  p.openSelect(countdownSchema.ADD_KEY);
  p.pickOption(countdownSchema.ADD_KEY, 'calendar');
  assert.ok(p.modal.innerHTML.includes('id="esheet-ttl-countdown:countdownCalendar"'));
  await answered();
  assert.deepEqual(asked, [calendarRead(p.S)]);
});

test('no read for a countdown whose source asks no permission, nor without a line', async () => {
  const { p, asked } = alertsTab({ countdownList: settings.formatList(plugins.KINDS.map((kind) => kind.id)) });
  for (const kind of plugins.KINDS.filter((one) => !one.permission)) {
    openDialog(p, kind.id);
    p.cancelDialog();
  }
  await answered();
  assert.deepEqual(asked, []);
  const none = bootPage();
  none.clickTab('alerts');
  openDialog(none, 'calendar');
  assert.ok(none.modal.innerHTML.includes('id="esheet-ttl-countdown:countdownCalendar"'), 'the dialog all the same');
});

test('the answer is the countdown\'s last reading: its presets show it; a failure leaves the one it had', async () => {
  const { p, asked } = alertsTab({}, () => heard('Dentist'));
  openDialog(p, 'calendar');
  assert.ok(!p.modal.innerHTML.includes('class="vtv"'), 'nothing heard yet');
  await answered();
  assert.equal(asked.length, 1);
  assert.match(p.modal.innerHTML, /<span class="vtn">Name and time left<\/span><span class="vtv">Dentist \d+&#39;<\/span>/,
    'drawn again with the reading');
  const lunch = /<span class="vtn">Name and time left<\/span><span class="vtv">Lunch \d+&#39;<\/span>/;
  const heardLunch = () => ({ plugins: [], countdownValues: { calendar: heard('Lunch') } });
  const refused = alertsTab({}, () => ({ error: 'PERMISSION_DENIED' }), heardLunch());
  openDialog(refused.p, 'calendar');
  assert.match(refused.p.modal.innerHTML, lunch, 'the phone\'s last, as the page opened');
  await answered();
  assert.equal(refused.asked.length, 1);
  assert.ok(refused.p.modal.innerHTML.includes('class="static info"'), 'refused: drawn again, with where to allow it');
  assert.match(refused.p.modal.innerHTML, lunch, 'refused: the one it had stays');
  const late = alertsTab({}, () => ({ error: 'TIMEOUT' }), heardLunch());
  openDialog(late.p, 'calendar');
  await answered();
  late.p.tapAction(page.ACTS.tick, CALENDAR + '/forecast/0', 'modal');
  await answered();
  assert.equal(late.asked.length, 2, 'too late: asked again at the next render');
  assert.match(late.p.modal.innerHTML, lunch, 'too late: the one it had stays');
});

test('the newer of the countdown\'s readings shows: the page\'s own read, or the phone\'s last as the page opened', async () => {
  let list = null;
  const { p, asked } = alertsTab({}, (message) => (message.type === 'pluginList'
    ? new Promise((resolve) => { list = resolve; }) : heard('Dentist')), {});
  openDialog(p, 'calendar');
  await answered();
  assert.deepEqual(asked.map((message) => message.type), ['pluginList', 'countdownRead']);
  assert.match(p.modal.innerHTML, /<span class="vtv">Dentist \d+&#39;<\/span>/);
  list({ plugins: [], values: {}, instances: {}, countdowns: { calendar: heard('Lunch', Date.now() - 5 * MIN) } });
  await answered();
  assert.match(p.modal.innerHTML, /<span class="vtv">Dentist \d+&#39;<\/span>/,
    'the page\'s read, newer than the phone\'s last that the list of the plugins brought after it');
  assert.ok(!p.modal.innerHTML.includes('Lunch'));
  const older = alertsTab({}, () => heard('Dentist', Date.now() - 5 * MIN),
    { plugins: [], countdownValues: { calendar: heard('Lunch') } });
  openDialog(older.p, 'calendar');
  await answered();
  assert.equal(older.asked.length, 1);
  assert.match(older.p.modal.innerHTML, /<span class="vtv">Lunch \d+&#39;<\/span>/, 'the phone\'s, newer than the page\'s read');
  assert.ok(!older.p.modal.innerHTML.includes('<span class="vtv">Dentist'));
});

/** What the Calendar's dialog says where the user refused the permission to read the calendar. */
const REFUSED = 'WarnWeather doesn’t have permission to read your calendar. To allow it, tap Permissions (the shield '
  + 'icon) at the top of the screen, select Allow next to Read your calendar, and then tap Save.';

test('a read refused the permission: the dialog says where to allow it, under Values\' head; no other failure does',
  async () => {
    const { p, asked } = alertsTab();
    openDialog(p, 'calendar');
    assert.ok(!p.modal.innerHTML.includes(REFUSED), 'not before the answer');
    await answered();
    assert.equal(asked.length, 1);
    inOrder(p.modal.innerHTML, ['>Values<',
      '<div class="static info"><div class="info-box">' + REFUSED + '</div></div>', 'aria-label="Presets"']);
    p.tapAction(page.ACTS.off, CALENDAR, 'modal');
    assert.ok(!p.modal.innerHTML.includes(REFUSED), 'not while it is disabled');
    p.tapAction(page.ACTS.off, CALENDAR, 'modal');
    await answered();
    assert.ok(p.modal.innerHTML.includes(REFUSED), 'and again as it is enabled');
    assert.equal(asked.length, 1, 'with no read: refused, it isn\'t asked again this visit');
    for (const code of ['PLUGIN_UNAVAILABLE', 'NOT_READ']) {
      const other = alertsTab({}, () => ({ error: code }));
      openDialog(other.p, 'calendar');
      await answered();
      assert.equal(other.asked.length, 1, code);
      assert.ok(!other.p.modal.innerHTML.includes('class="static info"'), code);
    }
  });

test('a read answered too late is asked again at the next render; once brought or refused, never again', async () => {
  const answers = [() => Promise.reject(new Error('The app did not answer')), () => ({ error: 'TIMEOUT' }),
    () => heard('Dentist')];
  const { p, asked } = alertsTab({}, () => answers.shift()());
  const edit = () => p.tapAction(page.ACTS.tick, CALENDAR + '/forecast/0', 'modal');
  openDialog(p, 'calendar');
  await answered();
  assert.equal(asked.length, 1);
  assert.ok(!p.modal.innerHTML.includes('class="vtv"'), 'no answer: nothing to show');
  edit();
  await answered();
  assert.equal(asked.length, 2, 'the Pebble app\'s "did not answer": asked again');
  edit();
  await answered();
  assert.equal(asked.length, 3, 'the plugin\'s TIMEOUT: asked again');
  assert.match(p.modal.innerHTML, /<span class="vtv">Dentist \d+&#39;<\/span>/);
  edit();
  await answered();
  assert.equal(asked.length, 3, 'brought: not again');
});

/**
 * @param {Object<string, string>} waits The countdowns that wait for the Pebble app's OK, and why.
 * @returns {function(Object): Object} The phone's answers: the list of the plugins with the waits,
 *   and every read refused.
 */
const withWaits = (waits) => (message) => (message.type === 'pluginList'
  ? { plugins: [], values: {}, instances: {}, countdowns: {}, countdownWaits: waits }
  : { error: 'PERMISSION_DENIED' });

test('a Calendar whose lane waits for the Pebble app to ask is read as the settings open, on any tab', async () => {
  const { p, asked } = alertsTab({}, withWaits({ calendar: 'prompt' }), {});
  p.clickTab('watchface:bars');
  await answered();
  assert.deepEqual(asked.map((message) => message.type), ['pluginList', 'countdownRead']);
  assert.deepEqual(asked[1], calendarRead(p.S), 'the countdown as the page has it');
  p.clickTab('alerts');
  openDialog(p, 'calendar');
  await answered();
  assert.equal(asked.length, 2, 'once a page visit');
  const none = alertsTab({}, withWaits({}), {});
  await answered();
  assert.deepEqual(none.asked.map((message) => message.type), ['pluginList'], 'nothing waits: not as it opens');
  const off = alertsTab({ [CALENDAR]: '1' }, withWaits({ calendar: 'prompt' }), {});
  await answered();
  assert.deepEqual(off.asked.map((message) => message.type), ['pluginList'], 'disabled on the page');
});

test('a Calendar whose lane waits because the user refused it: no read, and the dialog says where to allow it',
  async () => {
    const { p, asked } = alertsTab({}, withWaits({ calendar: 'denied' }), {});
    await answered();
    openDialog(p, 'calendar');
    await answered();
    assert.deepEqual(asked.map((message) => message.type), ['pluginList'], 'nor as its dialog opens');
    inOrder(p.modal.innerHTML, ['>Values<',
      '<div class="static info"><div class="info-box">' + REFUSED + '</div></div>', 'aria-label="Presets"']);
  });

test('the warnings list reads what the page knows of the Calendar\'s permission; Allow now has it read again',
  async () => {
    const answers = [{ error: 'NOT_READ' }, heard('Dentist')];
    const { p, asked } = alertsTab({}, (message) => (message.type === 'pluginList'
      ? { plugins: [], values: {}, instances: {}, countdowns: {}, countdownWaits: { calendar: 'prompt' } }
      : answers.shift()), {});
    const live = p.window.CountdownPage;
    await answered();
    assert.deepEqual(asked.map((message) => message.type), ['pluginList', 'countdownRead']);
    assert.equal(live.permissionNow('calendar'), 'prompt', 'its lane waits, and the page\'s read brought nothing');
    assert.equal(live.permissionNow('timer'), null, 'a kind that asks for no permission');
    assert.equal(live.allowNow(p.S, 'timer'), false);
    assert.equal(asked.length, 2);
    assert.equal(live.allowNow(p.S, 'calendar'), true);
    await answered();
    assert.deepEqual(asked.slice(2), [calendarRead(p.S)], 'read again, though the page read it once this visit');
    assert.equal(live.permissionNow('calendar'), 'granted', 'the read brought its value');
    const refused = alertsTab({}, withWaits({ calendar: 'prompt' }), {});
    await answered();
    assert.equal(refused.p.window.CountdownPage.permissionNow('calendar'), 'denied', 'the page\'s read refused');
    const waits = alertsTab({}, withWaits({ calendar: 'denied' }), {});
    await answered();
    assert.equal(waits.p.window.CountdownPage.permissionNow('calendar'), 'denied', 'its lane waits: refused');
    const none = bootPage({}, { plugins: [], countdownWaits: { calendar: 'prompt' } });
    assert.equal(none.window.CountdownPage.permissionNow('calendar'), 'prompt');
    assert.equal(none.window.CountdownPage.allowNow(none.S, 'calendar'), false, 'no line to the phone');
    assert.equal(bootPage({}, { plugins: [] }).window.CountdownPage.permissionNow('calendar'), null,
      'the page knows nothing of it');
  });
