'use strict';
// The days graph's and Daily summary's reach (docs/adr/0014, 0015): the stored Forecast length
// 3 days / 5 days, read on a known emery only; the fetch's days gate; and the hours an adapter
// maps while a screen shows them.
const test = require('node:test');
const assert = require('node:assert/strict');

global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const hourlyWindow = require('../../../src/pkjs/weather/domain/hourly-window.js');
const spanHours = require('../../../src/pkjs/weather/domain/forecast-span-hours.js');
const forecastSpan = require('../../../src/pkjs/weather/domain/forecast-span.js');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
const graphStyles = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const EMERY = { platform: 'emery' };
const ENV = platform.computeEnv(EMERY);
const SCREENS = { layoutPreset: 'custom', viewCount: '1', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1' };

test('3 days and 5 days read as days on a known emery only', () => {
  assert.equal(spanHours.storedDays({ forecastHours: '72' }, ENV), 3);
  assert.equal(spanHours.storedDays({ forecastHours: '120' }, ENV), 5);
  assert.equal(spanHours.storedDays({ forecastHours: '48' }, ENV), 0);
  assert.equal(spanHours.storedDays({ forecastHours: '120' }, platform.computeEnv({ platform: 'basalt' })), 0);
  assert.equal(spanHours.storedDays({ forecastHours: '120' }, platform.computeEnv(null)), 0);
  // Not a choice of the hourly row: everywhere else a days value reads as today's 24 h.
  assert.equal(spanHours.storedHours({ forecastHours: '72' }), 24);
  assert.equal(spanHours.option({ forecastHours: '120' }, ENV), 24);
});

test('a Forecast length\'s days, as Daily summary\'s Days names them: 3 or 5 for a days graph, none for an hourly one', () => {
  assert.deepEqual(['12', '24', '48', '72', '120', 72, 120, '', null, undefined].map(spanHours.daysOfLength),
    ['', '', '', '3', '5', '3', '5', '', '', '']);
});

test('storedDays: the days of the stored length, as a number, on a span watch only; else 0', () => {
  const lengths = ['12', '24', '48', '72', '120', 72, 120, '072', ' 72', '3', '', null, undefined, {}, NaN];
  const days = [0, 0, 0, 3, 5, 3, 5, 0, 0, 0, 0, 0, 0, 0, 0];
  [ENV, { forecastSpan: true }].forEach((env) =>
    assert.deepEqual(lengths.map((v) => spanHours.storedDays({ forecastHours: v }, env)), days));
  [platform.computeEnv({ platform: 'basalt' }), platform.computeEnv(null), { forecastSpan: false }, {}, null,
    undefined].forEach((env) =>
    assert.deepEqual(lengths.map((v) => spanHours.storedDays({ forecastHours: v }, env)), lengths.map(() => 0)));
  [null, undefined, {}].forEach((S) => assert.equal(spanHours.storedDays(S, ENV), 0));
});

test('a days graph sends today\'s 24 hours, whatever its High and low, and its record names its days', () => {
  ['axis', 'graph', 'off'].forEach((numbers) => {
    const Sk = { forecastHours: '120', forecastAxisNumbers: numbers };
    assert.equal(forecastSpan.hours(Sk, ENV), 24, numbers);
    assert.equal(forecastSpan.signature(Sk), '', numbers);
  });
  assert.equal(forecastSpan.recordHours({ forecastHours: '72' }, ENV), 72);
  assert.equal(forecastSpan.recordHours({ forecastHours: '120' }, ENV), 120);
  assert.equal(forecastSpan.recordHours({ forecastHours: '48' }, ENV), 68);
});

test('a shown days graph makes the records ride, the first style alone included', () => {
  const S = Object.assign({}, SCREENS, { forecastHours: '120' });
  assert.deepEqual(graphStyles.recordsSent(S, ENV), [0]);
  assert.deepEqual(graphStyles.daysShown(S, ENV), [{ style: 0, days: 5 }]);
  assert.deepEqual(graphStyles.recordsSent(Object.assign({}, S, { forecastHours: '24' }), ENV), []);
  assert.deepEqual(graphStyles.daysShown(S, platform.computeEnv({ platform: 'basalt' })), []);
});

test('the fetch asks for the days while a screen shows a days graph or Daily summary, on a known emery', () => {
  const days = Object.assign({}, SCREENS, { forecastHours: '72' });
  const summary = Object.assign({}, SCREENS, { viewDaily0: '0' });
  assert.equal(fetchOptions.build(days, EMERY).days, true);
  assert.equal(fetchOptions.build(summary, EMERY).days, true);
  assert.equal(fetchOptions.build(SCREENS, EMERY).days, false);
  assert.equal(fetchOptions.build(days, { platform: 'basalt' }).days, false);
  assert.equal(fetchOptions.build(summary, null).days, false);
  // Today's hours already begun come from the temperature's day record.
  assert.ok(fetchOptions.build(days, EMERY).dayPeakCodes.indexOf('highLow') !== -1);
  assert.equal(fetchOptions.build(SCREENS, EMERY).dayPeakCodes.indexOf('highLow'), -1);
});

test('with the days the window reaches the sixth day\'s 03:00, else it is today\'s', () => {
  const now = new Date(2026, 11, 6, 14, 20).getTime() / 1000;
  const end = new Date(2026, 11, 11, 3, 0).getTime() / 1000;
  const floor = new Date(2026, 11, 6, 14, 0).getTime() / 1000;
  assert.equal(hourlyWindow.daysEnd(now), end);
  assert.equal(hourlyWindow.fetchHours({ forecastHours: 24, days: true }, now), (end - floor) / 3600);
  assert.equal(hourlyWindow.fetchHours({ forecastHours: 24 }, now), 24);
  assert.equal(hourlyWindow.fetchHours({ forecastHours: 68 }, now), 68);
  // Just after midnight the days are at their longest: 123 hours and the hour begun.
  const midnight = new Date(2026, 11, 6, 0, 5).getTime() / 1000;
  assert.equal(hourlyWindow.fetchHours({ forecastHours: 24, days: true }, midnight), 123);
});
