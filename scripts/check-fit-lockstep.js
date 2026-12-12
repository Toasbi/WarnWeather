#!/usr/bin/env node
// Lockstep between the watch's layout engine and the phone's fit check. Reads the lines
// test/c/fit_lockstep_dump.c prints — each custom shape laid out by src/c/windows/layout.c
// in one data state — and checks src/pkjs/layout/domain/view-cycle.js agrees on every one:
//   N <need>  stackNeed of the phone-resolved view (resolveForFit) equals the watch's height;
//   F <0|1> <0|1>  a fill band: the phone's verdict (need <= avail) equals whether the watch's
//             fill band kept its floor (2 rows; the forecast graph 3 on the 144 px watches, 2 on
//             emery), and its verdict with the forecast graph at its full 3 rows (stackNeed's
//             fullGraph, the choices the page makes by itself) whether the fill kept those;
//   C <need>  the watch reached the floor: the phone never budgets less than it placed.
//   R ...     every band where the watch placed it equals page/layout/watch-layout.js stackLayout's band,
//             which the settings page draws its pictures of the watch on (the clock's ink as
//             the dump's metrics give it); on emery Daily summary's band too;
//   X <daily> <join>  Daily summary's walk slot and how it meets the forecast graph equal
//             placeDaily's and dailyJoin's (emery);
//   H <h>     Daily summary's height in the line's look equals dailySummaryH's (emery).
// Each line carries Daily summary's place and look on the configured view (0 0 while it has
// none), which the phone's spec takes through placeDaily, as the watch's view_spec_place_daily.
// Run by scripts/test-c.sh for both screen families; any disagreement fails the build, so the
// editor's size pickers can never promise a fit the watch does not deliver (or refuse one it
// does), and the page never draws a band where the watch does not.
'use strict';
const fs = require('fs');
const vc = require('../src/pkjs/layout/domain/view-cycle.js');
const wl = require('../src/pkjs/page/layout/watch-layout.js');

const MIN_LINES = 40000;   // both families; a truncated or empty dump must not pass
const MIN_RECTS = 40000;
const MIN_PLACES = 100000;   // emery's Daily summary slots and joins: every place's shapes
// The clock ink test/c/fit_lockstep_dump.c lays the views out with (its LayoutMetrics).
const INK = [{ centreOff: 0, inkH: 35 }, { centreOff: 2, inkH: 46 }];
const BANDS = [['T', 'C', 'A', 'B', 'G'], ['T', 'C', 'A', 'B', 'G', 'D']];
const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
const counts = { N: 0, F: 0, C: 0, R: 0, X: 0, H: 0 };
for (const line of lines) {
  const f = line.split(' ');
  const [family, wire, ext, place, look, hr, hh] = f.slice(0, 7).map(Number);
  const kind = f[7];
  counts[kind] = (counts[kind] || 0) + 1;
  const configured = vc.unpackWire(wire + ext * 65536);
  if (configured && place) { vc.placeDaily(configured, place, look); }
  const spec = configured ? vc.resolveForFit(configured, hr === 1, hh === 1) : null;
  let ok, got;
  if (kind === 'H') {
    got = 'dailySummaryH ' + vc.dailySummaryH(look);
    ok = vc.dailySummaryH(look) === Number(f[8]);
  } else if (kind === 'X') {
    got = (spec.daily || 0) + ' ' + vc.dailyJoin(spec);
    ok = got === f.slice(8).join(' ');
  } else if (kind === 'R') {
    const lay = wl.stackLayout(spec, family, INK[family]);
    const at = {};
    lay.bands.forEach((b) => { at[b.band] = b.y + ',' + b.h; });
    got = BANDS[family].map((b) => at[b] || '-').join(' ');
    ok = got === f.slice(9).join(' ') && Number(f[8]) === (spec.align || 0);
  } else {
    const value = Number(f[8]);
    const n = vc.stackNeed(spec, family);
    got = 'stackNeed ' + n.need + ' of ' + n.avail;
    if (kind === 'N') {
      ok = n.need === value;
    } else if (kind === 'F') {
      const full = vc.stackNeed(spec, family, true);
      got += ', ' + full.need + ' with the full graph';
      ok = (n.need <= n.avail) === (value === 1) && (full.need <= full.avail) === (f[9] === '1');
    } else {
      ok = n.need >= value;
    }
  }
  if (!ok) {
    if (bad < 15) { console.log('MISMATCH ' + line + ' → ' + got + ' ' + JSON.stringify(spec)); }
    bad++;
  }
}
if (bad) {
  console.log(bad + ' of ' + lines.length + ' shape states disagree');
  process.exit(1);
}
const fits = counts.N + counts.F + counts.C;
if (fits < MIN_LINES || counts.R < MIN_RECTS || counts.X < MIN_PLACES || counts.H < 2048) {
  console.log('fit lockstep: only ' + fits + ' fit lines, ' + counts.R + ' placements, ' + counts.X
    + ' Daily summary places and ' + counts.H + ' heights (expected >= ' + MIN_LINES + ', '
    + MIN_RECTS + ', ' + MIN_PLACES + ' and 2048)');
  process.exit(1);
}
console.log('fit lockstep OK (' + fits + ' shape states: ' + counts.N + ' exact, '
  + counts.F + ' fill verdicts, ' + counts.C + ' at the floor; ' + counts.R + ' placements; '
  + counts.X + ' Daily summary slots, ' + counts.H + ' heights)');
