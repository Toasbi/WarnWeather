// src/pkjs/config-ui/lib/html.js — shared HTML primitives: the escape helper
// every renderer interpolates through, a link's attributes to a place on the page,
// the sheet-header chrome the three modals share, the colour readout the rgb
// control and a row's colour badge both print, a joined row's no-divider class,
// and names joined as a sentence lists them, a sentence's capital. A leaf: loaded before
// date-picker.js/range-control.js/rgb-control.js/checklist.js/engine.js
// in the page concat (build-page.js LIB_PAGE_FILES), required under Node.
// Dual-context export mirrors color.js: attached to the shared PConf global
// for the concatenated page (and the test bundle), module.exports under Node.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};

/**
 * HTML-escape author/user text interpolated into innerHTML. NOT applied to fields
 * documented as HTML (intro, hint, staticText.text, versionLabel) — intentional markup.
 *
 * @param {*} s Value to escape (coerced to string).
 * @returns {string} Escaped HTML-safe string.
 */
function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// A place on the page, by the attribute a link to it carries: a dialog by its sheet id, a tab's
// section by its id (unique on the page, so the section says its tab and pane), or a tab.
var PLACE_ATTRS = { sheet: 'data-edit-sheet', section: 'data-goto-section', tab: 'data-goto-tab' };

/**
 * A link's attribute to a place on the page, escaped: what the engine's click delegate follows
 * (engine.js controlClick: it opens the dialog, brings the section's card into view, or brings
 * the tab to the front). A nav row, a link in copy and a tip's Show me are written with it.
 * @param {({sheet: string}|{section: string}|{tab: string})} place The place: one of the three.
 * @returns {string} The attribute, e.g. 'data-goto-section="presets"'.
 * @throws {Error} For anything else: a link must lead somewhere the page has.
 */
function placeAttrs(place) {
  var names = place ? Object.keys(place) : [];
  if (names.length !== 1 || !Object.prototype.hasOwnProperty.call(PLACE_ATTRS, names[0])
      || typeof place[names[0]] !== 'string' || !place[names[0]]) {
    throw new Error('A place is one dialog, section or tab: ' + JSON.stringify(place));
  }
  return PLACE_ATTRS[names[0]] + '="' + esc(place[names[0]]) + '"';
}

/**
 * The shared sheet-header chrome: title span + the ONE close button, always
 * data-select-close (three modals used to hand-roll this, and the date modal
 * minted its own data-date-close attribute for a branch that routed to the
 * same closeModal anyway).
 * @param {string} titleId DOM id for the title span (aria-labelledby target).
 * @param {string} titleHtml Escaped/HTML title content.
 * @param {string} [afterTitleHtml] Optional markup seated directly after the title text
 *   (the edit sheet's reset button). It sits BESIDE the title rather than out at the
 *   right edge — the close button is the only thing that owns that corner, so the header
 *   packs from the left and the close pushes itself over with margin-left:auto.
 * @param {string} [closeAttr] The close button's data attribute: data-select-close (the
 *   shared dialog's), or data-psheet-close for a sheet over a dialog (engine.js renderPickSheet).
 * @returns {string} Header markup.
 */
function sheetHeader(titleId, titleHtml, afterTitleHtml, closeAttr) {
  return '<div class="ssel-modal-hdr"><span class="ssel-modal-ttl" id="' + titleId + '">'
    + titleHtml + '</span>' + (afterTitleHtml || '')
    + '<button type="button" class="ssel-modal-close" ' + (closeAttr || 'data-select-close')
    + ' aria-label="Close">×</button></div>';
}

/**
 * The colour READOUT two surfaces share: the colour picker's swatch chrome
 * (.sw-wrap) reused to PRINT a colour rather than to open one — a chip and its
 * hex, with nothing to press (.sw-ro drops the pointer cursor).
 *
 * It renders in two places from this one builder: above the channel sliders in a
 * colour sheet (rgb-control.js renderRgb) and, at the same chip size, as a
 * row's colour badge (engine.js editSwatchHtml, via a resolver's badge.chip) —
 * so a row previews its value in exactly the vocabulary the sheet it opens uses.
 *
 * `live` is the ONLY difference between the two copies. The sheet's is repainted
 * IN PLACE mid-drag and so asks for the data-rgb-swatch / data-rgb-hex hooks
 * paintRgb writes through; a badge is re-rendered wholesale by the engine and
 * deliberately carries none — paintRgb scopes its lookups to the .rng.rgb root
 * it is handed, and a hookless badge keeps that safe even if a later caller
 * reaches for the document instead.
 *
 * @param {string} hex Colour to print as '#RRGGBB' (printed verbatim, escaped).
 * @param {boolean} [live] true to emit the paintRgb hooks — the sheet's copy only.
 * @returns {string} Readout markup: .sw-wrap.sw-ro wrapping the chip and the hex.
 */
function swatchReadout(hex, live) {
  var h = esc(String(hex));
  return '<span class="sw-wrap sw-ro">'
    + '<b' + (live ? ' data-rgb-swatch' : '') + ' style="background:' + h + '"></b>'
    + '<span' + (live ? ' data-rgb-hex' : '') + '>' + h + '</span></span>';
}

/**
 * Map a join mode from engine.js nextVisibleJoins() to the preceding row's no-divider
 * class: '' for none, ' nb' for a tight join (drops the divider and tightens the padding),
 * ' nbl' for a loose join (drops the divider but keeps normal padding). See the .nb / .nbl
 * rules in shell.html. Shared by the engine's rows and the checklist's (checklist.js).
 *
 * @param {(string|boolean)} mode 'loose', another truthy value for tight, or falsy.
 * @returns {string} The class suffix, with its leading space, or ''.
 */
function nbClass(mode) { return mode === 'loose' ? ' nbl' : (mode ? ' nb' : ''); }

/**
 * Names as a sentence lists them: "Default", "Default and Flick 1", "Default, Flick 1, and
 * Flick 2" ('' for none), or with another word before the last ("the calendar or the clock").
 * Three names or more take a comma before the last word too, as PatternFly writes a list.
 * Plain text, as given: escape the result where it goes into HTML.
 *
 * @param {string[]} names The names.
 * @param {string} [word] The word before the last name: 'and' unless given ('or').
 * @returns {string}
 */
function andList(names, word) {
  var last = names.length - 1;
  if (last < 1) { return names.join(''); }
  return names.slice(0, last).join(', ') + (last > 1 ? ',' : '') + ' ' + (word || 'and') + ' ' + names[last];
}

/**
 * A sentence's start: the text with its first letter upper case.
 *
 * @param {string} text Plain text.
 * @returns {string}
 */
function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

PConf.html = { esc: esc, placeAttrs: placeAttrs, sheetHeader: sheetHeader, swatchReadout: swatchReadout, nbClass: nbClass, andList: andList,
  capitalize: capitalize };
if (typeof module !== 'undefined' && module.exports) { module.exports = PConf.html; }
