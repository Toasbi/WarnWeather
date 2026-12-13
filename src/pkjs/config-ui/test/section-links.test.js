// src/pkjs/config-ui/test/section-links.test.js — a link to a section: which card it finds (a
// tab's section marks its first card with its id, data-sec, a groupCard card names each section
// it shows, and the engine draws no tab with a section without an id), where the section is while
// the watch shows it (lib/section-links.js
// sectionOf), and how its card comes into view (revealSection, on a stub of the tab body, the way
// select-peek.test.js drives fitSelectPeek). The engine's boot following a link (the tab, the
// pane, the fold) is engine.test.js's; a link tapped on the real page, config-section-links.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
const E = require('../lib/engine.js');
const { sectionOf, revealSection } = require('../lib/section-links.js');
const { LIB_PAGE_FILES } = require('../scripts/build-page.js');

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
  assert.equal(body.indexOf('data-sec="gone"'), -1, 'a section the watch hides draws no card to find');
  // A folded card is marked as an open one is: its header is what a link opens.
  const shut = E.renderBody(SCHEMA, 't', cxFor(E.hydrate(SCHEMA, {}), { collapsed: { folds: true } }));
  assert.ok(shut.indexOf('<div class="card" data-sec="folds"><button class="cardHdr coll" data-coll="folds" aria-expanded="false">')
    !== -1, shut);
});

test('a tab\'s section without an id is a mistake in the schema: the engine draws no tab that has one', () => {
  const schema = { appName: 'X', versionLabel: 'v0', tabs: [
    { id: 't', label: 'T', sections: [{ id: 'plain', title: 'Plain', items: [toggle('a')] },
      { title: 'No id', items: [toggle('b')] }] },
    { id: 'u', label: 'U', sections: [{ id: 'fine', title: 'Fine', items: [toggle('c')] },
      { sheetOnly: true, sheetId: 'dlg', title: 'Dialog', items: [toggle('d')] }] }
  ] };
  const cx = cxFor(E.hydrate(schema, {}));
  assert.throws(() => E.renderBody(schema, 't', cx), /^Error: A section of the t tab has no id$/);
  assert.ok(E.renderBody(schema, 'u', cx).indexOf('data-sec="fine"') !== -1, 'another tab draws, its dialog without one');
});

test('a dialog\'s cards are no link\'s target', () => {
  const S = E.hydrate(SCHEMA, {});
  const html = E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'dlg' }));
  assert.ok(html.indexOf('data-k="k"') !== -1 && html.indexOf('data-k="l"') !== -1, 'the dialog draws');
  assert.equal(html.indexOf('data-sec'), -1, html);
});

// Where a link leads: tab a's sections (one the env shows, one a setting shows, a dialog), tab p's
// panes (y the env shows), and tab h, which the env shows.
const LINK_SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [
  { id: 'a', label: 'A', sections: [
    { id: 'plain', title: 'Plain', items: [toggle('a1')] },
    { id: 'big', title: 'Big', showWhen: { env: 'big' }, items: [toggle('a2')] },
    { id: 'keyed', title: 'Keyed', showWhen: { key: 'a1' }, items: [toggle('a3')] },
    { sheetOnly: true, sheetId: 'dlg', id: 'dlg', title: 'Dialog', items: [toggle('a4')] }
  ] },
  { id: 'p', label: 'P', panes: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y', showWhen: { env: 'big' } }],
    sections: [
      { id: 'onX', pane: 'x', title: 'On X', items: [toggle('p1')] },
      { id: 'onY', pane: 'y', title: 'On Y', items: [toggle('p2')] }
    ] },
  { id: 'h', label: 'H', showWhen: { env: 'big' }, sections: [{ id: 'onH', title: 'On H', items: [toggle('h1')] }] }
] };

/**
 * What showWhen reads (engine.js evalCtx): the settings, with the env.
 * @param {Object} [env] The env facts.
 * @param {Object} [S] The settings.
 * @returns {Object} The context.
 */
const ctxOf = (env, S) => Object.assign({}, S, { env: env || {} });

/**
 * Where sectionOf says a section is, as 'tab › section'.
 * @param {string} id The section's id.
 * @param {Object} ctx What showWhen reads.
 * @returns {?string} The place, null for none.
 */
function placeOf(id, ctx) {
  const at = sectionOf(LINK_SCHEMA, id, ctx);
  return at ? at.tab.id + ' › ' + at.section.id : null;
}

test('sectionOf: a tab\'s section by its id, with the tab it is on', () => {
  assert.equal(placeOf('plain', ctxOf()), 'a › plain');
  assert.equal(placeOf('onX', ctxOf()), 'p › onX', 'a section on a pane: its tab');
  const at = sectionOf(LINK_SCHEMA, 'onX', ctxOf());
  assert.equal(at.section, LINK_SCHEMA.tabs[1].sections[0], 'the schema\'s own section, its pane on it');
  assert.equal(at.tab, LINK_SCHEMA.tabs[1]);
});

test('sectionOf: none while the watch hides the section, its pane or its tab', () => {
  assert.equal(placeOf('big', ctxOf()), null, 'the section\'s showWhen');
  assert.equal(placeOf('big', ctxOf({ big: true })), 'a › big');
  assert.equal(placeOf('keyed', ctxOf({}, { a1: false })), null, 'a setting it reads');
  assert.equal(placeOf('keyed', ctxOf({}, { a1: true })), 'a › keyed');
  assert.equal(placeOf('onY', ctxOf()), null, 'its pane\'s showWhen');
  assert.equal(placeOf('onY', ctxOf({ big: true })), 'p › onY');
  assert.equal(placeOf('onH', ctxOf()), null, 'its tab\'s showWhen');
  assert.equal(placeOf('onH', ctxOf({ big: true })), 'h › onH');
});

test('sectionOf: a dialog\'s section, or an id no section has, is no link\'s target', () => {
  assert.equal(placeOf('dlg', ctxOf()), null);
  assert.equal(placeOf('zz', ctxOf()), null);
});

/**
 * A tab body (#scroll) with just what revealSection touches: its box and scroll offset, a pinned
 * header (optional) and one section's card, each placed in px from the top of the scrolled content.
 * The body sits 56 px down the screen. A focus() records the part that took it, its tabindex and
 * its options; `jump` is where a webview that ignores preventScroll scrolls on a focus.
 * @param {Object} o The parts: `id` (the card's section), `cardAt` (its top), `head` ('header' for
 *   a folding card's button, 'title' for a plain card's title, none for a card without a header),
 *   `pin` ({height, holdsCard}) and `scrollTop`, `jump`.
 * @returns {{body: Object, log: Object}} The body, and what happened to its parts.
 */
function stubBody(o) {
  const log = { focus: null, rings: [] };
  const body = { scrollTop: o.scrollTop || 0 };
  const part = (name, tagName) => {
    const attrs = {};
    return { tagName, setAttribute(n, v) { attrs[n] = String(v); },
      focus(opts) {
        log.focus = { part: name, tabindex: attrs.tabindex || null, opts };
        if (o.jump !== undefined) { body.scrollTop = o.jump; }
      } };
  };
  const head = o.head === 'header' ? part('header', 'BUTTON') : o.head === 'title' ? part('title', 'SPAN') : null;
  const card = Object.assign(part('card', 'DIV'), {
    getBoundingClientRect: () => ({ top: 56 + o.cardAt - body.scrollTop }),
    classList: { add(c) { log.rings.push(c); } },
    querySelector(sel) {
      if (sel === '.cardHdr.coll') { return o.head === 'header' ? head : null; }
      return sel === '.cardHdr .ttl' && o.head === 'title' ? head : null;
    }
  });
  const pin = o.pin ? { getBoundingClientRect: () => ({ height: o.pin.height }),
    parentNode: { contains: (node) => node === card && o.pin.holdsCard } } : null;
  Object.assign(body, {
    getBoundingClientRect: () => ({ top: 56 }),
    querySelector(sel) {
      if (sel === '.pin') { return pin; }
      return sel === '[data-sec~="' + o.id + '"]' ? card : null;
    }
  });
  return { body, log };
}

test('revealSection: the card\'s top comes to the top of the tab body, wherever the body was scrolled', () => {
  [0, 300, 2000].forEach((from) => {
    const { body } = stubBody({ id: 's', cardAt: 900, head: 'title', scrollTop: from });
    assert.equal(revealSection(body, 's'), true);
    assert.equal(body.scrollTop, 900, 'from ' + from);
  });
  const { body } = stubBody({ id: 's', cardAt: 900.4, head: 'title' });
  revealSection(body, 's');
  assert.equal(body.scrollTop, 900, 'a whole pixel');
});

test('revealSection: the card stops under what stays pinned over it, in the box the pin keeps to', () => {
  const under = stubBody({ id: 's', cardAt: 900, head: 'title', pin: { height: 420, holdsCard: true } });
  revealSection(under.body, 's');
  assert.equal(under.body.scrollTop, 900 - 420, 'the pin\'s box holds the card: the card under the pin');
  const past = stubBody({ id: 's', cardAt: 900, head: 'title', pin: { height: 420, holdsCard: false } });
  revealSection(past.body, 's');
  assert.equal(past.body.scrollTop, 900, 'a card past the pin\'s box: the pin scrolls away with its box');
  const top = stubBody({ id: 's', cardAt: 100, head: 'title', pin: { height: 420, holdsCard: true } });
  revealSection(top.body, 's');
  assert.equal(top.body.scrollTop, 0, 'a card near the top: the body\'s top, never above it');
});

test('revealSection: focus goes to the card\'s header, else its title, else the card, and never scrolls', () => {
  const header = stubBody({ id: 's', cardAt: 900, head: 'header' });
  revealSection(header.body, 's');
  assert.deepEqual(header.log.focus, { part: 'header', tabindex: null, opts: { preventScroll: true } },
    'a folding card\'s header is a button of its own');
  const title = stubBody({ id: 's', cardAt: 900, head: 'title' });
  revealSection(title.body, 's');
  assert.deepEqual(title.log.focus, { part: 'title', tabindex: '-1', opts: { preventScroll: true } },
    'a title takes focus for now');
  const bare = stubBody({ id: 's', cardAt: 900 });
  revealSection(bare.body, 's');
  assert.deepEqual(bare.log.focus, { part: 'card', tabindex: '-1', opts: { preventScroll: true } },
    'a card without a header takes it itself');
  // A webview that ignores preventScroll scrolls to what took focus: the scroll after it wins.
  const jumpy = stubBody({ id: 's', cardAt: 900, head: 'title', pin: { height: 420, holdsCard: true }, jump: 5000 });
  revealSection(jumpy.body, 's');
  assert.equal(jumpy.body.scrollTop, 900 - 420);
});

test('revealSection: the card lights up once; with no card in the body, nothing moves', () => {
  const { body, log } = stubBody({ id: 's', cardAt: 900, head: 'title' });
  revealSection(body, 's');
  assert.deepEqual(log.rings, ['sec-hit'], 'shell.html .card.sec-hit');
  const none = stubBody({ id: 's', cardAt: 900, head: 'title', scrollTop: 300 });
  assert.equal(revealSection(none.body, 'other'), false);
  assert.equal(none.body.scrollTop, 300, 'the body stays where it was');
  assert.deepEqual(none.log, { focus: null, rings: [] }, 'no focus, no ring');
});

test('the page loads section-links.js before engine.js, whose boot follows the links with it', () => {
  assert.ok(LIB_PAGE_FILES.indexOf('section-links.js') !== -1);
  assert.ok(LIB_PAGE_FILES.indexOf('section-links.js') < LIB_PAGE_FILES.indexOf('engine.js'));
});
