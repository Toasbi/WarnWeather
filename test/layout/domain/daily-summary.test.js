'use strict';
// Daily summary's settings (docs/adr/0015): each screen's place among its rows and its days, Weather
// icons for every screen, and where they count: a known emery's custom screens.
const test = require('node:test');
const assert = require('node:assert/strict');
const dailySummary = require('../../../src/pkjs/layout/domain/daily-summary.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const EMERY = platform.computeEnv({ platform: 'emery' });
const BASALT = platform.computeEnv({ platform: 'basalt' });
const UNKNOWN = platform.computeEnv(null);

const SCREENS = {
  layoutPreset: 'custom', viewCount: '3',
  viewTop0: 'cal', viewBody0: 'forecast',
  viewTop1: 'cal', viewBody1: 'none',
  viewTop2: 'none', viewBody2: 'forecast'
};

test('the days baked: the most a screen that shows it draws, 0 while none does', () => {
  assert.equal(dailySummary.days(SCREENS, EMERY), 0);
  const S = Object.assign({}, SCREENS, { viewDaily0: '2', viewDailyDays0: '3' });
  assert.equal(dailySummary.days(S, EMERY), 3);
  assert.equal(dailySummary.days(Object.assign({}, S, { viewDaily2: '0' }), EMERY), 5, 'a screen of 5 days');
  assert.equal(dailySummary.days(Object.assign({}, S, { viewDailyDays0: '4' }), EMERY), 5, 'an unknown count reads 5');
  assert.equal(dailySummary.days(S, BASALT), 0);
});

test('Weather icons are on unless stored false', () => {
  assert.equal(dailySummary.icons({}), true);
  assert.equal(dailySummary.icons({ dailySummaryIcons: true }), true);
  assert.equal(dailySummary.icons({ dailySummaryIcons: false }), false);
});

test('a screen\'s place: 1 + the rows above it, anywhere among them, none by default', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: '2', viewDaily1: '0', viewDaily2: '0' });
  // Screen 0: the calendar and the clock above it, right over the forecast graph; screen 1 over the
  // calendar; screen 2 first, over the clock.
  assert.deepEqual(dailySummary.places(S, EMERY), [3, 1, 1]);
  assert.equal(dailySummary.shown(S, EMERY), true);
  assert.deepEqual(dailySummary.places(SCREENS, EMERY), [0, 0, 0]);
  assert.deepEqual(dailySummary.places(Object.assign({}, SCREENS, { viewDaily0: 'beside' }), EMERY), [0, 0, 0]);
  // Past the screen's last row: after it.
  assert.deepEqual(dailySummary.places(Object.assign({}, SCREENS, { viewDaily0: '5' }), EMERY), [4, 0, 0]);
});

test('the first dev builds\' places still read: over the clock, right over and right under the graph', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: 'under', viewDaily1: 'over', viewDaily2: 'clock' });
  assert.deepEqual(dailySummary.places(S, EMERY), [4, 0, 1], 'over a screen with no forecast graph: none');
  assert.deepEqual(dailySummary.places(Object.assign({}, SCREENS, { viewDaily0: 'clock' }), EMERY), [0, 0, 0],
    'over the clock under a calendar: none, as before');
  const top = Object.assign({}, SCREENS, { viewTop1: 'forecast', viewDaily1: 'under' });
  assert.deepEqual(dailySummary.places(top, EMERY), [0, 2, 0], 'under the upper graph');
});

test('the places are the compiled views\' own (view-cycle.js), with each screen\'s look', () => {
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const S = Object.assign({}, SCREENS, { viewDaily0: '2', viewDaily2: '0', viewDailyDays2: '3',
    dailySummaryIcons: false });
  const cycle = vc.resolveViewCycle(S, EMERY);
  assert.deepEqual(cycle.map((v) => v.daily || 0), [5, 0, 2], 'the walk slot it stands before, plus 1');
  assert.deepEqual(cycle.map((v) => v.dailyLook || 0), [5, 0, 3]);
  assert.deepEqual(cycle.map(vc.dailyJoin), [vc.DAILY_JOIN_OVER, vc.DAILY_JOIN_NONE, vc.DAILY_JOIN_NONE]);
  assert.equal(vc.resolveViewCycle(Object.assign({}, S, { dailySummaryIcons: true }), EMERY)[2].dailyLook, 3 | 8);
  // The fit check sizes it from that look: 35 px at 3 days without icons, 55 at 5 with.
  const seats = vc.stackSeats(cycle[2], 1);
  assert.equal(seats.need - vc.stackSeats(Object.assign({}, cycle[2], { dailyLook: 5 | 8 }), 1).need, 35 - 55);
  // Off emery, no place compiles.
  assert.deepEqual(vc.resolveViewCycle(S, BASALT).map((v) => v.daily || 0), [0, 0, 0]);
  assert.deepEqual(vc.resolveViewCycle(S, null).map((v) => v.daily || 0), [0, 0, 0]);
});

test('only a known emery\'s custom screens show it', () => {
  const S = Object.assign({}, SCREENS, { viewDaily2: '0' });
  assert.equal(dailySummary.shown(S, EMERY), true);
  assert.equal(dailySummary.shown(S, BASALT), false);
  assert.equal(dailySummary.shown(S, UNKNOWN), false);
  assert.equal(dailySummary.shown(Object.assign({}, S, { layoutPreset: 'compactCal' }), EMERY), false);
});

test('CLAY_DAILY_SUMMARY: each screen\'s place and 3 days at 4i, Weather icons in bit 12, 0 while no screen shows it', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: '2', viewDaily1: '0', viewDaily2: '0', viewDailyDays2: '3' });
  assert.equal(dailySummary.clayWord(S, EMERY), 0x1000 | (0x8 | 1) << 8 | 1 << 4 | 3);
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { dailySummaryIcons: false }), EMERY), 0x913);
  assert.equal(dailySummary.clayWord(SCREENS, EMERY), 0);
  assert.equal(dailySummary.clayWord(S, BASALT), 0);
});

test('CLAY_DAILY_SUMMARY rides a known emery\'s Clay bundle only', () => {
  const clayPayload = require('../../../src/pkjs/settings/domain/clay-payload.js');
  const S = Object.assign({}, SCREENS, { viewDaily2: '0', viewDailyDays2: '3' });
  const now = new Date(2026, 11, 6, 12);
  assert.equal(clayPayload.buildClayPayload(S, { platform: 'emery' }, now).CLAY_DAILY_SUMMARY, 0x1000 | (0x8 | 1) << 8);
  assert.equal(clayPayload.buildClayPayload(SCREENS, { platform: 'emery' }, now).CLAY_DAILY_SUMMARY, 0);
  ['basalt', 'aplite', 'diorite', 'chalk'].forEach((platform) => {
    assert.equal('CLAY_DAILY_SUMMARY' in clayPayload.buildClayPayload(S, { platform: platform }, now), false, platform);
  });
  assert.equal('CLAY_DAILY_SUMMARY' in clayPayload.buildClayPayload(S, null, now), false, 'an unknown watch');
});

test('the look the fit check counts: Bold values at 5 days every high over its low, 72 px (daily_summary_counted_look)', () => {
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const S = { viewDailyDays0: '5', viewDailyDays1: '3' };
  assert.equal(vc.dailyLookOf(S, 0), 5 | vc.DAILY_LOOK_ICONS);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 55);
  S[vc.BOLD_VALUES_KEY] = true;
  assert.equal(vc.dailyLookOf(S, 0), 5 | vc.DAILY_LOOK_ICONS | vc.DAILY_LOOK_STACKED);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 72);
  assert.equal(vc.dailyLookOf(S, 1), 3 | vc.DAILY_LOOK_ICONS, '3 days\' column holds a bold pair');
});

test('the status rows beside it take the size a 2-row calendar gives them (layout.c status_tier_for)', () => {
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const s = { statusUpper: vc.STATUS_SRC_FORECAST, statusLower: vc.STATUS_SRC_NONE, body: vc.BODY_GRAPH };
  assert.equal(vc.rowTier(s, 0, false), vc.TIER_NONE);
  assert.equal(vc.rowTier(s, 0, true), vc.TIER_COMPACT, 'as beside a 2-row calendar');
  assert.equal(vc.rowTier(s, 2, true), vc.rowTier(s, 2, false));
  assert.equal(vc.rowTier(s, 3, true), vc.TIER_FULL, 'a 3-row calendar keeps its own');
  const dual = Object.assign({}, s, { statusLower: vc.STATUS_SRC_RADAR });
  assert.equal(vc.rowTier(dual, 0, true), vc.TIER_FULL, 'a pair squeezes as beside a 2-row calendar');
});
