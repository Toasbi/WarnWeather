// The settings page reaches a real phone as one data: URL, which Android's WebView refuses past
// 2 MiB (test/settings/adapter/settings-url-budget.test.js), so the build minifies the page's
// script (src/pkjs/config-ui/scripts/build-page.js minifyJs). These tests read the GENERATED page:
// it carries every file as minifyJs writes it, and its script parses as ES5, strict mode's early
// errors included, since old Android WebViews run it. A page built with PCONF_MINIFY=0 (DEV.md),
// which leaves the script as the source spells it for debugging, fails the first two.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const build = require('../../../src/pkjs/config-ui/scripts/build-page.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');
const { es5Violations, inlineScripts } = require('../../helpers/es5-lint.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const LIB = path.join(ROOT, 'src/pkjs/config-ui/lib');
const GENERATED = path.join(ROOT, 'src/pkjs/settings/page.generated.js');
// What minifying leaves of stripJs's output at most: 0.75 now, 0.92 with the names inside
// functions kept as written.
const MOST = 0.85;

/**
 * @returns {string} The generated page's HTML.
 */
function page() {
  assert.ok(fs.existsSync(GENERATED),
    'page.generated.js is missing: run `node scripts/build-config-page.js` (mise test does this for you)');
  const text = fs.readFileSync(GENERATED, 'utf8');
  return JSON.parse(text.slice(text.indexOf('"'), text.lastIndexOf('"') + 1));
}

/**
 * Each file of the page's script with its part of the page, split on the marker comments the
 * build writes before each (buildPage).
 * @param {string} html The generated page.
 * @returns {Array<{file: string, part: string}>} The files, in the page's order.
 */
function parts(html) {
  const files = build.LIB_PAGE_FILES.map((f) => ({ file: path.join(LIB, f), marker: '/* ' + f + ' */\n' }))
    .concat(APP_FILES.map((f) => ({ file: f, marker: '/* app: ' + path.basename(f) + ' */\n' })));
  let at = 0;
  const starts = files.map((f) => {
    at = html.indexOf(f.marker, at);
    assert.notEqual(at, -1, path.relative(ROOT, f.file) + ' is not in the generated page');
    return at;
  });
  const end = html.indexOf('\n\nPConf.engine.boot();', at);
  assert.notEqual(end, -1, 'the page boots after its last file');
  return files.map((f, i) => ({ file: f.file,
    part: html.slice(starts[i] + f.marker.length, i + 1 < files.length ? starts[i + 1] - 1 : end) }));
}

test('the page carries every file of its script as minifyJs writes it', () => {
  const stale = parts(page()).filter((p) => p.part !== build.minifyJs(fs.readFileSync(p.file, 'utf8'), p.file))
    .map((p) => path.relative(ROOT, p.file));
  assert.deepEqual(stale, [], 'page.generated.js does not hold these files minified: build it again with '
    + '`node scripts/build-config-page.js`, without PCONF_MINIFY=0');
});

test('minifying takes at least ' + Math.round((1 - MOST) * 100) + '% off the page\'s script', () => {
  let minified = 0;
  let compacted = 0;
  parts(page()).forEach((p) => {
    assert.equal(p.part.indexOf('\n'), -1, path.relative(ROOT, p.file) + ' reaches the page on more than one line');
    minified += p.part.length;
    compacted += build.stripJs(fs.readFileSync(p.file, 'utf8')).length;
  });
  assert.ok(minified <= MOST * compacted, 'the page\'s script is ' + minified + ' characters, '
    + (minified / compacted).toFixed(3) + ' of what stripJs leaves of its files');
});

// acorn, which comes with terser (terser parses with its own parser), reads the minified script:
// ecmaVersion 5 refuses ES2015 syntax, and under the page's "use strict" a duplicate key, a
// duplicate parameter, `with` and an octal literal.
// es5-lint.js adds a function declaration inside a block, which acorn lets through, and the
// ES2015 built-ins nothing polyfills (test/repo/config-es5.test.js holds the sources to the same).
test('the page\'s minified script parses as ES5, strict mode\'s early errors included', () => {
  const acorn = require(require.resolve('acorn', { paths: [path.dirname(require.resolve('terser/package.json'))] }));
  const scripts = inlineScripts(page());
  assert.ok(scripts.length > 0, 'the page has an inline script');
  scripts.forEach((script, i) => {
    assert.ok(/^\s*(['"])use strict\1/.test(script), 'script ' + i + ' opens with "use strict"');
    assert.doesNotThrow(() => acorn.parse(script, { ecmaVersion: 5, sourceType: 'script' }), 'script ' + i);
    assert.deepEqual(es5Violations(script).map((v) => 'line ' + v.line + ': ' + v.message), [], 'script ' + i);
  });
});
