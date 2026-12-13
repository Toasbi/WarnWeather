'use strict';
// test/page/settings/saved-presets-window.test.js
// The presets' windows (page/settings/saved-presets-window.js) on the real generated page. My presets:
// its rows in their order, the one on first and marked On, each row's pictures (drawn as the screen
// editor draws them, the first rows at once and a row a frame after as it comes near the view, kept
// for the settings they were drawn over), its top (New preset with how many there are, and Import
// preset), and Copy, Delete and Import in it. Discover presets: its sections, each under its heading,
// and Add to My presets. And the presets' one stylesheet: the switcher's lines and arrows, and each
// button as the page's own, spaced as the page spaces it. The taps' rules and the list are
// test/page/settings/saved-presets-page.test.js's, which preset is on saved-presets-on.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const kit = require('../../../src/pkjs/config-ui/lib/ui.js');
const { rulesAt, declOf } = require('../../helpers/css-rules.js');
const { TEST_APP_PRESET, handOver, listLeaving } = require('../../helpers/app-presets.js');
const { heavySettings } = require('../../helpers/heavy-look.js');
const { unescHtml } = require('../../helpers/page-harness.js');
const { SAVED, page, type, switcher, presetsCard, openMine, openDiscover, rows, namesIn, savedList } =
  require('../../helpers/presets-page.js');

/** One more of the app's presets for a test: a Pebble Time preset of one screen. */
const CALM = { id: 'test-calm', text: presets.toText({ name: 'Calm test', watch: 'basalt', values: { theme: 'light' } }) };
/** And one of three screens on the Pebble Time 2. */
const THREE = { id: 'test-three', text: presets.toText({ name: 'Three', watch: 'emery', values: { layoutPreset: 'custom',
  viewCount: '3', viewBody1: 'radar', viewBody2: 'forecast' } }) };

/**
 * A preset of the app's as the page holds it (what the phone hands over: userData.appPresets,
 * saved-presets-store.js pageData).
 * @param {{id: string, text: string}} entry The app's entry.
 * @returns {Object} The preset.
 */
const asHeld = (entry) => presets.unpackList(handOver([entry], null).appPresets)[0];

/**
 * The real page with a document's head that keeps what the presets put in it (ui.js style).
 * @param {Object} t The test.
 * @returns {{h: Object, added: Array<Object>}} The harness, and the elements put in the head.
 */
function withHead(t) {
  const added = [];
  const h = page(t, { apps: [TEST_APP_PRESET], beforeBoot: (w) => {
    const own = w.document.getElementById;
    w.document.head = { appendChild: (el) => { added.push(el); } };
    w.document.getElementById = (id) => (id === 'pr-style' ? added.find((el) => el.id === id) || null : own(id));
  } });
  return { h, added };
}

test('the presets put their styles in the document\'s head once, as every page module does (ui.js style)', (t) => {
  const { h, added } = withHead(t);
  h.tapAction('presetNext');
  openMine(h);
  h.backDialog();
  openDiscover(h);
  assert.deepEqual(added.map((el) => el.id), ['pr-style'], 'the switcher\'s, the card\'s and the windows\', once');
  assert.match(added[0].textContent, /^\.prs\{/);
});

/**
 * The presets' one stylesheet, as the page puts it in the document's head.
 * @param {Object} t The test.
 * @returns {string}
 */
function presetsCss(t) {
  const { h, added } = withHead(t);
  openMine(h);
  return added.find((el) => el.id === 'pr-style').textContent;
}

/** @returns {string} The page's own stylesheet (config-ui/lib/shell.html): the kit's parts' looks. */
function shellCss() {
  return /<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(__dirname,
    '../../../src/pkjs/config-ui/lib/shell.html'), 'utf8'))[1];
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

test('each of the presets\' buttons is the page\'s own, at its own size, spaced as the page spaces it; the pencil and '
  + 'the × far apart, the × at the row\'s edge', (t) => {
  // The owner, 13 Dec: "x and edit icon are way too close to each other", and "Just align it with the
  // rest of the ui". The pencil follows the name, as in a dialog's title (ui.js penButton); the ×
  // ends the row's line of buttons, as in the screen editor's rows (xButton, a 44 px square); Apply,
  // Copy and Add to My presets are a row of chips (.ui-chips); the forms' text buttons are 8 px
  // apart, as the page's are (.txt-act).
  [320, 390].forEach((width) => {
    const own = rulesAt(presetsCss(t), width);
    const shell = rulesAt(shellCss(), width);
    // The kit's parts keep the kit's look: the presets set no size, padding or gap of theirs.
    own.filter((r) => r.sel.some((s) => /\.ui-(x|pen|chip|chips|new|n)\b/.test(s))).forEach((r) => {
      Object.keys(r.decls).forEach((prop) => assert.ok(['margin', 'flex', 'min-width'].indexOf(prop) !== -1,
        width + ' px: ' + r.sel.join(',') + ' sets ' + prop));
    });
    assert.deepEqual([declOf(shell, '.ui-x', 'width'), declOf(shell, '.ui-x', 'height')], ['44px', '44px'],
      width + ' px: the × a 44 px square');
    assert.equal(declOf(shell, '.ui-chips', 'gap'), '6px', width + ' px: chips 6 px apart, as every row of chips');
    // A row's name and its pencil as a dialog's title line (.dlg-ttlline).
    ['display', 'align-items', 'min-width'].forEach((prop) => assert.equal(declOf(own, '.pr-ttl', prop),
      declOf(shell, '.dlg-ttlline', prop), width + ' px: the name\'s line, ' + prop));
    // The ×'s drawing ends where the row's text does: its square out to the row's edge.
    const pad = parseFloat(declOf(own, '.pr-row', 'padding').split(/\s+/)[1]);
    const x = inkOf('x');
    const xSvg = parseFloat(declOf(shell, '.ui-x .ui-ic', 'width'));
    const xMargin = marginOf(own, '.pr-acts .ui-x');
    const inkEnd = pad + xMargin.right + (44 - xSvg) / 2 + x.right / 24 * xSvg;
    assert.ok(Math.abs(inkEnd - pad) < 0.5, width + ' px: the ×\'s drawing ' + inkEnd.toFixed(2) + ' px from the row\'s '
      + 'edge, its text ' + pad + ' px');
    assert.equal(xMargin.left, 8, width + ' px: and 8 px at least from the chips before it');
    // The forms' text buttons, side by side or under each other, and the Copy box's: 8 px apart.
    ['.pr-name>*+*', '.pr-btns>*+*'].forEach((sel) => assert.equal(declOf(own, sel, 'margin-left'), '8px', sel));
    ['.pr-form', '.pr-copy'].forEach((sel) => assert.equal(declOf(own, sel, 'gap'), '8px', sel));
    assert.equal(declOf(shell, '.txt-act', 'gap'), '8px', 'as the page\'s text buttons');
  });
  // In a row of My presets the pencil is in the head, after the name, and the × in the line of chips:
  // never side by side.
  const h = page(t);
  openMine(h);
  h.win().split('role="listitem"').slice(1).forEach((row) => {
    const head = /<div class="pr-head">[\s\S]*?<\/div>/.exec(row)[0];
    const acts = /<div class="pr-acts">[\s\S]*$/.exec(row)[0];
    assert.match(head, /<span class="ui-n">[^<]*<\/span><button type="button" class="ui-pen"/, 'the pencil after the name');
    assert.match(acts, /^<div class="pr-acts"><div class="ui-chips"><button type="button" class="ui-chip"[^>]*>Apply<\/button><button type="button" class="ui-chip"[^>]*>Copy<\/button><\/div><button type="button" class="ui-x"/,
      'Apply and Copy as chips, then the ×');
    assert.equal(head.indexOf('ui-x'), -1);
    assert.equal(acts.indexOf('ui-pen'), -1);
  });
});

test('the switcher: one line for the name, cut to fit, and one under it, between two grey arrows of 40 px, with no '
  + 'frame', (t) => {
  // The owner's pick, 13 Dec (layout A): the name 15 px bold, the line under it 11.5 px in the hint's
  // colour; whatever the name, the line under it and the arrows beside them never move.
  const own = rulesAt(presetsCss(t), 390);
  ['.prs-name', '.prs-sub'].forEach((sel) => {
    assert.deepEqual(['white-space', 'overflow', 'text-overflow'].map((p) => declOf(own, sel, p)),
      ['nowrap', 'hidden', 'ellipsis'], sel + ': one line');
  });
  assert.match(declOf(own, '.prs-name', 'font'), /^700 15px\/1\.3 /);
  assert.match(declOf(own, '.prs-sub', 'font'), /^500 11\.5px\/1\.35 /);
  assert.equal(declOf(own, '.prs-sub', 'color'), 'var(--hint)');
  assert.deepEqual(['width', 'height', 'color', 'background', 'border'].map((p) => declOf(own, '.prs-arrow', p)),
    ['40px', '40px', 'var(--muted)', 'none', 'none'], 'grey arrows with no box to see');
  assert.equal(declOf(own, '.prs-arrow .ui-ic', 'width'), '20px');
  assert.equal(declOf(own, '.prs', 'border'), null, 'no frame');
  assert.equal(declOf(own, '.prs', 'background'), null, 'no card');
});

test('the pinned watch and the switcher leave a sideways swipe to the page, and scroll on an up or down one', (t) => {
  // saved-presets-page.js swipeEnd.
  const own = rulesAt(presetsCss(t), 390);
  ['.wpv', '.prs'].forEach((sel) => assert.equal(declOf(own, sel, 'touch-action'), 'pan-y', sel));
});

// ── My presets ─────────────────────────────────────────────────────────────

test('My presets lists the preset on first, marked On, then the rest in the list\'s order; Apply closes it', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  openMine(h);
  assert.ok(h.win().indexOf('A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
    + 'It leaves out how the watch behaves and your own settings, such as your location, API keys, and goals.') !== -1);
  assert.deepEqual(rows(h).map((r) => [r.name, r.on, r.line]),
    [['Daylight', true, 'Pebble Time'], ['Rain focus', false, 'Pebble Time 2 · 2 screens']],
    'a preset of a built-in layout: the watch alone');
  assert.ok(h.win().indexOf('2 of ' + presets.MAX_PRESETS + ' presets') !== -1);
  assert.ok(h.win().indexOf('aria-label="Apply Rain focus"') !== -1 && h.win().indexOf('aria-label="Copy Daylight"') !== -1);
  assert.ok(h.win().indexOf('aria-label="Delete Rain focus"') !== -1 && h.win().indexOf('aria-label="Rename Daylight"') !== -1);
  h.tapAction('presetApply', 0, 'modal');
  assert.equal(h.win().indexOf('esheet-ttl-myPresets'), -1, 'Apply closes the window');
  assert.deepEqual(switcher(h), { name: 'Rain focus', sub: '1 of 2', live: true, said: 'Rain focus, preset 1 of 2' },
    'on the page, and no Your settings: the look it left was a preset');
  openMine(h);
  assert.deepEqual(namesIn(h), ['Rain focus', 'Daylight'], 'the one on now first');
  const more = page(t, { userData: { presets: [{ name: 'Flicks', watch: 'emery', values: { theme: 'light' } },
    { name: 'Classic', watch: 'aplite', values: { layoutPreset: 'custom' } }, { name: 'Anywhere', watch: '', values: { timeFont: 'bitham' } }] } });
  openMine(more);
  assert.deepEqual(rows(more).map((r) => [r.name, r.line, r.apply]),
    [['Flicks', 'Pebble Time 2', true], ['Classic', 'Pebble Classic', true], ['Anywhere', '', true]],
    'none on: the user\'s own alone, Your settings are the switcher\'s; a built-in layout\'s flicks follow other '
    + 'settings, the Classic\'s are its layout\'s');
  assert.equal(more.win().indexOf('Not saved as a preset'), -1);
});

test('a tap on a row\'s pictures applies it too; the window\'s × keeps what was changed in it, and it has no Done', (t) => {
  const h = page(t);
  openMine(h);
  assert.match(h.win(), /<div class="pr-pics" data-action="presetApply" data-action-arg="1" data-pr-pics="pr\d+" aria-hidden="true">/,
    'Daylight\'s pictures apply it (Apply says the same to a screen reader)');
  assert.ok(h.win().indexOf('<button type="button" class="dlg-x" data-dlg-back aria-label="Close">&#215;</button>') !== -1);
  assert.equal(h.win().indexOf('data-dlg-done'), -1, 'no Done');
  assert.equal(h.win().indexOf('data-dlg-close'), -1, 'no × that puts the settings back');
  h.tapAction('presetRename', 1, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  h.backDialog();
  assert.equal(h.win().indexOf('esheet-ttl-myPresets'), -1, '× closes the window');
  openMine(h);
  assert.deepEqual(namesIn(h), ['Rain focus', 'Bright'], 'the rename kept');
});

test('a Delete\'s Undo goes with the window', (t) => {
  const h = page(t);
  openMine(h);
  h.tapAction('presetDelete', 1, 'modal');
  assert.ok(h.win().indexOf('data-action="presetUndo"') !== -1, 'the Undo');
  h.backDialog();
  openMine(h);
  assert.deepEqual(namesIn(h), ['Rain focus']);
  assert.equal(h.win().indexOf('data-action="presetUndo"'), -1, 'no Undo of a Delete from before');
});

test('each window draws each row\'s screens as the editor does, named by their place: the first rows at once, a row a '
  + 'frame after', (t) => {
  const blank = ['&#160;'];
  const list = [TEST_APP_PRESET, CALM, THREE].map(asHeld);
  const mine = page(t, { userData: { presets: list } });
  const discover = page(t, { userData: { presets: [] }, apps: [TEST_APP_PRESET, CALM, THREE] });
  [[mine, openMine], [discover, openDiscover]].forEach(([h, open], w) => {
    open(h);
    assert.deepEqual(rows(h).map((r) => [r.name, r.caps]),
      [['Rain test', ['Default', 'Flick 1']], ['Calm test', ['Default']], ['Three', blank]],
      w + ': the rows after the first two hold a place for theirs');
    h.fill();
    assert.deepEqual(rows(h).map((r) => [r.name, r.caps]),
      [['Rain test', ['Default', 'Flick 1']], ['Calm test', ['Default']], ['Three', ['Default', 'Flick 1', 'Flick 2']]],
      w + ': up to 3 a row');
    h.backDialog();
    open(h);
    assert.equal(h.win().indexOf('&#160;</span>'), -1, w + ': open again, every picture at once');
    assert.equal((h.win().match(/class="pr-pic"/g) || []).length, 6);
  });
  // The Classic draws the screens its watch runs, as the watch over the card does.
  const classic = page(t, { platform: 'aplite', userData: { presets: [] }, apps: [TEST_APP_PRESET] });
  openDiscover(classic);
  classic.fill();
  assert.deepEqual(rows(classic).map((r) => [r.name, r.caps.length]), [['Rain test', 1]]);
});

test('My presets\' first render, on the heaviest list of presets there can be', (t) => {
  // MAX_PRESETS presets of the heavy look (test/helpers/heavy-look.js): three screens of their own and
  // five graphs each, every one a preset of its own.
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const list = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) {
    list.push(look.makePreset(schema, Object.assign({}, stored, { radarNoRainText: 'Dry ' + i,
      theme: i % 2 ? 'dark' : 'light' }), env, 'Heavy ' + i, '3.7.0'));
  }
  assert.ok(presets.fits(list), 'premise: the list keeps them all');
  const h = page(t, { cfg: stored, userData: { presets: list } });
  const ms = (fn) => { const t0 = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t0) / 1e6; };
  const first = ms(() => openMine(h));
  assert.equal(rows(h).length, presets.MAX_PRESETS, 'every preset');
  const rest = ms(() => h.fill());
  assert.equal((h.win().match(/<span class="pr-cap">Flick 2<\/span>/g) || []).length, presets.MAX_PRESETS,
    'three screens a row');
  h.backDialog();
  const again = ms(() => openMine(h));
  h.backDialog();
  const arrow = ms(() => h.tapAction('presetNext'));
  t.diagnostic('the window opens in ' + first.toFixed(1) + ' ms (its first 2 rows drawn), the other '
    + (presets.MAX_PRESETS - 2) + ' rows draw in ' + rest.toFixed(1) + ' ms, a frame apart; it opens again in '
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
 * box's scroll listeners hear). What the page does with the places goes into ops, in its order: a
 * look for them all (find), a read of one's place (read), a write of one's pictures (write).
 * @param {Object} h The harness (presets-page.js page: its #modal lands the pictures).
 * @returns {{scrollTo: function(number): void, ops: string[]}}
 */
function laidOut(h) {
  const VIEW = 600, ROW = 200;
  const ops = [];
  const box = { top: 0, listeners: [],
    getBoundingClientRect: () => ({ top: 0, bottom: VIEW, height: VIEW }),
    addEventListener: (type, fn) => { if (type === 'scroll') { box.listeners.push(fn); } } };
  const own = h.modal.querySelector;
  h.modal.querySelector = (sel) => (sel === '.ssel-list' ? box : own.call(h.modal, sel));
  const ownAll = h.modal.querySelectorAll;
  h.modal.querySelectorAll = (sel) => {
    const els = ownAll.call(h.modal, sel);
    if (sel !== '[data-pr-pics]') { return els; }
    ops.push('find');
    return els.map((el, place) => ({
      getAttribute: (n) => el.getAttribute(n),
      getBoundingClientRect: () => {
        ops.push('read');
        return { top: place * ROW - box.top, bottom: place * ROW - box.top + ROW - 20 };
      },
      set innerHTML(v) {
        ops.push('write');
        el.innerHTML = v;
      }
    }));
  };
  return { scrollTo: (y) => { box.top = y; box.listeners.forEach((fn) => fn()); }, ops: ops };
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
  openMine(h);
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

test('a step of a window\'s drawing finds every row\'s place at once, reads the places it needs before it writes any, '
  + 'and reads none past the first row under the view', (t) => {
  const list = Array.from({ length: presets.MAX_PRESETS }, (_, i) => ({ name: 'P' + i, watch: 'emery',
    values: { layoutPreset: 'custom', viewCount: String(1 + (i % 3)) } }));
  const h = page(t, { userData: { presets: list } });
  const view = laidOut(h);
  openMine(h);
  /** @returns {string[]} What each step did, a step a frame, till the steps stop. */
  const steps = () => {
    const out = [];
    for (let i = 0; i < 2 * presets.MAX_PRESETS; i += 1) {
      view.ops.length = 0;
      t.mock.timers.tick(16);
      if (view.ops.length) { out.push(view.ops.join(' ')); }
    }
    return out;
  };
  // The rows near the view, a row a frame: the place of the row to draw, and at the last, of the one
  // under the view, which ends the steps.
  assert.deepEqual(steps(), ['find read write', 'find read write', 'find read write', 'find read write',
    'find read write', 'find read']);
  // Scrolled down: the rows above the view are read past, a step, up to the first near one.
  view.scrollTo(3000);
  const down = steps();
  assert.equal(down.length, 11, 'ten rows drawn, then the row under the view');
  down.forEach((ops) => assert.match(ops, /^find( read)+( write)?$/, ops));
  // A render that keeps the pictures of the rows near the view puts them in with its markup: their
  // places found at once too.
  view.ops.length = 0;
  h.tapAction('presetRename', 50, 'modal');
  assert.equal(view.ops.filter((op) => op === 'find').length, 1, 'one look, for the render: ' + view.ops.join(' '));
  // Back up: the seventh row's pictures, kept, go in once the place of the row after it is read too.
  h.tapAction('presetCancel', null, 'modal');
  view.scrollTo(0);
  assert.deepEqual(steps(), ['find read read write']);
});

test('what Apply writes of each preset is kept for a full list and every one of Discover presets\': worked out once, '
  + 'whatever the settings', (t) => {
  // The on check asks for every preset's plan at each change of the settings (saved-presets-look.js
  // planParts): a hundred of the list, none on, and the app's presets with Discover presets open.
  const full = Array.from({ length: presets.MAX_PRESETS }, (_, i) => ({ name: 'P' + i, watch: 'emery',
    values: { radarNoRainText: 'Dry ' + i } }));
  const h = page(t, { phone: true, userData: { presets: full } });
  openDiscover(h);
  assert.equal(switcher(h).sub, 'Not saved as a preset', 'premise: none of the list on, each asked');
  const worked = t.mock.method(h.window.SavedPresets, 'settingsValues');
  ['light', 'dark', 'light'].forEach((theme) => {
    h.S.theme = theme;
    h.ctx.render();
  });
  assert.equal(worked.mock.callCount(), 0, 'none worked out again');
});

test('the windows draw a preset from the Apply the on check keeps: worked out once, by the check or the window', (t) => {
  // Two screens' Apply would change only settings the page's settle may move: the on check works it
  // out as the page opens (saved-presets-on.js presetIsOn). The others' it rules out at once.
  const two = { name: 'Two screens', watch: 'emery', version: '3.7.0', build: 'dev',
    values: { layoutPreset: 'custom', viewCount: '2' } };
  const h = page(t, { apps: [TEST_APP_PRESET], userData: { presets: SAVED.concat([two]) } });
  const applies = t.mock.method(h.window.SavedPresetsLook, 'applyPlan');
  openMine(h);
  h.fill();
  assert.deepEqual(rows(h).map((r) => [r.name, r.on]), [['Rain focus', false], ['Daylight', false],
    ['Two screens', false]], 'premise: none on');
  assert.equal(applies.mock.callCount(), 2, 'My presets\': the two the check ruled out at once, as it drew their rows; '
    + 'Two screens\' from the check\'s');
  h.backDialog();
  openMine(h);
  h.fill();
  assert.equal(applies.mock.callCount(), 2, 'and kept');
  h.backDialog();
  openDiscover(h);
  h.fill();
  assert.equal(applies.mock.callCount(), 3, 'Discover presets\': once, as it drew its row');
  h.backDialog();
  openDiscover(h);
  assert.equal(applies.mock.callCount(), 3, 'and kept');
});

test('Copy hands the preset\'s text to the clipboard and shows it in a box to select', (t) => {
  const h = page(t);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  openMine(h);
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

test('Copy packs the preset\'s text at the tap: its box shows that text at every render, a renamed preset\'s anew', (t) => {
  const h = page(t);
  openMine(h);
  const texts = t.mock.method(h.window.SavedPresets, 'toText');
  const shown = () => /<textarea class="pr-box" readonly[^>]*>([^<]*)<\/textarea>/.exec(h.win())[1];
  h.tapAction('presetCopy', 1, 'modal');
  ['light', 'dark'].forEach((theme) => {
    h.S.theme = theme;
    h.ctx.render();
  });
  assert.equal(texts.mock.callCount(), 1, 'once, at the tap');
  assert.equal(unescHtml(shown()), presets.toText(SAVED[1]));
  h.tapAction('presetRename', 1, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  assert.equal(unescHtml(shown()), presets.toText(Object.assign({}, SAVED[1], { name: 'Bright' })), 'renamed: its own text');
  assert.equal(texts.mock.callCount(), 2);
});

test('Copy without the clipboard API copies from inside the open window, which showModal() leaves the only part '
  + 'that can be selected', (t) => {
  // The page's own copyText (engine.js): this harness has no navigator.clipboard, as a webview that
  // refuses it, so the text goes through a hidden textarea and execCommand('copy'). The owner, 13 Dec:
  // "the copy button doesn't copy anymore" once Copy moved into My presets' window, because the
  // textarea sat on the body, which a modal <dialog> makes inert.
  const h = page(t);
  const body = h.window.document.body;
  const copies = [];
  let last = null;
  h.modal.appendChild = (c) => { c.parentNode = h.modal; last = c; return c; };
  h.modal.removeChild = (c) => { c.parentNode = null; return c; };
  const onBody = body.appendChild;
  body.appendChild = (c) => { last = c; return onBody(c); };
  h.window.document.execCommand = (cmd) => {
    copies.push({ cmd, text: last.value, in: last.parentNode === h.modal ? 'window' : last.parentNode === body ? 'body' : '' });
    return true;
  };
  openMine(h);
  h.modal.open = true;   // the native <dialog> after showModal()
  h.tapAction('presetCopy', 1, 'modal');
  assert.deepEqual(copies, [{ cmd: 'copy', text: presets.toText(SAVED[1]), in: 'window' }]);
  assert.equal(last.parentNode, null, 'the textarea is gone again');
  // With no window open (the setup's copy buttons), it copies from the body as before.
  h.modal.open = false;
  h.window.PConf.copyText('a link');
  assert.deepEqual(copies[1], { cmd: 'copy', text: 'a link', in: 'body' });
});

test('Delete takes a preset off the list, with an Undo where its row was', async (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  openMine(h);
  assert.deepEqual(namesIn(h), ['Daylight', 'Rain focus']);
  h.tapAction('presetDelete', 1, 'modal');
  assert.deepEqual(namesIn(h), ['Rain focus'], 'Daylight was on: the look is no preset now');
  assert.ok(h.win().indexOf('Daylight deleted.') < h.win().indexOf('role="listitem"'), 'its Undo in its row\'s place');
  assert.equal(switcher(h).name, 'Your settings');
  assert.equal(presetsCard(h).count, '1', 'the Presets card counts one');
  h.tapAction('presetUndo', null, 'modal');
  assert.deepEqual(namesIn(h), ['Daylight', 'Rain focus']);
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf('Rain focus deleted.') > h.win().indexOf('>Daylight<'), 'under the row above it');
  const blob = await h.save();
  assert.deepEqual(savedList(blob).map((p) => p.name), ['Daylight']);
});

test('Undo puts the deleted preset back alone, at its place in the list as it is now: what was done since stays', async (t) => {
  const h = page(t);
  openMine(h);
  assert.deepEqual(namesIn(h), ['Rain focus', 'Daylight'], 'premise: none on, the list\'s order');
  const opened = JSON.stringify(h.stored());
  h.tapAction('presetDelete', 0, 'modal');
  h.tapAction('presetUndo', null, 'modal');
  assert.equal(JSON.stringify(h.stored()), opened, 'nothing done since: the list as the page opened on it, no change to save');
  h.tapAction('presetDelete', 0, 'modal');
  h.tapAction('presetRename', 0, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  h.tapAction('presetSave', 'window');
  h.tapAction('presetNameOk', null, 'modal');
  assert.deepEqual(namesIn(h), ['Preset 2', 'Bright'], 'premise: a rename and New preset while the Undo shows');
  h.tapAction('presetUndo', null, 'modal');
  assert.deepEqual(savedList(await h.save()).map((p) => p.name), ['Rain focus', 'Bright', 'Preset 2']);
});

test('Undo puts no preset back where the list has no room for it now: a list full again keeps what filled it', async (t) => {
  const full = Array.from({ length: presets.MAX_PRESETS }, (_, i) => ({ name: 'P' + i, watch: 'emery',
    values: { radarNoRainText: 'Dry ' + i } }));
  const h = page(t, { userData: { presets: full } });
  openMine(h);
  h.tapAction('presetDelete', 3, 'modal');
  h.tapAction('presetImport', null, 'modal');
  type(h, 'text', presets.toText({ name: 'Mine', watch: 'emery', version: '3.6.0', values: { theme: 'light' } }));
  h.tapAction('presetImportAdd', null, 'modal');
  h.tapAction('presetUndo', null, 'modal');
  const names = savedList(await h.save()).map((p) => p.name);
  assert.deepEqual([names.length, names.indexOf('P3'), names[presets.MAX_PRESETS - 1]], [presets.MAX_PRESETS, -1, 'Mine'],
    'full again: P3 stays deleted');
});

test('Import adds a pasted preset, and says why it can\'t where it can\'t', async (t) => {
  const h = page(t);
  openMine(h);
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
  openMine(h);
  h.tapAction('presetImport', null, 'modal');
  type(h, 'text', 'WarnWeather preset, format 1\n{"format": 1, "values": {}}');
  assert.throws(() => h.tapAction('presetImportAdd', null, 'modal'), /no words for the error bogus/);
});

// ── Discover presets ───────────────────────────────────────────────────────

test('Discover presets shows the app\'s presets under From WarnWeather, each with Apply and Add to My presets, and no '
  + 'pencil or ×', (t) => {
  const h = page(t, { userData: { presets: [] }, apps: [TEST_APP_PRESET, CALM] });
  openDiscover(h);
  const html = h.win();
  assert.ok(html.indexOf('id="esheet-ttl-discoverPresets">Discover presets</span>') !== -1, 'its title');
  assert.ok(html.indexOf('A preset saves how the watch looks: ') !== -1, 'what a preset holds, as in My presets');
  // A section of its own under its heading, as a card's sub-header (.subhdr): others may join it.
  assert.match(html, /<div class="ui-list pr-list"><div class="subhdr" id="pr-sec-app">From WarnWeather<\/div><div role="list" aria-labelledby="pr-sec-app"><div class="ui-row pr-row" role="listitem">/);
  assert.deepEqual(rows(h).map((r) => [r.name, r.on, r.line, r.apply, r.mine]), [
    ['Rain test', false, 'Pebble Time 2 · 2 screens', true, false], ['Calm test', false, 'Pebble Time', true, false]]);
  ['presetRename', 'presetDelete', 'presetCopy', 'presetSave', 'presetImport']
    .forEach((a) => assert.equal(html.indexOf('data-action="' + a + '"'), -1, 'no ' + a));
  assert.match(html, /<div class="pr-acts"><div class="ui-chips"><button type="button" class="ui-chip" data-action="presetTry" data-action-arg="app\/0" aria-label="Apply Rain test">Apply<\/button><button type="button" class="ui-chip" data-action="presetAdd" data-action-arg="app\/0" aria-label="Add Rain test to My presets"><svg class="ui-ic"[^>]*><path d="M12 5v14M5 12h14"\/><\/svg>Add to My presets<\/button><\/div><\/div>/,
    'Apply, and Add to My presets as an Add chip');
  assert.match(html, /<div class="pr-pics" data-action="presetTry" data-action-arg="app\/1" data-pr-pics="pr\d+" aria-hidden="true">/,
    'a tap on the pictures tries it too');
});

test('Discover presets shows each watch the app\'s presets the phone hands it, the creator\'s daily first on the Pebble '
  + 'Time 2, then those made for it; aplite\'s card, with none, has no Discover presets row', (t) => {
  const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
  [['emery', 'Pebble Time 2 · ', ['WarnWeather creator\'s daily']], ['basalt', 'Pebble Time · ', []],
    ['gabbro', '', []]].forEach(([platform, where, first]) => {
    const h = page(t, { platform: platform, phone: true, userData: { presets: [] } });
    assert.ok(presetsCard(h).html.indexOf('data-edit-sheet="discoverPresets"') !== -1, platform + ': the row');
    openDiscover(h);
    assert.deepEqual(namesIn(h), appPresets.forWatch(platform).map((p) => p.name), platform + ': its own, in their order');
    assert.equal(h.win().split('class="subhdr"').length, 2, platform + ': one section, From WarnWeather');
    assert.deepEqual(namesIn(h).slice(0, first.length), first, platform + ': the owner\'s marked first at the top');
    assert.deepEqual(rows(h).slice(first.length, first.length + 4).map((r) => [r.name, r.line]), [['24 hours',
      where + '1 screen'], ['24 hours + Health', where + '2 screens'], ['24 hours + Radar', where + '2 screens'],
    ['24 hours + Health + Radar', where + '3 screens']], platform + ': then those made for it, where each was made, '
      + 'and its screens');
  });
  const aplite = presetsCard(page(t, { platform: 'aplite', phone: true, userData: { presets: [] } }));
  assert.equal(aplite.html.indexOf('data-edit-sheet="discoverPresets"'), -1, 'aplite: no Discover presets');
  assert.ok(aplite.html.indexOf('data-edit-sheet="myPresets"') !== -1 && aplite.add, 'its My presets and New preset');
});

test('the Presets card asks whether Discover presets has any of what the phone handed over: the app\'s presets are held '
  + 'only once the window shows them', (t) => {
  const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
  const held = [];
  const h = page(t, { phone: true, userData: { presets: [] }, beforeBoot: (w) => {
    const own = w.SavedPresetsLook.holdList;
    w.SavedPresetsLook.holdList = (schema, list, env) => {
      held.push(list.length);
      return own(schema, list, env);
    };
  } });
  assert.ok(presetsCard(h).html.indexOf('data-edit-sheet="discoverPresets"') !== -1, 'premise: the row shows');
  assert.deepEqual(held, [0], 'the list alone, empty');
  openDiscover(h);
  assert.deepEqual(held, [0, appPresets.forWatch('emery').length], 'then the app\'s presets, as the window shows them');
});

test('Discover presets says one is in My presets only for a copy saved on the watch it was made for; a watch the page '
  + 'doesn\'t know matches only copies saved on none', async (t) => {
  const appPresets = require('../../../src/pkjs/settings/domain/app-presets.js');
  const store = require('../../../src/pkjs/settings/adapter/saved-presets-store.js');
  // 24 hours as Add to My presets keeps it on each watch: the app's preset with its id and watch.
  const at = (watch) => appPresets.forWatch(watch).findIndex((p) => p.id === 'hours-24');
  const copy = (watch) => appPresets.forWatch(watch)[at(watch)];
  assert.deepEqual([copy('basalt'), copy('emery'), copy('gabbro')].map((p) => [p.id, p.watch, p.name]),
    [['hours-24', 'basalt', '24 hours'], ['hours-24', 'emery', '24 hours'], ['hours-24', '', '24 hours']],
    'premise: the same id on every watch');
  // Its row in Discover presets.
  const first = (platform, stored) => {
    const h = page(t, { platform: platform, phone: true, userData: { presets: stored } });
    openDiscover(h);
    return { h, row: rows(h)[at(platform)] };
  };
  assert.equal(first('basalt', [copy('basalt')]).row.mine, true, 'the Pebble Time\'s copy, on the Pebble Time');
  assert.equal(first('basalt', [copy('')]).row.mine, false, 'one saved on a watch the page doesn\'t know');
  assert.equal(first('gabbro', [copy('')]).row.mine, true, 'a watch the page doesn\'t know: one saved on none');
  assert.equal(first('gabbro', [copy('basalt')]).row.mine, false, 'not one saved on a watch it knows');
  // On the Pebble Time 2, a Pebble Time copy leaves the Pebble Time 2's to add, under a name of its own.
  const { h, row } = first('emery', [copy('basalt')]);
  assert.deepEqual([row.name, row.mine, row.apply], ['24 hours', false, true]);
  h.tapAction('presetAdd', 'app/' + at('emery'), 'modal');
  assert.equal(rows(h)[at('emery')].mine, true, 'added');
  h.backDialog();
  const saved = savedList(await h.save());
  assert.deepEqual(saved.map((p) => [p.id, p.watch, p.name]), [['hours-24', 'basalt', '24 hours'],
    ['hours-24', 'emery', '24 hours 2']], 'Save hands the phone both, each with its id');
  // The phone keeps both ids, and the next visit's Discover presets says the Pebble Time 2's is in My presets.
  const next = presets.unpackList(store.pageData(saved, 'emery').presets);
  assert.deepEqual(next.map((p) => [p.id, p.watch]), [['hours-24', 'basalt'], ['hours-24', 'emery']]);
  assert.equal(first('emery', next).row.mine, true, 'the next visit');
});

test('Add to My presets adds a copy, its name free and its id with it; Discover presets then says it is in My presets',
  async (t) => {
    const mine = { name: 'Rain test', watch: 'emery', values: { theme: 'light' } };
    const h = page(t, { userData: { presets: [mine] }, apps: [TEST_APP_PRESET, CALM] });
    openDiscover(h);
    h.tapAction('presetAdd', 'app/0', 'modal');
    assert.ok(h.win().indexOf('esheet-ttl-discoverPresets') !== -1, 'the window stays open');
    assert.deepEqual(rows(h).map((r) => [r.name, r.mine]), [['Rain test', true], ['Calm test', false]]);
    assert.ok(h.win().indexOf('<button type="button" class="ui-chip on" aria-disabled="true" data-pr-in="app/0">'
      + kit.icon('check') + 'In My presets</button>') !== -1, 'a ticked chip that does nothing (ui.js chip)');
    assert.equal(presetsCard(h).count, '2', 'the Presets card counts it');
    h.tapAction('presetAdd', 'app/0', 'modal');
    assert.equal(presetsCard(h).count, '2', 'a second tap adds nothing');
    h.backDialog();
    openMine(h);
    assert.deepEqual(namesIn(h), ['Rain test', 'Rain test 2'], 'a name no other preset has');
    // Renamed in My presets, it is still the app's: by its id, on the watch it was made for.
    h.tapAction('presetRename', 1, 'modal');
    type(h, 'name', 'My rain');
    h.tapAction('presetNameOk', null, 'modal');
    h.backDialog();
    openDiscover(h);
    assert.equal(rows(h)[0].mine, true, 'renamed, still in My presets');
    h.backDialog();
    const blob = await h.save();
    assert.deepEqual(savedList(blob).map((p) => [p.id, p.name]), [['', 'Rain test'], ['test-rain', 'My rain']],
      'Save hands the phone the copy with the app\'s id');
    assert.equal(savedList(blob)[1].values.viewLower0, 'radar', 'whole');
  });

test('a copy deleted from My presets can be added again, and its Undo takes Discover presets\' word back', (t) => {
  const h = page(t, { userData: { presets: [] }, apps: [TEST_APP_PRESET] });
  openDiscover(h);
  h.tapAction('presetAdd', 'app/0', 'modal');
  h.backDialog();
  openMine(h);
  h.tapAction('presetDelete', 0, 'modal');
  h.backDialog();
  openDiscover(h);
  assert.deepEqual(rows(h).map((r) => r.mine), [false], 'Add to My presets again');
  h.tapAction('presetAdd', 'app/0', 'modal');
  assert.deepEqual(rows(h).map((r) => r.mine), [true]);
});

test('Add to My presets says in its row why it can\'t: the list full, or no room for the preset', (t) => {
  const full = Array.from({ length: presets.MAX_PRESETS }, (_, i) => ({ name: 'P' + i, watch: 'emery', values: {} }));
  const most = page(t, { userData: { presets: full }, apps: [TEST_APP_PRESET, CALM] });
  openDiscover(most);
  most.tapAction('presetAdd', 'app/1', 'modal');
  const second = most.win().split('role="listitem"')[2];
  assert.ok(second.indexOf('<div class="pr-err" role="alert">You have 100 presets, the most there can be. To add another, '
    + 'delete one first.</div></div>') !== -1, 'under the row it is about');
  assert.equal(most.win().split('role="listitem"')[1].indexOf('pr-err'), -1, 'not under the others');
  assert.equal(presetsCard(most).count, String(presets.MAX_PRESETS), 'nothing added');
  most.tapAction('presetTry', 'app/0', 'modal');
  openDiscover(most);
  assert.equal(most.win().indexOf('pr-err'), -1, 'gone with the next tap');
  // Room for less than the preset: the list fills ROOM but for SPARE and half of what a copy costs
  // beside it (saved-presets.js packedSize).
  const app = asHeld(TEST_APP_PRESET);
  const probe = listLeaving(presets.SPARE);
  const cost = presets.packedSize(probe.concat([app])) - presets.packedSize(probe);
  const big = listLeaving(presets.SPARE + Math.floor(cost / 2));
  assert.ok(presets.fits(big), 'premise: it fits');
  assert.ok(!presets.fits(big.concat([app])), 'premise: the copy costs ' + cost + ' characters, more than the room');
  const h = page(t, { userData: { presets: big }, apps: [TEST_APP_PRESET] });
  openDiscover(h);
  h.tapAction('presetAdd', 'app/0', 'modal');
  assert.match(h.win(), /There(&#39;|')s no room for this preset\. To make room, delete a preset first\./);
  assert.deepEqual(rows(h).map((r) => r.mine), [false]);
});
