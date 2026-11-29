const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const build = require('../scripts/build-page.js');

test('buildPage concatenates lib + app files, boot last, markers handled', () => {
  const appFile = path.join(os.tmpdir(), 'pconf-fixture-blocks.js');
  fs.writeFileSync(appFile, "PConf.blocks.register('demo', function () { return '<i>x</i>'; });\n");
  const html = build.buildPage({ appFiles: [appFile] });
  assert.equal(html.indexOf('/*__PCONF_CONCAT__*/'), -1, 'concat marker consumed');
  assert.ok(html.indexOf('/*__PCONF_INJECT__*/') !== -1, 'inject marker preserved');
  ['PConf.showWhen', 'PConf.engine', "PConf.blocks.register('demo'", 'PConf.engine.boot();']
    .forEach((s) => assert.ok(html.indexOf(s) !== -1, 'missing ' + s));
  assert.ok(html.indexOf('PConf.engine.boot();') > html.indexOf("PConf.blocks.register('demo'"), 'boot after app registration');
});

// The style sheets reach the phone compacted (build-page.js compactCss): a blank costs the page's
// data: URL three characters.
test('compactCss drops the comments and the blanks the CSS does not need, and nothing else', () => {
  const cases = [
    ['a { color: red; margin: 0 auto; }', 'a{color:red;margin:0 auto}'],
    ['/* a note */\n  a { b: c; }\n  /* another */\n', 'a{b:c}'],
    ['@media (max-width: 360px) {\n  .a { b: c; }\n}\n', '@media (max-width:360px){.a{b:c}}'],
    // Strings stay whole, blanks, braces and all.
    ['a { content: ": , ; { }"; background: url("x y.svg"); }', 'a{content:": , ; { }";background:url("x y.svg")}'],
    // calc() needs the blanks around '+' and '-'.
    ['b { width: calc(100% - 32px); bottom: calc(6px + env(x)); }', 'b{width:calc(100% - 32px);bottom:calc(6px + env(x))}'],
    // A combinator's blank stays, and so does the one before a descendant's pseudo-class.
    ['.a .b :hover, .c > .d { x: y }', '.a .b :hover,.c > .d{x:y}'],
    ["x { font: 600 12px 'Inter', sans-serif !important; }", "x{font:600 12px 'Inter',sans-serif !important}"]
  ];
  cases.forEach(([css, out]) => assert.equal(build.compactCss(css), out, css));
  assert.equal(build.compactCss('  /*__PCONF_FONT_LICENSE__*/\n  @font-face { a: b; }'), '/*__PCONF_FONT_LICENSE__*/ @font-face{a:b}',
    'the page\'s markers stay');
});

test('the page\'s style sheet is compacted, and every comment the build drops stood between blanks', () => {
  const shell = fs.readFileSync(path.join(__dirname, '..', 'lib', 'shell.html'), 'utf8');
  const css = shell.slice(shell.indexOf('<style>') + 7, shell.indexOf('</style>'));
  // A comment glued to a token on both sides would join two tokens once it goes.
  const glued = [];
  css.replace(/\/\*[\s\S]*?\*\//g, (comment, at) => {
    const before = css.charAt(at - 1);
    const after = css.charAt(at + comment.length);
    if (!/^[\s{};]?$/.test(before) || !/^\s?$/.test(after)) { glued.push(comment.slice(0, 40)); }
    return comment;
  });
  assert.deepEqual(glued, []);
  const page = build.buildPage({});
  const sheet = page.slice(page.indexOf('<style>') + 7, page.indexOf('</style>'));
  // The font's licence, filled in after the sheet is compacted, keeps its lines.
  assert.ok(sheet.indexOf('/* Copyright 2016 The Inter Project Authors') !== -1);
  const rest = sheet.replace(/\/\* Copyright[\s\S]*?\*\//, '');
  assert.equal(rest.indexOf('/*'), -1, 'no comment but the licence');
  assert.equal(rest.indexOf('\n'), -1, 'no line break');
  assert.ok(sheet.indexOf('.cd-range .cd-to{color:var(--hint);font-size:13px}') !== -1, 'a rule as it ships');
});
