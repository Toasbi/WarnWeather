'use strict';
// Daily summary's look as the watch lays it out (src/pkjs/layout/domain/daily-summary-look.js, the
// mirror of src/c/appendix/daily_summary.h; scripts/check-daily-summary-lockstep.js holds the two
// together case for case): the cases ADR 0015 names, pinned here on the mirror's own.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../src/pkjs/layout/domain/daily-summary-look.js');
const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');

const ICONS = L.LOOK.ICONS;
const day = (o) => Object.assign({ wd: 25, hi: 7, bar: 3, lo: 13, icon: 19, iconSmall: 16, iconSmallest: 15 }, o || {});

test('the heights ADR 0015 names, each in its look\'s font: 49 px with icons and 29 without at 5 days (Gothic 18), 38 and 35 at 3 (Gothic 24), the weekday\'s line off each', () => {
  // THE FONT (the owner, 11 Dec: "make it a notch smaller"): 5 days an 11-row cap 7 rows under its
  // box's top, 3 days a 14-row cap 10 rows under it, whatever else the look holds.
  assert.equal(L.FONT_H, 24);
  assert.equal(L.FONT_H_5DAYS, 18);
  assert.deepEqual([L.fontH(5 | ICONS), L.cap(5 | ICONS), L.inkTop(5 | ICONS)], [18, 11, 7]);
  assert.deepEqual([L.fontH(3 | ICONS), L.cap(3 | ICONS), L.inkTop(3 | ICONS)], [24, 14, 10]);
  for (let look = 0; look < 0x800; look++) { assert.equal(L.fontH(look), L.days(look) === 3 ? 24 : 18, String(look)); }
  assert.equal(L.height(5 | ICONS), 2 + 11 + 3 + 17 + 3 + 11 + 2);
  assert.equal(L.height(5), 29);
  assert.equal(L.height(3 | ICONS), 2 + 14 + 3 + 17 + 2, '3 days: the weekday over the icon beside the high|low');
  assert.equal(L.height(3), 35);
  assert.equal(L.height(5 | ICONS | L.LOOK.NO_WD), 35, 'Weekdays off');
  assert.equal(L.height(5 | L.LOOK.NO_WD), 15);
  assert.equal(L.height(3 | ICONS | L.LOOK.NO_WD), 21);
  assert.equal(L.height(3 | L.LOOK.NO_WD), 18);
  assert.equal(L.height(5 | ICONS | L.LOOK.STACKED), 63, 'every high over its low: a row more');
  // view-cycle.js sizes the band for the fit check with its own copy.
  for (let look = 0; look < 0x800; look++) { assert.equal(vc.dailySummaryH(look), L.height(look), String(look)); }
});

test('the icon beside its high over its low: 43 px with the weekday and 29 without at 5 days, 52 and 35 at 3', () => {
  const tall5 = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  assert.equal(L.tall(5 | ICONS), tall5);
  assert.equal(L.tall(3 | ICONS), 3 | ICONS | L.LOOK.STACKED, 'at 3 days the icon stands beside anyway');
  assert.equal(L.height(tall5), 2 + 11 + 3 + (11 + 3 + 11) + 2);
  assert.equal(L.height(tall5 | L.LOOK.NO_WD), 29);
  assert.equal(L.height(tall5 | L.LOOK.SMALL), 43, 'the icon centred on the two lines');
  assert.deepEqual(L.rows(tall5), { wd: 2, icon: 20, hi: 16, lo: 30 });
  assert.equal(L.height(3 | ICONS | L.LOOK.STACKED), 2 + 14 + 3 + (14 + 3 + 14) + 2);
  assert.equal(L.height(3 | ICONS | L.LOOK.STACKED | L.LOOK.NO_WD), 35);
  assert.equal(L.height(5 | L.LOOK.BESIDE), 29, 'without the icons nothing stands beside');
});

test('Bold values counts the room for the icon beside its high over its low: 3 days 52 and 35 px (of 38 and 21), 5 days as they are', () => {
  const B = L.LOOK.BOLD, NO_WD = L.LOOK.NO_WD;
  assert.equal(L.height(3 | ICONS | B), 52);
  assert.equal(L.height(3 | ICONS | NO_WD | B), 35);
  assert.equal(L.height(5 | ICONS | B), 49);
  assert.equal(L.height(5 | ICONS | NO_WD | B), 35);
  assert.equal(L.height(3 | B), 35, 'without the icons nothing beside');
  assert.equal(L.lookH(3 | ICONS | B), 38, 'what a look draws counts no Bold');
});

test('the rows: the weekday on top; 5 days the icon over the high|low, 3 days the high|low beside the icon', () => {
  assert.deepEqual(L.rows(5 | ICONS), { wd: 2, icon: 16, hi: 36, lo: -1 }, 'each line\'s Gothic 18 cap 11 rows');
  assert.deepEqual(L.rows(5), { wd: 2, icon: -1, hi: 16, lo: -1 });
  assert.deepEqual(L.rows(3 | ICONS), { wd: 2, icon: 19, hi: 21, lo: -1 }, 'the high|low on the icon\'s middle row');
  assert.deepEqual(L.rows(3 | ICONS | L.LOOK.NO_WD), { wd: -1, icon: 2, hi: 4, lo: -1 });
  assert.deepEqual(L.rows(5 | ICONS | L.LOOK.NO_WD), { wd: -1, icon: 2, hi: 22, lo: -1 });
  assert.deepEqual(L.rows(5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED), { wd: -1, icon: 2, hi: 22, lo: 36 });
});

test('the columns: the days graph\'s day beside one of as many days, else W / days from the left', () => {
  assert.equal(L.colW(5, 200, 5), 40, '5 days at 5 px a step');
  assert.equal(L.colW(3, 200, 3), 64, '3 days at 8 px a step');
  assert.equal(L.colW(3, 200, 5), 66);
  assert.equal(L.colW(5, 200, 0), 40);
});

const gap = (g) => g << L.GAP_SHIFT;

test('the fit: as set while every day fits, a day\'s icon a box smaller where it must, then the icon beside its high over its low, without the icons, then high over low in the weekday\'s row, never taller', () => {
  const look5 = 5 | ICONS, look3 = 3 | ICONS, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD;
  const tall5 = look5 | S | L.LOOK.BESIDE;
  assert.equal(L.fit(look5, [day(), day()], 40), look5 | gap(2), '7|13 is 23 px: 2 px either side of the \'|\'');
  // The fit reads widths, whatever font measured them: these are Gothic 24's (9 px digits, a 3 px
  // '|'), the 3-day font, at 5 days too; the cases further down measure 5 days in their Gothic 18.
  // 39 px (Gothic 24's 45|37) fits a 5-day column of 40, a px more does not.
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 3, lo: 18 })], 40), look5, 'no px to spare: no gap');
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 4, lo: 18 })], 40), tall5 | gap(2),
    '5 days: the icon beside its high over its low, 19 + 2 + 18 = 39, the weekday kept');
  assert.equal(L.height(tall5), 43, '6 px under the 49 the screen counts');
  const cold = day({ hi: 24, bar: 3, lo: 24, icon: 17, iconSmall: 15, iconSmallest: 13 });
  assert.equal(L.fit(look5, [day(), cold], 40), tall5, '-12|-18: the icon beside its high over its low');
  assert.deepEqual([day(), cold].map((d) => L.dayIconPx(d, tall5, 40)), [17, 15], 'that day\'s 15 px icon beside 24 px');
  assert.equal(L.fit(look5, [day({ hi: 30, bar: 4, lo: 30 })], 40), look5 | NO_WD | S,
    'wider still: each high over its low in the weekday\'s row (without the icons the row is no narrower)');
  assert.equal(L.height(look5 | NO_WD | S), L.height(look5), 'as tall');
  // 3 days: icon 19 + 4 + the high|low 23 = 46 of 64 fits; the weekday stands on its own row.
  assert.equal(L.fit(look3, [day()], 64), look3 | gap(2));
  assert.equal(L.fit(look3, [day({ wd: 50 })], 64), look3 | gap(2), 'a wide weekday takes nothing from the row');
  assert.equal(L.fit(look3, [day({ hi: 20, lo: 20 })], 64), look3, '19 + 4 + 43 past 63: the 15 px icon');
  assert.equal(L.dayIconPx(day({ hi: 20, lo: 20 }), look3, 64), 15);
  assert.equal(L.fit(look3, [day({ hi: 21, lo: 20 })], 64), look3, '16 + 4 + 44 past 63: the 13 px icon, 15 + 4 + 44');
  assert.equal(L.dayIconPx(day({ hi: 21, lo: 20 }), look3, 64), 13);
  assert.equal(L.fit(look3, [day({ hi: 21, lo: 21 })], 64), 3 | gap(2),
    'past the 13 px icon too, the icons go, the weekdays stay: the icon beside its high over its low is taller than 38');
  assert.equal(L.fit(look3, [day({ hi: 30, bar: 5, lo: 30 })], 64), look3 | NO_WD | S,
    'numbers too wide even alone: the weekday goes, each high over its low beside the icon');
  // °F beside the partly cloudy drawing, 23 px at 17 and at 15: 23 + 4 + 39 = 66 past 65; its 13 px
  // drawing (17 px) fits, 2 px either side of the '|'.
  const pc = day({ wd: 27, hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23, iconSmallest: 17 });
  assert.equal(L.fit(look3, [pc, pc, pc], 66), look3 | gap(2));
  assert.equal(L.dayIconPx(pc, look3 | gap(2), 66), 13);
  // Weekdays off at 3 days (21 px) nothing taller: where even the 13 px icon doesn't fit, the icons go.
  assert.equal(L.fit(look3 | NO_WD, [day({ hi: 24, lo: 24, icon: 26, iconSmall: 23, iconSmallest: 20 })], 64), 3 | NO_WD | gap(2));
  // The fit's own SMALL and gap are dropped first.
  assert.equal(L.fit(look5 | L.LOOK.SMALL | gap(1), [day()], 40), look5 | gap(2));
});

test('Bold values: the fit keeps no Bold, the icon beside its high over its low comes before any look without the icons, and 3 days take it every day', () => {
  const B = L.LOOK.BOLD, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD, tall5 = 5 | ICONS | S | L.LOOK.BESIDE;
  // Gothic 24 Bold's widths (10 px digits, a 4 px '|'), the 3-day font, at 5 days too: the rule
  // reads widths, whatever font measured them. 45|37 is 44 px, past a 5-day column's 39.
  const sun = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 19, iconSmall: 16, iconSmallest: 15 });
  assert.equal(L.fit(5 | ICONS | B, [sun, sun, sun, sun, sun], 40), tall5, '19 + 20 = 39: no gap');
  const rain = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 18, iconSmall: 16, iconSmallest: 14 });
  assert.equal(L.fit(5 | ICONS | B, [rain, rain, rain], 40), tall5 | gap(1), '18 + 1 + 20');
  const sleet = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 20, iconSmall: 18, iconSmallest: 15 });
  assert.equal(L.fit(5 | ICONS | B, [rain, sleet, rain], 40), tall5 | gap(1), 'a 20 px icon: its own 15 px drawing');
  assert.deepEqual([rain, sleet, rain].map((d) => L.dayIconPx(d, tall5 | gap(1), 40)), [17, 15, 17], 'that day alone');
  const cloud = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 26, iconSmall: 23, iconSmallest: 20 });
  assert.equal(L.fit(5 | ICONS | B, [rain, cloud, rain], 40), 5 | ICONS | NO_WD | S,
    'the cloud even at 13 px (20 + 20 = 40 of 39): each high over its low under its icon, the weekdays dropped');
  const one = day({ wd: 30, hi: 10, bar: 4, lo: 16, icon: 26, iconSmall: 23, iconSmallest: 20 });
  assert.equal(L.fit(5 | ICONS | B, [one, one], 40), 5 | ICONS | gap(2), 'one digit: the icon over the bold 5|-5');
  // 3 days bold: the icon beside its high over its low, every day, 52 px of the 52 Bold values
  // counts: beside a bold 43|30 the partly cloudy icon at 17 (23 + 4 + 20 = 47), and beside 12|6
  // too, which would fit on one line (19 + 4 + 34 = 57). Regular, the 43|30 keeps the one line
  // beside the 13 px drawing (17 + 4 + 44 = 65 of 65).
  const pc = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 23, iconSmall: 23, iconSmallest: 17 });
  assert.equal(L.fit(3 | ICONS | B, [pc, pc, pc], 66), 3 | ICONS | S);
  assert.equal(L.dayIconPx(pc, 3 | ICONS | S, 66), 17);
  const mild = day({ wd: 30, hi: 20, bar: 4, lo: 10, icon: 19, iconSmall: 16, iconSmallest: 15 });
  assert.equal(L.fit(3 | ICONS | B, [mild, mild, mild], 66), 3 | ICONS | S, 'every day as tall, nothing jumps');
  assert.equal(L.first(3 | ICONS | B), 3 | ICONS | S);
  assert.equal(L.first(3 | ICONS), 3 | ICONS);
  assert.equal(L.first(5 | ICONS | B), 5 | ICONS, '5 days start on their own look');
  assert.equal(L.fit(3 | ICONS, [pc, pc, pc], 66), 3 | ICONS);
  assert.equal(L.dayIconPx(pc, 3 | ICONS, 66), 13);
  assert.equal(L.fit(3 | ICONS | NO_WD | B, [pc], 66), 3 | ICONS | NO_WD | S, 'Weekdays off: 35 of 35');
});

test('the gap: 2 px either side of the \'|\', else 1, else 0, the most every day of the band keeps its look with', () => {
  const look5 = 5 | ICONS;
  assert.equal(L.fit(look5, [day({ hi: 18, lo: 15 }), day()], 40), look5 | gap(1), '36 + 2 of 39');
  assert.equal(L.fit(look5, [day({ hi: 18, lo: 18 }), day()], 40), look5, 'one full day: none for the band');
  // A gap never costs a look: the 15 px icon with none (15 + 4 + 43 = 62 of 63), not 2 px without the icons.
  const edge = day({ hi: 20, lo: 20, icon: 17, iconSmall: 15, iconSmallest: 13 });
  assert.equal(L.fit(3 | ICONS, [edge], 64), 3 | ICONS);
  assert.equal(L.dayIconPx(edge, 3 | ICONS, 64), 15);
  // Nor an icon's box: in 66 px the 17 px icon fits with no gap (64 of 65); 1 px would take it down to 15.
  assert.equal(L.fit(3 | ICONS, [edge], 66), 3 | ICONS);
  assert.equal(L.dayIconPx(edge, 3 | ICONS, 66), 17);
  assert.equal(L.fits([edge], 3 | ICONS | gap(1), 66), true, 'the gap would fit at 15 px');
  assert.equal(L.need(day(), 5 | ICONS | gap(2), 40), 7 + 3 + 13 + 4);
  assert.equal(L.needAt(day(), 3 | ICONS | gap(2), 17), 19 + 4 + 23 + 4, '3 days: the icon 4 px from the numbers');
  assert.equal(L.needAt(day(), 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE | gap(2), 17), 19 + 2 + 13,
    '5 days, the icon beside: the gap between it and the numbers');
  assert.equal(L.withGap(3 | ICONS | L.LOOK.STACKED, [day()], 64), 3 | ICONS | L.LOOK.STACKED,
    'no \'|\', the icon 4 px away: no gap');
  assert.equal(L.withGap(5 | L.LOOK.STACKED, [day()], 40), 5 | L.LOOK.STACKED);
  assert.equal(L.gap(gap(3)), 3);
});

test('a day across its column: each part centred, the high|low one block, beside the icon at 3 days under the weekday', () => {
  assert.deepEqual(L.x(day(), 5 | ICONS, 40, 40), { iconPx: 17, icon: 51, wd: 48, hi: 49, bar: 56, lo: 59 });
  assert.deepEqual(L.x(day(), 5 | ICONS | L.LOOK.STACKED, 0, 40), { iconPx: 17, icon: 11, wd: 8, hi: 17, bar: -1, lo: 14 });
  // The icon and the high|low centred as one (64 - 19 - 4 - 23 = 18, 9 on the left); the weekday
  // centred in the column over them.
  assert.deepEqual(L.x(day(), 3 | ICONS, 0, 64), { iconPx: 17, icon: 9, wd: 20, hi: 32, bar: 39, lo: 42 });
  // The gap either side of the '|': 7 + 2 + 3 + 2 + 13 = 27 centred.
  assert.deepEqual(L.x(day(), 5 | ICONS | gap(2), 40, 40), { iconPx: 17, icon: 51, wd: 48, hi: 47, bar: 56, lo: 61 });
  // 5 days, the icon beside its high over its low: 19 + 1 + 13 = 33 centred as one, each number
  // centred on the wider.
  assert.deepEqual(L.x(day(), 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE | gap(1), 0, 40),
    { iconPx: 17, icon: 4, wd: 8, hi: 27, bar: -1, lo: 24 });
  // A day's icon in the box it takes, as wide as its drawing there: 45|37 beside the partly cloudy
  // icon's 13 px drawing (17 px) in a 3-day graph's 64 px, 64 - 17 - 4 - 39 = 4 left over.
  const pc = day({ hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23, iconSmallest: 17 });
  assert.deepEqual(L.x(pc, 3 | ICONS, 64, 64), { iconPx: 13, icon: 66, wd: 84, hi: 87, bar: 105, lo: 108 });
  assert.equal(L.x(pc, 3, 0, 64).iconPx, 0, 'no icons');
});

test('the setting: 4 bits a screen, its place and its 3 days, and each screen\'s Weather icons off, Weekdays off and Bold values on', () => {
  const wire = 0x40A03;   // screen 0 at place 3, 5 days; screen 1 none; screen 2 at place 2, 3 days, Weekdays off
  assert.deepEqual([0, 1, 2].map((i) => L.wirePlace(wire, i)), [3, 0, 2]);
  assert.deepEqual([0, 1, 2].map((i) => L.wireLook(wire, i)), [5 | ICONS, 5 | ICONS, 3 | ICONS | L.LOOK.NO_WD]);
  assert.equal(L.wireLook(wire | L.WIRE.ICONS_OFF, 0), 5, 'screen 0\'s Weather icons off');
  assert.equal(L.wireLook(wire | L.WIRE.ICONS_OFF, 2), 3 | ICONS | L.LOOK.NO_WD, 'screen 2\'s on');
  assert.equal(L.wireLook(wire | (L.WIRE.ICONS_OFF << 2), 2), 3 | L.LOOK.NO_WD);
  assert.equal(L.wireLook(0x0A03, 0), 5 | ICONS, 'the first builds\' bit 12 is read by nothing');
  assert.equal(L.wireLook(wire | L.WIRE.BOLD, 0), 5 | ICONS | L.LOOK.BOLD, 'screen 0\'s Bold values on');
  assert.equal(L.wireLook(wire | (L.WIRE.BOLD << 2), 2), 3 | ICONS | L.LOOK.NO_WD | L.LOOK.BOLD);
  assert.equal(L.wireLook(wire | (L.WIRE.BOLD << 2), 0), 5 | ICONS);
  assert.equal(L.WIRE.MASK, 0x3FEFFF);
});

test('Bold values: each screen\'s own, at 3 days and at 5', () => {
  assert.equal(L.bold(3 | ICONS | L.LOOK.BOLD), true);
  assert.equal(L.bold(5 | ICONS | L.LOOK.BOLD), true, 'the icon beside its high over its low makes room');
  assert.equal(L.bold(3 | ICONS), false);
});

test('beside a forecast graph: a days graph of its days right over or right under it keeps its ticks alone while the band has weekdays', () => {
  const J = L.JOIN;
  assert.equal(L.ticksOnly(5 | ICONS, 5 | ICONS, J.OVER, 5), true);
  assert.equal(L.ticksOnly(5 | ICONS, 5 | ICONS, J.UNDER, 5), true, 'under the graph too: the weekdays never show twice');
  assert.equal(L.ticksOnly(3 | ICONS, 3 | ICONS, J.UNDER, 3), true);
  assert.equal(L.ticksOnly(3 | ICONS, 3 | ICONS, J.OVER, 5), false, 'a graph of other days');
  assert.equal(L.ticksOnly(5 | ICONS, 5 | ICONS, J.NONE, 5), false);
  // The fit's own drop of the band's weekdays, the screen's Weekdays on: the graph keeps its own.
  assert.equal(L.ticksOnly(5 | ICONS, 5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED, J.OVER, 5), false,
    'the fit dropped the band\'s weekdays: the graph names the days');
  assert.equal(L.ticksOnly(5 | ICONS | L.LOOK.BOLD, 5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED, J.UNDER, 5), false);
  // Room for under 20 of the graph's lines with the 17 px icons: the 15 px ones.
  assert.equal(L.plotLook(5 | ICONS, L.GRAPH_FOOT + 19, false), 5 | ICONS | L.LOOK.SMALL);
  assert.equal(L.plotLook(5 | ICONS, L.GRAPH_FOOT + 20, false), 5 | ICONS);
  assert.equal(L.plotLook(5 | ICONS, L.GRAPH_TICKS + 20, true), 5 | ICONS, 'the ticks alone leave room');
  assert.equal(L.plotLook(5, 0, false), 5, 'no icons');
});

test('the days shown: those whose noon is past today\'s midnight drop out, each in its column from the origin', () => {
  const start = 1765062000, D = L.DAY_S;
  assert.equal(L.past(start, 5, start), 0);
  assert.equal(L.past(start, 5, start + D), 1);
  assert.equal(L.past(start, 5, start + 10 * D), 5);
  assert.equal(L.column(start, 2, start), 2);
  assert.equal(L.column(start, 0, start + D), -1);
  assert.equal(L.column(start, 3, start + D), 2);
});

// THE ICONS (the owner, 7 Dec: "choose for now the next smaller size of the icon if it does not
// fit"): the rule over the drawings' own widths and the watch's fonts, the cases of
// test/c/daily_summary_test.c test_icons.
const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');
// Each icon's drawing's width in the 17, 15 and 13 px boxes on 7 Dec (ADR 0015's table).
const ICON_W = { CLOUD: [26, 23, 20], SUN_CLOUD: [23, 23, 17], MOON_CLOUD: [23, 17, 16], SUN: [19, 16, 15],
  MOON: [15, 15, 11], SLEET: [20, 18, 15], RAIN: [18, 16, 14], SNOW: [19, 18, 15] };
/**
 * A minus as the font of `days` measures it (THE FONT): 6 px in Gothic 24 and Gothic 18, 7 in
 * Gothic 18 Bold.
 * @param {number} days @param {boolean} bold @returns {number}
 */
const minusW = (days, bold) => (days === 5 && bold ? 7 : 6);
/**
 * A number's width in the font of `days` (THE FONT): at 3 days Gothic 24, digits 9 px, bold 10; at
 * 5 days Gothic 18, digits 7 px, bold 8; and its minus.
 * @param {number} v @param {boolean} bold @param {number} days @returns {number}
 */
const numW = (v, bold, days) => (v < 0 ? minusW(days, bold) : 0)
  + String(Math.abs(v)).length * (days === 5 ? (bold ? 8 : 7) : (bold ? 10 : 9));
/**
 * A day of a `days` summary as the watch measures it in their font: a 30 px weekday, its high and
 * low, the '|' (3 px, bold 4, in both fonts), its icon's boxes, and the minus before a negative high
 * or low (THE DIGITS).
 * @param {number} days @param {number} hi @param {number} lo @param {boolean} bold @param {number[]} icon
 * @returns {Object}
 */
const dayW = (days, hi, lo, bold, icon) => ({ wd: 30, hi: numW(hi, bold, days), bar: bold ? 4 : 3,
  lo: numW(lo, bold, days), icon: icon[0], iconSmall: icon[1], iconSmallest: icon[2],
  hiMinus: hi < 0 ? minusW(days, bold) : 0, loMinus: lo < 0 ? minusW(days, bold) : 0 });
const boxes = (ws, look, cw) => ws.map((w) => L.dayIconPx(w, look, cw));

test('the icons\' widths and the numbers\' are the watch\'s: each drawing in the 17, 15 and 13 px boxes, Gothic 24 at 3 days and Gothic 18 at 5, each with its bold', () => {
  Object.keys(ICON_W).forEach((name) => {
    const key = PixelIcon.pixels.ids['STATUS_ICON_COND_' + name];
    assert.deepEqual([L.ICON_PX, L.ICON_SMALL_PX, L.ICON_SMALLEST_PX].map((box) => PixelIcon.forBox(key, 'emery', box).w),
      ICON_W[name], name + ': ADR 0015 and these cases follow the drawings; change them together');
  });
  [3, 5].forEach((days) => {
    const fh = L.fontH(days | ICONS);
    [5, 45, -1, -12, 105, -128].forEach((v) => {
      assert.equal(numW(v, false, days), WT.width(fh, false, String(v)), days + ' days: ' + v);
      assert.equal(numW(v, true, days), WT.width(fh, true, String(v)), days + ' days: ' + v + ' bold');
    });
    // The minus the watch measures apart (THE DIGITS): a number's width its minus's and its digits'.
    [false, true].forEach((bold) => {
      assert.equal(WT.width(fh, bold, '-'), minusW(days, bold));
      [-1, -12, -105].forEach((v) => {
        assert.equal(WT.width(fh, bold, String(v)), minusW(days, bold) + WT.width(fh, bold, String(-v)), String(v));
      });
    });
    assert.equal(WT.width(fh, false, '|'), 3);
    assert.equal(WT.width(fh, true, '|'), 4);
  });
});

// THE FONT: the cases of test/c/daily_summary_test.c test_font.
test('5 days print a notch smaller (the owner, 11 Dec: "the daily summary for 5 days where each temp has two digits.. is just too cramped"): two digits fit their line under every icon, regular and bold, a minus too', () => {
  const look5 = 5 | ICONS, bold5 = look5 | L.LOOK.BOLD, tall5 = look5 | L.LOOK.STACKED | L.LOOK.BESIDE;
  assert.deepEqual([numW(45, false, 5), numW(45, true, 5), numW(45, false, 3), numW(45, true, 3)], [14, 16, 18, 20]);
  // Two digits each: regular, 31 px under the icon, 2 px either side of the '|' (35 of the column's
  // 39), where Gothic 24's 39 px left no gap; bold, 36 px, 1 px either side, the icon over the
  // numbers at 17 px, where Gothic 24's 44 px stacked each high over its low.
  Object.keys(ICON_W).forEach((name) => {
    assert.equal(L.fit(look5, [dayW(5, 45, 37, false, ICON_W[name])], 40), look5 | gap(2), name);
    assert.equal(L.fit(look5, [dayW(3, 45, 37, false, ICON_W[name])], 40), look5, name + ' in Gothic 24');
    const b = dayW(5, 45, 37, true, ICON_W[name]);
    assert.equal(L.fit(bold5, [b], 40), look5 | gap(1), name + ' bold');
    assert.equal(L.dayIconPx(b, look5 | gap(1), 40), 17, name + ' bold');
    assert.ok(L.fit(bold5, [dayW(3, 45, 37, true, ICON_W[name])], 40) & L.LOOK.STACKED, name + ' bold in Gothic 24');
  });
  // A minus: 12|-1 bold is 35 px (Gothic 18 Bold's minus is 7 px), 2 px either side; -5|-12 regular
  // 36, 1 px.
  assert.equal(L.fit(bold5, [dayW(5, 12, -1, true, ICON_W.CLOUD)], 40), look5 | gap(2));
  assert.equal(L.fit(look5, [dayW(5, -5, -12, false, ICON_W.CLOUD)], 40), look5 | gap(1));
  // Two digits each below zero, -12|-18 (43 px, bold 50), don't fit their line: the icon beside its
  // high over its low, by their 14 px digit block (bold 16) and the minus hanging 6 px (bold 7) left
  // of it: regular, the sun at 17 (19 + 14 + 6 = 39); bold, at 15 (16 + 16 + 7).
  const c = dayW(5, -12, -18, false, ICON_W.SUN), cb = dayW(5, -12, -18, true, ICON_W.SUN);
  assert.deepEqual([L.fit(look5, [c], 40), L.dayIconPx(c, tall5, 40)], [tall5, 17]);
  assert.deepEqual([L.fit(bold5, [cb], 40), L.dayIconPx(cb, tall5, 40)], [tall5, 15]);
  assert.deepEqual([L.height(look5), L.height(bold5), L.fontH(bold5)], [49, 49, 18], '49 px in Gothic 18');
});

test('a day whose icon doesn\'t fit beside its numbers takes it a box smaller, 15 then 13, that day alone; the band keeps its look and its height', () => {
  const look3 = 3 | ICONS;
  // 3 days °F regular (45|37, 39 px): in a 3-day graph's 64 px and in their own 66, a row of the table each.
  [['CLOUD', 13, 0, 13, 1], ['SUN_CLOUD', 13, 1, 13, 2], ['MOON_CLOUD', 15, 1, 15, 2], ['SUN', 17, 0, 17, 1],
    ['SLEET', 17, 0, 17, 1]].forEach(([name, px64, gap64, px66, gap66]) => {
    const w = dayW(3, 45, 37, false, ICON_W[name]);
    assert.equal(L.fit(look3, [w, w, w], 64), look3 | gap(gap64), name + ' in 64 px');
    assert.equal(L.dayIconPx(w, look3 | gap(gap64), 64), px64, name + ' in 64 px');
    assert.equal(L.fit(look3, [w, w, w], 66), look3 | gap(gap66), name + ' in 66 px');
    assert.equal(L.dayIconPx(w, look3 | gap(gap66), 66), px66, name + ' in 66 px');
  });
  // A mixed band: the sun at 17 beside the cloud and the partly cloudy icon at 13, the gap they all keep.
  const mixed = [dayW(3, 45, 37, false, ICON_W.SUN), dayW(3, 43, 30, false, ICON_W.CLOUD), dayW(3, 41, 33, false, ICON_W.SUN_CLOUD)];
  assert.equal(L.fit(look3, mixed, 64), look3);
  assert.deepEqual(boxes(mixed, look3, 64), [17, 13, 13]);
  assert.equal(L.fit(look3, mixed, 66), look3 | gap(1));
  assert.deepEqual(boxes(mixed, look3 | gap(1), 66), [17, 13, 13]);
  assert.equal(L.height(look3), 38, 'the band as tall');
  assert.deepEqual(boxes(mixed, look3 | L.LOOK.SMALL, 64), [15, 13, 13], 'beside a short graph, from 15');
  // The gap never costs a box: 2 px would fit the sun only at 15, so 1.
  assert.equal(L.fit(look3, [mixed[0]], 66), look3 | gap(1));
  assert.ok(L.needAt(mixed[0], look3 | gap(2), 15) <= 65);
  // °C regular: the cloud beside 6|-1 and -2|-8 at 17; beside -12|-18 not even at 13: no icons.
  const c3 = [dayW(3, 6, -1, false, ICON_W.CLOUD), dayW(3, -2, -8, false, ICON_W.CLOUD), dayW(3, 4, 0, false, ICON_W.SUN)];
  assert.deepEqual([L.fit(look3, c3, 64)].concat(boxes(c3, look3, 64)), [look3, 17, 17, 17]);
  c3[1] = dayW(3, -12, -18, false, ICON_W.CLOUD);
  assert.equal(L.fit(look3, c3, 64), 3 | gap(2));
  assert.equal(L.fit(look3, [dayW(3, 105, 82, false, ICON_W.SUN), mixed[0], mixed[0]], 64), 3 | gap(2), '105|82: no icons');
});

test('Bold values: 3 days beside each high over its low with every icon at 17 px; 5 days, in Gothic 18, two digits on their line under every icon at 17 px, and past two digits each icon steps down', () => {
  const S = L.LOOK.STACKED, B = L.LOOK.BOLD, look5 = 5 | ICONS, tall3 = 3 | ICONS | S, tall5 = look5 | S | L.LOOK.BESIDE;
  const f3 = [dayW(3, 45, 37, true, ICON_W.CLOUD), dayW(3, 43, 30, true, ICON_W.SUN_CLOUD), dayW(3, 41, 33, true, ICON_W.SUN)];
  assert.equal(L.fit(3 | ICONS | B, f3, 64), tall3);
  assert.deepEqual(boxes(f3, tall3, 64), [17, 17, 17], '26 + 4 + 20 = 50 of 63');
  const c3 = [dayW(3, 9, -1, true, ICON_W.CLOUD), dayW(3, -12, -18, true, ICON_W.SLEET), dayW(3, 2, -3, true, ICON_W.SUN)];
  assert.equal(L.fit(3 | ICONS | B, c3, 66), tall3);
  assert.deepEqual(boxes(c3, tall3, 66), [17, 17, 17]);
  // 5 days print in Gothic 18 (THE FONT): bold °F, 36 px, 1 px either side of the '|' (38 of 39),
  // the cloud's day too, the weekdays kept. In Gothic 24 (44 px) the same days took the icon beside
  // each high over its low, the sun at 17 px, the sleet 15, the partly cloudy icons 13 and 15, and
  // with the cloud the band dropped its weekdays.
  const f5 = [dayW(5, 45, 37, true, ICON_W.SUN), dayW(5, 43, 30, true, ICON_W.SLEET), dayW(5, 41, 33, true, ICON_W.SUN_CLOUD),
    dayW(5, 44, 36, true, ICON_W.MOON_CLOUD), dayW(5, 40, 31, true, ICON_W.RAIN)];
  assert.equal(L.fit(look5 | B, f5, 40), look5 | gap(1));
  assert.deepEqual(boxes(f5, look5 | gap(1), 40), [17, 17, 17, 17, 17]);
  f5[4] = dayW(5, 40, 31, true, ICON_W.CLOUD);
  assert.equal(L.fit(look5 | B, f5, 40), look5 | gap(1), 'the cloud: its weekdays kept');
  // Bold °C: 12|-1 the widest (16 + 4 + 15 = 35 px), 2 px either side; in Gothic 24 (40 px) the band
  // took the icon beside each high over its low.
  const c5 = [dayW(5, 12, -1, true, ICON_W.SUN), dayW(5, 9, -1, true, ICON_W.CLOUD), dayW(5, 11, 4, true, ICON_W.SUN_CLOUD),
    dayW(5, 3, -2, true, ICON_W.SLEET), dayW(5, 7, 2, true, ICON_W.RAIN)];
  assert.equal(L.fit(look5 | B, c5, 40), look5 | gap(2));
  assert.deepEqual(boxes(c5, look5 | gap(2), 40), [17, 17, 17, 17, 17]);
  // 5 days regular: 31 px, 2 px either side, where Gothic 24's 39 px left no gap.
  const r5 = [dayW(5, 45, 37, false, ICON_W.CLOUD), dayW(5, 43, 30, false, ICON_W.SUN_CLOUD), dayW(5, 41, 33, false, ICON_W.SUN),
    dayW(5, 44, 36, false, ICON_W.SLEET), dayW(5, 40, 31, false, ICON_W.MOON_CLOUD)];
  assert.equal(L.fit(look5, r5, 40), look5 | gap(2));
  assert.deepEqual(boxes(r5, look5 | gap(2), 40), [17, 17, 17, 17, 17]);
  // Past two digits a day still steps its icon down beside its numbers (THE ICONS): bold °F at 105|82
  // (44 px) takes the icon beside each high over its low, each icon in the largest box it fits beside
  // the 24 px digit block: the moon at 17 (15 + 24 = 39), the sun, the sleet, the snow and the rain at 13.
  const h5 = [dayW(5, 105, 82, true, ICON_W.SUN), dayW(5, 104, 81, true, ICON_W.MOON), dayW(5, 103, 80, true, ICON_W.SLEET),
    dayW(5, 102, 79, true, ICON_W.SNOW), dayW(5, 101, 78, true, ICON_W.RAIN)];
  assert.equal(L.fit(look5 | B, h5, 40), tall5);
  assert.deepEqual(boxes(h5, tall5, 40), [13, 17, 13, 13, 13]);
});

test('the screen\'s Weekdays off (the owner, 11 Dec): the days graph of its days right over or right under the band drops its weekdays too; where the fit drops the band\'s, the graph keeps its own', () => {
  const J = L.JOIN, NO_WD = L.LOOK.NO_WD, S = L.LOOK.STACKED, B = L.LOOK.BOLD;
  // None in the band, none in the graph, over it or under it, at 5 days and at 3, in whatever look
  // the fit takes.
  assert.equal(L.ticksOnly(5 | ICONS | NO_WD, 5 | ICONS | NO_WD, J.OVER, 5), true);
  assert.equal(L.ticksOnly(5 | ICONS | NO_WD, 5 | ICONS | NO_WD, J.UNDER, 5), true);
  assert.equal(L.ticksOnly(5 | ICONS | NO_WD | B, 5 | ICONS | NO_WD | S | L.LOOK.BESIDE, J.OVER, 5), true);
  assert.equal(L.ticksOnly(5 | NO_WD, 5 | NO_WD | S, J.UNDER, 5), true);
  assert.equal(L.ticksOnly(3 | ICONS | NO_WD, 3 | ICONS | NO_WD, J.UNDER, 3), true);
  // Beside a graph of other days, or none it joins, the graph names its own days.
  assert.equal(L.ticksOnly(5 | ICONS | NO_WD, 5 | ICONS | NO_WD, J.OVER, 3), false);
  assert.equal(L.ticksOnly(5 | ICONS | NO_WD, 5 | ICONS | NO_WD, J.UNDER, 0), false);
  assert.equal(L.ticksOnly(5 | ICONS | NO_WD, 5 | ICONS | NO_WD, J.NONE, 5), false);
  // Measured, in a 5-day graph's columns: 5 days bold °F past two digits with a partly cloudy day
  // (Gothic 18 Bold: 105|82 is 44 px, and beside the icon its 17 px drawing and the 24 px block are
  // 41) drop the band's weekdays (each high over its low in their row), and the graph keeps its own,
  // so the days stay named; with the screen's Weekdays off the same days take each high over its low
  // without the icons, and the graph shows its ticks alone. (Two digits keep their weekdays in
  // Gothic 18.)
  const f5 = [dayW(5, 105, 82, true, ICON_W.SUN), dayW(5, 104, 81, true, ICON_W.SLEET),
    dayW(5, 103, 80, true, ICON_W.SUN_CLOUD), dayW(5, 102, 79, true, ICON_W.MOON_CLOUD), dayW(5, 101, 78, true, ICON_W.CLOUD)];
  const cw = L.colW(5, 200, 5);
  assert.equal(cw, 40);
  const dropped = L.fit(5 | ICONS | B, f5, cw);
  assert.equal(dropped, 5 | ICONS | NO_WD | S, 'the fit drops the band\'s weekdays');
  assert.equal(L.ticksOnly(5 | ICONS | B, dropped, J.OVER, 5), false, 'the graph keeps its own');
  assert.equal(L.ticksOnly(5 | ICONS | B, dropped, J.UNDER, 5), false);
  const off = L.fit(5 | ICONS | B | NO_WD, f5, cw);
  assert.equal(off, 5 | NO_WD | S);
  assert.equal(L.ticksOnly(5 | ICONS | B | NO_WD, off, J.OVER, 5), true, 'Weekdays off: the ticks alone');
  assert.equal(L.ticksOnly(5 | ICONS | B | NO_WD, off, J.UNDER, 5), true);
  // The graph's ticks alone leave its lines the room its weekdays took: beside a graph 40 rows
  // tall, the 17 px icons stay with the ticks, where the weekdays' foot would take the 15 px ones.
  assert.equal(L.plotLook(5 | ICONS | NO_WD, 39, L.ticksOnly(5 | ICONS | NO_WD, 5 | ICONS | NO_WD, J.OVER, 5)),
    5 | ICONS | NO_WD);
  assert.equal(L.plotLook(5 | ICONS | NO_WD, 39, false), 5 | ICONS | NO_WD | L.LOOK.SMALL);
});

// THE DIGITS (the owner, 11 Dec: "the digits should be aligned above each other when there is a -
// sign before.. currently it centres including the minus sign.. but that looks off"): the cases of
// test/c/daily_summary_test.c test_digits on the mirror.
test('a high over its low stands by its digits, a minus hanging to their left: a cold week, 5 days bold', () => {
  const tall5 = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  // The owner's 5 days bold °C fit their lines in Gothic 18 now; a colder week, whose -5|-12 (15 + 4
  // + 23 = 42 px) doesn't, takes the icon beside each high over its low for the band.
  const c5 = [dayW(5, -5, -12, true, ICON_W.SUN), dayW(5, 12, -1, true, ICON_W.RAIN), dayW(5, 9, -1, true, ICON_W.CLOUD),
    dayW(5, 3, -2, true, ICON_W.SLEET), dayW(5, 7, 2, true, ICON_W.SUN_CLOUD)];
  assert.equal(L.fit(5 | ICONS | L.LOOK.BOLD, c5, 40), tall5);
  assert.deepEqual(boxes(c5, tall5, 40), [15, 17, 15, 17, 17]);
  const at = (i) => L.x(c5[i], tall5, 40 * i, 40);
  // The sun at 15 px beside -5 over -12: the 12's digits on the block from 24, the 5 centred on them
  // from 28, each minus 7 px left of its digits.
  assert.deepEqual(at(0), { iconPx: 15, icon: 1, wd: 5, hi: 21, bar: -1, lo: 17 });
  assert.equal(at(0).hi + 7, at(0).lo + 7 + 4, 'the 5 centred on the 12');
  // 12 over -1 beside the rain at 17: the 1 of -1 from 67, where a 1 stands under 12 (63 to 79).
  assert.deepEqual([at(1).iconPx, at(1).icon, at(1).hi, at(1).lo], [17, 42, 63, 60]);
  assert.equal(at(1).lo + 7, at(1).hi + 4, 'the 1 where a 1 stands under 12');
  // 9 over -1 and 3 over -2: each digit straight under the other, the minus to its left.
  assert.deepEqual([at(2).iconPx, at(2).icon, at(2).hi, at(2).lo], [15, 81, 111, 104]);
  assert.deepEqual([at(3).iconPx, at(3).icon, at(3).hi, at(3).lo], [17, 123, 150, 143]);
  // Without a minus nothing moves.
  assert.deepEqual([at(4).iconPx, at(4).icon, at(4).hi, at(4).lo], [17, 165, 188, 188]);
  // The owner's days as Gothic 24 Bold measured them on 11 Dec, in the look they took then: the sun
  // beside 12 over -1 at 15 px, the 12's digits from 19 and the 1's 5 px on, its minus 1 px left of
  // the 12; 9 over -1 and 3 over -2 straight. The rule reads widths, whatever font measured them.
  const g24 = [dayW(3, 12, -1, true, ICON_W.SUN), dayW(3, 9, -1, true, ICON_W.CLOUD), dayW(3, 3, -2, true, ICON_W.SLEET)];
  const g0 = L.x(g24[0], tall5, 0, 40), g1 = L.x(g24[1], tall5, 40, 40), g3 = L.x(g24[2], tall5, 120, 40);
  assert.deepEqual(g0, { iconPx: 15, icon: 2, wd: 5, hi: 19, bar: -1, lo: 18 });
  assert.equal(g0.lo + 6, g0.hi + 5, 'the 1 where a 1 stands under 12');
  assert.deepEqual([g1.iconPx, g1.icon, g1.hi, g1.lo], [15, 41, 70, 64]);
  assert.deepEqual([g3.iconPx, g3.icon, g3.hi, g3.lo], [17, 122, 148, 142]);
});

test('in the column (the icon over them, or none) each number\'s digits centred, its minus to their left', () => {
  // Gothic 18 Bold, 5 days' font.
  const under5 = 5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED;
  [[12, -1, 12, 9], [-5, -12, 9, 5], [3, -2, 16, 9], [-12, -15, 5, 5], [9, 0, 16, 16], [105, 82, 8, 12]]
    .forEach(([hi, lo, xHi, xLo]) => {
      const x = L.x(dayW(5, hi, lo, true, ICON_W.CLOUD), under5, 0, 40);
      assert.deepEqual([x.hi, x.lo], [xHi, xLo], hi + ' over ' + lo);
    });
  // A minus that would reach within 1 px of the column's left edge, its day line, shifts its number
  // right just enough: a number 36 px wide, its minus 6 (Gothic 24 Bold's -128), in 40 px has its
  // digits centred at 5, its minus at -1. In Gothic 18 Bold, 5 days' font, -128 is 31 px and its
  // minus stands 1 px in, where it is centred by its digits: no number the wire carries shifts.
  const stacked = 5 | L.LOOK.NO_WD | L.LOOK.STACKED;
  const cold = L.x(dayW(3, -128, -1, true, ICON_W.RAIN), stacked, 40, 40);
  assert.deepEqual([cold.hi, cold.lo], [41, 40 + 15 - 6]);
  const cold18 = L.x(dayW(5, -128, -1, true, ICON_W.RAIN), stacked, 40, 40);
  assert.deepEqual([cold18.hi, cold18.lo], [40 + L.half(40 - 24) - 7, 40 + 16 - 7]);
  assert.equal(cold18.hi, 41);
  assert.equal(L.columnNumberX(36, 6, 40, 40), 41);
  assert.equal(L.columnNumberX(16, 6, 40, 40), 49);
  assert.equal(L.columnNumberX(20, 0, 40, 40), 50, 'no minus: centred whole, as before');
});

test('every case in every look a high stands over its low in: the digits centred on one another wherever the day fits', () => {
  const looks = [[5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE, 40], [3 | ICONS | L.LOOK.STACKED, 64],
    [3 | ICONS | L.LOOK.STACKED, 66], [5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED, 40], [5 | L.LOOK.NO_WD | L.LOOK.STACKED, 40],
    [3 | L.LOOK.NO_WD | L.LOOK.STACKED, 66]];
  let fitted = 0;
  [[3, -2], [12, -1], [-5, -12], [-12, -15], [9, 0], [105, 82]].forEach(([hi, lo]) => {
    [false, true].forEach((bold) => {
      looks.forEach(([look, cw]) => {
        const w = dayW(L.days(look), hi, lo, bold, ICON_W.RAIN), nh = w.hi - w.hiMinus, nl = w.lo - w.loMinus;
        if (L.need(w, look, cw) > cw - L.FIT_PAD) { return; }
        fitted++;
        const x = L.x(w, look, cw, cw), what = hi + ' over ' + lo + (bold ? ' bold' : '') + ', look ' + look;
        assert.ok(L.alignsAt(w, look, x.iconPx, cw), what + ': aligns');
        // Twice each number's digits' centre: the same, or a px apart where a regular digit fewer
        // leaves an odd px to split.
        const off = (2 * (x.hi + w.hiMinus) + nh) - (2 * (x.lo + w.loMinus) + nl);
        assert.ok(Math.abs(off) <= (nh === nl || bold ? 0 : 1), what + ': the digits\' centres ' + off + ' apart');
        const clear = L.side(look) ? x.icon + L.iconWAt(w, x.iconPx) + L.iconGap(look) : cw + L.FIT_PAD;
        assert.ok(x.hi >= clear && x.lo >= clear && x.hi + w.hi <= 2 * cw && x.lo + w.lo <= 2 * cw, what + ': in its room');
      });
    });
  });
  // Each look measured in its own font (THE FONT): all of them fit. In Gothic 24 at 5 days four
  // didn't, a bold -12 and a 105 beside the icon; in Gothic 18 the widest, a bold 105 (24 px), leaves
  // that day 1 px.
  assert.equal(fitted, 72);
});

test('the digits never cost a look: where no box leaves the room, the number shifts right just enough; a high|low on one line as it was', () => {
  const tall5 = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  // Beside an icon 23 px wide in every box, 12 over -1 in Gothic 18 Bold needs 39 px centred whole
  // and 42 aligned.
  const tight = dayW(5, 12, -1, true, [23, 23, 23]);
  assert.equal(L.blockW(tight), 16);
  assert.equal(L.hang(tight), 3, 'the -1\'s minus 3 px past the 12');
  assert.equal(L.alignedNeedAt(tight, tall5, 17), 42);
  assert.equal(L.alignsAt(tight, tall5, 17, 40), false);
  assert.equal(L.alignsAt(tight, tall5, 13, 40), false);
  assert.equal(L.dayIconPx(tight, tall5, 40), 17, 'the box it fits in');
  const xt = L.x(tight, tall5, 0, 40);
  assert.deepEqual([xt.icon, xt.hi, xt.lo], [1, 24, 24], 'the -1 shifted 3 px, its minus at the 12\'s left');
  // The fit counts a day by its numbers centred whole, never by their alignment: Gothic 24 Bold's 12
  // over -1 (40 px, past a 5-day line; the rule reads widths, whatever font measured them) beside an
  // icon 19 px wide in every box needs 39 centred whole and 40 aligned: the look kept.
  const wide = dayW(3, 12, -1, true, [19, 19, 19]);
  assert.deepEqual([L.blockW(wide), L.hang(wide), L.alignedNeedAt(wide, tall5, 17)], [20, 1, 40]);
  assert.equal(L.fit(5 | ICONS | L.LOOK.BOLD, [wide, wide], 40), tall5, 'the look kept');
  // 3 over -2: no hang past the block it shares (the -2's minus is its own): 15 px, as centred whole.
  const m = dayW(5, 3, -2, true, ICON_W.RAIN);
  assert.deepEqual([L.blockW(m), L.hang(m), L.alignedNeedAt(m, tall5, 17)], [8, 7, 18 + 15]);
  // A gap never costs the digits their alignment: beside the 17 px rain, Gothic 24 Bold's 12 over -1
  // aligned takes the band's 39 px with no gap, where centred whole it had room for 1.
  const rain = dayW(3, 12, -1, true, ICON_W.RAIN);
  assert.equal(L.fit(5 | ICONS | L.LOOK.BOLD, [rain], 40), tall5);
  assert.equal(L.withGap(tall5, [dayW(3, 12, 1, true, ICON_W.RAIN)], 40), tall5 | gap(1), 'without the minus, 1 px');
  // One line: -3|-8 at 5 days regular, centred whole: Gothic 18, 29 px from 6.
  const one = dayW(5, -3, -8, false, ICON_W.RAIN);
  assert.deepEqual(L.x(one, 5 | ICONS, 0, 40), { iconPx: 17, icon: 11, wd: 5, hi: 6, bar: 19, lo: 22 });
});
