'use strict';
// The Watch bar's row where the watch lays it out, read from the watch's own C: the strip's band
// (layout.c L.top_status: the window less LAYOUT_PAD_X at each side), inset by its layer
// (top_status_layer.c content_rect: PADDING at the left, and at the right but on emery), then
// the row's STATUS_ROW_MARGIN (status_row.c). The settings page's pictures of the watch lay the
// bar out in the same box (preview-watch.js barRowBox), so a picture cuts or keeps a slot's text
// where the watch does. Fails when the page and the watch disagree again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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
const WT = require('../../../src/pkjs/page/layout/watch-text.js');

/** @param {string} rel A path under src/c. @returns {string} The file's text. */
const C = (rel) => fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'c', rel), 'utf8');

/**
 * A #define's number in a C text: the n-th definition of the name.
 * @param {string} text The C. @param {string} name The macro. @param {number} [n] Which (0 first).
 * @returns {number}
 */
function defined(text, name, n) {
  const all = [...text.matchAll(new RegExp('#define\\s+' + name + '\\s+(\\d+)', 'g'))];
  assert.ok(all.length > (n || 0), name + ' is defined');
  return Number(all[n || 0][1]);
}

/**
 * The watch's Watch bar row for each screen family, from its C: x0, the row's first column on
 * screen, and cw, its content width.
 * @returns {Array<{x0: number, cw: number}>} [the 144 px watches, emery].
 */
function watchRows() {
  const layout = C('windows/layout.c');
  // emery's block first (#ifdef PBL_PLATFORM_EMERY), the 144 px watches' in its #else.
  const padX = [defined(layout, 'LAYOUT_PAD_X', 1), defined(layout, 'LAYOUT_PAD_X', 0)];
  assert.match(layout, /int content_x = LAYOUT_PAD_X;/);
  assert.match(layout, /int content_w = w - 2 \* LAYOUT_PAD_X;/);
  assert.match(layout, /L\.top_status = GRect\(content_x, content_y, content_w, strip \? strip_h : 0\);/,
    'the strip spans the window less its side pads');
  const strip = C('layers/top_status_layer.c');
  const body = /static GRect content_rect\(void\) \{([\s\S]*?)\n\}/.exec(strip)[1];
  const pad = defined(strip, 'PADDING');
  assert.match(body, /int16_t left = PADDING;/, 'PADDING at the left');
  assert.match(body, /#ifdef PBL_PLATFORM_EMERY\s+int16_t right = 0;\s+#else\s+int16_t right = PADDING;\s+#endif/,
    'flush at the right on emery, PADDING on the 144 px watches');
  assert.match(strip, /s_row = status_row_create\(STATUS_LINE_TOP\);/, 'the Watch bar\'s line');
  assert.match(strip, /status_row_apply\(s_row, content_rect\(\), LAYOUT_TIER_FULL, s_full_date\);/,
    'seated in content_rect at the full tier');
  const margin = defined(C('layers/status_row.c'), 'STATUS_ROW_MARGIN');
  const inset = [{ left: pad, right: pad }, { left: pad, right: 0 }];
  return [144, 200].map((w, f) => ({
    x0: padX[f] + inset[f].left + margin,
    cw: w - 2 * padX[f] - inset[f].left - inset[f].right - 2 * margin
  }));
}

test('the Watch bar\'s row is the watch\'s: 132 px from x 6 on the 144 px watches, 188 px from x 8 on emery', () => {
  const rows = watchRows();
  assert.deepEqual(rows, [{ x0: 6, cw: 132 }, { x0: 8, cw: 188 }], 'what the watch\'s C gives today');
  assert.equal(pw.ROW_MARGIN, defined(C('layers/status_row.c'), 'STATUS_ROW_MARGIN'));
  [0, 1].forEach((f) => {
    const box = pw._barRowBox('top', f, 0, 0);
    assert.deepEqual({ x0: box.x + pw.ROW_MARGIN, cw: box.w - 2 * pw.ROW_MARGIN }, rows[f], 'family ' + f);
  });
});

test('the Pebble Classic and Steel inset their strip as the 144 px watches do while it shows no indicator', () => {
  const strip = C('layers/top_status_layer_aplite.c');
  const body = /static GRect content_rect\(void\) \{([\s\S]*?)\n\}/.exec(strip)[1];
  assert.equal(defined(strip, 'PADDING'), defined(C('layers/top_status_layer.c'), 'PADDING'));
  assert.match(strip, /#define ICON_SLOT_1 GRect\(PADDING, 0, 10, 10\)/);
  assert.match(body, /int16_t left = ICON_SLOT_1\.origin\.x;/, 'PADDING at the left with no indicator');
  assert.match(body, /int16_t right = PADDING;/);
  assert.equal(defined(C('layers/status_row_aplite.c'), 'STATUS_ROW_MARGIN'),
    defined(C('layers/status_row.c'), 'STATUS_ROW_MARGIN'));
});

test('the other bars\' rows span their band: no inset of their own', () => {
  assert.match(C('layers/status_bar.c'), /status_row_apply\(b->row, layer_get_bounds\(b->layer\), s_tier, s_full_date\);/);
  [0, 1].forEach((f) => {
    const pad = f ? 2 : 0;
    ['forecast', 'health', 'radar', 'bar4'].forEach((bar) => {
      assert.deepEqual(pw._barRowBox(bar, f, 0, 0), { x: pad, y: 0, w: pw.SCREEN[f].w - 2 * pad, h: 0 }, bar + ' ' + f);
    });
  });
});

/**
 * A picture of a fresh install's Default screen with the Watch bar set as given.
 * @param {string} platform Platform. @param {Object} over Settings over the defaults.
 * @returns {string} The picture's markup.
 */
function picture(platform, over) {
  const env = plat.computeEnv({ platform: platform });
  const S = Object.assign(eng.hydrate(schema, {}), { radarMode: 'off', healthMode: 'off', layoutPreset: 'compactCal' },
    over);
  return pw.screenSvg(VC.resolveViewCycle(S, env)[0], 0, S, env, {}, platform === 'emery' ? 1 : 0,
    new Date(2026, 10, 6)).svg;
}

test('the bar pictures print the short form where the watch\'s narrower Watch bar swaps it in', () => {
  // emery: the humidity, the weather condition and the dew point, 190 px of row with the
  // condition's full name. In the 188 px the watch has, it does not fit beside the other two and
  // the row swaps in its short form (status_row_layout.h status_row_swap_short_forms); in the
  // 192 px the page used to lay the bar out in, "Partly cloudy" printed in full.
  const sb = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const env = plat.computeEnv({ platform: 'emery' });
  const S = { statusTopLeft: 'humidity', statusTopMid: 'condition', statusTopRight: 'dew', conditionSlotLook: 'both' };
  const bars = sb.barSlots(S, env, 'top', false, new Date(2026, 10, 6));
  assert.deepEqual(pw.barLabels(S, env, 'top', null, bars), { left: '56%', mid: 'P.cldy', right: '9' });
});

// Today's high and low too wide for the room the bar leaves it shows its high alone, as the watch
// swaps it in before it lays the bar out (status_text_marks.h status_text_high_alt,
// status_row_layout.h status_row_swap_short_forms): never a cut separator or a cut low. With its
// Icon row on Temperature, so the thermometer takes room as it did before the slot drew no icon by
// default; without it the text has that room too.
test('the bar pictures print Today\'s high and low\'s high alone where the watch swaps it in', () => {
  const sb = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const env = plat.computeEnv({ platform: 'emery' });
  const HI = '\u0011', LO = '\u0012';
  // A fresh install's settings, as picture() draws them.
  const labels = (over) => {
    const S = Object.assign(eng.hydrate(schema, {}), over);
    return pw.barLabels(S, env, 'top', null, sb.barSlots(S, env, 'top', false, new Date(2026, 10, 6)));
  };
  // In regular weight, Bold values off (bold measures wider and swaps sooner: the test of Bold
  // values below).
  const S = { statusTopLeft: 'city', statusTopMid: 'highLow', statusTopRight: 'condition', conditionSlotLook: 'both',
    highLowSlotIcon: 'temperature', statusBoldAll: false };
  assert.deepEqual(labels(S), { left: 'Berlin', mid: HI + '21', right: 'P.cldy' },
    'between the city and the condition: the high alone, the condition its short form');
  // The picture's Watch bar: its texts on the strip's line, the calendar's below it.
  const strip = [...picture('emery', S).matchAll(/<text x="\d+" y="17"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(strip, ['Berlin', '21', 'P.cldy'], 'the picture draws the high alone, never its low or its separator');
  // Its unit and spaces as the pair has them: beside the humidity its room holds neither of its
  // steps (70 px of text at the most), so its high alone.
  const unit = Object.assign({}, S, { statusTopLeft: 'humidity', highLowSlotUnit: true, highLowSlotSeparatorSpaced: true });
  assert.deepEqual(labels(unit), { left: '56%', mid: HI + '21°', right: 'P.cldy' });
  // Beside the air quality, with no icon, the default, the thermometer's room holds the pair
  // without its spaces, the low's unit kept beside the partly cloudy icon's 16 px.
  assert.equal(labels(Object.assign({}, unit, { statusTopLeft: 'aqi', highLowSlotIcon: '' })).mid, HI + '21°|' + LO + '11°');
  // With room for it, the pair shows whole.
  assert.equal(labels(Object.assign({}, unit, { statusTopLeft: 'empty' })).mid, HI + '21° | ' + LO + '11°');
});

// Where the bar cuts the pair but has the room for one of its steps, the slot keeps its low, as the
// watch does (status_short_text.h status_short_step, status_row_layout.h
// status_row_swap_short_forms): the pair without its spaces, then without the low's unit too, the
// widest its room holds, and its high alone only where it holds neither.
test('the bar pictures print the widest of Today\'s high and low\'s steps the room holds', () => {
  const sb = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const env = plat.computeEnv({ platform: 'emery' });
  const HI = '\u0011', LO = '\u0012';
  const labels = (over) => {
    const S = Object.assign(eng.hydrate(schema, {}), over);
    return pw.barLabels(S, env, 'top', null, sb.barSlots(S, env, 'top', false, new Date(2026, 10, 6)));
  };
  // Gothic 24: the pair is 87 px, without its spaces 79, without the low's unit too 70, its high alone 38.
  const pair = HI + '21° | ' + LO + '11°', tight = HI + '21°|' + LO + '11°', unitless = HI + '21°|' + LO + '11';
  assert.deepEqual([pair, tight, unitless, HI + '21°'].map((t) => WT.width(24, false, t)), [87, 79, 70, 38]);
  // With the thermometer, as in the test above, and in regular weight, as measured.
  const S = { statusTopLeft: 'city', statusTopMid: 'highLow', statusTopRight: 'aqi', highLowSlotUnit: true,
    highLowSlotSeparatorSpaced: true, highLowSlotIcon: 'temperature', statusBoldAll: false };
  assert.deepEqual(labels(S), { left: 'Berlin', mid: unitless, right: '42' },
    'beside the city and the air quality: the pair without its spaces and the low\'s unit');
  assert.equal(labels(Object.assign({}, S, { highLowSlotIcon: '' })).mid, tight,
    'with no icon, the default: the low keeps its unit');
  // The picture's Watch bar draws it so: its runs on the strip's line, the triangles between them.
  const strip = [...picture('emery', S).matchAll(/<text x="\d+" y="17"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(strip, ['Berlin', '21°|', '11', '42']);
  // Between two sides of n i's each, which leave the middle less room the wider they get: the
  // widest of its family that room holds, the whole pair first and its high alone last.
  const cw = watchRows()[1].cw;
  const measure = (text, alt, steps) => ({ iw: 0, tw: WT.width(24, false, text), sw: 0,
    aw: alt ? WT.width(24, false, alt) : -1, own: Boolean(alt), steps: (steps || []).map((t) => WT.width(24, false, t)) });
  const family = [pair, tight, unitless, HI + '21°'];
  const seen = new Set();
  for (let n = 1; n < 40; n++) {
    const side = 'i'.repeat(n);
    // The room the middle has: what the bar leaves a text wider than any.
    const room = pw.swapShortForms(cw, [measure(side), measure('W'.repeat(60)), measure(side)]).placed[1];
    const got = pw.swapShortForms(cw, [measure(side), measure(pair, family[3], [tight, unitless]), measure(side)]);
    const shown = got.swapped & 2 ? 3 : got.took[1];
    const fits = family.findIndex((t) => Boolean(room) && WT.width(24, false, t) <= room.tw);
    assert.equal(shown, fits < 0 ? 3 : fits, n + ': the widest its room holds, else its high alone');
    seen.add(shown);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3], 'every member, from the whole pair to its high alone');
});

// Where even the high alone has too little room, the watch cuts it by its pieces (status_text_marks.h
// status_marked_piece_fit), which the Status bars tab's pictures, drawn in the page's own type,
// can't: the labels bring it cut so (watch-text.js fit), never a triangle cut.
test('the Status bars tab prints Today\'s high and low cut where the watch cuts it', () => {
  const env = plat.computeEnv({ platform: 'emery' });
  const HI = '\u0011', LO = '\u0012', cw = watchRows()[1].cw;
  const pair = HI + '21|' + LO + '11', high = HI + '21';
  const slot = (pos, code, text, alt) => ({ pos: pos, code: code, text: text, alt: alt || '', own: Boolean(alt),
    bold: false, arrow: false, icon: null, drawing: null, batteryGlyph: false });
  const measure = (text, alt) => ({ iw: 0, tw: WT.width(24, false, text), sw: 0,
    aw: alt ? WT.width(24, false, alt) : -1, own: Boolean(alt) });
  let cut = 0;
  for (let n = 1; n < 30; n++) {
    // Two sides of n W's each, which leave the middle less room the wider they get.
    const side = 'W'.repeat(n);
    const placed = pw.swapShortForms(cw, [measure(side), measure(pair, high), measure(side)]).placed;
    const mid = pw.barLabels({}, env, 'top', null,
      [slot('left', 'city', side), slot('mid', 'highLow', pair, high), slot('right', 'city', side)]).mid;
    if (!placed[1] || placed[1].tw >= WT.width(24, false, high)) { continue; }
    cut++;
    assert.equal(mid, WT.fit(24, false, high, placed[1].tw), n + ': the high alone, cut in the room it is placed in');
    assert.notEqual(mid, high, n + ': not printed whole');
  }
  assert.ok(cut > 0, 'some sides leave the high alone too little room');
});

// Bold values: the watch measures and draws every value in the bold face (status_row.c
// measure_slot, fonts[look.bold]), so a bold row swaps a short form in where a regular one has
// the room, and the pictures do too.
test('with Bold values on, the bar pictures measure and draw each value in bold, as the watch does', () => {
  const sb = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const WF = require('../../../src/pkjs/page/layout/watch-fonts.generated.js');
  const day = new Date(2026, 10, 6);
  const S = { statusTopLeft: 'empty', statusTopMid: 'wind', statusTopRight: 'condition', conditionSlotLook: 'both',
    statusBoldAll: false };
  const bold = Object.assign({}, S, { statusBoldAll: true });
  const labels = (platform, over) => {
    const env = plat.computeEnv({ platform: platform });
    const st = Object.assign(eng.hydrate(schema, {}), over);
    return pw.barLabels(st, env, 'top', null, sb.barSlots(st, env, 'top', false, day));
  };
  assert.deepEqual(labels('emery', S), { left: '', mid: '12/30', right: 'Partly cloudy' });
  assert.deepEqual(labels('emery', bold), { left: '', mid: '12/30', right: 'P.cldy' },
    'bold, the condition\'s name no longer fits: its short form');
  const slots = (platform, over) => sb.barSlots(Object.assign(eng.hydrate(schema, {}), over),
    plat.computeEnv({ platform: platform }), 'top', false, day).map((c) => c.bold);
  assert.deepEqual(slots('emery', bold), [false, true, true], 'every value, none in an empty slot');
  assert.deepEqual(slots('emery', S), [false, false, false], 'Bold values off');
  assert.deepEqual(slots('aplite', bold), [false, false, false], 'aplite draws no bold');
  // The picture's Watch bar: its texts on the strip's line, in the face they are measured in.
  const strip = (over) => [...picture('emery', over).matchAll(/<text x="\d+" y="17"[^>]*font-weight="(\d+)"[^>]*>([^<]*)<\/text>/g)]
    .map((m) => [m[2], Number(m[1])]);
  const weight = (face) => WF.fonts[face].weight;
  assert.deepEqual(strip(bold), [['12/30', weight('GOTHIC_24_BOLD')], ['P.cldy', weight('GOTHIC_24_BOLD')]]);
  assert.deepEqual(strip(S), [['12/30', weight('GOTHIC_24')], ['Partly cloudy', weight('GOTHIC_24')]]);
});

test('the pictures put the Watch bar\'s left slot and right slot where the watch does', () => {
  const rows = watchRows();
  // In regular weight and in bold (Bold values), each text measured in its face.
  [false, true].forEach((bold) => [['basalt', 0, 18], ['emery', 1, 24]].forEach(([platform, f, ch]) => {
    const svg = picture(platform, { statusTopLeft: 'city', citySlotIcon: false, statusTopMid: 'empty',
      statusTopRight: 'battery', batterySlotLook: 'text', statusBoldAll: bold });
    const x = (label) => Number(new RegExp('<text x="(\\d+)"[^>]*>' + label + '</text>').exec(svg)[1]);
    const at = platform + (bold ? ', bold' : '');
    assert.equal(x('Berlin'), rows[f].x0, at + ': the left slot from the row\'s first column');
    assert.equal(x('80%') + WT.width(ch, bold, '80%'), rows[f].x0 + rows[f].cw,
      at + ': the right slot ends on the row\'s last');
  }));
});

// Today's high and low (the Pebble Time 2's): the watch draws a triangle in each of its marks'
// places (status_row.c, status_text_marks.h), and the pictures draw them where it does, each run
// of text where the pieces before it leave the pen.
test('the pictures draw Today\'s high and low\'s triangles where the watch draws them', () => {
  // In regular weight and in bold (Bold values): the runs each in its face, the triangles the size's.
  [false, true].forEach((bold) => {
    const svg = picture('emery', { statusTopLeft: 'highLow', statusTopMid: 'empty', statusTopRight: 'empty',
      statusBoldAll: bold });
    const at = bold ? 'bold: ' : '';
    assert.doesNotMatch(svg, /[\u0011\u0012]/, at + 'no mark reaches the picture');
    const x = (label) => Number(new RegExp('<text x="(\\d+)"[^>]*>' + label + '</text>').exec(svg)[1]);
    const step = WT.markShape(24).advance;
    assert.equal(x('11'), x('21\\|') + WT.width(24, bold, '21|') + step,
      at + 'the low after the high and its triangle');
    const tips = [...svg.matchAll(/<path d="M(\d+) (\d+)h1v1h-1z(?:M\d+ \d+h\d+v1h-\d+z)+" fill/g)]
      .map((m) => [Number(m[1]), Number(m[2])]);
    assert.equal(tips.length, 2, at + 'two triangles, each filled row by row from its tip');
    const h = WT.markShape(24).h;
    assert.equal(tips[0][0], x('21\\|') - step + 1 + h - 1, at + 'the high\'s tip over its middle column');
    assert.equal(tips[1][0], x('11') - step + 1 + h - 1, at + 'the low\'s');
    assert.equal(tips[1][1] - tips[0][1], WT.markShape(24).topDown + h - 1 - WT.markShape(24).topUp,
      at + 'the high\'s tip on top, the low\'s at the bottom');
  });
});
