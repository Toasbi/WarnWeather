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
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const countdownSettings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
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

test('Show brings each hidden one back under Seen, shown again: the line to the phone may have hidden it there too', () => {
  const items = itemsOf([ITEM, Object.assign({}, NOTE, { hidden: true, seen: true })], { [ITEM.id]: 'h' });
  assert.deepEqual(panel.showAll(items, { [ITEM.id]: 'h' }), { [ITEM.id]: 'u', notifications: 'u' });
  assert.deepEqual(panel.withAck({ a: 's' }, 'notifications', 'h'), { a: 's', notifications: 'h' });
});

test('a warning at the top of the dialog its fix opens, in the dialog\'s words, as long as it holds', () => {
  const sheet = catalog.editSheet('pluginValue', 'statusTopMid');
  const items = itemsOf([ITEM, NOTE, KEY]);
  assert.equal(panel.dialogHtml(items, sheet), '<div class="warn-card warn-in" data-warning="itemGone:statusTopMid:0">'
    + '<div class="warn-ttl">Apple Inc. isn’t in Stocks anymore</div><div class="warn-body">This slot shows <b>--</b> on '
    + 'your watch until you select another stock.</div></div>', 'the canvas\'s warn_in_dialog');
  assert.ok(panel.dialogHtml(items, 'providerKeyOwm').indexOf('data-warning="keyMissing:owmApiKey"') !== -1,
    'seen ones too: OK only stops a warning counting');
  assert.equal(panel.dialogHtml(items, 'weatherSources'), '', 'none for another dialog');
  assert.equal(panel.dialogHtml(items, null), '');
  const microsoft = Object.assign({}, S, { [catalog.pluginValueKeys('statusTopMid').values]:
    pluginSlots.formatValues([Object.assign({}, APPLE, { id: 'MSFT', name: 'Microsoft' })]) });
  assert.equal(panel.dialogHtml(panel.itemsOf([ITEM], microsoft, CTX, {}), sheet), '', 'another stock: it leaves');
  const amber = panel.itemsOf([{ id: 'noAnswer:server', kind: 'noAnswer', since: at(9, 0), provider: 'DWD' }],
    { provider: 'dwd' }, { opened: { provider: 'dwd' } }, {});
  assert.ok(panel.dialogHtml(amber, 'weatherSources').indexOf('<div class="warn-card warn-in amber"') === 0,
    'in its tone');
});

test('the tabs holding what the warnings are about get a dot, hidden ones aside', () => {
  const tabOf = (sheet) => ({ [catalog.editSheet('pluginValue', 'statusTopMid')]: 'statusBars',
    providerKeyOwm: 'setup' })[sheet] || null;
  assert.deepEqual(panel.tabDots(itemsOf([ITEM, NOTE, KEY]), tabOf), { statusBars: '1 warning', setup: '1 warning' },
    'notifications: nothing on the page to set up');
  const place = { id: 'placeNotFound', kind: 'placeNotFound', since: at(9, 0) };
  const typed = Object.assign({}, S, { location: 'Atlantis', locationMode: 'manual' });
  assert.deepEqual(panel.tabDots(panel.itemsOf([place, KEY], typed, { opened: typed, keySources: keySources }, {}),
    tabOf), { setup: '2 warnings' }, 'a fix on a tab, and one in a dialog of it');
  assert.deepEqual(panel.tabDots(itemsOf([ITEM, KEY], { [ITEM.id]: 's' }), tabOf),
    { statusBars: '1 warning', setup: '1 warning' }, 'OK\'d: the dot stays until it is fixed');
  assert.deepEqual(panel.tabDots(itemsOf([Object.assign({}, NOTE, { hidden: true })]), tabOf), {});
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
 * The rules of a style sheet that hold at a screen width, in their order: those outside any
 * @media and those of each `@media (max-width: Npx)` the width is under.
 * @param {string} css The style sheet. @param {number} width The screen's width.
 * @returns {Array<{sel: string[], decls: Object<string, string>}>} Each rule's selectors and
 *   declarations.
 */
function rulesAt(css, width) {
  const out = [];
  const body = (text) => {
    let at = 0;
    while (at < text.length) {
      const open = text.indexOf('{', at);
      if (open === -1) { return; }
      const head = text.slice(at, open).trim();
      let depth = 1;
      let end = open + 1;
      while (depth) { depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0; end++; }
      const inner = text.slice(open + 1, end - 1);
      const media = /^@media \(max-width: ?(\d+)px\)$/.exec(head);
      if (media) { if (width <= Number(media[1])) { body(inner); } }
      else if (head.charAt(0) !== '@') {
        const decls = {};
        inner.split(';').forEach((d) => {
          const c = d.indexOf(':');
          if (c > 0) { decls[d.slice(0, c).trim()] = d.slice(c + 1).trim(); }
        });
        out.push({ sel: head.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((s) => s.trim()), decls: decls });
      }
      at = end;
    }
  };
  body(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  return out;
}

/**
 * @param {Array<Object>} rules rulesAt's. @param {string} sel A selector. @param {string} prop A property.
 * @returns {?string} The last value the rules give it there, or null.
 */
function declOf(rules, sel, prop) {
  let value = null;
  rules.forEach((r) => { if (r.sel.indexOf(sel) !== -1 && r.decls[prop] !== undefined) { value = r.decls[prop]; } });
  return value;
}

/**
 * @param {?string} value A length, or a box shorthand. @param {number} side Its side (0 top, 1 right, 3 left).
 * @returns {number} The side's pixels.
 */
function px(value, side) {
  const parts = String(value).split(/\s+/).map(parseFloat);
  const four = [parts[0], parts[1] === undefined ? parts[0] : parts[1], parts[2] === undefined ? parts[0] : parts[2],
    parts[3] === undefined ? (parts[1] === undefined ? parts[0] : parts[1]) : parts[3]];
  return four[side];
}

test('the header holds the title, the bell, the mug, the warnings icon, Revert and Save, from 320 px', () => {
  const root = path.join(__dirname, '..', '..', '..', 'src', 'pkjs');
  const shell = fs.readFileSync(path.join(root, 'config-ui', 'lib', 'shell.html'), 'utf8');
  const css = /<style>([\s\S]*?)<\/style>/.exec(shell)[1];
  const bell = Number(/#newsHint \{[^}]*width: (\d+)px/.exec(fs.readFileSync(path.join(root, 'page', 'notices',
    'news.js'), 'utf8'))[1]);
  const mug = Number(/#bmcHint \{[^}]*width: (\d+)px/.exec(fs.readFileSync(path.join(root, 'page', 'settings',
    'support.js'), 'utf8'))[1]);
  // Measured in Chromium: "WarnWeather" in the title's face is 6.56 times its font size wide, and
  // Save's label 34 px. Each icon's own rule says 10 px from the one before, unless shell.html's
  // narrower screens say less.
  const TITLE_PER_PX = 6.56;
  const SAVE_LABEL = 34;
  [320, 340, 349, 350, 360, 374, 375, 390, 393, 412, 419, 420, 430].forEach((width) => {
    const rules = rulesAt(css, width);
    const own = rulesAt(panel.WARN_CSS.replace(/\{/g, ' {').replace(/@media \(max-width:(\d+)px\) \{/g,
      '@media (max-width: $1px) {'), width);
    const gap = (sel) => {
      const narrow = declOf(rules, '.hdr ' + sel, 'margin-left');
      return narrow === null ? 10 : px(narrow, 0);
    };
    const pad = declOf(rules, '.hdr', 'padding-left') !== null ? px(declOf(rules, '.hdr', 'padding-left'), 0)
      : px(declOf(rules, '.hdr', 'padding'), 3);
    const title = TITLE_PER_PX * px(declOf(rules, '.hdr h1', 'font-size'), 0);
    const icons = bell + gap('#newsHint') + mug + gap('#bmcHint') + px(declOf(own, '#warnHint', 'width'), 0)
      + gap('#warnHint');
    const room = px(declOf(rules, '.hdr-acts', 'margin-left'), 0);
    const revert = px(declOf(rules, '.revertBtn', 'width'), 0) + px(declOf(rules, '.revertBtn', 'margin-right'), 0);
    const save = 2 * px(declOf(rules, '.saveBtn', 'padding'), 1) + SAVE_LABEL;
    const need = 2 * pad + title + icons + room + revert + save;
    assert.ok(need <= width, width + ' px: ' + Math.ceil(need) + ' px needed');
    // The count reaches past the icon by its offset and its 2 px ring: never onto Revert.
    assert.ok(-px(declOf(own, '#warnHint .warn-cnt', 'right'), 0) + 2 <= room, width + ' px: the count clears Revert');
  });
  assert.match(declOf(rulesAt(css, 320), '.hdr h1', 'text-overflow'), /ellipsis/, 'a font wider than measured: the title gives way');
});

test('a card\'s title breaks a long name without spaces, so its time stays in the card', () => {
  const own = rulesAt(panel.WARN_CSS.replace(/\{/g, ' {'), 320);
  assert.equal(declOf(own, '.warn-ttl', 'min-width'), '0', 'it may grow narrower than its longest word');
  assert.equal(declOf(own, '.warn-ttl', 'overflow-wrap'), 'anywhere', 'and breaks inside it');
  assert.equal(declOf(own, '.warn-head', 'display'), 'flex');
  assert.equal(declOf(own, '.warn-time', 'margin-left'), '10px', 'the time keeps apart from it');
  assert.equal(/[{;]gap:/.test(panel.WARN_CSS), false, 'margins, not flex gap, which old Android WebViews don\'t lay out');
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
  assert.equal(p.S.warningsAck, 'notifications=u');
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

/**
 * A Pebble app that gives the page its line to the phone (from 2.0.0): its pings answered at once,
 * each other message kept with its answer for the test to give.
 * @param {Object} p The page.
 * @returns {Array<{message: Object, answer: function(*): void}>} The messages sent, in order.
 */
function lineOf(p) {
  const sent = [];
  p.window.setInterval = setInterval;
  p.window.clearInterval = clearInterval;
  p.window.Pebble = { sendMessage: (target, message) => {
    if (message.type === 'ping') { return Promise.resolve({ ok: true }); }
    return new Promise((resolve) => { sent.push({ message: message, answer: resolve }); });
  } };
  return sent;
}

/** @returns {Promise<void>} Once the promises settled so far have run their callbacks. */
const settled = () => new Promise((resolve) => setImmediate(resolve));

/** @param {Object} value An object the page made. @returns {Object} It, as this realm's. */
const plain = (value) => JSON.parse(JSON.stringify(value));

test('the page: where it has its line, OK and Don\'t show again reach the phone at once, and leave nothing to save',
  async () => {
    const { p, icon, list } = page([ITEM, NOTE]);
    const sent = lineOf(p);
    const revert = p.window.document.getElementById('revert');
    icon.onclick();
    tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
    await settled();
    assert.deepEqual(sent.map((s) => plain(s.message)), [{ type: 'warningsAck', ack: ITEM.id + '=s' }]);
    inOrder(list().children[0].innerHTML, ['<div class="warn-sec">Seen</div>', 'data-warning="' + ITEM.id + '"']);
    assert.ok(icon.innerHTML.indexOf('<span class="warn-cnt" aria-hidden="true">1</span>') !== -1,
      'done while it is on its way');
    assert.equal(p.S.warningsAck, '', 'no change to save');
    assert.equal(revert.hidden, true, 'Save stays dark');
    sent[0].answer({ ok: true });
    await settled();
    tap(list(), { 'data-warn-ack': 'notifications', 'data-warn-do': 'h' });
    await settled();
    assert.deepEqual(plain(sent[1].message), { type: 'warningsAck', ack: 'itemGone:statusTopMid:0=s~notifications=h' },
      'every word of the visit: one lost is made good by the next');
    sent[1].answer({ ok: true });
    await settled();
    assert.ok(list().children[0].innerHTML.indexOf('Hidden for good: 1.') !== -1);
    assert.equal(p.S.warningsAck, '');
    assert.equal(revert.hidden, true, 'the phone took both: nothing to save');
  });

test('the page: a word the phone didn\'t take is written for the Save return, until it takes a later one; Revert takes it back',
  async () => {
    const { p, icon, list } = page([ITEM, NOTE]);
    const sent = lineOf(p);
    const revert = p.window.document.getElementById('revert');
    icon.onclick();
    tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
    await settled();
    sent[0].answer({ error: 'NO_ANSWER' });
    await settled();
    assert.equal(p.S.warningsAck, ITEM.id + '=s', 'the Save return carries it');
    assert.equal(revert.hidden, false, 'Save lights up');
    tap(list(), { 'data-warn-ack': 'notifications', 'data-warn-do': 'h' });
    await settled();
    assert.equal(plain(sent[1].message).ack, ITEM.id + '=s~notifications=h', 'the next message has it too');
    sent[1].answer({ ok: true });
    await settled();
    assert.equal(p.S.warningsAck, '', 'the phone took both');
    assert.equal(revert.hidden, true, 'nothing to save');
    tap(list(), { 'data-warn-show': '1' });
    await settled();
    sent[2].answer({ error: 'NO_LINE' });
    await settled();
    assert.equal(p.S.warningsAck, ITEM.id + '=s~notifications=u');
    p.revert();
    assert.equal(p.S.warningsAck, '');
    assert.ok(list().children[0].innerHTML.indexOf('Hidden for good: 1.') !== -1, 'Revert leaves what the phone has');
    assert.equal(icon.className, 'seen open');
  });

test('the page: Revert before the phone answers takes the word back, and the answer draws what the phone took',
  async () => {
    const { p, icon, list } = page([ITEM, NOTE]);
    const sent = lineOf(p);
    p.clickToggle('themeAuto');
    icon.onclick();
    tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
    await settled();
    p.revert();
    assert.ok(icon.innerHTML.indexOf('<span class="warn-cnt" aria-hidden="true">2</span>') !== -1, 'not the phone\'s yet');
    sent[0].answer({ ok: true });
    await settled();
    assert.ok(icon.innerHTML.indexOf('<span class="warn-cnt" aria-hidden="true">1</span>') !== -1, 'the phone took it');
    inOrder(list().children[0].innerHTML, ['data-warning="notifications"', '<div class="warn-sec">Seen</div>',
      'data-warning="' + ITEM.id + '"']);
    assert.equal(p.S.warningsAck, '', 'and nothing to save');
  });

test('the page: an older message\'s answer after the newest one\'s changes nothing', async () => {
  const { p, icon, list } = page([NOTE]);
  const sent = lineOf(p);
  /**
   * Don't show again, then Show; the answers come newest first.
   * @param {Object} older The older message's answer. @returns {Promise<void>}
   */
  async function hideShow(older) {
    tap(list(), { 'data-warn-ack': 'notifications', 'data-warn-do': 'h' });
    await settled();
    tap(list(), { 'data-warn-show': '1' });
    await settled();
    sent[sent.length - 1].answer({ ok: true });
    await settled();
    sent[sent.length - 2].answer(older);
    await settled();
    inOrder(list().children[0].innerHTML, ['<div class="warn-sec">Seen</div>', 'data-warning="notifications"']);
    assert.equal(p.S.warningsAck, '', 'nothing to save');
  }
  icon.onclick();
  await hideShow({ ok: true });
  await hideShow({ error: 'NO_ANSWER' });
});

test('the page: a word still on its way as the page is left rides the Save return, and Back asks first', async () => {
  const saving = page([ITEM]);
  lineOf(saving.p);
  saving.icon.onclick();
  tap(saving.list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
  await settled();
  assert.equal((await saving.p.save()).warningsAck, ITEM.id + '=s', 'Save carries it');

  const { p, icon, list } = page([ITEM], {}, { harness: { history: true, dialog: true } });
  const sent = lineOf(p);
  await nextTap();
  icon.onclick();
  p.phone.land();
  tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
  await settled();
  p.phone.back();
  assert.equal(list().style.display, 'none', 'Back closed the list');
  p.phone.land();
  p.phone.back();
  assert.ok(p.modal.open === true && p.modal.innerHTML.indexOf('Save your changes?') !== -1, 'Back asks first');
  assert.equal(p.closed(), false);
  sent[0].answer({ ok: true });
  await settled();
  assert.equal(p.S.warningsAck, '', 'the phone took it: nothing left to save');
});

test('the page: an OK the phone took leaves nothing to save, so Back closes the page', async () => {
  const { p, icon, list } = page([ITEM], {}, { harness: { history: true, dialog: true } });
  const sent = lineOf(p);
  await nextTap();
  icon.onclick();
  p.phone.land();
  tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
  await settled();
  sent[0].answer({ ok: true });
  await settled();
  p.phone.back();
  p.phone.land();
  p.phone.back();
  assert.equal(p.modal.innerHTML, '', 'nothing asked');
  assert.ok(p.closed(), 'the page closed: the phone has the OK');
});

test('the page: without the line (an older Pebble app), OK waits for the Save return', async () => {
  const { p, icon, list } = page([ITEM]);
  p.window.Pebble = {};
  icon.onclick();
  tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
  await settled();
  assert.equal(p.S.warningsAck, ITEM.id + '=s');
  p.revert();
  assert.equal(icon.className, 'new open', 'Revert takes it back');
});

test('the page: the warning at the top of the dialog its fix opens, gone once fixed there', () => {
  const { p, icon, list } = page([Object.assign({}, KEY, { seen: false })]);
  icon.onclick();
  tap(list(), { 'data-warn-sheet': 'providerKeyOwm' });
  const html = p.modal.innerHTML;
  const card = html.indexOf('<div class="warn-card warn-in" data-warning="keyMissing:owmApiKey"><div class="warn-ttl">'
    + 'OpenWeatherMap has no API key</div><div class="warn-body">Without one, the watch gets no forecast.</div></div>');
  assert.ok(card !== -1, 'at the dialog\'s top');
  assert.ok(card > html.indexOf('<div class="ssel-list esheet">') && card < html.indexOf('<div class="card'),
    'above its first card');
  p.typeText('owmApiKey', 'abc123', 'modal');
  p.doneDialog();
  p.openEditSheet('providerKeyOwm');
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-providerKeyOwm"') !== -1);
  assert.equal(p.modal.innerHTML.indexOf('warn-in'), -1, 'a key typed: it left by itself');
});

test('the page: the tab holding what to fix keeps its dot, OK\'d or not, until it is fixed', () => {
  const { p, icon, list } = page([ITEM], { provider: 'dwd' });
  const status = () => /<button class="tab[^"]*" data-tab="watch"[^>]*>[\s\S]*?<\/button>/.exec(p.tabs.innerHTML)[0];
  assert.ok(status().indexOf('tab-dot') !== -1, 'the slot\'s tab');
  assert.ok(status().indexOf('aria-label="Status bars (1 warning)"') !== -1, status());
  assert.equal((p.tabs.innerHTML.match(/tab-dot/g) || []).length, 1, 'that tab only');
  icon.onclick();
  tap(list(), { 'data-warn-ack': ITEM.id, 'data-warn-do': 's' });
  assert.ok(status().indexOf('tab-dot') !== -1, 'OK\'d: still to fix');
  assert.equal(page([ITEM], { provider: 'dwd', statusTopMid: 'empty' }).p.tabs.innerHTML.indexOf('tab-dot'), -1,
    'the slot holds no value now: nothing to fix');
});

test('the page: an app slot\'s warning opens the slot\'s own dialog, its card at the top, the dot on its tab', () => {
  const app = appSlots.appOf('stock');
  const keys = catalog.pluginValueKeys('statusTopMid');
  const built = appSlots.build(app, Object.assign(appSlots.startChoice(app),
    { place: { position: 0, id: 'AAPL', name: 'Apple Inc.' } }));
  const stock = { provider: 'dwd', statusTopMid: 'stock', [keys.text]: built.text,
    [keys.values]: pluginSlots.formatValues(built.values) };
  const sheet = catalog.editSheet('stock', 'statusTopMid');
  const dot = (p) => /<button class="tab[^"]*" data-tab="watch"[^>]*>/.exec(p.tabs.innerHTML)[0];
  const { p, icon, list } = page([ITEM], stock);
  assert.ok(dot(p).indexOf('aria-label="Status bars (1 warning)"') !== -1, dot(p));
  icon.onclick();
  tap(list(), { 'data-warn-sheet': sheet });
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-' + sheet + '"') !== -1, 'the Stock slot\'s dialog');
  assert.ok(p.modal.innerHTML.indexOf('<div class="warn-card warn-in" data-warning="itemGone:statusTopMid:0">'
    + '<div class="warn-ttl">Apple Inc. isn’t in Stocks anymore</div><div class="warn-body">This slot shows <b>--</b> '
    + 'on your watch until you select another stock.</div></div>') !== -1, 'its card at the top');
  const gone = page([Object.assign({}, ITEM, { id: 'pluginGone:statusTopMid:0', kind: 'pluginGone' })], stock,
    { userData: { plugins: [] } });
  assert.ok(dot(gone.p).indexOf('aria-label="Status bars (1 warning)"') !== -1, 'Stocks gone: the dot too');
  gone.icon.onclick();
  assert.equal(gone.list().children[0].innerHTML.indexOf('data-warn-sheet'), -1,
    'no fix: installing Stocks again is done in the Pebble app');
  gone.p.openEditSheet(sheet);
  assert.ok(gone.p.modal.innerHTML.indexOf('on your phone. To show share prices here, install Stocks') !== -1);
  assert.equal(gone.p.modal.innerHTML.indexOf('warn-in'), -1, 'the dialog says where to get it, on its own');
});

test('the page: a Next event slot whose Calendar is refused names the Calendar, its dot on the slot\'s tab', () => {
  const app = appSlots.appOf('nextEvent');
  const built = appSlots.build(app, appSlots.startChoice(app));
  const keys = catalog.pluginValueKeys('statusTopMid');
  const event = { provider: 'dwd', statusTopMid: 'nextEvent', [keys.text]: built.text,
    [keys.values]: pluginSlots.formatValues(built.values) };
  const refused = { id: 'pluginRefused:statusTopMid:0', kind: 'pluginRefused', since: at(8, 10), slot: 'statusTopMid',
    value: 0 };
  const { p, icon, list } = page([refused], event);
  assert.ok(/<button class="tab[^"]*" data-tab="watch"[^>]*aria-label="Status bars \(1 warning\)"/.test(p.tabs.innerHTML),
    'the slot\'s tab');
  icon.onclick();
  inOrder(list().children[0].innerHTML, ['WarnWeather can’t read Calendar',
    'The Watch bar’s Next event slot shows <b>--</b>. To allow it, tap <span class="warn-shield"']);
});

test('the page: the Calendar countdown\'s warning that names a slot offers no Don\'t show again, and stays as the '
  + 'slot\'s refusal once the countdown is removed', () => {
  const app = appSlots.appOf('nextEvent');
  const built = appSlots.build(app, appSlots.startChoice(app));
  const keys = catalog.pluginValueKeys('statusTopMid');
  const cfg = { provider: 'dwd', statusTopMid: 'nextEvent', [keys.text]: built.text,
    [keys.values]: pluginSlots.formatValues(built.values), [countdownSettings.LIST_KEY]: 'calendar' };
  const cal = { id: 'countdownPermission:calendar', kind: 'countdownPermission', since: NOW, countdown: 'calendar',
    state: 'denied', slots: ['statusTopMid'] };
  const { p, icon, list } = page([cal], cfg, { platform: 'emery', harness: { env: { plugins: true } },
    userData: { plugins: [], countdownWaits: { calendar: 'denied' } } });
  const dot = () => /<button class="tab[^"]*" data-tab="watch"[^>]*>/.exec(p.tabs.innerHTML)[0];
  icon.onclick();
  inOrder(list().children[0].innerHTML, ['Calendar isn’t allowed',
    'so it doesn’t show, and the Watch bar’s Next event slot shows <b>--</b>. You said no before.']);
  assert.equal(list().children[0].innerHTML.indexOf('data-warn-do="h"'), -1, 'no Don\'t show again');
  p.S[countdownSettings.LIST_KEY] = '';
  p.clickTab('watch');
  inOrder(list().children[0].innerHTML, ['WarnWeather can’t read Calendar',
    'The Watch bar’s Next event slot shows <b>--</b>. To allow it, tap <span class="warn-shield"']);
  assert.equal(list().children[0].innerHTML.indexOf('data-warn-do="h"'), -1, 'still none');
  assert.ok(dot().indexOf('aria-label="Status bars (1 warning)"') !== -1, 'the dot on the slot\'s tab');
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
