// src/pkjs/config-ui/lib/focus.js — where the keyboard is on the page. ES5 (README "ES5 constraint").
//
// The page draws itself anew by writing innerHTML, which takes the focused control away and leaves
// the focus on <body>: a keyboard or a screen reader starts over at the top of the page. So whoever
// draws notes the focused control first (mark) and focuses the one drawn in its place after (back).
//
// And a page module's own window over the page (the screen editor, the News and Support popups, the
// city search) is a native <dialog>, as the engine's own (#modal) is: open shows it with showModal(),
// which leaves everything under it out of the keyboard's reach, and close hands the focus back to the
// control that opened it. A WebView without showModal keeps the window as the plain box over the page
// it was, with its role, its Escape and the focus in it.
// A leaf: loaded before ui.js in the page concat (build-page.js LIB_PAGE_FILES); required under Node.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};

(function () {
  // The windows open now, the top one last: {el, opener, unwire}.
  var windows = [];
  // Whether the page is putting the focus somewhere itself now (quiet).
  var moving = false;

  /** @returns {?Object} The element with the focus, null for none (or only <body>). */
  function focused() {
    var el = typeof document !== 'undefined' ? document.activeElement : null;
    return el && el !== document.body ? el : null;
  }

  /**
   * Whether the user types in an element: a text field, a search box, a text of its own. A render
   * would take its caret and the phone's keyboard away, and focusing it opens the keyboard.
   * @param {?Object} el The element with the focus.
   * @returns {boolean}
   */
  function typesIn(el) {
    var type = el && el.tagName === 'INPUT' ? String(el.type || 'text').toLowerCase() : '';
    return Boolean(el) && (el.isContentEditable === true || el.tagName === 'TEXTAREA'
      || /^(text|search|number|email|url|tel|password)$/.test(type));
  }

  /**
   * The selector that finds an element again once it is drawn anew: its tag with its id and its
   * data-* attributes, which say what a tap on it does. A class or an aria-* attribute says how it
   * is now, and changes.
   * @param {Object} el The element.
   * @returns {string} The selector, '' for an element with neither.
   */
  function selectorOf(el) {
    var list = el.attributes || [], out = '', i, name;
    for (i = 0; i < list.length; i++) {
      name = list[i].name;
      if (name === 'id' || name.indexOf('data-') === 0) {
        out += '[' + name + '="' + String(list[i].value).replace(/["\\]/g, '\\$&').replace(/\n/g, '\\a ') + '"]';
      }
    }
    return out ? el.tagName.toLowerCase() + out : '';
  }

  /**
   * Note a control, to find it again after a redraw (back).
   * @param {?Object} el The control; null for none.
   * @param {Array<?Object>} [hosts] The parts of the page drawn anew: a control in none of them is
   *   not noted. The whole page when left out.
   * @returns {?{host: Object, selector: string, at: number}} The note (at: its place among the
   *   elements the selector finds), null for a control that cannot be found again or one the user types in
   *   (typesIn): a redraw never opens the phone's keyboard.
   */
  function mark(el, hosts) {
    var i, host, selector, all;
    if (!el || typesIn(el)) { return null; }
    hosts = hosts || [document.body];
    for (i = 0; i < hosts.length; i++) {
      host = hosts[i];
      if (!host || !host.contains || !host.querySelectorAll || !host.contains(el)) { continue; }
      selector = selectorOf(el);
      if (!selector) { return null; }
      all = Array.prototype.slice.call(host.querySelectorAll(selector));
      return { host: host, selector: selector, at: Math.max(0, all.indexOf(el)) };
    }
    return null;
  }

  /**
   * Focus an element where it is: nothing scrolls to it. A WebView that does not know
   * preventScroll scrolls, and is put back.
   * @param {?Object} el The element; null does nothing.
   * @returns {boolean} Whether there was one.
   */
  function quiet(el) {
    var boxes = [], node, i;
    if (!el || !el.focus) { return false; }
    for (node = el.parentNode; node; node = node.parentNode) {
      boxes.push({ node: node, top: node.scrollTop, left: node.scrollLeft });
    }
    moving = true;
    try { el.focus({ preventScroll: true }); } finally { moving = false; }
    for (i = 0; i < boxes.length; i++) {
      if (boxes[i].node.scrollTop !== boxes[i].top) { boxes[i].node.scrollTop = boxes[i].top; }
      if (boxes[i].node.scrollLeft !== boxes[i].left) { boxes[i].node.scrollLeft = boxes[i].left; }
    }
    return true;
  }

  /**
   * Whether a focus event comes from the page putting the focus back (quiet), not from the user: for
   * a control that acts as the keyboard reaches it.
   * @returns {boolean}
   */
  function restoring() { return moving; }

  /**
   * Focus the control drawn in a noted one's place (mark), unless it still has the focus.
   * @param {?{host: Object, selector: string, at: number}} noted The note, null for none.
   * @returns {boolean} False where there is no such control any more, or it is hidden.
   */
  function back(noted) {
    var all, el;
    if (!noted) { return false; }
    all = noted.host.querySelectorAll(noted.selector);
    el = all[noted.at] || all[0];
    if (!el || (el.getClientRects && !el.getClientRects().length)) { return false; }
    return el === focused() || quiet(el);
  }

  /** @returns {?Object} The window on top of the page, null for none open. */
  function top() {
    return windows.length ? windows[windows.length - 1].el : null;
  }

  /**
   * Open a page module's window, an element made as a <dialog class="ui-win"> (shell.html) that is
   * on the page with its first control drawn, which takes the focus. Escape, and a close the phone
   * asks a <dialog> for, run `close`, which closes one layer of it, as the phone's Back does
   * (back-steps.js: the caller's own part).
   * @param {Object} el The window.
   * @param {string} titleId The id of its title, which names it.
   * @param {function(): void} close Closes its top layer.
   * @returns {void}
   */
  function open(el, titleId, close) {
    var entry = { el: el, opener: mark(focused()) };
    /**
     * Whether this window is what the keyboard is in: the last one opened, no dialog of the
     * engine's over it.
     * @returns {boolean}
     */
    var onTop = function () {
      var modal = document.getElementById('modal');
      return top() === el && !(modal && modal.open);
    };
    // Escape as the key it is, ahead of the browser's own close: asked for twice without a tap
    // between, Chromium closes a <dialog> without asking (onClosed), which flickers.
    var onKey = function (e) {
      if ((e.key !== 'Escape' && e.keyCode !== 27) || e.isComposing || !onTop()) { return; }
      e.preventDefault();
      close();
    };
    var onCancel = function (e) {
      // One that cannot be kept from closing the <dialog> is onClosed's.
      if (e.target !== el || e.cancelable === false) { return; }
      e.preventDefault();
      close();
    };
    // A <dialog> may close by itself (Chromium lets a second close request without a tap between
    // through): the window closes a layer as asked, and shows again while it has one left.
    var onClosed = function () {
      if (el.open || windows.indexOf(entry) === -1) { return; }
      close();
      if (windows.indexOf(entry) !== -1) { el.showModal(); }
    };
    entry.unwire = function () {
      document.removeEventListener('keydown', onKey);
      el.removeEventListener('cancel', onCancel);
      el.removeEventListener('close', onClosed);
    };
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', titleId);
    document.addEventListener('keydown', onKey);
    el.addEventListener('cancel', onCancel);
    el.addEventListener('close', onClosed);
    windows.push(entry);
    if (typeof el.showModal === 'function') { el.showModal(); } else { quiet(el.querySelector('button, input, a[href]')); }
  }

  /**
   * Close a window (open) and hand the focus back to the control that opened it.
   * @param {Object} el The window.
   * @param {function(): void} takeAway Hides the window or takes it off the page, and draws the page
   *   under it where it changed: the focus goes to what is drawn then.
   * @returns {void}
   */
  function close(el, takeAway) {
    var opener = null, i;
    for (i = windows.length - 1; i >= 0; i--) {
      if (windows[i].el === el) {
        opener = windows[i].opener;
        windows[i].unwire();
        windows.splice(i, 1);
      }
    }
    // Taken away before its <dialog> closes: the other way round the browser lays the whole page out twice.
    takeAway();
    if (el.open && el.close) { el.close(); }
    back(opener);
  }

  PConf.focus = { focused: focused, typesIn: typesIn, mark: mark, back: back, quiet: quiet, restoring: restoring, open: open, close: close, top: top };
  if (typeof module !== 'undefined' && module.exports) { module.exports = PConf.focus; }
})();
