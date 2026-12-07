'use strict';
// Daily summary's look as the watch lays it out (src/pkjs/layout/domain/daily-summary-look.js, the
// mirror of src/c/appendix/daily_summary.h; scripts/check-daily-summary-lockstep.js holds the two
// together case for case): the cases ADR 0015 names, pinned here on the mirror's own.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../../src/pkjs/layout/domain/daily-summary-look.js');
const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');

const ICONS = L.LOOK.ICONS;
const day = (o) => Object.assign({ wd: 25, hi: 7, bar: 3, lo: 13, icon: 19, iconSmall: 16 }, o || {});

test('the heights ADR 0015 names, in Gothic 24: 55 px with icons and 35 without at 5 days, 38 and 35 at 3, the weekday\'s 17 rows off each', () => {
  assert.equal(L.FONT_H, 24);
  assert.equal(L.CAP, 14);
  assert.equal(L.height(5 | ICONS), 2 + 14 + 3 + 17 + 3 + 14 + 2);
  assert.equal(L.height(5), 35);
  assert.equal(L.height(3 | ICONS), 2 + 14 + 3 + 17 + 2, '3 days: the weekday over the icon beside the high|low');
  assert.equal(L.height(3), 35);
  assert.equal(L.height(5 | ICONS | L.LOOK.NO_WD), 38, 'Weekdays off');
  assert.equal(L.height(5 | L.LOOK.NO_WD), 18);
  assert.equal(L.height(3 | ICONS | L.LOOK.NO_WD), 21);
  assert.equal(L.height(3 | L.LOOK.NO_WD), 18);
  assert.equal(L.height(5 | ICONS | L.LOOK.STACKED), 72, 'every high over its low: a row more');
  // view-cycle.js sizes the band for the fit check with its own copy.
  for (let look = 0; look < 0x800; look++) { assert.equal(vc.dailySummaryH(look), L.height(look), String(look)); }
});

test('the icon beside its high over its low: 52 px with the weekday, 35 without, at 5 days as at 3', () => {
  const tall5 = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  assert.equal(L.tall(5 | ICONS), tall5);
  assert.equal(L.tall(3 | ICONS), 3 | ICONS | L.LOOK.STACKED, 'at 3 days the icon stands beside anyway');
  assert.equal(L.height(tall5), 2 + 14 + 3 + (14 + 3 + 14) + 2);
  assert.equal(L.height(tall5 | L.LOOK.NO_WD), 35);
  assert.equal(L.height(tall5 | L.LOOK.SMALL), 52, 'the icon centred on the two lines');
  assert.deepEqual(L.rows(tall5), { wd: 2, icon: 26, hi: 19, lo: 36 });
  assert.equal(L.height(5 | L.LOOK.BESIDE), 35, 'without the icons nothing stands beside');
});

test('Bold values counts the room for the icon beside its high over its low: 3 days 52 and 35 px (of 38 and 21), 5 days as they are', () => {
  const B = L.LOOK.BOLD, NO_WD = L.LOOK.NO_WD;
  assert.equal(L.height(3 | ICONS | B), 52);
  assert.equal(L.height(3 | ICONS | NO_WD | B), 35);
  assert.equal(L.height(5 | ICONS | B), 55);
  assert.equal(L.height(5 | ICONS | NO_WD | B), 38);
  assert.equal(L.height(3 | B), 35, 'without the icons nothing beside');
  assert.equal(L.lookH(3 | ICONS | B), 38, 'what a look draws counts no Bold');
});

test('the rows: the weekday on top; 5 days the icon over the high|low, 3 days the high|low beside the icon', () => {
  assert.deepEqual(L.rows(5 | ICONS), { wd: 2, icon: 19, hi: 39, lo: -1 });
  assert.deepEqual(L.rows(5), { wd: 2, icon: -1, hi: 19, lo: -1 });
  assert.deepEqual(L.rows(3 | ICONS), { wd: 2, icon: 19, hi: 21, lo: -1 }, 'the high|low on the icon\'s middle row');
  assert.deepEqual(L.rows(3 | ICONS | L.LOOK.NO_WD), { wd: -1, icon: 2, hi: 4, lo: -1 });
  assert.deepEqual(L.rows(5 | ICONS | L.LOOK.NO_WD), { wd: -1, icon: 2, hi: 22, lo: -1 });
});

test('the columns: the days graph\'s day beside one of as many days, else W / days from the left', () => {
  assert.equal(L.colW(5, 200, 5), 40, '5 days at 5 px a step');
  assert.equal(L.colW(3, 200, 3), 64, '3 days at 8 px a step');
  assert.equal(L.colW(3, 200, 5), 66);
  assert.equal(L.colW(5, 200, 0), 40);
});

const gap = (g) => g << L.GAP_SHIFT;

test('the fit: as set while every day fits, then the 15 px icons, the icon beside its high over its low, without the icons, then high over low in the weekday\'s row, never taller', () => {
  const look5 = 5 | ICONS, look3 = 3 | ICONS, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD;
  const tall5 = look5 | S | L.LOOK.BESIDE;
  assert.equal(L.fit(look5, [day(), day()], 40), look5 | gap(2), '7|13 is 23 px: 2 px either side of the \'|\'');
  // 45|37 in Gothic 24 (9 px digits, a 3 px '|') is 39 px: it fits a 5-day column of 40, a px more does not.
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 3, lo: 18 })], 40), look5, 'no px to spare: no gap');
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 4, lo: 18 })], 40), tall5 | gap(2),
    '5 days: the icon beside its high over its low, 19 + 2 + 18 = 39, the weekday kept');
  assert.equal(L.height(tall5), 52, '3 px under the 55 the screen counts');
  assert.equal(L.fit(look5, [day({ hi: 24, bar: 3, lo: 24, icon: 17, iconSmall: 15 })], 40), tall5 | L.LOOK.SMALL,
    '-12|-18: the 15 px icon beside 24 px');
  assert.equal(L.fit(look5, [day({ hi: 30, bar: 4, lo: 30 })], 40), look5 | NO_WD | S,
    'wider still: each high over its low in the weekday\'s row (without the icons the row is no narrower)');
  assert.equal(L.height(look5 | NO_WD | S), L.height(look5), 'as tall');
  // 3 days: icon 19 + 4 + the high|low 23 = 46 of 64 fits; the weekday stands on its own row.
  assert.equal(L.fit(look3, [day()], 64), look3 | gap(2));
  assert.equal(L.fit(look3, [day({ wd: 50 })], 64), look3 | gap(2), 'a wide weekday takes nothing from the row');
  assert.equal(L.fit(look3, [day({ hi: 20, lo: 20 })], 64), look3 | L.LOOK.SMALL, '19 + 4 + 43 past 63: the 15 px icon');
  assert.equal(L.fit(look3, [day({ hi: 22, lo: 22 })], 64), 3 | gap(2),
    'then the icons go, the weekdays stay: the icon beside its high over its low is taller than 38');
  assert.equal(L.fit(look3, [day({ hi: 30, bar: 5, lo: 30 })], 64), look3 | NO_WD | S,
    'numbers too wide even alone: the weekday goes, each high over its low beside the icon');
  // °F beside the widest drawing, 23 px at 17 and at 15: 23 + 4 + 39 = 66 past 65; 35 px of the 38.
  const cloud = day({ wd: 27, hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23 });
  assert.equal(L.fit(look3, [cloud, cloud, cloud], 66), 3 | gap(2));
  assert.equal(L.height(3), 35);
  // Weekdays off at 3 days (21 px) nothing taller: the icons go.
  assert.equal(L.fit(look3 | NO_WD, [day({ hi: 24, lo: 24, icon: 26, iconSmall: 23 })], 64), 3 | NO_WD | gap(2));
  // The fit's own SMALL and gap are dropped first.
  assert.equal(L.fit(look5 | L.LOOK.SMALL | gap(1), [day()], 40), look5 | gap(2));
});

test('Bold values: the fit keeps no Bold, and the icon beside its high over its low comes before any look without the icons', () => {
  const B = L.LOOK.BOLD, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD, tall5 = 5 | ICONS | S | L.LOOK.BESIDE;
  // Gothic 24 Bold: 10 px digits, a 4 px '|'. 45|37 is 44 px, past a 5-day column's 39.
  const sun = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 19, iconSmall: 16 });
  assert.equal(L.fit(5 | ICONS | B, [sun, sun, sun, sun, sun], 40), tall5, '19 + 20 = 39: no gap');
  const rain = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 18, iconSmall: 16 });
  assert.equal(L.fit(5 | ICONS | B, [rain, rain, rain], 40), tall5 | gap(1), '18 + 1 + 20');
  const sleet = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 20, iconSmall: 18 });
  assert.equal(L.fit(5 | ICONS | B, [rain, sleet, rain], 40), tall5 | L.LOOK.SMALL | gap(1),
    'a 20 px icon: every icon at 15 px');
  const cloud = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 26, iconSmall: 23 });
  assert.equal(L.fit(5 | ICONS | B, [rain, cloud, rain], 40), 5 | ICONS | NO_WD | S,
    'the 26 px cloud: each high over its low under its icon, the weekdays dropped');
  const one = day({ wd: 30, hi: 10, bar: 4, lo: 16, icon: 26, iconSmall: 23 });
  assert.equal(L.fit(5 | ICONS | B, [one, one], 40), 5 | ICONS | gap(2), 'one digit: the icon over the bold 5|-5');
  // 3 days: the partly cloudy icon (23 px) beside a bold 43|30 is 71 px: the icon beside its high
  // over its low, 52 px of the 52 Bold values counts; regular, the icons would go.
  const pc = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 23, iconSmall: 23 });
  assert.equal(L.fit(3 | ICONS | B, [pc, pc, pc], 66), 3 | ICONS | S);
  assert.equal(L.fit(3 | ICONS, [pc, pc, pc], 66), 3 | gap(2));
  assert.equal(L.fit(3 | ICONS | NO_WD | B, [pc], 66), 3 | ICONS | NO_WD | S, 'Weekdays off: 35 of 35');
});

test('the gap: 2 px either side of the \'|\', else 1, else 0, the most every day of the band keeps its look with', () => {
  const look5 = 5 | ICONS;
  assert.equal(L.fit(look5, [day({ hi: 18, lo: 15 }), day()], 40), look5 | gap(1), '36 + 2 of 39');
  assert.equal(L.fit(look5, [day({ hi: 18, lo: 18 }), day()], 40), look5, 'one full day: none for the band');
  // A gap never costs a look: the 15 px icon with none (15 + 4 + 43 = 62 of 63), not 2 px without the icons.
  assert.equal(L.fit(3 | ICONS, [day({ hi: 20, lo: 20, icon: 17, iconSmall: 15 })], 64), 3 | ICONS | L.LOOK.SMALL);
  assert.equal(L.need(day(), 5 | ICONS | gap(2)), 7 + 3 + 13 + 4);
  assert.equal(L.need(day(), 3 | ICONS | gap(2)), 19 + 4 + 23 + 4, '3 days: the icon 4 px from the numbers');
  assert.equal(L.need(day(), 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE | gap(2)), 19 + 2 + 13,
    '5 days, the icon beside: the gap between it and the numbers');
  assert.equal(L.withGap(3 | ICONS | L.LOOK.STACKED, [day()], 64), 3 | ICONS | L.LOOK.STACKED,
    'no \'|\', the icon 4 px away: no gap');
  assert.equal(L.withGap(5 | L.LOOK.STACKED, [day()], 40), 5 | L.LOOK.STACKED);
  assert.equal(L.gap(gap(3)), 3);
});

test('a day across its column: each part centred, the high|low one block, beside the icon at 3 days under the weekday', () => {
  assert.deepEqual(L.x(day(), 5 | ICONS, 40, 40), { icon: 51, wd: 48, hi: 49, bar: 56, lo: 59 });
  assert.deepEqual(L.x(day(), 5 | ICONS | L.LOOK.STACKED, 0, 40), { icon: 11, wd: 8, hi: 17, bar: -1, lo: 14 });
  // The icon and the high|low centred as one (64 - 19 - 4 - 23 = 18, 9 on the left); the weekday
  // centred in the column over them.
  assert.deepEqual(L.x(day(), 3 | ICONS, 0, 64), { icon: 9, wd: 20, hi: 32, bar: 39, lo: 42 });
  // The gap either side of the '|': 7 + 2 + 3 + 2 + 13 = 27 centred.
  assert.deepEqual(L.x(day(), 5 | ICONS | gap(2), 40, 40), { icon: 51, wd: 48, hi: 47, bar: 56, lo: 61 });
  // 5 days, the icon beside its high over its low: 19 + 1 + 13 = 33 centred as one, each number
  // centred on the wider.
  assert.deepEqual(L.x(day(), 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE | gap(1), 0, 40),
    { icon: 4, wd: 8, hi: 27, bar: -1, lo: 24 });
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
  assert.equal(L.ticksOnly(5 | ICONS, J.OVER, 5), true);
  assert.equal(L.ticksOnly(5 | ICONS, J.UNDER, 5), true, 'under the graph too: the weekdays never show twice');
  assert.equal(L.ticksOnly(3 | ICONS, J.UNDER, 3), true);
  assert.equal(L.ticksOnly(3 | ICONS, J.OVER, 5), false, 'a graph of other days');
  assert.equal(L.ticksOnly(5 | ICONS, J.NONE, 5), false);
  assert.equal(L.ticksOnly(5 | ICONS | L.LOOK.NO_WD, J.OVER, 5), false, 'no weekdays: the graph keeps its own');
  assert.equal(L.ticksOnly(5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED, J.UNDER, 5), false);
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
