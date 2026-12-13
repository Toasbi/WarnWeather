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

// The dev preview's page, and the tests' page harness's, which keeps one build and one schema text for
// every boot: a built page with its injected line, by the writer of the page a phone opens.
test('fillPreview fills a built page\'s injected line, with the preview\'s values where none are given', () => {
  const page = 'A/*__PCONF_INJECT__*/B';
  assert.equal(build.fillPreview(page, { schemaText: '{s:1}' }),
    'AINJECTED_SCHEMA={s:1};INJECTED_CFG={};INJECTED_ENV=null;INJECTED_USERDATA={};INJECTED_RETURN="#";B');
  assert.equal(build.fillPreview(page, { schemaText: 'null', cfg: { a: 'x' }, env: { color: true }, userData: { u: 1 },
    returnTo: 'r' }), 'AINJECTED_SCHEMA=null;INJECTED_CFG={a:\'x\'};INJECTED_ENV={color:true};INJECTED_USERDATA={u:1};'
    + 'INJECTED_RETURN="r";B');
  assert.throws(() => build.fillPreview('AB', { schemaText: '{s:1}' }), /missing \/\*__PCONF_INJECT__\*\//,
    'a page without its marker');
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

// The page's script is minified (build-page.js minifyJs), and the files, the shell and generateUrl
// find each other by their top-level names, so those stay; so do property names and strings.
test('minifyJs shortens the names inside functions and keeps every name another file reads', () => {
  const src = "var TopLevel = { key: 'v' };\n"
    + 'function topFn(argumentName) { return argumentName + TopLevel.key; }\n'
    + '(function () {\n'
    + '  var longLocalName = window.PConf;\n'
    + "  longLocalName.blocks.register('demo', function (ctx) { return ctx['in'] + '</script>' + 'caf\\u00e9'; });\n"
    + '  function settle(el) { void el.offsetWidth; return el; }\n'
    + '  window.Settle = settle;\n'
    + '})();\n';
  const out = build.minifyJs(src, path.join(os.tmpdir(), 'pconf-fixture-minify.js'));
  ['var TopLevel=', 'function topFn(', 'TopLevel.key', "window.PConf.blocks.register('demo'", 'window.Settle=']
    .forEach((s) => assert.ok(out.indexOf(s) !== -1, 'missing ' + s + ' in ' + out));
  ['argumentName', 'longLocalName', 'settle'].forEach((name) =>
    assert.equal(out.indexOf(name), -1, name + ' is a local: ' + out));
  assert.equal(out.indexOf('\n'), -1, 'one line');
  assert.equal(out.indexOf('use strict'), -1, 'the shell opens the script with the directive');
  // Reading offsetWidth lays the page out (wizard.js forces a reflow between two class flips with it).
  assert.ok(out.indexOf('.offsetWidth') !== -1, 'a property read stays: ' + out);
  assert.ok(out.indexOf("['in']") !== -1, 'a property stays as the source spells it');
  assert.ok(out.indexOf('<\\/script') !== -1 && out.indexOf('</script') === -1, 'nothing ends the page\'s <script>');
  assert.ok(out.indexOf('caf\\xe9') !== -1, 'a letter beyond ASCII goes as its escape');
});

test('minifyJs names the file and its line when terser cannot read it', () => {
  assert.throws(() => build.minifyJs('var a = 1;\nvar = 2;\n', path.join(os.tmpdir(), 'pconf-broken.js')),
    /terser could not minify .*pconf-broken\.js \(line 2, column 4\)/);
});

// Every test that builds the page minifies its files again, so minifyJs keeps each file's result
// in node_modules/.cache and makes it again only when the file (or terser, or this script) changed.
test('minifyJs keeps a file\'s result until the file changes', (t) => {
  const file = path.join(__dirname, 'pconf-minify-cache-probe.js');
  const modules = path.dirname(path.dirname(require.resolve('terser/package.json')));
  const kept = path.join(modules, '.cache', 'pebble-config-ui',
    path.relative(path.dirname(modules), file).split(path.sep).join('__') + '.min');
  t.after(() => fs.rmSync(kept, { force: true }));
  fs.rmSync(kept, { force: true });
  const first = build.minifyJs('function a(longName) { return longName + 1; }\n', file);
  assert.match(first, /^function a\((\w)\)\{return \1\+1\}$/);
  const text = fs.readFileSync(kept, 'utf8');
  assert.match(text, /^[0-9a-f]{64}\n/, 'the hash it was made under, then the result');
  assert.equal(text.slice(65), first);
  // A kept result is what the next build takes.
  fs.writeFileSync(kept, text.slice(0, 65) + 'kept');
  assert.equal(build.minifyJs('function a(longName) { return longName + 1; }\n', file), 'kept');
  assert.match(build.minifyJs('function a(longName) { return longName + 2; }\n', file),
    /^function a\((\w)\)\{return \1\+2\}$/, 'a changed file is minified again');
});

// PCONF_MINIFY=0 (DEV.md) builds the page with the names its source gives, to read it in a
// browser's developer tools.
test('PCONF_MINIFY=0 leaves the page\'s script as stripJs compacts it', (t) => {
  const appFile = path.join(os.tmpdir(), 'pconf-fixture-names.js');
  const src = '// a comment\nfunction keepsItsName(argumentName) {\n  return argumentName;\n}\n';
  fs.writeFileSync(appFile, src);
  const before = process.env.PCONF_MINIFY;
  t.after(() => {
    if (before === undefined) { delete process.env.PCONF_MINIFY; } else { process.env.PCONF_MINIFY = before; }
  });
  delete process.env.PCONF_MINIFY;
  assert.equal(build.minifies(), true);
  assert.match(build.buildPage({ appFiles: [appFile] }),
    /\/\* app: pconf-fixture-names\.js \*\/\nfunction keepsItsName\((\w)\)\{return \1\}\n/);
  process.env.PCONF_MINIFY = '0';
  assert.equal(build.minifies(), false);
  const page = build.buildPage({ appFiles: [appFile] });
  assert.ok(page.indexOf('/* app: pconf-fixture-names.js */\n' + build.stripJs(src) + '\n') !== -1);
  assert.ok(page.indexOf('function keepsItsName(argumentName){') !== -1);
});
