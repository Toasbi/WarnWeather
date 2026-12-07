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

test('the heights ADR 0015 names, in Gothic 24: 55 px with icons and 35 without at 5 days, 38 under a days graph', () => {
  assert.equal(L.FONT_H, 24);
  assert.equal(L.CAP, 14);
  assert.equal(L.height(5 | ICONS), 2 + 14 + 3 + 17 + 3 + 14 + 2);
  assert.equal(L.height(5), 35);
  assert.equal(L.height(5 | ICONS | L.LOOK.NO_WD), 38);
  assert.equal(L.height(3 | ICONS), 35, '3 days: the icon beside the weekday over the high|low');
  assert.equal(L.height(5 | ICONS | L.LOOK.STACKED), 72, 'every high over its low: a row more');
  // view-cycle.js sizes the band for the fit check with its own copy.
  for (let look = 0; look < 128; look++) { assert.equal(vc.dailySummaryH(look), L.height(look), String(look)); }
});

test('the rows: 5 days the weekday, the icon and the high|low; 3 days the icon beside the text', () => {
  assert.deepEqual(L.rows(5 | ICONS), { wd: 2, icon: 19, hi: 39, lo: -1 });
  assert.deepEqual(L.rows(5), { wd: 2, icon: -1, hi: 19, lo: -1 });
  assert.deepEqual(L.rows(3 | ICONS), { wd: 2, icon: 9, hi: 19, lo: -1 });
  assert.deepEqual(L.rows(5 | ICONS | L.LOOK.NO_WD), { wd: -1, icon: 2, hi: 22, lo: -1 });
});

test('the columns: the days graph\'s day beside one of as many days, else W / days from the left', () => {
  assert.equal(L.colW(5, 200, 5), 40, '5 days at 5 px a step');
  assert.equal(L.colW(3, 200, 3), 64, '3 days at 8 px a step');
  assert.equal(L.colW(3, 200, 5), 66);
  assert.equal(L.colW(5, 200, 0), 40);
});

test('the fit: as set while every day fits, then the 15 px icons beside the text, then high over low in the weekday\'s row, never taller', () => {
  const look5 = 5 | ICONS, look3 = 3 | ICONS, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD;
  assert.equal(L.fit(look5, [day(), day()], 40), look5);
  // 45|37 in Gothic 24 (9 px digits, a 3 px '|') is 39 px: it fits a 5-day column of 40, a px more does not.
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 3, lo: 18 })], 40), look5);
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 4, lo: 18 })], 40), look5 | NO_WD | S,
    '5 days: each high over its low in the weekday\'s row');
  assert.equal(L.height(look5 | NO_WD | S), L.height(look5), 'as tall');
  // 3 days: icon 19 + 4 + 25 = 48 of 64 fits; a wider weekday takes the small icons first.
  assert.equal(L.fit(look3, [day()], 64), look3);
  assert.equal(L.fit(look3, [day({ wd: 41 })], 64), look3 | L.LOOK.SMALL);
  assert.equal(L.fit(look3, [day({ wd: 50 })], 64), look3 | NO_WD | S, 'then the weekday goes, the 17 px icon stays');
  // °F beside the widest drawing, 23 px at 17 and at 15: 23 + 4 + 39 = 66 past 65; 35 px as counted.
  const cloud = day({ wd: 27, hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23 });
  assert.equal(L.fit(look3, [cloud, cloud, cloud], 66), look3 | NO_WD | S);
  assert.equal(L.height(look3 | NO_WD | S), 35);
  // Under a 3-day graph (21 px, no weekdays) nothing taller: the icons go.
  assert.equal(L.fit(look3 | NO_WD, [day({ hi: 24, lo: 24, icon: 26, iconSmall: 23 })], 64), 3 | NO_WD);
  // The fit's own SMALL is dropped first; the counted STACKED (Bold values at 5 days) stays.
  assert.equal(L.fit(look5 | S | L.LOOK.SMALL, [day()], 40), look5 | S);
});

test('a day across its column: each part centred, the high|low one block, beside the icon at 3 days', () => {
  assert.deepEqual(L.x(day(), 5 | ICONS, 40, 40), { icon: 51, wd: 48, hi: 49, bar: 56, lo: 59 });
  assert.deepEqual(L.x(day(), 5 | ICONS | L.LOOK.STACKED, 0, 40), { icon: 11, wd: 8, hi: 17, bar: -1, lo: 14 });
  const side = L.x(day(), 3 | ICONS, 0, 64);
  assert.equal(side.icon, 8);
  assert.equal(side.wd, side.icon + 19 + L.ICON_GAP);
});

test('the setting: 4 bits a screen, its place and its 3 days, and Weather icons in bit 12', () => {
  const wire = 0x1A03;   // screen 0 at place 3, 5 days; screen 1 none; screen 2 at place 2, 3 days
  assert.deepEqual([0, 1, 2].map((i) => L.wirePlace(wire, i)), [3, 0, 2]);
  assert.deepEqual([0, 1, 2].map((i) => L.wireLook(wire, i)), [5 | ICONS, 5 | ICONS, 3 | ICONS]);
  assert.equal(L.wireLook(0x0A03, 2), 3, 'Weather icons off');
});

test('beside a forecast graph: no weekdays right under a days graph of its days, its ticks alone right over one', () => {
  const J = L.JOIN;
  assert.equal(L.baseLook(5 | ICONS, J.UNDER, 5), 5 | ICONS | L.LOOK.NO_WD);
  assert.equal(L.baseLook(5 | ICONS, J.UNDER, 3), 5 | ICONS, 'a graph of other days');
  assert.equal(L.baseLook(5 | ICONS, J.OVER, 5), 5 | ICONS);
  assert.equal(L.baseLook(0xFF, J.NONE, 0), 0x2F, 'the setting\'s bits and the counted high over low alone');
  assert.equal(L.ticksOnly(5 | ICONS, J.OVER, 5), true);
  assert.equal(L.ticksOnly(3 | ICONS, J.OVER, 5), false);
  assert.equal(L.ticksOnly(5 | ICONS, J.UNDER, 5), false);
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
