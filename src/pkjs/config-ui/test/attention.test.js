// src/pkjs/config-ui/test/attention.test.js — the engine hooks a "something is missing
// here" row is built from:
//   - a badge relabels the row's Edit button and never restyles it (the one .thr-btn look);
//   - a staticText's `textFrom` derives its note from the live settings; '' renders nothing
//     at all, and the row above then keeps its divider;
//   - an item's `attentionFrom` (PConf.attentionResolvers) puts a dot on its tab's label
//     and is what the Save button's confirm dialog (renderConfirmModal) is made from.
// The Save flow itself (dialog, "Save anyway", the fix opening its sheet, no <dialog>
// saving at once) is driven through the real page in test/page/weather/config-key-status.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
// Shared dual-use modules must populate global.PConf before engine.js reads them.
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
const E = require('../lib/engine.js');

/**
 * A render context around a settings object, mirroring boot()'s cx.
 * @param {Object} S Settings state.
 * @param {Object} [env] Platform env.
 * @returns {Object} Render context.
 */
function cxFor(S, env) {
  const ENV = env || {};
  return {
    S: S, ENV: ENV, USERDATA: {}, openColor: null, openSelect: null, openDate: null, openEdit: null,
    selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env: ENV })
  };
}

E.hintResolvers.register('demoNote', (S, env, args) => (S.key ? '' : (S.useStatic ? null : args.text)));
E.attentionResolvers.register('demoAttention', (S, env, args) => (S[args.messageKey] === 'bad'
  ? { note: 'Needs a fix', title: 'Fix <it>', body: 'Because & so.', actionLabel: 'Fix it', sheet: args.sheet }
  : null));

const SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [
  { id: 'a', label: 'Alpha', sections: [{ id: 'card', title: 'Card', items: [
    { type: 'select', messageKey: 'pick', label: 'Pick', defaultValue: 'ok', options: [['Ok', 'ok'], ['Bad', 'bad']],
      attentionFrom: { resolver: 'demoAttention', args: { sheet: 'fixSheet' } } },
    { type: 'staticText', style: 'info', joinPrevious: true, text: 'STATIC',
      textFrom: { resolver: 'demoNote', args: { text: 'Derived & live' } } },
    { type: 'toggle', messageKey: 'after', label: 'After', defaultValue: false }
  ] }, { sheetOnly: true, sheetId: 'fixSheet', title: 'Fix', items: [
    { type: 'text', messageKey: 'key', label: 'Key', defaultValue: '' }
  ] }] },
  { id: 'b', label: 'Beta', sections: [{ id: 'other', title: 'Other', showWhen: { key: 'hideB', eq: false }, items: [
    { type: 'select', messageKey: 'pickB', label: 'Pick B', defaultValue: 'ok', options: [['Ok', 'ok'], ['Bad', 'bad']],
      attentionFrom: { resolver: 'demoAttention' } }
  ] }, { sheetOnly: true, sheetId: 'bSheet', title: 'B', items: [
    { type: 'select', messageKey: 'pickC', label: 'Pick C', defaultValue: 'ok', showWhen: { key: 'showC', eq: true },
      options: [['Ok', 'ok'], ['Bad', 'bad']], attentionFrom: { resolver: 'demoAttention' } }
  ] }] }
] };

test('a badge relabels the Edit button, which keeps the one plain look', () => {
  const item = { type: 'select', messageKey: 'pick', label: 'Pick', options: [['Ok', 'ok']] };
  const add = E.renderRow(item, { value: 'ok', editSheet: 's', editBadge: { label: 'Add key', dots: [] } });
  assert.match(add, /<button type="button" class="thr-btn" data-edit-sheet="s"[^>]*><span>Add key<\/span><\/button>/);
  const plain = E.renderRow(item, { value: 'ok', editSheet: 's', editBadge: { label: 'Edit', dots: [] } });
  assert.match(plain, /<button type="button" class="thr-btn" data-edit-sheet="s"/);
  // A badge field the engine does not know (the retired `tone`) changes nothing.
  const odd = E.renderRow(item, { value: 'ok', editSheet: 's', editBadge: { tone: 'warn', dots: [] } });
  assert.match(odd, /class="thr-btn" data-edit-sheet/);
});

test('a badge that waits puts a spinner in the Edit button\'s place, which can\'t be pressed', () => {
  const item = { type: 'select', messageKey: 'pick', label: 'Pick', options: [['Ok', 'ok']] };
  const row = E.renderRow(item, { value: 'ok', editSheet: 's', editBadge: { waits: 'Edit, loading <it>' } });
  assert.ok(row.indexOf('<button type="button" class="thr-btn wait" disabled aria-busy="true" '
    + 'aria-label="Edit, loading &lt;it&gt;"><span class="spin" aria-hidden="true"></span></button>') !== -1, row);
  assert.equal(row.indexOf('data-edit-sheet'), -1, 'nothing to open while it waits');
});

test('textFrom: the derived note, the static text on null, nothing at all on \'\'', () => {
  const live = E.renderBody(SCHEMA, 'a', cxFor({ pick: 'ok', key: '', after: false }));
  assert.match(live, /<div class="static join info"><div class="info-box">Derived & live<\/div><\/div>/,
    'the resolver\'s HTML, printed as is like any staticText\'s text');
  assert.match(live, /<div class="row nb">[\s\S]*?data-select="pick"/, 'the row above joins the note');

  const fallback = E.renderBody(SCHEMA, 'a', cxFor({ pick: 'ok', key: '', useStatic: true }));
  assert.match(fallback, /<div class="info-box">STATIC<\/div>/);

  const gone = E.renderBody(SCHEMA, 'a', cxFor({ pick: 'ok', key: 'k' }));
  assert.doesNotMatch(gone, /info-box|STATIC/, 'an empty derived note renders nothing');
  assert.match(gone, /<div class="row">[\s\S]*?data-select="pick"/, 'and the row above keeps its divider');

  assert.equal(E.resolveStaticText({ text: 'T' }, {}, {}), 'T', 'no textFrom: the text');
  assert.equal(E.resolveStaticText({ text: 'T', textFrom: { resolver: 'nope' } }, {}, {}), 'T',
    'an unregistered resolver falls back to the text');
  assert.equal(E.resolveStaticText({ textFrom: { resolver: 'nope' } }, {}, {}), '');
});

test('textFrom: one render asks a note\'s resolver once, wherever the note shows', () => {
  let asked = 0;
  E.hintResolvers.register('countedNote', () => { asked += 1; return 'Counted'; });
  const note = () => ({ type: 'staticText', joinPrevious: true, textFrom: { resolver: 'countedNote' } });
  const schema = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 'a', label: 'A', sections: [{ id: 'card', title: 'Card', items: [
    { type: 'toggle', messageKey: 'one', label: 'One', defaultValue: false }, note(),
    { type: 'toggle', messageKey: 'two', label: 'Two', defaultValue: false }, note()] }] }] };
  const html = E.renderBody(schema, 'a', Object.assign(cxFor({}), { texts: {} }));
  assert.equal(html.split('Counted').length - 1, 2, 'both copies drawn');
  assert.equal(asked, 1, 'the look-ahead and both rows share the one answer');
  E.renderBody(schema, 'a', Object.assign(cxFor({}), { texts: {} }));
  assert.equal(asked, 2, 'the next render asks again');
  E.renderBody(schema, 'a', cxFor({}));
  assert.equal(asked, 6, 'a context without its own answers asks for each look-ahead and each row');
});

test('attentionFrom: a dot on the tab holding the row, its note in the tab\'s aria-label', () => {
  const fine = E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'ok', pickB: 'ok', hideB: false }));
  assert.doesNotMatch(fine, /tab-dot|aria-label/);
  const bar = E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'bad', pickB: 'ok', hideB: false }));
  // A tab without an icon carries the dot after its label (.solo); one with an icon on it.
  assert.equal(bar, '<button class="tab on" data-tab="a" type="button" aria-current="page"'
    + ' aria-label="Alpha (Needs a fix)"><span class="tab-lbl">Alpha'
    + '<span class="tab-dot solo" aria-hidden="true"></span></span></button>'
    + '<button class="tab" data-tab="b" type="button"><span class="tab-lbl">Beta</span></button>');
  assert.match(E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'ok', pickB: 'bad', hideB: false })),
    /data-tab="b" type="button" aria-label="Beta \(Needs a fix\)"><span class="tab-lbl">Beta<span class="tab-dot solo"/,
    'another tab\'s row dots that tab');
  assert.doesNotMatch(E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'ok', pickB: 'bad', hideB: true })), /tab-dot/,
    'a row in a hidden section asks for nothing');
  assert.match(E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'ok', pickC: 'bad', showC: true })), /data-tab="b"[^>]*><span class="tab-lbl">Beta<span class="tab-dot solo"/,
    'a row in a sheet counts for the tab the sheet belongs to');
  assert.doesNotMatch(E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'ok', pickC: 'bad', showC: false })), /tab-dot/,
    'a hidden row asks for nothing');
  assert.doesNotMatch(E.renderTabBar(SCHEMA, 'a'), /tab-dot/, 'no render context, no dots');
});

test('findAttention: the first row in schema order, or the first on one tab', () => {
  const cx = cxFor({ pick: 'bad', pickB: 'bad', hideB: false });
  const first = E.findAttention(SCHEMA, cx);
  assert.equal(first.tab, 'a');
  assert.equal(first.item.messageKey, 'pick');
  assert.deepEqual(first.attention, { note: 'Needs a fix', title: 'Fix <it>', body: 'Because & so.',
    actionLabel: 'Fix it', sheet: 'fixSheet' });
  assert.equal(E.findAttention(SCHEMA, cx, 'b').item.messageKey, 'pickB');
  assert.equal(E.findAttention(SCHEMA, cxFor({ pick: 'ok', pickB: 'ok' })), null);
  assert.equal(E.resolveAttention({ messageKey: 'pick' }, { pick: 'bad' }, {}), null, 'no attentionFrom');
  assert.equal(E.resolveAttention({ messageKey: 'pick', attentionFrom: { resolver: 'nope' } }, { pick: 'bad' }, {}), null);
});

test('renderConfirmModal: the title in the sheet header, the sentence, the fix first, then "Save anyway"', () => {
  assert.equal(E.renderConfirmModal(null), '');
  const html = E.renderConfirmModal({ title: 'Fix <it>', body: 'Because & so.', actionLabel: 'Fix it' });
  assert.match(html, /<span class="ssel-modal-ttl" id="cfm-ttl">Fix &lt;it&gt;<\/span>/);
  assert.match(html, /data-select-close aria-label="Close"/, 'the shared close button');
  assert.match(html, /<p class="cfm-body">Because &amp; so\.<\/p>/);
  assert.match(html, /<button type="button" class="cfm-btn pri" data-confirm="action">Fix it<\/button><button type="button" class="cfm-btn" data-confirm="save">Save anyway<\/button>/);
  const bare = E.renderConfirmModal({ title: 'T', confirmLabel: 'Keep going' });
  assert.doesNotMatch(bare, /data-confirm="action"|cfm-body/, 'no fix offered, no sentence: neither renders');
  assert.match(bare, /data-confirm="save">Keep going<\/button>/);
});

test('a page module marks the tabs that hold what it is about: the same dot, its note, never the Save dialog', () => {
  E.hooks.onTabDots(function (ctx) {
    const tabs = [ctx.tabOf({ sheet: 'fixSheet' }), ctx.tabOf({ section: 'other' }), ctx.tabOf({ tab: 'b' }),
      ctx.tabOf({ sheet: 'gone' }), ctx.tabOf({ section: 'fixSheet' })];
    return ctx.S.markB ? { b: '1 warning', a: tabs.join() === 'a,b,b,,' ? '2 warnings' : '' } : {};
  });
  E.hooks.onTabDots(function (ctx) { return ctx.S.markB ? { b: 'later note' } : null; });
  const marked = cxFor({ pick: 'ok', pickB: 'ok', hideB: false, markB: true });
  assert.equal(E.renderTabBar(SCHEMA, 'a', marked), '<button class="tab on" data-tab="a" type="button" aria-current="page"'
    + ' aria-label="Alpha (2 warnings)"><span class="tab-lbl">Alpha<span class="tab-dot solo" aria-hidden="true"></span>'
    + '</span></button><button class="tab" data-tab="b" type="button" aria-label="Beta (1 warning)"><span class="tab-lbl">'
    + 'Beta<span class="tab-dot solo" aria-hidden="true"></span></span></button>',
  'tabOf names the tab a place is on: a dialog\'s, a card\'s or the tab itself, none for a place the page lacks (a '
    + 'dialog is no card); the first note given for a tab wins');
  assert.match(E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'bad', pickB: 'ok', hideB: false, markB: true })),
    /aria-label="Alpha \(Needs a fix\)"/, 'an attention row\'s note first');
  assert.equal(E.findAttention(SCHEMA, marked), null, 'a mark is no attention: Save saves at once');
  assert.doesNotMatch(E.renderTabBar(SCHEMA, 'a', cxFor({ pick: 'ok', pickB: 'ok', hideB: false })), /tab-dot/);
});
