// test/page/layout/watch-text.test.js — the watch's text in the settings page's pictures of its screens
// (src/pkjs/page/layout/watch-text.js): widths as the firmware measures them, its trailing
// ellipsis, and each line seated on the pixels the watch lights.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');

const SRC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'scripts', 'text-fonts-system.json'), 'utf8'));

/**
 * A character's advance in a firmware font, read from the extracted glyphs.
 * @param {string} name e.g. 'GOTHIC_18_BOLD'.
 * @param {number} cp The codepoint.
 * @returns {number} Pixels, the wildcard's for a codepoint the font lacks.
 */
function adv(name, cp) {
  const f = SRC.fonts[name], g = f.glyphs.find((x) => x[0] === cp) || f.glyphs.find((x) => x[0] === f.wildcard);
  return g[5];
}

/**
 * A text's width summed from the extracted glyphs.
 * @param {string} name The font.
 * @param {string} s The text.
 * @returns {number} Pixels.
 */
function sum(name, s) {
  return s.split('').reduce((w, c) => w + adv(name, c.charCodeAt(0)), 0);
}

test('a line is as wide as its glyphs\' advances, a missing one the firmware\'s wildcard', () => {
  [[14, false, 'GOTHIC_14'], [18, false, 'GOTHIC_18'], [18, true, 'GOTHIC_18_BOLD'], [24, true, 'GOTHIC_24_BOLD']]
    .forEach((c) => {
      ['Berlin', '-12', '23:59', 'Ärger über Öl', 'Kraków'].forEach((s) => {
        assert.equal(WT.width(c[0], c[1], s), sum(c[2], s), c[2] + ' ' + s);
      });
    });
  assert.equal(WT.width(18, false, '一'), adv('GOTHIC_18', SRC.fonts.GOTHIC_18.wildcard), 'a character no font has');
  assert.equal(WT.width(14, false, '\u0085'), adv('GOTHIC_14', SRC.fonts.GOTHIC_14.wildcard), 'a hole in the Latin range too');
  assert.ok(WT.width(18, true, 'Berlin') > WT.width(18, false, 'Berlin'), 'bold runs wider');
  assert.equal(WT.width(18, false, ''), 0);
  assert.equal(WT.font(16).height, 18, 'a size the watch has no font for falls back to 18');
});

test('a line that does not fit is cut where the firmware cuts it, with its ellipsis', () => {
  const s = 'Frankfurt am Main', full = WT.width(18, false, s), dots = adv('GOTHIC_18', 0x2026);
  assert.equal(WT.fit(18, false, s, full), s, 'it fits: as it is');
  // At every narrower room: the longest start that fits with the ellipsis; one character more
  // would not.
  for (let room = full - 1; room >= dots + adv('GOTHIC_18', s.charCodeAt(0)); room--) {
    const cut = WT.fit(18, false, s, room), kept = cut.slice(0, -1);
    assert.equal(cut.slice(-1), '…', room + ': cut');
    assert.equal(s.indexOf(kept), 0, room + ': a start of the text');
    assert.ok(sum('GOTHIC_18', kept) + dots <= room, room + ': the cut fits');
    assert.ok(sum('GOTHIC_18', s.slice(0, kept.length + 1)) + dots > room, room + ': no longer start fits');
  }
  assert.equal(WT.fit(18, false, s, dots), '', 'room for the ellipsis alone: nothing');
  assert.equal(WT.fit(18, false, s, 0), '');
});

test('a line seats its baseline the font\'s height below its top, at the watch\'s size', () => {
  const m = WT.line(18, true, 7, 30, '#FFFFFF', 'A<b>&c');
  assert.equal(m, '<text x="7" y="48" font-size="18" fill="#FFFFFF" font-family="WatchGothic18, Roboto, '
    + '&#39;Helvetica Neue&#39;, Arial, sans-serif" font-weight="700">A&lt;b&gt;&amp;c</text>');
  assert.match(WT.line(14, false, 0, -3, '#000000', '15'), /^<text x="0" y="11" font-size="14" [^>]*font-family="WatchGothic14,[^"]*" font-weight="400">15<\/text>$/);
  assert.match(WT.line(24, false, 0, 0, '#000000', 'x', 'stroke="#000000"'), / font-weight="400" stroke="#000000">x</);
  assert.equal(WT.line(18, false, 0, 0, '#000000', ''), '', 'no text, no markup');
});

test('a line in a box: from its left edge, centred on the slack halved down, or on its right edge', () => {
  const box = { x: 10, y: 4, w: 41 }, w = WT.width(18, false, '25');
  const x = (m) => Number(/ x="(-?\d+)"/.exec(m)[1]);
  assert.equal(x(WT.inBox(18, false, box, 'left', '#FFFFFF', '25')), 10);
  assert.equal(x(WT.inBox(18, false, box, 'center', '#FFFFFF', '25')), 10 + Math.floor((41 - w) / 2));
  assert.equal(x(WT.inBox(18, false, box, 'right', '#FFFFFF', '25')), 10 + 41 - w);
  assert.match(WT.inBox(18, false, box, 'right', '#FFFFFF', '25'), / y="22" /, 'the box\'s top, the height down');
});

// --- Today's high and low's triangles ------------------------------------------------------
// The watch draws a filled triangle in each mark's place (status_text_marks.h), pointing up
// before the high and down before the low; the pictures draw the same pixels, by the numbers
// test/c/status_text_marks_test.c pins on the watch's side.
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const HI = catalog.MARK_HIGH, LO = catalog.MARK_LOW;

/**
 * The pixels a line's triangles light, from its markup's paths: 'x,y' for each.
 * @param {string} markup WT.line's.
 * @returns {!Set<string>}
 */
function triangleInk(markup) {
  const ink = new Set();
  const paths = markup.match(/<path d="[^"]*"/g) || [];
  paths.forEach((p) => {
    const rows = /d="([^"]*)"/.exec(p)[1].match(/M-?\d+ -?\d+h\d+v1h-\d+z/g);
    rows.forEach((r) => {
      const [, x, y, w] = /M(-?\d+) (-?\d+)h(\d+)/.exec(r).map(Number);
      for (let i = 0; i < w; i++) { ink.add((x + i) + ',' + y); }
    });
  });
  return ink;
}

/**
 * One triangle's pixels in its own box, as the C test draws them ('#' inked, rows joined by '/').
 * @param {number} size The line's size. @param {boolean} up Which way it points.
 * @returns {string}
 */
function art(size, up) {
  const m = WT.markShape(size);
  const top = up ? m.topUp : m.topDown;
  const ink = triangleInk(WT.line(size, false, 0, 0, '#FFFFFF', up ? HI : LO));
  const rows = [];
  for (let r = 0; r < m.h; r++) {
    let row = '';
    for (let c = 0; c < m.w; c++) { row += ink.has((c + 1) + ',' + (top + r)) ? '#' : '.'; }
    rows.push(row);
  }
  assert.equal(ink.size, m.h * m.h, size + ': no pixel outside its box');
  return rows.join('/');
}

test('the marks are the catalog\'s: the high\'s 0x11, the low\'s 0x12', () => {
  assert.deepEqual([HI, LO], ['\u0011', '\u0012']);
});

test('a triangle is a third of the digits\' cap high, its sides at 45 degrees, in the cap box\'s middle', () => {
  // status_text_marks_test.c geometry(): rows, columns, advance, top pointing up, top pointing down.
  assert.deepEqual(WT.markShape(18), { h: 4, w: 7, advance: 9, topUp: 10, topDown: 11 });
  assert.deepEqual(WT.markShape(24), { h: 5, w: 9, advance: 11, topUp: 14, topDown: 15 });
  assert.equal(art(18, true), '...#.../..###../.#####./#######');
  assert.equal(art(18, false), '#######/.#####./..###../...#...');
  assert.equal(art(24, true), '....#..../...###.../..#####../.#######./#########');
  assert.equal(art(24, false), '#########/.#######./..#####../...###.../....#....');
});

test('a text with marks measures its runs as any text and each mark its triangle and a blank column each side', () => {
  [[18, 'GOTHIC_18'], [24, 'GOTHIC_24']].forEach(([size, name]) => {
    const step = WT.markShape(size).advance;
    assert.equal(WT.width(size, false, HI + '21|' + LO + '11'), step + sum(name, '21|') + step + sum(name, '11'), name);
    assert.equal(WT.width(size, false, '»' + HI + '-5' + LO + '-12'),
      sum(name, '»') + step + sum(name, '-5') + step + sum(name, '-12'), name + ': tomorrow\'s, no separator');
  });
  assert.equal(WT.width(18, false, HI + LO), 18, 'marks alone');
});

test('a text with marks draws each run where the pieces before it leave the pen, each triangle after its blank column', () => {
  const s = HI + '21|' + LO + '11', step = WT.markShape(18).advance;
  const m = WT.line(18, false, 5, 30, '#FFFFFF', s);
  const texts = m.match(/<text x="(-?\d+)"[^>]*>([^<]*)<\/text>/g).map((t) => {
    const r = /<text x="(-?\d+)" y="(-?\d+)"[^>]*>([^<]*)</.exec(t);
    return [Number(r[1]), Number(r[2]), r[3]];
  });
  assert.deepEqual(texts, [[5 + step, 48, '21|'], [5 + step + sum('GOTHIC_18', '21|') + step, 48, '11']]);
  const ink = triangleInk(m);
  assert.ok(ink.has((5 + 1 + 3) + ',' + (30 + 10)), 'the high\'s tip, on top');
  const low = 5 + step + sum('GOTHIC_18', '21|');
  assert.ok(ink.has((low + 1 + 3) + ',' + (30 + 11 + 3)), 'the low\'s tip, at the bottom');
  assert.equal(ink.size, 32, 'two triangles of 16 pixels');
  assert.doesNotMatch(m, /[\u0011\u0012]/, 'no mark reaches the markup');
  assert.match(m, /fill="#FFFFFF" shape-rendering="crispEdges"/);
});

test('a text with marks too wide for its room is cut where the watch cuts it: at the first piece past the room', () => {
  // A pair too wide for its room never gets here on the watch: the row swaps its high alone in
  // first (preview-watch.js swapShortForms, status-pair.js highAloneForm).
  const s = HI + '21|' + LO + '11', full = WT.width(18, false, s), step = WT.markShape(18).advance;
  const highW = WT.width(18, false, HI + '21');
  assert.equal(WT.fit(18, false, s, full), s, 'it fits');
  assert.equal(WT.fit(18, false, s, full - 1), HI + '21|' + LO + WT.fit(18, false, '11', sum('GOTHIC_18', '11') - 1),
    'a pixel short: the pieces before the low\'s value whole, that one cut');
  assert.equal(WT.fit(18, false, s, highW - 1), HI + WT.fit(18, false, '21|', highW - 1 - step),
    'the high\'s value, cut in the room left with the firmware\'s ellipsis');
  // A triangle that doesn't fit ends the text before it, drawing nothing of it
  // (status_text_marks.h status_marked_piece_fit).
  const lowAt = step + sum('GOTHIC_18', '21|');
  assert.equal(WT.fit(18, false, s, lowAt + step - 1), HI + '21|', 'the low\'s triangle: the pair ends before it');
  assert.equal(WT.fit(18, false, s, step - 1), '', 'the high\'s triangle: nothing at all');
  for (let room = full; room >= 0; room--) {
    const cut = WT.fit(18, false, s, room);
    assert.ok(WT.width(18, false, cut) <= room, room + ': every cut fits its room');
  }
});

/**
 * The PIECE_FIT_VECTORS rows of the watch's test (test/c/status_text_marks_test.c): what the row
 * does with a piece of a marked text (status_text_marks.h status_marked_piece_fit).
 * @returns {Array<{mark: number, run: string, w: number, left: number, markW: number, fit: string}>}
 *     One per row, fit 'draw' | 'cut' | 'end'.
 */
function pieceFitVectors() {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'c', 'status_text_marks_test.c'), 'utf8');
  const table = /PIECE_FIT_VECTORS\[\] = \{([\s\S]*?)\n\};/.exec(src);
  assert.ok(table, 'PIECE_FIT_VECTORS found in status_text_marks_test.c');
  const MARKS = { 0: 0, STATUS_TEXT_MARK_HIGH: HI.charCodeAt(0), STATUS_TEXT_MARK_LOW: LO.charCodeAt(0) };
  const rows = [];
  table[1].split('\n').forEach((line) => {
    if (!/^\s*\{/.test(line)) { return; }
    const r = /^\s*\{ (0|STATUS_TEXT_MARK_HIGH|STATUS_TEXT_MARK_LOW), "([^"\\]*)", (\d+), (\d+), (\d+), STATUS_PIECE_(DRAW|CUT|END) \},$/
      .exec(line);
    assert.ok(r, 'one row per line, in the table\'s shape: ' + line);
    rows.push({ mark: MARKS[r[1]], run: r[2], w: Number(r[3]), left: Number(r[4]), markW: Number(r[5]),
      fit: r[6].toLowerCase() });
  });
  return rows;
}

test('a marked text\'s piece is drawn, cut or ends the text as the watch does it, vector for vector', () => {
  // status_text_marks.h status_marked_piece_fit, which status_row.c marked_piece draws by, and
  // pieceFit, which fit cuts by.
  const rows = pieceFitVectors();
  assert.ok(rows.length >= 16, 'the table has its rows');
  rows.forEach((r) => {
    assert.equal(WT.pieceFit(r.mark, r.run, r.w, r.left, r.markW), r.fit, JSON.stringify(r));
  });
  assert.deepEqual(['draw', 'cut', 'end'].filter((f) => rows.some((r) => r.fit === f)), ['draw', 'cut', 'end'],
    'every answer has its rows');
});

test('a run\'s trailing space counts, as the firmware measures it: the spaced pair\'s low sits after its space', () => {
  // graphics_text_layout_get_content_size on the emery emulator (6 Dec 2026), which status_row.c
  // marked_piece measures each run of a marked text with: a trailing space counts, in both sizes the
  // status rows draw in, as it does in the sum of the glyphs' advances.
  const FIRMWARE = {
    24: { '21 | ': 29, '21 |': 25, '21  ': 26, ' ': 4, ' | ': 11, 'x ': 11, ' x': 11, '21 |x': 32 },
    18: { '21 | ': 23, '21 |': 20, '21  ': 20, ' ': 3, ' | ': 9, 'x ': 10, ' x': 10, '21 |x': 27 },
  };
  Object.keys(FIRMWARE).forEach((size) => Object.keys(FIRMWARE[size]).forEach((s) => {
    assert.equal(WT.width(Number(size), false, s), FIRMWARE[size][s], 'Gothic ' + size + ' ' + JSON.stringify(s));
  }));
  // "▲21 | ▼11" as the watch drew it in the Watch bar's middle: the low's triangle at 40, after
  // the run "21 | " (29 px from 11), and the pair 69 px.
  const step = WT.markShape(24).advance;
  assert.equal(step + WT.width(24, false, '21 | '), 40);
  assert.equal(WT.width(24, false, HI + '21 | ' + LO + '11'), 69);
});

test('tomorrow\'s mark is drawn only with room for the high\'s triangle after it: never a lone »', () => {
  // status_text_marks_test.c drawing(): the same rooms in its fake font.
  const s = '»' + HI + '8' + LO + '2', step = WT.markShape(18).advance, mark = sum('GOTHIC_18', '»');
  assert.equal(WT.fit(18, false, s, mark + step), '»' + HI, 'the mark and its triangle, no room for the value');
  assert.equal(WT.fit(18, false, s, mark + step - 1), '', 'a pixel short of the triangle: nothing');
  assert.equal(WT.fit(18, false, s, mark), '', 'room for the mark alone: nothing');
  assert.equal(WT.fit(18, false, s, 0), '', 'no room');
});
