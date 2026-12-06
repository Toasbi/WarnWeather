'use strict';
// test/scripts/strip-js-comments.test.js — the pbw's copy of the phone JS goes without its
// comments (scripts/strip-js-comments.js, run by wscript's pbw_js). That is only safe if the
// program is untouched and still fits the source map: these pin what goes (a comment that ends
// its line, with the blanks before it), what stays (a comment code follows on its line, a
// copyright or licence notice, every line break) and that the build refuses a copy whose tokens
// moved. The parser is the SDK's own (webpack's acorn); where no SDK is installed, the tests that
// need it skip. CI runs this suite in scripts/build.sh after installing the SDK.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const strip = require('../../scripts/strip-js-comments.js');

/**
 * The SDK's acorn, where an SDK is installed (Linux's place, then macOS's).
 * @returns {Object|null} The acorn module, or null.
 */
function sdkAcorn() {
  const places = [
    path.join(os.homedir(), '.local', 'share', 'pebble-sdk', 'SDKs', 'current', 'node_modules'),
    path.join(os.homedir(), 'Library', 'Application Support', 'Pebble SDK', 'SDKs', 'current', 'node_modules'),
  ];
  const found = places.find((dir) => fs.existsSync(path.join(dir, 'acorn', 'package.json')));
  return found ? require(path.join(found, 'acorn')) : null;
}

const acorn = sdkAcorn();
const NEEDS_SDK = acorn ? false : 'needs the Pebble SDK (its acorn)';

/**
 * Where each of the given comments sits in a source, as a parser reports it.
 * @param {string} src JavaScript source.
 * @param {!Array<string>} texts Each comment as written, in source order, each once.
 * @returns {!Array<{start: number, end: number}>} Their places.
 */
function at(src, texts) {
  return texts.map((text) => {
    const start = src.indexOf(text);
    assert.notEqual(start, -1, text);
    return { start: start, end: start + text.length };
  });
}

test('stripComments drops a comment that ends its line, with the blanks before it, and keeps every line break', () => {
  const cases = [
    // [source, its comments, the copy]
    ['var a = 1;   // one\nvar b;\n', ['// one'], 'var a = 1;\nvar b;\n'],
    ['/**\n * doc\n */\nfunction f() {}\n', ['/**\n * doc\n */'], '\n\n\nfunction f() {}\n'],
    ['  x();\t/* a */  \n', ['/* a */'], '  x();\n'],
    ['x(); // end', ['// end'], 'x();'],
    ['x(); // a\r\ny();\r\n', ['// a'], 'x();\r\ny();\r\n'],
    ['/* a\r\n b */\r\nx();', ['/* a\r\n b */'], '\r\n\r\nx();'],
    ['return // why\n  1;\n', ['// why'], 'return\n  1;\n'],
  ];
  cases.forEach(([src, comments, want]) => {
    assert.equal(strip.stripComments(src, at(src, comments)), want, JSON.stringify(src));
  });
});

test('stripComments keeps a comment that code follows on its line, and every notice', () => {
  const kept = [
    ['/* 0 */ x();\n', ['/* 0 */']],
    ['/* a\n b */ x();\n', ['/* a\n b */']],
    ['/*\n (c) 2011-2015, Someone\n*/\nx();\n', ['/*\n (c) 2011-2015, Someone\n*/']],
    ['/**\n * Copyright 2024 Google LLC\n */\n', ['/**\n * Copyright 2024 Google LLC\n */']],
    ['/*! keep */\n', ['/*! keep */']],
    ['x(); // @license MIT\n', ['// @license MIT']],
  ];
  kept.forEach(([src, comments]) => {
    assert.equal(strip.stripComments(src, at(src, comments)), src, JSON.stringify(src));
  });
  assert.equal(strip.isNotice('// returns the count'), false);
});

test('stripJs takes the comments from the parser: none in a string or a regex literal, none for a division', { skip: NEEDS_SDK }, () => {
  const src = [
    "var re = /[/*]/g; // a regex",
    "var s = '// not a comment'; /* gone */",
    'var u = "http://example.com/*x";',
    'var d = a / b; // division',
    'function f() {',
    '  return // why',
    '  1;',
    '}',
    '//# sourceMappingURL=pebble-js-app.js.map',
  ].join('\n');
  const want = [
    'var re = /[/*]/g;',
    "var s = '// not a comment';",
    'var u = "http://example.com/*x";',
    'var d = a / b;',
    'function f() {',
    '  return',
    '  1;',
    '}',
    '',
  ].join('\n');
  assert.equal(strip.stripJs(acorn, src), want);
});

test('stripJs refuses a copy whose tokens differ or moved, and a source that is not ES5', { skip: NEEDS_SDK }, () => {
  const src = 'var a = 1; // one\nvar b = 2;\n';
  // A token gone, and a line break gone (the same tokens, but `var b` on line 1).
  assert.throws(() => strip.stripJs(acorn, src, () => 'var a = 1;\n'), /differs at token 5/);
  assert.throws(() => strip.stripJs(acorn, src, () => 'var a = 1; var b = 2;\n'), /differs at token 5: "2:0 var" became "1:11 var"/);
  assert.throws(() => strip.stripJs(acorn, 'const a = 1;\n'), /does not parse as ES5/);
});
