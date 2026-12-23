'use strict';
// Daily summary's settings (docs/adr/0015): each screen's place among its rows, its days, Weather
// icons, Weekdays, Bold values and Stack high and low, and where they count: a known emery's custom
// screens.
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

test('a screen\'s Weather icons: on unless stored false, the first builds\' setting for every screen while it has none', () => {
  assert.equal(dailySummary.icons({}, 0), true);
  assert.equal(dailySummary.icons({ viewDailyIcons0: false }, 0), false);
  assert.equal(dailySummary.icons({ viewDailyIcons0: false }, 1), true, 'each screen its own');
  // The old Weather icons, one for every screen, is each screen's until the screen stores its own.
  assert.equal(dailySummary.icons({ dailySummaryIcons: false }, 2), false);
  assert.equal(dailySummary.icons({ dailySummaryIcons: false, viewDailyIcons2: true }, 2), true);
  assert.equal(dailySummary.icons({ dailySummaryIcons: true, viewDailyIcons2: false }, 2), false);
});

test('a screen\'s Weekdays: on unless stored false', () => {
  assert.equal(dailySummary.weekdays({}, 0), true);
  assert.equal(dailySummary.weekdays({ viewDailyWeekdays1: false }, 1), false);
  assert.equal(dailySummary.weekdays({ viewDailyWeekdays1: false }, 0), true);
});

test('a screen\'s Bold values: its own where stored, else at first read the Bold values switch', () => {
  assert.equal(dailySummary.bold({}, 0), false);
  assert.equal(dailySummary.bold({ statusBoldAll: true }, 0), true, 'a summary bold before it had a switch stays bold');
  assert.equal(dailySummary.bold({ statusBoldAll: 'all' }, 0), false, 'the switch is on only when stored true');
  assert.equal(dailySummary.bold({ statusBoldAll: true, viewDailyBold0: false }, 0), false, 'its own wins');
  assert.equal(dailySummary.bold({ statusBoldAll: false, viewDailyBold1: true }, 1), true);
  assert.equal(dailySummary.bold({ viewDailyBold1: true }, 0), false, 'each screen its own');
});

test('a screen\'s Stack high and low: off unless stored true, each screen its own', () => {
  assert.equal(dailySummary.stack({}, 0), false, 'off on a new install and for every summary stored before it');
  assert.equal(dailySummary.stack(null, 0), false);
  assert.equal(dailySummary.stack({ viewDailyStack1: true }, 1), true);
  assert.equal(dailySummary.stack({ viewDailyStack1: true }, 0), false, 'each screen its own');
  assert.equal(dailySummary.stack({ viewDailyStack0: 'true' }, 0), false, 'on only when stored true');
  assert.equal(dailySummary.stack({ statusBoldAll: true }, 0), false, 'no switch turns it on');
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
  assert.equal(vc.resolveViewCycle(Object.assign({}, S, { viewDailyIcons2: true, viewDailyWeekdays2: false }),
    EMERY)[2].dailyLook, 3 | 8 | vc.DAILY_LOOK_NO_WD, 'the screen\'s own icons and weekdays');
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

test('CLAY_DAILY_SUMMARY: each screen\'s place and 3 days at 4i, its icons off at 13 + i, weekdays off at 16 + i, Bold values on at 19 + i and Stack high and low on at 22 + i, 0 while no screen shows it', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: '2', viewDaily1: '0', viewDaily2: '0', viewDailyDays2: '3' });
  assert.equal(dailySummary.clayWord(S, EMERY), (0x8 | 1) << 8 | 1 << 4 | 3, 'icons and weekdays on: no bit');
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { dailySummaryIcons: false }), EMERY), 0x913 | 0x7 << 13,
    'the first builds\' Weather icons off: every screen\'s icons off');
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { viewDailyIcons1: false, viewDailyWeekdays2: false }), EMERY),
    0x913 | 1 << 14 | 1 << 18);
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { viewDailyBold0: true, viewDailyBold2: true }), EMERY),
    0x913 | 1 << 19 | 1 << 21);
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { statusBoldAll: true, viewDailyBold1: false }), EMERY),
    0x913 | 1 << 19 | 1 << 21, 'the Bold values switch where a screen has none of its own');
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { viewDailyStack0: true, viewDailyStack2: true }), EMERY),
    0x913 | 1 << 22 | 1 << 24);
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { viewDailyStack1: true }), EMERY), 0x913 | 1 << 23);
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { viewDailyStack0: true, viewDailyStack1: true,
    viewDailyStack2: true, viewDailyBold0: true, viewDailyBold1: true, viewDailyBold2: true, viewDailyIcons0: false,
    viewDailyIcons1: false, viewDailyIcons2: false, viewDailyWeekdays0: false, viewDailyWeekdays1: false,
    viewDailyWeekdays2: false }), EMERY), 0x913 | 0x7 << 13 | 0x7 << 16 | 0x7 << 19 | 0x7 << 22,
    'every bit on: still a positive int32, of the 25 the watch keeps');
  // A screen without Daily summary sends nothing for its icons, weekdays, Bold values and Stack high
  // and low.
  const one = Object.assign({}, SCREENS, { viewDaily0: '2' });
  assert.equal(dailySummary.clayWord(Object.assign({}, one, { viewDailyIcons1: false, viewDailyWeekdays2: false,
    viewDailyBold1: true, viewDailyStack2: true }), EMERY), 3);
  assert.equal(dailySummary.clayWord(SCREENS, EMERY), 0);
  assert.equal(dailySummary.clayWord(S, BASALT), 0);
});

test('the watch reads back each screen\'s look from the word as the page counts it (daily_summary.h daily_wire_look)', () => {
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const look = require('../../../src/pkjs/layout/domain/daily-summary-look.js');
  const base = Object.assign({}, SCREENS, { viewDaily0: '2', viewDaily1: '0', viewDaily2: '0' });
  let cases = 0;
  ['3', '5'].forEach((days) => {
    [undefined, true, false].forEach((icons) => {
      [undefined, true, false].forEach((weekdays) => {
        [undefined, true, false].forEach((bold) => {
          [undefined, true, false].forEach((stack) => {
            [true, false].forEach((old) => {
              [0, 1, 2].forEach((i) => {
                const S = Object.assign({}, base, { dailySummaryIcons: old, statusBoldAll: !old });
                S['viewDailyDays' + i] = days;
                if (icons !== undefined) { S['viewDailyIcons' + i] = icons; }
                if (weekdays !== undefined) { S['viewDailyWeekdays' + i] = weekdays; }
                if (bold !== undefined) { S['viewDailyBold' + i] = bold; }
                if (stack !== undefined) { S['viewDailyStack' + i] = stack; }
                const word = dailySummary.clayWord(S, EMERY);
                assert.equal(word & ~look.WIRE.MASK, 0, 'only the bits the watch keeps');
                [0, 1, 2].forEach((j) => {
                  assert.equal(look.wireLook(word, j), vc.dailyLookOf(S, j), JSON.stringify(S) + ' screen ' + j);
                  cases++;
                });
              });
            });
          });
        });
      });
    });
  });
  assert.equal(cases, 2 * 3 * 3 * 3 * 3 * 2 * 3 * 3);
});

test('CLAY_DAILY_SUMMARY rides a known emery\'s or gabbro\'s Clay bundle only', () => {
  const clayPayload = require('../../../src/pkjs/settings/domain/clay-payload.js');
  const S = Object.assign({}, SCREENS, { viewDaily2: '0', viewDailyDays2: '3' });
  const now = new Date(2026, 11, 6, 12);
  ['emery', 'gabbro'].forEach((platform) => {
    assert.equal(clayPayload.buildClayPayload(S, { platform }, now).CLAY_DAILY_SUMMARY, (0x8 | 1) << 8, platform);
    assert.equal(clayPayload.buildClayPayload(SCREENS, { platform }, now).CLAY_DAILY_SUMMARY, 0, platform);
  });
  ['basalt', 'aplite', 'diorite', 'chalk'].forEach((platform) => {
    assert.equal('CLAY_DAILY_SUMMARY' in clayPayload.buildClayPayload(S, { platform: platform }, now), false, platform);
  });
  assert.equal('CLAY_DAILY_SUMMARY' in clayPayload.buildClayPayload(S, null, now), false, 'an unknown watch');
});

test('the look the fit check counts: the screen\'s days, icons, weekdays and Bold values (daily_wire_look)', () => {
  const vc = require('../../../src/pkjs/layout/domain/view-cycle.js');
  const S = { viewDailyDays0: '5', viewDailyDays1: '3' };
  assert.equal(vc.dailyLookOf(S, 0), 5 | vc.DAILY_LOOK_ICONS);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 55);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 1)), 38, '3 days: the weekday over the icon and the high|low');
  // Bold values (each screen's, the Bold values switch's at first read) counts the room for the
  // icon beside its high over its low: 5 days keep their 55 px (its 52 fit them), 3 days take 52.
  S[vc.BOLD_VALUES_KEY] = true;
  assert.equal(vc.dailyLookOf(S, 0), 5 | vc.DAILY_LOOK_ICONS | vc.DAILY_LOOK_BOLD);
  assert.equal(vc.dailyLookOf(S, 1), 3 | vc.DAILY_LOOK_ICONS | vc.DAILY_LOOK_BOLD);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 55);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 1)), 52);
  // Weekdays off: the weekday's 17 rows off.
  S.viewDailyWeekdays0 = false;
  S.viewDailyWeekdays1 = false;
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 38);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 1)), 35);
  // A screen's own Bold values off: as regular.
  S.viewDailyBold1 = false;
  assert.equal(vc.dailyLookOf(S, 1), 3 | vc.DAILY_LOOK_ICONS | vc.DAILY_LOOK_NO_WD);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 1)), 21);
  // Stack high and low: each high over its low, 35 at 3 days beside the icon (52 with the
  // weekdays). On screen 0, bold with the icons, it has no say: the 38 px (55 with the weekdays)
  // Bold values counts (the owner, 12 Dec: "lock stack on with bold at 5 days too"); its Bold
  // values off, the same 38 px at 5 days without the weekdays (55 with them), the icon beside each
  // high over its low (the owner, 19 Dec, of the icon going over the high with Bold values off).
  S.viewDailyStack0 = true;
  S.viewDailyStack1 = true;
  assert.equal(vc.dailyLookOf(S, 1), 3 | vc.DAILY_LOOK_ICONS | vc.DAILY_LOOK_NO_WD | vc.DAILY_LOOK_STACKED);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 38);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 1)), 35);
  S.viewDailyWeekdays0 = true;
  S.viewDailyWeekdays1 = true;
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 55);
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 1)), 52);
  S.viewDailyBold0 = false;
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 55);
  S.viewDailyWeekdays0 = false;
  assert.equal(vc.dailySummaryH(vc.dailyLookOf(S, 0)), 38);
  S.viewDailyWeekdays0 = true;
});

test('telemetry: each screen\'s Daily summary, 10000 more with its Bold values, 100000 with its Stack high and low', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: '2', viewDaily2: '0', viewDailyDays2: '3', viewDailyBold2: true });
  assert.deepEqual(dailySummary.telemetryCodes(S, EMERY), [3511, 0, 11311]);
  assert.deepEqual(dailySummary.telemetryCodes(Object.assign({}, S, { statusBoldAll: true }), EMERY), [13511, 0, 11311],
    'the Bold values switch where a screen has none of its own');
  assert.deepEqual(dailySummary.telemetryCodes(Object.assign({}, S, { viewDailyStack0: true, viewDailyStack2: true }),
    EMERY), [103511, 0, 111311]);
  assert.deepEqual(dailySummary.telemetryCodes(Object.assign({}, S, { viewDailyStack1: true }), EMERY), [3511, 0, 11311],
    'a screen without Daily summary reports 0 whatever it stores');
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
