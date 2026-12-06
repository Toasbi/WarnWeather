#!/usr/bin/env node
/**
 * Writes the pbw's copy of the phone JS (build/pebble-js-app.js, webpack's bundle) without its
 * comments. The pbw stores its files uncompressed and the appstore's upload stops at 4.4 MB
 * (scripts/build.sh), where the comments were 1.5 MB of a 4 MB bundle. wscript's pbw_js runs it
 * between webpack and the pbw:
 *
 *   node scripts/strip-js-comments.js <SDK node_modules> <in> <out>
 *
 * It takes the comments from the SDK's own parser (acorn, which webpack parses with), so no
 * string, regex literal or division can pass for one. It drops a comment only where blanks alone
 * follow it to the end of its line, with the blanks before it, and keeps the line breaks inside
 * a block comment: every token stays on its line and in its column, so `pebble logs` still maps
 * the phone's stack traces through build/pebble-js-app.js.map, which describes the bundle as
 * webpack wrote it. A comment that carries a copyright or licence notice stays (isNotice). The
 * copy is parsed again and written only when its tokens are the original's, each at the same
 * line and column; the bundle must parse as ES5 for either step.
 */
'use strict';

const fs = require('fs');
const path = require('path');

// Line terminators: a removed block comment keeps these, so every line keeps its number.
const LINE_BREAK = /[^\n\r\u2028\u2029]/g;

/**
 * Whether a comment carries a notice that a copy has to keep (Apache 2.0's and BSD's terms ask
 * for that): a copyright line, '@license' or '@preserve', or the '/*!' that marks one by habit.
 * @param {string} comment The comment as written, its '//' or '/*' included.
 * @returns {boolean} Whether it stays.
 */
function isNotice(comment) {
  return /copyright|\(c\)|©|@license|@preserve/i.test(comment) || comment.slice(0, 3) === '/*!';
}

/**
 * Whether a character is a blank a removed comment takes along: a space or a tab.
 * @param {string} c One character, or undefined past either end.
 * @returns {boolean} Whether it is one.
 */
function isBlank(c) {
  return c === ' ' || c === '\t';
}

/**
 * The source without each comment that blanks alone follow to the end of its line (or of the
 * source), and without the blanks before such a comment; a removed block comment leaves its line
 * breaks. Every other character stays where it was in its line.
 * @param {string} src JavaScript source.
 * @param {!Array<{start: number, end: number}>} comments Its comments, in source order, from a
 *   parser (each from its '//' or '/*' to its end).
 * @returns {string} The source without them.
 */
function stripComments(src, comments) {
  let out = '';
  let at = 0;
  comments.forEach((c) => {
    const text = src.slice(c.start, c.end);
    let after = c.end;
    while (isBlank(src[after])) after += 1;
    if ((after < src.length && !/[\n\r\u2028\u2029]/.test(src[after])) || isNotice(text)) return;
    let before = c.start;
    while (before > at && isBlank(src[before - 1])) before -= 1;
    out += src.slice(at, before) + text.replace(LINE_BREAK, '');
    at = after;
  });
  return out + src.slice(at);
}

/**
 * Parses a source as ES5 with acorn.
 * @param {!Object} acorn The acorn module.
 * @param {string} src JavaScript source.
 * @param {string} name What the source is, for the error.
 * @returns {{comments: !Array<{start: number, end: number}>, tokens: !Array<string>}} Its
 *   comments, and each token as 'line:column text' (the end of the source left out).
 */
function parse(acorn, src, name) {
  const comments = [];
  const tokens = [];
  try {
    acorn.parse(src, {
      ecmaVersion: 5,
      locations: true,
      onComment: (block, text, start, end) => comments.push({ start: start, end: end }),
      // The end of the source is no token of the program: it moves when its last line's comment goes.
      onToken: (t) => {
        if (t.type !== acorn.tokTypes.eof) tokens.push(t.loc.start.line + ':' + t.loc.start.column + ' ' + src.slice(t.start, t.end));
      },
    });
  } catch (err) {
    throw new Error(name + ' does not parse as ES5 (' + err.message + ')');
  }
  return { comments: comments, tokens: tokens };
}

/**
 * The source without its comments (stripComments), checked: the copy parses to the same tokens,
 * each at the same line and column, or this throws.
 * @param {!Object} acorn The acorn module.
 * @param {string} src JavaScript source.
 * @param {function(string, !Array<{start: number, end: number}>): string=} strip What makes the
 *   copy from the source and its comments: stripComments, unless a test passes another.
 * @returns {string} The copy.
 */
function stripJs(acorn, src, strip) {
  const before = parse(acorn, src, 'the bundle');
  const out = (strip || stripComments)(src, before.comments);
  const after = parse(acorn, out, 'the bundle without its comments');
  const at = before.tokens.findIndex((t, k) => t !== after.tokens[k]);
  if (at !== -1 || before.tokens.length !== after.tokens.length) {
    const k = at === -1 ? Math.min(before.tokens.length, after.tokens.length) : at;
    throw new Error('the bundle without its comments differs at token ' + k + ': '
      + JSON.stringify(String(before.tokens[k]).slice(0, 80)) + ' became '
      + JSON.stringify(String(after.tokens[k]).slice(0, 80)));
  }
  return out;
}

if (require.main === module) {
  const [modules, input, output] = process.argv.slice(2);
  if (!output) {
    process.stderr.write('usage: strip-js-comments.js <SDK node_modules> <in> <out>\n');
    process.exit(2);
  }
  try {
    const acorn = require(path.join(modules, 'acorn'));
    fs.writeFileSync(output, stripJs(acorn, fs.readFileSync(input, 'utf8')));
  } catch (err) {
    process.stderr.write('strip-js-comments.js: ' + err.message + '\n');
    process.exit(1);
  }
}

module.exports = { isNotice: isNotice, stripComments: stripComments, stripJs: stripJs };
