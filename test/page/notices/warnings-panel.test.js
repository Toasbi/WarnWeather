'use strict';
// test/page/notices/warnings-panel.test.js — the warnings' icon in the settings page's header and
// their list (page/notices/warnings-panel.js). The icon: amber with a count while a warning is
// new, grey once each one is seen, gone while none shows. The list: whole cards, the new ones
// first and the seen ones under Seen, each with when it came, what's wrong, what it means on the
// watch and its fix, OK, and Don't show again only where the kind offers it; the footer counts
// the hidden ones and its Show brings them back. On the real page: OK, Don't show again and Show
// are written into warningsAck, which lights Save and rides the Save return; a fix closes the list
// and opens its dialog; a warning fixed on the page leaves at once; Allow now has the Calendar
// read, so the Pebble app asks; Back closes the list as its × does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const panel = require('../../../src/pkjs/page/notices/warnings-panel.js');
const texts = require('../../../src/pkjs/notices/domain/warning-texts.js');
const keySources = require('../../../src/pkjs/page/weather/keys/key-sources.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { MIN, keptValue, keptEvent } = require('../../helpers/countdown-fixtures.js');
const { nextTap } = require('../../../src/pkjs/config-ui/test/fake-history.js');
const { inOrder } = require('../../helpers/page-rows.js');

/**
 * @param {number} h An hour. @param {number} m A minute. @param {number} [daysBack] Days before 5 Dec.
 * @returns {number} That instant on 5 Dec 2026, local time.
 */
const at = (h, m, daysBack) => new Date(2026, 11, 5 - (daysBack || 0), h, m).getTime();
const NOW = at(9, 30);

/** Apple Inc. in Stocks, the Watch bar's middle slot's first value. */
const APPLE = { source: '0f0e0d0c-0000-4000-8000-00000000abcd', path: 'finance/stock/price', position: 0, id: 'AAPL',
  name: 'Apple Inc.', format: '', decimals: '', pluginName: 'Stocks', valueName: 'Price' };
/** Settings: OpenWeatherMap with no key, Apple Inc. in the Watch bar's middle slot. */
const S = { provider: 'openweathermap', owmApiKey: '', axisTimeFormat: '24h', statusTopMid: 'pluginValue',
  [catalog.pluginValueKeys('statusTopMid').values]: pluginSlots.formatValues([APPLE]) };

// The warnings as the phone hands them over, newest first.
const ITEM = { id: 'itemGone:statusTopMid:0', kind: 'itemGone', since: at(8, 10), slot: 'statusTopMid', value: 0 };
const NOTE = { id: 'notifications', kind: 'notifications', since: at(18, 0, 1) };
const KEY = { id: 'keyMissing:owmApiKey', kind: 'keyMissing', since: at(7, 0, 2), picker: 'provider',
  source: 'openweathermap', seen: true };

/** present's context, as the page builds it, the settings as the page opened being S. */
const CTX = { opened: S, keySources: keySources, keyResults: null };

/**
 * @param {Array<Object>} list The warnings. @param {Object} [acks] What the user did at this visit.
 * @returns {Array<Object>} The panel's items.
 */
const itemsOf = (list, acks) => panel.itemsOf(list, S, CTX, acks || {});

test('the icon: new with how many, seen once each one is, gone while none shows', () => {
  assert.deepEqual(panel.iconOf(itemsOf([ITEM, NOTE, KEY])), { state: 'new', count: 2 });
  assert.deepEqual(panel.iconOf(itemsOf([ITEM, NOTE, KEY], { 'itemGone:statusTopMid:0': 's', notifications: 's' })),
    { state: 'seen', count: 0 });
  assert.deepEqual(panel.iconOf(itemsOf([NOTE], { notifications: 'h' })), { state: null, count: 0 }, 'each one hidden');
  assert.deepEqual(panel.iconOf(itemsOf([])), { state: null, count: 0 });
  const html = panel.iconHtml({ state: 'new', count: 2 });
  assert.match(html, /^<span class="sr-only">Warnings, 2 new<\/span><svg class="warn-ico"/);
  assert.ok(html.endsWith('<span class="warn-cnt" aria-hidden="true">2</span>'));
  assert.equal(panel.iconHtml({ state: 'seen', count: 0 }).indexOf('warn-cnt'), -1, 'seen: no count');
});

test('the list keeps only the warnings that hold under the settings now, with what the user did on them', () => {
  const items = itemsOf([ITEM, NOTE, KEY, null, { id: 'gone:x', kind: 'gone' }, { kind: 'notifications' }]);
  assert.deepEqual(items.map((it) => [it.w.id, it.seen, it.hidden]),
    [[ITEM.id, false, false], [NOTE.id, false, false], [KEY.id, true, false]]);
  const keyed = panel.itemsOf([KEY], Object.assign({}, S, { owmApiKey: 'abc123' }), CTX, {});
  assert.deepEqual(keyed, [], 'a key typed in: the key\'s warning no longer holds');
  assert.deepEqual(itemsOf([Object.assign({}, NOTE, { hidden: true, seen: true })]).map((it) => it.hidden), [true],
    'hidden on the phone');
  assert.deepEqual(itemsOf([Object.assign({}, NOTE, { hidden: true, seen: true })], { notifications: 'u' })
    .map((it) => [it.seen, it.hidden]), [[true, false]], 'shown again at this visit: under Seen');
});

test('a new card: when it came, what\'s wrong, what it means on the watch, its fix first, then OK', () => {
  const [item, note] = itemsOf([ITEM, NOTE, KEY]);
  const html = panel.cardHtml(item, NOW, S);
  inOrder(html, ['<div class="warn-card err" data-warning="itemGone:statusTopMid:0">',
    '<div class="warn-ttl">Apple Inc. isn’t in Stocks anymore</div>', '<span class="warn-time">Today 08:10</span>',
    '<div class="warn-body">The Watch bar’s middle slot shows <b>--</b> until you select another stock.</div>',
    '<button type="button" class="warn-btn pri" data-warn-sheet="' + catalog.editSheet('pluginValue', 'statusTopMid')
      + '">Select another stock</button>',
    '<button type="button" class="warn-btn" data-warn-ack="itemGone:statusTopMid:0" data-warn-do="s">OK</button>']);
  assert.equal(html.indexOf('Don’t show again'), -1, 'never for a slot that shows -- on the watch');
  assert.match(panel.cardHtml(item, NOW, Object.assign({}, S, { axisTimeFormat: '12h' })),
    /<span class="warn-time">Today 8:10 AM<\/span>/, 'in the user\'s clock format');
  const asked = panel.cardHtml(note, NOW, S);
  inOrder(asked, ['<div class="warn-card amber" data-warning="notifications">', '<span class="warn-time">Yesterday</span>',
    'To allow them, tap ' + panel.SHIELD_HTML + ' at the top of this screen, and then select Allow.',
    'data-warn-ack="notifications" data-warn-do="s">OK</button>',
    '<button type="button" class="warn-btn flat" data-warn-ack="notifications" data-warn-do="h">Don’t show again</button>']);
  assert.equal(asked.indexOf(texts.SHIELD), -1, 'the shield is drawn in');
  assert.equal(asked.indexOf('warn-btn pri'), -1, 'no fix of its own');
});

test('a seen card keeps its fix and says Seen, with no OK', () => {
  const key = itemsOf([KEY])[0];
  const html = panel.cardHtml(key, NOW, S);
  inOrder(html, ['<div class="warn-card err seen" data-warning="keyMissing:owmApiKey">',
    '<div class="warn-ttl">OpenWeatherMap has no API key</div>', '<span class="warn-time">2 days ago</span>',
    '<div class="warn-acts"><button type="button" class="warn-btn" data-warn-sheet="providerKeyOwm">Add key</button>'
      + '<span class="warn-seen">Seen</span></div>']);
  assert.equal(html.indexOf('data-warn-do="s"'), -1);
});

test('Allow now takes the fix\'s place on a permission the Pebble app can ask for while the page is open', () => {
  const cal = { id: 'countdownPermission:calendar', kind: 'countdownPermission', since: NOW, countdown: 'calendar',
    state: 'prompt' };
  const calendar = { countdownList: 'calendar' };
  const item = panel.itemsOf([cal], calendar, { opened: calendar, canAsk: true }, {})[0];
  inOrder(panel.cardHtml(item, NOW, calendar), ['Calendar isn’t allowed yet', 'To allow it, tap Allow now.',
    '<button type="button" class="warn-btn pri" data-warn-allow="calendar">Allow now</button>',
    'data-warn-do="s">OK</button>', 'data-warn-do="h">Don’t show again</button>']);
  const none = panel.itemsOf([cal], calendar, { opened: calendar, canAsk: false }, {})[0];
  assert.equal(panel.cardHtml(none, NOW, calendar).indexOf('Allow now</button>'), -1, 'no line to the phone');
});

test('the list: its title and ×, the new cards, Seen, and the footer with the hidden ones and Show', () => {
  const html = panel.listHtml(itemsOf([ITEM, NOTE, KEY]), NOW, S);
  inOrder(html, ['<h2 id="warnTitle">Warnings</h2>', 'data-warn-close="1" aria-label="Close"',
    'data-warning="itemGone:statusTopMid:0"', 'data-warning="notifications"', '<div class="warn-sec">Seen</div>',
    'data-warning="keyMissing:owmApiKey"',
    '<div class="warn-foot">Newest first. A warning leaves the list once it’s fixed. OK stops it counting on the icon.'
      + '</div>']);
  assert.equal(html.indexOf('Hidden for good'), -1);
  const hidden = panel.listHtml(itemsOf([ITEM, NOTE, KEY], { notifications: 'h' }), NOW, S);
  assert.equal(hidden.indexOf('data-warning="notifications"'), -1, 'a hidden card isn\'t drawn');
  assert.ok(hidden.indexOf('OK stops it counting on the icon. Hidden for good: 1. <button type="button" '
    + 'class="warn-show" data-warn-show="1">Show</button></div>') !== -1);
  const none = panel.listHtml(itemsOf([NOTE], { notifications: 'h' }), NOW, S);
  assert.ok(none.indexOf('<div class="warn-none">Nothing needs fixing.</div>') !== -1);
  assert.equal(none.indexOf('warn-sec'), -1);
});

test('Show brings each hidden one back under Seen: shown again where the phone hid it, OK\'d where this visit did', () => {
  const items = itemsOf([ITEM, Object.assign({}, NOTE, { hidden: true, seen: true })], { [ITEM.id]: 'h' });
  assert.deepEqual(panel.showAll(items, { [ITEM.id]: 'h' }), { [ITEM.id]: 's', notifications: 'u' });
  assert.deepEqual(panel.withAck({ a: 's' }, 'notifications', 'h'), { a: 's', notifications: 'h' });
});

test('the cards take the page\'s note colours for every theme, and none of their own', () => {
  const shell = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'pkjs', 'config-ui', 'lib',
    'shell.html'), 'utf8');
  const dark = /\n {2}body \{([^}]*)\}/.exec(shell)[1];
  const light = /\n {2}body\.light \{([^}]*)\}/.exec(shell)[1];
  const used = panel.WARN_CSS.match(/var\(--[a-z-]+\)/g).map((v) => v.slice(4, -1));
  used.forEach((name) => {
    assert.ok(dark.indexOf(name + ':') !== -1, name + ' is the dark theme\'s');
    assert.ok(light.indexOf(name + ':') !== -1, name + ' is the light theme\'s');
  });
  ['--err-tint', '--err-line', '--err-rule', '--info-tint', '--info-line', '--info-rule'].forEach((name) =>
    assert.ok(used.indexOf(name) !== -1, name));
  // The page's primary button (shell.html .cfm-btn.pri), the shadows and the dimmed page are all
  // it writes itself.
  const own = panel.WARN_CSS.replace(/linear-gradient\(135deg,#FA4A35,#D93A24\);color:#FFFFFF/g, '')
    .replace(/rgba\(0,0,0,0\.\d+\)/g, '');
  assert.equal(/#[0-9a-f]{3,6}\b|rgba?\(/i.test(own), false, 'no colour of its own');
});

/**
 * The real settings page with its header, handed the warnings.
 * @param {Array<Object>} warnings userData.warnings. @param {Object} [cfg] Stored settings.
 * @param {Object} [opts] The harness's options, and platform.
 * @returns {{p: Object, icon: Object, list: function(): ?Object}} The page, the icon in its header,
 *   and the list while the page holds one.
 */
function page(warnings, cfg, opts) {
  const o = opts || {};
  const p = bootGeneratedPage(Object.assign({}, S, cfg || {}), o.platform || 'basalt',
    Object.assign({ userData: Object.assign({ warnings: warnings }, o.userData || {}), header: true }, o.harness || {}));
  const group = p.header.querySelector('.news-hdr-left');
  return { p, group, icon: group.children.find((c) => c.id === 'warnHint'), list: () => p.overlay('warnList') };
}

/**
 * A tap in the open list on a button with these attributes, which its markup must hold.
 * @param {Object} list The list. @param {Object<string, string>} attrs The button's attributes.
 * @returns {void}
 */
function tap(list, attrs) {
  const html = list.children[0].innerHTML;
  Object.keys(attrs).forEach((n) => assert.ok(html.indexOf(n + '="' + attrs[n] + '"') !== -1, n + '=' + attrs[n]));
  const t = { getAttribute: (n) => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
    closest: (sel) => (Object.keys(attrs).some((n) => sel === '[' + n + ']') ? t : null) };
  list.dispatch('click', { target: t });
}

test('the page: the icon after the mug, new with a count, seen once OK\'d, gone with nothing to fix', () => {
  const { p, group, icon } = page([ITEM, KEY]);
  assert.deepEqual(group.children.map((c) => c.id), ['bmcHint', 'warnHint'], 'after the mug');
  assert.equal(icon.className, 'new');
  assert.equal(icon.style.display, '');
  assert.ok(icon.innerHTML.indexOf('<span class="warn-cnt" aria-hidden="true">1</span>') !== -1);
  assert.equal(icon.getAttribute('aria-expanded'), 'false');
  assert.equal(page([KEY]).icon.className, 'seen', 'all seen: grey');
  assert.equal(page([]).icon.style.display, 'none', 'nothing to fix: no icon');
  assert.equal(page([KEY], { owmApiKey: 'abc123' }).icon.style.display, 'none', 'fixed before the page opened');
  assert.equal(p.window.document.getElementById('revert').hidden, true, 'nothing to save');
});

test('the page: OK files a warning under Seen and lights Save; Revert takes it back', () => {
  const { p, icon, list } = page([ITEM, KEY]);
  icon.onclick();
  assert.equal(list().style.display, 'block', 'the list opens');
  assert.equal(icon.className, 'new open');
  inOrder(list().children[0].innerHTML, ['Warnings', 'Apple Inc. isn’t in Stocks anymore', 'Seen',
    'OpenWeatherMap has no API key']);
  tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
  assert.equal(p.S.warningsAck, ITEM.id + '=s', 'what the Save return carries');
  assert.equal(p.window.document.getElementById('revert').hidden, false, 'Save lights up');
  assert.equal(icon.className, 'seen open');
  assert.equal(icon.innerHTML.indexOf('warn-cnt'), -1);
  inOrder(list().children[0].innerHTML, ['<div class="warn-sec">Seen</div>', 'data-warning="' + ITEM.id + '"',
    'data-warning="' + KEY.id + '"']);
  p.revert();
  assert.equal(p.S.warningsAck, '');
  assert.equal(icon.className, 'new open', 'counted again');
  list().dispatch('click', { target: list() });
  assert.equal(list().style.display, 'none', 'a tap on the dimmed page closes it');
  assert.equal(icon.className, 'new');
});

test('the page: Don\'t show again hides one, the footer counts it, and Show brings it back under Seen', () => {
  const { p, icon, list } = page([NOTE]);
  icon.onclick();
  tap(list(), { 'data-warn-ack': 'notifications', 'data-warn-do': 'h' });
  assert.equal(p.S.warningsAck, 'notifications=h');
  const html = list().children[0].innerHTML;
  assert.equal(html.indexOf('data-warning="notifications"'), -1);
  assert.ok(html.indexOf('Nothing needs fixing.') !== -1 && html.indexOf('Hidden for good: 1.') !== -1);
  tap(list(), { 'data-warn-show': '1' });
  assert.equal(p.S.warningsAck, 'notifications=s');
  inOrder(list().children[0].innerHTML, ['<div class="warn-sec">Seen</div>', 'data-warning="notifications"']);
  tap(list(), { 'data-warn-ack': 'notifications', 'data-warn-do': 'h' });
  tap(list(), { 'data-warn-close': '1' });
  assert.equal(icon.style.display, 'none', 'closed with every one hidden: no icon');
});

test('the page: a fix closes the list and opens its dialog, and the warning leaves once fixed there', () => {
  const { p, icon, list } = page([ITEM, Object.assign({}, KEY, { seen: false })]);
  icon.onclick();
  tap(list(), { 'data-warn-sheet': 'providerKeyOwm' });
  assert.equal(list().style.display, 'none');
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-providerKeyOwm"') !== -1, 'the key\'s dialog');
  assert.ok(p.modal.innerHTML.indexOf('>Warnings<') !== -1, 'opened from the warnings');
  p.typeText('owmApiKey', 'abc123', 'modal');
  p.doneDialog();
  assert.equal(icon.innerHTML.indexOf('<span class="warn-cnt" aria-hidden="true">1</span>') !== -1, true,
    'the key\'s warning left: one new');
  icon.onclick();
  assert.equal(list().children[0].innerHTML.indexOf('OpenWeatherMap'), -1);
  tap(list(), { 'data-warn-sheet': catalog.editSheet('pluginValue', 'statusTopMid') });
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-' + catalog.editSheet('pluginValue', 'statusTopMid') + '"') !== -1,
    'the slot\'s dialog');
});

test('the page: Allow now has the Calendar read, so the Pebble app asks; its OK takes the warning away', async () => {
  const cal = { id: 'countdownPermission:calendar', kind: 'countdownPermission', since: NOW, countdown: 'calendar',
    state: 'prompt' };
  const { p, icon, list } = page([cal], { provider: 'dwd' }, { platform: 'emery', harness: { env: { plugins: true } },
    userData: { plugins: [], countdownWaits: { calendar: 'prompt' } } });
  const asked = [];
  let answer = null;
  p.window.setInterval = setInterval;
  p.window.clearInterval = clearInterval;
  p.window.Pebble = { sendMessage: (target, message) => {
    if (message.type === 'ping') { return Promise.resolve({ ok: true }); }
    asked.push(message.type);
    return new Promise((resolve) => { answer = resolve; });
  } };
  icon.onclick();
  tap(list(), { 'data-warn-allow': 'calendar' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(asked, ['countdownRead'], 'read once: the Pebble app asks under the page');
  assert.equal(list().style.display, 'block', 'the list stays');
  const now = Date.now();
  answer(keptValue('calendar', [keptEvent('Dentist', now + 30 * MIN, now + 60 * MIN, now)], now));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(list().children[0].innerHTML.indexOf('Calendar'), -1, 'allowed: it leaves');
  assert.ok(list().children[0].innerHTML.indexOf('Nothing needs fixing.') !== -1);
});

test('the page: Back closes the list, as its × does', async () => {
  const { p, icon, list } = page([ITEM], {}, { harness: { history: true } });
  await nextTap();
  icon.onclick();
  p.phone.land();
  assert.equal(p.phone.layers, 1, 'the list has an entry');
  p.phone.back();
  assert.equal(list().style.display, 'none', 'Back closed it');
  assert.equal(p.phone.left, false, 'the settings page stays');
});
