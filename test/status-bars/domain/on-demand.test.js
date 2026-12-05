'use strict';
// src/pkjs/status-bars/domain/on-demand.js — the one reading of which items each status bar shows at its
// edges (the side lists) and of the Battery item's settings.
const test = require('node:test');
const assert = require('node:assert');
const OD = require('../../../src/pkjs/status-bars/domain/on-demand.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const CODES = ['battery', 'bt', 'qt', 'snooze', 'rain', 'gust', 'uv', 'aqi', 'pollen', 'wind', 'moon'];

test('ITEMS: the eleven items in priority order, system info first, the Moon phase last', () => {
  assert.deepEqual(OD.ITEMS.map((i) => i.code), CODES);
  assert.deepEqual(OD.ITEMS.map((i) => i.group),
    ['system', 'system', 'system', 'system', 'weather', 'weather', 'weather', 'weather', 'weather', 'weather', 'sky']);
  assert.deepEqual(OD.ITEMS.map((i) => i.label), ['Battery', 'Bluetooth', 'Quiet time', 'Battery saver', 'Rain',
    'Wind gusts', 'UV index', 'Air quality', 'Pollen', 'Wind speed', 'Moon phase']);
  assert.deepEqual(OD.BARS.map((b) => b.bar), ['top', 'forecast', 'radar', 'health', 'bar4', 'bar5', 'bar6']);
  assert.deepEqual(OD.BLOB_BARS.map((b) => b.bar), ['top', 'forecast', 'radar', 'health']);
  assert.deepEqual(OD.PAGE_BARS.map((b) => b.name),
    ['Watch bar', 'Forecast bar', 'Health bar', 'Radar bar', 'Status bar 4', 'Status bar 5', 'Status bar 6']);
  assert.deepEqual(OD.BARS.map((b) => b.prefix).slice(4), ['statusBar4', 'statusBar5', 'statusBar6']);
  assert.deepEqual(OD.SIDES, ['left', 'right']);
  assert.equal(OD.itemsKey('top', 'left'), 'statusTopOnDemandLeftItems');
  assert.equal(OD.itemsKey('health', 'right'), 'statusHealthOnDemandRightItems');
});

test('DEFAULTS: the Watch bar carries the defaults, every other bar is empty', () => {
  assert.equal(OD.DEFAULTS.statusTopOnDemandLeftItems, 'bt,qt,snooze,rain');
  assert.equal(OD.DEFAULTS.statusTopOnDemandRightItems, 'battery,gust,uv,aqi,wind');
  ['Forecast', 'Radar', 'Health', 'Bar4', 'Bar5', 'Bar6'].forEach((bar) => ['Left', 'Right'].forEach((side) => {
    assert.equal(OD.DEFAULTS['status' + bar + 'OnDemand' + side + 'Items'], '', bar + side + 'Items');
  }));
  assert.equal(OD.DEFAULTS.batteryLowLevel, '10');
  assert.equal(OD.DEFAULTS.batteryLowDisplay, 'icon');
  assert.equal(OD.DEFAULTS.batteryLowBold, 'off');
  assert.equal(OD.DEFAULTS.moonItemShow, 'full');
  assert.equal(OD.DEFAULTS.moonItemDays, 'today');
  assert.equal(OD.DEFAULTS.moonItemNextDayMark, 'raquo');
  assert.equal(Object.keys(OD.DEFAULTS).length, 20,
    'the fourteen side lists + the three Battery keys + the three Moon phase keys');
});

test('batteryBold: the Battery item\'s own Bold row reads Always only when stored so', () => {
  assert.equal(OD.batteryBold({}), false, 'absent: Off');
  assert.equal(OD.batteryBold(null), false);
  assert.equal(OD.batteryBold({ batteryLowBold: 'always' }), true);
  ['off', 'on', true, 'Always', 1].forEach((v) =>
    assert.equal(OD.batteryBold({ batteryLowBold: v }), false, String(v)));
});

test('moonItem: Show, Days and Tomorrow\'s mark, each read the one way', () => {
  assert.deepEqual(OD.moonItem({}), { show: 'full', days: 'today', mark: 'raquo' }, 'the defaults');
  assert.deepEqual(OD.moonItem(null), { show: 'full', days: 'today', mark: 'raquo' });
  OD.MOON_SHOWS.forEach((show) => OD.DAYS.forEach((days) => OD.NEXT_DAY_MARKS.forEach((mark) => {
    assert.deepEqual(OD.moonItem({ moonItemShow: show, moonItemDays: days, moonItemNextDayMark: mark }),
      { show, days, mark });
  })));
  assert.deepEqual(OD.MOON_SHOWS, ['always', 'full', 'new', 'both']);
  assert.deepEqual(OD.DAYS, ['today', 'tomorrow']);
  assert.deepEqual(OD.moonItem({ moonItemShow: 'half', moonItemDays: 7, moonItemNextDayMark: '»' }),
    { show: 'full', days: 'today', mark: 'raquo' }, 'an unknown value reads the default');
});

test('parse: canonical order, unknown codes and duplicates dropped', () => {
  assert.deepEqual(OD.parse('wind,battery,zzz,wind,qt'), ['battery', 'qt', 'wind']);
  assert.deepEqual(OD.parse(''), []);
  assert.deepEqual(OD.parse(null), []);
  assert.deepEqual(OD.parse(['bt']), [], 'only a string is a list');
  assert.equal(OD.canonical(['uv', 'rain']), 'rain,uv');
});

test('read: absent or wrong-typed values read the default, an empty list stays empty', () => {
  assert.equal(OD.read(null, 'statusTopOnDemandRightItems'), 'battery,gust,uv,aqi,wind');
  assert.equal(OD.read({}, 'statusTopOnDemandLeftItems'), 'bt,qt,snooze,rain');
  assert.equal(OD.read({statusTopOnDemandRightItems: ''}, 'statusTopOnDemandRightItems'), '',
    'an empty list is a real "nothing ticked"');
  assert.equal(OD.read({statusTopOnDemandRightItems: 5}, 'statusTopOnDemandRightItems'),
    'battery,gust,uv,aqi,wind', 'a non-string list reads the default');
  assert.equal(OD.read({statusTopOnDemandLeftItems: 'qt,bt,zz'}, 'statusTopOnDemandLeftItems'), 'bt,qt');
  assert.equal(OD.read({batteryLowDisplay: 'glyph'}, 'batteryLowDisplay'), 'icon');
  assert.equal(OD.read({batteryLowLevel: true}, 'batteryLowLevel'), '10');
});

test('sideOf / placedAnywhere on a partial blob read the default ticks', () => {
  assert.equal(OD.sideOf({}, 'top', 'bt'), 'left');
  assert.equal(OD.sideOf({}, 'top', 'battery'), 'right');
  assert.equal(OD.sideOf({}, 'top', 'rain'), 'left');
  assert.equal(OD.sideOf({}, 'top', 'gust'), 'right');
  assert.equal(OD.sideOf({}, 'top', 'pollen'), null);
  assert.equal(OD.sideOf({}, 'forecast', 'bt'), null);
  assert.equal(OD.placedAnywhere(null, 'gust'), true);
  assert.equal(OD.placedAnywhere({statusTopOnDemandRightItems: ''}, 'gust'), false);
  assert.equal(OD.sideOf({statusTopOnDemandRight: 'off'}, 'top', 'battery'), 'right',
    'a retired side switch is not read: the list alone places');
  assert.equal(OD.sideOf({statusTopOnDemandRightItems: 7}, 'top', 'wind'), 'right',
    'a non-string list reads the default ticks');
});

test('sideOf: empty sides, missing bars and a non-On-demand watch show nothing', () => {
  const S = {statusTopOnDemandRightItems: ''};
  assert.equal(OD.sideOf(S, 'top', 'battery'), null, 'nothing ticked: the side is off');
  assert.equal(OD.placedAnywhere(S, 'uv'), false);
  const radar = {statusRadarOnDemandLeftItems: 'uv', radarMode: 'graph'};
  assert.equal(OD.sideOf(radar, 'radar', 'uv'), 'left');
  assert.equal(OD.sideOf(Object.assign({}, radar, {radarMode: 'off'}), 'radar', 'uv'), null,
    'the radar bar does not exist in radar mode Off');
  assert.equal(OD.sideOf(Object.assign({}, radar, {radarMode: 'countdown'}), 'radar', 'uv'), null);
  assert.equal(OD.sideOf(radar, 'radar', 'uv', platform.computeEnv({platform: 'basalt'})), 'left');
  const health = {statusHealthOnDemandRightItems: 'aqi', healthMode: 'status'};
  assert.equal(OD.sideOf(health, 'health', 'aqi'), 'right');
  assert.equal(OD.sideOf(Object.assign({}, health, {healthMode: 'slot'}), 'health', 'aqi'), null);
  assert.equal(OD.sideOf({}, 'top', 'bt', platform.computeEnv({platform: 'aplite'})), null,
    'aplite has no On demand');
  assert.equal(OD.placedAnywhere({}, 'bt', platform.computeEnv({platform: 'aplite'})), false);
  assert.equal(OD.sideOf({}, 'top', 'bt', platform.computeEnv(null)), 'left', 'an unknown watch is capable');
  // Left wins an overlap only a hand-edited blob can hold.
  assert.equal(OD.sideOf({statusTopOnDemandRightItems: 'bt'}, 'top', 'bt'), 'left');
});

// The Radar and Health bars exist where a screen shows them (view-cycle.js barsShown) on a
// watch that has them. A preset's screens follow its modes; a custom layout's are its keys.
test('barExists: top and forecast always, radar and health where a screen shows them', () => {
  assert.equal(OD.barExists({}, 'top'), true);
  assert.equal(OD.barExists({}, 'forecast'), true);
  assert.equal(OD.barExists({radarMode: 'status'}, 'radar'), true);
  assert.equal(OD.barExists({radarMode: 'graph'}, 'radar', {radar: false}), false);
  assert.equal(OD.barExists({healthMode: 'all'}, 'health'), true);
  assert.equal(OD.barExists({healthMode: 'all'}, 'health', {health: false}), false);
  assert.equal(OD.barExists({radarMode: 'countdown'}, 'radar'), false, 'Rain alert only has no radar screen');
  assert.equal(OD.barExists({healthMode: 'slot'}, 'health'), false, 'Status slots only has no Health bar');
  const custom = { layoutPreset: 'custom', viewCount: '1', viewTop0: 'none', viewBody0: 'forecast',
    viewUpper0: 'radar', viewLower0: 'health', radarMode: 'off', healthMode: 'off' };
  assert.equal(OD.barExists(custom, 'radar'), true, 'the Radar bar without radar data');
  assert.equal(OD.barExists(custom, 'health'), true, 'the Health bar its screen holds, whatever the mode');
  assert.equal(OD.barExists(Object.assign({}, custom, { viewUpper0: 'weather' }), 'radar'), false,
    'no screen holds it');
  assert.equal(OD.barExists(custom, 'radar', {radar: false}), false, 'a watch without the radar view');
});

test('tickOn: joins the side in the canonical order and leaves the other side', () => {
  const S = { statusTopOnDemandLeftItems: 'bt,rain', statusTopOnDemandRightItems: 'battery,uv' };
  assert.equal(OD.tickOn(S, 'top', 'right', 'rain'), true);
  assert.equal(S.statusTopOnDemandRightItems, 'battery,rain,uv', 'the canonical order, not the tap order');
  assert.equal(S.statusTopOnDemandLeftItems, 'bt', 'gone from the other side');
  assert.equal(OD.tickOn(S, 'top', 'right', 'rain'), false, 'a second tick changes nothing');
  const F = {};
  assert.equal(OD.tickOn(F, 'forecast', 'left', 'gust'), true);
  assert.deepEqual(F, { statusForecastOnDemandLeftItems: 'gust', statusForecastOnDemandRightItems: '' },
    'an absent list reads its default');
});

test('sideOfKey reads itemsKey backwards for every bar and side, and nothing else', () => {
  OD.BARS.forEach((b) => OD.SIDES.forEach((side) => {
    assert.deepEqual(OD.sideOfKey(OD.itemsKey(b.bar, side)), { bar: b.bar, side });
  }));
  ['statusTopOnDemandLeft', 'statusTopLeft', 'statusTopOnDemandLeftItemsX', '', undefined].forEach((k) =>
    assert.equal(OD.sideOfKey(k), null, String(k)));
  assert.equal(OD.otherSide('left'), 'right');
  assert.equal(OD.otherSide('right'), 'left');
});

test('untickFrom: takes codes off one list in the canonical order, and leaves a list without them alone', () => {
  const S = { statusTopOnDemandRightItems: 'rain,battery,uv', statusTopOnDemandLeftItems: 'qt,bt' };
  assert.equal(OD.untickFrom(S, 'statusTopOnDemandRightItems', ['uv', 'wind']), true);
  assert.equal(S.statusTopOnDemandRightItems, 'battery,rain', 'the canonical order');
  assert.equal(OD.untickFrom(S, 'statusTopOnDemandLeftItems', ['rain']), false);
  assert.equal(S.statusTopOnDemandLeftItems, 'qt,bt', 'left as stored');
  assert.equal(OD.untickFrom(S, 'statusTopOnDemandLeftItems', []), false, 'nothing to take off');
  const D = {};
  assert.equal(OD.untickFrom(D, 'statusTopOnDemandLeftItems', ['qt']), true, 'an absent list reads its default');
  assert.deepEqual(D, { statusTopOnDemandLeftItems: 'bt,snooze,rain' });
});

test('untickEverywhere: every side of every bar, and only the lists that held it', () => {
  const S = { statusTopOnDemandRightItems: 'battery,rain', statusHealthOnDemandLeftItems: 'rain,wind',
    statusForecastOnDemandLeftItems: 'uv' };
  assert.equal(OD.untickEverywhere(S, 'rain'), true);
  assert.equal(S.statusTopOnDemandRightItems, 'battery');
  assert.equal(S.statusHealthOnDemandLeftItems, 'wind');
  assert.equal(S.statusForecastOnDemandLeftItems, 'uv', 'a list without it is left as stored');
  assert.equal(OD.untickEverywhere(S, 'rain'), false, 'nothing left to untick');
  const D = {};
  assert.equal(OD.untickEverywhere(D, 'qt'), true, 'a default tick counts');
  assert.deepEqual(D, { statusTopOnDemandLeftItems: 'bt,snooze,rain' });
});

test('placeRainForCountdown: Rain alert only ticks Rain top left unless a bar of that mode shows it', () => {
  const S = { radarMode: 'countdown', statusTopOnDemandLeftItems: 'bt', statusTopOnDemandRightItems: 'battery,rain' };
  assert.equal(OD.placeRainForCountdown(S), false, 'the right side already shows it');
  S.statusTopOnDemandRightItems = 'battery';
  assert.equal(OD.placeRainForCountdown(S), true);
  assert.equal(S.statusTopOnDemandLeftItems, 'bt,rain', 'on the left, where the defaults put it');
  assert.equal(S.statusTopOnDemandRightItems, 'battery');
  const radarOnly = { radarMode: 'countdown', statusTopOnDemandRightItems: '', statusTopOnDemandLeftItems: '',
    statusRadarOnDemandLeftItems: 'rain' };
  assert.equal(OD.placeRainForCountdown(radarOnly), true, 'the radar bar never exists in that mode');
  assert.equal(radarOnly.statusTopOnDemandLeftItems, 'rain');
  const healthShows = { radarMode: 'countdown', statusTopOnDemandRightItems: '', statusTopOnDemandLeftItems: '',
    healthMode: 'status', statusHealthOnDemandRightItems: 'rain' };
  assert.equal(OD.placeRainForCountdown(healthShows), false, 'the health bar shows it');
  ['off', 'status', 'graph', undefined].forEach((mode) => {
    const T = { radarMode: mode, statusTopOnDemandLeftItems: '' };
    assert.equal(OD.placeRainForCountdown(T), false, 'radar mode ' + mode);
    assert.equal(T.statusTopOnDemandLeftItems, '');
  });
  assert.equal(OD.placeRainForCountdown(null), false);
});

test('batteryLevel: 5 % steps on emery, the next 10 % step up everywhere else', () => {
  const emery = platform.computeEnv({platform: 'emery'});
  for (let v = 5; v <= 30; v += 5) {
    assert.equal(OD.batteryLevel({batteryLowLevel: String(v)}, emery), v, 'emery keeps ' + v);
  }
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((p) => {
    const env = platform.computeEnv({platform: p});
    [[5, 10], [10, 10], [15, 20], [20, 20], [25, 30], [30, 30]].forEach(([v, want]) => {
      assert.equal(OD.batteryLevel({batteryLowLevel: String(v)}, env), want, p + ' ' + v);
    });
  });
  assert.equal(OD.batteryLevel({batteryLowLevel: '15'}, platform.computeEnv(null)), 20, 'unknown watch: 10 % steps');
  assert.equal(OD.batteryLevel({batteryLowLevel: '15'}), 20, 'env omitted rounds too');
  ['0', '31', 'abc', '', '-5'].forEach((v) => {
    assert.equal(OD.batteryLevel({batteryLowLevel: v}, emery), 10, JSON.stringify(v));
  });
  assert.equal(OD.batteryLevel({}), 10, 'absent');
  assert.equal(OD.batteryLevel({batteryLowLevel: 25}, emery), 25, 'a number reads too');
});

test('computeEnv: fineBattery on emery only, false for an unknown watch', () => {
  assert.equal(platform.computeEnv({platform: 'emery'}).fineBattery, true);
  ['aplite', 'basalt', 'diorite', 'flint', 'x'].forEach((p) => {
    assert.equal(platform.computeEnv({platform: p}).fineBattery, false, p);
  });
  assert.equal(platform.computeEnv(null).fineBattery, false);
});

test('telemetryCode: 40 letters, upper case only while the item shows; the later items apart', () => {
  assert.equal(OD.telemetryCode({}), 'RLLLLRRR-R' + '-'.repeat(30), 'an untouched install');
  assert.equal(OD.telemetryMoreCode({}), undefined, 'no later item ticked: no code');
  const S = {
    statusTopOnDemandLeftItems: '',
    statusForecastOnDemandRightItems: 'rain,moon',
    statusRadarOnDemandLeftItems: 'uv,moon', radarMode: 'off'
  };
  const code = OD.telemetryCode(S);
  // The dashboard reads the code only at 1.24.0's 40 letters (ten items a bar).
  assert.equal(code.length, 40);
  assert.equal(code.slice(0, 10), 'R----RRR-R', 'nothing ticked on the left');
  assert.equal(code.slice(10, 20), '----R-----', 'forecast: rain right');
  assert.equal(code.slice(20, 30), '------l---', 'a bar the mode removes reads lower case');
  // Each later item, with its four bars, in a code of its own.
  assert.equal(OD.telemetryMoreCode(S), '-Rl-', 'the Moon phase: forecast right, radar left (removed)');
  const APLITE = platform.computeEnv({platform: 'aplite'});
  assert.equal(OD.telemetryCode({}, APLITE), undefined);
  assert.equal(OD.telemetryMoreCode(S, APLITE), undefined, 'no On demand on aplite');
});
