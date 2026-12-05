'use strict';
// test/repo/config-css-compat.test.js — the settings page runs in the phone's WebView, and an old
// one (Chrome before 80, iOS before 15.4) drops `overflow-wrap: anywhere`: a long word without
// spaces, a plugin's name or a stock's, then runs out of its box. Every rule that breaks words
// with it says `word-wrap: break-word` first, which every WebView keeps, and a newer one then
// overrides. Walks src/pkjs/** (shell.html, and the page's scripts, whose styles are strings in
// them), so a new rule is covered at once.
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
