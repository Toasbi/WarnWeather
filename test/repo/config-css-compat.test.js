'use strict';
// test/repo/config-css-compat.test.js — the settings page runs in the phone's WebView, and an old
// one drops CSS a newer one lays out. Before Chrome 80 and iOS 15.4 it drops `overflow-wrap:
// anywhere`: a long word without spaces, a plugin's name or a stock's, then runs out of its box.
// Every rule that breaks words with it says `word-wrap: break-word` first, which every WebView
// keeps, and a newer one then overrides. Before Chrome 84 and iOS 14.5 it drops gap in a flex box
// (a grid's it keeps), and the box's parts touch: a new flex box is spaced with margins, and the
// ones that still use gap are listed until they move to margins too. Walks src/pkjs/**
// (shell.html, and the page's scripts, whose styles are strings in them), so a new rule is
// covered at once.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const PKJS = path.join(ROOT, 'src', 'pkjs');

/**
 * The shipped files that may carry the page's CSS: every .js and .html under src/pkjs, tests and
 * generated files aside.
 * @param {string} dir A directory.
 * @param {string[]} [out] The list so far.
 * @returns {string[]} Their paths.
 */
function shippedFiles(dir, out) {
  const list = out || [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'test' && entry.name !== 'node_modules') { shippedFiles(full, list); }
    } else if (/\.(js|html)$/.test(entry.name) && !/\.(test|generated)\.js$/.test(entry.name)) {
      list.push(full);
    }
  });
  return list;
}

test('every `overflow-wrap: anywhere` follows a `word-wrap: break-word` in its rule, for WebViews before it', () => {
  const missing = [];
  let found = 0;
  shippedFiles(PKJS).forEach((file) => {
    const text = fs.readFileSync(file, 'utf8');
    const re = /overflow-wrap\s*:\s*anywhere/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      // The rule so far: from its brace, or the quote of a style attribute.
      const from = Math.max(text.lastIndexOf('{', m.index), text.lastIndexOf('}', m.index),
        text.lastIndexOf('"', m.index));
      found += 1;
      if (!/word-wrap\s*:\s*break-word\s*;/.test(text.slice(from + 1, m.index))) {
        missing.push(path.relative(ROOT, file) + ':' + text.slice(0, m.index).split('\n').length);
      }
    }
  });
  assert.ok(found >= 4, 'the walk finds the rules (shell.html\'s, the screen editor\'s, the warnings\')');
  assert.deepEqual(missing, []);
});

/**
 * The rules that still space a flex box with gap, by file: each comes off the list once its box
 * is spaced with margins, as the screen editor's rows and the warnings list are. An inline style
 * counts as its tag's `[style]`.
 */
const FLEX_GAP_LEFT = {
  'src/pkjs/config-ui/lib/shell.html': ['.date-wrap', '.dlg-hdr', '.radio', '.radio button', '.rng-chips',
    '.rng-max', '.row', '.row .rgt.has-pen', '.row.hours .rgt.hrs', '.row.inline .icell', '.row.nav .rgt', '.seg',
    '.sel-wrap', '.ssel-opt', '.ssel-opt-txt', '.subhdr.grp', '.sw-wrap', '.thr-swatch', '.txt-act', '.ui-chip',
    '.ui-chips', '.ui-new', '.ui-open', '.ui-toast', '.vchip'],
  'src/pkjs/page/forecast-graphs/graph-styles-page.js': ['.gl-open'],
  'src/pkjs/page/layout/screen-legend.js': ['.sl-r', '.sl-rows'],
  'src/pkjs/page/layout/screens-page.js': ['#screenEditor .se-body', '.bl-al', '.bl-line', '.bl-open', '.sa-card',
    '.sa-reel', '.scr-main', '.se-off'],
  'src/pkjs/page/settings/blocks.js': ['span[style]'],
  'src/pkjs/page/forecast-graphs/rain-bar-hints.js': ['span[style]'],
  'src/pkjs/page/settings/setup-schema.js': ['div[style]', 'div[style]'],
  'src/pkjs/page/settings/wizard/wizard-css.js': ['#wizard .wiz-scrs'],
  'src/pkjs/page/weather/weather-tab/weather-tab-css.js': ['#wxloc .hd', '.wx-chip-tools', '.wx-chips',
    '.wx-day-meta', '.wx-days', '.wx-fresh', '.wx-key', '.wx-panel-head']
};

/**
 * The rules of a file that make a box flex and space it with gap (row-gap and column-gap too),
 * by selector, sorted; an inline style counts as its tag's `[style]`. A rule that only adds gap
 * to a box another rule makes flex isn't seen, nor a gap outside a rule (a comment's, a script's).
 * @param {string} text A file's text.
 * @returns {string[]} Their selectors.
 */
function flexGapRules(text) {
  const out = [];
  const re = /(^|[^-\w])(?:row-|column-)?gap\s*:/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const at = m.index + m[1].length;
    const brace = text.lastIndexOf('{', at);
    const style = text.lastIndexOf('style=', at);
    const quote = style > brace ? /^style=\\?(["'])/.exec(text.slice(style, style + 8)) : null;
    let decls;
    let selector;
    if (quote) {
      const end = text.indexOf(quote[1], style + quote[0].length);
      if (end < at) { continue; }
      decls = text.slice(style, end);
      selector = (/<(\w+)[^<]*$/.exec(text.slice(0, style)) || ['', '?'])[1] + '[style]';
    } else {
      if (brace < 0 || text.lastIndexOf('}', at) > brace) { continue; }
      const close = text.indexOf('}', at);
      decls = text.slice(brace, close < 0 ? text.length : close);
      // The selector: back to the rule before it, its comments aside, from its script string's quote.
      const before = text.slice(0, brace);
      const sel = before.slice(Math.max(before.lastIndexOf('}'), before.lastIndexOf('{')) + 1)
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*\n/g, '');
      selector = sel.slice(Math.max(sel.lastIndexOf('\''), sel.lastIndexOf('"')) + 1).replace(/\s+/g, ' ').trim();
    }
    if (/display\s*:\s*(?:inline-)?flex\b/.test(decls)) { out.push(selector); }
  }
  return out.sort();
}

test('the flex gap check sees a rule or an inline style that makes a box flex and spaces it with gap', () => {
  assert.deepEqual(flexGapRules('  .a > b { display: flex; gap: 6px; }\n  .g { display: grid; gap: 6px; }'), ['.a > b']);
  assert.deepEqual(flexGapRules("        + '.c{display:inline-flex;align-items:center;'\n"
    + "        // its parts' row\n        + 'row-gap:4px}' + '.d{display:flex;grid-gap:2px}'"), ['.c']);
  assert.deepEqual(flexGapRules('\'<td style="\' + cell + \'"><span style="display:flex;column-gap:4px">\''),
    ['span[style]']);
  assert.deepEqual(flexGapRules('.e{display:flex}\n// it drops gap: 3px apart\nvar seat = { gap: 3, display: 1 };'), [],
    'a comment\'s or a script\'s gap is no rule\'s');
});

test('no flex box is spaced with gap but the ones listed, for WebViews before Chrome 84 and iOS 14.5', () => {
  const found = {};
  shippedFiles(PKJS).forEach((file) => {
    const rules = flexGapRules(fs.readFileSync(file, 'utf8'));
    if (rules.length) { found[path.relative(ROOT, file).split(path.sep).join('/')] = rules; }
  });
  assert.deepEqual(found, FLEX_GAP_LEFT,
    'space a new flex box with margins; take a box off the list once it is spaced with margins');
});
