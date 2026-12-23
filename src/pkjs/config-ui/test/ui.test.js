// src/pkjs/config-ui/test/ui.test.js — the page's shared parts (lib/ui.js): one builder per
// piece more than one place draws, and the engine drawing its own rows, cards and dialogs with
// them (its nav rows' red arrow, its folding cards' chevron, its dialogs' header and a Delete
// item under its card). test/repo/config-ui-parts.test.js holds the app's pages to them.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
const ui = require('../lib/ui.js');
const E = require('../lib/engine.js');

test('attrs: each value escaped, true a bare attribute, null, undefined and false left out', () => {
  assert.equal(ui.attrs({ 'data-action': 'go', 'data-action-arg': 'a"<b>', on: true, off: false, none: null, gone: undefined }),
    ' data-action="go" data-action-arg="a&quot;&lt;b&gt;" on');
  assert.equal(ui.attrs({ 'data-j': 0 }), ' data-j="0"', 'a zero is a value');
  assert.equal(ui.attrs(null), '');
});

test('the icons: a line drawing in the text colour, hidden from assistive tech; an unknown name draws nothing', () => {
  ['plus', 'pen', 'check', 'x', 'grip', 'swap', 'prev', 'next'].forEach((name) => {
    assert.match(ui.icon(name), /^<svg class="ui-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M[^"]+"\/><\/svg>$/,
      name);
  });
  assert.equal(ui.icon('nope'), '');
});

test('the red arrow of what opens a screen, and the red ▸/▾ of what folds open in place', () => {
  assert.equal(ui.navArrow(), '<span class="chev nav" aria-hidden="true">&#8250;</span>');
  assert.equal(ui.foldChev(false), '<span class="chev fold" aria-hidden="true">&#9656;</span>', 'folded: ▸');
  assert.equal(ui.foldChev(true), '<span class="chev fold" aria-hidden="true">&#9662;</span>', 'open: ▾');
});

test('Delete, the Undo after it, a list\'s New row, a chip, the pencil, the name field, a note: escaped', () => {
  assert.equal(ui.deleteButton('Delete <b>', { 'data-se': 'delscreen' }),
    '<button type="button" class="ui-del" data-se="delscreen">Delete &lt;b&gt;</button>');
  assert.equal(ui.undoToast('A & B deleted.', { 'data-action': 'undo' }),
    '<div class="ui-toast" role="status"><span>A &amp; B deleted.</span><button type="button" class="ui-undo" data-action="undo">'
    + 'Undo</button></div>');
  assert.equal(ui.newRow('New bar', '4 of 6 bars', { 'data-action': 'newBar' }),
    '<button type="button" class="ui-row ui-new" data-action="newBar">' + ui.icon('plus')
    + '<span class="ui-n">New bar</span><span class="ui-d">4 of 6 bars</span></button>');
  assert.equal(ui.newRow('Add screen', '', { 'data-action': 'addScreen' }).indexOf('ui-d'), -1, 'no count, no line');
  assert.equal(ui.chip('Radar <bar>', { 'data-se': 'add', 'data-k': 'radarbar' }, { icon: 'plus' }),
    '<button type="button" class="ui-chip" data-se="add" data-k="radarbar">' + ui.icon('plus') + 'Radar &lt;bar&gt;</button>');
  assert.equal(ui.chip('Default', { 'aria-pressed': 'true' }, { icon: 'check', on: true }),
    '<button type="button" class="ui-chip on" aria-pressed="true">' + ui.icon('check') + 'Default</button>');
  assert.equal(ui.penButton('Mine "x"', { 'data-action': 'rename' }),
    '<button type="button" class="ui-pen" data-action="rename" aria-label="Rename Mine &quot;x&quot;">' + ui.icon('pen') + '</button>');
  assert.equal(ui.renameField({ at: { 'data-in': true }, okAt: { 'data-ok': true }, label: 'Bar name', maxlength: 24,
    placeholder: 'Bar <4>', value: 'A "b"' }),
  '<input type="text" class="ui-rn-in" data-in maxlength="24" autocomplete="off" aria-label="Bar name" placeholder="Bar &lt;4&gt;"'
    + ' value="A &quot;b&quot;"><button type="button" class="dlg-done" data-ok>OK</button>');
  assert.match(ui.renameField({ at: {}, okAt: {}, label: 'x', value: '' }), / maxlength="40" /, 'the engine\'s cap by default');
  assert.equal(ui.note('Too <tall>'), '<div class="ui-note" role="status">Too &lt;tall&gt;</div>');
});

test('a list row that opens something and its ×: escaped, the line and the × left out when absent', () => {
  const at = { 'data-select': 'pick', 'aria-haspopup': 'listbox' };
  assert.equal(ui.listRow({ name: 'Feels <like>', line: 'A & B', at, x: { 'data-action': 'drop', 'aria-label': 'Drop "it"' } }),
    '<div class="ui-row ui-item" role="listitem"><button type="button" class="ui-open" data-select="pick" aria-haspopup="listbox">'
    + '<span class="ui-txt"><span class="ui-n">Feels &lt;like&gt;</span><span class="ui-d">A &amp; B</span></span>' + ui.navArrow()
    + '</button><button type="button" class="ui-x" data-action="drop" aria-label="Drop &quot;it&quot;">' + ui.icon('x')
    + '</button></div>');
  const bare = ui.listRow({ name: 'Wind', line: '', at, x: null });
  assert.equal(bare.indexOf('ui-d'), -1, 'no line');
  assert.equal(bare.indexOf('ui-x'), -1, 'no ×: a row that cannot go');
  assert.ok(bare.endsWith(ui.navArrow() + '</button></div>'), 'the red arrow ends it');
});

test('the header of a full-screen view: the way out, the kicker over the title and its pencil, Done; renamed, the field with OK', () => {
  const o = { titleId: 't1', title: 'Bar <4>', kicker: 'Your status bars', way: { glyph: '&#8249;', label: 'Back',
    at: { 'data-dlg-back': true } }, pen: { 'data-dlg-rename': true }, done: { 'data-dlg-done': true }, rename: null };
  assert.equal(ui.header(o), '<div class="dlg-hdr"><button type="button" class="dlg-x" data-dlg-back aria-label="Back">&#8249;</button>'
    + '<div class="dlg-ttlwrap"><span class="dlg-kick">Your status bars</span><span class="dlg-ttlline"><span class="ssel-modal-ttl dlg-ttl" '
    + 'id="t1">Bar &lt;4&gt;</span>' + ui.penButton('Bar <4>', { 'data-dlg-rename': true }) + '</span></div>'
    + '<button type="button" class="dlg-done" data-dlg-done>Done</button></div>');
  const bare = ui.header(Object.assign({}, o, { pen: null, done: null, kicker: '' }));
  assert.equal(bare.indexOf('ui-pen'), -1, 'no pencil');
  assert.equal(bare.indexOf('Done'), -1, 'no Done: a view that only picks');
  assert.equal(bare.indexOf('dlg-kick'), -1, 'no kicker');
  assert.ok(ui.header(Object.assign({}, o, { titleHtml: 'Bar <b>4</b>' })).indexOf('id="t1">Bar <b>4</b></span>') !== -1,
    'titleHtml is markup (the engine glues its \'?\' on)');
  const field = { at: { 'data-dlg-rename-in': true }, okAt: { 'data-dlg-rename-ok': true }, label: 'Status bar name', maxlength: 24,
    placeholder: 'Status bar 4', value: 'Bar <4>' };
  const renaming = ui.header(Object.assign({}, o, { rename: field }));
  assert.equal(renaming, '<div class="dlg-hdr renaming"><button type="button" class="dlg-x" data-dlg-back aria-label="Back">&#8249;'
    + '</button><span class="ssel-modal-ttl sr-only" id="t1">Bar &lt;4&gt;</span>' + ui.renameField(field) + '</div>');
});

test('a popup\'s header: its title escaped, then the × that closes it, named for assistive tech', () => {
  assert.equal(ui.popupHeader('News & <more>', 'newsTitle', { 'data-news-close': '1' }),
    '<div class="ui-pop-hdr"><h2 id="newsTitle">News &amp; &lt;more&gt;</h2><button type="button" class="ui-pop-x" data-news-close="1"'
    + ' aria-label="Close">&#10005;</button></div>');
});

test('flash keeps a message for a while, then repaints without it; a new one replaces it; unflash takes it early', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const box = { v: null, t: null };
  let paints = 0;
  ui.flash(box, 'one', 3000, () => { paints += 1; });
  assert.equal(box.v, 'one');
  t.mock.timers.tick(2000);
  ui.flash(box, 'two', 3000, () => { paints += 1; });
  t.mock.timers.tick(2000);
  assert.equal(box.v, 'two', 'the first one\'s timer gone with it');
  assert.equal(paints, 0);
  t.mock.timers.tick(1000);
  assert.equal(box.v, null);
  assert.equal(box.t, null);
  assert.equal(paints, 1, 'one repaint as it goes');
  ui.flash(box, 'three', 3000, () => { paints += 1; });
  ui.unflash(box);
  t.mock.timers.tick(5000);
  assert.equal(box.v, null);
  assert.equal(paints, 1, 'taken early: no repaint left');
});

test('swipeStep: a touch 40 px across at least, and half again as far across as up or down, steps on (left) or back '
  + '(right); a shorter one, a scroll or none is no swipe', () => {
  const from = { x: 100, y: 200 };
  const to = (dx, dy) => ({ clientX: 100 + dx, clientY: 200 + dy });
  assert.equal(ui.swipeStep(from, to(-40, 0)), 1, 'to the left: on to the next');
  assert.equal(ui.swipeStep(from, to(60, -40)), -1, 'to the right, as far again across as up: back');
  assert.equal(ui.swipeStep(from, to(-39, 0)), 0, 'shorter: a tap');
  assert.equal(ui.swipeStep(from, to(60, 41)), 0, 'more up or down than half again across: a scroll');
  assert.equal(ui.swipeStep(null, to(-80, 0)), 0, 'no touch that may be one');
  assert.equal(ui.swipeStep(from, undefined), 0, 'no lift');
});

test('layer: the open dialog, else the body; announce speaks from it once the page is drawn, a moment after its region '
  + 'is put there', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const node = (tag) => {
    const n = { tagName: tag, id: '', className: '', children: [], parentNode: null, textContent: '', attrs: {},
      setAttribute(k, v) { n.attrs[k] = v; },
      appendChild(c) {
        if (c.parentNode) { c.parentNode.children = c.parentNode.children.filter((x) => x !== c); }
        c.parentNode = n;
        n.children.push(c);
        return c;
      } };
    return n;
  };
  const body = node('BODY'), modal = node('DIALOG');
  let live = null;
  global.document = { body, getElementById: (id) => (id === 'modal' ? modal : id === 'ui-live' ? live : null),
    createElement: (tag) => (live = node(tag.toUpperCase())) };
  t.after(() => { delete global.document; });
  assert.equal(ui.layer(), body, 'no dialog open: the body');
  modal.open = true;
  assert.equal(ui.layer(), modal, 'the open dialog: showModal() leaves the rest inert');
  modal.open = false;
  ui.announce('One');
  ui.announce('Two');
  assert.equal(live, null, 'nothing while the page is drawn');
  t.mock.timers.tick(0);
  assert.deepEqual([live.parentNode, live.id, live.className, live.attrs.role, live.attrs['aria-live'], live.textContent],
    [body, 'ui-live', 'sr-only', 'status', 'polite', ''], 'the region, put in the body');
  t.mock.timers.tick(ui.LIVE_GAP);
  assert.equal(live.textContent, 'Two', 'then the last words asked for');
  ui.announce('Three');
  t.mock.timers.tick(0);
  assert.equal(live.textContent, 'Three', 'a region in place speaks at once');
  modal.open = true;
  ui.announce('Four');
  t.mock.timers.tick(0);
  assert.deepEqual([live.parentNode, live.textContent, body.children.length], [modal, '', 0], 'moved into the dialog');
  t.mock.timers.tick(ui.LIVE_GAP);
  assert.equal(live.textContent, 'Four');
  delete global.document;
  assert.doesNotThrow(() => ui.announce('Five'), 'without a document: nothing');
  assert.equal(ui.layer(), null);
});

test('style puts a page module\'s styles in the head once, under its id; without a document or its head, nothing', (t) => {
  const added = [];
  t.after(() => { delete global.document; });
  global.document = {
    head: { appendChild: (el) => { added.push(el); } },
    getElementById: (id) => added.find((el) => el.id === id) || null,
    createElement: (tag) => ({ tag })
  };
  assert.equal(ui.style('a-style', '.a{color:red}'), true);
  assert.equal(ui.style('a-style', '.a{color:blue}'), true, 'on the page already');
  assert.equal(ui.style('b-style', '.b{margin:0}'), true);
  assert.deepEqual(added, [
    { tag: 'style', id: 'a-style', textContent: '.a{color:red}' },
    { tag: 'style', id: 'b-style', textContent: '.b{margin:0}' }
  ], 'each once, the first rules kept');
  delete global.document.head;
  assert.equal(ui.style('c-style', '.c{}'), false, 'no head to put them in');
  delete global.document;
  assert.equal(ui.style('c-style', '.c{}'), false, 'Node draws the markup only');
  assert.equal(added.length, 2);
});

// --- the engine draws its own with them ----------------------------------------------

test('the engine: a nav row ends on the red arrow, a folding card\'s header on the ▸/▾', () => {
  const SCH = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { id: 'nav', title: 'Nav', items: [{ type: 'button', action: 'go', label: 'Go' }] },
    { id: 'fold', title: 'Fold', collapsible: true, items: [{ type: 'toggle', messageKey: 'f', defaultValue: false }] }
  ] }] };
  const S = E.hydrate(SCH, {});
  const cx = (collapsed) => ({ S, ENV: {}, USERDATA: {}, collapsed, evalCtx: Object.assign({}, S, { env: {} }) });
  let html = E.renderBody(SCH, 't', cx({ fold: true }));
  assert.ok(html.indexOf('<div class="rgt">' + ui.navArrow() + '</div></div>') !== -1, 'the nav row\'s red arrow');
  assert.ok(html.indexOf('aria-expanded="false">') !== -1 && html.indexOf(ui.foldChev(false) + '</button>') !== -1, 'folded: ▸');
  html = E.renderBody(SCH, 't', cx({}));
  assert.ok(html.indexOf('aria-expanded="true">') !== -1 && html.indexOf(ui.foldChev(true) + '</button>') !== -1, 'open: ▾');
});

test('the engine: a Delete item (style \'delete\') is drawn under its card, outside it, by its label or labelFrom', () => {
  E.hintResolvers.register('probeDeleteLabel', (S) => 'Delete ' + (S.probeName || 'it'));
  E.whenResolvers.register('probeDeletable', (S) => S.probeName !== 'first');
  const SCH = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { id: 'main', title: 'Main', items: [
      { type: 'hidden', messageKey: 'probeName', defaultValue: 'Long' },
      { type: 'toggle', messageKey: 'flag', label: 'Flag', defaultValue: false },
      { type: 'button', style: 'delete', action: 'deleteIt', actionArg: 2, label: 'Delete',
        labelFrom: { resolver: 'probeDeleteLabel' }, showWhen: { when: 'probeDeletable' } }
    ] },
    { sheetOnly: true, sheetId: 'dlg', title: 'Dialog', items: [
      { type: 'subheader', text: 'Slots' },
      { type: 'toggle', messageKey: 'flag2', label: 'Flag 2', defaultValue: false },
      { type: 'button', style: 'delete', action: 'deleteBar', actionArg: 'bar4', label: 'Delete bar' }
    ] }
  ] }] };
  const cx = (S, extra) => Object.assign({ S, ENV: {}, USERDATA: {}, collapsed: {}, evalCtx: Object.assign({}, S, { env: {} }) },
    extra || {});
  let S = E.hydrate(SCH, {});
  let html = E.renderBody(SCH, 't', cx(S));
  const del = '<button type="button" class="ui-del" data-action="deleteIt" data-action-arg="2">Delete Long</button>';
  assert.ok(html.indexOf('</div></div>' + del) !== -1, 'under the card, outside it: ' + html);
  assert.equal(html.split('class="ui-del"').length - 1, 1, 'once');
  assert.equal(html.indexOf('row nav'), -1, 'not a nav row');
  S = E.hydrate(SCH, { probeName: 'first' });
  assert.equal(E.renderBody(SCH, 't', cx(S)).indexOf('ui-del'), -1, 'its showWhen hides it');
  // A dialog: under its last card, as the screen editor's Delete screen.
  const dlg = E.renderEditModal(SCH, cx(E.hydrate(SCH, {}), { openEdit: 'dlg' }));
  assert.ok(dlg.endsWith('</div></div><button type="button" class="ui-del" data-action="deleteBar" data-action-arg="bar4">Delete bar'
    + '</button></div>'), dlg);
});
