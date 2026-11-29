// test/page/status-bars/value-cards.test.js — the text card of a dialog that writes a text with
// values in it (src/pkjs/page/status-bars/value-cards.js): the field's pieces and chips, the card's
// rows, the text the field writes back, what an edit and a chip's × leave of the text and its
// values, and the chips numbered again in place.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/html.js');
const cards = require('../../../src/pkjs/page/status-bars/value-cards.js');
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
    rows: chips.map((c) => ({ name: c.name, shown: '42' })), watch: 'On the watch: <b>42</b>, 2 of 19 letters.',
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
    querySelector: (sel) => (sel === '[data-action-arg]' ? children.find((c) => c.attrs && 'data-action-arg' in c.attrs)
      || null : null) };
  return el;
}

/** @param {number} n A value's number. @returns {Object} Its chip in the field, with its ×. */
const chipNode = (n) => element('SPAN', { 'data-vt': String(n) },
  [textNode('Stocks: Share price'), element('BUTTON', { 'data-action-arg': 'statusTopMid/' + n })]);

test('the field draws a chip for each token that names a value, and nothing for one past them', () => {
  const pieces = cards.fieldPieces('{1} at {3} {{x}}', 2, (n) => chip('V' + n, n === 1 ? '1st' : ''));
  assert.deepEqual(pieces, [{ token: 1, name: 'V1', place: '1st' }, { words: ' at ' }, { words: ' {x}' }]);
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
  assert.ok(html.indexOf('aria-label="Take out Phone: Battery level"') !== -1);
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
  assert.ok(none.indexOf('<span class="vv">None yet.</span>') !== -1);
  const icon = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { pieces: null, help: '' }));
  assert.equal(icon.indexOf('value-field'), -1, 'no field');
  assert.ok(icon.indexOf('<div class="row vtext"><div class="hint ow"') !== -1, 'the watch line alone');
});

test('another app\'s names are escaped', () => {
  const html = cards.cardHtml(cardFor('{1}', [chip('<b>App</b>: "x"', '<i>')]));
  assert.equal(html.indexOf('<b>App'), -1);
  assert.ok(html.indexOf('&lt;b&gt;App&lt;/b&gt;') !== -1 && html.indexOf('&lt;i&gt;') !== -1);
});

test('the watch line: what the watch shows, and how many of the slot\'s letters it takes', () => {
  assert.equal(cards.watchLine('AAPL <1%', 8, 19, ''), 'On the watch: <b>AAPL &lt;1%</b>, 8 of 19 letters.');
  assert.equal(cards.watchLine('AAPL', 4, 8, 'Cut to fit the slot.'),
    'On the watch: <b>AAPL</b>, 4 of 8 letters. Cut to fit the slot.');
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

test('Take out: the value, its tokens and one of the blanks that met there; the rest count one less', () => {
  assert.deepEqual(cards.takeOut('{1} {2} {3}', [A, B, C], 2), { text: '{1} {2}', values: [A, C] });
  assert.deepEqual(cards.takeOut('{2}: {1} ({2})', [A, B], 2), { text: ': {1} ()', values: [A] });
  assert.deepEqual(cards.takeOut('{1} {2}', [A, B], 1), { text: '{1}', values: [B] }, 'no blank at the start');
  assert.deepEqual(cards.takeOut('Lights', [A], 1), { text: 'Lights', values: [] }, 'one no token names');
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

test('the card\'s rows and watch line are drawn again in place, its field left as it is', () => {
  const rows = { innerHTML: '' };
  const watch = { innerHTML: '' };
  const host = { querySelector: (sel) => ({ '[data-vr="statusTopMid"]': rows, '[data-vw="statusTopMid"]': watch })[sel] || null };
  cards.refresh(host, cardFor('{1}', [chip('A')]));
  assert.ok(rows.innerHTML.indexOf('<span class="vn">A</span><span class="vv">42</span>') !== -1);
  assert.equal(watch.innerHTML, 'On the watch: <b>42</b>, 2 of 19 letters.');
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

test('the Values head\'s Add a value opens the holder\'s list and marks its field; greyed out, it opens nothing', () => {
  const on = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { add: { key: 'statusTopMidPluginValueAddPlugin', off: false } }));
  assert.ok(on.indexOf('<div class="subhdr grp vhead"><span>Values</span><button type="button" class="thr-btn" '
    + 'data-select="statusTopMidPluginValueAddPlugin" data-vadd="statusTopMid"><span>Add a value</span></button></div>') === 0);
  const off = cards.cardHtml(Object.assign(cardFor('{1}', [chip('A')]), { add: { key: 'statusTopMidPluginValueAddPlugin', off: true } }));
  assert.ok(off.indexOf('<button type="button" class="thr-btn" disabled aria-disabled="true"><span>Add a value</span>') !== -1);
  assert.equal(off.indexOf('data-select='), -1);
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

test('Add a value takes the caret of its field as it is pressed, once for a tap; a press elsewhere forgets it', () => {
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
  assert.equal(cards.takeCaret('statusTopMid'), 5, 'the caret as the tap began');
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
