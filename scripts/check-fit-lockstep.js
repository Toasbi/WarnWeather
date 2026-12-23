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
// On the round family (the Pebble Round 2) the bands are watch-layout.js roundLayout's, columns and
// Watch bar in, with an hourly graph, a 3-day and a 5-day one by turns (after the Position's slash),
// and F says for every stack whether each of its bands keeps its rows.
// Each line carries Daily summary's place and look on the configured view (0 0 while it has
// none), which the phone's spec takes through placeDaily, as the watch's view_spec_place_daily.
// Run by scripts/test-c.sh for every screen family; any disagreement fails the build, so the
// editor's size pickers can never promise a fit the watch does not deliver (or refuse one it
// does), and the page never draws a band where the watch does not.
'use strict';
const fs = require('fs');
const vc = require('../src/pkjs/layout/domain/view-cycle.js');
const wl = require('../src/pkjs/page/layout/watch-layout.js');

const MIN_LINES = 40000;   // a dump's; a truncated or empty one must not pass
const MIN_RECTS = 40000;
const MIN_PLACES = 100000;   // Daily summary's slots and joins (emery's, the round family's): every place's shapes
// The clock ink test/c/fit_lockstep_dump.c lays the views out with (its LayoutMetrics).
const INK = [{ centreOff: 0, inkH: 35 }, { centreOff: 2, inkH: 46 }, { centreOff: 2, inkH: 46 }];
const BANDS = [['T', 'C', 'A', 'B', 'G'], ['T', 'C', 'A', 'B', 'G', 'D'], ['T', 'C', 'A', 'B', 'G', 'D']];
const ROUND = vc.FAMILY_ROUND;
const lines = fs.readFileSync(process.argv[2] || 0, 'utf8').trim().split('\n');
let bad = 0;
const families = {};
const counts = { N: 0, F: 0, C: 0, R: 0, X: 0, H: 0 };
for (const line of lines) {
  const f = line.split(' ');
  const [family, wire, ext, place, look, hr, hh] = f.slice(0, 7).map(Number);
  const kind = f[7];
  families[family] = true;
  counts[kind] = (counts[kind] || 0) + 1;
  const configured = vc.unpackWire(wire + ext * 65536);
  if (configured && family === ROUND) { configured.round = true; }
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
    const [align, days] = f[8].split('/').map(Number);
    if (days) { spec.graphDays = days; }
    const lay = family === ROUND ? wl.roundLayout(spec, INK[family]) : wl.stackLayout(spec, family, INK[family]);
    const box = (b) => (family === ROUND ? [b.x, b.y, b.w, b.h] : [b.y, b.h]).join(',');
    const at = {};
    lay.bands.forEach((b) => { at[b.band] = box(b); });
    got = (lay.strip ? [box(lay.strip)] : []).concat(BANDS[family].map((b) => at[b] || '-')).join(' ');
    ok = got === f.slice(9).join(' ') && align === (spec.align || 0);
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
console.log('fit lockstep OK (screen families ' + Object.keys(families).join(', ') + '; ' + fits + ' shape states: ' + counts.N + ' exact, '
  + counts.F + ' verdicts, ' + counts.C + ' at the floor; ' + counts.R + ' placements; '
  + counts.X + ' Daily summary slots, ' + counts.H + ' heights)');
