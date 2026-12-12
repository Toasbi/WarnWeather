#!/usr/bin/env node
// Lockstep between the watch's Daily summary rules and the settings page's mirror. Reads the lines
// test/c/daily_summary_dump.c prints (src/c/appendix/daily_summary.h's results: every look's rows,
// heights, gap, bold and the look it starts at, the columns, each day's parts across and its icon's
// box, the fit, its gap and each day's icon box in it, the days past,
// the columns days stand in, each screen's place and look in the setting, when the graph beside it
// keeps its ticks alone (from the screen's look and the fitted one), its 15 px icons beside a short
// one, and the look a screen's setting is counted at, with its numbers bold or not and stacked or
// not, and a high over its low by its digits: their block, how far a minus hangs past it, the day's
// need with them aligned and whether they align) and recomputes each with
// src/pkjs/layout/domain/daily-summary-look.js: the constants, every line's text and the cases'
// counts must agree, so a shrunken loop cannot pass either. view-cycle.js dailySummaryH, which
// sizes the band for the fit check, is held to the same heights, view-cycle.js dailyLookOf to the
// counted look, and no fit may draw the band taller than the look it starts from, keep its Bold,
// take a gap that leaves a day past its column or costs a day its icon's box or its digits'
// alignment, draw 3 days bold with their icons on one line, print a stacked look's highs and lows
// on one line (Stack high and low), drop the weekdays where a look without the icons that keeps
// them fits (the icons go before the weekdays), or, beside a days graph of its days, name the days
// twice or nowhere while the screen's Weekdays are on, or at all while they are off; and no high
// over its low of a day that fits its column may leave the column, run into the icon beside it, or,
// where its digits align, stand off its digit block (THE DIGITS).
// Run by scripts/test-c.sh; any disagreement fails the build.
'use strict';
const fs = require('fs');
const look = require('../src/pkjs/layout/domain/daily-summary-look.js');
const vc = require('../src/pkjs/layout/domain/view-cycle.js');

const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
// The fits that dropped the band's weekdays, the screen's Weekdays on: the graph beside names the
// days then, so some must be among the cases.
let dropped = 0;
// The fits that kept the band's weekdays by leaving out its icons (the icons go before the
// weekdays): some must be among the cases.
let iconsFirst = 0;
const fail = (what) => {
  if (bad < 15) { console.log('Daily summary lockstep: ' + what); }
  bad++;
};

const L = look.LOOK, W = look.WIRE, J = look.JOIN;
const CONST = [['LOOK.DAYS', L.DAYS], ['LOOK.ICONS', L.ICONS], ['LOOK.SET', L.SET], ['LOOK.SMALL', L.SMALL],
  ['LOOK.STACKED', L.STACKED], ['LOOK.NO_WD', L.NO_WD], ['LOOK.BESIDE', L.BESIDE], ['LOOK.BOLD', L.BOLD],
  ['LOOK.GAP', L.GAP], ['GAP_SHIFT', look.GAP_SHIFT], ['GAP_MAX', look.GAP_MAX], ['WIRE.BITS', W.BITS],
  ['WIRE.PLACE', W.PLACE], ['WIRE.THREE_DAYS', W.THREE_DAYS], ['WIRE.ICONS_OFF', W.ICONS_OFF],
  ['WIRE.WD_OFF', W.WD_OFF], ['WIRE.BOLD', W.BOLD], ['WIRE.STACKED', W.STACKED], ['WIRE.MASK', W.MASK],
  ['JOIN.NONE', J.NONE],
  ['JOIN.OVER', J.OVER], ['JOIN.UNDER', J.UNDER], ['FONT_H', look.FONT_H], ['PAD', look.PAD], ['GAP', look.GAP], ['ICON_GAP', look.ICON_GAP],
  ['ICON_PX', look.ICON_PX], ['ICON_SMALL_PX', look.ICON_SMALL_PX], ['ICON_SMALLEST_PX', look.ICON_SMALLEST_PX],
  ['ICON_STEP', look.ICON_STEP], ['FIT_PAD', look.FIT_PAD],
  ['GRAPH_GAP', look.GRAPH_GAP], ['GRAPH_FOOT', look.GRAPH_FOOT], ['GRAPH_TICKS', look.GRAPH_TICKS],
  ['PLOT_MIN', look.PLOT_MIN], ['DAY_S', look.DAY_S], ['NOON_S', look.NOON_S], ['CAP', look.CAP],
  ['INK_TOP', look.INK_TOP]];
const head = lines.shift().split(' ');
if (head[0] !== 'CONST' || head.length !== CONST.length + 1) {
  console.log('Daily summary lockstep: the dump has no CONST header');
  process.exit(1);
}
CONST.forEach(([name, value], i) => {
  if (Number(head[i + 1]) !== value) { fail(name + ' is ' + head[i + 1] + ' on the watch, ' + value + ' in the mirror'); }
});

const START = 1765062000;
/**
 * A day's widths from nine numbers of a line.
 * @param {number[]} a wd, hi, bar, lo, icon, icon_small, icon_smallest, hi_minus, lo_minus
 * @returns {{wd: number, hi: number, bar: number, lo: number, icon: number, iconSmall: number,
 *     iconSmallest: number, hiMinus: number, loMinus: number}}
 */
const widths = (a) => ({ wd: a[0], hi: a[1], bar: a[2], lo: a[3], icon: a[4], iconSmall: a[5], iconSmallest: a[6],
  hiMinus: a[7], loMinus: a[8] });
const DAY = 9;
// The highs over their lows checkDigits held: those of days that fit, those whose digits align
// beside the icon, and those shifted right where a minus had no room; each must be among the cases.
const digits = { checked: 0, aligned: 0, shifted: 0 };

/**
 * THE DIGITS: a high over its low of a day that fits its column stays in it, clear of the icon
 * beside it, and, where its digits align, both numbers' digits on one digit block beside the icon,
 * or in the column each centred, or shifted right to the column's pad where its minus needs it.
 * @param {Object} w The day's widths. @param {number} k The look.
 * @param {number} colX The column's left. @param {number} colW Its width.
 */
function checkDigits(w, k, colX, colW) {
  if (!(k & L.STACKED) || look.need(w, k, colW) > colW - look.FIT_PAD) { return; }
  const x = look.x(w, k, colX, colW), px = look.dayIconPx(w, k, colW);
  const what = 'look ' + k + ' at ' + colX + '+' + colW + ' ' + JSON.stringify(w) + ' ' + JSON.stringify(x);
  digits.checked++;
  const clear = look.side(k) ? x.icon + look.iconWAt(w, px) + look.iconGap(k) : colX + look.FIT_PAD;
  if (look.side(k) && x.icon < colX + look.FIT_PAD) { fail(what + ': the icon past its column'); }
  if (x.hi < clear || x.lo < clear) { fail(what + ': a number into the icon or past its column\'s left'); }
  if (x.hi + w.hi > colX + colW || x.lo + w.lo > colX + colW) { fail(what + ': a number past its column\'s right'); }
  if (look.side(k)) {
    if (!look.alignsAt(w, k, px, colW)) {
      digits.shifted += x.hi + w.hiMinus - look.digitsAt(w.hi, w.hiMinus, look.blockW(w))
        !== x.lo + w.loMinus - look.digitsAt(w.lo, w.loMinus, look.blockW(w)) ? 1 : 0;
      return;
    }
    digits.aligned++;
    const block = look.blockW(w);
    const bh = x.hi + w.hiMinus - look.digitsAt(w.hi, w.hiMinus, block);
    const bl = x.lo + w.loMinus - look.digitsAt(w.lo, w.loMinus, block);
    if (bh !== bl) { fail(what + ': its digits off their block'); }
    return;
  }
  [[x.hi, w.hi, w.hiMinus], [x.lo, w.lo, w.loMinus]].forEach(([at, nw, m]) => {
    const aligned = colX + look.half(colW - (nw - m)) - m;
    if (at !== aligned && !(at === colX + look.FIT_PAD && aligned < at)) { fail(what + ': a number off its digits'); }
    if (at !== aligned) { digits.shifted++; }
  });
}

/**
 * A case's line as the mirror writes it.
 * @param {string} kind The case's letter.
 * @param {number[]} a Its inputs.
 * @returns {?string} null for an unknown kind
 */
function lineOf(kind, a) {
  const out = [kind].concat(a).join(' ') + ' =';
  if (kind === 'L') {
    const k = a[0], r = look.rows(k);
    if (vc.dailySummaryH(k) !== look.height(k)) { fail('view-cycle.js dailySummaryH(' + k + ') is ' + vc.dailySummaryH(k)); }
    return out + ' ' + [look.days(k), look.side(k) ? 1 : 0, look.iconPx(k), look.wdH(k), look.numH(k),
      look.lookH(k), look.height(k), look.gap(k), look.iconGap(k), look.gapped(k) ? 1 : 0, look.tall(k),
      look.first(k), look.bold(k) ? 1 : 0, r.wd, r.icon, r.hi, r.lo].join(' ');
  }
  if (kind === 'C') { return out + ' ' + look.colW(a[0], a[1], a[2]); }
  if (kind === 'X') {
    const [k, colX, colW] = a, w = widths(a.slice(3)), x = look.x(w, k, colX, colW), px = look.dayIconPx(w, k, colW);
    checkDigits(w, k, colX, colW);
    return out + ' ' + [px, look.iconWAt(w, px), look.numbersW(w, k), look.need(w, k, colW), x.wd, x.icon, x.iconPx,
      x.hi, x.bar, x.lo, look.blockW(w), look.hang(w), look.alignedNeedAt(w, k, px), look.alignsAt(w, k, px, colW) ? 1 : 0,
      look.columnNumberX(w.hi, w.hiMinus, colX, colW), look.columnNumberX(w.lo, w.loMinus, colX, colW)].join(' ');
  }
  if (kind === 'F') {
    const [k, colW, n] = a, ws = [];
    for (let i = 0; i < n; i++) { ws.push(widths(a.slice(3 + DAY * i, 3 + DAY * (i + 1)))); }
    const fit = look.fit(k, ws, colW);
    // The fit never draws the band taller than the look it was laid out at (ADR 0015), keeps no
    // Bold, takes a gap only where every day keeps its column and its icon's box (THE GAP), and
    // draws 3 days bold with their icons beside each high over its low, every day.
    if (vc.dailySummaryH(fit) > vc.dailySummaryH(k & ~L.SMALL)) { fail('fit ' + fit + ' grows past look ' + k); }
    if (fit & L.BOLD) { fail('fit ' + fit + ' of look ' + k + ' keeps its Bold'); }
    if (look.gap(fit) && !look.fits(ws, fit, colW)) { fail('fit ' + fit + ' of look ' + k + ': a gap past the column'); }
    if (ws.some((w) => look.dayIconPx(w, fit, colW) !== look.dayIconPx(w, fit & ~L.GAP, colW))) {
      fail('fit ' + fit + ' of look ' + k + ': its gap costs a day its icon\'s box');
    }
    if (ws.some((w) => {
      const px = look.dayIconPx(w, fit, colW);
      return look.alignsAt(w, fit, px, colW) !== look.alignsAt(w, fit & ~L.GAP, px, colW);
    })) {
      fail('fit ' + fit + ' of look ' + k + ': its gap costs a day its digits\' alignment');
    }
    ws.forEach((w, i) => checkDigits(w, fit, i * colW, colW));
    // Bold values with the icons: each high over its low in every look the fit takes, at 3 days and
    // at 5, whatever Stack high and low says (the owner, 12 Dec).
    if ((k & L.BOLD) && (k & L.ICONS) && !(fit & L.STACKED)) {
      fail('fit ' + fit + ' of look ' + k + ': bold on one line');
    }
    // Stack high and low: every look the fit takes keeps each high over its low.
    if ((k & L.STACKED) && !(fit & L.STACKED)) { fail('fit ' + fit + ' of look ' + k + ': a stacked look on one line'); }
    // The icons go before the weekdays (the owner, 12 Dec): with the screen's Weekdays on, the fit
    // drops them only where no look without the icons that keeps them, no taller (and with Bold
    // values and the icons, each high over its low), fits.
    if (!(k & L.NO_WD) && (fit & L.NO_WD)) {
      const kk = k & ~(L.SMALL | L.GAP), stacks = Boolean(kk & L.BOLD) && Boolean(kk & L.ICONS);
      const bare = look.own(kk) & ~(L.BOLD | L.ICONS);
      [bare, bare | L.STACKED].forEach((c) => {
        if (look.height(c) <= look.height(kk) && (!stacks || (c & L.STACKED)) && look.fits(ws, c, colW)) {
          fail('fit ' + fit + ' of look ' + k + ' drops the weekdays where look ' + c + ' keeps them without the icons');
        }
      });
    }
    if (!(k & L.NO_WD) && (k & L.ICONS) && !(fit & (L.NO_WD | L.ICONS))) { iconsFirst++; }
    // Right over or right under a days graph of its days, the days are named once while the
    // screen's Weekdays are on, by the band while the fit keeps its weekdays, else by the graph,
    // and by neither while they are off (daily_summary_ticks_only; the owner, 11 Dec).
    [J.OVER, J.UNDER].forEach((j) => {
      const band = !(fit & L.NO_WD), graph = !look.ticksOnly(k, fit, j, look.days(k));
      if ((k & L.NO_WD) ? band || graph : band === graph) {
        fail('fit ' + fit + ' of look ' + k + ' beside its days graph: the weekdays '
          + ((k & L.NO_WD) ? 'shown, Weekdays off' : band ? 'twice' : 'nowhere'));
      }
      if (!(k & L.NO_WD) && !band) { dropped++; }
    });
    return out + ' ' + (look.fits(ws, k, colW) ? 1 : 0) + ' ' + look.withGap(k, ws, colW) + ' ' + fit
      + ws.map((w) => ' ' + look.dayIconPx(w, fit, colW)).join('');
  }
  if (kind === 'S') {
    // The settings page's counted look: a screen's days, icons, weekdays, Bold values and Stack high
    // and low, its own (stored) Bold values against the Bold values switch's opposite, which it
    // overrides.
    const [i, days, icons, wd, bold, stack] = a, K = vc.DAILY_KEYS, S = {};
    S[K.days + i] = String(days);
    S[K.icons + i] = icons === 1;
    S[K.weekdays + i] = wd === 1;
    S[K.bold + i] = bold === 1;
    S[K.stack + i] = stack === 1;
    S[vc.BOLD_VALUES_KEY] = bold !== 1;
    const counted = vc.dailyLookOf(S, i);
    return out + ' ' + counted + ' ' + (look.bold(counted) ? 1 : 0);
  }
  if (kind === 'T') { return out + ' ' + look.past(START, a[1], START - a[0]); }
  if (kind === 'K') { return out + ' ' + look.column(START, a[0], START - a[1]); }
  if (kind === 'W') { return out + ' ' + look.wirePlace(a[0], a[1]) + ' ' + look.wireLook(a[0], a[1]); }
  if (kind === 'B') { return out + ' ' + (look.ticksOnly(a[0], a[1], a[2], a[3]) ? 1 : 0); }
  if (kind === 'P') { return out + ' ' + look.plotLook(a[0], a[1], Boolean(a[2])); }
  return null;
}

const KINDS = ['L', 'C', 'X', 'F', 'T', 'K', 'W', 'B', 'P', 'S'];
const counts = {};
KINDS.forEach((k) => { counts[k] = 0; });
let end = null;
lines.forEach((line, n) => {
  const words = line.split(' ');
  const kind = words[0];
  if (kind === 'END') {
    end = words.slice(1).map(Number);
    return;
  }
  const want = lineOf(kind, words.slice(1, words.indexOf('=')).map(Number));
  if (want === null) {
    fail('line ' + (n + 2) + ' is ' + JSON.stringify(line));
    return;
  }
  counts[kind]++;
  if (want !== line) { fail('MISMATCH\n  watch  ' + line + '\n  mirror ' + want); }
});
const read = KINDS.map((k) => counts[k]);
if (!end || end.join(' ') !== read.join(' ')) {
  fail('the dump ends ' + JSON.stringify(end) + ', read ' + JSON.stringify(read));
}
if (counts.L !== 2048 || counts.X < 40000 || counts.F < 40000 || counts.W < 60000 || counts.P < 100000
    || counts.S !== 96 || counts.B !== 2048 * 4 * 3 * 7) {
  fail('only ' + counts.L + ' looks, ' + counts.X + ' days across, ' + counts.F + ' fits, ' + counts.W
    + ' words, ' + counts.P + ' graph heights and ' + counts.B + ' graphs beside');
}
if (!dropped) { fail('no fit dropped the band\'s weekdays with the screen\'s on: the graph\'s own went unchecked'); }
if (!iconsFirst) { fail('no fit left out the icons to keep the weekdays: the fit\'s order went unchecked'); }
if (!digits.checked || !digits.aligned || !digits.shifted) {
  fail('the digits went unchecked: ' + JSON.stringify(digits));
}
if (bad) {
  console.log(bad + ' Daily summary case(s) disagree');
  process.exit(1);
}
console.log('Daily summary lockstep OK (' + KINDS.map((k) => counts[k] + ' ' + k).join(', ') + '; highs over lows: '
  + digits.checked + ' in their columns, ' + digits.aligned + ' aligned beside the icon, ' + digits.shifted + ' shifted)');
