'use strict';
// test/forecast-graphs/domain/graph-style-forms.test.js — the forms the graphs' item takes beside the
// one the page writes (src/pkjs/forecast-graphs/domain/graph-style-forms.js): a preset's (leanItem),
// the stored one it comes back as (fullItem) and a visit's (healItem). The item itself, a style's
// settings and the wire are test/forecast-graphs/domain/graph-styles.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');

const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
const forms = require('../../../src/pkjs/forecast-graphs/domain/graph-style-forms.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');

/**
 * A parsed name list: the six graphs' (graph-styles.js MAX_STYLES).
 * @param {Array} head The first entries.
 * @param {*} fill The rest's value.
 * @returns {Array}
 */
function upToMax(head, fill) {
  return head.concat(Array(GS.MAX_STYLES - head.length).fill(fill));
}

/**
 * A parsed style or look list: the six, then the template graphs (graph-styles.js TEMPLATE
 * GRAPHS).
 * @param {Array} head The first entries.
 * @param {*} fill The rest's value.
 * @returns {Array}
 */
function upToAll(head, fill) {
  return head.concat(Array(GS.ALL_STYLES - head.length).fill(fill));
}

test('the page loads the forms after the model they read, before the graphs\' page and the presets\' look, which '
  + 'bind them at load', () => {
  // APP_FILES holds absolute paths.
  const at = (f) => APP_FILES.findIndex((p) => p.endsWith('/' + f));
  const forms = at('src/pkjs/forecast-graphs/domain/graph-style-forms.js');
  assert.ok(forms !== -1, 'on the page');
  assert.ok(at('src/pkjs/forecast-graphs/domain/graph-styles.js') < forms, 'after graph-styles.js');
  ['src/pkjs/page/forecast-graphs/graph-styles-page.js', 'src/pkjs/page/settings/saved-presets-look.js']
    .forEach((f) => assert.ok(forms < at(f), 'before ' + f));
});

test('healItem: every governed value in each style, in GOVERNED\'s order, one it lacked at the first graph\'s; it draws as before', () => {
  // A graph stored before Grid lines and Grid line values were a graph's (4ce2ee15), its keys the other
  // way round, beside a template graph; the first graph's own grid on.
  const flat = { gridLines: true, gridValues: 'right', secondaryLine: 'feels', thirdLine: 'uv' };
  const old = { thirdLine: 'cloud', secondaryLine: 'temp' };
  const template = { gridLines: false, secondaryLine: 'precip_prob' };
  const looks = upToAll([], '');
  looks[6] = 'rain';
  const S = Object.assign({}, flat, { graphStyles: JSON.stringify({ looks: looks,
    styles: upToAll([null, old, null, null, null, null, template], null), names: upToMax(['', 'Old'], '') }) });
  const before = [1, 6].map((k) => GS.valuesOf(S, k));
  forms.healItem(S);
  const healed = GS.parse(S);
  assert.deepEqual(Object.keys(healed.styles[1]), GS.GOVERNED.filter((k) => k in flat || k in old), 'GOVERNED\'s order');
  assert.deepEqual([healed.styles[1].gridLines, healed.styles[1].gridValues, healed.styles[1].thirdLine],
    [true, 'right', 'cloud'], 'what it lacked at the first graph\'s; its own kept');
  assert.equal(healed.styles[6].gridLines, false, 'a template graph\'s own');
  assert.deepEqual([1, 6].map((k) => GS.valuesOf(S, k)), before, 'every graph draws as before');
  assert.equal(S.graphStyles.indexOf('{"names":'), 0, 'the item as stringify writes it');
  const text = S.graphStyles;
  forms.healItem(S);
  assert.equal(S.graphStyles, text, 'idempotent');
  // Two settings whose graphs draw alike hold one text.
  const turned = Object.assign({}, flat, { graphStyles: JSON.stringify({ names: upToMax(['', 'Old'], ''), looks: looks,
    styles: upToAll([null, Object.assign({}, flat, old), null, null, null, null,
      Object.assign({}, flat, template)], null) }) });
  forms.healItem(turned);
  assert.equal(turned.graphStyles, text);
  ['', undefined].forEach((raw) => {
    const T = { graphStyles: raw };
    forms.healItem(T);
    assert.equal(T.graphStyles, raw, JSON.stringify(raw) + ' stays');
  });
});


test('leanItem and fullItem copy a style with a key \'__proto__\' JSON made a property, and no copy takes it as its prototype', () => {
  const item = JSON.parse('{"names": ["", "Week"], "__proto__": {"polluted": true}, "styles": [null, '
    + '{"secondaryLine": "feels", "gridLines": false, "__proto__": {"polluted": true}}]}');
  const copies = [forms.leanItem(item, (key, v) => v === false), forms.fullItem(item, () => undefined)];
  copies.forEach((copy, i) => {
    assert.equal(Object.getPrototypeOf(copy), Object.prototype, i + ': the item');
    assert.equal(Object.getPrototypeOf(copy.styles[1]), Object.prototype, i + ': its style');
    assert.equal(copy.polluted, undefined);
    assert.equal(copy.styles[1].polluted, undefined);
    assert.equal(Object.prototype.hasOwnProperty.call(copy.styles[1], '__proto__'), false, i + ': the key left out');
  });
  assert.deepEqual(copies[0].styles[1], { secondaryLine: 'feels' }, 'lean: a value at its default left out');
  assert.deepEqual(copies[1].styles[1], { secondaryLine: 'feels', gridLines: false }, 'full: every value it holds');
  assert.deepEqual(copies[0].names, ['', 'Week']);
  assert.equal(({}).polluted, undefined, 'nothing reached Object.prototype');
});
