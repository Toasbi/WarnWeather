'use strict';
// test/page/settings/saved-presets-window.test.js
// The All presets window (page/settings/saved-presets-window.js) on the real generated page: its rows
// in their order, the one on first and marked On, each row's pictures (drawn as the screen editor
// draws them, the first rows at once and a row a frame after as it comes near the view, kept for the
// settings they were drawn over), its top (New preset, Import preset and how many there are), and
// Copy, Delete and Import in it; and the presets' one stylesheet, its buttons 8 px apart and the
// switcher's words as high as its dots. The taps' rules and the list are
// test/page/settings/saved-presets-page.test.js's, which preset is on saved-presets-on.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const kit = require('../../../src/pkjs/config-ui/lib/ui.js');
const { rulesAt, declOf } = require('../../helpers/css-rules.js');
const { TEST_APP_PRESET } = require('../../helpers/app-presets.js');
const { heavySettings } = require('../../helpers/heavy-look.js');
const { SAVED, page, type, switcher, openWindow, rows, namesIn, savedList } = require('../../helpers/presets-page.js');

/**
 * The real page with a document's head that keeps what the presets put in it (ui.js style).
 * @param {Object} t The test.
 * @returns {{h: Object, added: Array<Object>}} The harness, and the elements put in the head.
 */
function withHead(t) {
  const added = [];
  const h = page(t, { beforeBoot: (w) => {
    const own = w.document.getElementById;
    w.document.head = { appendChild: (el) => { added.push(el); } };
    w.document.getElementById = (id) => (id === 'pr-style' ? added.find((el) => el.id === id) || null : own(id));
  } });
  return { h, added };
}

test('the presets put their styles in the document\'s head once, as every page module does (ui.js style)', (t) => {
  const { h, added } = withHead(t);
  h.tapAction('presetNext');
  openWindow(h);
  assert.deepEqual(added.map((el) => el.id), ['pr-style'], 'the switcher\'s and the window\'s, once');
  assert.match(added[0].textContent, /^\.prs\{/);
});

/**
 * The presets' one stylesheet, as the page puts it in the document's head.
 * @param {Object} t The test.
 * @returns {string}
 */
function presetsCss(t) {
  const { h, added } = withHead(t);
  openWindow(h);
  return added.find((el) => el.id === 'pr-style').textContent;
}

/**
 * A rule's margin, side by side: its shorthand, then the sides it sets on their own.
 * @param {Array<Object>} rules css-rules.js rulesAt's. @param {string} sel The rule's selector.
 * @returns {{top: number, right: number, bottom: number, left: number}} In px.
 */
function marginOf(rules, sel) {
  const [top, right = top, bottom = top, left = right] = (declOf(rules, sel, 'margin') || '0').split(/\s+/).map(parseFloat);
  const out = { top, right, bottom, left };
  Object.keys(out).forEach((side) => {
    const own = declOf(rules, sel, 'margin-' + side);
    if (own !== null) { out[side] = parseFloat(own); }
  });
  return out;
}

/**
 * Where a line icon's ink is in its 24-unit box (ui.js ICONS): its path's points (M, L, l, h, v and
 * z, as the icons draw), and half its 2-unit stroke beyond them (round caps and joins).
 * @param {string} name The icon.
 * @returns {{left: number, right: number}} How far in from each side, in units.
 */
function inkOf(name) {
  const d = /<path d="([^"]+)"/.exec(kit.icon(name))[1];
  let x = 0, y = 0, start = [0, 0], min = Infinity, max = -Infinity;
  for (const [, cmd, args] of d.matchAll(/([MLlhvz])([^MLlhvz]*)/g)) {
    const n = (args.match(/-?[\d.]+/g) || []).map(Number);
    if (cmd === 'M' || cmd === 'L') { [x, y] = n; }
    if (cmd === 'l') { x += n[0]; y += n[1]; }
    if (cmd === 'h') { x += n[0]; }
    if (cmd === 'v') { y += n[0]; }
    if (cmd === 'z') { [x, y] = start; }
    if (cmd === 'M') { start = [x, y]; }
    min = Math.min(min, x);
    max = Math.max(max, x);
  }
  return { left: min - 1, right: 24 - (max + 1) };
}

test('the presets\' buttons are 8 px apart, as the page\'s others are; the pencil\'s and the ×\'s drawings too, the × at the row\'s edge', (t) => {
  // The owner, 13 Dec: "Spacing between buttons is not equal for the presets." 8 px is the page's
  // (warnings-panel.js .warn-acts, ui.js .txt-act, the presets' own forms).
  const own = rulesAt(presetsCss(t), 390);
  const shell = rulesAt(/<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(__dirname,
    '../../../src/pkjs/config-ui/lib/shell.html'), 'utf8'))[1], 390);
  const FOUR = { top: 4, right: 4, bottom: 4, left: 4 };
  // The switcher's New preset and All presets, and the window's chips (New preset and Import preset,
  // a row's Apply and Copy): 4 px round each, so 8 px apart on a line and from a line to the one it
  // wraps to.
  assert.deepEqual(marginOf(own, '.prs-acts>*'), FOUR, 'the switcher\'s');
  assert.deepEqual(marginOf(own, '.pr-chips>*'), FOUR, 'the window\'s');
  const chips = marginOf(own, '.pr-chips');
  assert.equal(chips.left + 4, 0, 'the first chip at the row\'s edge');
  assert.equal(chips.right + 4, 8, 'the last 8 px from what follows it');
  assert.equal(marginOf(own, '.pr-acts .ui-pen').left, 0, 'the pencil adds nothing to them');
  // The forms' buttons, side by side or under each other, and the Copy box's.
  ['.pr-name>*+*', '.pr-btns>*+*'].forEach((sel) => assert.equal(declOf(own, sel, 'margin-left'), '8px', sel));
  ['.pr-form', '.pr-copy'].forEach((sel) => assert.equal(declOf(own, sel, 'gap'), '8px', sel));
  // The pencil and the × are lines with no box to see: their drawings 8 px apart, the pencil's at
  // its box's right and the ×'s past its left padding, the boxes side by side.
  const pen = inkOf('pen'), x = inkOf('x');
  const penSvg = parseFloat(declOf(shell, '.ui-pen .ui-ic', 'width'));
  const xSvg = parseFloat(declOf(shell, '.ui-x .ui-ic', 'width'));
  assert.equal(declOf(own, '.pr-acts .ui-pen', 'justify-content'), 'flex-end');
  assert.equal(declOf(shell, '.ui-pen', 'padding'), '0');
  assert.equal(declOf(own, '.pr-acts .ui-x', 'justify-content'), 'flex-start');
  const xPad = marginOf([{ sel: ['p'], decls: { margin: declOf(own, '.pr-acts .ui-x', 'padding') } }], 'p');
  const gap = pen.right / 24 * penSvg + xPad.left + x.left / 24 * xSvg;
  assert.ok(Math.abs(gap - 8) < 0.5, 'the drawings ' + gap.toFixed(2) + ' px apart');
  // The ×'s drawing ends at the row's edge, where the count's text ends over the rows.
  const xWidth = parseFloat(declOf(own, '.pr-acts .ui-x', 'width'));
  const xRight = -marginOf(own, '.pr-acts .ui-x').right;
  const inkEnd = xRight - xWidth + xPad.left + xSvg - x.right / 24 * xSvg;
  assert.ok(Math.abs(inkEnd) < 0.5, 'the ×\'s drawing ' + inkEnd.toFixed(2) + ' px from the row\'s edge');
  assert.equal(declOf(own, '.pr-row', 'padding'), declOf(own, '.pr-adds', 'padding'), 'the count\'s edge is the rows\'');
  // Each keeps a tap area of its own, no smaller than the pencil's.
  assert.ok(xWidth >= parseFloat(declOf(shell, '.ui-pen', 'width')), 'the ×: ' + xWidth + ' px wide');
});

test('the pinned watch and the switcher leave a sideways swipe to the page, and scroll on an up or down one', (t) => {
  // saved-presets-page.js swipeEnd.
  const own = rulesAt(presetsCss(t), 390);
  ['.wpv-room', '.wpv', '[data-sec="presets"]'].forEach((sel) => assert.equal(declOf(own, sel, 'touch-action'), 'pan-y', sel));
});

test('the switcher\'s words stand in its dots\' line, as high: the arrows stay put as the stops pass DOTS_MAX', (t) => {
  // saved-presets-page.js stopMarks: "7 of 22" in the dots' place. The line is the dots' (7 px), and
  // the words take no more of it: their text overhangs it, as a dot's border does none.
  const own = rulesAt(presetsCss(t), 390);
  assert.equal(declOf(own, '.prs-dots', 'line-height'), '7px');
  assert.equal(declOf(own, '.prs-dot', 'height'), '7px');
  assert.match(declOf(own, '.prs-at', 'font'), /^700 11px\/7px /, 'a line as high as a dot');
  assert.equal(declOf(own, '.prs-at', 'display'), 'inline-block');
  assert.equal(declOf(own, '.prs-at', 'vertical-align'), 'top');
});

test('the window lists the preset on first, marked On, then the rest in the list\'s order', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  openWindow(h);
  assert.ok(h.win().indexOf('A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
    + 'It leaves out how the watch behaves and your own settings, such as your location, API keys, and goals.') !== -1);
  assert.deepEqual(rows(h).map((r) => [r.name, r.on, r.line]),
    [['Daylight', true, 'Pebble Time'], ['Rain focus', false, 'Pebble Time 2 · 2 screens']],
    'a preset of a built-in layout: the watch alone');
  assert.ok(h.win().indexOf('2 of ' + presets.MAX_PRESETS + ' presets') !== -1);
  assert.ok(h.win().indexOf('aria-label="Apply Rain focus"') !== -1 && h.win().indexOf('aria-label="Copy Daylight"') !== -1);
  h.tapAction('presetApply', 0, 'modal');
  assert.equal(h.win().indexOf('presetsAll'), -1, 'Apply closes the window');
  assert.deepEqual(switcher(h), { name: 'Rain focus', sub: '', dots: '●○', said: 'Rain focus, preset 1 of 2' },
    'on the page, and no Your settings: the look it left was a preset');
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Rain focus', 'Daylight'], 'the one on now first');
  const more = page(t, { userData: { presets: [{ name: 'Flicks', watch: 'emery', values: { theme: 'light' } },
    { name: 'Classic', watch: 'aplite', values: { layoutPreset: 'custom' } }, { name: 'Anywhere', watch: '', values: { timeFont: 'bitham' } }] } });
  openWindow(more);
  assert.deepEqual(rows(more).map((r) => [r.name, r.line, r.apply]),
    [['Your settings', 'Not saved as a preset', false], ['Flicks', 'Pebble Time 2', true],
      ['Classic', 'Pebble Classic', true], ['Anywhere', '', true]],
    'none on: Your settings first; a built-in layout\'s flicks follow other settings, the Classic\'s are its layout\'s');
  assert.ok(more.win().indexOf('data-action="presetSave" data-action-arg="yours"') !== -1,
    'Your settings offer New preset, and nothing else');
});

test('a tap on a row\'s pictures applies it too; the window\'s × keeps what was changed in it, and it has no Done', (t) => {
  const h = page(t);
  openWindow(h);
  assert.match(h.win(), /<div class="pr-pics" data-action="presetApply" data-action-arg="1" data-pr-pics="pr\d+" aria-hidden="true">/,
    'Daylight\'s pictures apply it (Apply says the same to a screen reader)');
  assert.ok(h.win().indexOf('<button type="button" class="dlg-x" data-dlg-back aria-label="Close">&#215;</button>') !== -1);
  assert.equal(h.win().indexOf('data-dlg-done'), -1, 'no Done');
  assert.equal(h.win().indexOf('data-dlg-close'), -1, 'no × that puts the settings back');
  h.tapAction('presetRename', 1, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  h.backDialog();
  assert.equal(h.win().indexOf('presetsAll'), -1, '× closes the window');
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus', 'Bright'], 'the rename kept');
});

test('a Delete\'s Undo goes with the window', (t) => {
  const h = page(t);
  openWindow(h);
  h.tapAction('presetDelete', 1, 'modal');
  assert.ok(h.win().indexOf('data-action="presetUndo"') !== -1, 'the Undo');
  h.backDialog();
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus']);
  assert.equal(h.win().indexOf('data-action="presetUndo"'), -1, 'no Undo of a Delete from before');
});

test('the window draws each row\'s screens as the editor does, named by their place: the first rows at once, a row a frame after', (t) => {
  const h = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET,
    { id: 'test-calm', text: presets.toText({ name: 'Calm test', watch: 'basalt', values: { theme: 'light' } }) },
    { id: 'test-three', text: presets.toText({ name: 'Three', watch: 'emery', values: { layoutPreset: 'custom',
      viewCount: '3', viewBody1: 'radar', viewBody2: 'forecast' } }) }] });
  openWindow(h);
  const blank = ['&#160;'];
  assert.deepEqual(rows(h).map((r) => [r.name, r.caps]),
    [['Your settings', ['Default']], ['Rain test', ['Default', 'Flick 1']], ['Calm test', blank], ['Three', blank]],
    'the rows after the first two hold a place for theirs');
  h.fill();
  assert.deepEqual(rows(h).map((r) => [r.name, r.caps]),
    [['Your settings', ['Default']], ['Rain test', ['Default', 'Flick 1']], ['Calm test', ['Default']],
      ['Three', ['Default', 'Flick 1', 'Flick 2']]], 'up to 3 a row');
  h.backDialog();
  openWindow(h);
  assert.equal(h.win().indexOf('&#160;</span>'), -1, 'open again: every picture at once');
  assert.equal((h.win().match(/class="pr-pic"/g) || []).length, 7);
  // The Classic draws the screens its watch runs, as the watch above does.
  const classic = page(t, { platform: 'aplite', userData: { presets: null }, apps: [TEST_APP_PRESET] });
  openWindow(classic);
  classic.fill();
  assert.deepEqual(rows(classic).map((r) => [r.name, r.caps.length]), [['Your settings', 1], ['Rain test', 1]]);
});

test('the window\'s first render, on the heaviest list of presets there can be', (t) => {
  // MAX_PRESETS presets of the heavy look (test/helpers/heavy-look.js): three screens of their own and
  // five graphs each, every one a preset of its own.
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const list = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) {
    list.push(look.makePreset(schema, Object.assign({}, stored, { radarNoRainText: 'Dry ' + i,
      theme: i % 2 ? 'dark' : 'light' }), env, 'Heavy ' + i, '3.7.0'));
  }
  assert.ok(presets.fits(list, []), 'premise: the list keeps them all');
  const h = page(t, { cfg: stored, userData: { presets: list } });
  const ms = (fn) => { const t0 = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t0) / 1e6; };
  const first = ms(() => openWindow(h));
  assert.equal(rows(h).length, presets.MAX_PRESETS + 1, 'Your settings and every preset');
  const rest = ms(() => h.fill());
  assert.equal((h.win().match(/<span class="pr-cap">Flick 2<\/span>/g) || []).length, presets.MAX_PRESETS + 1,
    'three screens a row');
  h.backDialog();
  const again = ms(() => openWindow(h));
  h.backDialog();
  const arrow = ms(() => h.tapAction('presetNext'));
  t.diagnostic('the window opens in ' + first.toFixed(1) + ' ms (its first 2 rows drawn), the other '
    + (presets.MAX_PRESETS - 1) + ' rows draw in ' + rest.toFixed(1) + ' ms, a frame apart; it opens again in '
    + again.toFixed(1) + ' ms; an arrow takes ' + arrow.toFixed(1) + ' ms');
  // Generous bounds, for a slow runner: what Node takes here is a tenth of them.
  assert.ok(first < 1000, 'opens in ' + first + ' ms');
  assert.ok(again < first, 'the pictures kept');
  assert.ok(arrow < 1000, 'an arrow in ' + arrow + ' ms');
});

/**
 * Lay the window out as a phone does, for its drawing near the view (saved-presets-window.js step):
 * its scrolling box (the dialog's list) VIEW px high at the screen's top, each row's pictures ROW px
 * under the row before, in the markup's order, as far up as the box is scrolled (scrollTo, which the
 * box's scroll listeners hear).
 * @param {Object} h The harness (presets-page.js page: its #modal lands the pictures).
 * @returns {{scrollTo: function(number): void}}
 */
function laidOut(h) {
  const VIEW = 600, ROW = 200;
  const box = { top: 0, listeners: [],
    getBoundingClientRect: () => ({ top: 0, bottom: VIEW, height: VIEW }),
    addEventListener: (type, fn) => { if (type === 'scroll') { box.listeners.push(fn); } } };
  const own = h.modal.querySelector;
  h.modal.querySelector = (sel) => {
    if (sel === '.ssel-list') { return box; }
    const el = own.call(h.modal, sel);
    const tag = /^\[data-pr-pics="([^"]+)"\]$/.exec(sel);
    if (!el || !tag) { return el; }
    const place = h.win().split('data-pr-pics="').slice(1).findIndex((part) => part.startsWith(tag[1] + '"'));
    el.getBoundingClientRect = () => ({ top: place * ROW - box.top, bottom: place * ROW - box.top + ROW - 20 });
    return el;
  };
  return { scrollTo: (y) => { box.top = y; box.listeners.forEach((fn) => fn()); } };
}

/**
 * @param {Object} h The harness.
 * @returns {number[]} The window's rows whose pictures are on the page (not their place's ground), by
 *   their place.
 */
function drawnRows(h) {
  return rows(h).map((r, i) => (r.caps[0] === '&#160;' ? -1 : i)).filter((i) => i !== -1);
}

test('a long list draws the pictures of the rows near the view, and of others as a scroll brings them near', (t) => {
  // The owner, 13 Dec: a really high limit. A row's pictures are three screens' markup; a hundred rows
  // of them would hold the window up as it opens and as anything in it changes.
  const list = Array.from({ length: presets.MAX_PRESETS }, (_, i) => ({ name: 'P' + i, watch: 'emery',
    values: { layoutPreset: 'custom', viewCount: String(1 + (i % 3)) } }));
  const h = page(t, { userData: { presets: list } });
  const view = laidOut(h);
  openWindow(h);
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  assert.deepEqual(drawnRows(h), [0, 1], 'the first two rows as it opens');
  h.fill();
  // The box is 600 px high, a row 200 px: rows up to one box's height under it are near.
  assert.deepEqual(drawnRows(h), range(0, 6), 'then the rows near the view, a row a frame');
  view.scrollTo(3000);
  h.fill();
  assert.deepEqual(drawnRows(h), range(0, 6).concat(range(12, 21)), 'a scroll brings more near');
  // A render (a rename in the window) puts in the kept pictures of the first rows and of the rows near
  // the view alone; the others' wait for a scroll, kept.
  h.tapAction('presetRename', 50, 'modal');
  h.tapAction('presetCancel', null, 'modal');
  assert.deepEqual(drawnRows(h), range(0, 5).concat(range(12, 21)), 'near the view, and the first six');
  view.scrollTo(0);
  h.fill();
  assert.deepEqual(drawnRows(h), range(0, 6).concat(range(12, 21)), 'back up: the kept ones, put in');
});

test('the window draws a preset from the Apply its on check worked out', (t) => {
  const h = page(t);
  const applies = t.mock.method(h.window.SavedPresetsLook, 'applyPlan');
  openWindow(h);
  h.fill();
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus', 'Daylight'], 'premise: no preset on');
  assert.equal(applies.mock.callCount(), 0, 'the on check worked out both as the page opened');
});

test('Copy hands the preset\'s text to the clipboard and shows it in a box to select', (t) => {
  const h = page(t);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  openWindow(h);
  h.tapAction('presetCopy', 1, 'modal');
  assert.deepEqual(copied, [presets.toText(SAVED[1])]);
  const html = h.win();
  assert.ok(html.indexOf('<textarea class="pr-box" readonly') !== -1);
  assert.ok(html.indexOf('WarnWeather preset, format ' + presets.FORMAT + ', v3.6.0 dev, watch basalt\n'
    + presets.toText(SAVED[1]).split('\n')[1]) !== -1, 'the box shows the text, packed');
  assert.ok(html.indexOf('The preset is copied. To share it, paste it where you want it.') !== -1);
  h.tapAction('presetCopyClose', null, 'modal');
  assert.equal(h.win().indexOf('readonly'), -1);
});

test('Delete takes a preset off the list, with an Undo where its row was', async (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Daylight', 'Rain focus']);
  h.tapAction('presetDelete', 1, 'modal');
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus'], 'Daylight was on: the look is no preset now');
  assert.ok(h.win().indexOf('Daylight deleted.') < h.win().indexOf('role="listitem"'), 'its Undo in its row\'s place');
  assert.equal(switcher(h).name, 'Your settings');
  h.tapAction('presetUndo', null, 'modal');
  assert.deepEqual(namesIn(h), ['Daylight', 'Rain focus']);
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf('Rain focus deleted.') > h.win().indexOf('>Daylight<'), 'under the row above it');
  const blob = await h.save();
  assert.deepEqual(savedList(blob).map((p) => p.name), ['Daylight']);
});

test('Import adds a pasted preset, and says why it can\'t where it can\'t', async (t) => {
  const h = page(t);
  openWindow(h);
  h.tapAction('presetImport', null, 'modal');
  assert.ok(h.win().indexOf('Paste the text of a preset that you copied, and then tap Add.') !== -1);
  type(h, 'text', 'WarnWeather preset, format 1\n{"name": "Broken"');
  h.tapAction('presetImportAdd', null, 'modal');
  assert.match(h.win(), /WarnWeather couldn(&#39;|')t read this preset\. Copy the whole text of the preset, including its first line, and paste it again\./);
  // A packed text cut short, or garbled, by the way it came.
  const text = presets.toText({ name: 'Cut', watch: 'emery', version: '3.7.0', build: 'dev', values: { theme: 'light' } });
  [text.slice(0, -12), text.replace(/a/g, 'b')].forEach((bad) => {
    type(h, 'text', bad);
    h.tapAction('presetImportAdd', null, 'modal');
    assert.match(h.win(), /WarnWeather couldn(&#39;|')t read this preset\./);
  });
  type(h, 'text', '{"format": ' + (presets.FORMAT + 1) + ', "values": {}}');
  h.tapAction('presetImportAdd', null, 'modal');
  assert.match(h.win(), /This preset is from a newer version of WarnWeather/);
  type(h, 'text', 'From a friend:\n' + presets.toText({ name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev',
    values: { theme: 'light', owmApiKey: 'THEIR_KEY', location: '48.1,11.5', provider: 'owm' } }));
  h.tapAction('presetImportAdd', null, 'modal');
  assert.ok(h.win().indexOf('3 of ' + presets.MAX_PRESETS + ' presets') !== -1, 'the box closes, the count grows');
  const blob = await h.save();
  assert.deepEqual(savedList(blob).map((p) => p.name), ['Rain focus', 'Daylight', 'Daylight 2'], 'a name no other has');
  assert.deepEqual(savedList(blob)[2].values, { theme: 'light' }, 'only the look, nothing private');
});

test('an error the page has no words for fails loudly, not as a box that says nothing', (t) => {
  const h = page(t);
  h.window.SavedPresetsLook.fromText = () => ({ preset: null, error: 'bogus' });
  openWindow(h);
  h.tapAction('presetImport', null, 'modal');
  type(h, 'text', 'WarnWeather preset, format 1\n{"format": 1, "values": {}}');
  assert.throws(() => h.tapAction('presetImportAdd', null, 'modal'), /no words for the error bogus/);
});
