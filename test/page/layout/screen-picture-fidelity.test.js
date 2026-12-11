// test/page/layout/screen-picture-fidelity.test.js — a picture of a watch screen (preview-watch.js screenSvg)
// drawn as the watch draws it, so it reads like a screenshot: the screen's colours
// (preview-svg.js displayColors, through screen-frame.js), the calendar's cells, the status
// rows' slots and the forecast graph's axis, labels and frame at the watch's own pixels.
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
const eng = require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const plat = require('../../../src/pkjs/config-ui/lib/platform.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const pw = require('../../../src/pkjs/page/layout/preview-watch.js');
const svgLib = require('../../../src/pkjs/page/settings/preview-svg.js');
const frame = require('../../../src/pkjs/page/layout/screen-frame.js');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');

const FRIDAY = new Date(2026, 10, 6);

/**
 * A screen picture of a fresh install's Default screen, with overrides.
 * @param {string} platform Platform name.
 * @param {Object} over Settings over the hydrated defaults.
 * @returns {string} The picture's markup.
 */
function picture(platform, over) {
  const env = plat.computeEnv({ platform: platform });
  const S = Object.assign(eng.hydrate(schema, {}), { radarMode: 'off', healthMode: 'off' }, over);
  return pw.screenSvg(VC.resolveViewCycle(S, env)[0], 0, S, env, {}, platform === 'emery' ? 1 : 0, FRIDAY).svg;
}

/**
 * A text element's position, size, weight and string.
 * @param {string} m A <text> element.
 * @returns {{x: number, y: number, size: number, weight: number, fill: string, s: string}}
 */
function text(m) {
  const at = (k) => (new RegExp(' ' + k + '="([^"]*)"').exec(m) || [])[1];
  return { x: Number(at('x')), y: Number(at('y')), size: Number(at('font-size')), weight: Number(at('font-weight')),
    fill: at('fill'), s: />([^<]*)<\/text>$/.exec(m)[1] };
}

/**
 * The forecast graph's band in a picture: its scale (frame units a watch pixel) and markup.
 * @param {string} svg The picture.
 * @returns {{u: number, x: number, w: number, inner: string}}
 */
function forecastBand(svg) {
  const m = /<svg x="([^"]*)" y="[^"]*" width="([^"]*)" height="[^"]*" viewBox="0 0 200 [^"]*" preserveAspectRatio="none">([\s\S]*?)<\/svg>/.exec(svg);
  return { u: 200 / Number(m[2]), x: Number(m[1]), w: Number(m[2]), inner: m[3] };
}

test('a screen picture shows each of the watch\'s colours as its screen does', () => {
  // pebble-tool's screenshot colour correction: 62 of the 64 colours shift, black and white stay.
  const all = [];
  ['00', '55', 'AA', 'FF'].forEach((r) => ['00', '55', 'AA', 'FF'].forEach((g) => ['00', '55', 'AA', 'FF']
    .forEach((b) => all.push('#' + r + g + b))));
  const shifted = all.filter((c) => svgLib.displayColors(c) !== c);
  assert.equal(shifted.length, 62);
  assert.deepEqual(all.filter((c) => shifted.indexOf(c) === -1), ['#000000', '#FFFFFF']);
  assert.equal(svgLib.displayColors('<rect fill="#FF0055"></rect>'), '<rect fill="#E25874"></rect>');
  assert.equal(svgLib.displayColors('stroke="#ff5500"'), 'stroke="#E66E6B"', 'whatever its case');
  assert.equal(svgLib.displayColors('fill="url(#AA0000)"'), 'fill="url(#AA0000)"', 'a reference stays');
  assert.equal(svgLib.displayColors('fill="#FF00551"'), 'fill="#FF00551"', 'a longer word stays');
  // Through the frame every screen picture draws in: its drawing mapped, its black or white ground kept.
  assert.equal(frame.svg(144, 168, '#000000', '<rect fill="#00AAFF"></rect>'),
    '<svg viewBox="-9 -9 162 186" aria-hidden="true" focusable="false"><rect x="-9" y="-9" width="162" height="186"'
    + ' fill="#000000"></rect><rect fill="#4CB4DB"></rect></svg>');
  // A preview that is not a picture of the screen (a graph card, a swatch) keeps the colours
  // its pickers show.
  assert.match(svgLib.svgFrame('<rect fill="#00AAFF"></rect>', 50), /<rect fill="#00AAFF">/);
});

test('the calendar draws in the watch\'s cells: its Gothic dates centred on them, today\'s cell filled', () => {
  // The calendar's layer spans the content width: the screen's on the 144 px watches, emery's
  // inside its 2 px side pads (LAYOUT_PAD_X).
  [['basalt', 0, 0, 144, 18], ['emery', 1, 2, 196, 24]].forEach((p) => {
    const f = p[1], x0 = p[2], W = p[3], size = p[4];
    const S = { layoutPreset: 'compactCal', weekStartDay: 'mon', statusTopLeft: 'empty', statusTopMid: 'empty',
      statusTopRight: 'empty' };
    const svg = picture(p[0], S);
    const env = plat.computeEnv({ platform: p[0] });
    const full = Object.assign(eng.hydrate(schema, {}), { radarMode: 'off', healthMode: 'off' }, S);
    const cal = pw.layoutView(VC.resolveViewCycle(full, env)[0], f).bands.find((b) => b.band === 'T');
    // calendar_layer.c calendar_cell_rect: integer columns and rows of the band.
    const cell = (i) => ({ x: x0 + Math.trunc((i % 7) * W / 7), y: cal.y + Math.trunc(Math.floor(i / 7) * cal.h / 2),
      w: Math.trunc(W / 7), h: Math.trunc(cal.h / 2) });
    // The top strip emptied, the first numbers drawn are the calendar's two weeks.
    const dates = (svg.match(/<text [^>]*>\d+<\/text>/g) || []).slice(0, 14).map(text);
    assert.equal(dates.length, 14, p[0] + ': two weeks');
    dates.forEach((d) => assert.ok(d.y > cal.y && d.y <= cal.y + cal.h, p[0] + ' ' + d.s + ': in the calendar\'s band'));
    dates.forEach((d, i) => {
      const c = cell(i);
      // calendar_metrics.h calendar_text_top: 5 rows over the cell on the 144 px watches; on emery
      // the line box centred in the cell, then 5 up; a two-digit date starting with 1 a pixel left.
      const top = f ? c.y + Math.trunc((c.h - size) / 2) - 5 : c.y - 5;
      const shift = f && d.s.length === 2 && d.s.charAt(0) === '1' ? 1 : 0;
      assert.equal(d.size, size, p[0] + ' ' + d.s + ': Gothic ' + size);
      assert.equal(d.y, top + size, p[0] + ' ' + d.s + ': its baseline');
      assert.equal(d.x, c.x - shift + Math.floor((c.w - WT.width(size, d.weight === 700, d.s)) / 2), p[0] + ' ' + d.s + ': centred');
    });
    // Friday the 6th, the fifth of a Monday week: its cell filled with corner radius 1.
    const c = cell(4);
    assert.ok(svg.indexOf('<rect x="' + c.x + '" y="' + c.y + '" width="' + c.w + '" height="' + c.h + '" rx="1" ') > 0,
      p[0] + ': today\'s cell');
    assert.equal(dates[4].weight, 700, 'today in bold');
  });
});

test('a status row seats its slots as the watch does: the edge slots from the margin, the middle centred', () => {
  // The Watch bar's row on the 144 px watches: 132 px from x 6, the strip's PADDING (4 px) at
  // each side inside the row's 2 px margin (top_status_layer.c content_rect; watch-bar-geometry.test.js
  // reads it from the C). It was drawn at 140 px from x 2, the other bars' row, and cut or kept
  // the bar's texts where the watch does not.
  const L = 6, R = 138;
  // Every slot in regular weight, Bold values off, as the widths below measure them (bold:
  // watch-bar-geometry.test.js).
  // The city without its weather icon (citySlotIcon), so its text starts at the row's edge.
  const svg = picture('basalt', { layoutPreset: 'compactCal', statusTopLeft: 'city', statusTopMid: 'empty',
    statusTopRight: 'battery', citySlotIcon: false, statusBoldAll: false });
  // The top strip (status_metrics.h status_seat_y, 2 rows higher): Gothic 18 in its 17-row band.
  const city = text(/<text [^>]*>Berlin<\/text>/.exec(svg)[0]);
  assert.deepEqual([city.x, city.y, city.size, city.weight], [L, 12, 18, 400], 'the city from the row\'s edge, regular');
  // The battery glyph (battery_glyph.h, 29 wide: a 10 px bolt lane, a 17 px body, a 2 px nub)
  // against the row's right edge: its body outlined from x 119, its nub at 136.
  assert.match(svg, /<rect x="119\.5" y="[^"]*" width="16" height="9" fill="none" stroke="#FFFFFF" stroke-width="1"><\/rect><rect x="136" y="[^"]*" width="2" height="4"/);
  // The watch battery in its Icon + text look: the glyph, STATUS_ROW_ICON_TEXT_GAP (3), then its
  // charge, the whole against the right edge; in its Text look the charge alone, at the same place.
  const look = (value) => picture('basalt', { layoutPreset: 'compactCal', statusTopLeft: 'empty', statusTopMid: 'empty',
    statusTopRight: 'battery', batterySlotLook: value, statusBoldAll: false });
  const both = look('both');
  const pct = text(/<text [^>]*>80%<\/text>/.exec(both)[0]);
  assert.deepEqual([pct.x, pct.size, pct.weight], [R - WT.width(18, false, '80%'), 18, 400], 'the charge at the edge');
  // Its body and nub (19 px: the glyph without its empty bolt lane, status_row_layout.h
  // status_slot_icon_w) and the gap before the charge.
  const body = (pct.x - 3 - 19 + 0.5).toString().replace('.', '\\.');
  assert.match(both, new RegExp('<rect x="' + body + '" y="[^"]*" width="16" height="9" fill="none"'),
    'the battery\'s body before it, its body, nub and the gap left of the charge');
  const plain = look('text');
  assert.equal(text(/<text [^>]*>80%<\/text>/.exec(plain)[0]).x, pct.x, 'the Text look: the charge where it was');
  assert.doesNotMatch(plain, /width="16" height="9" fill="none"/, 'and no battery');
  // The default Watch bar (Air quality, the date, the battery): the slot reserves no room for
  // the empty lane, and the date gives way as the watch's row has it (the edges keep their
  // width): beside "80%" it gets 48 of its 53 px, beside the pair 31, so it shows its short
  // form whole, the month alone, as on the watch (test/c/status_row_layout_test.c
  // default_bar_date_short_form). Before the date had one the watch cut it ("Nov 20…").
  const bar = (display) => picture('basalt', { layoutPreset: 'compactCal', statusTopLeft: 'aqi', statusTopMid: 'date',
    statusTopRight: 'battery', batterySlotLook: 'both', batterySlotDisplay: display, statusBoldAll: false });
  const percent = bar('percent');
  assert.ok(/<text [^>]*>80%<\/text>/.test(percent));
  assert.ok(/<text [^>]*>Nov<\/text>/.test(percent), 'the date\'s short form beside "80%", as the watch draws it');
  const pair = bar('both');
  assert.ok(/<text [^>]*>80%\|5d<\/text>/.test(pair), 'the pair whole');
  assert.ok(/<text [^>]*>Nov<\/text>/.test(pair), 'the date\'s short form beside it too');
  // The date at an edge keeps its width beside a middle the row cuts, as the watch's does
  // (status_row_swap_short_forms: the date gives way only where its own text is cut).
  const edge = picture('basalt', { layoutPreset: 'compactCal', statusTopLeft: 'date', statusTopMid: 'city',
    statusTopRight: 'battery', batterySlotLook: 'both', citySlotIcon: false, statusBoldAll: false });
  assert.ok(/<text x="6" [^>]*>Nov 2026<\/text>/.test(edge), 'the edge date whole beside the cut city');
  assert.ok(/<text [^>]*>B…<\/text>/.test(edge), 'the city cut between them');
  // A middle slot centred on the row.
  const mid = picture('basalt', { layoutPreset: 'compactCal', statusTopLeft: 'empty', statusTopMid: 'city',
    statusTopRight: 'empty', citySlotIcon: false, statusBoldAll: false });
  const m = text(/<text [^>]*>Berlin<\/text>/.exec(mid)[0]);
  assert.equal(m.x, L + Math.trunc((R - L - WT.width(18, false, 'Berlin')) / 2), 'the middle slot centred in the row');
});

test('the forecast band draws the watch\'s axis: its labels in Gothic, its ticks, its frame lines', () => {
  // Bold values off: the hi and lo in the label font's regular face (bold: the Bold values test
  // below).
  const svg = picture('basalt', { layoutPreset: 'compactCal', dayNightShading: false, statusBoldAll: false });
  const band = forecastBand(svg), u = band.u;
  // The hi and lo labels (forecast_layer.c draw_left_axis): bare numbers in Gothic 18, right
  // against the label strip's edge; the strip their widths and 2 more, 15 at least.
  const labels = (/<g transform="scale\([^)]*\)">((?:<text [^>]*>-?\d+<\/text>)+)<\/g>/.exec(band.inner) || [])[1];
  const hl = labels.match(/<text [^>]*>-?\d+<\/text>/g).map(text);
  assert.equal(hl.length, 2, 'the hi and the lo');
  hl.forEach((t) => assert.equal(t.size, 18));
  assert.ok(hl[0].y < hl[1].y, 'the hi over the lo');
  const strip = Math.max(15, Math.max.apply(null, hl.map((t) => WT.width(18, false, t.s))) + 2);
  hl.forEach((t) => assert.equal(t.x + WT.width(18, false, t.s), strip, t.s + ': right against the strip'));
  assert.doesNotMatch(band.inner, /°/, 'no degree sign, as the watch prints them');
  // The frame (CHART_LAYER_FRAME): the plot's left edge 2 px past the strip and its zero row,
  // in Orange without the night shading, as the screen shows it.
  const left = new RegExp('<rect x="' + ((strip + 2) * u).toString().replace('.', '\\.') + '" y="0" width="' + u.toString().replace('.', '\\.')
    + '" height="[^"]*" fill="#E66E6B"></rect>');
  assert.match(band.inner, left, 'the left edge');
  // The hour axis: a pixel-wide tick from the axis row, 7 rows on a label and 5 between, in
  // LightGray; each label in Gothic 14 centred in its 40 px box, 4 rows over the axis row and 3 px left.
  const ticks = (band.inner.match(/<rect x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" fill="#ABABAB"><\/rect>/g) || [])
    .map((r) => ({ x: Number(/x="([^"]*)"/.exec(r)[1]), y: Number(/y="([^"]*)"/.exec(r)[1]),
      w: Number(/width="([^"]*)"/.exec(r)[1]), h: Number(/height="([^"]*)"/.exec(r)[1]) }))
    .filter((t) => Math.abs(t.w - u) < 1e-9);   // a pixel wide (the rain bars share the grey)
  assert.equal(new Set(ticks.map((t) => t.y)).size, 1, 'all from the axis row');
  assert.ok(ticks.length > 5, 'ticks');
  ticks.forEach((t) => assert.ok(Math.abs(t.h - 7 * u) < 1e-9 || Math.abs(t.h - 5 * u) < 1e-9, 'a 7 or 5 row tick'));
  const big = ticks.filter((t) => Math.abs(t.h - 7 * u) < 1e-9);
  const hours = band.inner.match(/<text [^>]*font-size="14"[^>]*>\d+<\/text>/g).map(text);
  assert.equal(hours.length, big.length, 'a label on every long tick');
  hours.forEach((h, k) => {
    const x = Math.round(big[k].x / u), row = Math.round(big[k].y / u);
    assert.equal(h.x, x - 20 - 3 + Math.floor((40 - WT.width(14, false, h.s)) / 2), h.s + ': centred under its tick');
    assert.equal(h.y, row - 4 + 14, h.s + ': 4 rows over the axis row');
  });
  // With the night shading the frame's lines are DarkGray; emery's short ticks are too.
  assert.match(forecastBand(picture('basalt', { layoutPreset: 'compactCal', dayNightShading: true })).inner,
    /fill="#545454"><\/rect>/);
  assert.match(forecastBand(picture('emery', { layoutPreset: 'compactCal' })).inner, /fill="#545454"><\/rect>/);
  // A light theme draws them black; a black-and-white watch in its ink.
  const furniture = (b) => {
    // The ticks and the frame's lines: the rects a watch pixel wide or high.
    const px = b.u.toString().replace('.', '\\.');
    return Array.from(new Set((b.inner.match(new RegExp('<rect [^>]*(width|height)="' + px + '"[^>]*>', 'g')) || [])
      .map((r) => /fill="([^"]*)"/.exec(r)[1])));
  };
  assert.deepEqual(furniture(band).sort(), ['#ABABAB', '#E66E6B'], 'dark: LightGray ticks, the Orange frame');
  assert.deepEqual(furniture(forecastBand(picture('basalt', { layoutPreset: 'compactCal', theme: 'light' }))), ['#000000']);
  assert.deepEqual(furniture(forecastBand(picture('diorite', { layoutPreset: 'compactCal' }))), ['#FFFFFF']);
});

test('emery\'s forecast band: its labels in Gothic 24 and 18 with Larger graph fonts, 14 and 18 without', () => {
  const sizes = (over) => {
    const inner = forecastBand(picture('emery', Object.assign({ layoutPreset: 'compactCal' }, over))).inner;
    return Array.from(new Set((inner.match(/font-size="(\d+)"/g) || []).map((s) => Number(/\d+/.exec(s)[0])))).sort((a, b) => a - b);
  };
  assert.deepEqual(sizes({}), [18, 24], 'the default: larger');
  assert.deepEqual(sizes({ largeGraphFont: false }), [14, 18]);
});

/**
 * The forecast band of a picture of a fresh install's Default screen (compact calendar), and its
 * hi and lo numbers as their <text> elements read: the numbers in the label font's size (the
 * hour labels are a size smaller).
 * @param {string} platform Platform name.
 * @param {number} size The label font's size.
 * @param {Object} over Settings over the hydrated defaults.
 * @returns {{band: {u: number, x: number, w: number, inner: string},
 *     numbers: Array<{x: number, y: number, size: number, weight: number, fill: string, s: string}>}}
 */
function hiLo(platform, size, over) {
  const band = forecastBand(picture(platform, Object.assign({ layoutPreset: 'compactCal' }, over)));
  const numbers = (band.inner.match(/<text [^>]*>-?\d+<\/text>/g) || []).map(text).filter((t) => t.size === size);
  return { band: band, numbers: numbers };
}

test('Bold values prints the forecast band\'s high and low bold, their strip as wide as they need', () => {
  // forecast_layer.c numbers_font: the label font's bold face, on every watch whose settings
  // page offers Bold values; the strip their widths in it and 2 more, 15 at least, from the
  // screen's edge or emery's pad, and the plot's left edge 2 px past it (emery's numbers On
  // axis: a new install draws them On graph).
  const AXIS = { forecastAxisNumbers: 'axis' };
  const CASES = [['basalt', 18, 0, {}], ['diorite', 18, 0, {}], ['flint', 18, 0, {}],
    ['emery', 24, 2, AXIS], ['emery', 18, 2, Object.assign({ largeGraphFont: false }, AXIS)]];
  CASES.forEach(([platform, size, pad, over]) => {
    const at = platform + ' ' + size;
    /**
     * The strip a picture draws, held to its numbers in one face.
     * @param {boolean} bold Bold values.
     * @returns {number} The strip's width in watch px.
     */
    const strip = (bold) => {
      const got = hiLo(platform, size, Object.assign({ statusBoldAll: bold }, over));
      assert.equal(got.numbers.length, 2, at + ' ' + bold + ': the hi and the lo');
      got.numbers.forEach((t) => assert.equal(t.weight, bold ? 700 : 400, at + ' ' + bold + ': the face'));
      const w = Math.max(15, Math.max.apply(null, got.numbers.map((t) => WT.width(size, bold, t.s))) + 2);
      got.numbers.forEach((t) => assert.equal(t.x + WT.width(size, bold, t.s), pad + w,
        at + ' ' + bold + ' ' + t.s + ': right against the strip'));
      const left = '<rect x="' + (pad + w + 2) * got.band.u + '" y="0" width="' + got.band.u + '" ';
      assert.ok(got.band.inner.indexOf(left) !== -1, at + ' ' + bold + ': the plot\'s left edge past the strip');
      return w;
    };
    assert.ok(strip(true) > strip(false), at + ': the bold digits widen the strip');
  });
  // emery's numbers On graph: each number and its outline bold too.
  const onGraph = hiLo('emery', 24, { statusBoldAll: true, forecastAxisNumbers: 'graph' }).numbers;
  assert.ok(onGraph.length >= 2, 'the numbers and their outlines');
  onGraph.forEach((t) => assert.equal(t.weight, 700, 'On graph: bold'));
  const onGraphOff = hiLo('emery', 24, { statusBoldAll: false, forecastAxisNumbers: 'graph' }).numbers;
  assert.equal(onGraphOff.length, onGraph.length);
  onGraphOff.forEach((t) => assert.equal(t.weight, 400, 'On graph off: regular'));
  // aplite's settings page has no Bold values and its watch keeps the label font, whatever is
  // stored.
  const aplite = hiLo('aplite', 18, { statusBoldAll: true }).numbers;
  assert.equal(aplite.length, 2);
  aplite.forEach((t) => assert.equal(t.weight, 400, 'aplite: regular'));
});
