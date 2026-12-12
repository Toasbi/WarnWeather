// src/pkjs/config-ui/test/section-links.test.js — what a link to a section finds: a tab's section
// marks its first card with its id (data-sec), and a groupCard card names each section it shows.
// Pure renders only; following a link (data-goto-section: the tab, the fold, the scroll, the focus)
// is driven through the real page in test/page/settings/config-section-links.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
const E = require('../lib/engine.js');

/**
 * @param {Object} S Settings state.
 * @param {Object} [extra] Render context fields to add.
 * @returns {Object} A render context.
 */
function cxFor(S, extra) {
  return Object.assign({
    S: S, ENV: {}, USERDATA: {}, openColor: null, openSelect: null, openDate: null,
    openEdit: null, selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: {} })
  }, extra || {});
}

const toggle = (key) => ({ type: 'toggle', messageKey: key, label: key, defaultValue: false });
const SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
  { id: 'plain', title: 'Plain', items: [toggle('a')] },
  // Its subheader opens a second card: only the first carries the section's id.
  { id: 'split', title: 'Split', items: [toggle('b'), { type: 'subheader', text: 'Part two' }, toggle('c')] },
  // A first card with nothing to show drops out: the card that opens the section carries it.
  { id: 'late', title: 'Late', items: [{ type: 'subheader', text: 'Rows' }, toggle('d')] },
  { id: 'folds', title: 'Folds', collapsible: true, items: [toggle('e')] },
  { id: 'gone', title: 'Gone', showWhen: { env: 'nope' }, items: [toggle('f')] },
  { title: 'No id', items: [toggle('g')] },
  { id: 'one', groupCard: 'g', items: [toggle('h')] },
  { id: 'empty', groupCard: 'g', items: [{ type: 'hidden', messageKey: 'i', defaultValue: '' }] },
  { id: 'two', groupCard: 'g', title: 'Two', items: [toggle('j')] },
  { sheetOnly: true, sheetId: 'dlg', id: 'dlg', title: 'Dialog', items: [toggle('k'),
    { type: 'subheader', text: 'More' }, toggle('l')] }
] }] };

test('a tab\'s section marks its first card with its id, and only that card', () => {
  const body = E.renderBody(SCHEMA, 't', cxFor(E.hydrate(SCHEMA, {})));
  const marks = (body.match(/<div class="card[^"]*" data-sec="[^"]*">/g) || []);
  assert.deepEqual(marks, [
    '<div class="card" data-sec="plain">',
    '<div class="card" data-sec="split">',
    '<div class="card" data-sec="late">',
    '<div class="card" data-sec="folds">',
    '<div class="card nohdr" data-sec="one two">'
  ], 'the group card names the sections it shows, not the one with nothing to show');
  assert.ok(body.indexOf('<div class="card"><div class="cardHdr"><span class="ttlwrap"><span class="ttl">Part two</span>') !== -1,
    'a subheader\'s card carries none');
  assert.ok(body.indexOf('<div class="card"><div class="cardHdr"><span class="ttlwrap"><span class="ttl">No id</span>') !== -1,
    'nor does a section without an id');
  assert.equal(body.indexOf('data-sec="gone"'), -1, 'a section the watch hides draws no card to find');
  // A folded card is marked as an open one is: its header is what a link opens.
  const shut = E.renderBody(SCHEMA, 't', cxFor(E.hydrate(SCHEMA, {}), { collapsed: { folds: true } }));
  assert.ok(shut.indexOf('<div class="card" data-sec="folds"><button class="cardHdr coll" data-coll="folds" aria-expanded="false">')
    !== -1, shut);
});

test('a dialog\'s cards are no link\'s target', () => {
  const S = E.hydrate(SCHEMA, {});
  const html = E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'dlg' }));
  assert.ok(html.indexOf('data-k="k"') !== -1 && html.indexOf('data-k="l"') !== -1, 'the dialog draws');
  assert.equal(html.indexOf('data-sec'), -1, html);
});
