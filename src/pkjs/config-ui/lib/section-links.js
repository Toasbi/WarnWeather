// src/pkjs/config-ui/lib/section-links.js — a link to a section of the page: where the section is,
// and bringing its card into view. ES5 (README "ES5 constraint").
//
// A link names only its section (data-goto-section, html.js placeAttrs): a tab's sections have
// ids unique on the page, their cards carry them (data-sec, engine.js buildCards), and a section
// knows its tab and its pane. The engine's boot follows the link (gotoSection): it asks sectionOf
// where the section is, brings the tab to the front on that pane, opens the card where it folds,
// and has revealSection bring the card into view. A leaf: loaded before engine.js in the page
// concat (build-page.js LIB_PAGE_FILES), required under Node.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};

(function () {
  var walk = (typeof require !== 'undefined') ? require('./schema-walk.js') : PConf.schemaWalk;
  var showWhen = (typeof require !== 'undefined') ? require('./show-when.js') : PConf.showWhen;

  /**
   * Where a link to a section leads: the tab's section by that id, and its tab, while this watch
   * shows the tab, the section and the section's pane. A dialog's section is no link's target.
   * @param {Object} schema The config schema.
   * @param {string} id The section's id.
   * @param {Object} ctx What showWhen reads: the settings, with the env (engine.js evalCtx).
   * @returns {?{tab: Object, section: Object}} Where it is; null for a section this watch doesn't
   *   show, or one on a tab or a pane it doesn't show, and for an id no tab's section has.
   */
  function sectionOf(schema, id, ctx) {
    var at = walk.findSection(schema, function (sec) { return !sec.sheetOnly && sec.id === id; });
    if (!at || !showWhen.isVisible(at.tab, ctx) || !showWhen.isVisible(at.section, ctx)) { return null; }
    var pane = at.section.pane;
    if (pane && !at.tab.panes.some(function (p) { return p.id === pane && showWhen.isVisible(p, ctx); })) {
      return null;
    }
    return at;
  }

  /**
   * Bring a section's card to the top of the tab body, just under what stays pinned over it (the
   * tab's preview, which keeps to its own box: a pinThrough tab's .pin-scope, else the whole body),
   * put focus on its title for a screen reader, and ring the card once (shell.html .card.sec-hit).
   * Rect math, not scrollIntoView({…}), which old webviews lack.
   * @param {Object} scroll The tab body (#scroll), the tab on screen drawn in it.
   * @param {string} id The section's id: its card names it (data-sec, engine.js buildCards).
   * @returns {boolean} Whether the tab body holds the card: false leaves everything as it was.
   */
  function revealSection(scroll, id) {
    var card = scroll.querySelector('[data-sec~="' + id + '"]');
    if (!card) { return false; }
    // A folding card's header is a button already; a title is not, so it takes focus for now (the
    // next render draws it anew without), and a card without a header takes it itself.
    var head = card.querySelector('.cardHdr.coll') || card.querySelector('.cardHdr .ttl') || card;
    if (head.tagName !== 'BUTTON') { head.setAttribute('tabindex', '-1'); }
    // Focus first: a webview that ignores preventScroll scrolls to it, and the line below wins.
    head.focus({ preventScroll: true });
    var pin = scroll.querySelector('.pin');
    var over = pin && pin.parentNode.contains(card) ? pin.getBoundingClientRect().height : 0;
    scroll.scrollTop = Math.max(0, Math.round(card.getBoundingClientRect().top - scroll.getBoundingClientRect().top
      + scroll.scrollTop - over));
    card.classList.add('sec-hit');
    return true;
  }

  PConf.sectionLinks = { sectionOf: sectionOf, revealSection: revealSection };
  if (typeof module !== 'undefined' && module.exports) { module.exports = PConf.sectionLinks; }
})();
