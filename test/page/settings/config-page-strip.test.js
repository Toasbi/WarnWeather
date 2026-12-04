// test/page/settings/config-page-strip.test.js
// build-page.js stripJs drops whole-line comments, blank lines, indentation and the blanks beside
// punctuation from every JS file it concatenates into the settings page where the build doesn't
// minify it (PCONF_MINIFY=0, DEV.md; the page travels as one data: URL that Android's WebView
// refuses past 2 MiB). That is only safe if the program is
// untouched, so this proves it for every file that ships: the stripped source must
// tokenize to the same tokens, with a line break between the same pairs of tokens
// (automatic semicolon insertion depends on those), as the original, but after a ';', '{' or
// ',': the builder joins a line onto one that ends with one of those, where no statement ends
// at the break and automatic semicolon insertion never puts a ';'.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const build = require('../../../src/pkjs/config-ui/scripts/build-page.js');
const APP_FILES = require('../../../scripts/build-config-page.js').APP_FILES;
const { tokenize } = require('../../helpers/es5-lint.js');

const LIB = path.join(__dirname, '..', '..', '..', 'src', 'pkjs', 'config-ui', 'lib');

// The tokens a line may end after and the builder joins the next line onto.
const JOINED_AFTER = [';', '{', ','];

/**
 * Tokens of a source, each tagged with whether a line break precedes it, where the break comes
 * after a token other than a ';', '{' or ',' (JOINED_AFTER).
 * @param {string} src JavaScript source.
 * @returns {string[]} One 'type value' entry per token, prefixed '\n' after a break.
 */
function tokenLines(src) {
  const problems = [];
  const tokens = tokenize(src, (pos, msg) => problems.push(msg));
  let prevEnd = 0;
  return tokens.map((tok, k) => {
    // Before the first token a break means nothing: the builder puts each file
    // on a fresh line behind its marker comment anyway.
    const joined = k > 0 && tokens[k - 1].type === 'punct' && JOINED_AFTER.indexOf(tokens[k - 1].value) !== -1;
    const brk = k > 0 && !joined && /[\n\r\u2028\u2029]/.test(src.slice(prevEnd, tok.pos));
    prevEnd = tok.pos + tok.value.length;
    return (brk ? '\n' : '') + tok.type + ' ' + tok.value;
  }).concat(problems.filter((m) => /unterminated/.test(m)).map((m) => 'problem ' + m));
}

const FILES = build.LIB_PAGE_FILES.map((f) => path.join(LIB, f)).concat(APP_FILES);

test('every page file tokenizes identically, line breaks included but after a ";", "{" or ",", after stripping', () => {
  assert.ok(FILES.length > 40, 'the lib and app file lists were found');
  let before = 0;
  let after = 0;
  FILES.forEach((file) => {
    const src = fs.readFileSync(file, 'utf8');
    const out = build.stripJs(src);
    before += src.length;
    after += out.length;
    assert.deepEqual(tokenLines(out), tokenLines(src), path.basename(file));
  });
  assert.ok(after < before * 0.8, 'stripping saves real space (' + before + ' -> ' + after + ')');
});

test('stripJs drops only what it can prove is a comment or a blank the program does without', () => {
  const cases = [
    // [input, expected]
    ['  // a\n  var x = 1;\n', 'var x=1;\n'],
    ['/**\n * doc\n */\nfunction f() {}\n', 'function f(){}\n'],
    ['  /* one line */\nvar y;', 'var y;'],
    // Code after the close: the comment stays, only its indentation goes.
    ['  /* a\n  b */ var z;', '/* a\nb */ var z;'],
    // A '//' line that could be closing a block comment opened mid-line stays.
    ['var a; /* open\n// still */\nvar b;', 'var a; /* open\n// still */\nvar b;'],
    // A string continued across lines keeps its next line verbatim.
    ["var s = 'a\\\n    // b';\n", "var s='a\\\n    // b';\n"],
    // The page-host markers are never comments to drop.
    ['  /*__PCONF_INJECT__*/\n', '/*__PCONF_INJECT__*/\n'],
    // An unterminated block comment is left alone.
    ['/* open\nvar c;', '/* open\nvar c;'],
    // Removing a comment between two lines keeps a break between them (ASI).
    ['return\n// why\nx;', 'return\nx;'],
    // A blank line goes; one line break stays between the code on either side (ASI).
    ['var a\n\n  \nvar b\n', 'var a\nvar b\n'],
    ['return\n\nx;', 'return\nx;'],
    // A comment after code goes, with the blanks before it; the line break stays (ASI).
    ['  var x = 1   // why\nreturn\n', 'var x=1\nreturn\n'],
    // A line of code goes onto one that ends with ';', '{' or ',', where no statement ends; the
    // file's last line break stays.
    ['if (a) {\n  b(1,\n    2);  // c\n  d();\n}\n', 'if(a){b(1,2);d();}\n'],
    ['x = 1\ny = 2;\nz = [\n]\n', 'x=1\ny=2;z=[\n]\n'],
    // A line with a '/' (a comment, regex literal or division the line keeps) or a backtick
    // neither joins nor takes the next line, and one that starts with '-->' (a comment there)
    // stays on its own.
    ['a = 1;\nb = c / d;\ne = 2;\n', 'a=1;\nb = c / d;\ne=2;\n'],
    ['a = 1;\nb = /x/;\n', 'a=1;\nb = /x/;\n'],
    ['a;\nvar t = `x`;\nb;\n', 'a;\nvar t = `x`;\nb;\n'],
    ['a;\n-->x\n', 'a;\n-->x\n'],
    ["f('http://a', \"b'//c\", 'd\\'//'); // e\n", "f('http://a',\"b'//c\",'d\\'//');\n"],
    // The blanks beside punctuation and quotes go, outside the strings and between names,
    // keywords and numbers; a blank stays where two tokens would run on into another, or a
    // comment or '?.' would start.
    ["s = 'a  b' + \"c  d\";  \n", "s='a  b'+\"c  d\";\n"],
    ["return 'x'; case 'a': y = \"b\" in o;\n", "return'x';case'a':y=\"b\"in o;\n"],
    ['for (var k in o) { if (typeof o[k] === x) { return -1; } else { n++; } }\n',
      'for(var k in o){if(typeof o[k]===x){return-1;}else{n++;}}\n'],
    ['a + +b; c - -d; e++ + f; g = h - --i;\n', 'a+ +b;c- -d;e++ +f;g=h- --i;\n'],
    ['if (a < !b) { x = c-- > d ? .5 : 1; }\n', 'if(a< !b){x=c-- >d? .5:1;}\n'],
    ['if (a<! --b) {}\n', 'if(a<! --b){}\n'],
    // Where a '/' comes first, it may start a regex literal the '//' is in, or one with blanks
    // that are its own: the line stays.
    ['s.replace(/\\/\\//, \'\'); // a\n', 's.replace(/\\/\\//, \'\'); // a\n'],
    ['s.replace(/ = /g, x);\n', 's.replace(/ = /g, x);\n'],
    ['x = a / b; // c\n', 'x = a / b; // c\n'],
    ['x(); /* a */ // b\n', 'x(); /* a */ // b\n'],
    // A line that could close a block comment, or hold a backtick, stays.
    ['var a; /* open\nsee http://x */ var b;\n', 'var a; /* open\nsee http://x */ var b;\n'],
    ['var t = `a = b`; // b\n', 'var t = `a = b`; // b\n'],
    // A '//' comment ends at another line terminator too, where the code after it goes on: the
    // line stays.
    ['x(); // a\u2028y();\n', 'x(); // a\u2028y();\n'],
    ['  // a\u2029y();\n', '  // a\u2029y();\n'],
    ['x(); // a\ry();\r\nz = 1;\r\n', 'x(); // a\ry();\r\nz=1;\r\n'],
  ];
  cases.forEach(([input, expected]) => {
    assert.equal(build.stripJs(input), expected, JSON.stringify(input));
  });
});

test('the built page keeps the file markers other tests split on', () => {
  const html = build.buildPage({ appFiles: APP_FILES });
  APP_FILES.forEach((f) => {
    assert.ok(html.indexOf('/* app: ' + path.basename(f) + ' */') !== -1, path.basename(f));
  });
  assert.ok(html.indexOf('/*__PCONF_INJECT__*/') !== -1, 'inject marker preserved');
});
