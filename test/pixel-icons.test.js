// test/pixel-icons.test.js — the pixel icons' watch build step (scripts/pixel-icons/
// gen_watch_icons.js; scripts/pixel-icons/README.md): every drawing in resources/pixel-icons.json
// becomes a grid of its pixels and faded pixels as the watch draws them, a resource on the watches
// that draw that size, an entry in the lookup table of each watch family that draws it, and on
// Pebble Classic and Steel the icon's bit mask in status_row_aplite.c.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const gen = require('../scripts/pixel-icons/gen_watch_icons.js');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'pixel-icons', 'gen_watch_icons.js');
const PIXELS = JSON.parse(fs.readFileSync(path.join(ROOT, 'resources', 'pixel-icons.json'), 'utf8'));

/**
 * '#'/'.' rows of a w x h drawing.
 * @param {number} w Columns.
 * @param {number} h Rows.
 * @param {function(number, number): boolean} on Whether pixel (x, y) is set.
 * @returns {!Array<string>} The rows.
 */
function drawing(w, h, on) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let r = '';
    for (let x = 0; x < w; x++) { r += on(x, y) ? '#' : '.'; }
    rows.push(r);
  }
  return rows;
}

/**
 * A drawing's pixels as levels, by "x,y": its ink at 3, its faded pixels (thirds 1 or 2) over it.
 * @param {!Array<!Array<number>>} ink [x, y] of each ink pixel.
 * @param {!Array<!Array<number>>=} faded [x, y, thirds] of each faded pixel.
 * @returns {!Map<string, number>}
 */
function levels(ink, faded = []) {
  const out = new Map(ink.map(([x, y]) => [x + ',' + y, 3]));
  faded.forEach(([x, y, thirds]) => out.set(x + ',' + y, thirds));
  return out;
}

/**
 * The ink a black and white watch draws of levels: the pixels at 3.
 * @param {!Map<string, number>} m By "x,y".
 * @returns {!Set<string>}
 */
function ink(m) {
  return new Set([...m].filter(([, v]) => v === 3).map(([k]) => k));
}

/**
 * The pixels a lit map holds, as [x, y].
 * @param {!Map<string, number>} m By "x,y".
 * @returns {!Array<!Array<number>>}
 */
function points(m) {
  return [...m.keys()].map((k) => k.split(',').map(Number));
}

test('the generated files match resources/pixel-icons.json', () => {
  const r = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('the icon catalogue gives every drawing the watch icon ids it serves, ids the watch defines, each once', () => {
  const catalogue = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'pixel-icons', 'icons.json'), 'utf8')).icons;
  const keys = catalogue.map((i) => i.key);
  assert.ok(keys.length > 30, 'read the catalogue');
  assert.equal(new Set(keys).size, keys.length, 'each key once');
  assert.deepEqual(Object.keys(gen.ICON_IDS), keys, 'the build reads the catalogue');
  const ids = [].concat(...catalogue.map((i) => i.ids));
  assert.equal(new Set(ids).size, ids.length, 'an icon id takes one drawing');
  const headers = ['src/c/appendix/status_line.h', 'src/c/layers/status_icon_size.h']
    .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  for (const id of ids) {
    assert.match(headers, new RegExp('(^\\s*' + id + ' = \\d+,|#define ' + id + ' )', 'm'), id);
  }
});

test('a drawing\'s file holds its box and each pixel\'s thirds of the ink, in the smallest grid round what it lights', () => {
  // Ink alone: a bit a pixel. The box (5 by 3) is wider and taller than the grid (3 by 2).
  const plain = gen.gridFile(levels([[1, 1], [3, 2], [2, 1]]), 5, 3, 'plain');
  assert.deepEqual([...plain.subarray(0, gen.GRID_HEAD)], [5, 3, 1, 1, 3, 2, 1], 'box, grid left and top, grid width and rows, bits a pixel');
  assert.equal(plain.length, gen.GRID_HEAD + 1, 'six pixels: a byte');
  assert.equal(plain[gen.GRID_HEAD], 0b100011, 'row by row, the first pixel in the low bit');
  // A faded pixel left of and above the ink: the grid starts at -1, two bits a pixel.
  const faded = gen.gridFile(levels([[0, 0], [1, 0]], [[-1, -1, 1], [1, 0, 2]]), 2, 1, 'faded');
  assert.deepEqual([...faded.subarray(0, gen.GRID_HEAD)], [2, 1, 0xFF, 0xFF, 3, 2, 2]);
  assert.deepEqual([...faded.subarray(gen.GRID_HEAD)], [0b00000001, 0b00001011], 'a third at -1,-1; ink, then two thirds');
  for (const [buf, want] of [[plain, levels([[1, 1], [3, 2], [2, 1]])], [faded, levels([[0, 0], [1, 0]], [[-1, -1, 1], [1, 0, 2]])]]) {
    assert.deepEqual(gen.readGrid(buf).levels, want, 'read back as written');
  }
  // Random drawings, at one bit and two, read back as written.
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 40; i++) {
    const m = new Map();
    const shaded = i % 2 === 1;
    for (let y = -1; y < 17; y++) {
      for (let x = -1; x < 19; x++) {
        if (rand() < 0.35) m.set(x + ',' + y, shaded ? 1 + Math.floor(rand() * 3) : 3);
      }
    }
    m.set('5,5', 3);
    const file = gen.gridFile(m, 19, 17, 'scatter ' + i);
    const back = gen.readGrid(file);
    assert.deepEqual(back.levels, m, 'scatter ' + i);
    assert.deepEqual([back.w, back.h, back.bits], [19, 17, [...m.values()].every((v) => v === 3) ? 1 : 2], 'scatter ' + i);
  }
  assert.throws(() => gen.gridFile(new Map(), 3, 3, 'blank'), /blank: nothing to draw/);
  assert.throws(() => gen.gridFile(levels([[0, 0], [300, 0]]), 301, 3, 'wide'), /larger than its file can say/);
});

/**
 * The header's three tables: the Pebble Time 2's, the black and white 144 px watches' and the
 * colour one's.
 * @param {string} h status_pixel_icons.generated.h.
 * @returns {{emery: string, bw: string, colour: string}}
 */
function sections(h) {
  const m = h.match(/#if defined\(PBL_PLATFORM_EMERY\)([\s\S]*)#elif defined\(PBL_BW\)([\s\S]*)#else([\s\S]*)#endif/);
  assert.ok(m, 'one section per watch family');
  return { emery: m[1], bw: m[2], colour: m[3] };
}

test('each watch family lists only the drawings built for it', () => {
  const h = gen.header(
    [['STATUS_ICON_COND_SUN', 11, 'RESOURCE_ID_PX_SUN_11', ['basalt', 'bw']],
      ['STATUS_ICON_COND_SUN', 13, 'RESOURCE_ID_PX_SUN_13', ['basalt', 'emery']],
      ['STATUS_ICON_COND_SUN', 13, 'RESOURCE_ID_PX_SUN_13_BW', ['bw']],
      ['STATUS_ICON_COND_SUN', 15, 'RESOURCE_ID_PX_SUN_15', ['emery']]]);
  const { emery, bw, colour } = sections(h);
  assert.match(emery, /STATUS_PIXEL_ICON_COUNT 2\n/);
  assert.match(emery, /PX_SUN_13\)/);
  assert.match(emery, /PX_SUN_15/);
  assert.doesNotMatch(emery, /PX_SUN_11|_BW/);
  assert.match(colour, /STATUS_PIXEL_ICON_COUNT 2\n/);
  assert.match(colour, /PX_SUN_11/);
  assert.match(colour, /PX_SUN_13\)/);
  assert.doesNotMatch(colour, /PX_SUN_15|_BW/);
  assert.match(bw, /STATUS_PIXEL_ICON_COUNT 2\n/);
  assert.match(bw, /PX_SUN_11/);
  assert.match(bw, /PX_SUN_13_BW\)/, 'the black and white watches: their own drawing of a size');
  assert.doesNotMatch(bw, /PX_SUN_13\)|PX_SUN_15/);
  assert.doesNotMatch(h, /RAIN/, 'one table: the rain alert takes its drawings by id (status_rain_glyph)');
  const none = gen.header([]);
  assert.equal(none.match(/COUNT 0\n/g).length, 3, 'no drawings: every family\'s table empty');
  assert.equal(none.match(/\{ 0, 0, 0 \}/g).length, 3, 'and still an array C accepts');
});

test('every drawing becomes a resource and a table entry per family and box, keyed by them', () => {
  // Drawings that leave their top and bottom rows blank: the watch centres a drawing's box, so
  // the blank rows stay, its seat; only the columns left of the ink fall away.
  const art = (w, rows) => drawing(w, rows, (x, y) => y > 0 && y < rows - 1 && (x === 3 || y === 2));
  const doc = { icons: {
    RAIN: { sizes: {
      'emery-15': { pixels: art(23, 15) },
      'basalt-11': { pixels: art(19, 11) },
      'basalt-13': { pixels: art(21, 13) },
      'emery-13': { pixels: art(21, 13) },
    } },
    HEAVY_RAIN: { sizes: { 'emery-17': { pixels: art(25, 17) } } },
    SUN: { sizes: { 'basalt-11': { pixels: art(19, 11) } } },
  } };
  const files = gen.outputs(doc);
  const grids = Object.keys(files).filter(f => f.endsWith('.grid'));
  assert.deepEqual(grids.map(f => path.basename(f)).sort(), ['PX_HEAVY_RAIN_EMERY_17.grid', 'PX_RAIN_BASALT_11.grid',
    'PX_RAIN_BASALT_13.grid', 'PX_RAIN_EMERY_13.grid', 'PX_RAIN_EMERY_15.grid', 'PX_SUN_BASALT_11.grid'], 'every icon\'s sizes');
  assert.ok(grids.every(f => path.dirname(f) === gen.DATA_DIR));
  const rain11 = gen.readGrid(files[path.join(gen.DATA_DIR, 'PX_RAIN_BASALT_11.grid')]);
  assert.deepEqual([rain11.w, rain11.h], [19, 11], 'as wide as its ink, as tall as its box');
  assert.equal(Math.min(...points(rain11.levels).map(p => p[1])), 1, 'its top row blank: the ink a row down in the box');
  assert.equal(Math.min(...points(rain11.levels).map(p => p[0])), 0, 'its ink from the first column');
  assert.deepEqual(rain11.levels, levels(gen.boxPixels(art(19, 11))), 'its pixels');

  const pkgNow = JSON.parse(fs.readFileSync(gen.PACKAGE, 'utf8')).pebble.resources.media;
  const media = JSON.parse(files[gen.PACKAGE]).pebble.resources.media;
  assert.deepEqual(media.filter(m => !/^PX_/.test(m.name)), pkgNow.filter(m => !/^PX_/.test(m.name)),
    'every other resource stays as it is');
  assert.deepEqual(media.filter(m => /^PX_/.test(m.name)).map(m => [m.name, m.file, m.type, m.targetPlatforms]), [
    ['PX_RAIN_BASALT_11', 'data/PX_RAIN_BASALT_11.grid', 'raw', ['basalt', 'diorite', 'flint']],
    ['PX_RAIN_BASALT_13', 'data/PX_RAIN_BASALT_13.grid', 'raw', ['basalt', 'diorite', 'flint']],
    ['PX_RAIN_EMERY_13', 'data/PX_RAIN_EMERY_13.grid', 'raw', ['emery', 'gabbro']],
    ['PX_RAIN_EMERY_15', 'data/PX_RAIN_EMERY_15.grid', 'raw', ['emery', 'gabbro']],
    ['PX_HEAVY_RAIN_EMERY_17', 'data/PX_HEAVY_RAIN_EMERY_17.grid', 'raw', ['emery', 'gabbro']],
    ['PX_SUN_BASALT_11', 'data/PX_SUN_BASALT_11.grid', 'raw', ['basalt', 'diorite', 'flint']],
  ], 'one resource per drawing, on its family\'s watches');

  const h = files[gen.HEADER];
  const { emery, bw, colour } = sections(h);
  for (const others of [bw, colour]) {
    assert.match(others, /\{ STATUS_ICON_COND_RAIN, 11, PX_RES\(PX_RAIN_BASALT_11\) \}/, 'the condition icon\'s, and the rain alert\'s rain bucket\'s');
    assert.match(others, /\{ STATUS_ICON_COND_SUN, 11, PX_RES\(PX_SUN_BASALT_11\) \}/);
    assert.doesNotMatch(others, /EMERY/);
  }
  const tables = (t) => t.replace(/^\/\/.*\n/gm, '');
  assert.equal(tables(bw), tables(colour), 'every size in its pixel drawing: both 144 px families draw the same');
  assert.match(emery, /\{ STATUS_ICON_COND_RAIN, 13, PX_RES\(PX_RAIN_EMERY_13\) \}/, 'the Time 2 its own 13 px box');
  assert.match(emery, /\{ STATUS_ICON_COND_RAIN, 15, PX_RES\(PX_RAIN_EMERY_15\) \}/);
  assert.match(emery, /\{ STATUS_ROW_ICON_HEAVY_RAIN, 17, PX_RES\(PX_HEAVY_RAIN_EMERY_17\) \}/, 'the rain alert\'s heavy bucket');
  assert.doesNotMatch(emery, /BASALT/);
  assert.equal(files[gen.APLITE_C], fs.readFileSync(gen.APLITE_C, 'utf8'), 'no mask: the aplite file as it is');

  // A size keyed by anything else, or a box with no middle row, is refused.
  assert.throws(() => gen.outputs({ icons: { SUN: { sizes: { '11': { pixels: art(19, 11) } } } } }), /keyed <basalt\|emery>-<box>/);
  assert.throws(() => gen.outputs({ icons: { SUN: { sizes: { 'chalk-11': { pixels: art(19, 11) } } } } }), /keyed/);
  assert.throws(() => gen.outputs({ icons: { SUN: { sizes: { 'basalt-11': { pixels: art(19, 12) } } } } }), /odd number of rows/);
});

test('a size is its pixels and faded pixels: an entry that keeps lines or a version is refused', () => {
  const art = drawing(9, 11, (x, y) => y > 1 && y < 9 && x === 4);
  assert.deepEqual(gen.GONE, ['version', 'old', 'drawing']);
  for (const [extra, said] of [
    [{ version: 'old', old: { lines: [[[0, 2], [0, 8]]], w: 1, h: 11 } }, /SUN basalt-11: version, old: a size is its pixels and faded pixels now/],
    [{ version: 'drawing', drawing: { lines: [[[0, 2], [0, 8]]], w: 1, h: 11 } }, /version, drawing:/],
    [{ version: 'pixel' }, /SUN basalt-11: version:/],
    [{ drawing: { lines: [[[0, 2], [0, 8]]], w: 1, h: 11 } }, /SUN basalt-11: drawing: .*export it from the icon creator again/],
  ]) {
    assert.throws(() => gen.outputs({ icons: { SUN: { sizes: { 'basalt-11': { pixels: art, ...extra } } } } }), said);
  }
  const plain = gen.outputs({ icons: { SUN: { sizes: { 'basalt-11': { pixels: art } } } } });
  assert.deepEqual(gen.readGrid(plain[path.join(gen.DATA_DIR, 'PX_SUN_BASALT_11.grid')]).levels, levels(gen.boxPixels(art)), 'its pixels alone: built');
});

test('the icon creator\'s smoothed mark: true or left out, never on a mask, and the watch draws the size as it would without it', () => {
  const art = drawing(9, 11, (x, y) => y > 1 && y < 9 && x === 4);
  const faded = ['.1.', '.2.', '...', '...', '...', '...', '...', '...', '...'];
  const files = (s) => gen.outputs({ icons: { SUN: { sizes: { 'basalt-11': s } } } });
  const marked = files({ pixels: art, smoothed: true, faded });
  const bare = files({ pixels: art, faded });
  for (const name of Object.keys(bare).filter((f) => f.endsWith('.grid'))) {
    assert.deepEqual(marked[name], bare[name], path.basename(name) + ': the same file');
  }
  for (const bad of [false, 'yes', 1]) {
    assert.throws(() => files({ pixels: art, smoothed: bad }), /SUN basalt-11: smoothed is true or left out/);
  }
  assert.throws(() => gen.outputs({ icons: { SUN: { sizes: { A: { pixels: art, smoothed: true } } } } }), /SUN: the Pebble Classic\/Steel mask is its pixels alone, not smoothed/);
});

test('a size\'s faded pixels go in the colour watches\' drawing, from the top left of its ink; the black and white watches draw its ink alone', () => {
  // An L in an 11-row box, its ink in columns 3 to 5 and rows 2 to 6: the box starts at its ink's
  // left, so the ink's top left is (0, 2) there.
  const ell = drawing(9, 11, (x, y) => y >= 2 && y <= 6 && (x === 3 || (y === 6 && x >= 3 && x <= 5)));
  // Rows over its ink and a pixel round it: a third above and left of the ink and one inside its
  // box, two thirds right of it and on its corner pixel.
  const faded = ['1....', '..1..', '.....', '.....', '.....', '.2..2', '.....'];
  const inBox = [[-1, 1, 1], [1, 2, 1], [3, 6, 2], [0, 6, 2]];
  const doc = { icons: { SUN: { sizes: {
    'basalt-11': { pixels: ell, faded },
    'emery-13': { pixels: ell, faded },
    'emery-15': { pixels: ell },
  } } } };
  const files = gen.outputs(doc);
  const at = (name) => gen.readGrid(files[path.join(gen.DATA_DIR, name + '.grid')]);
  const px = gen.boxPixels(ell);
  // Its ink, its faded pixels over it, the one on the corner pixel too.
  for (const name of ['PX_SUN_BASALT_11', 'PX_SUN_EMERY_13']) {
    assert.deepEqual(at(name).levels, levels(px, inBox), name + ': its pixels and its faded pixels over them');
    assert.equal(at(name).bits, 2, name + ': two bits a pixel');
  }
  // The black and white watches: the ink alone, in a file of its own, as the corner pixel a faded
  // pixel shades is ink to them.
  assert.deepEqual(at('PX_SUN_BASALT_11_BW').levels, levels(px), 'its ink');
  assert.equal(at('PX_SUN_BASALT_11_BW').bits, 1, 'a bit a pixel');
  assert.equal(files[path.join(gen.DATA_DIR, 'PX_SUN_EMERY_13_BW.grid')], undefined, 'the Pebble Time 2 needs none');
  assert.deepEqual([at('PX_SUN_EMERY_15').levels, at('PX_SUN_EMERY_15').bits], [levels(px), 1], 'a size without faded pixels: its ink, a bit a pixel');
  const media = JSON.parse(files[gen.PACKAGE]).pebble.resources.media.filter((m) => /^PX_SUN_BASALT/.test(m.name));
  assert.deepEqual(media.map((m) => [m.name, m.targetPlatforms]), [
    ['PX_SUN_BASALT_11', ['basalt']], ['PX_SUN_BASALT_11_BW', ['diorite', 'flint']],
  ], 'a drawing whose ink the black and white watches draw otherwise: the colour watch\'s and theirs apart');
  const { bw, colour } = sections(files[gen.HEADER]);
  assert.match(colour, /\{ STATUS_ICON_COND_SUN, 11, PX_RES\(PX_SUN_BASALT_11\) \}/);
  assert.match(bw, /\{ STATUS_ICON_COND_SUN, 11, PX_RES\(PX_SUN_BASALT_11_BW\) \}/);
  // Faded pixels only beside the ink: the black and white watches draw its ink from the same file.
  const beside = gen.outputs({ icons: { SUN: { sizes: { 'basalt-11': { pixels: ell, faded: ['1....', '..1..', '.....', '.....', '.....', '....2', '.....'] } } } } });
  const one = JSON.parse(beside[gen.PACKAGE]).pebble.resources.media.filter((m) => /^PX_/.test(m.name));
  assert.deepEqual(one.map((m) => [m.name, m.targetPlatforms]), [['PX_SUN_BASALT_11', ['basalt', 'diorite', 'flint']]],
    'one file for all three');
  assert.deepEqual(ink(gen.readGrid(beside[path.join(gen.DATA_DIR, 'PX_SUN_BASALT_11.grid')]).levels), ink(levels(px)), 'its ink, all of it');

  const refused = (sizeFaded) => () => gen.outputs({ icons: { SUN: { sizes: { 'basalt-11': { pixels: ell, faded: sizeFaded } } } } });
  assert.throws(refused(faded.slice(1)), /SUN basalt-11: faded is 7 rows of 5 of "\.", "1" and "2", over its ink and a pixel round it/);
  assert.throws(refused(faded.map(r => r + '.')), /7 rows of 5/);
  assert.throws(refused(faded.map(r => r.replace('2', '3'))), /7 rows of 5/);
  assert.throws(refused(faded.map(r => r.replace(/[12]/g, '.'))), /with a faded pixel/);
  assert.throws(refused({ x: 1 }), /7 rows of 5/);
  assert.throws(() => gen.outputs({ icons: { GUST: { sizes: { A: { pixels: ['#'], faded: ['...', '.1.', '...'] } } } } }), /mask has no faded pixels/);
});

// The files the watches load, as committed (the first test holds them to the generator): the
// colour watches' holds a drawing's pixels and faded pixels; the black and white watches draw a
// file's ink, its pixels.
test('every saved drawing\'s files hold exactly what the watches draw of it: the colour watches\' with its faded pixels, the black and white watches\' ink without', () => {
  const media = JSON.parse(fs.readFileSync(gen.PACKAGE, 'utf8')).pebble.resources.media;
  const on = (name) => (media.find((m) => m.name === name) || {}).targetPlatforms;
  const file = (name) => gen.readGrid(fs.readFileSync(path.join(gen.DATA_DIR, name + '.grid')));
  assert.equal(PIXELS.format, 3, 'format 3, sizes their pixels and faded pixels alone: the format the icon creator imports into');
  let n = 0, split = 0, shaded = 0;
  for (const [key, icon] of Object.entries(PIXELS.icons)) {
    for (const [id, s] of Object.entries(icon.sizes)) {
      const m = gen.SIZE_KEY.exec(id);
      if (!m) { continue; }
      const what = key + ' ' + id;
      const name = 'PX_' + key + '_' + m[1].toUpperCase() + '_' + m[2];
      assert.deepEqual(gen.GONE.filter((k) => k in s), [], what + ': its pixels and faded pixels alone');
      const px = gen.boxPixels(s.pixels);
      const faded = gen.fadedInBox(what, s.faded, px);
      const colour = file(name);
      assert.deepEqual(colour.levels, levels(px, faded), what + ': its pixels and faded pixels');
      if ([...colour.levels.values()].some((v) => v < 3)) shaded++;
      if (m[1] === 'basalt') {
        const theirs = ink(levels(px));
        const own = on(name + '_BW') !== undefined;
        assert.deepEqual(on(name), own ? ['basalt'] : ['basalt', 'diorite', 'flint'], what + ': the colour watch\'s file');
        if (own) { assert.deepEqual(on(name + '_BW'), ['diorite', 'flint'], what + ': the black and white watches\' file'); split++; }
        assert.deepEqual(ink((own ? file(name + '_BW') : colour).levels), theirs, what + ': its ink on the black and white watches');
      }
      n++;
    }
  }
  assert.ok(n >= 150 && split >= 15 && shaded >= 40, 'premise: every size, the black and white watches\' own files, shaded drawings (' + n + ', ' + split + ', ' + shaded + ')');
});

// The settings page's pictures of the watch draw the status icons from the watch's own drawings
// (status-pixels.generated.js), at each bar's box and seat (preview-watch.js).
test('the settings page has every drawing the watch is built with, its whole box, by watch icon id', () => {
  const page = require('../src/pkjs/settings/status-pixels.generated.js');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'resources', 'pixel-icons.json'), 'utf8'));
  const condition = require('../src/pkjs/weather/domain/condition.js');
  const glyphs = new Set();
  Object.values(condition.CONDITIONS).forEach((c) => c.glyph.forEach((g) => glyphs.add('STATUS_ICON_' + g)));
  assert.ok(glyphs.size >= 14, 'premise: every condition glyph');
  glyphs.forEach((id) => assert.ok(page.icons[page.ids[id]], id + ': its drawings'));
  let sizes = 0;
  Object.keys(manifest.icons).forEach((key) => Object.keys(manifest.icons[key].sizes).forEach((size) => {
    const p = page.icons[key] && page.icons[key][size];
    const mask = manifest.icons[key].sizes[size].mask;
    if (size === 'A' && mask) { assert.deepEqual(p, { w: mask.w, rows: mask.rows }, key + ': the Classic\'s mask as it is'); return; }
    sizes++;
    // A Classic mask built from its pixels (no kept `mask`) is as tall as its drawing: its box.
    const box = size === 'A' ? manifest.icons[key].sizes[size].pixels.length : Number(size.split('-')[1]);
    assert.ok(p && p.rows.length >= box && (p.rows.length - box) % 2 === 0, key + ' ' + size + ': its whole box');
    assert.ok(p.rows.some((r) => r & 1) && p.rows.every((r) => r < (1 << p.w)), key + ' ' + size + ': as wide as its ink');
    // Its very pixels: the file writes a size that repeats an earlier one as a reference to it.
    const lit = [];
    p.rows.forEach((bits, y) => { for (let x = 0; x < p.w; x++) { if (bits & (1 << x)) { lit.push(x + ',' + y); } } });
    assert.deepEqual(lit.sort(), gen.boxPixels(manifest.icons[key].sizes[size].pixels).map((q) => q.join(',')).sort(),
      key + ' ' + size + ': its pixels');
  }));
  assert.ok(sizes >= 100, 'premise: every size');
});

test('the Pebble Classic mask table reads the same after a second write, whatever a mask\'s height', () => {
  for (const n of [9, 13]) {
    const masks = { GUST: { rows: Array(n).fill(1), w: 1 } };
    const once = gen.apliteSource(masks);
    assert.equal(gen.apliteSource(masks, once), once, n + ' rows: the same file again');
    assert.match(once, new RegExp('\\{ MASK_GUST, +' + n + ', +1 \\}'), n + ' rows: the numbers written');
  }
  const src = fs.readFileSync(gen.APLITE_C, 'utf8');
  const line = (text) => text.split('\n').find((l) => l.includes('{ MASK_GUST,'));
  assert.equal(line(gen.apliteSource({ GUST: { rows: Array(9).fill(1), w: 1 } }, src)).length, line(src).length,
    'the table keeps its columns');
});

test('a Pebble Classic mask is written as wide as its ink and as tall as its box, a mask that is only ink as it was', () => {
  const src = fs.readFileSync(gen.APLITE_C, 'utf8');
  /**
   * The masks and their sizes in an aplite source.
   * @param {string} text status_row_aplite.c.
   * @returns {{masks: !Object<string, !Array<number>>, dims: !Object<string, !Array<number>>}}
   */
  const read = (text) => {
    const masks = {}, dims = {};
    for (const m of text.matchAll(/static const uint16_t MASK_(\w+)\[\]\s*=\s*\{([^}]*)\}/g)) {
      masks[m[1]] = m[2].match(/0x[0-9a-f]+/gi).map(v => parseInt(v, 16));
    }
    for (const m of text.matchAll(/\{ MASK_(\w+),\s*(\d+),\s*(\d+) \}/g)) { dims[m[1]] = [Number(m[2]), Number(m[3])]; }
    return { masks, dims };
  };
  const before = read(src);
  const keys = Object.keys(before.masks);
  assert.deepEqual(keys.sort(), Object.keys(before.dims).sort(), 'every mask has its size');
  assert.ok(keys.length >= 7, 'read the masks');
  // Every mask as the file holds it, two blank columns to its left and a blank row above it.
  const doc = { icons: {} };
  for (const key of keys) {
    const pixels = ['.'.repeat(18)].concat(before.masks[key].map(v => '..' + drawing(16, 1, x => Boolean((v >> x) & 1))[0]));
    doc.icons[key] = { sizes: { A: { pixels } } };
  }
  const files = gen.outputs(doc);
  assert.equal(Object.keys(files).filter(f => f.endsWith('.grid')).length, 0, 'a mask is no drawing file');
  const after = read(files[gen.APLITE_C]);
  for (const key of keys) {
    const rows = before.masks[key];
    const lo = Math.min(...rows.filter(Boolean).map(v => 31 - Math.clz32(v & -v)));
    const hi = Math.max(...rows.map(v => 31 - Math.clz32(v)));
    assert.deepEqual(after.masks[key], [0].concat(rows.map(v => v >> lo)), key + ': the blank row above kept, its seat');
    assert.deepEqual(after.dims[key], [rows.length + 1, hi - lo + 1], key + ': its box\'s rows, its ink\'s columns');
  }
  // Written back as the file holds them: the file again.
  const same = { icons: {} };
  for (const key of keys) same.icons[key] = { sizes: { A: { pixels: before.masks[key].map(v => drawing(before.dims[key][1], 1, x => Boolean((v >> x) & 1))[0]) } } };
  const lines = (text) => text.split('\n').filter((l) => /MASK_/.test(l));
  const tight = keys.filter((key) => before.masks[key].some((v) => v & 1));
  assert.ok(tight.length > 0, 'some mask starts in its first column, so the unchanged case runs');
  const out = lines(gen.outputs(same)[gen.APLITE_C]);
  for (const key of tight) {
    const line = lines(src).find((l) => l.includes('MASK_' + key + '[]'));
    assert.ok(out.includes(line), key + ': written exactly as it was');
  }
});

test('the build refuses a Pebble Classic mask larger than the Classic bars draw', () => {
  const mask = (rows, cols, blank = 0) => ({ icons: { GUST: { sizes: { A: {
    pixels: Array(blank).fill('.'.repeat(cols)).concat(Array(rows).fill('#'.repeat(cols))) } } } } });
  assert.doesNotThrow(() => gen.outputs(mask(13, 16)), '13 rows of 16 columns: the largest');
  assert.doesNotThrow(() => gen.outputs(mask(13, 16, 4)), 'with 4 blank rows to seat it: the tallest box');
  assert.throws(() => gen.outputs(mask(13, 17)), /wider than 16 px/);
  assert.throws(() => gen.outputs(mask(14, 16)), /ink is taller than 13 rows/);
  assert.throws(() => gen.outputs(mask(13, 16, 5)), /box is taller than 17 rows/);
});
