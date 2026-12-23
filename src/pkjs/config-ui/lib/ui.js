// src/pkjs/config-ui/lib/ui.js — the page's shared parts: one builder for each piece that more
// than one place draws, so a tab's rows, a block's list, a dialog and the screen editor read the
// same (the owner's ask, 2026-11-09: no copies of a part in the pages, the part in the engine).
// The red arrow of anything that opens a screen of its own, the red ▸/▾ of anything that folds
// open in place, Delete (the last thing under what it deletes), the Undo after it and the timer
// that takes it away, a list's New row, a list's row that opens something and its ×, a chip, a
// dropdown, an Edit button, the pencil that renames, the name field with its OK, a note, the line
// icons, the header of a full-screen view (a dialog's, the screen editor's) and the header of a
// popup over the page (News, Support); the one way a page module puts its own styles on the
// page (style); what a sideways swipe is (swipeStep); the part of the page that can be read now
// (layer), and the page's one live region in it, which tells a screen reader what a tap did
// (announce).
// Markup here, the look in shell.html (the .ui-* rules, and the engine's .chev and .dlg-* rules
// these parts share). A leaf over html.js (esc): loaded after it and before engine.js in the
// page concat (build-page.js LIB_PAGE_FILES); engine.js draws its nav rows, its folding cards,
// its dropdowns, its Edit buttons, its dialogs' headers and their Delete with it, and an app's
// page modules draw theirs with it.
// Dual-context like the other lib files: PConf bridge in the concatenated page/test bundle,
// module.exports under Node.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};
(function () {
  var esc = ((typeof require !== 'undefined') ? require('./html.js') : PConf.html).esc;
  // The windows a page module opened over the page (layer).
  var focus = (typeof require !== 'undefined') ? require('./focus.js') : PConf.focus;

  // The line icons, 24-unit paths stroked in the text colour (.ui-ic).
  var ICONS = {
    plus: 'M12 5v14M5 12h14',
    pen: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    x: 'M6 6l12 12M18 6L6 18',
    grip: 'M5 8.5h14M5 12h14M5 15.5h14',
    swap: 'M5 8h13M14 4.5L18 8l-4 3.5M19 16H6M10 12.5L6 16l4 3.5',
    prev: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7'
  };

  /**
   * A tag's attributes from a map: each value escaped, true for a bare attribute, null, undefined
   * and false left out.
   * @param {?Object} map Attribute name → value.
   * @returns {string} ' name="value"…' ('' for none)
   */
  function attrs(map) {
    var out = '', k, v;
    for (k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) { continue; }
      v = map[k];
      if (v === null || v === undefined || v === false) { continue; }
      out += v === true ? ' ' + k : ' ' + k + '="' + esc(String(v)) + '"';
    }
    return out;
  }

  /**
   * A line icon, in the text colour around it.
   * @param {string} name One of ICONS' names.
   * @returns {string} SVG markup ('' for an unknown name)
   */
  function icon(name) {
    if (!ICONS[name]) { return ''; }
    return '<svg class="ui-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + ICONS[name]
      + '"/></svg>';
  }

  /**
   * The red arrow at the end of anything that opens a screen of its own: a nav row (engine
   * chevronRow), a list's row (the Screens card, Your status bars).
   * @returns {string} Markup
   */
  function navArrow() {
    return '<span class="chev nav" aria-hidden="true">&#8250;</span>';
  }

  /**
   * The red ▸ of anything that folds open in place, ▾ while it is open: a collapsible card's
   * header (engine cardHeaderHtml). What it opens says aria-expanded on the button that carries
   * it.
   * @param {boolean} open Whether it is open.
   * @returns {string} Markup
   */
  function foldChev(open) {
    return '<span class="chev fold" aria-hidden="true">' + (open ? '&#9662;' : '&#9656;') + '</span>';
  }

  /**
   * Delete: the last thing under what it deletes, outside its cards, centred in the accent (a
   * dialog's delete item, engine buildCards; the screen editor's Delete screen; Graphs' Delete).
   * @param {string} label What it says ("Delete status bar").
   * @param {Object} at Its attributes (what a tap does: data-action, data-se, …).
   * @returns {string} Markup
   */
  function deleteButton(label, at) {
    return '<button type="button" class="ui-del"' + attrs(at) + '>' + esc(label) + '</button>';
  }

  /**
   * The Undo after a delete, in the list the thing went from, for as long as its flash lasts.
   * @param {string} text What went ("Flick 1 deleted.").
   * @param {Object} at Undo's attributes.
   * @returns {string} Markup
   */
  function undoToast(text, at) {
    return '<div class="ui-toast" role="status"><span>' + esc(text) + '</span>'
      + '<button type="button" class="ui-undo"' + attrs(at) + '>Undo</button></div>';
  }

  /**
   * A list's New row at its foot: the plus and what it makes in the accent, how many there are
   * on the right (a note too long for the row wraps there, the words stay on one line).
   * @param {string} label What it makes ("New status bar").
   * @param {string} note How many there are ("4 of 6 status bars"), '' for nothing.
   * @param {Object} at Its attributes.
   * @returns {string} Markup
   */
  function newRow(label, note, at) {
    return '<button type="button" class="ui-row ui-new"' + attrs(at) + '>' + icon('plus') + '<span class="ui-n">'
      + esc(label) + '</span>' + (note ? '<span class="ui-d">' + esc(note) + '</span>' : '') + '</button>';
  }

  /**
   * A list's row that opens something of its own (a picker, a dialog): its name, the line under
   * it and the red arrow, then the × that takes it out of the list where it can go (the Weather
   * dialog's Other sources). The rows' wrapper carries role="list".
   * @param {{name: string, line: string, at: Object, x: ?Object, accent: (boolean|undefined)}} o
   *   The name; the line under it ('' for none); what a tap on the row does (its attributes);
   *   the ×'s attributes, its aria-label among them (null: no ×); whether the line is in the
   *   accent (something the row asks for: a value without a source).
   * @returns {string} Markup
   */
  function listRow(o) {
    return '<div class="ui-row ui-item" role="listitem"><button type="button" class="ui-open"' + attrs(o.at) + '>'
      + '<span class="ui-txt"><span class="ui-n">' + esc(o.name) + '</span>'
      + (o.line ? '<span class="ui-d' + (o.accent ? ' txt-acc' : '') + '">' + esc(o.line) + '</span>' : '') + '</span>'
      + navArrow() + '</button>' + (o.x ? xButton(o.x) : '') + '</div>';
  }

  /**
   * The × that takes a row out of its list, at the row's end: a list row's (listRow) and a row of
   * pickers' (a plugin countdown's time range).
   * @param {Object} at Its attributes, its aria-label among them (what it removes).
   * @returns {string} Markup
   */
  function xButton(at) {
    return '<button type="button" class="ui-x"' + attrs(at) + '>' + icon('x') + '</button>';
  }

  /**
   * A chip: an Add chip (the screen editor's Add row: the plus in the accent before what it
   * adds) or a toggle chip (Graphs' Show on: on, tinted and ticked). Its group carries the
   * caption (a .ui-cap) and the role. A disabled chip takes no tap; a dim one looks greyed out
   * and is marked so (aria-disabled) but still takes a tap (the screen editor's graph chip that
   * says why it cannot be added).
   * @param {string} label What it says.
   * @param {Object} at Its attributes (what a tap does, aria-pressed, aria-disabled, disabled).
   * @param {{icon: ?string, on: boolean, dim: boolean}} [o] An icon before the label, whether it
   *   is on, and whether it looks greyed out.
   * @returns {string} Markup
   */
  function chip(label, at, o) {
    var opt = o || {};
    var all = opt.dim ? Object.assign({}, at, { 'aria-disabled': 'true' }) : at;
    return '<button type="button" class="ui-chip' + (opt.on ? ' on' : '') + (opt.dim ? ' dim' : '') + '"' + attrs(all) + '>'
      + (opt.icon ? icon(opt.icon) : '') + esc(label) + '</button>';
  }

  /**
   * A dropdown: what is picked, then the ▾ that says a tap opens its picker (an engine select's
   * trigger; the screen editor's Rows and Size).
   * @param {string} label What it shows.
   * @param {Object} at Its attributes (what a tap does, its accessible name, aria-haspopup).
   * @param {string} [picture] Its picture's markup, before the label (the icon a select of
   *   pictures shows); an <i>, so the engine's relabel finds the label as the button's first span.
   * @returns {string} Markup
   */
  function dropdown(label, at, picture) {
    return '<button type="button" class="sel-wrap"' + attrs(at) + '>'
      + (picture ? '<i class="sel-pic" aria-hidden="true">' + picture + '</i>' : '') + '<span>' + esc(label)
      + '</span><i class="sel-chev"></i></button>';
  }

  /**
   * An Edit button: the outlined text button beside a value that opens what changes it (an
   * engine row's edit sheet).
   * @param {string} label What it says ("Edit").
   * @param {Object} at Its attributes (what a tap does, its accessible name).
   * @returns {string} Markup
   */
  function editButton(label, at) {
    return '<button type="button" class="thr-btn"' + attrs(at) + '><span>' + esc(label) + '</span></button>';
  }

  /**
   * A spinner: a ring that turns while something loads (a fade where the phone asks for less
   * motion). It says nothing to a screen reader: what holds it says what loads.
   * @returns {string} Markup
   */
  function spinner() {
    return '<span class="spin" aria-hidden="true"></span>';
  }

  /**
   * An Edit button that waits: a spinner in the button's place while what it opens is still
   * loading, which can't be pressed. A render puts the Edit button back once it has loaded.
   * @param {string} name What it says to a screen reader ("Edit, loading your plugins").
   * @returns {string} Markup
   */
  function waitButton(name) {
    return '<button type="button" class="thr-btn wait" disabled aria-busy="true" aria-label="' + esc(name) + '">'
      + spinner() + '</button>';
  }

  /**
   * The pencil that renames something, after its name.
   * @param {string} name The name it renames (said to a screen reader).
   * @param {Object} at Its attributes.
   * @returns {string} Markup
   */
  function penButton(name, at) {
    return '<button type="button" class="ui-pen"' + attrs(at) + ' aria-label="Rename ' + esc(name) + '">'
      + icon('pen') + '</button>';
  }

  /**
   * A name being typed, OK beside it (in the place of the name it renames, and of Done).
   * @param {{at: Object, okAt: Object, label: string, maxlength: number, placeholder: string,
   *   value: string}} o The field's attributes, OK's, the field's accessible name, its length
   *   cap, what it says empty and the name it opens on.
   * @returns {string} Markup
   */
  function renameField(o) {
    return '<input type="text" class="ui-rn-in"' + attrs(o.at) + ' maxlength="' + (Number(o.maxlength) || 40)
      + '" autocomplete="off" aria-label="' + esc(o.label) + '" placeholder="' + esc(o.placeholder || '')
      + '" value="' + esc(o.value) + '"><button type="button" class="dlg-done"' + attrs(o.okAt) + '>OK</button>';
  }

  /**
   * A note about what shows (nothing on a screen yet, why a move went back), in the page's
   * info look.
   * @param {string} text Plain text.
   * @returns {string} Markup
   */
  function note(text) {
    return '<div class="ui-note" role="status">' + esc(text) + '</div>';
  }

  /**
   * A full-screen view's header (an engine dialog's, the screen editor's): the way out on the
   * left, the kicker over the title with the pencil after it and what else rides it, Done on
   * the right. While renamed the title is a name field with OK in Done's place, the title
   * kept for assistive tech as the view's label. The title carries ssel-modal-ttl, so a
   * dialog's aria-labelledby finds it like every sheet's.
   * @param {{titleId: string, title: string, titleHtml: string, kicker: string,
   *   way: {glyph: string, label: string, at: Object}, pen: ?Object, afterTitle: string,
   *   done: ?Object, rename: ?Object}} o titleHtml the title as markup (its '?' glued on;
   *   the escaped title when absent); way the way out (× closes and discards, ‹ goes back
   *   keeping the changes); pen the pencil's attributes (null: no rename); done Done's
   *   attributes (null: none, a view that only picks); rename the name field (renameField's
   *   o) while it is renamed, else null.
   * @returns {string} Markup
   */
  function header(o) {
    var way = '<button type="button" class="dlg-x"' + attrs(o.way.at) + ' aria-label="' + esc(o.way.label) + '">'
      + o.way.glyph + '</button>';
    if (o.rename) {
      return '<div class="dlg-hdr renaming">' + way + '<span class="ssel-modal-ttl sr-only" id="' + esc(o.titleId) + '">'
        + esc(o.title) + '</span>' + renameField(o.rename) + '</div>';
    }
    return '<div class="dlg-hdr">' + way + '<div class="dlg-ttlwrap">'
      + (o.kicker ? '<span class="dlg-kick">' + esc(o.kicker) + '</span>' : '')
      + '<span class="dlg-ttlline"><span class="ssel-modal-ttl dlg-ttl" id="' + esc(o.titleId) + '">'
      + (o.titleHtml !== undefined ? o.titleHtml : esc(o.title)) + '</span>'
      + (o.pen ? penButton(o.title, o.pen) : '') + (o.afterTitle || '') + '</span></div>'
      + (o.done ? '<button type="button" class="dlg-done"' + attrs(o.done) + '>Done</button>' : '') + '</div>';
  }

  /**
   * A popup's header (the News and Support popups): its title, which names the popup by its id, the × that closes it on the
   * right. The popup is a .ui-pop over the page holding a .ui-pop-card; it closes on a tap on
   * the × or on the dimmed page (each popup wires its own close attribute).
   * @param {string} title Plain text.
   * @param {string} titleId The title's id (focus.js open).
   * @param {Object} closeAt The ×'s attributes (what a tap does).
   * @returns {string} Markup
   */
  function popupHeader(title, titleId, closeAt) {
    return '<div class="ui-pop-hdr"><h2 id="' + esc(titleId) + '">' + esc(title) + '</h2><button type="button" class="ui-pop-x"' + attrs(closeAt)
      + ' aria-label="Close">&#10005;</button></div>';
  }

  /**
   * Show a message for a while (an Undo, why a move went back): kept in its box, which a
   * repaint draws from, and taken away after ms, a repaint after it.
   * @param {{v: *, t: *}} box Where it is kept, and its timer.
   * @param {*} v The message.
   * @param {number} ms How long it stays.
   * @param {function(): void} repaint What draws it.
   * @returns {void}
   */
  function flash(box, v, ms, repaint) {
    box.v = v;
    if (box.t) { clearTimeout(box.t); }
    box.t = setTimeout(function () {
      box.v = null;
      box.t = null;
      repaint();
    }, ms);
  }

  /**
   * A message gone before its time: the message and its timer.
   * @param {{v: *, t: *}} box Its box.
   * @returns {void}
   */
  function unflash(box) {
    box.v = null;
    if (box.t) { clearTimeout(box.t); box.t = null; }
  }

  /**
   * A page module's own styles, put on the page once: a <style> of this id in the head, unless
   * the page has one of it already. Nothing without a document and its head (Node draws the
   * markup only).
   * @param {string} id The style element's id.
   * @param {string} css Its rules.
   * @returns {boolean} Whether the page has them now.
   */
  function style(id, css) {
    if (typeof document === 'undefined' || !document.getElementById || !document.head) { return false; }
    if (!document.getElementById(id)) {
      var el = document.createElement('style');
      el.id = id;
      el.textContent = css;
      document.head.appendChild(el);
    }
    return true;
  }

  /** The shortest swipe, in px across (swipeStep). */
  var SWIPE_PX = 40;

  /**
   * Whether a touch was a sideways swipe, and which way (the setup's picker, the presets' switcher):
   * one that moved SWIPE_PX across at least, and half again as far across as up or down. A shorter
   * move is a tap, and one more up or down than across scrolls the page.
   * @param {?{x: number, y: number}} from Where the touch went down (its clientX and clientY), null
   *   for a touch that may be no swipe (two fingers, in a field).
   * @param {?{clientX: number, clientY: number}} to Where it lifted (the touchend's changedTouches[0]).
   * @returns {number} 1 for a swipe to the left (on to the next), -1 for one to the right (back to the
   *   one before), 0 for none.
   */
  function swipeStep(from, to) {
    var dx, dy;
    if (!from || !to) { return 0; }
    dx = to.clientX - from.x;
    dy = to.clientY - from.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(dy)) { return 0; }
    return dx < 0 ? 1 : -1;
  }

  /**
   * The part of the page that can be read and reached now: the open dialog (#modal), which
   * showModal() leaves the only one (everything outside it is inert), else a page module's window
   * (focus.js open), else the body. Where the page puts what must be: a textarea to copy from (engine.js legacyCopy), the live region (announce).
   * @returns {?Object} The element, null without a document.
   */
  function layer() {
    var dlg;
    if (typeof document === 'undefined' || !document.getElementById) { return null; }
    dlg = document.getElementById('modal');
    return dlg && dlg.open ? dlg : focus.top() || document.body || null;
  }

  /** How long the live region waits once put in a layer before it speaks (announce), in ms. */
  var LIVE_GAP = 100;
  // What the live region says next, and the timer that says it.
  var LIVE = { text: '', timer: null };

  /** @returns {Object} The page's live region (role status: said once the reader is free), made once. */
  function liveRegion() {
    var el = document.getElementById('ui-live');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ui-live';
      el.className = 'sr-only';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
    }
    return el;
  }

  /**
   * Say what announce keeps, from the live region in the layer that can be read now (layer). A
   * region put in a layer (the first time, or a dialog's render drew its markup anew, the region
   * with it) speaks LIVE_GAP after: a screen reader hears what changes in a region it knows.
   * @returns {void}
   */
  function speak() {
    var host = layer(), el;
    LIVE.timer = null;
    if (!host || !host.appendChild) { return; }
    el = liveRegion();
    if (el.parentNode !== host) {
      el.textContent = '';
      host.appendChild(el);
      LIVE.timer = setTimeout(speak, LIVE_GAP);
      return;
    }
    el.textContent = LIVE.text;
  }

  /**
   * Tell a screen reader what a tap did where the page draws it anew, which says nothing by itself
   * (where the presets' switcher went). Said once the page is drawn, from the layer that can be read
   * then: a tap that closes a dialog closes it after its render, and one in a dialog leaves the rest
   * of the page inert. The last words asked for win. Nothing without a document.
   * @param {string} text What to say.
   * @returns {void}
   */
  function announce(text) {
    if (typeof document === 'undefined' || !document.createElement) { return; }
    LIVE.text = text;
    if (LIVE.timer) { clearTimeout(LIVE.timer); }
    LIVE.timer = setTimeout(speak, 0);
  }

  PConf.ui = {
    attrs: attrs, icon: icon, navArrow: navArrow, foldChev: foldChev, deleteButton: deleteButton,
    undoToast: undoToast, newRow: newRow, listRow: listRow, xButton: xButton, chip: chip, dropdown: dropdown, editButton: editButton,
    spinner: spinner, waitButton: waitButton, penButton: penButton,
    renameField: renameField, note: note, header: header, popupHeader: popupHeader, flash: flash, unflash: unflash,
    style: style, swipeStep: swipeStep, layer: layer, announce: announce, LIVE_GAP: LIVE_GAP
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = PConf.ui; }
})();
