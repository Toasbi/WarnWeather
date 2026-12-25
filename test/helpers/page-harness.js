// test/helpers/page-harness.js — boots the REAL generated settings page (the same
// concatenated bundle the phone loads) in a vm sandbox against a fake DOM, and hands
// back the live settings state plus the two hosts the engine delegates events to
// (#scroll and #modal). It lives here rather than being copied per test file: every
// caller drives the same boot path, and a drifted copy would leave one of them quietly
// booting something the page no longer is.
//
// Used by test/page/alerts/config-thresholds.test.js (threshold sheets: sliders, the inline
// scale-max editor) and test/page/theme/config-night-color-sheet.test.js (the dim-backlight colour
// sheet) — the two places where a control has to be exercised INSIDE the edit-sheet
// dialog, which renders outside #scroll and wires its own handlers — and by
// test/page/weather/config-provider-key-sheets.test.js (a weather provider's key sheet: a text
// field, its Test button and a hint's copy button inside the dialog), by
// test/page/weather/config-key-status.test.js and test/page/weather/config-radar-key-status.test.js (the key's
// status: the tab bar's dot and the Save button's confirm dialog, which needs `dialog`
// below), and by test/page/weather/config-radar-rainbow-options.test.js (the Rain radar's two Rainbow
// options, opened on and saved as radarProvider). The trigger stubs
// below also report the engine's in-place relabel after a text commit (`relabels`).
'use strict';
const assert = require('node:assert/strict');
const vm = require('vm');
const schema = require('../../src/pkjs/page/settings/schema.js');
const platformLib = require('../../src/pkjs/config-ui/lib/platform.js');
const { installHistory } = require('../../src/pkjs/config-ui/test/fake-history.js');
const build = require('../../src/pkjs/config-ui/scripts/build-page.js');
const configUi = require('../../src/pkjs/config-ui/index.js');
const { APP_FILES } = require('../../scripts/build-config-page.js');

// Every boot starts from the same page and the same schema, so each is made once per test file:
// the page as build-page.js builds it, before a boot's settings go in, for each list of app files
// and each way of building (PCONF_MINIFY); and the schema as the page's injected line writes it
// (config-ui/index.js inlineScriptShared, as createConfig keeps it for the phone). Each boot fills
// them in through build-page.js fillPreview, as the dev preview's page is.
const builtPages = {};
let schemaText = null;

/**
 * The page before its settings go in (build-page.js buildPage), built once for each list of app
 * files and each way of building.
 * @param {string[]} appFiles The app's page files.
 * @returns {string} The page.
 */
function builtPage(appFiles) {
  const key = JSON.stringify([appFiles, build.minifies()]);
  if (!Object.prototype.hasOwnProperty.call(builtPages, key)) { builtPages[key] = build.buildPage({ appFiles }); }
  return builtPages[key];
}

// A select trigger as engine.js renderSelectTrigger writes it; the groups the fake below
// reads and rewrites are 2 (the data-select key), 4 (the aria-label) and 6 (the label).
const TRIGGER_RE = /(<button type="button" class="sel-wrap" data-select=")([^"]*)(" aria-label=")([^"]*)("[^>]*><span>)([^<]*)(<\/span>)/g;
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** @param {string} s Markup. @returns {string} Its text, as the page escaped it (html.js esc). */
const unescHtml = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// A derived (hintFrom) hint as engine.js renderRow writes it; group 2 is its row key,
// group 4 its markup (no nested divs in any hint the harness drives).
const HINT_RE = /(<div class="hint" data-hint-for=")([^"]*)(">)([\s\S]*?)(<\/div>)/g;
// A card title that follows the settings (engine.js titleByAttr); group 2 is its section id,
// group 4 its text.
const TITLE_RE = /(<span class="ttl" data-title-by=")([^"]*)(">)([^<]*)(<\/span>)/g;

/** A DOM-element stub for the handful of nodes boot() touches.
 *
 * `querySelectorAll('.sel-wrap[data-select]')` answers one stub per select trigger in
 * the current markup — the engine's in-place relabel after a text commit
 * (relabelSelectTriggers). Its span-text / aria-label writes are spliced back into the
 * markup WITHOUT counting as an innerHTML write (they bump `relabels` instead), so a
 * test can tell an in-place relabel from a full re-render.
 *
 * `querySelectorAll('.hint[data-hint-for]')` likewise answers one stub per derived hint
 * — the engine's in-place hint repaint after a keyboard nudge on a range thumb
 * (repaintDerivedHints). Its innerHTML writes are spliced back the same way and bump
 * `hintRepaints`, not `writes`.
 *
 * `querySelectorAll('.ttl[data-title-by]')` answers one stub per card title that follows the
 * settings — the engine's in-place retitle after a text commit (retitleCards). Its
 * textContent writes are spliced back the same way and bump `retitles`.
 *
 * `focuses` counts focus() calls; `document.querySelector('#save')` answers the Save
 * button's stub, so a test can see the Save dialog hand focus back to it.
 *
 * With a layout (bootGeneratedPage's opts.layout), #scroll also answers what a link to a section
 * asks it (layoutQuery), and has a box and a scroll offset.
 * @param {string} id element id
 * @param {Object} fields what a test typed into a name field, by its selector
 * @param {?Object} [layout] where the tab body's parts sit (layoutOf), or none
 * @returns {Object} stub exposing addEventListener/dispatch + an innerHTML counter
 */
function makeEl(id, fields, layout) {
  let raw = '';
  const handlers = {};
  // The current markup match for one trigger, by its data-select key (null once gone).
  function findTrigger(key) {
    TRIGGER_RE.lastIndex = 0;
    let m;
    while ((m = TRIGGER_RE.exec(raw))) { if (unescHtml(m[2]) === key) { return m; } }
    return null;
  }
  // Rewrite one captured group of that trigger's markup in place.
  function splice(key, group, value) {
    const m = findTrigger(key);
    if (!m) { return; }
    const parts = m.slice(1);
    parts[group - 1] = value;
    raw = raw.slice(0, m.index) + parts.join('') + raw.slice(m.index + m[0].length);
    el.relabels += 1;
  }
  function triggerStub(key) {
    const span = {};
    Object.defineProperty(span, 'textContent', {
      get() { const m = findTrigger(key); return m ? unescHtml(m[6]) : ''; },
      set(v) { splice(key, 6, escHtml(v)); }
    });
    return {
      getAttribute(n) {
        if (n === 'data-select') { return key; }
        if (n === 'aria-label') { const m = findTrigger(key); return m ? unescHtml(m[4]) : null; }
        return null;
      },
      setAttribute(n, v) { if (n === 'aria-label') { splice(key, 4, escHtml(v)); } },
      querySelector(sel) { return sel === 'span' ? span : null; }
    };
  }
  // One derived-hint element, by its data-hint-for key.
  function findHint(key) {
    HINT_RE.lastIndex = 0;
    let m;
    while ((m = HINT_RE.exec(raw))) { if (unescHtml(m[2]) === key) { return m; } }
    return null;
  }
  function hintStub(key) {
    const stub = { getAttribute: n => (n === 'data-hint-for' ? key : null) };
    Object.defineProperty(stub, 'innerHTML', {
      get() { const m = findHint(key); return m ? m[4] : ''; },
      set(v) {
        const m = findHint(key);
        if (!m) { return; }
        raw = raw.slice(0, m.index) + m[1] + m[2] + m[3] + v + m[5] + raw.slice(m.index + m[0].length);
        el.hintRepaints += 1;
      }
    });
    return stub;
  }
  // One card title, by its section id.
  function findTitle(secId) {
    TITLE_RE.lastIndex = 0;
    let m;
    while ((m = TITLE_RE.exec(raw))) { if (unescHtml(m[2]) === secId) { return m; } }
    return null;
  }
  function titleStub(secId) {
    const stub = { getAttribute: n => (n === 'data-title-by' ? secId : null) };
    Object.defineProperty(stub, 'textContent', {
      get() { const m = findTitle(secId); return m ? unescHtml(m[4]) : ''; },
      set(v) {
        const m = findTitle(secId);
        if (!m) { return; }
        raw = raw.slice(0, m.index) + m[1] + m[2] + m[3] + escHtml(v) + m[5] + raw.slice(m.index + m[0].length);
        el.retitles += 1;
      }
    });
    return stub;
  }
  const el = {
    id, className: '', textContent: '', writes: 0, relabels: 0, hintRepaints: 0, retitles: 0, focuses: 0,
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    dispatch(type, ev) { (handlers[type] || []).forEach(fn => fn(ev)); },
    types() { return Object.keys(handlers); },
    // A name field the page reads back when OK is tapped (a dialog title's): what the test
    // typed into it (typeName), while the markup holds one.
    querySelector(sel) { return (layout && layoutQuery(layout, el, raw, sel)) || fieldStub(fields, sel, raw, el); },
    querySelectorAll(sel) {
      if (sel === '.ttl[data-title-by]') {
        const ids = [];
        TITLE_RE.lastIndex = 0;
        let t;
        while ((t = TITLE_RE.exec(raw))) { ids.push(unescHtml(t[2])); }
        return ids.map(titleStub);
      }
      if (sel === '.hint[data-hint-for]') {
        const hints = [];
        HINT_RE.lastIndex = 0;
        let h;
        while ((h = HINT_RE.exec(raw))) { hints.push(unescHtml(h[2])); }
        return hints.map(hintStub);
      }
      if (sel !== '.sel-wrap[data-select]') { return []; }
      const keys = [];
      TRIGGER_RE.lastIndex = 0;
      let m;
      while ((m = TRIGGER_RE.exec(raw))) { keys.push(unescHtml(m[2])); }
      return keys.map(triggerStub);
    },
    classList: { add() {}, remove() {}, contains() { return false; } },
    style: {},
    focus() { el.focuses += 1; }, getAttribute() { return null; }, setAttribute() {}, removeAttribute() {}
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return raw; },
    set(v) { raw = v; el.writes += 1; }
  });
  if (layout && id === 'scroll') {
    el.scrollTop = 0;
    el.getBoundingClientRect = () => ({ top: layout.top, bottom: layout.top + layout.height, height: layout.height,
      left: 0, right: layout.width, width: layout.width });
  }
  return el;
}

/**
 * A test's layout (opts.layout: {at: {[selector]: [top, height]}}, the tab body's parts by the selector
 * the page asks for them, in px from the top of the scrolled content) as the fake DOM reads it: #scroll
 * sits 56 px down a 360 x 600 px screen, and every focus() the layout's cards take is recorded.
 * @param {Object} given opts.layout.
 * @returns {{top: number, height: number, width: number, at: Object, focused: ?Object, rings: Object[]}}
 */
function layoutOf(given) {
  return { top: 56, height: 600, width: 360, at: given.at || {}, focused: null, rings: [] };
}

/**
 * What a section link asks the tab body (section-links.js revealSection), as a layout places it, while
 * the markup holds it: the tab's pinned header ('.pin'), whose box holds every card a test places (a
 * card past a pinThrough tab's .pin-scope is section-links.test.js's), and a section's card
 * ('[data-sec~="<id>"]', its header button or its title). A box is its place less the scroll offset;
 * focus() records what took it (layout.focused), the card's classes the rings.
 * @param {Object} layout layoutOf's.
 * @param {Object} host The host stub.
 * @param {string} raw Its markup.
 * @param {string} sel The selector asked for.
 * @returns {?Object} The stub, or null for one the layout doesn't answer.
 */
function layoutQuery(layout, host, raw, sel) {
  if (host.id !== 'scroll') { return null; }
  const box = (key) => {
    const [top, height] = layout.at[key] || [0, 0];
    const y = layout.top + top - host.scrollTop;
    return { top: y, bottom: y + height, height, left: 16, right: layout.width - 16, width: layout.width - 32 };
  };
  if (sel === '.pin') {
    return /<div class="pin(?: [^"]*)?">/.test(raw)
      ? { getBoundingClientRect: () => box('.pin'), parentNode: { contains: () => true } } : null;
  }
  const want = /^\[data-sec~="([^"]+)"\]$/.exec(sel);
  const re = /<div class="card[^"]*" data-sec="([^"]*)">/g;
  let m;
  while (want && (m = re.exec(raw))) {
    if (unescHtml(m[1]).split(' ').indexOf(want[1]) !== -1) { return cardStub(layout, raw, m, want[1], () => box(sel)); }
  }
  return null;
}

/**
 * A section's card, found at `m` in the markup: its header button (a folding card's) or its
 * title, what the markup right after its opening tag holds, each recording focus() as
 * {sec, part: 'header' | 'title' | 'card', text, tabindex}.
 * @param {Object} layout layoutOf's.
 * @param {string} raw The markup.
 * @param {Array} m The card's opening tag's match.
 * @param {string} sec The section's id asked for.
 * @param {function(): Object} box Its box.
 * @returns {Object} The stub.
 */
function cardStub(layout, raw, m, sec, box) {
  const head = raw.slice(m.index + m[0].length);
  const folds = /^<button class="cardHdr coll"[^>]*>[\s\S]*?<span class="ttl"[^>]*>([^<]*)<\/span>/.exec(head);
  const plain = /^<div class="cardHdr">[\s\S]*?<span class="ttl"[^>]*>([^<]*)<\/span>/.exec(head);
  const part = (name, tagName, text) => {
    const attrs = {};
    const attr = (n) => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null);
    return { tagName, setAttribute(n, v) { attrs[n] = String(v); }, getAttribute: attr,
      focus() { layout.focused = { sec, part: name, text, tabindex: attr('tabindex') }; } };
  };
  const card = Object.assign(part('card', 'DIV', null), {
    getBoundingClientRect: box,
    classList: { add(c) { layout.rings.push({ sec, cls: c }); }, remove() {}, contains() { return false; } },
    querySelector(sel) {
      if (sel === '.cardHdr.coll') { return folds ? part('header', 'BUTTON', unescHtml(folds[1])) : null; }
      if (sel === '.cardHdr .ttl') { return plain ? part('title', 'SPAN', unescHtml(plain[1])) : null; }
      return null;
    }
  });
  return card;
}

/**
 * A name field's stub, for a selector the test typed into (typeName) while the host's markup
 * holds that field: its value, and focus/select that count on the host.
 * @param {?Object} fields selector -> the text typed
 * @param {string} sel the selector asked for
 * @param {string} raw the host's markup
 * @param {Object} host the host stub (its `focuses` counter)
 * @returns {?Object} the field, null for none
 */
function fieldStub(fields, sel, raw, host) {
  if (!fields || !Object.prototype.hasOwnProperty.call(fields, sel)) { return null; }
  if (raw.indexOf(sel.replace(/^\[|\]$/g, '')) === -1) { return null; }
  return { value: fields[sel], focus() { host.focuses += 1; }, select() {},
    closest: (s) => (s === sel ? this : null) };
}

/**
 * A node the page builds itself (document.createElement: the screen editor's overlay,
 * screens-page.js): attributes, innerHTML, listeners it can be dispatched to, and the
 * children querySelector answers, made on first ask and kept per selector so a test reads
 * what the page wrote into them.
 * @param {string} tag Its tag name.
 * @returns {Object} The stub.
 */
function makeNode(tag) {
  const handlers = {};
  const attrs = {};
  const found = {};
  const node = {
    tagName: String(tag).toUpperCase(), id: '', innerHTML: '', textContent: '', scrollTop: 0, style: {},
    parentNode: null, children: [], value: '', focuses: 0,
    focus() { node.focuses += 1; },
    select() {},
    setSelectionRange() {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute(n, v) { attrs[n] = String(v); },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null; },
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    removeEventListener(type, fn) { handlers[type] = (handlers[type] || []).filter((f) => f !== fn); },
    dispatch(type, ev) { (handlers[type] || []).slice().forEach((fn) => fn(ev)); },
    // The types it has a listener for now.
    types() { return Object.keys(handlers).filter((t) => handlers[t].length); },
    appendChild(c) { c.parentNode = node; node.children.push(c); return c; },
    removeChild(c) { node.children = node.children.filter((x) => x !== c); c.parentNode = null; return c; },
    querySelector(sel) { return (found[sel] = found[sel] || makeNode('div')); }
  };
  return node;
}

/** Boot the real generated page in a vm sandbox with a fake DOM.
 * @param {Object} [cfg] stored settings to hydrate from (onboardingDone defaults to true)
 * @param {string} [platformName] Pebble platform for the injected env (default basalt)
 * @param {{userData: (Object|undefined), dialog: (boolean|undefined), history: (boolean|Object|undefined),
 *   env: (Object|undefined), header: (boolean|undefined), beforeBoot: (function(Object)|undefined),
 *   layout: (Object|undefined)}} [opts]
 *   `userData`: what the phone injects (default {}); `env`: what the phone adds to the platform's
 *   env (index.js: `plugins` where the Pebble app reads plugins); `dialog`: give #modal a native <dialog>'s
 *   showModal()/close()/open, so the Save button's confirm dialog can open (without it
 *   the page behaves like a webview with no <dialog>, and Save saves at once), and the same to
 *   every <dialog> the page makes (the screen editor, the city search); `history`: give
 *   the page a history as the Pebble app's WebView keeps it, and the phone's Back over it
 *   (config-ui/test/fake-history.js: the handle's `phone`; an object is installHistory's options,
 *   {activation: false} for a page no tap has reached yet; without it the page keeps no history
 *   entries); `header`: give the page its header (shell.html .hdr) and the document's head, so the
 *   modules that put a button in the header put it in (support.js's mug, warnings-panel.js's
 *   icon, in the group news.js builds: the header's '.news-hdr-left'); without it the page has
 *   no header and they put in nothing. `beforeBoot`: called with the page's global once its scripts
 *   ran, before it boots, for a test that stands in data a module holds or adds a hook of its own
 *   (PConf.hooks). `layout`: {at: {[selector]: [top, height]}}, where the tab body's
 *   parts sit, by the selector the page asks for them ('.pin', '[data-sec~="presets"]'), in px
 *   from the top of the scrolled content: #scroll then has a box and a scroll offset, and answers
 *   a link to a section with those parts while its markup holds them (layoutQuery); `focused` and
 *   `rings` say what took focus and which cards lit up. Without it the page finds none of them.
 * @returns {{S: Object, ctx: Object, scroll: Object, modal: Object, tabs: Object, window: Object, phone: ?Object,
 *   clickTab: function, openEditSheet: function, clickModalToggle: function,
 *   clickToggle: function, tapSegment: function, typeText: function, openSelect: function, openModalSelect: function,
 *   pickOption: function, tapLink: function, focused: function, rings: function,
 *   save: function, tapSave: function, saved: function, closed: function, asked: string[]}}
 *   `window` is the sandbox's global, for a test that stubs a browser API the page
 *   reads at call time (navigator.clipboard). `header` is the page's header (opts.header), else
 *   null. `asked` lists every selector the page asked the
 *   document for (a closing dialog's focus target among them).
 */
function bootGeneratedPage(cfg, platformName, opts) {
  opts = opts || {};
  if (schemaText === null) { schemaText = configUi.inlineScriptShared(schema); }
  const html = build.fillPreview(builtPage(APP_FILES), {
    schemaText, env: Object.assign(platformLib.computeEnv({ platform: platformName || 'basalt' }), opts.env || {}),
    // An installed, already-onboarded config: the real boot injects a seeded blob,
    // and without onboardingDone the first-run wizard would auto-open over the page
    // (wizard.js shouldShow). A caller can still pass onboardingDone: false.
    cfg: Object.assign({ onboardingDone: true }, cfg || { provider: 'dwd' }),
    userData: opts.userData
  });
  const src = html.match(/<script>([\s\S]*)<\/script>/)[1]
    .replace(/PConf\.engine\.boot\(\);\s*$/, '');   // boot explicitly, after wiring onReady
  const els = {};
  // What a test typed into a name field, by its selector (typeName).
  const fields = {};
  // The document's own listeners (the Screens card's ≡: its drag and arrow keys), and each with
  // the options it was added with (docListeners: whether a touch waits for it).
  const docHandlers = {};
  const docAdded = [];
  // Every selector the page asked the document for, in order (asked: e.g. the trigger a closing
  // dialog hands the focus back to).
  const asked = [];
  // The page's header, where the page's modules put their buttons (opts.header).
  const header = opts.header ? makeNode('div') : null;
  // Where the tab body's parts sit (opts.layout).
  const layout = opts.layout ? layoutOf(opts.layout) : null;
  const sandbox = { console, setTimeout, clearTimeout };
  sandbox.window = sandbox;
  sandbox.document = {
    getElementById(id) { return (els[id] = els[id] || makeEl(id, fields, layout)); },
    // The Save button; a name field in the page or the open dialog (the Your graphs card's).
    querySelector(sel) {
      asked.push(sel);
      if (sel === '#save') { return sandbox.document.getElementById('save'); }
      if (sel === '.hdr' && header) { return header; }
      return fieldStub(fields, sel, (els.scroll ? els.scroll.innerHTML : '') + (els.modal ? els.modal.innerHTML : ''),
        els.scroll || { focuses: 0 });
    },
    querySelectorAll(sel) { asked.push(sel); return []; },
    addEventListener(type, fn, opts) {
      (docHandlers[type] = docHandlers[type] || []).push(fn);
      docAdded.push({ type, fn, opts });
    },
    removeEventListener(type, fn) {
      docHandlers[type] = (docHandlers[type] || []).filter((f) => f !== fn);
      const at = docAdded.findIndex((l) => l.type === type && l.fn === fn);
      if (at !== -1) { docAdded.splice(at, 1); }
    },
    // The screen editor's overlay is built by the page and appended to the body.
    createElement(tag) {
      const node = makeNode(tag);
      if (tag === 'dialog' && opts.dialog) {
        node.open = false;
        node.showModal = () => { node.open = true; };
        node.close = () => { node.open = false; };
      }
      return node;
    },
    body: makeNode('body')
  };
  if (header) {
    // Where the header's modules put their styles.
    sandbox.document.head = makeNode('head');
    sandbox.document.createTextNode = (text) => ({ nodeValue: String(text) });
  }
  sandbox.navigator = {};
  sandbox.location = { href: '' };   // save() navigates to RETURN_TO + the saved blob
  const phone = opts.history ? installHistory(sandbox, opts.history === true ? undefined : opts.history) : null;
  if (opts.dialog) {
    const modal = sandbox.document.getElementById('modal');
    modal.open = false;
    modal.showModal = function () { modal.open = true; };
    modal.close = function () { modal.open = false; };
  }
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'generated-page.js' });
  let ready = null;
  /**
   * An overlay the page built on the body, by its id, while it is up.
   * @param {string} id Its id.
   * @returns {?Object} The node, or null.
   */
  function overlay(id) {
    return sandbox.document.body.children.find((c) => c.id === id) || null;
  }
  // A tap in the open dialog on an element its handler finds by `selector` (closest), carrying
  // `attr` = `value` where given: one of the header's buttons, a [data-confirm] button.
  function tapModal(selector, attr, value) {
    const t = { getAttribute: (n) => (attr && n === attr ? value : null), closest: sel => (sel === selector ? t : null) };
    els.modal.dispatch('click', { target: t });
  }
  sandbox.PConf.hooks.onReady(ctx => { ready = ctx; });   // the only handle on the live S
  if (opts.beforeBoot) { opts.beforeBoot(sandbox); }
  sandbox.PConf.engine.boot();
  assert.ok(ready, 'onReady ran (boot completed against the fake DOM)');
  return {
    S: ready.S,
    // The engine's ready context (the schema, ENV, render): what a page module's onReady gets.
    ctx: ready,
    scroll: els.scroll,
    modal: els.modal,
    tabs: els.tabs,
    window: sandbox,
    phone,
    asked,
    header,
    // Tap a tab, and one of its panes: 'setup', 'watchface:style'.
    clickTab(place) {
      const [tabId, paneId] = place.split(':');
      assert.ok(els.tabs.innerHTML.indexOf('data-tab="' + tabId + '"') !== -1, 'the tab ' + tabId + ' is offered');
      const t = { getAttribute: n => (n === 'data-tab' ? tabId : null), closest: sel => (sel === '[data-tab]' ? t : null) };
      els.tabs.dispatch('click', { target: t });
      if (paneId) { this.clickPane(tabId, paneId); }
    },
    // Tap a row's Edit button: opens that sheetId's edit sheet in #modal.
    openEditSheet(sheetId) {
      const t = {
        getAttribute: n => (n === 'data-edit-sheet' ? sheetId : null),
        closest: sel => (sel === '[data-edit-sheet]' ? t : null)
      };
      els.scroll.dispatch('click', { target: t });
      assert.ok(els.modal.innerHTML.length > 0, 'the edit sheet rendered into #modal');
    },
    // Bring a tab, or one of its panes, to the front and tap its row that opens a dialog (Setup ›
    // Data sources › Weather); answers the dialog's markup.
    openTabSheet(place, sheetId) {
      this.clickTab(place);
      this.openEditSheet(sheetId);
      return els.modal.innerHTML;
    },
    // Tap a row INSIDE the open dialog that opens another dialog (a nested one, ‹ back).
    openNestedSheet(sheetId) {
      assert.ok(els.modal.innerHTML.indexOf('data-edit-sheet="' + sheetId + '"') !== -1,
        sheetId + ' row is rendered in the open dialog');
      const t = {
        getAttribute: n => (n === 'data-edit-sheet' ? sheetId : null),
        closest: sel => (sel === '[data-edit-sheet]' ? t : null)
      };
      els.modal.dispatch('click', { target: t });
    },
    // The full-screen dialog's header: Done (keep the edits), ‹ (back to the parent,
    // keeping them) and × (close and put back every value it changed).
    doneDialog() { tapModal('[data-dlg-done]'); },
    backDialog() { tapModal('[data-dlg-back]'); },
    cancelDialog() { tapModal('[data-dlg-close]'); },
    // A dialog title that renames: its pencil, then OK (what typeName typed into the field);
    // Enter in the field and leaving it, as a browser reports them.
    renameDialog() { tapModal('[data-dlg-rename]'); },
    okRename() { tapModal('[data-dlg-rename-ok]'); },
    enterRename(text) {
      const inp = { value: text, closest: sel => (sel === '[data-dlg-rename-in]' ? inp : null) };
      els.modal.dispatch('keydown', { key: 'Enter', target: inp, preventDefault() {} });
    },
    leaveRename(text, to) {
      const inp = { value: text, closest: sel => (sel === '[data-dlg-rename-in]' ? inp : null) };
      els.modal.dispatch('focusout', { target: inp, relatedTarget: to || null });
    },
    // Escape in the open dialog (its native cancel).
    escapeDialog() { els.modal.dispatch('cancel', { preventDefault() {} }); },
    // Tap an element in the open dialog that its handler finds by `selector`, carrying `attr` =
    // `value` (a [data-date] row, a [data-confirm] button).
    tapModal,
    // Type into a name field the page reads back by its selector when OK is tapped (a dialog
    // title's '[data-dlg-rename-in]', the Your graphs card's '[data-gl-rename-in]').
    typeName(selector, text) { fields[selector] = text; },
    // Open every card's More options in a host ('scroll' or 'modal'), so rows behind it
    // render. Repeats until none is left closed (opening one can show another card).
    openAllMore(host) {
      const h = els[host || 'scroll'];
      const re = /data-more="([^"]+)" aria-expanded="false"/g;
      let m, guard = 0;
      while ((m = re.exec(h.innerHTML)) && guard++ < 50) {
        const id = unescHtml(m[1]);
        const t = { getAttribute: n => (n === 'data-more' ? id : null), closest: sel => (sel === '[data-more]' ? t : null) };
        h.dispatch('click', { target: t });
        re.lastIndex = 0;
      }
    },
    // Tap a '?' (data-info id) in a host: its info text shows (or hides again).
    toggleInfo(id, host) {
      const h = els[host || 'scroll'];
      assert.ok(h.innerHTML.indexOf('data-info="' + escHtml(id) + '"') !== -1, id + ' info button is rendered');
      const t = { getAttribute: n => (n === 'data-info' ? id : null), closest: sel => (sel === '[data-info]' ? t : null) };
      h.dispatch('click', { target: t });
    },
    // Tap a pane of the tab on screen (Watchface's Screens, Status bars, Graphs and Style).
    clickPane(tabId, paneId) {
      const v = tabId + ':' + paneId;
      assert.ok(els.scroll.innerHTML.indexOf('data-pane="' + v + '"') !== -1, v + ' pane is offered');
      const t = { getAttribute: n => (n === 'data-pane' ? v : null), closest: sel => (sel === '[data-pane]' ? t : null) };
      els.scroll.dispatch('click', { target: t });
    },
    // Flip a toggle rendered in the open edit sheet.
    clickModalToggle(key) {
      assert.ok(els.modal.innerHTML.indexOf('data-k="' + key + '"') !== -1,
        key + ' toggle is rendered in the open sheet');
      const t = {
        getAttribute: n => (n === 'data-k' ? key : null),
        closest: sel => (sel === '[data-toggle]' ? t : null)
      };
      els.modal.dispatch('click', { target: t });
    },
    // Flip a toggle rendered in the page (#scroll) — the engine's shared controlClick.
    clickToggle(key) {
      assert.ok(els.scroll.innerHTML.indexOf('data-k="' + key + '" data-toggle="1"') !== -1,
        key + ' toggle is rendered in the page');
      const t = {
        getAttribute: n => (n === 'data-k' ? key : null),
        closest: sel => (sel === '[data-toggle]' ? t : null)
      };
      els.scroll.dispatch('click', { target: t });
    },
    // Tap one segment of a segmented control (or one option of a radio), the engine's [data-v]
    // path, in the page or ('modal') the open sheet.
    tapSegment(key, value, where) {
      const host = where === 'modal' ? els.modal : els.scroll;
      assert.ok(host.innerHTML.indexOf('data-k="' + key + '" data-v="' + value + '"') !== -1,
        key + ' ' + value + ' is rendered in the ' + (where === 'modal' ? 'open sheet' : 'page'));
      const t = {
        getAttribute: n => (n === 'data-k' ? key : (n === 'data-v' ? value : null)),
        closest: sel => (sel === '[data-v]' ? t : null)
      };
      host.dispatch('click', { target: t });
    },
    // Type into a text field rendered in the page, or ('modal') the open dialog, and commit it,
    // the way a browser reports it: focusin, one input (S follows per keystroke), then change
    // (blur/Enter).
    typeText(key, value, where) {
      const host = where === 'modal' ? els.modal : els.scroll;
      assert.ok(host.innerHTML.indexOf('data-k="' + key + '"') !== -1,
        key + ' text field is rendered in the ' + (where === 'modal' ? 'open dialog' : 'page'));
      const inp = {
        value,
        getAttribute: n => (n === 'data-k' ? key : null),
        closest: sel => (sel === 'input[type=text]' ? inp : null)
      };
      ['focusin', 'input', 'change'].forEach(type => host.dispatch(type, { target: inp }));
    },
    // Tap a select trigger in the page: opens its option sheet in #modal.
    openSelect(key) {
      assert.ok(els.scroll.innerHTML.indexOf('data-select="' + key + '"') !== -1,
        key + ' select trigger is rendered in the page');
      const t = {
        getAttribute: n => (n === 'data-select' ? key : null),
        closest: sel => (sel === '[data-select]' ? t : null)
      };
      els.scroll.dispatch('click', { target: t });
    },
    // Tap a select row's trigger inside the open dialog: its options expand under it, so a
    // pick (pickOption) then leaves the dialog open, as a tap does on the phone.
    openModalSelect(key) {
      assert.ok(els.modal.innerHTML.indexOf('data-select="' + key + '"') !== -1, key + ' select is in the open dialog');
      const t = {
        getAttribute: n => (n === 'data-select' ? key : null),
        closest: sel => (sel === '[data-select]' ? t : null)
      };
      els.modal.dispatch('click', { target: t });
    },
    // Pick an option in a select sheet — the engine's #modal pick handler (sets the value,
    // runs the item's onChange, closes the sheet). An option the open list draws with the
    // select to pick next (data-select-next, data-select-keep) or a dialog to open
    // (data-select-sheet: engine.js renderSelectOptions) carries them too.
    pickOption(key, value) {
      const lit = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const drawn = new RegExp('data-select-pick="' + lit(value) + '" data-k="' + lit(key)
        + '"(?: data-select-next="([^"]*)")?( data-select-keep="1")?(?: data-select-sheet="([^"]*)")?')
        .exec(els.modal.innerHTML);
      const attrs = { 'data-k': key, 'data-select-pick': value,
        'data-select-next': drawn && drawn[1] !== undefined ? drawn[1] : null,
        'data-select-keep': drawn && drawn[2] ? '1' : null,
        'data-select-sheet': drawn && drawn[3] !== undefined ? unescHtml(drawn[3]) : null };
      const t = {
        getAttribute: n => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
        closest: sel => (sel === '[data-select-pick]' ? t : null)
      };
      els.modal.dispatch('click', { target: t });
    },
    // Tap a link to a place in a host, by its attributes (config-ui/lib/html.js placeAttrs:
    // data-goto-section, data-goto-tab or data-edit-sheet), as a Show me, a link in copy or a nav
    // row is tapped: each selector that names one of them finds the link.
    tapLink(attrs, host) {
      const t = { getAttribute: (n) => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
        closest: (sel) => (Object.keys(attrs).some((n) => sel === '[' + n + ']') ? t : null) };
      els[host || 'scroll'].dispatch('click', { target: t });
    },
    // With a layout (opts.layout): what took focus last ({sec, part, text, tabindex} for a card's
    // header button, title or the card), and each card lit up ({sec, cls}).
    focused() { return layout.focused; },
    rings() { return layout.rings; },
    // Tap a [data-action] button in a host (the Screens card's rows, + Add screen, a ✕,
    // Undo; the pinned watch's screens): the engine runs the action with its arg.
    tapAction(action, arg, host) {
      const h = els[host || 'scroll'];
      const t = { getAttribute: n => (n === 'data-action' ? action : (n === 'data-action-arg' ? (arg === undefined ? null
        : String(arg)) : null)), closest: sel => (sel === '[data-action]' ? t : null) };
      h.dispatch('click', { target: t });
    },
    // Dispatch an event to the document's own listeners (the Screens card's ≡, the editor's
    // Escape), e.g. { key: 'ArrowUp', target } for a key on a focused handle.
    docDispatch(type, ev) {
      (docHandlers[type] || []).slice().forEach((fn) => fn(ev));
    },
    // The document's listeners on now, each its type and the options it was added with (a
    // non-passive touchmove makes every touch on the page wait for the main thread).
    docListeners() {
      return docAdded.map((l) => ({ type: l.type, opts: l.opts }));
    },
    // An overlay the page built on the body (the screen editor, setup, the city search) by its
    // id, while it is up; else null.
    overlay,
    // The screen editor's overlay (screens-page.js), while it is open; else null.
    editor() {
      return overlay('screenEditor');
    },
    // Tap a [data-se] control in the open screen editor, by its attributes (data-se, data-j,
    // data-k, data-key, data-v; `disabled` for a disabled button).
    tapEditor(attrs) {
      const ed = this.editor();
      assert.ok(ed, 'the screen editor is open');
      const t = { disabled: Boolean(attrs.disabled), getAttribute: n => {
        const k = n.replace(/^data-/, '');
        return Object.prototype.hasOwnProperty.call(attrs, k) ? String(attrs[k]) : null;
      }, closest: sel => (sel === '[data-se]' ? t : null) };
      ed.dispatch('click', { target: t });
    },
    // Tap Revert, then its dialog's "Undo changes" (engine.js requestRevert); a page with no
    // <dialog> (opts.dialog off) reverts at once.
    revert() {
      sandbox.document.getElementById('revert').dispatch('click', {});
      if (els.modal.innerHTML.indexOf('data-confirm="action"') === -1) { return; }
      const btn = { getAttribute: (n) => (n === 'data-confirm' ? 'action' : null) };
      els.modal.dispatch('click', { target: { closest: (sel) => (sel === '[data-confirm]' ? btn : null) } });
    },
    // The settings as Save would store them, what Save and Revert compare (engine.js blobOf):
    // the normalized state through serialize, the page's own stamps (item.stamp) left out.
    stored() {
      const blob = sandbox.PConf.engine.serialize(ready.schema,
        sandbox.PConf.hooks.runNormalize(ready.S, ready.ENV), ready.ENV);
      (function dropStamps(node) {
        if (!node || typeof node !== 'object') { return; }
        if (Array.isArray(node)) { node.forEach(dropStamps); return; }
        if (node.stamp && node.messageKey) { delete blob[node.messageKey]; }
        Object.keys(node).forEach((k) => dropStamps(node[k]));
      })(ready.schema);
      return JSON.parse(JSON.stringify(blob));
    },
    // Tap Save: the submit hooks run, the state serializes, and after the toast delay the
    // page navigates to RETURN_TO ('#') + the encoded blob. Resolves with that blob.
    save() {
      els.save.dispatch('click', { target: els.save });
      return new Promise(resolve => setTimeout(() => {
        resolve(JSON.parse(decodeURIComponent(sandbox.location.href.slice(1))));
      }, 350));
    },
    // Tap Save and return at once: a confirm dialog may open in #modal instead of a save
    // (see `saved`).
    tapSave() {
      els.save.dispatch('click', { target: els.save });
    },
    // After the toast delay: the saved blob, or null when nothing navigated (no save).
    saved() {
      return new Promise(resolve => setTimeout(() => {
        const href = sandbox.location.href;
        resolve(href ? JSON.parse(decodeURIComponent(href.slice(1))) : null);
      }, 350));
    },
    // Whether the page closed itself without saving (the phone's Back with nothing to save,
    // Discard): RETURN_TO ('#') with nothing after it.
    closed() {
      return sandbox.location.href === '#';
    }
  };
}

module.exports = { bootGeneratedPage, unescHtml };
