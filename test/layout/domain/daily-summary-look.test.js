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
  assert.equal(L.height(5 | ICONS | L.LOOK.STACKED), 55,
    'every high over its low: beside the icon, counted as Bold values counts it (the owner, 19 Dec)');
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

test('the fit: as set while every day fits, a day\'s icon a box smaller where it must, then the icon beside its high over its low, without the icons, then high over low in the weekday\'s row last, never taller', () => {
  const look5 = 5 | ICONS, look3 = 3 | ICONS, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD;
  const tall5 = look5 | S | L.LOOK.BESIDE;
  assert.equal(L.fit(look5, [day(), day()], 40), look5 | gap(2), '7|13 is 23 px: 2 px either side of the \'|\'');
  // 45|37 in Gothic 24 (9 px digits, a 3 px '|') is 39 px: it fits a 5-day column of 40, a px more does not.
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 3, lo: 18 })], 40), look5, 'no px to spare: no gap');
  assert.equal(L.fit(look5, [day({ hi: 18, bar: 4, lo: 18 })], 40), tall5 | gap(2),
    '5 days: the icon beside its high over its low, 19 + 2 + 18 = 39, the weekday kept');
  assert.equal(L.height(tall5), 52, '3 px under the 55 the screen counts');
  const cold = day({ hi: 24, bar: 3, lo: 24, icon: 17, iconSmall: 15, iconSmallest: 13 });
  assert.equal(L.fit(look5, [day(), cold], 40), tall5, '-12|-18: the icon beside its high over its low');
  assert.deepEqual([day(), cold].map((d) => L.dayIconPx(d, tall5, 40)), [17, 15], 'that day\'s 15 px icon beside 24 px');
  // The icons go before the weekdays (the owner, 12 Dec): without them each high over its low
  // under its weekday, 52 px, comes before each high over its low in the weekday's row.
  assert.equal(L.fit(look5, [day({ hi: 30, bar: 4, lo: 30 })], 40), 5 | S,
    'wider still: the icons go, the weekdays stay, each high over its low');
  assert.equal(L.height(5 | S), 52, 'no taller than the 55 the screen counts');
  assert.equal(L.fit(look5, [day({ hi: 40, bar: 4, lo: 40 })], 40), look5 | NO_WD | S,
    'a number past its column even alone: none fits, the last look the weekdays dropped');
  assert.equal(L.lookH(look5 | NO_WD | S), L.height(look5), 'as tall');
  assert.equal(L.fit(look5 | NO_WD, [day({ hi: 30, bar: 4, lo: 30 })], 40), 5 | NO_WD | S,
    'Weekdays off: none to keep, each high over its low without the icons (with them 55 of 38)');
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
  // °F beside a drawing 23 px wide at 17 and at 15 (the partly cloudy one's until 12 Dec): 23 + 4 +
  // 39 = 66 past 65; its 13 px drawing (17 px) fits, 2 px either side of the '|'.
  const pc = day({ wd: 27, hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23, iconSmallest: 17 });
  assert.equal(L.fit(look3, [pc, pc, pc], 66), look3 | gap(2));
  assert.equal(L.dayIconPx(pc, look3 | gap(2), 66), 13);
  // Weekdays off at 3 days (21 px) nothing taller: where even the 13 px icon doesn't fit, the icons go.
  assert.equal(L.fit(look3 | NO_WD, [day({ hi: 24, lo: 24, icon: 26, iconSmall: 23, iconSmallest: 20 })], 64), 3 | NO_WD | gap(2));
  // The fit's own SMALL and gap are dropped first.
  assert.equal(L.fit(look5 | L.LOOK.SMALL | gap(1), [day()], 40), look5 | gap(2));
});

test('Bold values: the fit keeps no Bold, the icon beside its high over its low comes before any look without the icons, and 3 and 5 days take it every day', () => {
  const B = L.LOOK.BOLD, S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD, tall5 = 5 | ICONS | S | L.LOOK.BESIDE;
  // Gothic 24 Bold: 10 px digits, a 4 px '|'. 45|37 is 44 px, past a 5-day column's 39.
  const sun = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 19, iconSmall: 16, iconSmallest: 15 });
  assert.equal(L.fit(5 | ICONS | B, [sun, sun, sun, sun, sun], 40), tall5, '19 + 20 = 39: no gap');
  const rain = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 18, iconSmall: 16, iconSmallest: 14 });
  assert.equal(L.fit(5 | ICONS | B, [rain, rain, rain], 40), tall5 | gap(1), '18 + 1 + 20');
  const sleet = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 20, iconSmall: 18, iconSmallest: 15 });
  assert.equal(L.fit(5 | ICONS | B, [rain, sleet, rain], 40), tall5 | gap(1), 'a 20 px icon: its own 15 px drawing');
  assert.deepEqual([rain, sleet, rain].map((d) => L.dayIconPx(d, tall5 | gap(1), 40)), [17, 15, 17], 'that day alone');
  const cloud = day({ wd: 30, hi: 20, bar: 4, lo: 20, icon: 26, iconSmall: 23, iconSmallest: 20 });
  assert.equal(L.fit(5 | ICONS | B, [rain, cloud, rain], 40), 5 | S,
    'a 26 px icon even at 13 px (20 + 20 = 40 of 39): the icons go, each high over its low under its weekday');
  assert.equal(L.fit(5 | ICONS | B | NO_WD, [rain, cloud, rain], 40), 5 | NO_WD | S, 'Weekdays off: as without them');
  const one = day({ wd: 30, hi: 10, bar: 4, lo: 16, icon: 26, iconSmall: 23, iconSmallest: 20 });
  // One digit would fit under the icon on one line (5|-5, 30 px): beside it still, every day as tall
  // (the owner, 12 Dec: "lock stack on with bold at 5 days too").
  assert.equal(L.fit(5 | ICONS | B, [one, one], 40), tall5, 'one digit: still the icon beside each high over its low');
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
  assert.equal(L.first(5 | ICONS | B), tall5, '5 days bold too');
  assert.equal(L.first(5 | ICONS), 5 | ICONS, '5 days regular start on their own look');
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
  // A day's icon in the box it takes, as wide as its drawing there: 45|37 beside the 13 px drawing
  // (17 px) of an icon 23 px wide at 17 and 15 (the partly cloudy one until 12 Dec) in a 3-day
  // graph's 64 px, 64 - 17 - 4 - 39 = 4 left over.
  const pc = day({ hi: 18, bar: 3, lo: 18, icon: 23, iconSmall: 23, iconSmallest: 17 });
  assert.deepEqual(L.x(pc, 3 | ICONS, 64, 64), { iconPx: 13, icon: 66, wd: 84, hi: 87, bar: 105, lo: 108 });
  assert.equal(L.x(pc, 3, 0, 64).iconPx, 0, 'no icons');
});

test('the setting: 4 bits a screen, its place and its 3 days, and each screen\'s Weather icons off, Weekdays off, Bold values on and Stack high and low on', () => {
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
  // Stack high and low: bit 22 + i, every high over its low.
  assert.equal(L.wireLook(wire | L.WIRE.STACKED, 0), 5 | ICONS | L.LOOK.STACKED, 'screen 0\'s Stack high and low on');
  assert.equal(L.wireLook(wire | L.WIRE.STACKED, 2), 3 | ICONS | L.LOOK.NO_WD, 'screen 2\'s off');
  assert.equal(L.wireLook(wire | (L.WIRE.STACKED << 2), 2), 3 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED);
  assert.equal(L.wireLook(L.WIRE.STACKED << 1, 1), 5 | ICONS | L.LOOK.STACKED, 'screen 1\'s');
  assert.equal(L.WIRE.STACKED, L.WIRE.BOLD << 3, 'right after the Bold values\' bits');
  assert.equal(L.WIRE.MASK, 0x1FFEFFF);
  assert.equal(L.WIRE.MASK, 0xFFF | 7 * L.WIRE.ICONS_OFF | 7 * L.WIRE.WD_OFF | 7 * L.WIRE.BOLD | 7 * L.WIRE.STACKED,
    'the screens\' 4 bits each and their four 3-bit fields, nothing else');
  assert.equal(L.LOOK.SET & L.LOOK.STACKED, L.LOOK.STACKED, 'the setting sets it');
});

test('Stack high and low: each high over its low beside the icon, at 5 days as at 3, kept by every look the fit takes', () => {
  const S = L.LOOK.STACKED, NO_WD = L.LOOK.NO_WD;
  // The heights a screen counts (daily_summary_h): with the icons what Bold values counts, 55 px at
  // 5 days with the weekdays and 38 without (the icon beside each high over its low, 52 and 35, the
  // owner, 19 Dec: the icon went over the high with Bold values off; and room for the icon over
  // them without the weekdays, the fit's last look); 52 and 35 at 3 days, and without the icons.
  assert.deepEqual([5 | ICONS | S, 5 | ICONS | S | NO_WD, 5 | S, 5 | S | NO_WD].map(L.height), [55, 38, 52, 35]);
  for (const look of [5 | ICONS, 5 | ICONS | NO_WD, 3 | ICONS, 3 | ICONS | NO_WD, 5 | ICONS | L.LOOK.SMALL]) {
    assert.equal(L.height(look | S), L.height(look | L.LOOK.BOLD), 'as Bold values: ' + look);
  }
  assert.deepEqual([3 | ICONS | S, 3 | ICONS | S | NO_WD, 3 | S, 3 | S | NO_WD].map(L.height), [52, 35, 52, 35]);
  // With Bold values and the icons it has no say: the icon beside each high over its low, in the 55 px
  // Bold values counts (the owner, 12 Dec); without the icons it stacks them as without Bold.
  assert.equal(L.height(5 | ICONS | S | L.LOOK.BOLD), 55, 'with Bold values and the icons, no say');
  assert.equal(L.height(5 | S | L.LOOK.BOLD), 52, 'bold without the icons: its own');
  // 5 days: the weekday, under it the icon beside the high over the low, Bold values or not.
  const warm = day({ hi: 18, bar: 3, lo: 18, icon: 17, iconSmall: 15, iconSmallest: 13 });   // 45|37
  const days = [warm, warm, warm, warm, warm];
  const beside5 = 5 | ICONS | S | L.LOOK.BESIDE | gap(2);
  assert.equal(L.fit(5 | ICONS | S | L.LOOK.BOLD, days, 40), beside5, 'bold: beside the icon');
  assert.equal(L.fit(5 | ICONS | S, days, 40), beside5, 'regular: beside the icon too');
  assert.deepEqual(L.rows(beside5), { wd: 2, icon: 26, hi: 19, lo: 36 });
  const x = L.x(warm, beside5, 40, 40);
  assert.deepEqual([x.icon, x.iconPx, x.hi, x.bar, x.lo], [42, 17, 61, -1, 61]);
  // 3 days: the icon beside its high over its low, no gap.
  assert.equal(L.fit(3 | ICONS | S, [warm, warm, warm], 66), 3 | ICONS | S);
  // A day too wide beside even its 13 px icon (20 + 4 + 42 = 66 of 65): the icons go, every high
  // still over its low, where the one line (54 px) would fit.
  const wide = day({ hi: 42, bar: 3, lo: 9, icon: 26, iconSmall: 23, iconSmallest: 20 });
  assert.equal(L.fit(3 | ICONS | S, [warm, wide, warm], 66), 3 | S);
  assert.equal(L.fit(3 | ICONS, [warm, wide, warm], 66) & S, 0, 'off: one line');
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
// fit"): the rule over icons' widths and the watch's fonts, the cases of test/c/daily_summary_test.c
// test_icons, and the drawings' own widths.
const PixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');
// Every weather drawing's width in the 17, 15 and 13 px boxes since 23 Dec (ADR 0015's list).
const DRAWN_W = { SUN: [17, 15, 13], MOON: [16, 15, 12], SUN_CLOUD: [18, 16, 14], MOON_CLOUD: [18, 16, 14],
  CLOUD: [18, 16, 14], FOG: [17, 15, 13], HAZE: [17, 15, 13], DRIZZLE: [17, 15, 13], RAIN: [17, 15, 13],
  SLEET: [17, 15, 13], SNOW: [17, 15, 13], HAIL: [17, 15, 13], THUNDER: [17, 15, 13], WIND: [15, 13, 11] };
// The icons of the cases: as wide as these drawings were from 12 to 23 Dec, wider than any is now, so
// two digits still take a day a box down in them, as three do beside today's drawings.
const ICON_W = { CLOUD: [19, 18, 16], SUN_CLOUD: [23, 19, 17], MOON_CLOUD: [23, 17, 16], SUN: [19, 16, 15],
  SLEET: [20, 18, 15], RAIN: [18, 16, 14] };
/** @param {number} v @param {boolean} bold @returns {number} Gothic 24's digits 9 px, '-' 6; bold 10, 6. */
const numW = (v, bold) => (v < 0 ? 6 : 0) + String(Math.abs(v)).length * (bold ? 10 : 9);
/**
 * A day as the watch measures it: a 30 px weekday, its high and low, the '|', its icon's boxes, and
 * the 6 px minus before a negative high or low (THE DIGITS).
 * @param {number} hi @param {number} lo @param {boolean} bold @param {number[]} icon
 * @returns {Object}
 */
const dayW = (hi, lo, bold, icon) => ({ wd: 30, hi: numW(hi, bold), bar: bold ? 4 : 3, lo: numW(lo, bold),
  icon: icon[0], iconSmall: icon[1], iconSmallest: icon[2], hiMinus: hi < 0 ? 6 : 0, loMinus: lo < 0 ? 6 : 0 });
const boxes = (ws, look, cw) => ws.map((w) => L.dayIconPx(w, look, cw));

test('the icons\' widths and the numbers\' are the watch\'s: each drawing in the 17, 15 and 13 px boxes, Gothic 24 and its bold', () => {
  const COND = 'STATUS_ICON_COND_';
  assert.deepEqual(Object.keys(PixelIcon.pixels.ids).filter((id) => id.indexOf(COND) === 0).map((id) => id.slice(COND.length)).sort(),
    Object.keys(DRAWN_W).sort(), 'every weather icon');
  Object.keys(DRAWN_W).forEach((name) => {
    assert.deepEqual([L.ICON_PX, L.ICON_SMALL_PX, L.ICON_SMALLEST_PX].map((box) =>
      PixelIcon.forBox(PixelIcon.pixels.ids[COND + name], 'emery', box).w),
    DRAWN_W[name], name + ': ADR 0015 and this table follow the drawings; change them together');
  });
  [5, 45, -1, -12, 105].forEach((v) => {
    assert.equal(numW(v, false), WT.width(L.FONT_H, false, String(v)), String(v));
    assert.equal(numW(v, true), WT.width(L.FONT_H, true, String(v)), String(v) + ' bold');
  });
  // The minus the watch measures apart (THE DIGITS): 6 px in both, a number's width its minus's and
  // its digits'.
  [false, true].forEach((bold) => {
    assert.equal(WT.width(L.FONT_H, bold, '-'), 6);
    [-1, -12, -105].forEach((v) => {
      assert.equal(WT.width(L.FONT_H, bold, String(v)), 6 + WT.width(L.FONT_H, bold, String(-v)), String(v));
    });
  });
  assert.equal(WT.width(L.FONT_H, false, '|'), 3);
  assert.equal(WT.width(L.FONT_H, true, '|'), 4);
});

test('each weather icon keeps its 17 px drawing at 5 days bold beside every high over low from -9 to 99', () => {
  const look = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  Object.keys(DRAWN_W).forEach((name) => {
    for (let hi = -9; hi <= 99; hi++) {
      for (let lo = -9; lo <= hi; lo++) {
        const w = dayW(hi, lo, true, DRAWN_W[name]), fit = L.fit(5 | ICONS | L.LOOK.BOLD, [w, w, w, w, w], 40);
        assert.equal(fit & ~L.LOOK.GAP, look, name + ' beside ' + hi + ' over ' + lo + ': its icon and its weekday kept');
        assert.equal(L.dayIconPx(w, fit, 40), 17, name + ' beside ' + hi + ' over ' + lo);
        assert.ok(L.alignsAt(w, fit, 17, 40), name + ' beside ' + hi + ' over ' + lo + ': the digits one over the other');
      }
    }
  });
});

test('a day whose icon doesn\'t fit beside its numbers takes it a box smaller, 15 then 13, that day alone; the band keeps its look and its height', () => {
  const look3 = 3 | ICONS;
  // 3 days °F regular (45|37, 39 px): in a 3-day graph's 64 px and in their own 66, a row of the table each.
  [['CLOUD', 17, 0, 17, 1], ['SUN_CLOUD', 15, 0, 15, 1], ['MOON_CLOUD', 15, 1, 15, 2], ['SUN', 17, 0, 17, 1],
    ['SLEET', 17, 0, 17, 1]].forEach(([name, px64, gap64, px66, gap66]) => {
    const w = dayW(45, 37, false, ICON_W[name]);
    assert.equal(L.fit(look3, [w, w, w], 64), look3 | gap(gap64), name + ' in 64 px');
    assert.equal(L.dayIconPx(w, look3 | gap(gap64), 64), px64, name + ' in 64 px');
    assert.equal(L.fit(look3, [w, w, w], 66), look3 | gap(gap66), name + ' in 66 px');
    assert.equal(L.dayIconPx(w, look3 | gap(gap66), 66), px66, name + ' in 66 px');
  });
  // A mixed band: the sun and the cloud at 17 beside the partly cloudy icon at 15, the gap they all keep.
  const mixed = [dayW(45, 37, false, ICON_W.SUN), dayW(43, 30, false, ICON_W.CLOUD), dayW(41, 33, false, ICON_W.SUN_CLOUD)];
  assert.equal(L.fit(look3, mixed, 64), look3);
  assert.deepEqual(boxes(mixed, look3, 64), [17, 17, 15]);
  assert.equal(L.fit(look3, mixed, 66), look3 | gap(1));
  assert.deepEqual(boxes(mixed, look3 | gap(1), 66), [17, 17, 15]);
  assert.equal(L.height(look3), 38, 'the band as tall');
  assert.deepEqual(boxes(mixed, look3 | L.LOOK.SMALL, 64), [15, 15, 15], 'beside a short graph, from 15');
  assert.deepEqual(boxes([mixed[0], mixed[1], dayW(-5, -12, false, ICON_W.CLOUD)], look3 | L.LOOK.SMALL, 64), [15, 15, 13],
    'a day steps from there: the cloud beside -5|-12 (42 px) at 13');
  // The gap never costs a box: 2 px would fit the sun only at 15, so 1.
  assert.equal(L.fit(look3, [mixed[0]], 66), look3 | gap(1));
  assert.ok(L.needAt(mixed[0], look3 | gap(2), 15) <= 65);
  // °C regular: the cloud beside 6|-1 and -2|-8 at 17, 2 px either side of the '|'; beside -12|-18
  // not even at 13: no icons.
  const c3 = [dayW(6, -1, false, ICON_W.CLOUD), dayW(-2, -8, false, ICON_W.CLOUD), dayW(4, 0, false, ICON_W.SUN)];
  assert.deepEqual([L.fit(look3, c3, 64)].concat(boxes(c3, look3, 64)), [look3 | gap(2), 17, 17, 17]);
  c3[1] = dayW(-12, -18, false, ICON_W.CLOUD);
  assert.equal(L.fit(look3, c3, 64), 3 | gap(2));
  assert.equal(L.fit(look3, [dayW(105, 82, false, ICON_W.SUN), mixed[0], mixed[0]], 64), 3 | gap(2), '105|82: no icons');
});

test('Bold values: 3 days beside each high over its low with every icon at 17 px; 5 days step each icon down where it must, two digits beside every icon, three take the band\'s icons off', () => {
  const S = L.LOOK.STACKED, B = L.LOOK.BOLD, tall3 = 3 | ICONS | S, tall5 = 5 | ICONS | S | L.LOOK.BESIDE;
  const f3 = [dayW(45, 37, true, ICON_W.CLOUD), dayW(43, 30, true, ICON_W.SUN_CLOUD), dayW(41, 33, true, ICON_W.SUN)];
  assert.equal(L.fit(3 | ICONS | B, f3, 64), tall3);
  assert.deepEqual(boxes(f3, tall3, 64), [17, 17, 17], '23 + 4 + 20 = 47 of 63');
  const c3 = [dayW(9, -1, true, ICON_W.CLOUD), dayW(-12, -18, true, ICON_W.SLEET), dayW(2, -3, true, ICON_W.SUN)];
  assert.equal(L.fit(3 | ICONS | B, c3, 66), tall3);
  assert.deepEqual(boxes(c3, tall3, 66), [17, 17, 17]);
  const f5 = [dayW(45, 37, true, ICON_W.SUN), dayW(43, 30, true, ICON_W.SLEET), dayW(41, 33, true, ICON_W.SUN_CLOUD),
    dayW(44, 36, true, ICON_W.MOON_CLOUD), dayW(40, 31, true, ICON_W.RAIN)];
  assert.equal(L.fit(5 | ICONS | B, f5, 40), tall5);
  assert.deepEqual(boxes(f5, tall5, 40), [17, 15, 15, 15, 17]);
  f5[4] = dayW(40, 31, true, ICON_W.CLOUD);
  assert.equal(L.fit(5 | ICONS | B, f5, 40), tall5, 'the cloud: 19 + 20 = 39 of 39');
  assert.deepEqual(boxes(f5, tall5, 40), [17, 15, 15, 15, 17]);
  f5[4] = dayW(104, 81, true, ICON_W.CLOUD);
  assert.equal(L.fit(5 | ICONS | B, f5, 40), 5 | S,
    '104 beside the cloud: 16 + 30 = 46 of 39 at 13, the icons go, the weekdays stay');
  const c5 = [dayW(12, -1, true, ICON_W.SUN), dayW(9, -1, true, ICON_W.CLOUD), dayW(11, 4, true, ICON_W.SUN_CLOUD),
    dayW(3, -2, true, ICON_W.SLEET), dayW(7, 2, true, ICON_W.RAIN)];
  assert.equal(L.fit(5 | ICONS | B, c5, 40), tall5);
  assert.deepEqual(boxes(c5, tall5, 40), [15, 17, 15, 17, 17],
    '°C: the sun beside 12 over -1 at 15, its digits aligned (THE DIGITS), the cloud beside 9 over -1 at 17');
  // 5 days regular: the icons over the numbers keep 17 px.
  const r5 = [dayW(45, 37, false, ICON_W.CLOUD), dayW(43, 30, false, ICON_W.SUN_CLOUD), dayW(41, 33, false, ICON_W.SUN),
    dayW(44, 36, false, ICON_W.SLEET), dayW(40, 31, false, ICON_W.MOON_CLOUD)];
  assert.equal(L.fit(5 | ICONS, r5, 40), 5 | ICONS);
  assert.deepEqual(boxes(r5, 5 | ICONS, 40), [17, 17, 17, 17, 17]);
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
  // Measured, in a 5-day graph's columns: 5 days bold °F with a cloudy 104 take the band's icons off
  // and keep its weekdays (the owner, 12 Dec: the icons go before the weekdays), so the graph shows
  // its ticks alone. With Weather icons off the band has no room for its weekdays over each high
  // over its low: where a bold high|low doesn't fit on one line the fit drops the band's weekdays,
  // and the graph keeps its own, so the days stay named. With the screen's Weekdays off the same
  // days take each high over its low without the icons, and the graph shows its ticks alone.
  const f5 = [dayW(45, 37, true, ICON_W.SUN), dayW(43, 30, true, ICON_W.SLEET), dayW(41, 33, true, ICON_W.SUN_CLOUD),
    dayW(44, 36, true, ICON_W.MOON_CLOUD), dayW(104, 81, true, ICON_W.CLOUD)];
  const cw = L.colW(5, 200, 5);
  assert.equal(cw, 40);
  const bare = L.fit(5 | ICONS | B, f5, cw);
  assert.equal(bare, 5 | S, 'the icons go, the weekdays stay');
  assert.equal(L.ticksOnly(5 | ICONS | B, bare, J.OVER, 5), true, 'the band names the days: the ticks alone');
  assert.equal(L.ticksOnly(5 | ICONS | B, bare, J.UNDER, 5), true);
  const dropped = L.fit(5 | B, f5, cw);
  assert.equal(dropped, 5 | NO_WD | S, 'Weather icons off: 45|37 bold is 44 of 39, the fit drops the band\'s weekdays');
  assert.equal(L.ticksOnly(5 | B, dropped, J.OVER, 5), false, 'the graph keeps its own');
  assert.equal(L.ticksOnly(5 | B, dropped, J.UNDER, 5), false);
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
test('a high over its low stands by its digits, a minus hanging to their left: the owner\'s 5 days bold °C', () => {
  const tall5 = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  const c5 = [dayW(12, -1, true, ICON_W.SUN), dayW(9, -1, true, ICON_W.CLOUD), dayW(11, 4, true, ICON_W.SUN_CLOUD),
    dayW(3, -2, true, ICON_W.SLEET), dayW(7, 2, true, ICON_W.RAIN)];
  assert.equal(L.fit(5 | ICONS | L.LOOK.BOLD, c5, 40), tall5);
  const at = (i) => L.x(c5[i], tall5, 40 * i, 40);
  // The sun at 15 px beside 12 over -1: the 12's digits from 19, the 1's 5 px on, where a 1 stands
  // under 12, its minus 1 px left of the 12 (before: the -1 centred whole, its 1 3 px right).
  assert.deepEqual(at(0), { iconPx: 15, icon: 2, wd: 5, hi: 19, bar: -1, lo: 18 });
  assert.equal(at(0).lo + 6, at(0).hi + 5, 'the 1 where a 1 stands under 12');
  // 9 over -1 and 3 over -2: each digit straight under the other, the minus to its left.
  assert.deepEqual([at(1).iconPx, at(1).icon, at(1).hi, at(1).lo], [17, 43, 68, 62]);
  assert.deepEqual([at(3).iconPx, at(3).icon, at(3).hi, at(3).lo], [17, 122, 148, 142]);
  // Without a minus nothing moves.
  assert.deepEqual([at(2).iconPx, at(2).icon, at(2).hi, at(2).lo], [15, 81, 100, 105]);
  assert.deepEqual([at(4).icon, at(4).hi, at(4).lo], [166, 184, 184]);
});

test('in the column (the icon over them, or none) each number\'s digits centred, its minus to their left', () => {
  const under5 = 5 | ICONS | L.LOOK.NO_WD | L.LOOK.STACKED;
  [[12, -1, 10, 9], [-5, -12, 9, 4], [3, -2, 15, 9], [-12, -15, 4, 4], [9, 0, 15, 15], [105, 82, 5, 10]]
    .forEach(([hi, lo, xHi, xLo]) => {
      const x = L.x(dayW(hi, lo, true, ICON_W.CLOUD), under5, 0, 40);
      assert.deepEqual([x.hi, x.lo], [xHi, xLo], hi + ' over ' + lo);
    });
  // A minus that would reach within 1 px of the column's left edge, its day line, shifts its number
  // right just enough: a bold -128 in 40 px, its digits centred at 5, its minus at -1.
  const cold = dayW(-128, -1, true, ICON_W.RAIN);
  assert.deepEqual([L.x(cold, 5 | L.LOOK.NO_WD | L.LOOK.STACKED, 40, 40).hi, L.x(cold, 5 | L.LOOK.NO_WD | L.LOOK.STACKED, 40, 40).lo],
    [41, 49]);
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
      const w = dayW(hi, lo, bold, ICON_W.RAIN), nh = w.hi - w.hiMinus, nl = w.lo - w.loMinus;
      looks.forEach(([look, cw]) => {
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
  assert.equal(fitted, 68, 'all but a bold -12 and a 105 beside the icon at 5 days');
});

test('the digits never cost a look: where no box leaves the room, the number shifts right just enough; a high|low on one line as it was', () => {
  const tall5 = 5 | ICONS | L.LOOK.STACKED | L.LOOK.BESIDE;
  // Beside an icon 19 px wide in every box, 12 over -1 bold needs 39 px centred whole and 40 aligned.
  const tight = dayW(12, -1, true, [19, 19, 19]);
  assert.equal(L.blockW(tight), 20);
  assert.equal(L.hang(tight), 1, 'the -1\'s minus 1 px past the 12');
  assert.equal(L.alignedNeedAt(tight, tall5, 17), 40);
  assert.equal(L.alignsAt(tight, tall5, 13, 40), false);
  assert.equal(L.dayIconPx(tight, tall5, 40), 17, 'the box it fits in');
  assert.deepEqual([L.x(tight, tall5, 0, 40).icon, L.x(tight, tall5, 0, 40).hi, L.x(tight, tall5, 0, 40).lo], [1, 20, 20],
    'the -1 shifted 1 px, its minus at the 12\'s left');
  assert.equal(L.fit(5 | ICONS | L.LOOK.BOLD, [tight, tight], 40), tall5, 'the look kept');
  // 3 over -2: no hang past the block it shares (the -2's minus is its own): 16 px, as centred whole.
  const m = dayW(3, -2, true, ICON_W.RAIN);
  assert.deepEqual([L.blockW(m), L.hang(m), L.alignedNeedAt(m, tall5, 17)], [10, 6, 18 + 16]);
  // A gap never costs the digits their alignment: beside the 17 px rain, 12 over -1 aligned takes
  // the band's 39 px with no gap, where centred whole it had room for 1.
  const rain = dayW(12, -1, true, ICON_W.RAIN);
  assert.equal(L.fit(5 | ICONS | L.LOOK.BOLD, [rain], 40), tall5);
  assert.equal(L.withGap(tall5, [dayW(12, 1, true, ICON_W.RAIN)], 40), tall5 | gap(1), 'without the minus, 1 px');
  // One line: -3|-8 at 5 days regular, centred whole.
  const one = dayW(-3, -8, false, ICON_W.RAIN);
  assert.deepEqual(L.x(one, 5 | ICONS, 0, 40), { iconPx: 17, icon: 11, wd: 5, hi: 4, bar: 19, lo: 22 });
});
