'use strict';
// config-ui/lib/focus.js: the focused control found again once the page drew itself anew, and the
// page modules' windows (a <dialog> that holds the focus, closed by Escape, which hands the focus
// back). Over a small document of its own: elements with attributes, and the one kind of selector
// focus.js writes. The browser's own part (what showModal() makes inert) is the browser's.
const test = require('node:test');
const assert = require('node:assert/strict');
const focus = require('../lib/focus.js');

/**
 * An element: attributes, children, listeners, focus.
 * @param {string} tag Its tag.
 * @param {Object} [attrs] Its attributes.
 * @param {Object[]} [children] Its children.
 * @returns {Object}
 */
function el(tag, attrs, children) {
  const heard = {};
  const node = {
    tagName: tag.toUpperCase(), attributes: Object.entries(attrs || {}).map(([name, value]) => ({ name, value })),
    type: (attrs || {}).type, children: [], parentNode: null, scrollTop: 0, scrollLeft: 0, shown: true, options: [],
    getAttribute: (n) => (node.attributes.find((a) => a.name === n) || { value: null }).value,
    setAttribute(name, value) { node.attributes = node.attributes.filter((a) => a.name !== name).concat([{ name, value }]); },
    fill(list) { node.children = list; list.forEach((c) => { c.parentNode = node; }); },
    contains: (x) => { for (let n = x; n; n = n.parentNode) { if (n === node) { return true; } } return false; },
    all: () => node.children.reduce((out, c) => out.concat([c], c.all()), []),
    querySelectorAll: (sel) => node.all().filter((c) => matches(c, sel)),
    querySelector: () => node.all().find((c) => c.tagName === 'BUTTON') || null,
    getClientRects: () => (node.shown ? [{}] : []),
    focus(o) { node.options.push(o); document.activeElement = node; },
    addEventListener(t, fn) { (heard[t] = heard[t] || []).push(fn); },
    removeEventListener(t, fn) { heard[t] = (heard[t] || []).filter((f) => f !== fn); },
    dispatch(t, e) { (heard[t] || []).slice().forEach((fn) => fn(e)); },
    count: () => Object.values(heard).reduce((n, l) => n + l.length, 0)
  };
  node.fill(children || []);
  return node;
}

/**
 * Whether an element answers a tag[name="value"]… selector.
 * @param {Object} node The element. @param {string} sel The selector.
 * @returns {boolean}
 */
function matches(node, sel) {
  if (node.tagName.toLowerCase() !== sel.match(/^[a-z]+/)[0]) { return false; }
  return [...sel.matchAll(/\[([^=\]]+)="((?:[^"\\]|\\.)*)"\]/g)]
    .every((m) => node.getAttribute(m[1]) === m[2].replace(/\\(["\\])/g, '$1'));
}

/**
 * A <dialog>, as a browser with showModal() has it.
 * @param {Object[]} children Its children.
 * @returns {Object}
 */
function dialog(children) {
  const d = el('dialog', {}, children);
  d.open = false;
  d.showModal = () => { d.open = true; d.querySelector().focus(); };
  d.close = () => { d.open = false; };
  return d;
}

/**
 * A page holding these elements, as global.document.
 * @param {Object} t The test. @param {Object[]} children The body's children.
 * @returns {Object} The document.
 */
function page(t, children) {
  const body = el('body', {}, children), doc = el('document');
  const modal = { open: false };
  Object.assign(doc, { body, activeElement: body, modal, getElementById: (id) => (id === 'modal' ? modal : null) });
  global.document = doc;
  t.after(() => { delete global.document; });
  return doc;
}

/**
 * Escape, as the document hears it.
 * @param {Object} doc The document. @param {Object} [more] More of the event.
 * @returns {boolean} Whether the page took it.
 */
function escape(doc, more) {
  let taken = false;
  doc.dispatch('keydown', Object.assign({ key: 'Escape', preventDefault() { taken = true; } }, more));
  return taken;
}

test('a redraw keeps the focus on the control drawn in the place of the one that had it, and scrolls nothing', (t) => {
  const row = (k, on) => el('button', { 'data-k': k, 'data-v': 'a "b" \\c', class: on ? 'on' : '' });
  const host = el('div');
  const doc = page(t, [host]);
  host.fill([row('one'), row('two'), row('two')]);
  host.scrollTop = 40;
  host.children[2].focus();
  const was = focus.mark(focus.focused(), [el('div'), host]);
  host.fill([row('one'), row('two'), row('two', true)]);
  // A WebView that knows no preventScroll scrolls to it.
  const own = host.children[2].focus;
  let restoring = false;
  host.children[2].focus = (o) => { own(o); host.scrollTop = 0; host.scrollLeft = 7; restoring = focus.restoring(); };
  assert.equal(focus.back(was), true);
  assert.equal(doc.activeElement, host.children[2], 'the second of two alike, whatever its class says now');
  assert.deepEqual(host.children[2].options, [{ preventScroll: true }]);
  assert.deepEqual([host.scrollTop, host.scrollLeft], [40, 0], 'put back, a side at its start too');
  assert.deepEqual([restoring, focus.restoring()], [true, false], 'a control that acts on focus can tell');
  focus.back(was);
  assert.equal(host.children[2].options.length, 1, 'one that kept the focus is left alone');
});

test('nothing to go back to: a control gone, one hidden, one without a mark, one elsewhere, no focus', (t) => {
  const host = el('div'), other = el('div');
  page(t, [host, other]);
  const button = el('button', { 'data-k': 'x' });
  host.fill([button, el('button', { class: 'plain' })]);
  assert.equal(focus.focused(), null, 'the body has no focus to keep');
  const was = focus.mark(button, [host]);
  button.shown = false;
  assert.equal(focus.back(was), false, 'hidden');
  host.fill([]);
  assert.equal(focus.back(was), false, 'gone');
  assert.equal(focus.back(null), false);
  assert.equal(focus.mark(null, [host]), null);
  assert.equal(focus.mark(el('button', { class: 'plain' }), [host]), null, 'nothing says what it is');
  other.fill([button]);
  assert.equal(focus.mark(button, [host]), null, 'in no part drawn anew');
});

test('a text field is never focused again: that opens the phone\'s keyboard', (t) => {
  const field = el('input', { type: 'text', 'data-k': 'name' }), tick = el('input', { type: 'checkbox', 'data-k': 'on' });
  const area = el('textarea', { 'data-k': 'paste' }), text = el('div', { 'data-vt': '1' });
  text.isContentEditable = true;
  const host = el('div', {}, [field, tick, area, text]);
  page(t, [host]);
  [field, area, text].forEach((node) => assert.equal(focus.mark(node, [host]), null, node.tagName));
  assert.ok(focus.mark(tick, [host]));
});

test('a window: a named modal dialog, closed by Escape, the focus back on the control drawn in its opener\'s place', (t) => {
  const opener = () => el('button', { 'data-action': 'open', 'data-action-arg': '1' });
  const host = el('div', {}, [opener()]), win = dialog([el('button')]);
  const doc = page(t, [host, win]);
  host.children[0].focus();
  const away = () => {
    assert.equal(win.open, true, 'taken away before it closes, so the browser lays the page out once');
    host.fill([opener()]);
  };
  focus.open(win, 'ttl', () => focus.close(win, away));
  assert.equal(win.open, true, 'showModal(): the page under it is inert');
  assert.deepEqual(['role', 'aria-modal', 'aria-labelledby'].map(win.getAttribute), ['dialog', 'true', 'ttl']);
  assert.equal(focus.top(), win);
  assert.equal(escape(doc, { isComposing: true }), false, 'a word being composed keeps the key');
  assert.equal(escape(doc), true, 'taken: the browser closes nothing itself');
  assert.equal(win.open, false);
  assert.equal(focus.top(), null);
  assert.equal(doc.count() + win.count(), 0, 'no listener left');
  assert.equal(doc.activeElement, host.children[0], 'the one drawn as the window was taken away');
});

test('a dialog of the engine\'s over a window takes Escape first; of two windows, the last opened', (t) => {
  const one = dialog([el('button')]), two = dialog([el('button')]);
  const doc = page(t, [one, two]);
  const closed = [];
  focus.open(one, 'a', () => { closed.push('one'); focus.close(one, () => {}); });
  doc.modal.open = true;
  assert.equal(escape(doc), false);
  doc.modal.open = false;
  focus.open(two, 'b', () => { closed.push('two'); focus.close(two, () => {}); });
  escape(doc);
  escape(doc);
  assert.deepEqual(closed, ['two', 'one']);
});

test('a close the browser asks for closes one layer; a window with one left shows again', (t) => {
  const win = dialog([el('button')]);
  page(t, [win]);
  let layers = 3, prevented = 0;
  focus.open(win, 'ttl', () => { layers -= 1; if (!layers) { focus.close(win, () => {}); } });
  win.dispatch('cancel', { target: win, preventDefault() { prevented += 1; } });
  assert.deepEqual([layers, prevented, win.open], [2, 1, true]);
  // One that cannot be stopped: the browser closes the dialog, and that close is the one that counts.
  win.dispatch('cancel', { target: win, cancelable: false, preventDefault() {} });
  assert.equal(layers, 2);
  win.open = false;
  win.dispatch('close', { target: win });
  assert.deepEqual([layers, win.open], [1, true], 'shown again, one layer down');
  win.open = false;
  win.dispatch('close', { target: win });
  assert.deepEqual([layers, win.open, focus.top()], [0, false, null]);
});

test('without showModal: the plain box takes the role, the focus and Escape', (t) => {
  const win = el('dialog', {}, [el('button')]);
  const doc = page(t, [win]);
  focus.open(win, 'ttl', () => focus.close(win, () => {}));
  assert.equal(win.getAttribute('role'), 'dialog');
  assert.equal(doc.activeElement, win.children[0]);
  assert.equal(escape(doc), true);
  assert.equal(focus.top(), null);
});
