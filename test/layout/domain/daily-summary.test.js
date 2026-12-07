'use strict';
// Daily summary's settings (docs/adr/0015): the days, Weather icons and each screen's place, and
// where they count: a known emery's custom screens, over or under a forecast graph only.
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

test('the days read 3 or 5, 5 when absent or unknown', () => {
  assert.equal(dailySummary.days({}), 5);
  assert.equal(dailySummary.days({ dailySummaryDays: '3' }), 3);
  assert.equal(dailySummary.days({ dailySummaryDays: '5' }), 5);
  assert.equal(dailySummary.days({ dailySummaryDays: '4' }), 5);
  assert.equal(dailySummary.days(null), 5);
});

test('Weather icons are on unless stored false', () => {
  assert.equal(dailySummary.icons({}), true);
  assert.equal(dailySummary.icons({ dailySummaryIcons: true }), true);
  assert.equal(dailySummary.icons({ dailySummaryIcons: false }), false);
});

test('a screen\'s place reads none by default, and only the four places', () => {
  assert.equal(dailySummary.storedPlace({}, 0), 'none');
  assert.equal(dailySummary.storedPlace({ viewDaily1: 'over' }, 1), 'over');
  assert.equal(dailySummary.storedPlace({ viewDaily1: 'beside' }, 1), 'none');
});

test('over and under count only on a screen whose body is a forecast graph', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: 'under', viewDaily1: 'over', viewDaily2: 'clock' });
  assert.deepEqual(dailySummary.places(S, EMERY), ['under', 'none', 'clock']);
  assert.equal(dailySummary.shown(S, EMERY), true);
  assert.equal(dailySummary.shown(Object.assign({}, SCREENS, { viewDaily1: 'under' }), EMERY), false);
});

test('only a known emery\'s custom screens show it', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: 'clock' });
  assert.equal(dailySummary.shown(S, EMERY), true);
  assert.equal(dailySummary.shown(S, BASALT), false);
  assert.equal(dailySummary.shown(S, UNKNOWN), false);
  assert.equal(dailySummary.shown(Object.assign({}, S, { layoutPreset: 'compactCal' }), EMERY), false);
});

test('CLAY_DAILY_SUMMARY: the days in bits 0-2, Weather icons in bit 3, 0 while no screen shows it', () => {
  const S = Object.assign({}, SCREENS, { viewDaily0: 'under' });
  assert.equal(dailySummary.clayWord(S, EMERY), 5 | 8);
  assert.equal(dailySummary.clayWord(Object.assign({}, S, { dailySummaryDays: '3', dailySummaryIcons: false }), EMERY), 3);
  assert.equal(dailySummary.clayWord(SCREENS, EMERY), 0);
  assert.equal(dailySummary.clayWord(S, BASALT), 0);
});

test('CLAY_DAILY_SUMMARY rides a known emery\'s Clay bundle only', () => {
  const clayPayload = require('../../../src/pkjs/settings/domain/clay-payload.js');
  const S = Object.assign({}, SCREENS, { viewDaily0: 'clock', dailySummaryDays: '3' });
  const now = new Date(2026, 11, 6, 12);
  assert.equal(clayPayload.buildClayPayload(S, { platform: 'emery' }, now).CLAY_DAILY_SUMMARY, 3 | 8);
  assert.equal(clayPayload.buildClayPayload(SCREENS, { platform: 'emery' }, now).CLAY_DAILY_SUMMARY, 0);
  ['basalt', 'aplite', 'diorite', 'chalk'].forEach((platform) => {
    assert.equal('CLAY_DAILY_SUMMARY' in clayPayload.buildClayPayload(S, { platform: platform }, now), false, platform);
  });
  assert.equal('CLAY_DAILY_SUMMARY' in clayPayload.buildClayPayload(S, null, now), false, 'an unknown watch');
});
