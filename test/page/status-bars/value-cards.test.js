// test/page/status-bars/value-cards.test.js — the text card of a dialog that writes a text with
// values in it (src/pkjs/page/status-bars/value-cards.js): the field's pieces and chips, the card's
// rows, the text the field writes back, what an edit and a chip's × leave of the text and its
// values, and the chips numbered again in place.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/html.js');
const cards = require('../../../src/pkjs/page/status-bars/value-cards.js');
const { inOrder } = require('../../helpers/page-rows.js');
const { TEXT_MAX } = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');

const ROOM = '​';
/** Three values, as the settings keep them (only their identity matters here). */
const A = { source: 'a' };
const B = { source: 'b' };
const C = { source: 'c' };

/**
 * @param {string} name A chip's value's name. @param {string} [place] Its place.
 * @returns {{name: string, place: string}}
 */
const chip = (name, place = '') => ({ name, place });

/**
 * A card with the rows and the field for a text and its values' chips.
 * @param {string} text The text. @param {Array<Object>} chips Each value's chip.
 * @returns {Object} The card (value-cards.js CardModel).
 */
function cardFor(text, chips) {
  return { id: 'statusTopMid', label: 'Slot text', takeOut: 'pluginValueTakeOut', help: 'Type around them.',
    rows: chips.map((c) => ({ name: c.name, shown: '42' })), watch: 'On the watch: <b>42</b> (2 of 19 characters).',
    pieces: cards.fieldPieces(text, chips.length, (n) => chips[n - 1]) };
}

/** @param {string} value A text node's text. @returns {Object} The node, as textOfNodes reads one. */
const textNode = (value) => ({ nodeType: 3, nodeValue: value });

/**
 * @param {string} tag Its tag. @param {Object<string, string>} attrs Its attributes.
 * @param {Array<Object>} [children] Its nodes.
 * @returns {Object} An element, as textOfNodes and renumberChips read one.
 */
function element(tag, attrs, children = []) {
  const el = { nodeType: 1, tagName: tag, attrs: Object.assign({}, attrs), childNodes: children,
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(el.attrs, k) ? el.attrs[k] : null),
    setAttribute: (k, v) => { el.attrs[k] = v; },
    querySelector: (sel) => {
      const attr = sel.slice(1, -1);
      return children.find((c) => c.attrs && attr in c.attrs) || null;
    } };
  return el;
}

/** @param {number} n A value's number. @returns {Object} Its chip in the field, with its ×. */
const chipNode = (n) => element('SPAN', { 'data-vt': String(n) },
  [textNode('Stocks: Share price'), element('BUTTON', { 'data-action-arg': 'statusTopMid/' + n })]);

/** @param {number} n A value's number. @returns {Object} Its chip, its name opening its screen. */
const screenChipNode = (n) => element('SPAN', { 'data-vt': String(n) },
  [element('SPAN', { 'data-edit-sheet': 'pluginValueValue:statusTopMid/' + n }, [textNode('Stocks: Share price')]),
    element('BUTTON', { 'data-action-arg': 'statusTopMid/' + n })]);

test('the field draws a chip for each token that names a value, and nothing for one past them', () => {
  const pieces = cards.fieldPieces('{1} at {3} {{x}}', 2, (n) => chip('V' + n, n === 1 ? '1st' : ''));
  assert.deepEqual(pieces, [{ token: 1, name: 'V1', place: '1st', row: 'V1' }, { words: ' at ' }, { words: ' {x}' }],
    'a chip that brings no row is named by its name');
});

test('a chip\'s × names the value by its row, so two values of one plugin are told apart by their places', () => {
  const next = { name: 'Calendar: Name', place: 'next', row: 'Calendar: Name, next event' };
  const after = { name: 'Calendar: Name', place: 'after next', row: 'Calendar: Name, event after next' };
  const html = cards.cardHtml(cardFor('{1} {2}', [next, after]));
  assert.ok(html.indexOf('aria-label="Remove Calendar: Name, next event"') !== -1);
  assert.ok(html.indexOf('aria-label="Remove Calendar: Name, event after next"') !== -1);
  assert.ok(html.indexOf('Calendar: Name<span class="vp">after next</span>') !== -1, 'the chip keeps its name and pill');
});

test('the card: the Values head, a row per value, the field with its chips, the watch line and the help', () => {
  const html = cards.cardHtml(cardFor('{1} · {2}', [chip('Stocks: Share price', '1st'), chip('Phone: Battery level')]));
  assert.ok(html.indexOf('<div class="subhdr grp vhead"><span>Values</span></div>') === 0, 'the head first');
  assert.equal(html.split('class="row vrow').length - 1, 2, 'a row for each value');
  assert.ok(html.indexOf('<span class="vn">Phone: Battery level</span><span class="vv">42</span>') !== -1,
    'a row: its name and what it shows');
  assert.ok(html.indexOf('contenteditable="true"') !== -1 && html.indexOf('data-vf="statusTopMid"') !== -1);
  assert.ok(html.indexOf('data-vt="1">Stocks: Share price<span class="vp">1st</span>') !== -1, 'a chip, its place');
  assert.ok(html.indexOf('data-action="pluginValueTakeOut" data-action-arg="statusTopMid/2"') !== -1, 'its ×');
  assert.ok(html.indexOf('aria-label="Remove Phone: Battery level"') !== -1);
  assert.ok(html.indexOf('</span> · ' + ROOM) === -1, 'words between two chips need no room for the caret');
  assert.ok(html.indexOf('</span>' + ROOM + '</div>') !== -1, 'room for the caret after the last chip');
  assert.ok(html.indexOf('data-vw="statusTopMid">On the watch: <b>42</b>') !== -1, 'the watch line');
  assert.ok(html.indexOf('<div class="hint">Type around them.</div>') !== -1, 'the help');
});

test('room for the caret before a chip at the start and between two chips', () => {
  const html = cards.cardHtml(cardFor('{1}{2}', [chip('A'), chip('B')]));
  const field = html.slice(html.indexOf('data-vf='));
  assert.ok(field.indexOf('">' + ROOM + '<span class="vchip"') !== -1, 'before the first');
  assert.ok(field.indexOf('</button></span>' + ROOM + '<span class="vchip"') !== -1, 'between the two');
});

test('a card with no value says so, and one that prints no text draws no field', () => {
  const none = cards.cardHtml(cardFor('', []));
  assert.ok(none.indexOf('<span class="vv">No values yet</span>') !== -1);
  const icon = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { pieces: null, help: '' }));
  assert.equal(icon.indexOf('value-field'), -1, 'no field');
  assert.ok(icon.indexOf('<div class="row vtext"><div class="hint ow"') !== -1, 'the watch line alone');
});

test('another app\'s names are escaped', () => {
  const html = cards.cardHtml(cardFor('{1} {2}', [chip('<b>App</b>: "x"', '<i>'),
    { name: 'App: y', place: '', row: 'App: y, <s>Row</s>' }]));
  assert.equal(html.indexOf('<b>App'), -1);
  assert.ok(html.indexOf('&lt;b&gt;App&lt;/b&gt;') !== -1 && html.indexOf('&lt;i&gt;') !== -1);
  assert.equal(html.indexOf('<s>Row'), -1, 'and so is the row a × is named by');
  assert.ok(html.indexOf('aria-label="Remove App: y, &lt;s&gt;Row&lt;/s&gt;"') !== -1);
});

test('the watch line: what the watch shows, and how many of the slot\'s characters it takes', () => {
  assert.equal(cards.watchLine('AAPL <1%', 8, 19, ''), 'On the watch: <b>AAPL &lt;1%</b> (8 of 19 characters).');
  assert.equal(cards.watchLine('AAPL', 4, 8, 'Shortened to fit the slot.'),
    'On the watch: <b>AAPL</b> (4 of 8 characters). Shortened to fit the slot.');
});

test('the field\'s text: its words with braces doubled, a token for each chip, a blank for a break', () => {
  const field = element('DIV', {}, [textNode(ROOM), chipNode(1), textNode(' in {x} '), chipNode(2),
    element('BR', {}), element('DIV', {}, [textNode('more\tthan')]), textNode(ROOM)]);
  assert.equal(cards.textOfNodes(field), '{1} in {{x}} {2} more than');
});

test('an edit that takes a chip out takes its value out, and the values after it count one less', () => {
  const out = cards.afterEdit('{1} · {2} · {3}', '{1} · · {3}', [A, B, C]);
  assert.deepEqual(out.values, [A, C]);
  assert.equal(out.text, '{1} · · {2}');
  assert.deepEqual(out.renumbered, { 1: 1, 3: 2 });
});

test('a value no token named before stays: it turns the icon', () => {
  const out = cards.afterEdit('Lights', 'Lights on', [A]);
  assert.deepEqual(out.values, [A]);
  assert.equal(out.text, 'Lights on');
});

test('an edit keeps a token past the values out, and the text within TEXT_MAX, a token whole', () => {
  assert.equal(cards.afterEdit('{1}', '{1} {4}', [A]).text, '{1} ');
  const long = 'x'.repeat(TEXT_MAX - 2) + '{1}';
  assert.equal(cards.afterEdit(long, long, [A]).text, 'x'.repeat(TEXT_MAX - 2), 'the token whole or not at all');
  assert.equal(cards.afterEdit('', 'x'.repeat(TEXT_MAX) + '{{', []).text.length, TEXT_MAX, 'a brace whole too');
});

test('an edit keeps an emoji whole: one that does not fit goes, not its second half', () => {
  const smile = '\ud83d\ude00';
  assert.equal(cards.afterEdit('', 'x'.repeat(TEXT_MAX - 1) + smile, []).text, 'x'.repeat(TEXT_MAX - 1));
  assert.equal(cards.afterEdit('', 'x'.repeat(TEXT_MAX - 2) + smile, []).text, 'x'.repeat(TEXT_MAX - 2) + smile);
});

test('typing past the text\'s room: what was just typed goes, the caret with it; the rest stays', () => {
  const room = 'x'.repeat(TEXT_MAX - 1);
  assert.deepEqual(cards.fitTyped(room + 'ab', TEXT_MAX + 1), { text: room + 'a', at: TEXT_MAX },
    'the end of what was typed, as a field with a maximum length does');
  const rest = 'x'.repeat(TEXT_MAX - 5);
  assert.deepEqual(cards.fitTyped('Hi yz ' + rest, 5), { text: 'Hi y ' + rest, at: 4 }, 'typed in the middle: there');
  assert.deepEqual(cards.fitTyped(room, 3), { text: room, at: 3 }, 'a text that fits stays');
  const before = 'x'.repeat(TEXT_MAX - 3);
  assert.deepEqual(cards.fitTyped(before + '{1}ab', null), { text: before + '{1}', at: null }, 'no caret: the end');
});

test('typing past the text\'s room: a chip never goes, an emoji or a doubled brace goes whole', () => {
  const rest = 'x'.repeat(TEXT_MAX - 4);
  assert.deepEqual(cards.fitTyped('ab{1}' + rest, 5), { text: 'a{1}' + rest, at: 4 }, 'the words before it');
  assert.deepEqual(cards.fitTyped('{1}{2}{3}{4}' + 'x'.repeat(TEXT_MAX - 11), 12),
    { text: '{1}{2}{3}{4}' + 'x'.repeat(TEXT_MAX - 12), at: 12 }, 'past the chips: the end');
  const full = 'x'.repeat(TEXT_MAX - 1);
  assert.deepEqual(cards.fitTyped(full + '{{', TEXT_MAX + 1), { text: full, at: TEXT_MAX - 1 });
  assert.deepEqual(cards.fitTyped(full + '\ud83d\ude00', TEXT_MAX + 1), { text: full, at: TEXT_MAX - 1 });
});

test('a field drawn anew: its text from the card, its caret where the count of its text\'s characters falls', () => {
  const words = textNode('Hi ');
  const room = textNode(ROOM);
  const after = textNode(' now');
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [words, chipNode(1), room, chipNode(2), after]);
  assert.deepEqual(cards.spotOf(field, 2), { node: words, offset: 2 });
  assert.deepEqual(cards.spotOf(field, 6), { node: room, offset: 0 }, 'right after a chip');
  assert.deepEqual(cards.spotOf(field, 10), { node: after, offset: 1 });
  assert.deepEqual(cards.spotOf(field, 99), { node: field, offset: 5 }, 'past its end: the end');
  const braces = textNode('{x}');
  assert.deepEqual(cards.spotOf(element('DIV', {}, [braces]), 3), { node: braces, offset: 2 }, 'a brace counts two');
  const calls = [];
  const range = { setStart: (node, offset) => calls.push(['start', node, offset]),
    collapse: () => calls.push(['collapse']) };
  field.ownerDocument = { createRange: () => range, getSelection: () => ({ removeAllRanges: () => calls.push(['clear']),
    addRange: (r) => calls.push(['add', r === range]) }) };
  const host = { querySelector: (sel) => (sel === '[data-vf="statusTopMid"]' ? field : null) };
  cards.writeField(host, cardFor('Hi {1}{2} now', [chip('A'), chip('B')]), 10);
  assert.ok(field.innerHTML.indexOf('Hi <span class="vchip"') === 0, 'drawn from the card');
  assert.deepEqual(calls, [['start', after, 1], ['collapse'], ['clear'], ['add', true]]);
});

test('Take out: the value, its tokens and one of the blanks that met there; the rest count one less', () => {
  assert.deepEqual(cards.takeOut('{1} {2} {3}', [A, B, C], 2), { text: '{1} {2}', values: [A, C], at: null });
  assert.deepEqual(cards.takeOut('{2}: {1} ({2})', [A, B], 2), { text: ': {1} ()', values: [A], at: null });
  assert.deepEqual(cards.takeOut('{1} {2}', [A, B], 1), { text: '{1}', values: [B], at: null }, 'no blank at the start');
  assert.deepEqual(cards.takeOut('Lights', [A], 1), { text: 'Lights', values: [], at: null }, 'one no token names');
});

// A caret in the text (where Add values puts the values it adds) keeps its place among what is
// left: what went before it moves it back, what went after it does not, and one where a token was
// stays where the token was.
test('Take out keeps a caret in its place among what is left', () => {
  const at = (text, n, caret) => cards.takeOut(text, [A, B, C], n, caret).at;
  assert.equal(at('{1} {2} {3}', 1, 11), 7, 'after the end: the token and its blank went before it');
  assert.equal(at('{1} {2} {3}', 3, 3), 3, 'what went after it leaves it');
  assert.equal(at('{1} {2} {3}', 2, 7), 4, 'right after the token: where it was');
  assert.equal(at('{1} {2} {3}', 2, 4), 4, 'right before it');
  assert.equal(at('{2}: {1} ({2})', 2, 13), 7, 'each of its tokens');
  assert.equal(at('{{x}} {1}', 1, 5), 5, 'a doubled brace counts as it is written');
  assert.equal(at('{1} {2}', 1, 0), 0);
});

test('the chips are numbered again in place: each one\'s token and its ×', () => {
  const second = chipNode(3);
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [chipNode(1), second]);
  field.querySelectorAll = () => field.childNodes;
  const host = { querySelector: (sel) => (sel === '[data-vf="statusTopMid"]' ? field : null) };
  cards.renumberChips(host, 'statusTopMid', { 1: 1, 3: 2 });
  assert.equal(second.getAttribute('data-vt'), '2');
  assert.equal(second.childNodes[1].getAttribute('data-action-arg'), 'statusTopMid/2');
  assert.equal(field.childNodes[0].getAttribute('data-vt'), '1');
});

test('a card with a screen: each row and each chip\'s name opens its value\'s screen; without, neither', () => {
  const html = cards.cardHtml(Object.assign(cardFor('{1} {2}', [chip('Stocks: Share price', '1st'), chip('B')]),
    { screen: 'pluginValueValue' }));
  assert.ok(html.indexOf('<div class="row vrow nav nbl" data-edit-sheet="pluginValueValue:statusTopMid/1" '
    + 'role="button" tabindex="0"><span class="vn">Stocks: Share price</span>') !== -1, 'the first row, a tap target');
  assert.ok(html.indexOf('data-edit-sheet="pluginValueValue:statusTopMid/2" role="button" tabindex="0">') !== -1);
  assert.equal(html.split('<span class="chev nav" aria-hidden="true">').length - 1, 2,
    'each row with the red arrow of a row that opens something');
  assert.ok(html.indexOf('data-vt="1"><span class="vo" data-edit-sheet="pluginValueValue:statusTopMid/1">'
    + 'Stocks: Share price</span><span class="vp">1st</span>') !== -1, 'the chip\'s name opens it too');
  const plain = cards.cardHtml(cardFor('{1}', [chip('A')]));
  assert.equal(plain.indexOf('data-edit-sheet'), -1, 'no screen: nothing opens');
  assert.ok(plain.indexOf('<div class="row vrow nbl"><span class="vn">A</span>') === -1
    && plain.indexOf('<div class="row vrow"><span class="vn">A</span>') !== -1);
});

test('the chips are numbered again in place: the screen each one\'s name opens too', () => {
  const second = screenChipNode(3);
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [screenChipNode(1), second]);
  field.querySelectorAll = () => field.childNodes;
  const host = { querySelector: (sel) => (sel === '[data-vf="statusTopMid"]' ? field : null) };
  cards.renumberChips(host, 'statusTopMid', { 1: 1, 3: 2 });
  assert.equal(second.childNodes[0].getAttribute('data-edit-sheet'), 'pluginValueValue:statusTopMid/2');
  assert.equal(second.childNodes[1].getAttribute('data-action-arg'), 'statusTopMid/2');
  assert.equal(field.childNodes[0].childNodes[0].getAttribute('data-edit-sheet'), 'pluginValueValue:statusTopMid/1');
});

/** The actions a value's screen runs, as a holder names them. */
const ACT = { pickBy: 'pvPickBy', read: 'pvRead', place: 'pvPlace', format: 'pvFormat', decimals: 'pvDecimals' };

/**
 * @param {Object} [more] Parts in place of the plain screen's.
 * @returns {Object} A value's screen (value-cards.js ScreenModel): Stocks' day change by list position.
 */
function screenFor(more) {
  return Object.assign({ arg: 'statusTopMid/1', act: ACT, pickBy: { exact: false, off: false },
    read: { text: '3 stocks, read on your phone just now', again: true },
    places: [{ name: '1st', now: 'now Apple Inc.', shown: '+1.23%', on: true, pick: 'p1' },
      { name: '2nd', now: 'now Microsoft', shown: '-2.87%', on: false, pick: 'p2' }],
    format: { hint: 'With or without the % sign.', chips: [{ label: '+1.2%', on: true, pick: '' },
      { label: '+1.2', on: false, pick: 'bare' }] },
    decimals: { hint: 'Digits after the point.', chips: [{ label: 'As sent', on: false, pick: '' },
      { label: '+1.2%', on: true, pick: '1' }] },
    foot: 'The slot shows <b>it</b>.' }, more);
}

test('a value\'s screen: Select by, the read with Refresh, a row for each place, Format, Decimals, its line', () => {
  const html = cards.screenHtml(screenFor());
  const order = ['<div class="lbl">Select by</div>', '<div class="seg">',
    '<button type="button" class="on" data-action="pvPickBy" data-action-arg="statusTopMid/1/list">List position',
    '<button type="button" class="" data-action="pvPickBy" data-action-arg="statusTopMid/1/item">Exact item',
    '<div class="row vread nbl"><span class="hint">3 stocks, read on your phone just now</span>',
    '<button type="button" class="txt-link" data-action="pvRead" data-action-arg="statusTopMid/1">Refresh',
    'role="radiogroup" aria-label="Item to show"',
    '<button type="button" class="on" role="radio" aria-checked="true" data-action="pvPlace" '
      + 'data-action-arg="statusTopMid/1/p1"><span class="vpl">1st<span class="vnow">now Apple Inc.</span></span>'
      + '<span class="vpv">+1.23%</span><span class="dot"></span></button>',
    'aria-checked="false" data-action="pvPlace" data-action-arg="statusTopMid/1/p2"',
    '<div class="row stack vfmt"><div class="lbl">Format</div><div class="hint">With or without the % sign.</div>',
    'role="group" aria-label="Format"', 'data-action="pvFormat" data-action-arg="statusTopMid/1/" aria-pressed="true"',
    'data-action="pvFormat" data-action-arg="statusTopMid/1/bare" aria-pressed="false"',
    '<div class="lbl">Decimals</div>', 'data-action="pvDecimals" data-action-arg="statusTopMid/1/1" aria-pressed="true"',
    '<div class="static hinted">The slot shows <b>it</b>.</div>'];
  let at = 0;
  order.forEach((part) => {
    const found = html.indexOf(part, at);
    assert.ok(found !== -1, 'in its place: ' + part);
    at = found + part.length;
  });
  assert.ok(html.indexOf('class="ui-chip on"') !== -1, 'the picked chip tinted');
});

/**
 * A rule's declarations in the page's style sheet (shell.html), by its exact selector.
 * @param {string} css The style sheet. @param {string} selector The rule's selector, as written.
 * @returns {?string} Its declarations; null where no rule has that selector.
 */
function declsOf(css, selector) {
  const quoted = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = new RegExp('\\n\\s*' + quoted + '\\s*\\{([^}]*)\\}').exec(css);
  return found ? found[1] : null;
}

// The owner, 6 Dec, on a picture of the Stock slot: "The refresh button seems to have the wrong
// styles". Refresh took the row's 16 px beside the line's 12.5 px text, off its baseline. It is a
// link at the line's own size, as the link rows' links are ("Reset alert settings to defaults"),
// on the line's baseline.
test('the read line\'s Refresh is a link at the line\'s size and on its baseline', () => {
  const shell = require('fs').readFileSync(require('path').join(__dirname, '..', '..', '..', 'src', 'pkjs',
    'config-ui', 'lib', 'shell.html'), 'utf8');
  const css = /<style>([\s\S]*?)<\/style>/.exec(shell)[1];
  const link = declsOf(css, '.row.vread .txt-link');
  assert.ok(link, 'the read line styles its Refresh');
  const font = /font:\s*([^;]+);/.exec(link)[1].trim();
  assert.equal(font, /font:\s*([^;]+);/.exec(declsOf(css, '.row.linkrow .txt-link'))[1].trim(),
    'the link rows\' link font');
  assert.equal(/(\d+(?:\.\d+)?)px/.exec(font)[1], /font-size:\s*(\d+(?:\.\d+)?)px/.exec(declsOf(css, '.row .hint'))[1],
    'the size of the line\'s text');
  assert.match(declsOf(css, '.row.vread'), /align-items:\s*baseline/, 'the two on one baseline');
  assert.match(declsOf(css, '.row.vread .hint'), /margin-top:\s*0;/, 'the line keeps no margin above it');
});

test('a value\'s screen: Exact item greyed out with nothing to pick; no Refresh while it reads', () => {
  const off = cards.screenHtml(screenFor({ pickBy: { exact: false, off: true },
    read: { text: 'Reading Stocks on your phone\u2026', again: false } }));
  assert.ok(off.indexOf('data-action-arg="statusTopMid/1/item" disabled>Exact item') !== -1);
  assert.equal(off.indexOf('Refresh'), -1);
  const exact = cards.screenHtml(screenFor({ pickBy: { exact: true, off: true } }));
  assert.ok(exact.indexOf('class="on" data-action="pvPickBy" data-action-arg="statusTopMid/1/item">Exact item') !== -1,
    'an exact pick stays on, to be picked again');
});

test('a value\'s screen without an item of several: no Select by, read or places; nothing but its line', () => {
  const html = cards.screenHtml(screenFor({ pickBy: null, read: null, places: [], decimals: null }));
  assert.equal(html.indexOf('Select by'), -1);
  assert.equal(html.indexOf('vread'), -1);
  assert.equal(html.indexOf('radiogroup'), -1);
  assert.equal(html.indexOf('Decimals'), -1);
  assert.ok(html.indexOf('<div class="row stack vfmt"><div class="lbl">Format</div>') === 0, 'Format first');
  const bare = cards.screenHtml(screenFor({ pickBy: null, read: null, places: [], format: null, decimals: null,
    foot: 'Only this.' }));
  assert.equal(bare, '<div class="static hinted">Only this.</div>');
});

test('a value\'s screen escapes another app\'s names and readings', () => {
  const html = cards.screenHtml(screenFor({ read: { text: '<b>3</b>', again: true },
    places: [{ name: '1st', now: 'now <i>x</i>', shown: '<s>', on: true, pick: 'p1' }],
    format: { hint: '', chips: [{ label: '<u>', on: true, pick: '' }, { label: 'b', on: false, pick: 'bare' }] } }));
  ['<b>3', '<i>x', '<s>', '<u>'].forEach((raw) => assert.equal(html.indexOf(raw), -1, raw));
  assert.ok(html.indexOf('&lt;i&gt;x&lt;/i&gt;') !== -1 && html.indexOf('&lt;u&gt;') !== -1);
});

test('the card\'s rows and watch line are drawn again in place, its field left as it is', () => {
  const rows = { innerHTML: '' };
  const watch = { innerHTML: '' };
  const host = { querySelector: (sel) => ({ '[data-vr="statusTopMid"]': rows, '[data-vw="statusTopMid"]': watch })[sel] || null };
  cards.refresh(host, cardFor('{1}', [chip('A')]));
  assert.ok(rows.innerHTML.indexOf('<span class="vn">A</span><span class="vv">42</span>') !== -1);
  assert.equal(watch.innerHTML, 'On the watch: <b>42</b> (2 of 19 characters).');
});

test('the fields: typing hands the field\'s text on; Enter is refused, a paste goes in as plain text', () => {
  const listeners = {};
  const doc = { addEventListener: (type, fn) => { listeners[type] = fn; }, execCommand: (cmd, ui, text) => {
    doc.inserted = [cmd, text];
  } };
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [textNode('Hi '), chipNode(1)]);
  const inField = { closest: (sel) => (sel === '[data-vf]' ? field : null) };
  const edits = [];
  cards.wireFields(doc, (id, text) => edits.push([id, text]));
  listeners.input({ target: inField });
  assert.deepEqual(edits, [['statusTopMid', 'Hi {1}']]);
  listeners.input({ target: { closest: () => null } });
  assert.equal(edits.length, 1, 'typing elsewhere is not the field\'s');
  let prevented = false;
  listeners.keydown({ key: 'Enter', target: inField, preventDefault: () => { prevented = true; } });
  assert.ok(prevented, 'no line break');
  prevented = false;
  listeners.paste({ target: inField, clipboardData: { getData: () => 'a\nb' }, preventDefault: () => { prevented = true; } });
  assert.ok(prevented);
  assert.deepEqual(doc.inserted, ['insertText', 'a b']);
});

test('the fields: an edit hands on its caret and whether the keyboard writes a word; the word\'s end, again', () => {
  const listeners = {};
  let range = null;
  const doc = { addEventListener: (type, fn) => { listeners[type] = fn; },
    getSelection: () => ({ rangeCount: range ? 1 : 0, getRangeAt: () => range }) };
  const words = textNode('Hi there');
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [words]);
  words.parentNode = field;
  const inField = { closest: (sel) => (sel === '[data-vf]' ? field : null) };
  const edits = [];
  cards.wireFields(doc, (...args) => edits.push(args));
  range = { endContainer: words, endOffset: 5 };
  listeners.input({ type: 'input', target: inField, isComposing: true });
  listeners.compositionend({ type: 'compositionend', target: inField });
  range = null;
  listeners.keyup({ type: 'keyup', target: inField, isComposing: false });
  assert.deepEqual(edits, [['statusTopMid', 'Hi there', 5, true], ['statusTopMid', 'Hi there', 5, false],
    ['statusTopMid', 'Hi there', null, false]], 'no caret where the selection is in no field');
});

test('the Values head\'s Add value opens the holder\'s list and marks its field; greyed out, it opens nothing', () => {
  const on = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { add: { key: 'statusTopMidPluginValueAddPlugin', off: false } }));
  assert.ok(on.indexOf('<div class="subhdr grp vhead"><span>Values</span><button type="button" class="thr-btn" '
    + 'data-select="statusTopMidPluginValueAddPlugin" data-vadd="statusTopMid"><span>Add value</span></button></div>') === 0);
  const off = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { add: { key: 'statusTopMidPluginValueAddPlugin', off: true } }));
  assert.ok(off.indexOf('<button type="button" class="thr-btn" disabled aria-disabled="true"><span>Add value</span>') !== -1);
  assert.equal(off.indexOf('data-select='), -1);
  // A card another part of the page owns (a countdown's) opens its own Add values at once.
  const owned = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { add: { sheet: 'pluginValueAdd:statusTopMid', off: false } }));
  assert.ok(owned.indexOf('<button type="button" class="thr-btn" data-edit-sheet="pluginValueAdd:statusTopMid" '
    + 'data-vadd="statusTopMid"><span>Add value</span></button>') !== -1, owned);
  assert.equal(owned.indexOf('data-select='), -1);
});

test('Add: the value goes last, its token where the caret was, a blank only where words would run into it', () => {
  assert.deepEqual(cards.addValue('{1}', [A], B, null), { text: '{1} {2}', values: [A, B], at: 7 }, 'no caret: the end');
  assert.deepEqual(cards.addValue('Price now', [], A, 5), { text: 'Price {1} now', values: [A], at: 9 });
  assert.equal(cards.addValue('()', [], A, 1).text, '({1})', 'brackets hug it');
  assert.equal(cards.addValue('{1}%', [A], B, 3).text, '{1} {2}%', 'a sign hugs it');
  assert.deepEqual(cards.addValue('{1}', [A], B, 0), { text: '{2} {1}', values: [A, B], at: 3 }, 'before the first chip');
  assert.equal(cards.addValue('', [], A, 0).text, '{1}');
});

test('Add: a caret inside a token or a doubled brace goes after it; a token past the values goes', () => {
  assert.equal(cards.addValue('{1}x', [A], B, 1).text, '{1} {2} x');
  assert.equal(cards.addValue('{{x', [], A, 1).text, '{{{1} x', 'the literal brace stays whole');
  assert.equal(cards.addValue('{1} {3}', [A], B, null).text, '{1} {2}');
});

test('Add: nothing past MAX_VALUES or TEXT_MAX; the blanks go first where only the token has room', () => {
  assert.equal(cards.addValue('{1}{2}{3}{4}', [A, B, C, A], B, null), null);
  assert.equal(cards.addValue('x'.repeat(TEXT_MAX - 2), [], A, null), null);
  assert.equal(cards.addValue('x'.repeat(TEXT_MAX - 3), [], A, null).text, 'x'.repeat(TEXT_MAX - 3) + '{1}');
});

test('where a spot in the field falls in its text: its words written, a chip whole, a box\'s words in it', () => {
  const words = textNode(' in {x} ');
  const second = chipNode(2);
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [textNode(ROOM), chipNode(1), words, second]);
  assert.equal(cards.writtenBefore(field, words, 5), 9, '{1} and " in {{"');
  assert.equal(cards.writtenBefore(field, field, 2), 3, 'after the field\'s first two nodes');
  assert.equal(cards.writtenBefore(field, second.childNodes[0], 4), 16, 'in a chip: after it');
  assert.equal(cards.writtenBefore(field, textNode('elsewhere'), 1), null);
  const typed = textNode('there');
  const boxed = element('DIV', { 'data-vf': 'statusTopMid' }, [textNode('Hi '), element('DIV', {}, [typed])]);
  assert.equal(cards.writtenBefore(boxed, typed, 2), 5);
});

/**
 * A document whose listeners the fields wire, with the selection a test sets.
 * @returns {{doc: Object, listeners: Object, select: function(Object, number): void}}
 */
function wiredDoc() {
  const listeners = {};
  let range = null;
  const doc = { addEventListener: (type, fn) => { listeners[type] = fn; },
    getSelection: () => ({ rangeCount: range ? 1 : 0, getRangeAt: () => range }) };
  cards.wireFields(doc, () => {});
  return { doc, listeners, select: (node, offset) => { range = { endContainer: node, endOffset: offset }; } };
}

test('Add value takes the caret of its field as it is pressed, once for a tap; a press elsewhere forgets it', () => {
  const words = textNode('Price now');
  const field = element('DIV', { 'data-vf': 'statusTopMid' }, [words]);
  words.parentNode = field;
  const add = element('BUTTON', { 'data-vadd': 'statusTopMid' });
  const onAdd = { closest: (sel) => (sel === '[data-vadd]' ? add : null) };
  const elsewhere = { closest: () => null };
  const w = wiredDoc();
  w.select(words, 5);
  w.listeners.selectionchange({});
  w.listeners.touchstart({ type: 'touchstart', target: onAdd });
  w.select(null, 0);
  w.listeners.mousedown({ type: 'mousedown', target: onAdd });
  w.listeners.click({ type: 'click', target: onAdd });
  assert.equal(cards.caretTaken('statusTopMid'), true, 'Add value was pressed');
  assert.equal(cards.takeCaret('statusTopMid'), 5, 'the caret as the tap began');
  assert.equal(cards.caretTaken('statusTopMid'), false);
  assert.equal(cards.takeCaret('statusTopMid'), null, 'taken once');
  w.select(words, 2);
  w.listeners.selectionchange({});
  w.listeners.mousedown({ type: 'mousedown', target: elsewhere });
  w.listeners.click({ type: 'click', target: onAdd });
  assert.equal(cards.takeCaret('statusTopMid'), null, 'a press elsewhere forgot it');
  w.select(words, 4);
  w.listeners.selectionchange({});
  w.listeners.mousedown({ type: 'mousedown', target: { closest: (sel) => (sel === '[data-vf]' ? field : null) } });
  w.listeners.click({ type: 'click', target: onAdd });
  assert.equal(cards.takeCaret('statusTopMid'), 4, 'a press in the field keeps it');
  w.select(words, 3);
  w.listeners.keyup({ target: { closest: (sel) => (sel === '[data-vf]' ? field : null) } });
  w.listeners.click({ type: 'click', target: onAdd });
  assert.equal(cards.takeCaret('statusTopMid'), 3, 'a key press on the button: its click takes it');
  cards.placeCaret('statusTopMid', 7);
  w.listeners.click({ type: 'click', target: onAdd });
  assert.equal(cards.takeCaret('statusTopMid'), 7, 'after a value just added');
});

// Add values' rows (ticksHtml), as the holder says them: Select by, an item's name, the line about
// its read, a place's head over its presets or its fold over its values, and the ticks, each a
// checkbox with what it shows now, a new value's Format chips under it, then the foot.
const TICK_ACTS = { tick: 'tk', fold: 'fd', pickBy: 'pb', read: 'rd', format: 'fm', decimals: 'dc' };
/** @param {Object} over The fields that differ. @returns {Object} A tick row. */
const tickRow = (over) => Object.assign({ kind: 'tick', name: 'Share price', shown: '$190', on: false, note: '', off: false,
  under: false, pick: 'v0.0.p1', format: null, decimals: null }, over);

test('rows of which one is picked are radio buttons in a group of their name', () => {
  const html = cards.ticksHtml({ arg: 'countdownTimer', act: TICK_ACTS, radio: 'Presets', foot: '', rows: [
    tickRow({ name: 'Time left', shown: '', on: true, pick: '0' }), tickRow({ name: 'End time', shown: '', pick: '1' })] });
  assert.equal(html, '<div role="radiogroup" aria-label="Presets"><button type="button" class="vtick rad on" role="radio" '
    + 'aria-checked="true" data-action="tk" data-action-arg="countdownTimer/0"><span class="chk-box"></span>'
    + '<span class="vtn">Time left</span></button><button type="button" class="vtick rad" role="radio" '
    + 'aria-checked="false" data-action="tk" data-action-arg="countdownTimer/1"><span class="chk-box"></span>'
    + '<span class="vtn">End time</span></button></div>');
});

test('Add values\' rows: Select by, an item\'s name, its read, a place\'s head or fold, each tick, then the foot', () => {
  const html = cards.ticksHtml({ arg: 'statusTopMid', act: TICK_ACTS, foot: 'Tick <b>one</b>.', rows: [
    { kind: 'pickBy', exact: false, off: true },
    { kind: 'title', text: 'Room lights' },
    { kind: 'read', text: '3 stocks, read on your phone just now', again: true, pick: 'r0' },
    { kind: 'head', name: '1st', now: 'Apple Inc.' },
    tickRow({ on: true, note: 'Already shown in this slot', under: true, pick: 'P0.2.p1' }),
    { kind: 'place', name: '2nd', now: '', open: false, pick: 'f0.p2' },
    tickRow({ name: 'Price', shown: '$415.20', on: true, under: true, pick: 'v0.2.p2',
      format: { hint: '', chips: [{ label: '$415', on: true, pick: '' }, { label: '415', on: false, pick: 'bare' }] } }),
    tickRow({ name: 'Name', shown: '', note: 'A slot shows four values at most.', off: true, pick: 'v0.1.p1' })] });
  inOrder(html, [
    '<button type="button" class="on" data-action="pb" data-action-arg="statusTopMid/list">List position</button>',
    'data-action="pb" data-action-arg="statusTopMid/item" disabled>Exact item</button>',
    '<div class="vgroup">Room lights</div>',
    '<div class="row vread nbl"><span class="hint">3 stocks, read on your phone just now</span>'
      + '<button type="button" class="txt-link" data-action="rd" data-action-arg="statusTopMid/r0">Refresh</button></div>',
    '<div class="vplace"><span class="vpl">1st</span><span class="vnow">now <b>Apple Inc.</b></span></div>',
    '<button type="button" class="vtick on in" role="checkbox" aria-checked="true" data-action="tk" '
      + 'data-action-arg="statusTopMid/P0.2.p1"><span class="chk-box"></span><span class="vtn">Share price'
      + '<span class="vts">Already shown in this slot</span></span><span class="vtv">$190</span></button>',
    '<button type="button" class="vplace vfold" aria-expanded="false" data-action="fd" data-action-arg="statusTopMid/f0.p2">'
      + '<span class="vpl">2nd</span><span class="vnow"></span><span class="chev fold" aria-hidden="true">&#9656;</span></button>',
    'data-action-arg="statusTopMid/v0.2.p2"><span class="chk-box"></span><span class="vtn">Price</span>'
      + '<span class="vtv">$415.20</span></button><div class="row stack vfmt in"><div class="lbl">Format</div>',
    'data-action="fm" data-action-arg="statusTopMid/v0.2.p2/bare"',
    '<button type="button" class="vtick" role="checkbox" aria-checked="false" data-action="tk" '
      + 'data-action-arg="statusTopMid/v0.1.p1" disabled><span class="chk-box"></span><span class="vtn">Name'
      + '<span class="vts">A slot shows four values at most.</span></span></button>',
    '<div class="static hinted">Tick <b>one</b>.</div>']);
});
