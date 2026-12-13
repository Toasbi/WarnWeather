// test/helpers/css-rules.js — reading a style sheet the way the page tests check its layout: the
// rules that hold at a screen width, each with its selectors (a grouped rule's apart) and its
// declarations, and the value the last of them gives a property under a selector; and the page's
// own style sheet they read.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

/**
 * The rules of a style sheet that hold at a screen width, in their order: those outside any
 * @media and those of each `@media (max-width: Npx)` the width is under.
 * @param {string} css The style sheet. @param {number} width The screen's width.
 * @returns {Array<{sel: string[], decls: Object<string, string>}>} Each rule's selectors and
 *   declarations.
 */
function rulesAt(css, width) {
  const out = [];
  const body = (text) => {
    let at = 0;
    while (at < text.length) {
      const open = text.indexOf('{', at);
      if (open === -1) { return; }
      const head = text.slice(at, open).trim();
      let depth = 1;
      let end = open + 1;
      while (depth) { depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0; end++; }
      const inner = text.slice(open + 1, end - 1);
      const media = /^@media \(max-width: ?(\d+)px\)$/.exec(head);
      if (media) { if (width <= Number(media[1])) { body(inner); } }
      else if (head.charAt(0) !== '@') {
        const decls = {};
        inner.split(';').forEach((d) => {
          const c = d.indexOf(':');
          if (c > 0) { decls[d.slice(0, c).trim()] = d.slice(c + 1).trim(); }
        });
        out.push({ sel: head.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((s) => s.trim()), decls: decls });
      }
      at = end;
    }
  };
  body(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  return out;
}

/**
 * @param {Array<Object>} rules rulesAt's. @param {string} sel A selector. @param {string} prop A property.
 * @returns {?string} The last value the rules give it there, or null.
 */
function declOf(rules, sel, prop) {
  let value = null;
  rules.forEach((r) => { if (r.sel.indexOf(sel) !== -1 && r.decls[prop] !== undefined) { value = r.decls[prop]; } });
  return value;
}

/** @returns {string} The page's own style sheet (config-ui/lib/shell.html's <style>): the kit's parts' looks. */
function shellCss() {
  return /<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(__dirname,
    '../../src/pkjs/config-ui/lib/shell.html'), 'utf8'))[1];
}

module.exports = { rulesAt, declOf, shellCss };
