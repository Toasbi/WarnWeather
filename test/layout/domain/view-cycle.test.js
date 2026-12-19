// test/layout/domain/view-cycle.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');

test('packSpec of null/off slot is 0', () => {
  assert.strictEqual(vc.packSpec(null), 0);
});

function bytes(presetKey, healthMode, radarMode, swapClockStatus) {
  return vc.buildViewCycle(presetKey, healthMode, radarMode, swapClockStatus).map(vc.packSpec);
}
function up(s) { return s.statusUpper; }
function lo(s) { return s.statusLower; }

test('compactDense + radar=status + health=off = single dense default (radar upper, forecast lower), no flick', () => {
  const c = vc.buildViewCycle('compactDense', 'off', 'status');
  assert.equal(c.length, 1);
  assert.equal(up(c[0]), vc.STATUS_SRC_RADAR);
  assert.equal(lo(c[0]), vc.STATUS_SRC_FORECAST);
  assert.equal(c[0].body, vc.BODY_FC);
});

test('compactDense + health=status (today) = health upper + forecast lower, single view', () => {
  const c = vc.buildViewCycle('compactDense', 'status', 'off');
  assert.equal(c.length, 1);
  assert.equal(up(c[0]), vc.STATUS_SRC_HEALTH);
  assert.equal(lo(c[0]), vc.STATUS_SRC_FORECAST);
});

test('compactDense + both radar=status and health=status: health-dense default, radar on a flick', () => {
  const c = vc.buildViewCycle('compactDense', 'status', 'status');
  assert.equal(up(c[0]), vc.STATUS_SRC_HEALTH);
  assert.equal(lo(c[0]), vc.STATUS_SRC_FORECAST);
  assert.ok(c.length >= 2);
  assert.ok(c.slice(1).some((s) => up(s) === vc.STATUS_SRC_RADAR || lo(s) === vc.STATUS_SRC_RADAR));
});

test('compactDense + radar=graph + health=off: dense default (radar upper, weather lower), radar chart flick stays dense', () => {
  const c = vc.buildViewCycle('compactDense', 'off', 'graph');
  assert.equal(up(c[0]), vc.STATUS_SRC_RADAR, 'dense still shows up with health off');
  assert.equal(lo(c[0]), vc.STATUS_SRC_FORECAST);
  assert.equal(c[0].body, vc.BODY_FC);
  assert.equal(c.length, 2);
  assert.equal(c[1].body, vc.BODY_RADAR);
  // The flick keeps the dense pair: radar row above the clock, forecast row above the chart.
  assert.equal(up(c[1]), vc.STATUS_SRC_RADAR, 'flick keeps the radar upper row');
  assert.equal(lo(c[1]), vc.STATUS_SRC_FORECAST, 'flick keeps the forecast lower row');
});

// fullCal's flick-tier consistency: the default view is ALWAYS the 3-row calendar; once a
// flick drops to the 2-row calendar (the dense health view), every flick does — the radar
// flick must not bounce back to 3 rows between two 2-row neighbours (user report).
test('fullCal + health=status + radar: the radar flick drops to the 2-row dense health+radar view', () => {
  const c = vc.buildViewCycle('fullCal', 'status', 'graph');
  assert.equal(c.length, 3);
  assert.equal(c[0].tier, vc.TIER_FULL, 'default keeps the 3-row calendar');
  assert.equal(c[1].tier, vc.TIER_COMPACT);
  assert.equal(c[2].tier, vc.TIER_COMPACT, 'radar flick matches the health flick tier');
  assert.equal(up(c[2]), vc.STATUS_SRC_HEALTH, 'radar flick keeps the health upper row');
  assert.equal(lo(c[2]), vc.STATUS_SRC_RADAR, 'radar flick carries the radar lower row');
  assert.equal(c[2].body, vc.BODY_RADAR);
  // radarMode=status demotes only the body — rows and tier stay.
  const st = vc.buildViewCycle('fullCal', 'status', 'status');
  assert.equal(st[2].tier, vc.TIER_COMPACT);
  assert.equal(up(st[2]), vc.STATUS_SRC_HEALTH);
  assert.equal(lo(st[2]), vc.STATUS_SRC_RADAR);
  assert.equal(st[2].body, vc.BODY_FC);
});

test('compactDense + radar=graph + health=status: the radar flick stays dense (health upper, radar lower)', () => {
  const c = vc.buildViewCycle('compactDense', 'status', 'graph');
  assert.equal(c.length, 2);
  assert.equal(up(c[1]), vc.STATUS_SRC_HEALTH, 'flick 2 keeps the health upper row');
  assert.equal(lo(c[1]), vc.STATUS_SRC_RADAR, 'flick 2 carries the radar lower row');
  assert.equal(c[1].body, vc.BODY_RADAR, 'graph mode keeps the radar chart body');
  // radarMode=status demotes only the body — the dense rows stay.
  const st = vc.buildViewCycle('compactDense', 'status', 'status');
  assert.equal(up(st[1]), vc.STATUS_SRC_HEALTH);
  assert.equal(lo(st[1]), vc.STATUS_SRC_RADAR);
  assert.equal(st[1].body, vc.BODY_FC);
});

test('compactDense with radar off keeps the no-radar dense cycles intact (health on)', () => {
  const st = vc.buildViewCycle('compactDense', 'status', 'off');
  assert.equal(st.length, 1);
  assert.equal(up(st[0]), vc.STATUS_SRC_HEALTH);
  assert.equal(lo(st[0]), vc.STATUS_SRC_FORECAST);
  const all = vc.buildViewCycle('compactDense', 'all', 'off');
  assert.equal(all.length, 2);
  assert.equal(all[1].body, vc.BODY_GRAPH);
  assert.equal(up(all[1]), vc.STATUS_SRC_HEALTH);
  assert.equal(lo(all[1]), vc.STATUS_SRC_FORECAST);
});

test('compactCal single forecast: default upper; swapClockStatus moves it to lower', () => {
  const normal = vc.buildViewCycle('compactCal', 'off', 'off');
  assert.equal(up(normal[0]), vc.STATUS_SRC_FORECAST);
  assert.equal(lo(normal[0]), vc.STATUS_SRC_NONE);
  const swapped = vc.buildViewCycle('compactCal', 'off', 'off', true);
  assert.equal(up(swapped[0]), vc.STATUS_SRC_NONE);
  assert.equal(lo(swapped[0]), vc.STATUS_SRC_FORECAST);
});

test('a dormant compactDense (no status row makes it dense) compiles as compactCal, swap included', () => {
  // The settings page shows it as Compact calendar with the swap toggle; the watch must agree.
  [['off', 'off'], ['slot', 'countdown'], ['off', 'countdown'], ['slot', 'off']].forEach(([h, r]) => {
    assert.deepEqual(vc.buildViewCycle('compactDense', h, r, true), vc.buildViewCycle('compactCal', h, r, true), h + '/' + r);
  });
  const swapped = vc.buildViewCycle('compactDense', 'off', 'off', true);
  assert.equal(lo(swapped[0]), vc.STATUS_SRC_FORECAST, 'the forecast row moved below the clock');
  // An ACTIVE dense preset has no single row to swap and ignores the toggle, as before.
  assert.deepEqual(vc.buildViewCycle('compactDense', 'status', 'off', true),
    vc.buildViewCycle('compactDense', 'status', 'off', false));
  assert.deepEqual(vc.buildViewCycle('compactDense', 'off', 'graph', true),
    vc.buildViewCycle('compactDense', 'off', 'graph', false));
});

test('no view maps two sources to the same band, and no source repeats across bands', () => {
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((p) =>
    ['off', 'slot', 'status', 'all'].forEach((h) =>
      ['off', 'countdown', 'status', 'graph'].forEach((r) =>
        [false, true].forEach((sw) => {
          vc.buildViewCycle(p, h, r, sw).forEach((s) => {
            const rows = [s.statusUpper, s.statusLower].filter((x) => x !== vc.STATUS_SRC_NONE);
            const uniq = rows.filter((x, i) => rows.indexOf(x) === i);
            assert.equal(rows.length, uniq.length, p + '/' + h + '/' + r + '/' + sw + ' repeats a source');
            assert.ok(rows.length <= 2);
          });
        }))));
});

// radarMode='status' keeps the schema.js-documented behavior ("Adds the Radar Status Bar
// while retaining the forecast graph") for every preset, not just compactDense's dense
// fold above: the radar flick's chart body (BODY_RADAR) demotes to BODY_FC, but its
// STATUS_SRC_RADAR row is untouched — radarMode='graph' keeps the chart.
test("radar 'status' mode keeps the forecast body (no chart) but still carries a RADAR status row; 'graph' keeps the chart", () => {
  ['fullCal', 'compactCal', 'noCal'].forEach((p) => {
    const statusCycle = vc.buildViewCycle(p, 'off', 'status');
    const graphCycle = vc.buildViewCycle(p, 'off', 'graph');
    assert.equal(statusCycle.length, graphCycle.length, p + ': same slot count');
    const radarSlotStatus = statusCycle[statusCycle.length - 1];
    const radarSlotGraph = graphCycle[graphCycle.length - 1];
    assert.equal(radarSlotStatus.body, vc.BODY_FC, p + ": radar 'status' slot keeps a forecast (non-chart) body");
    assert.equal(radarSlotGraph.body, vc.BODY_RADAR, p + ": radar 'graph' slot keeps the chart body");
    assert.ok(radarSlotStatus.statusUpper === vc.STATUS_SRC_RADAR || radarSlotStatus.statusLower === vc.STATUS_SRC_RADAR,
      p + ": radar 'status' slot still carries a RADAR status row");
  });
});

test("'slot' health mode uses the same cycle as 'off' (no dedicated Health view)", () => {
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((p) => {
    ['off', 'countdown', 'status', 'graph'].forEach((r) => {
      assert.deepStrictEqual(bytes(p, 'slot', r), bytes(p, 'off', r),
        p + ' radar=' + r + ": 'slot' must match 'off'");
    });
  });
});

test('unknown preset falls back to compactCal', () => {
  assert.deepStrictEqual(bytes('bogus', 'off', 'off'), bytes('compactCal', 'off', 'off'));
});

test('resolvePresetKey passes through new keys', () => {
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'fullCal' }), 'fullCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'compactCal' }), 'compactCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'compactDense' }), 'compactDense');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'noCal' }), 'noCal');
});

test('resolvePresetKey migrates legacy layoutPreset values', () => {
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'classic' }), 'compactCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'forecast' }), 'noCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'radarLast' }), 'compactCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'healthFirst' }), 'compactCal');
});

test('resolvePresetKey migrates pre-preset installs (topViewMode only)', () => {
  assert.strictEqual(vc.resolvePresetKey({ topViewMode: 'full' }), 'fullCal');
  assert.strictEqual(vc.resolvePresetKey({ topViewMode: 'none' }), 'noCal');
  assert.strictEqual(vc.resolvePresetKey({}), 'compactCal');
});

test("resolvePresetKey folds 'custom' to the EXPLICIT compactCal — legacy topViewMode must not redirect it", () => {
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'custom' }), 'compactCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'custom', topViewMode: 'full' }), 'compactCal');
  assert.strictEqual(vc.resolvePresetKey({ layoutPreset: 'custom', topViewMode: 'none' }), 'compactCal');
});

test("specToKeys turns a preset's cycle into custom keys that compile back byte for byte", () => {
  const cycle = vc.buildViewCycle('fullCal', 'status', 'graph', false);
  const S = Object.assign({ healthMode: 'status', radarMode: 'graph', layoutPreset: 'custom' }, vc.specToKeys(cycle));
  assert.equal(S.viewCount, '3', 'fullCal+status+graph compiles a 3-view cycle');
  assert.equal(S.viewTop0, 'cal', 'the calendar is one choice...');
  assert.equal(S.viewTopSize0, '3', '...its rows are the size');
  // The keys compile back byte-identical to the preset cycle (zero-transmit).
  assert.deepStrictEqual(vc.buildCustomCycle(S).map(vc.packSpec), cycle.map(vc.packSpec));
});

// Weather only is the exception: its countdown Default view keeps the top bar, where the
// "Rain in X′" countdown is drawn (pinned in the weatherOnly test below).
test("radar 'countdown' mode uses the same cycle as 'off' (no radar flick view)", () => {
  ['fullCal', 'compactCal', 'compactDense', 'noCal'].forEach((p) => {
    ['off', 'status', 'all'].forEach((h) => {
      assert.deepStrictEqual(bytes(p, h, 'countdown'), bytes(p, h, 'off'),
        p + '/' + h + ": 'countdown' must match 'off'");
    });
  });
});

test('packSpec/unpackSpec round-trips the 10-bit positional status', () => {
  const cases = [
    vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC, vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_NONE),
    vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC, vc.STATUS_SRC_HEALTH, vc.STATUS_SRC_FORECAST),
    vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC, vc.STATUS_SRC_RADAR, vc.STATUS_SRC_FORECAST),
    vc.spec(vc.TIER_NONE, vc.TOP_EMPTY, vc.BODY_RADAR, vc.STATUS_SRC_RADAR, vc.STATUS_SRC_NONE),
    vc.spec(vc.TIER_FULL, vc.TOP_CAL, vc.BODY_GRAPH, vc.STATUS_SRC_HEALTH, vc.STATUS_SRC_NONE),
  ];
  cases.forEach((s) => assert.deepEqual(vc.unpackSpec(vc.packSpec(s)), s));
});

test('packSpec fits in 10 bits and 0 decodes to null (disabled slot)', () => {
  assert.ok(vc.packSpec(vc.spec(vc.TIER_FULL, vc.TOP_RADAR, vc.BODY_RADAR,
    vc.STATUS_SRC_HEALTH, vc.STATUS_SRC_FORECAST)) < 1024);
  assert.equal(vc.unpackSpec(0), null);
  assert.equal(vc.packSpec(null), 0);
});

// --- custom-layout wire fields: clockOff (bit 10), stripOff (bit 11), order (bits 12-15) ---

function flagged(clockOff, stripOff, order) {
  const s = vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC,
    vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_NONE);
  if (clockOff) { s.clockOff = true; }
  if (stripOff) { s.stripOff = true; }
  if (order) { s.order = order; }
  return s;
}

test('packSpec places clockOff/stripOff/order in bits 10/11/12-15', () => {
  const base = vc.packSpec(flagged(false, false, 0));
  assert.equal(vc.packSpec(flagged(true, false, 0)), base | 0x400);
  assert.equal(vc.packSpec(flagged(false, true, 0)), base | 0x800);
  assert.equal(vc.packSpec(flagged(false, false, 11)), base | (11 << 12));
  assert.equal(vc.packSpec(flagged(true, true, 15)), base | 0x400 | 0x800 | (15 << 12));
});

test('packSpec/unpackSpec round-trips the custom fields in canonical form', () => {
  [flagged(true, false, 0), flagged(false, true, 0), flagged(true, true, 7),
   flagged(false, false, 11), flagged(true, true, 15)].forEach((s) => {
    assert.deepEqual(vc.unpackSpec(vc.packSpec(s)), s);
  });
  // Unset fields stay ABSENT after a round-trip (canonical form), so legacy
  // 10-bit values decode to exactly the pre-custom spec shape.
  const legacy = vc.unpackSpec(0x244);
  assert.ok(!('clockOff' in legacy) && !('stripOff' in legacy) && !('order' in legacy));
});

test('bit-15 orders pack above 0x7FFF (negative int16 on the wire) without corruption', () => {
  const v = vc.packSpec(flagged(false, false, 8));
  assert.ok(v > 0x7FFF, 'order 8 sets bit 15');
  assert.deepEqual(vc.unpackSpec(v), flagged(false, false, 8));
});

// The upgrade no-op guarantee: NO preset compile, under ANY mode combination or
// transform, may ever set bits 10-31 of the wire word (the custom bits of the low
// half, or anything in the ext half) — presets must pack byte-identically to
// pre-custom builds so upgrades transmit nothing.
test('presets never carry the custom bits or an ext word (full matrix sweep)', () => {
  ['fullCal', 'compactCal', 'compactDense', 'noCal'].forEach((p) =>
    ['off', 'slot', 'status', 'all'].forEach((h) =>
      ['off', 'countdown', 'status', 'graph'].forEach((r) =>
        [false, true].forEach((sw) => {
          vc.buildViewCycle(p, h, r, sw).forEach((s) => {
            const w = vc.packWire(s);
            assert.equal(w >>> 10, 0,
              p + '/' + h + '/' + r + '/' + sw + ' leaked custom bits: 0x' + w.toString(16));
            assert.equal(w, vc.packSpec(s), 'a preset wire word is its 16-bit packSpec');
          });
        }))));
});

// isStacked is the watch's ORDER rule (layout.c spec_is_stacked), shared by the preview
// and the editor's band list: an explicit order OR a removed chrome band draws the order
// code literally; anything else draws its tier's legacy order.
test('isStacked mirrors the watch order rule: order >= 1 or a removed clock/top bar', () => {
  const base = vc.spec(vc.TIER_FULL, vc.TOP_CAL, vc.BODY_FC, vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_NONE);
  assert.equal(vc.isStacked(null), false, 'a disabled slot');
  assert.equal(vc.isStacked(base), false, 'order 0 with full chrome keeps its tier\'s legacy order');
  assert.equal(vc.isStacked(Object.assign(vc.cloneSpec(base), { clockOff: true })), true);
  assert.equal(vc.isStacked(Object.assign(vc.cloneSpec(base), { stripOff: true })), true);
  for (let code = 1; code <= 11; code++) {
    assert.equal(vc.isStacked(Object.assign(vc.cloneSpec(base), { order: code })), true, 'order ' + code);
  }
  // Weather only is left out: its Default view has no top bar, so it IS stacked.
  ['fullCal', 'compactCal', 'compactDense', 'noCal'].forEach((p) =>
    ['off', 'slot', 'status', 'all'].forEach((h) =>
      ['off', 'countdown', 'status', 'graph'].forEach((r) =>
        [false, true].forEach((sw) => vc.buildViewCycle(p, h, r, sw).forEach((s) =>
          assert.equal(vc.isStacked(s), false, p + '/' + h + '/' + r + '/' + sw))))));
});

// ── Custom compiler (buildCustomCycle / specToKeys) ──────────────────────────

// THE upgrade-safety proof: entering Custom seeds the per-view keys from the compiled
// preset cycle, and an untouched Custom session must compile back to BYTE-IDENTICAL
// packed values — so the change-detector transmits nothing on mode entry.
test('specToKeys ∘ buildViewCycle round-trips byte-identical for every preset cell', () => {
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((p) =>
    ['off', 'slot', 'status', 'all'].forEach((h) =>
      ['off', 'countdown', 'status', 'graph'].forEach((r) =>
        [false, true].forEach((sw) => {
          const cycle = vc.buildViewCycle(p, h, r, sw);
          const S = Object.assign({ healthMode: h, radarMode: r }, vc.specToKeys(cycle));
          const rebuilt = vc.buildCustomCycle(S);
          assert.deepStrictEqual(rebuilt.map(vc.packWire), cycle.map(vc.packWire),
            p + '/' + h + '/' + r + '/' + sw);
          assert.deepStrictEqual(rebuilt.map(vc.packWire), cycle.map(vc.packSpec),
            'an untouched Custom session sends no ext word');
        }))));
});

test('buildCustomCycle: slot 0 never drops its clock, but may drop its top bar; flicks both', () => {
  const S = {
    viewCount: '2', healthMode: 'off', radarMode: 'off',
    viewTop0: 'cal2', viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'off', viewOrder0: 'TACB',
    viewTop1: 'none', viewBody1: 'forecast', viewUpper1: 'off', viewLower1: 'off', viewOrder1: 'TACB',
    viewClockOff0: true,   // hostile: the Default view always shows the time
    viewStripOff0: true,
    viewClockOff1: true, viewStripOff1: true,
  };
  const views = vc.buildCustomCycle(S);
  const packed = views.map(vc.packSpec);
  assert.equal(packed[0] & 0x400, 0, 'default view keeps its clock');
  assert.equal(packed[0] & 0x800, 0x800, 'default view may drop its top bar');
  assert.equal(packed[1] & 0xC00, 0xC00, 'flick view carries both flags');
  // specToKeys writes the Default view's top-bar key back, and never a clock key.
  const keys = vc.specToKeys(views);
  assert.equal(keys.viewStripOff0, true);
  assert.equal(keys.viewClockOff0, undefined);
  assert.equal(vc.specToKeys(vc.buildCustomCycle(Object.assign({}, S, { viewStripOff0: false }))).viewStripOff0, false);
});

test('buildCustomCycle: capability folds mirror the watch resolve', () => {
  const base = {
    viewCount: '1',
    viewTop0: 'radar', viewBody0: 'radar', viewUpper0: 'radar', viewLower0: 'health',
    viewOrder0: 'TACB',
  };
  // radarMode 'status': chart seats fold (top->cal3, body->forecast), the radar ROW stays.
  let c = vc.buildCustomCycle(Object.assign({ radarMode: 'status', healthMode: 'all' }, base));
  assert.equal(c[0].top, vc.TOP_CAL);
  assert.equal(c[0].tier, vc.TIER_FULL);
  assert.equal(c[0].body, vc.BODY_FC);
  assert.equal(c[0].statusUpper, vc.STATUS_SRC_RADAR);
  assert.equal(c[0].statusLower, vc.STATUS_SRC_HEALTH);
  // radarMode 'countdown': the radar ROW still stays (the Radar bar is a status bar like
  // the others; the watch draws it without radar data), and healthMode 'slot' keeps the
  // health ROW too (since 3.0.0 the Health bar stays without health as well).
  c = vc.buildCustomCycle(Object.assign({ radarMode: 'countdown', healthMode: 'slot' }, base));
  assert.equal(c[0].statusUpper, vc.STATUS_SRC_RADAR);
  assert.equal(c[0].statusLower, vc.STATUS_SRC_HEALTH);
  // ...whatever the health mode.
  ['off', 'slot', 'status', 'all'].forEach((healthMode) => assert.equal(
    vc.buildCustomCycle(Object.assign({ radarMode: 'off', healthMode }, base))[0].statusLower,
    vc.STATUS_SRC_HEALTH, healthMode));
  // ...and radarMode 'off' keeps it too.
  c = vc.buildCustomCycle(Object.assign({ radarMode: 'off', healthMode: 'all' }, base));
  assert.equal(c[0].statusUpper, vc.STATUS_SRC_RADAR);
  assert.equal(c[0].statusLower, vc.STATUS_SRC_HEALTH);
  // healthMode 'status': health graph body folds to forecast, health row survives.
  c = vc.buildCustomCycle({
    viewCount: '1', radarMode: 'off', healthMode: 'status',
    viewTop0: 'cal2', viewBody0: 'health', viewUpper0: 'health', viewLower0: 'off', viewOrder0: 'TACB',
  });
  assert.equal(c[0].body, vc.BODY_FC);
  assert.equal(c[0].statusUpper, vc.STATUS_SRC_HEALTH);
});

test('buildCustomCycle: the status rows stay where they are put, under either order', () => {
  const mk = (order) => ({
    viewCount: '1', radarMode: 'off', healthMode: 'off',
    viewTop0: 'cal2', viewBody0: 'forecast',
    viewUpper0: 'health', viewLower0: 'weather', viewOrder0: order,
  });
  // Nothing folds a status row (3.0.0: the Health bar stays without health), so no row is
  // promoted to the other seat.
  const legacy = vc.buildCustomCycle(mk('TACB'))[0];
  assert.equal(legacy.statusUpper, vc.STATUS_SRC_HEALTH);
  assert.equal(legacy.statusLower, vc.STATUS_SRC_FORECAST);
  assert.ok(!('order' in legacy));
  const stacked = vc.buildCustomCycle(mk('ATBC'))[0];
  assert.equal(stacked.statusUpper, vc.STATUS_SRC_HEALTH);
  assert.equal(stacked.statusLower, vc.STATUS_SRC_FORECAST);
  assert.equal(stacked.order, vc.orderCode('ATBC'));
});

test('buildCustomCycle: viewCount clamps and absent keys fall back sanely', () => {
  assert.equal(vc.buildCustomCycle({ viewCount: '9', radarMode: 'off', healthMode: 'off' }).length, 1);
  const c = vc.buildCustomCycle({ viewCount: '1', radarMode: 'off', healthMode: 'off' });
  assert.equal(c[0].tier, vc.TIER_COMPACT, 'default top is the 2-row calendar');
  assert.equal(c[0].body, vc.BODY_FC);
  assert.equal(c[0].statusUpper, vc.STATUS_SRC_NONE);
});

// The canonical order table must stay in lockstep with src/c/windows/layout.c's
// STACK_ORDER (the C side pins the same list through rendered band order in
// test/c/layout_test.c stacked_order_parity). Code 0 = legacy; codes 1-11 = stacker.
test('STACK_ORDERS matches the documented canonical list, code 0 is legacy', () => {
  assert.deepStrictEqual(vc.STACK_ORDERS, [
    'TACB', 'TCAB', 'TABC', 'CTAB', 'CATB', 'CABT',
    'ATCB', 'ATBC', 'ACTB', 'ACBT', 'ABTC', 'ABCT',
  ]);
  // Every entry: a permutation of TCAB with A before B (canonical form).
  vc.STACK_ORDERS.forEach((s) => {
    assert.deepStrictEqual(s.split('').sort(), ['A', 'B', 'C', 'T'], s);
    assert.ok(s.indexOf('A') < s.indexOf('B'), s + ': A must render above B');
  });
  assert.equal(vc.orderCode('TACB'), 0);
  assert.equal(vc.orderCode('CTAB'), 3);
  assert.equal(vc.orderCode('ABCT'), 11);
  assert.equal(vc.orderCode('BACT'), 0, 'non-canonical input falls back to legacy');
  assert.equal(vc.orderCode('nope'), 0);
});

// Cycle transforms clone specs; a clone via the 5-arg spec() would silently drop
// the custom fields. Pin that every transform's clone path preserves them.
test('transforms preserve clockOff/stripOff/order through their clones', () => {
  // swapUpperToLower's clone path: lone upper row moves down, flags survive.
  const swapIn = flagged(true, true, 5); // lone-upper compact spec + all fields
  const swapped = vc.swapUpperToLower(swapIn);
  assert.notStrictEqual(swapped, swapIn, 'sanity: the transform cloned');
  assert.equal(swapped.statusUpper, vc.STATUS_SRC_NONE);
  assert.equal(swapped.statusLower, vc.STATUS_SRC_FORECAST);
  assert.equal(swapped.clockOff, true);
  assert.equal(swapped.stripOff, true);
  assert.equal(swapped.order, 5);

  // demoteRadarBody's clone path: chart body demotes, flags survive.
  const radar = vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_RADAR,
    vc.STATUS_SRC_RADAR, vc.STATUS_SRC_FORECAST);
  radar.clockOff = true;
  radar.order = 3;
  const demoted = vc.demoteRadarBody(radar);
  assert.notStrictEqual(demoted, radar, 'sanity: the transform cloned');
  assert.equal(demoted.body, vc.BODY_FC);
  assert.equal(demoted.clockOff, true);
  assert.equal(demoted.order, 3);
  assert.ok(!('stripOff' in demoted), 'unset fields stay absent (canonical form)');

  // cloneSpec itself: independent copy, all fields, canonical absence.
  const cloned = vc.cloneSpec(radar);
  assert.notStrictEqual(cloned, radar);
  assert.deepEqual(cloned, radar);

  // ...and the ext word's fields ride every clone too.
  const ext = Object.assign(vc.spec(vc.TIER_NONE, vc.TOP_GRAPH, vc.BODY_RADAR,
    vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_NONE), { topKind: 1, topSize: 3, bodySize: 1, align: 2 });
  assert.deepEqual(vc.cloneSpec(ext), ext);
  const extDemoted = vc.demoteRadarBody(ext);
  assert.deepEqual([extDemoted.topKind, extDemoted.topSize, extDemoted.bodySize, extDemoted.align],
    [1, 3, 1, 2]);
});

// ── Graphless views + Position (custom compiler) ────────────────────────────

/**
 * A one-view custom state.
 * @param {Object} over key overrides
 * @returns {Object} settings state
 */
function customState(over) {
  return Object.assign({
    layoutPreset: 'custom', healthMode: 'off', radarMode: 'graph', viewCount: '1',
    viewTop0: 'cal2', viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'off',
    viewOrder0: 'TACB', viewTopSize0: '3', viewBodySize0: 'fill', viewAlign0: 'clock'
  }, over || {});
}

test('a screen\'s Forecast length rides its view as graphLength, never the wire (docs/adr/0016)', () => {
  const spanHours = require('../../../src/pkjs/weather/domain/forecast-span-hours.js');
  assert.deepEqual(vc.GRAPH_LENGTHS, spanHours.CHOICES.concat(spanHours.DAYS_CHOICES),
    'the stored lengths are forecast-span-hours.js\'s');
  const view = (over) => vc.buildCustomCycle(customState(over))[0];
  assert.equal(view({ viewLength0: '120' }).graphLength, '120');
  assert.equal(view({ viewLength0: '12', viewTop0: 'forecast', viewBody0: 'health', healthMode: 'all' }).graphLength, '12',
    'the top area\'s forecast graph too');
  assert.ok(!('graphLength' in view({})), 'none stored: none on the view');
  assert.ok(!('graphLength' in view({ viewLength0: '' })));
  assert.ok(!('graphLength' in view({ viewLength0: '96' })), 'an unknown length reads as none');
  assert.ok(!('graphLength' in view({ viewLength0: '120', viewBody0: 'none' })), 'no forecast graph, no length');
  // The view word is the same at every length: the watch reads it off the slot's record.
  assert.equal(vc.packWire(view({ viewLength0: '120' })), vc.packWire(view({})));
  // A clone keeps it, and specToKeys writes it back ('' for none).
  assert.equal(vc.cloneSpec(view({ viewLength0: '72' })).graphLength, '72');
  assert.equal(vc.specToKeys([view({ viewLength0: '72' })]).viewLength0, '72');
  assert.equal(vc.specToKeys(vc.buildViewCycle('fullCal', 'all', 'graph', false)).viewLength0, '',
    'a preset\'s screens have none: a stale stored one is cleared as the preset turns custom');
});

test('a screen\'s graph display rides its view as graphDisplay, never the wire (docs/adr/0017)', () => {
  const forecastAxis = require('../../../src/pkjs/forecast-graphs/domain/forecast-axis.js');
  const table = Object.fromEntries(vc.GRAPH_DISPLAY.map((d) => [d.key, d]));
  assert.deepEqual(vc.GRAPH_DISPLAY.map((d) => d.key), [forecastAxis.KEYS.numbers, forecastAxis.KEYS.gridLines,
    forecastAxis.KEYS.gridValues, 'dayNightShading'], 'the graph\'s own keys');
  assert.deepEqual(vc.GRAPH_DISPLAY.map((d) => d.view), ['viewHighLow', 'viewGridLines', 'viewGridValues', 'viewShading']);
  assert.deepEqual(table.forecastAxisNumbers.values, forecastAxis.NUMBERS, 'High and low\'s are forecast-axis.js\'s');
  assert.deepEqual(table.gridValues.values, [forecastAxis.GRID_AUTO].concat(forecastAxis.GRID_PLACES));
  assert.deepEqual(table.gridLines.values, [true, false]);
  assert.deepEqual(table.dayNightShading.values, [true, false]);
  const view = (over) => vc.buildCustomCycle(customState(over))[0];
  assert.deepEqual(view({ viewHighLow0: 'off', viewGridLines0: true, viewGridValues0: 'both', viewShading0: false }).graphDisplay,
    { forecastAxisNumbers: 'off', gridLines: true, gridValues: 'both', dayNightShading: false });
  assert.deepEqual(view({ viewHighLow0: 'graph', viewTop0: 'forecast', viewBody0: 'health', healthMode: 'all' }).graphDisplay,
    { forecastAxisNumbers: 'graph' }, 'the top area\'s forecast graph too, each value on its own');
  assert.ok(!('graphDisplay' in view({})), 'none stored: none on the view');
  assert.ok(!('graphDisplay' in view({ viewHighLow0: '', viewGridLines0: '', viewGridValues0: '', viewShading0: '' })));
  assert.ok(!('graphDisplay' in view({ viewHighLow0: 'beside', viewGridLines0: 'true', viewShading0: 1 })),
    'a value the setting does not take reads as none');
  assert.ok(!('graphDisplay' in view({ viewHighLow0: 'off', viewBody0: 'none' })), 'no forecast graph, no display');
  // The view word is the same with any display: the watch reads it off the slot's record.
  assert.equal(vc.packWire(view({ viewHighLow0: 'off', viewShading0: false })), vc.packWire(view({})));
  // A clone keeps its own copy, and specToKeys writes it back ('' for each value it has none of).
  const own = view({ viewHighLow0: 'off', viewShading0: false });
  const clone = vc.cloneSpec(own);
  assert.deepEqual(clone.graphDisplay, own.graphDisplay);
  clone.graphDisplay.forecastAxisNumbers = 'axis';
  assert.equal(own.graphDisplay.forecastAxisNumbers, 'off', 'never the view\'s own object');
  const keys = vc.specToKeys([own]);
  assert.deepEqual([keys.viewHighLow0, keys.viewGridLines0, keys.viewGridValues0, keys.viewShading0], ['off', '', '', false]);
  const preset = vc.specToKeys(vc.buildViewCycle('fullCal', 'all', 'graph', false));
  assert.deepEqual([preset.viewHighLow0, preset.viewGridLines1, preset.viewShading2], ['', '', ''],
    'a preset\'s screens have none: a stale stored one is cleared as the preset turns custom');
  assert.deepEqual(vc.graphDisplayOf({ viewShading2: true }, 2), { dayNightShading: true });
  assert.equal(vc.graphDisplayOf(null, 0), null);
});

test('specToKeys emits the three new keys per view at their defaults for presets', () => {
  const keys = vc.specToKeys(vc.buildViewCycle('fullCal', 'all', 'graph', false));
  for (let i = 0; i < 3; i++) {
    assert.equal(keys['viewTopSize' + i], '3');
    assert.equal(keys['viewBodySize' + i], 'fill');
    assert.equal(keys['viewAlign' + i], 'clock');
  }
});

test("viewBody 'none' compiles to BODY_NONE and carries its Position", () => {
  const c = vc.buildCustomCycle(customState({ viewBody0: 'none', viewAlign0: 'bottom' }));
  assert.equal(c[0].body, vc.BODY_NONE);
  assert.equal(c[0].align, vc.ALIGN_BOTTOM);
  assert.equal(vc.isStacked(c[0]), true, 'the watch stacks a graphless view');
  assert.equal(vc.packWire(c[0]) >>> 16, 3 << 7, 'align rides the ext word');
  // the Default view may drop its graph too (decided); Clock centred is code 0
  const d = vc.buildCustomCycle(customState({ viewBody0: 'none' }))[0];
  assert.equal(d.body, vc.BODY_NONE);
  assert.ok(!('align' in d), 'Clock centred is the default → absent (canonical)');
  assert.equal(vc.packWire(d), vc.packSpec(d));
});

test('Position is dropped while the graph fills (the watch would ignore it)', () => {
  const c = vc.buildCustomCycle(customState({ viewAlign0: 'bottom' }))[0];
  assert.ok(!('align' in c));
  assert.equal(vc.packWire(c), vc.packSpec(c));
  const bad = vc.buildCustomCycle(customState({ viewBody0: 'none', viewAlign0: 'sideways' }))[0];
  assert.ok(!('align' in bad), 'an unknown Position falls back to the default');
});

test('keys → spec → keys round-trips a graphless view', () => {
  const S = customState({ viewCount: '2', viewTop1: 'none', viewBody1: 'none', viewUpper1: 'weather',
    viewLower1: 'off', viewOrder1: 'TACB', viewClockOff1: false, viewStripOff1: true,
    viewTopSize1: '3', viewBodySize1: 'fill', viewAlign1: 'center' });
  const cycle = vc.buildCustomCycle(S);
  const keys = vc.specToKeys(cycle);
  assert.equal(keys.viewBody1, 'none');
  assert.equal(keys.viewAlign1, 'center');
  const again = vc.buildCustomCycle(Object.assign({}, S, keys));
  assert.deepStrictEqual(again.map(vc.packWire), cycle.map(vc.packWire));
});

test('a flick left with nothing on it compiles to a disabled slot', () => {
  // Flick 1's only element is the Health bar: a status bar like the others, it stays in
  // every health mode (3.0.0) ...
  const S = customState({ viewCount: '2', viewTop1: 'none', viewBody1: 'none', viewUpper1: 'health',
    viewLower1: 'off', viewOrder1: 'TACB', viewClockOff1: true, viewStripOff1: false });
  ['status', 'slot', 'off'].forEach((healthMode) => {
    S.healthMode = healthMode;
    assert.notEqual(vc.buildCustomCycle(S)[1], null, healthMode + ': the Health bar shows');
  });
  // ... and with the bar gone too, nothing is left.
  S.viewUpper1 = 'off';
  const cycle = vc.buildCustomCycle(S);
  assert.equal(cycle.length, 2);
  assert.equal(cycle[1], null, 'nothing left → disabled');
  assert.equal(vc.packWire(cycle[1]), 0, 'sent as 0: the watch skips the slot');
  S.viewUpper1 = 'health';
  // A lone clock, or a lone graph, is still a view.
  S.viewClockOff1 = false;
  assert.notEqual(vc.buildCustomCycle(S)[1], null);
  S.viewClockOff1 = true; S.viewBody1 = 'forecast';
  assert.notEqual(vc.buildCustomCycle(S)[1], null);
});

test('a blob that predates the new keys compiles to ext 0 (the upgrade path)', () => {
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((p) => {
    const S = Object.assign({ layoutPreset: 'custom', healthMode: 'all', radarMode: 'graph' },
      vc.specToKeys(vc.buildViewCycle(p, 'all', 'graph', false)));
    for (let i = 0; i < 3; i++) {
      delete S['viewTopSize' + i]; delete S['viewBodySize' + i]; delete S['viewAlign' + i];
    }
    vc.buildCustomCycle(S).forEach((s) => assert.equal(vc.packWire(s), vc.packSpec(s), p));
  });
});

// ── Graphs in the top area (Phase 2a) ───────────────────────────────────────

test('a forecast or health graph in the top area compiles to top code 3 at tier NONE, kind in the ext', () => {
  const f = vc.buildCustomCycle(customState({ viewTop0: 'forecast', viewBody0: 'health', healthMode: 'all' }))[0];
  assert.equal(f.top, vc.TOP_GRAPH);
  assert.equal(f.tier, vc.TIER_NONE, 'no calendar rows: full date, large-font rows');
  assert.ok(!('topKind' in f), 'forecast is kind 0 → absent (canonical)');
  assert.equal(f.body, vc.BODY_GRAPH);
  assert.equal((vc.packWire(f) >> 6) & 3, 3, 'wire top code 3');
  assert.equal(vc.isStacked(f), true);
  const h = vc.buildCustomCycle(customState({ viewTop0: 'health', healthMode: 'all' }))[0];
  assert.equal(h.topKind, vc.TOP_KIND_HEALTH);
  assert.equal((vc.packExt(h) >> 6) & 1, 1, 'ext bit 6 = health');
});

test('top graphs fold by capability and never duplicate the body\'s graph', () => {
  // health top without healthMode 'all' → the top area empties (not a calendar)
  const h = vc.buildCustomCycle(customState({ viewTop0: 'health', healthMode: 'status' }))[0];
  assert.equal(h.top, vc.TOP_EMPTY);
  assert.equal(h.tier, vc.TIER_NONE);
  // the same kind in both seats: the top keeps it
  assert.equal(vc.buildCustomCycle(customState({ viewTop0: 'forecast', viewBody0: 'forecast' }))[0].body,
    vc.BODY_NONE);
  // a body that FOLDS to the forecast under a forecast top goes empty, not a 2nd forecast
  assert.equal(vc.buildCustomCycle(customState({ viewTop0: 'forecast', viewBody0: 'health',
    healthMode: 'off' }))[0].body, vc.BODY_NONE);
  assert.equal(vc.buildCustomCycle(customState({ viewTop0: 'forecast', viewBody0: 'radar',
    radarMode: 'status' }))[0].body, vc.BODY_NONE);
  // a health top with a forecast body is the two-graph view
  const two = vc.buildCustomCycle(customState({ viewTop0: 'health', viewBody0: 'forecast', healthMode: 'all' }))[0];
  assert.equal(two.top, vc.TOP_GRAPH);
  assert.equal(two.body, vc.BODY_FC);
});

test('keys → spec → keys round-trips both top graphs', () => {
  ['forecast', 'health'].forEach((top) => {
    const S = customState({ viewTop0: top, viewBody0: top === 'forecast' ? 'health' : 'forecast',
      healthMode: 'all' });
    const cycle = vc.buildCustomCycle(S);
    const keys = vc.specToKeys(cycle);
    assert.equal(keys.viewTop0, top);
    assert.deepStrictEqual(vc.buildCustomCycle(Object.assign({}, S, keys)).map(vc.packWire),
      cycle.map(vc.packWire));
  });
});

// ── Sizes (Phase 2b) ─────────────────────────────────────────────────────────

test('sizes compile to canonical codes: seat defaults absent, forecast never 2 rows, one fill', () => {
  const top = (over) => vc.buildCustomCycle(customState(Object.assign({ healthMode: 'all', radarMode: 'graph' }, over)))[0];
  assert.equal(top({ viewTop0: 'radar', viewTopSize0: '4' }).topSize, vc.SIZE_4);
  assert.equal(top({ viewTop0: 'health', viewTopSize0: '2' }).topSize, vc.SIZE_2, 'health may take 2 rows');
  assert.ok(!('topSize' in top({ viewTop0: 'forecast', viewTopSize0: '2', viewBody0: 'health' })),
    'a forecast top asked for 2 rows compiles to 3 = its default');
  assert.equal(top({ viewBodySize0: '2' }).bodySize, vc.SIZE_3, 'a forecast body: 2 → 3 rows');
  assert.equal(top({ viewBody0: 'health', viewBodySize0: '2' }).bodySize, vc.SIZE_2);
  assert.ok(!('topSize' in top({ viewTop0: 'cal3', viewTopSize0: '2' })), 'a stale size on a calendar top → 0');
  assert.ok(!('bodySize' in top({ viewBody0: 'none', viewBodySize0: '4' })), 'no body, no size');
  assert.ok(!('bodySize' in top({ viewBodySize0: 'fill' })), 'fill is the body default');
  const both = top({ viewTop0: 'radar', viewTopSize0: 'fill', viewBodySize0: 'fill' });
  assert.ok(!('topSize' in both), 'both fill → the body fills, the top takes its 3-row default');
  const fillTop = top({ viewTop0: 'radar', viewTopSize0: 'fill', viewBodySize0: '3', viewAlign0: 'bottom' });
  assert.equal(fillTop.topSize, vc.SIZE_FILL);
  assert.ok(!('align' in fillTop), 'the top fills: no alignment');
  const sized = top({ viewBodySize0: '3', viewAlign0: 'bottom' });
  assert.equal(sized.align, vc.ALIGN_BOTTOM, 'a sized body leaves slack: alignment applies');
  assert.equal(vc.isStacked(sized), true);
});

test('stackFits mirrors the watch arithmetic (spec cases, both screen families)', () => {
  const view = (over) => vc.buildCustomCycle(customState(Object.assign({ healthMode: 'all',
    radarMode: 'graph', viewOrder0: 'TCAB' }, over)))[0];
  const B = view({ viewTop0: 'cal2', viewBody0: 'none' });
  const C = view({ viewTop0: 'health', viewBody0: 'forecast' });
  const D = view({ viewTop0: 'forecast', viewTopSize0: '4', viewBody0: 'health' });
  const cal3 = view({ viewTop0: 'cal3', viewBody0: 'forecast' });
  const over = view({ viewTop0: 'forecast', viewTopSize0: '4', viewBody0: 'health', viewBodySize0: '4',
    viewLower0: 'radar' });
  [B, C, cal3].forEach((s) => {
    assert.deepEqual(vc.stackFits(s, 'basalt'), { fits: true, over: 0 });
    assert.deepEqual(vc.stackFits(s, 'emery'), { fits: true, over: 0 });
    assert.equal(vc.stackFits(s, '').fits, true);
  });
  // D + a row fits on the fullCal seats: 60 + 45 + 14 (the row rests on the graph in the
  // reserve) + a 2-row fill floor = 149 of 155 (emery 194 of 202).
  assert.deepEqual(vc.stackFits(D, 'basalt'), { fits: true, over: 0 });
  assert.deepEqual(vc.stackFits(D, 'emery'), { fits: true, over: 0 });
  // ...a second row does not: 169 of 155, 214 of 202; an unknown watch takes the worse.
  const D2 = view({ viewTop0: 'forecast', viewTopSize0: '4', viewBody0: 'health', viewLower0: 'radar' });
  assert.deepEqual(vc.stackFits(D2, 'basalt'), { fits: false, over: 14 });
  assert.deepEqual(vc.stackFits(D2, 'emery'), { fits: false, over: 12 });
  assert.deepEqual(vc.stackFits(D2, ''), { fits: false, over: 14 });
  // The C golden's overflow clamp (sz10): 4-row top + clock + two rows + 4-row body →
  // the body gets 16 of its 60 px on the 144 px watch = 44 px too tall.
  assert.equal(vc.stackFits(over, 'basalt').over, 44);
  assert.deepEqual(vc.stackFits(null, 'emery'), { fits: true, over: 0 });
});

test('stackFits: legacy-order views always fit; the watch\'s no-data fallbacks are budgeted', () => {
  const view = (over) => vc.buildCustomCycle(customState(Object.assign({ healthMode: 'all',
    radarMode: 'graph' }, over)))[0];
  // cal3 + two status bars at the legacy order, graph filling: the watch draws it
  // with a 31 px graph and cuts nothing (it used to read "too tall by 8 px").
  const legacy = view({ viewTop0: 'cal3', viewLower0: 'health' });
  assert.equal(vc.isStacked(legacy), false);
  ['basalt', 'emery', ''].forEach((p) => assert.deepEqual(vc.stackFits(legacy, p), { fits: true, over: 0 }));
  // The budget is exact: every data state laid out as the watch folds it (resolveForFit).
  // A 2-row radar top + weather/radar rows + a 2-row health graph needs 150 of 155 with all
  // data, but without health the graph becomes a 3-row forecast: 165 — refused.
  const h2 = view({ viewTop0: 'radar', viewTopSize0: '2', viewBody0: 'health', viewBodySize0: '2',
    viewLower0: 'radar', viewOrder0: 'TABC' });
  assert.equal(vc.stackNeed(vc.resolveForFit(h2, true, true), 0).need, 150);
  assert.equal(vc.stackNeed(vc.resolveForFit(h2, true, false), 0).need, 165);
  assert.deepEqual(vc.stackFits(h2, 'basalt'), { fits: false, over: 10 });
  // The Health bar stays without health data (3.0.0: a status bar like the others), so it
  // is budgeted in the health-less fold too: cal3 + a weather and a health row over a 2-row
  // health graph needs 149 with health, 164 without (the graph becomes a 3-row forecast and
  // the row stays) — refused.
  const healthBar = view({ viewTop0: 'cal3', viewBody0: 'health', viewBodySize0: '2',
    viewLower0: 'health', viewOrder0: 'TACB' });
  assert.equal(vc.resolveForFit(healthBar, true, false).statusLower, vc.STATUS_SRC_HEALTH, 'the bar is kept');
  assert.equal(vc.stackNeed(vc.resolveForFit(healthBar, true, true), 0).need, 149);
  assert.equal(vc.stackNeed(vc.resolveForFit(healthBar, true, false), 0).need, 164);
  assert.deepEqual(vc.stackFits(healthBar, 'basalt'), { fits: false, over: 9 });
  // A filling radar top folds to the calendar without radar data (the watch's
  // CALENDAR fold): 150 as the calendar, 137 at the radar's fill floor — it fits both ways.
  const rf = view({ viewTop0: 'radar', viewTopSize0: 'fill', viewBodySize0: '4', viewUpper0: 'off',
    viewLower0: 'off', viewOrder0: 'TCAB' });
  assert.equal(vc.resolveForFit(rf, false, true).top, vc.TOP_CAL);
  assert.equal(vc.stackNeed(vc.resolveForFit(rf, false, true), 0).need, 150);
  assert.equal(vc.stackNeed(vc.resolveForFit(rf, true, true), 0).need, 137);
  assert.deepEqual(vc.stackFits(rf, 'basalt'), { fits: true, over: 0 });
  // The Radar bar stays without radar data, so it is budgeted in the calendar fold too:
  // the same view with the bar under the clock needs 164 there (151 with the radar).
  const rfBar = view({ viewTop0: 'radar', viewTopSize0: 'fill', viewBodySize0: '4', viewUpper0: 'off',
    viewLower0: 'radar', viewOrder0: 'TCAB' });
  assert.equal(vc.resolveForFit(rfBar, false, true).statusLower, vc.STATUS_SRC_RADAR, 'the bar is kept');
  assert.equal(vc.stackNeed(vc.resolveForFit(rfBar, false, true), 0).need, 164);
  assert.equal(vc.stackNeed(vc.resolveForFit(rfBar, true, true), 0).need, 151);
  assert.deepEqual(vc.stackFits(rfBar, 'basalt'), { fits: false, over: 9 });
  // Every state of every sizable shape is checked against the watch itself by
  // scripts/check-fit-lockstep.js (run from scripts/test-c.sh).
});

test('a 2-row radar top without the radar chart compiles to the 2-row calendar (same height)', () => {
  const c = vc.buildCustomCycle(customState({ viewTop0: 'radar', viewTopSize0: '2', radarMode: 'status' }))[0];
  assert.equal(c.top, vc.TOP_CAL);
  assert.equal(c.tier, vc.TIER_COMPACT);
  const c4 = vc.buildCustomCycle(customState({ viewTop0: 'radar', viewTopSize0: '4', radarMode: 'status' }))[0];
  assert.equal(c4.tier, vc.TIER_FULL);
});

test('the fit table is the C engine\'s geometry', () => {
  const P = vc.FIT_PX;
  [0, 1].forEach((f) => {
    assert.equal(P.cal2[f], 2 * P.row[f], 'cal2 = 2 rows');
    assert.equal(P.cal3[f], 3 * P.row[f], 'cal3 = 3 rows');
    assert.equal(P.clock[f], P.cal3[f], 'the clock band = the 3-row calendar (45 : 45 weights)');
  });
  assert.deepEqual([P.availStrip[0], P.availNoStrip[0]], [168 - 13, 168 - 0], '144: floor - cursor start');
  assert.deepEqual([P.availStrip[1], P.availNoStrip[1]], [224 - 22, 224 - 2], 'emery: floor - cursor start');
  assert.equal(P.tail, undefined, 'N-row bands carry the graph tail inside their rows');
  assert.deepEqual(P.statusLarge, [17, 21], 'STATUS_LARGE_BAND_H');
  assert.deepEqual(P.gap, [3, 1], 'STATUS_FORECAST_CLEARANCE');
  assert.deepEqual(P.reserve, [14, 14], 'WEATHER_STATUS_HEIGHT (fullCal row slot)');
  assert.deepEqual(P.noneRow, [22, 30], 'NONE_STATUS_HEIGHT');
  assert.deepEqual(P.slide, [2, 1], 'the calendar seat on the strip ink, minus the reserve');
  // Every number is also checked shape by shape against the C engine:
  // scripts/check-fit-lockstep.js (run by scripts/test-c.sh).
});

// ── The ext word (high half of CLAY_VIEW_n) ──────────────────────────────────

/**
 * A custom spec with the given ext fields on a stripless compact base.
 * @param {Object} over spec overrides
 * @returns {Object} spec
 */
function extSpec(over) {
  return Object.assign(vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC,
    vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_NONE), over);
}

test('packExt bit layout: bodySize 0-2, topSize 3-5, topKind 6, align 7-8', () => {
  assert.equal(vc.packExt(null), 0);
  assert.equal(vc.packExt(extSpec({})), 0, 'no fields → 0');
  assert.equal(vc.packExt(extSpec({ bodySize: vc.SIZE_4 })), 3);
  assert.equal(vc.packExt(extSpec({ body: vc.BODY_NONE, align: vc.ALIGN_BOTTOM })), 3 << 7);
  const g = extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH, topKind: 1, topSize: vc.SIZE_4,
    bodySize: vc.SIZE_2 });
  assert.equal(vc.packExt(g), 1 | (3 << 3) | (1 << 6));
  const all = extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH, topKind: 1, topSize: vc.SIZE_2,
    body: vc.BODY_NONE, align: vc.ALIGN_CENTER });
  assert.equal(vc.packExt(all), (1 << 3) | (1 << 6) | (2 << 7));
  assert.ok(vc.packExt(all) < 0x8000, 'bit 15 of the ext stays clear');
});

test('packWire = packSpec in the low half + packExt in the high half; unpackWire inverts it', () => {
  const cases = [
    extSpec({}),
    extSpec({ body: vc.BODY_NONE, align: vc.ALIGN_TOP, stripOff: true, order: 11 }),
    extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH, topKind: 1, topSize: vc.SIZE_FILL,
      body: vc.BODY_NONE, clockOff: true, order: 8 }),
    extSpec({ tier: vc.TIER_FULL, top: vc.TOP_RADAR, topSize: vc.SIZE_2, bodySize: vc.SIZE_4,
      align: vc.ALIGN_BOTTOM }),
  ];
  cases.forEach((s) => {
    const w = vc.packWire(s);
    assert.equal(w & 0xFFFF, vc.packSpec(s));
    assert.equal(Math.floor(w / 65536), vc.packExt(s));
    assert.ok(w >= 0 && w < 0x80000000, 'a positive int32 (bit 31 clear)');
    assert.equal(w >>> 31, 0);
    assert.equal(vc.packWire(vc.unpackWire(w)), w, 'round trip');
  });
  assert.equal(vc.unpackWire(0), null);
  assert.equal(vc.unpackWire(5 << 16), null, 'a zero low half is a disabled slot whatever the ext says');
});

test('the ext packs NORMALISED, exactly as the watch applies it', () => {
  // explicit fill on the body / 3 rows on a top are the seat defaults → 0
  assert.equal(vc.packExt(extSpec({ bodySize: vc.SIZE_FILL })), 0);
  assert.equal(vc.packExt(extSpec({ tier: vc.TIER_FULL, top: vc.TOP_RADAR, topSize: vc.SIZE_3 })), 0);
  // sizes on a calendar top, on an absent body; topKind on a non-graph top → dropped
  assert.equal(vc.packExt(extSpec({ topSize: vc.SIZE_4 })), 0, 'calendar tops take no size');
  assert.equal(vc.packExt(extSpec({ body: vc.BODY_NONE, bodySize: vc.SIZE_4 })) & 7, 0);
  assert.equal(vc.packExt(extSpec({ topKind: 1 })), 0, 'topKind only on a graph top');
  // out-of-range sizes → 0
  assert.equal(vc.packExt(extSpec({ bodySize: 6 })), 0);
  // one fill per view: a fill top under a filling body → the body fills
  const both = extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH, topSize: vc.SIZE_FILL });
  assert.equal((vc.packExt(both) >> 3) & 7, 0, 'both-fill → the top takes its default');
  // align only while nothing fills
  assert.equal(vc.packExt(extSpec({ align: vc.ALIGN_BOTTOM })), 0, 'the body fills → no align');
  assert.equal(vc.packExt(extSpec({ bodySize: vc.SIZE_2, align: vc.ALIGN_BOTTOM })) >> 7, 3,
    'a sized body leaves slack → align kept');
});

test('hasFill: the default body fills; a sized body or none leaves slack unless the top fills', () => {
  assert.equal(vc.hasFill(extSpec({})), true);
  assert.equal(vc.hasFill(extSpec({ bodySize: vc.SIZE_3 })), false);
  assert.equal(vc.hasFill(extSpec({ body: vc.BODY_NONE })), false);
  assert.equal(vc.hasFill(extSpec({ body: vc.BODY_NONE, tier: vc.TIER_FULL, top: vc.TOP_RADAR,
    topSize: vc.SIZE_FILL })), true);
  assert.equal(vc.hasFill(extSpec({ body: vc.BODY_NONE, topSize: vc.SIZE_FILL })), false,
    'a calendar top never fills');
});

test('isStacked covers the new shapes: no body, a top graph, a non-default size', () => {
  assert.equal(vc.isStacked(extSpec({ body: vc.BODY_NONE })), true);
  assert.equal(vc.isStacked(extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH })), true);
  assert.equal(vc.isStacked(extSpec({ bodySize: vc.SIZE_2 })), true);
  assert.equal(vc.isStacked(extSpec({ tier: vc.TIER_FULL, top: vc.TOP_RADAR, topSize: vc.SIZE_4 })), true);
  // defaults that normalise away do NOT dispatch (the watch applies the same rule)
  assert.equal(vc.isStacked(extSpec({ bodySize: vc.SIZE_FILL })), false);
  assert.equal(vc.isStacked(extSpec({ tier: vc.TIER_FULL, top: vc.TOP_RADAR, topSize: vc.SIZE_3 })), false);
  assert.equal(vc.isStacked(extSpec({ topSize: vc.SIZE_4 })), false, 'a calendar top takes no size');
  assert.equal(vc.isStacked(extSpec({ align: vc.ALIGN_BOTTOM })), false, 'align alone never dispatches');
});

// The capability gate table — THE single source: buildCustomCycle folds by it, and the
// modes the screens work out (screens.js deriveModes) unlock what they hold.
test('capabilities: mode lists pinned, booleans derived per seat kind', () => {
  assert.deepEqual(vc.RADAR_CHART_MODES, ['graph']);
  assert.deepEqual(vc.RADAR_ROW_MODES, ['status', 'graph']);
  assert.deepEqual(vc.HEALTH_ROW_MODES, ['status', 'all']);
  assert.deepEqual(vc.HEALTH_BODY_MODES, ['all']);
  // The status bars have no seat here: a custom view keeps them in every mode (3.0.0).
  assert.deepEqual(vc.capabilities({ radarMode: 'graph', healthMode: 'all' }),
    { radarChart: true, healthBody: true });
  assert.deepEqual(vc.capabilities({ radarMode: 'status', healthMode: 'status' }),
    { radarChart: false, healthBody: false });
  assert.deepEqual(vc.capabilities({ radarMode: 'countdown', healthMode: 'slot' }),
    { radarChart: false, healthBody: false },
    'countdown shows no radar view; slot draws no health graph');
  assert.deepEqual(vc.capabilities({ radarMode: 'off', healthMode: 'off' }),
    { radarChart: false, healthBody: false });
  assert.deepEqual(vc.capabilities({}),
    { radarChart: false, healthBody: false },
    'absent modes gate closed');
  assert.deepEqual(vc.capabilities(null), vc.capabilities({}), 'null state is safe');
});

test('buildCustomCycle folds seats exactly per capabilities() (spot check)', () => {
  // radarMode 'status': the radar ROW survives, the radar CHART seats fold away.
  const S = {
    viewCount: '1', radarMode: 'status', healthMode: 'off',
    viewTop0: 'radar', viewBody0: 'radar', viewUpper0: 'radar', viewLower0: 'off',
    viewOrder0: 'TACB',
  };
  const s = vc.buildCustomCycle(S)[0];
  assert.equal(s.top, vc.TOP_CAL, 'top radar seat folds to the calendar');
  assert.equal(s.body, vc.BODY_FC, 'radar body folds to the forecast');
  assert.equal(s.statusUpper, vc.STATUS_SRC_RADAR, 'the radar status ROW survives');
});

// "Weather only": the Miami radar-flick look as a preset — no top bar, the rain radar on
// top, clock, weather row, filling graph; health flicks are No calendar's.
test('weatherOnly: no top bar, radar on top, clock then weather row; health flicks from noCal', () => {
  const g = vc.buildViewCycle('weatherOnly', 'off', 'graph');
  assert.equal(g.length, 1, 'the radar is in the Default view: no radar flick');
  assert.equal(g[0].top, vc.TOP_RADAR);
  assert.equal(g[0].tier, vc.TIER_FULL, 'a 3-row radar');
  assert.equal(g[0].stripOff, true, 'no top bar');
  assert.equal(g[0].body, vc.BODY_FC);
  assert.equal(g[0].statusUpper, vc.STATUS_SRC_FORECAST);
  assert.equal(g[0].order, 1, 'drawn literally: radar, clock, weather row (T C A B)');
  assert.equal(vc.packWire(g[0]) >>> 0, 0x1B84, 'the Miami flick view with its top bar off');
  assert.deepEqual(vc.stackFits(g[0], ''), { fits: true, over: 0 });
  // Radar as a status row: no chart, the radar row under the weather row.
  const st = vc.buildViewCycle('weatherOnly', 'off', 'status')[0];
  assert.equal(st.top, vc.TOP_EMPTY);
  assert.deepEqual([st.statusUpper, st.statusLower], [vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_RADAR]);
  assert.equal(st.stripOff, true);
  // No radar view at all: clock, weather row, graph.
  const off = vc.buildViewCycle('weatherOnly', 'off', 'off')[0];
  assert.deepEqual([off.top, off.statusLower, off.stripOff], [vc.TOP_EMPTY, vc.STATUS_SRC_NONE, true]);
  // Countdown mode: the "Rain in X′" countdown lives in the top bar, so the Default view
  // keeps it — No calendar's Default view.
  const cd = vc.buildViewCycle('weatherOnly', 'off', 'countdown');
  assert.equal(cd[0].stripOff, undefined, 'countdown keeps the top bar');
  assert.deepEqual(cd.map(vc.packWire), vc.buildViewCycle('noCal', 'off', 'off').map(vc.packWire));
  // aplite has no radar and no view without top bar: a stored Weather only runs (and
  // previews) as the Compact calendar its settings radio shows.
  assert.equal(vc.presetKeyFor({ layoutPreset: 'weatherOnly' }, { platform: 'aplite' }), 'compactCal');
  assert.equal(vc.presetKeyFor({ layoutPreset: 'weatherOnly' }, { platform: 'basalt' }), 'weatherOnly');
  assert.equal(vc.presetKeyFor({ layoutPreset: 'weatherOnly' }, null), 'weatherOnly', 'unknown platform: capable');
  // Health flicks are No calendar's, whatever the radar.
  ['status', 'all'].forEach((h) => {
    const wo = vc.buildViewCycle('weatherOnly', h, 'graph').slice(1).map(vc.packWire);
    const nc = vc.buildViewCycle('noCal', h, 'off').slice(1).map(vc.packWire);
    assert.deepEqual(wo, nc, 'health ' + h);
  });
  assert.equal(vc.resolvePresetKey({ layoutPreset: 'weatherOnly' }), 'weatherOnly');
});

test('resolveViewCycle: custom compiles the view keys, except on aplite; presets fold per watch', () => {
  const custom = { layoutPreset: 'custom', viewCount: '2', viewTop0: 'none', viewBody0: 'forecast',
    viewUpper0: 'weather', viewLower0: 'off', viewStripOff0: true, viewTop1: 'cal', viewBody1: 'radar',
    radarMode: 'graph', healthMode: 'off' };
  assert.deepEqual(vc.resolveViewCycle(custom, { platform: 'basalt' }), vc.buildCustomCycle(custom));
  assert.deepEqual(vc.resolveViewCycle(custom, null), vc.buildCustomCycle(custom), 'unknown platform: custom-capable');
  assert.deepEqual(vc.resolveViewCycle(custom, { platform: 'aplite' }), vc.buildViewCycle('compactCal', 'off', 'graph', false),
    'aplite folds custom to compactCal');
  const wo = { layoutPreset: 'weatherOnly', radarMode: 'status', healthMode: 'all' };
  assert.deepEqual(vc.resolveViewCycle(wo, { platform: 'emery' }), vc.buildViewCycle('weatherOnly', 'all', 'status', false));
  assert.deepEqual(vc.resolveViewCycle(wo, { platform: 'aplite' }), vc.buildViewCycle('compactCal', 'all', 'status', false));
  // Absent modes read healthMode off and radarMode graph; no settings at all is compactCal.
  assert.deepEqual(vc.resolveViewCycle({ layoutPreset: 'compactCal', swapClockStatus: 1 }),
    vc.buildViewCycle('compactCal', 'off', 'graph', true));
  assert.deepEqual(vc.resolveViewCycle(null), vc.buildViewCycle('compactCal', 'off', 'graph', false));
});

// stackSeats is the walk stackNeed sums (the Watchface tab's watch draws its seats): every
// stack's need is its lead under the top bar plus each band's rows and the clearance it owes
// the next, and exactly the band that fills is marked so.
test('stackSeats: the seats stackNeed sums, the filling band marked', () => {
  const specs = [];
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((preset) => {
    vc.resolveViewCycle({ layoutPreset: preset, radarMode: 'graph', healthMode: 'all' },
      { platform: 'basalt', color: true, health: true }).forEach((s) => { if (s) { specs.push(s); } });
  });
  // Every stacked order over a three-row top, the clock, two rows and a sized body.
  for (let order = 0; order < vc.STACK_ORDERS.length; order++) {
    specs.push(Object.assign(vc.cloneSpec(vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC,
      vc.STATUS_SRC_HEALTH, vc.STATUS_SRC_FORECAST)), { order: order }));
  }
  specs.forEach((s, i) => {
    [0, 1].forEach((f) => {
      const st = vc.stackSeats(s, f), need = vc.stackNeed(s, f);
      const sum = st.seats.reduce((n, seat) => n + seat.pitch + seat.gap, st.lead);
      assert.equal(sum, need.need, 'spec ' + i + ' family ' + f + ': the seats sum to the need');
      assert.equal(st.need, need.need);
      assert.equal(st.avail, need.avail);
      assert.equal(st.seats[st.seats.length - 1].gap, 0, 'the last band owes nothing');
      assert.ok(st.seats.filter((seat) => seat.fill).length <= 1, 'one band fills at most');
    });
  });
  const compact = vc.stackSeats(vc.cloneSpec(Object.assign(vc.spec(vc.TIER_COMPACT, vc.TOP_CAL, vc.BODY_FC,
    vc.STATUS_SRC_FORECAST, vc.STATUS_SRC_NONE), { order: 0 })), 0);
  assert.deepEqual(compact.seats.map((seat) => seat.band + seat.pitch + (seat.fill ? 'F' : '')),
    ['T30', 'A15', 'C45', 'G45F'], 'compactCal: the 2-row calendar, its freed row, the clock, the filling forecast');
});

test('packExt: the graph style rides bits 9-10, only on a view with a forecast graph', () => {
  assert.equal(vc.packExt(extSpec({ graphStyle: 2 })), 2 << 9);
  assert.equal(vc.packExt(extSpec({ graphStyle: 1, bodySize: vc.SIZE_4 })), 3 | (1 << 9));
  const topForecast = extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH,
    topKind: vc.TOP_KIND_FORECAST, body: vc.BODY_NONE, graphStyle: 1 });
  assert.equal(vc.packExt(topForecast) >> 9, 1, 'a forecast graph in the top band');
  assert.equal(vc.packExt(extSpec({ body: vc.BODY_GRAPH, graphStyle: 2 })) >> 9, 0,
    'a health graph body draws no forecast');
  assert.equal(vc.packExt(extSpec({ body: vc.BODY_NONE, graphStyle: 2 })) >> 9, 0, 'no graph');
  assert.equal(vc.packExt(extSpec({ tier: vc.TIER_NONE, top: vc.TOP_GRAPH,
    topKind: vc.TOP_KIND_HEALTH, body: vc.BODY_NONE, graphStyle: 2 })) >> 9, 0,
    'a health top graph');
  assert.equal(vc.packExt(extSpec({ graphStyle: 3 })), 0, 'code 3 is no style');
  assert.ok(vc.packExt(extSpec({ graphStyle: 2, bodySize: vc.SIZE_2, align: vc.ALIGN_BOTTOM }))
    < 0x800, 'bits 11-15 stay clear');
  const w = vc.packWire(extSpec({ graphStyle: 2, stripOff: true }));
  assert.equal(vc.unpackWire(w).graphStyle, 2);
  assert.equal(vc.packWire(vc.unpackWire(w)), w, 'round trip');
  assert.equal(vc.unpackWire(vc.packSpec(extSpec({})) + (3 << 9) * 65536).graphStyle, undefined,
    'code 3 reads as the first style, as on the watch');
  assert.equal(vc.cloneSpec(extSpec({ graphStyle: 1 })).graphStyle, 1, 'cloneSpec keeps it');
  assert.equal(vc.unpackWire(vc.packWire(extSpec({ body: vc.BODY_NONE, graphStyle: 2 })))
    .graphStyle, undefined, 'dropped where no forecast graph is');
  assert.equal(vc.packExt(extSpec({})), 0, 'no style → the word every watch had');
});

// Daily summary (Pebble Time 2, docs/adr/0015): a band of the stack, fixed before a walk slot from
// its place (placeDaily, the watch's view_spec_place_daily), sized by its look (daily_summary.h
// daily_summary_h) and joined to a forecast graph beside it (dailyJoin); it rides
// CLAY_DAILY_SUMMARY, never the view word. scripts/check-fit-lockstep.js holds all of it to the
// watch's engine shape by shape.
test('placeDaily: the walk slot it stands before, from 1 + the bands above it, and the view word untouched', () => {
  const noTop = () => extSpec({ tier: vc.TIER_NONE, top: vc.TOP_EMPTY });
  // No top area, the clock, the Forecast bar, the forecast graph: a NONE view walks T C A B.
  assert.equal(vc.placeDaily(noTop(), 1, 13).daily, 2, 'first: before the clock');
  assert.equal(vc.placeDaily(noTop(), 3, 13).daily, 5, 'before the graph');
  assert.equal(vc.placeDaily(noTop(), 4, 13).daily, 6, 'after the graph');
  assert.equal(vc.placeDaily(noTop(), 6, 13).daily, 6, 'past every band');
  const s = vc.placeDaily(noTop(), 2, 11);
  assert.deepEqual([s.daily, s.dailyLook, s.order], [3, 11, 1], 'its look kept, its legacy order made its own');
  assert.equal(vc.dailyPlace(s), 2, 'dailyPlace reads the place back');
  assert.equal(vc.placeDaily(s, 0, 11).daily, undefined, 'place 0: none');
  // A compact calendar's legacy order is code 0: it keeps it.
  const cal = vc.placeDaily(extSpec({}), 2, 13);
  assert.deepEqual([cal.daily, cal.order], [2, undefined], 'after the calendar, before the Forecast bar (T A C B)');
  assert.ok(vc.isStacked(cal), 'a view with it stacks its walk literally');
  // The view word carries none of it: bits 13-15 stay clear.
  assert.equal(vc.packExt(cal), 0);
  assert.equal(vc.cloneSpec(cal).dailyLook, 13, 'cloneSpec keeps the look');
  assert.equal(vc.resolveForFit(cal, true, true).daily, 2, 'the fit check keeps its slot');
});

test('dailyJoin: right over or right under the forecast graph, the body\'s or a top graph\'s', () => {
  const at = (over, place) => vc.placeDaily(extSpec(Object.assign({ tier: vc.TIER_NONE, top: vc.TOP_EMPTY }, over)), place, 13);
  assert.equal(vc.dailyJoin(at({}, 3)), vc.DAILY_JOIN_OVER);
  assert.equal(vc.dailyJoin(at({}, 4)), vc.DAILY_JOIN_UNDER);
  assert.equal(vc.dailyJoin(at({}, 2)), vc.DAILY_JOIN_NONE, 'between the clock and the bar');
  assert.equal(vc.dailyJoin(at({ body: vc.BODY_GRAPH }, 4)), vc.DAILY_JOIN_NONE, 'under the health graph');
  assert.equal(vc.dailyJoin(at({ body: vc.BODY_RADAR }, 3)), vc.DAILY_JOIN_NONE, 'over the radar');
  const top = at({ top: vc.TOP_GRAPH, body: vc.BODY_NONE, order: 1 }, 2);
  assert.equal(vc.dailyJoin(top), vc.DAILY_JOIN_UNDER, 'under a forecast graph in the top band');
  assert.equal(vc.dailyJoin(Object.assign({}, top, { topKind: vc.TOP_KIND_HEALTH })), vc.DAILY_JOIN_NONE);
  // The radar folded to the forecast without radar data: the slot stays, and it joins.
  assert.equal(vc.dailyJoin(vc.resolveForFit(at({ body: vc.BODY_RADAR }, 3), false, true)), vc.DAILY_JOIN_OVER);
  assert.equal(vc.dailyJoin(null), vc.DAILY_JOIN_NONE);
});

test('dailySummaryH: the heights ADR 0015 names, in Gothic 24', () => {
  const icons = vc.DAILY_LOOK_ICONS, noWd = vc.DAILY_LOOK_NO_WD;
  assert.equal(vc.dailySummaryH(5 | icons), 55, '5 days with icons');
  assert.equal(vc.dailySummaryH(5), 35, 'icons off');
  assert.equal(vc.dailySummaryH(5 | icons | noWd), 38, 'Weekdays off');
  assert.equal(vc.dailySummaryH(5 | noWd), 18, 'the numbers alone');
  // 3 days: the weekday over the icon and the numbers side by side.
  assert.equal(vc.dailySummaryH(3 | icons), 38, '3 days, the weekday over the icon beside the numbers');
  assert.equal(vc.dailySummaryH(3), 35, 'icons off: as 5 days');
  assert.equal(vc.dailySummaryH(3 | icons | noWd), 21, 'Weekdays off: the icon beside the numbers');
  assert.equal(vc.dailySummaryH(3 | noWd), 18);
  assert.equal(vc.dailySummaryH(5 | icons | vc.DAILY_LOOK_STACKED), 55,
    'every high over its low beside the icon, counted as Bold values counts it');
  assert.equal(vc.dailySummaryH(5 | icons | vc.DAILY_LOOK_SMALL), 53, '15 px icons');
  assert.equal(vc.dailyLook({}), 5 | icons, 'the default look: 5 days with icons and weekdays');
});

test('Stack high and low: a screen\'s own, on only when stored true, counted and written back with its look', () => {
  const icons = vc.DAILY_LOOK_ICONS, stacked = vc.DAILY_LOOK_STACKED;
  assert.equal(vc.dailyStackOf({}, 0), false, 'off on a new install');
  assert.equal(vc.dailyStackOf(null, 0), false);
  assert.equal(vc.dailyStackOf({ viewDailyStack2: true }, 2), true);
  assert.equal(vc.dailyLookOf({ viewDailyStack0: true }, 0), 5 | icons | stacked);
  assert.equal(vc.dailyLookOf({ viewDailyStack0: true }, 1), 5 | icons, 'each screen its own');
  assert.equal(vc.dailyLookOf({ viewDailyStack1: true, viewDailyDays1: '3', viewDailyWeekdays1: false }, 1),
    3 | icons | stacked | vc.DAILY_LOOK_NO_WD);
  // The heights a stacked screen counts: with the icons what Bold values counts, 55 px at 5 days
  // with the weekdays (the owner, 19 Dec: the icon beside each high over its low, Bold or not).
  assert.deepEqual([5 | icons | stacked, 5 | icons | stacked | vc.DAILY_LOOK_NO_WD, 3 | icons | stacked, 5 | stacked]
    .map(vc.dailySummaryH), [55, 38, 52, 52]);
  // specToKeys writes it back with the screen's other Daily summary keys.
  const S = { layoutPreset: 'custom', viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast', viewDaily0: '1',
    viewTop1: 'none', viewBody1: 'forecast', viewDaily1: '0', viewDailyStack1: true };
  const keys = vc.specToKeys(vc.buildCustomCycle(S, null, { platform: 'emery', graphStyles: true }));
  assert.deepEqual([keys.viewDailyStack0, keys.viewDailyStack1], [false, true]);
});

test('Daily summary in the fit check: a band at its height, flush over the graph, its gap under it, emery only', () => {
  const s = vc.placeDaily(extSpec({ tier: vc.TIER_NONE, top: vc.TOP_EMPTY }), 1, 13);
  const seats = vc.stackSeats(s, 1).seats.map((seat) => seat.band + seat.pitch);
  assert.deepEqual(seats.slice(0, 1), ['D56'], 'the default look, 55 px, slid onto the Watch bar\'s ink');
  s.dailyLook = 5;
  assert.equal(vc.stackSeats(s, 1).seats[0].pitch, 36, 'icons off: 35 px');
  assert.equal(vc.stackSeats(s, 0).seats[0].band, 'C', 'the 144 px watches have none');
  assert.equal(vc.stackNeed(s, 1).need + 20, vc.stackNeed(Object.assign({}, s, { dailyLook: 13 }), 1).need);
  const over = vc.stackSeats(vc.placeDaily(extSpec({ tier: vc.TIER_NONE, top: vc.TOP_EMPTY }), 3, 13), 1).seats;
  assert.deepEqual(over.slice(-2).map((x) => [x.band, x.gap]), [['D', 0], ['G', 0]], 'flush on the graph');
  const underSpec = vc.placeDaily(extSpec({ tier: vc.TIER_NONE, top: vc.TOP_EMPTY }), 4, 13);
  const under = vc.stackSeats(underSpec, 1).seats;
  assert.deepEqual(under.slice(-2).map((x) => [x.band, x.pitch, x.gap]), [['G', 40, 0], ['D', 55 + 4, 0]],
    'the graph at its floor, 2 rows on the Pebble Time 2, then its rows and the 4 between');
  assert.equal(vc.stackSeats(underSpec, 1, true).seats.slice(-2)[0].pitch, 60, 'at its full 3 rows: the page\'s own choices');
});

test('a filling forecast graph counts at 3 rows on the 144 px watches and 2 on the Pebble Time 2, its full 3 with '
  + 'fullGraph (the owner, 12 Dec: "The forecast can\'t just get smaller?")', () => {
  assert.deepEqual(vc.FIT_PX.fcFill, [3, 2]);
  const view = (over) => vc.buildCustomCycle(customState(Object.assign({ healthMode: 'all', viewOrder0: 'TCAB' },
    over)))[0];
  const body = view({ viewTop0: 'health', viewBody0: 'forecast' });
  const top = view({ viewTop0: 'forecast', viewTopSize0: 'fill', viewBody0: 'health', viewBodySize0: '4',
    viewUpper0: 'off' });
  [body, top].forEach((s, n) => {
    const label = n ? 'a filling forecast graph top' : 'a filling forecast graph body';
    assert.equal(vc.stackNeed(s, 0).need, vc.stackNeed(s, 0, true).need, label + ': 3 rows on a 144 px watch');
    assert.equal(vc.stackNeed(s, 1, true).need - vc.stackNeed(s, 1).need, 20, label + ': a row less on the Pebble Time 2');
  });
  // Any other filling band keeps its 2 rows everywhere (a health graph with its data: without, it
  // folds to a filling forecast graph, counted as one).
  const health = view({ viewTop0: 'cal3', viewBody0: 'health', viewLower0: 'radar' });
  assert.equal(vc.stackNeed(health, 1).need, vc.stackNeed(health, 1, true).need, 'a filling health graph');
  // A filling forecast graph top, the clock, a bar and a 4-row health graph fit the Pebble Time 2
  // only with the graph 2 rows tall; a 144 px watch has no room for them at all, so a screen for
  // both has none.
  const tall = view({ viewTop0: 'forecast', viewTopSize0: 'fill', viewBody0: 'health', viewBodySize0: '4',
    viewUpper0: 'off', viewLower0: 'radar' });
  assert.deepEqual([vc.stackFits(tall, 'emery'), vc.stackFits(tall, 'emery', true)],
    [{ fits: true, over: 0 }, { fits: false, over: 13 }]);
  assert.deepEqual([vc.stackFits(tall, 'basalt'), vc.stackFits(tall, 'basalt', true)],
    [{ fits: false, over: 11 }, { fits: false, over: 11 }]);
  assert.deepEqual([vc.stackFits(tall, ''), vc.stackFits(tall, '', true)],
    [{ fits: false, over: 11 }, { fits: false, over: 13 }]);
  // Daily summary stacked at 5 days (55 px, as Bold values counts it) over the graph, under the
  // clock and the Forecast bar: the owner's screen, 25 px to spare with the graph 2 rows, 5 at 3.
  const usual = vc.placeDaily(extSpec({ tier: vc.TIER_NONE, top: vc.TOP_EMPTY }), 3,
    5 | vc.DAILY_LOOK_ICONS | vc.DAILY_LOOK_STACKED);
  const n = vc.stackNeed(usual, 1), nFull = vc.stackNeed(usual, 1, true);
  assert.deepEqual([nFull.avail - nFull.need, n.avail - n.need], [5, 25]);
});
