'use strict';
// The header's popups, Support (support.js) and News (news.js), and the phone's Back
// (src/pkjs/config-ui/lib/back-steps.js): each popup open has a history entry, so Back closes it
// instead of leaving the settings page, and its × leaves the entry, which the page keeps for itself
// (the engine's base). Each is a window that holds the focus (src/pkjs/config-ui/lib/focus.js): a
// <dialog> opened with showModal(), which Escape closes. Both modules wire themselves into the page's header as they load, so this
// suite gives them a small one, and the page's base.
const test = require('node:test');
const assert = require('node:assert/strict');
const { installHistory, nextTap } = require('../../../src/pkjs/config-ui/test/fake-history.js');

/**
 * An element as the two modules use one: style, children, listeners and the tree calls.
 * @param {string} tag Its tag.
 * @returns {Object}
 */
function node(tag) {
  const listeners = {};
  const el = {
    tagName: String(tag).toUpperCase(), id: '', className: '', innerHTML: '', title: '', style: {}, children: [],
    parentNode: null, attrs: {},
    setAttribute(n, v) { el.attrs[n] = String(v); },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(el.attrs, n) ? el.attrs[n] : null; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
    dispatch(type, ev) { (listeners[type] || []).forEach((fn) => fn(ev)); },
    appendChild(c) { c.parentNode = el; el.children.push(c); return c; },
    insertBefore(c) { return el.appendChild(c); },
    removeChild(c) { el.children = el.children.filter((x) => x !== c); c.parentNode = null; return c; },
    querySelector() { return null; }
  };
  if (tag === 'dialog') {
    el.showModal = () => { el.open = true; };
    el.close = () => { el.open = false; };
  }
  return el;
}

const made = [];
// The document's own listeners (Escape's).
const page = node('document');
const hdr = node('div');
const title = node('h1');
hdr.querySelector = (sel) => (sel === 'h1' ? title : null);
global.document = {
  head: node('head'),
  body: node('body'),
  querySelector: (sel) => (sel === '.hdr' ? hdr : null),
  getElementById: (id) => (id === 'save' ? node('button') : null),
  addEventListener: (type, fn) => page.addEventListener(type, fn),
  removeEventListener: (type, fn) => page.removeEventListener(type, fn),
  createElement: (tag) => { const el = node(tag); made.push(el); return el; },
  createTextNode: (text) => ({ text })
};
global.INJECTED_USERDATA = { newsEndpoint: 'https://news.invalid/' };
// The page's window, with a history: back-steps.js keeps its entries there from its first require
// on (the two modules' own).
const phone = installHistory(global.window = {});
global.PConf = {};
require('../../../src/pkjs/page/notices/news.js');
require('../../../src/pkjs/page/settings/support.js');
// The page itself, as engine.js adds it: Back with nothing open lands on the page.
require('../../../src/pkjs/config-ui/lib/back-steps.js').add({ base: true, depth: () => 1, close() {} });

const pill = (id) => made.find((el) => el.id === id);
const popups = () => document.body.children;
/** A tap on a popup's × (the attribute its click handler looks for). */
const tapX = (popup, attr) => popup.dispatch('click', { target: { closest: (sel) => (sel === '[' + attr + ']' ? {} : null) } });

[['Support', 'bmcHint', 'data-bmc-close'], ['News', 'newsHint', 'data-news-close']].forEach(([name, id, x]) => {
  test(name + ': Back closes the popup, and its × leaves the entry for the page', async () => {
    await nextTap();
    pill(id).onclick();
    const popup = popups()[popups().length - 1];
    phone.land();
    assert.equal(popup.style.display, 'flex', 'the popup is up');
    assert.deepEqual([popup.tagName, popup.open], ['DIALOG', true], 'as a modal dialog: the page under it is inert');
    assert.ok(popup.innerHTML.indexOf(' id="' + popup.attrs['aria-labelledby'] + '">') !== -1, 'named by its title');
    assert.equal(phone.layers, 1, 'with an entry');
    phone.back();
    assert.equal(popup.style.display, 'none', 'Back closed it');
    assert.equal(popup.open, false, 'the dialog with it');
    assert.equal(phone.left, false, 'the settings page stays');
    await nextTap();
    pill(id).onclick();
    phone.land();
    assert.equal(phone.layers, 1);
    tapX(popup, x);
    phone.land();
    assert.equal(popup.style.display, 'none');
    assert.equal(phone.layers, 1, 'the × left the entry: no step');
  });

  test(name + ': Escape closes the popup, and only while it is open', async () => {
    await nextTap();
    let stopped = 0;
    const escape = () => page.dispatch('keydown', { key: 'Escape', preventDefault() { stopped += 1; } });
    pill(id).onclick();
    const popup = popups()[popups().length - 1];
    escape();
    assert.deepEqual([popup.style.display, popup.open, stopped], ['none', false, 1]);
    escape();
    assert.equal(stopped, 1, 'closed, it leaves the key alone');
  });
});
