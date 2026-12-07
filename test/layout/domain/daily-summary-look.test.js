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
  for (let look = 0; look < 128; look++) { assert.equal(vc.dailySummaryH(look), L.height(look), String(look)); }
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

test('the fit: as set while every day fits, then the 15 px icons, then without the icons, then high over low in the weekday\'s row, never taller', () => {
  const look5 = 5 | ICONS, look3 = 3 | ICONS, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD;
  assert.equal(L.fit(look5, [day(), day()], 40), look5);
  // 45|37 in Gothic 24 (9 px digits, a 3 px '|') is 39 px: it fits a 5-day column of 40, a px more does not.
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 3, lo: 18 })], 40), look5);
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 4, lo: 18 })], 40), look5 | NO_WD | S,
    '5 days: each high over its low in the weekday\'s row (without the icons the row is no narrower)');
  assert.equal(L.height(look5 | NO_WD | S), L.height(look5), 'as tall');
  // 3 days: icon 19 + 4 + the high|low 23 = 46 of 64 fits; the weekday stands on its own row.
  assert.equal(L.fit(look3, [day()], 64), look3);
  assert.equal(L.fit(look3, [day({ wd: 50 })], 64), look3, 'a wide weekday takes nothing from the row');
  assert.equal(L.fit(look3, [day({ hi: 20, lo: 20 })], 64), look3 | L.LOOK.SMALL, '19 + 4 + 43 past 63: the 15 px icon');
  assert.equal(L.fit(look3, [day({ hi: 22, lo: 22 })], 64), 3, 'then the icons go, the weekdays stay');
  assert.equal(L.fit(look3, [day({ hi: 30, bar: 5, lo: 30 })], 64), look3 | NO_WD | S,
    'numbers too wide even alone: the weekday goes, each high over its low beside the icon');
  // °F beside the widest drawing, 23 px at 17 and at 15: 23 + 4 + 39 = 66 past 65; 35 px of the 38.
  const cloud = day({ wd: 27, hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23 });
  assert.equal(L.fit(look3, [cloud, cloud, cloud], 66), 3);
  assert.equal(L.height(3), 35);
  // Weekdays off at 3 days (21 px) nothing taller: the icons go.
  assert.equal(L.fit(look3 | NO_WD, [day({ hi: 24, lo: 24, icon: 26, iconSmall: 23 })], 64), 3 | NO_WD);
  // The fit's own SMALL is dropped first.
  assert.equal(L.fit(look5 | L.LOOK.SMALL, [day()], 40), look5);
});

test('a day across its column: each part centred, the high|low one block, beside the icon at 3 days under the weekday', () => {
  assert.deepEqual(L.x(day(), 5 | ICONS, 40, 40), { icon: 51, wd: 48, hi: 49, bar: 56, lo: 59 });
  assert.deepEqual(L.x(day(), 5 | ICONS | L.LOOK.STACKED, 0, 40), { icon: 11, wd: 8, hi: 17, bar: -1, lo: 14 });
  // The icon and the high|low centred as one (64 - 19 - 4 - 23 = 18, 9 on the left); the weekday
  // centred in the column over them.
  assert.deepEqual(L.x(day(), 3 | ICONS, 0, 64), { icon: 9, wd: 20, hi: 32, bar: 39, lo: 42 });
});

test('the setting: 4 bits a screen, its place and its 3 days, and each screen\'s Weather icons off and Weekdays off', () => {
  const wire = 0x40A03;   // screen 0 at place 3, 5 days; screen 1 none; screen 2 at place 2, 3 days, Weekdays off
  assert.deepEqual([0, 1, 2].map((i) => L.wirePlace(wire, i)), [3, 0, 2]);
  assert.deepEqual([0, 1, 2].map((i) => L.wireLook(wire, i)), [5 | ICONS, 5 | ICONS, 3 | ICONS | L.LOOK.NO_WD]);
  assert.equal(L.wireLook(wire | L.WIRE.ICONS_OFF, 0), 5, 'screen 0\'s Weather icons off');
  assert.equal(L.wireLook(wire | L.WIRE.ICONS_OFF, 2), 3 | ICONS | L.LOOK.NO_WD, 'screen 2\'s on');
  assert.equal(L.wireLook(wire | (L.WIRE.ICONS_OFF << 2), 2), 3 | L.LOOK.NO_WD);
  assert.equal(L.wireLook(0x0A03, 0), 5 | ICONS, 'the first builds\' bit 12 is read by nothing');
  assert.equal(L.WIRE.MASK, 0x7EFFF);
});

test('Bold values: the high and low bold at 3 days only', () => {
  assert.equal(L.bold(3 | ICONS, true), true);
  assert.equal(L.bold(5 | ICONS, true), false, 'a bold pair (44 px) doesn\'t fit a 40 px column');
  assert.equal(L.bold(3 | ICONS, false), false);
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
