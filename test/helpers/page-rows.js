// test/helpers/page-rows.js — reading the settings page's rendered markup the way the page
// tests do: one row's markup, the hint under it, the open screen editor's body and its rows,
// the open select sheet's title and options, and a picture's rects and the rain bars' rings.
'use strict';
const assert = require('node:assert');

/**
 * The markup of one row, from its opening `<div class="row` to the next row's.
 * @param {string} html Rendered markup.
 * @param {string} needle A string unique to the row (e.g. its data-edit-sheet).
 * @returns {string} The row's markup, '' when absent.
 */
function rowOf(html, needle) {
  const at = html.indexOf(needle);
  if (at === -1) { return ''; }
  const start = html.lastIndexOf('<div class="row', at);
  const next = html.indexOf('<div class="row', at + 1);
  return html.slice(start, next === -1 ? html.length : next);
}

/**
 * The hint of the row holding a needle: a value row's hint or a nav row's summary, dimmed
 * ('hint faint') or not.
 * @param {string} html Rendered markup.
 * @param {string} needle A string unique to the row.
 * @returns {string} The hint's inner markup, '' for none.
 */
function hintOf(html, needle) {
  const m = /<div class="hint[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(rowOf(html, needle));
  return m ? m[1] : '';
}

/**
 * The open screen editor's body.
 * @param {Object} page A bootGeneratedPage handle (test/helpers/page-harness.js).
 * @returns {string} Its markup.
 */
function editorBody(page) {
  const ed = page.editor();
  assert.ok(ed, 'the screen editor is open');
  return ed.querySelector('[data-se-body]').innerHTML;
}

/**
 * The screen editor's title (its screen's name, "Add a screen", "Change layout"), while it is open.
 * @param {Object} page A bootGeneratedPage handle (test/helpers/page-harness.js).
 * @returns {?string} The title, null with the editor closed.
 */
function editorTitle(page) {
  const ed = page.editor();
  if (!ed) { return null; }
  const m = /id="seTitle">([^<]*)<\/span>/.exec(ed.querySelector('[data-se-head]').innerHTML);
  assert.ok(m, 'the editor\'s header has its title');
  return m[1];
}

/**
 * The open screen editor's rows, top to bottom: each row's name, then what its dropdowns show
 * (screens-page.js rowHtml: the calendar's rows, a graph's size, and on a Pebble Time 2 the
 * forecast graph's Forecast length before its size), joined by ' · ': "Calendar · 2 rows",
 * "Forecast graph · 24 h · Fill".
 * @param {string} html The editor's body.
 * @returns {Array<string>}
 */
function editorRows(html) {
  return html.split('<div class="se-row" role="listitem"').slice(1).map((row) => {
    const name = /<span class="se-name">([^<]*)<\/span>/.exec(row);
    assert.ok(name, 'each row has its name');
    const out = [name[1]];
    const re = /<button type="button" class="sel-wrap"[^>]*><span>([^<]*)<\/span>/g;
    let m;
    while ((m = re.exec(row))) { out.push(m[1]); }
    return out.join(' · ');
  });
}

/**
 * The open screen editor's Add chips, by what they say (screens-page.js addOffers), group after
 * group: a row each, a status bar by its name, New status bar, and with several graphs a graph
 * each by its name; " (off)" after a greyed-out one.
 * @param {string} html The editor's body.
 * @returns {Array<string>}
 */
function editorAddChips(html) {
  const at = html.indexOf('<div class="se-adds">');
  if (at === -1) { return []; }
  const out = [];
  const re = /<button type="button" class="ui-chip( dim)?"([^>]*)><svg[\s\S]*?<\/svg>([^<]*)<\/button>/g;
  const row = html.slice(at);
  let m;
  while ((m = re.exec(row))) {
    const off = Boolean(m[1]);
    assert.equal(/ aria-disabled="true"/.test(m[2]), off, 'a greyed-out chip says so to a screen reader');
    out.push(m[3] + (off ? ' (off)' : ''));
  }
  return out;
}

/**
 * The open screen editor's Add groups (screens-page.js ADD_GROUPS): [caption, chip...] per group,
 * the chips as editorAddChips says them.
 * @param {string} html The editor's body.
 * @returns {Array<Array<string>>}
 */
function editorAddGroups(html) {
  return html.split('<div class="se-add" role="group"').slice(1).map((g) => {
    const cap = /<span class="ui-cap" id="seAdd-[a-z]+">([^<]*)<\/span>/.exec(g);
    assert.ok(cap, 'each group has its caption');
    return [cap[1]].concat(editorAddChips('<div class="se-adds">' + g));
  });
}

/**
 * One editor row's markup, from its start to the next row's (to the body's end for the last).
 * @param {string} html The editor's body.
 * @param {number} j The row.
 * @returns {string}
 */
function editorRow(html, j) {
  const at = html.indexOf('<div class="se-row" role="listitem" data-j="' + j + '">');
  assert.ok(at !== -1, 'row ' + j + ' drawn');
  const next = html.indexOf('<div class="se-row"', at + 1);
  return html.slice(at, next === -1 ? html.length : next);
}

/**
 * The open select sheet's title.
 * @param {Object} page A bootGeneratedPage handle.
 * @param {string} key The select's key.
 * @returns {string}
 */
function sheetTitle(page, key) {
  const m = new RegExp('id="ssel-ttl-' + key + '"[^>]*>([^<]*)<').exec(page.modal.innerHTML);
  return m ? m[1] : '';
}

/**
 * The open select sheet's options (ones without a picture), a line each: the name, a ✓ on the
 * one picked, then the line under it in brackets, "off: " first on a greyed-out one:
 * "2 rows (off: Too small for the high and low temperatures)".
 * @param {Object} page A bootGeneratedPage handle.
 * @returns {Array<string>}
 */
function sheetOptions(page) {
  const out = [];
  const re = new RegExp('<button type="button" class="ssel-opt[^"]*" role="option" aria-selected="(true|false)"([^>]*)>'
    + '(?:<span class="ssel-opt-txt"><span class="ssel-opt-name">([^<]*)</span><span class="ssel-opt-desc">([^<]*)</span>'
    + '</span>|<span>([^<]*)</span>)', 'g');
  let m;
  while ((m = re.exec(page.modal.innerHTML))) {
    const off = / disabled/.test(m[2]);
    const line = m[4] ? ' (' + (off ? 'off: ' : '') + m[4] + ')' : (off ? ' (off)' : '');
    out.push((m[3] || m[5]) + (m[1] === 'true' ? ' ✓' : '') + line);
  }
  return out;
}

/**
 * The tab on screen, by the tab bar's highlighted button.
 * @param {Object} page A bootGeneratedPage handle (test/helpers/page-harness.js).
 * @returns {?string} Its id.
 */
function activeTab(page) {
  const m = /class="tab on" data-tab="([^"]+)"/.exec(page.tabs.innerHTML);
  return m ? m[1] : null;
}

/**
 * The pane on screen, by the pane switcher's highlighted button.
 * @param {Object} page A bootGeneratedPage handle.
 * @returns {?string} "<tab>:<pane>", null on a tab without panes.
 */
function activePane(page) {
  const m = /role="tab" class="on" aria-selected="true" data-pane="([^"]+)"/.exec(page.scroll.innerHTML);
  return m ? m[1] : null;
}

/**
 * Asserts that markup shows each text, each after the one before it.
 * @param {string} html Rendered markup.
 * @param {string[]} texts What it shows, in its order.
 * @returns {void}
 */
function inOrder(html, texts) {
  let at = 0;
  texts.forEach((text) => {
    assert.ok(html.indexOf(text, at) !== -1, 'the markup shows ' + text + ', in its place');
    at = html.indexOf(text, at);
  });
}

/**
 * A picture's plain rects, `<rect x y width height fill></rect>` in that order, as numbers.
 * @param {string} svg A picture's markup.
 * @returns {Array<{x: number, y: number, w: number, h: number, fill: string}>} In drawing order.
 */
function svgRects(svg) {
  return [...svg.matchAll(
    /<rect x="([-0-9.e]+)" y="([-0-9.e]+)" width="([-0-9.e]+)" height="([-0-9.e]+)" fill="([^"]+)"><\/rect>/g)]
    .map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], fill: m[5] }));
}

/**
 * The rain bars' rings on the dark theme (preview-rain.js: rects of its background, #000000, round
 * each bar) apart from the other rects.
 * @param {string[]} rects Rects' markup.
 * @returns {{rings: string[], others: string[]}} The rings, and the rest, in their order.
 */
function splitRings(rects) {
  const ring = (r) => /fill="#000000"/.test(r);
  return { rings: rects.filter(ring), others: rects.filter((r) => !ring(r)) };
}

module.exports = { rowOf, hintOf, editorBody, editorTitle, editorRows, editorAddChips, editorAddGroups, editorRow, sheetTitle, sheetOptions, activeTab, activePane, inOrder, svgRects, splitRings };
