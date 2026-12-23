'use strict';

// The long time span's label (src/pkjs/weather/domain/forecast-span-hours.js): the whole hours the watch shows
// for the provider's feed and the layout. The count is the watch's rule
// (src/c/appendix/forecast_span.h forecast_span_whole). The full parity runs under
// scripts/test-c.sh, not here: test/c/forecast_span_dump.c prints the watch's count for every
// n 27..68 on every plot width 145..200 (145..244 on a round watch) and
// scripts/check-forecast-span-lockstep.js holds wholeHours to each. Here, every plot width the page computes is held inside that range, and
// the geometry constants are pinned against the C sources they name.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const spanHours = require('../../../src/pkjs/weather/domain/forecast-span-hours.js');
const forecastAxis = require('../../../src/pkjs/forecast-graphs/domain/forecast-axis.js');
const hourlyWindow = require('../../../src/pkjs/weather/domain/hourly-window.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { cDefine } = require('../../helpers/c-source.js');
const WT = require('../../../src/pkjs/page/layout/watch-text.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const C_TEST = read('test/c/forecast_span_test.c');
const DUMP = read('test/c/forecast_span_dump.c');
const SPAN_H = read('src/c/appendix/forecast_span.h');

// emery's settings-page env (config-ui platform.js computeEnv): health and custom layouts.
const EMERY = platform.computeEnv({ platform: 'emery' });
// A custom layout of one view, the health graph in the top band over the forecast body: the
// two share the screen, each graph past its own labels' strip (bottom_view.h), and the forecast
// starts at the screen's edge with the numbers On graph or Off (forecast_layer.c graph_left).
const SHARED_VIEW = {
  layoutPreset: 'custom', healthMode: 'all', viewCount: '1', viewTop0: 'health', viewBody0: 'forecast'
};

// The lockstep's plot widths (test/c/forecast_span_dump.c W_MIN .. W_MAX) and emery's screen.
const W_MIN = cDefine(DUMP, 'W_MIN');
const W_MAX = cDefine(DUMP, 'W_MAX');
const SCREEN_W = cDefine(C_TEST, 'EMERY_SCREEN_W');

test('the lockstep covers every plot width the page computes', () => {
  // Each numbers place, font and face, with and without the health graph, and with it beside
  // the forecast.
  ['axis', 'graph', 'off'].forEach((numbers) => [true, false].forEach((largeGraphFont) => {
    [{}, { healthMode: 'all' }, SHARED_VIEW].forEach((layout) => [false, true].forEach((bold) => {
      const s = Object.assign({ forecastAxisNumbers: numbers, largeGraphFont: largeGraphFont,
        statusBoldAll: bold }, layout);
      const w = spanHours.plotWidth(s);
      assert.ok(w >= W_MIN && w <= W_MAX, JSON.stringify(s) + ': W ' + w + ' is in the lockstep');
    }));
  }));
});

test('the geometry is the watch\'s', () => {
  assert.equal(spanHours.FULL_HOURS, hourlyWindow.MAX_FORECAST_HOURS);
  assert.equal(spanHours.SCREEN_W, SCREEN_W);
  assert.equal(spanHours.LAYER_W, cDefine(C_TEST, 'EMERY_W'));
  const bottomViewH = read('src/c/appendix/bottom_view.h');
  assert.equal(spanHours.STRIP_MIN_W, cDefine(bottomViewH, 'BOTTOM_VIEW_LABEL_STRIP_MIN_W'));
  assert.equal(spanHours.STRIP_GAP, cDefine(bottomViewH, 'BOTTOM_VIEW_LABEL_GAP'));
  assert.equal(spanHours.LABEL_PAD, cDefine(read('src/c/layers/forecast_layer.c'), 'TEMP_LABEL_PAD'));
  // The hi/lo labels' font: GOTHIC_24 with Larger graph fonts, else GOTHIC_18; GOTHIC_18's
  // digit advance is the one the hour labels use with Larger graph fonts.
  assert.match(bottomViewH, /#define BOTTOM_VIEW_LABEL_FONT_KEY\s+FONT_KEY_GOTHIC_18\b/);
  assert.match(bottomViewH, /#define BOTTOM_VIEW_LABEL_FONT_KEY_LARGE\s+FONT_KEY_GOTHIC_24\b/);
  assert.match(read('src/c/appendix/bottom_view.c'),
    /config_large_graph_font\(\) \? BOTTOM_VIEW_LABEL_FONT_KEY_LARGE\s*: BOTTOM_VIEW_LABEL_FONT_KEY\)/);
  assert.match(SPAN_H, /#define FORECAST_LABEL_ADVANCE\(large\) \(\(large\) \? 7 : 6\)/);
  assert.equal(spanHours.DIGIT_W.small, 7);
  assert.equal(spanHours.DIGIT_W.large, 9);
  // With Bold values, each tier's bold face (bottom_view.c bottom_view_number_font), its digits
  // 1 px wider.
  assert.match(bottomViewH, /#define BOTTOM_VIEW_LABEL_FONT_KEY_BOLD\s+FONT_KEY_GOTHIC_18_BOLD\b/);
  assert.match(bottomViewH, /#define BOTTOM_VIEW_LABEL_FONT_KEY_LARGE_BOLD\s+FONT_KEY_GOTHIC_24_BOLD\b/);
  assert.match(read('src/c/appendix/bottom_view.c'),
    /config_large_graph_font\(\) \? BOTTOM_VIEW_LABEL_FONT_KEY_LARGE_BOLD\s*: BOTTOM_VIEW_LABEL_FONT_KEY_BOLD\)/);
  assert.deepEqual(spanHours.DIGIT_W_BOLD, { large: 10, small: 8 });
  // The digits are monospace in both faces, each its advance in the watch's own fonts (the
  // settings page's copy of them, watch-text.js).
  [[24, 'large'], [18, 'small']].forEach(([size, tier]) => '0123456789'.split('').forEach((d) => {
    assert.equal(WT.width(size, false, d), spanHours.DIGIT_W[tier], size + ' ' + d);
    assert.equal(WT.width(size, true, d), spanHours.DIGIT_W_BOLD[tier], size + ' bold ' + d);
  }));
  // The forecast's strip is its own: bottom_view sizes each graph's strip from that graph's
  // labels alone, so the health graph's step marks ("0.5", "12.5") never widen the forecast's
  // (the owner's, 2026-11-09).
  const bottomViewC = read('src/c/appendix/bottom_view.c');
  assert.match(bottomViewC,
    /int bottom_view_label_strip_w\(BottomViewSrc src\) \{\s*const int w = s_reported_w\[src\];/);
  const forecastC = read('src/c/layers/forecast_layer.c');
  assert.match(forecastC, /bottom_view_report_label_w\(BOTTOM_VIEW_SRC_FORECAST, content_w\);/);
  assert.doesNotMatch(forecastC, /BOTTOM_VIEW_SRC_HEALTH/);
  // A forecast with no left axis starts at the screen's edge on every view, the health graph on
  // its screen or not.
  assert.match(forecastC,
    /graph_left = axis_on \? bottom_view_graph_inset\(BOTTOM_VIEW_SRC_FORECAST\) : screen_left;/);
  // The long class's pitch.
  assert.equal(spanHours.PITCH_MIN, cDefine(SPAN_H, 'FORECAST_SPAN_LONG_PITCH_MIN'));
  assert.equal(spanHours.PITCH_MAX, cDefine(SPAN_H, 'FORECAST_SPAN_LONG_PITCH_MAX'));
  assert.equal(spanHours.PAD_FROM, cDefine(SPAN_H, 'FORECAST_SPAN_LONG_PAD_FROM'));
});

test('plotWidth: the whole screen with no left axis, else the layer less a two-digit label strip', () => {
  assert.equal(spanHours.plotWidth({ largeGraphFont: true }), 176, 'GOTHIC_24: 2 * 9 + 2 = 20, gap 2');
  assert.equal(spanHours.plotWidth({ largeGraphFont: false }), 180, 'GOTHIC_18: 2 * 7 + 2 = 16, gap 2');
  assert.equal(spanHours.plotWidth({ forecastAxisNumbers: 'axis', largeGraphFont: true }), 176);
  ['graph', 'off'].forEach((numbers) => [true, false].forEach((large) => {
    assert.equal(spanHours.plotWidth({ forecastAxisNumbers: numbers, largeGraphFont: large }), 200,
      numbers + ' ' + large);
  }));
  // The betas' 'beside' and junk read as On axis (forecast-axis.js numbers).
  assert.equal(spanHours.plotWidth({ forecastAxisNumbers: 'beside', largeGraphFont: true }), 176);
  assert.equal(forecastAxis.numbers({ forecastAxisNumbers: 'beside' }), forecastAxis.AXIS);
  assert.equal(spanHours.plotWidth(null), 180, 'nothing stored: no Larger graph fonts, On axis');
});

test('plotWidth: Bold values widens the strip a px a digit, On axis alone', () => {
  // forecast-axis.js numbersBold: the bold face's digits, 10 px in GOTHIC_24_BOLD, 8 in
  // GOTHIC_18_BOLD.
  assert.equal(spanHours.plotWidth({ largeGraphFont: true, statusBoldAll: true }), 174, '2 * 10 + 2 = 22, gap 2');
  assert.equal(spanHours.plotWidth({ largeGraphFont: false, statusBoldAll: true }), 178, '2 * 8 + 2 = 18, gap 2');
  assert.equal(spanHours.plotWidth({ statusBoldAll: true }), 178, 'no Larger graph fonts stored');
  // Only stored exactly true (status-thresholds.js boldAll).
  ['true', 1, false, null].forEach((v) =>
    assert.equal(spanHours.plotWidth({ largeGraphFont: true, statusBoldAll: v }), 176, JSON.stringify(v)));
  // No strip, no digits: the whole screen On graph or Off.
  ['graph', 'off'].forEach((numbers) => [true, false].forEach((large) => {
    assert.equal(spanHours.plotWidth({ forecastAxisNumbers: numbers, largeGraphFont: large, statusBoldAll: true }),
      200, numbers + ' ' + large);
  }));
});

test('plotWidth: a health graph never widens the forecast\'s strip', () => {
  // Every Health mode and preset: the forecast's own two-digit hi/lo strip, 20 px with Larger
  // graph fonts and 16 px without, whatever the health graph's step marks need.
  ['all', 'off', 'slot', 'status'].forEach((healthMode) => [[true, 176], [false, 180]].forEach(([large, w]) => {
    assert.equal(spanHours.plotWidth({ largeGraphFont: large, healthMode: healthMode }), w,
      healthMode + ' ' + large);
  }));
  ['fullCal', 'compactCal', 'compactDense', 'noCal', 'weatherOnly'].forEach((layoutPreset) => {
    assert.equal(spanHours.plotWidth({ layoutPreset: layoutPreset, healthMode: 'all', largeGraphFont: false }),
      180, layoutPreset);
  });
  // The health graph on the forecast's own screen, either band order.
  [SHARED_VIEW, Object.assign({}, SHARED_VIEW, { viewTop0: 'forecast', viewBody0: 'health' })]
    .forEach((layout) => {
      assert.equal(spanHours.plotWidth(Object.assign({ largeGraphFont: true }, layout)), 176);
      assert.equal(spanHours.plotWidth(Object.assign({ largeGraphFont: false }, layout)), 180);
    });
});

test('plotWidth: with no left axis the forecast spans the screen beside a health graph too', () => {
  // The health graph on the forecast's own screen (the owner's, 2026-11-07), On graph or Off, in
  // either font and either band order: the health graph on top of the forecast, or under it.
  ['graph', 'off'].forEach((numbers) => {
    [SHARED_VIEW, Object.assign({}, SHARED_VIEW, { viewTop0: 'forecast', viewBody0: 'health' })]
      .forEach((layout) => {
        const s = (large) => Object.assign({ forecastAxisNumbers: numbers, largeGraphFont: large }, layout);
        assert.equal(spanHours.plotWidth(s(true)), 200, numbers + ' G24');
        assert.equal(spanHours.plotWidth(s(false)), 200, numbers + ' G18');
        assert.equal(spanHours.longHours(Object.assign({ provider: 'dwd' }, s(true))), 66);
        assert.equal(spanHours.longHours(Object.assign({ provider: 'dwd' }, s(false))), 66);
      });
  });
  // The custom-two-graphs fixture: the Default view's forecast alone, views 2 and 3 beside the
  // health graph. Every view spans the screen with no left axis; On axis every view keeps the
  // forecast's own strip, the fixture's own font (GOTHIC_18): 60.
  const two = JSON.parse(read('fixtures/custom-two-graphs.json')).claySettings;
  assert.deepEqual([two.viewTop0, two.viewBody0, two.viewTop1, two.viewBody1, two.viewTop2, two.viewBody2],
    ['cal2', 'forecast', 'health', 'forecast', 'forecast', 'health']);
  const off = Object.assign({}, two, { forecastAxisNumbers: 'off', largeGraphFont: true });
  assert.equal(spanHours.plotWidth(off), 200);
  assert.equal(spanHours.longHours(off), 66);
  assert.equal(spanHours.longHours(Object.assign({}, off, { viewBody0: 'none' })), 66);
  assert.equal(spanHours.longHours(two), 60);
});

test('feedHours: OpenWeatherMap 48, Weather Underground 49, every other provider the full 68', () => {
  const providerItem = schema.tabs.reduce((acc, t) => acc.concat(...t.sections.map((s) => s.items)), [])
    .find((it) => it.messageKey === 'provider');
  const ids = providerItem.options.map((o) => o[1]);
  assert.deepEqual(ids.slice().sort(),
    ['dwd', 'metno', 'openmeteo', 'openweathermap', 'tomorrowio', 'wunderground', 'yandex']);
  const providerReadings = require('../../../src/pkjs/weather/domain/provider-readings.js');
  assert.deepEqual(ids.filter((id) => providerReadings.hours(id)), ['openweathermap', 'wunderground'],
    'the short feeds are providers the picker offers');
  const want = { openweathermap: 48, wunderground: 49 };
  ids.forEach((id) => assert.equal(spanHours.feedHours({ provider: id }), want[id] || 68, id));
  // The short feeds' sources: WU's 48-hour endpoint plus the hour in progress the anchor
  // prepends; OWM's One Call 3.0 hourly list (48 hours: test/weather/adapter/providers/openweathermap.test.js sends 48
  // at the long span).
  assert.match(read('src/pkjs/weather/adapter/providers/wunderground.js'), /\/forecast\/hourly\/48hour\.json/);
  assert.match(read('src/pkjs/weather/adapter/providers/openweathermap.js'), /data\/3\.0\/onecall/);
  // Unknown, absent and inherited ids read as the full feed.
  [{ provider: 'nope' }, { provider: 'toString' }, { provider: '__proto__' }, {}, null, undefined,
    { provider: 48 }].forEach((s) => assert.equal(spanHours.feedHours(s), 68, JSON.stringify(s)));
});

test('longHours and spanOptions: the label for each provider and layout', () => {
  const FULL = ['dwd', 'metno', 'openmeteo', 'tomorrowio', 'yandex', 'nope', undefined];
  const layouts = [
    // [settings, a full feed's label, a short feed's label]. A full feed holds at the 3 px
    // floor; OWM's 48 and WU's 49 take the whole pitch that reaches the edge (4 px beside the
    // label strip, 5 px on the whole screen), and the hours past it are cut.
    [{ largeGraphFont: true, healthMode: 'all' }, 58, 44],              // the default layout
    [{ largeGraphFont: true }, 58, 44],                                 // no health graph
    [{ largeGraphFont: true, forecastAxisNumbers: 'axis' }, 58, 44],
    [{ largeGraphFont: false, healthMode: 'all' }, 60, 45],             // GOTHIC_18, health graph too
    [{ largeGraphFont: false }, 60, 45],                                // GOTHIC_18 labels
    [{ largeGraphFont: false, healthMode: 'status' }, 60, 45],
    [{ largeGraphFont: true, forecastAxisNumbers: 'graph' }, 66, 40],
    [{ largeGraphFont: true, forecastAxisNumbers: 'off' }, 66, 40],
    [{ largeGraphFont: true, forecastAxisNumbers: 'off', healthMode: 'all' }, 66, 40],
    [{ largeGraphFont: false, forecastAxisNumbers: 'off' }, 66, 40],
    [Object.assign({ largeGraphFont: true, forecastAxisNumbers: 'off' }, SHARED_VIEW), 66, 40],
    [Object.assign({ largeGraphFont: false, forecastAxisNumbers: 'graph' }, SHARED_VIEW), 66, 40],
    [Object.assign({ largeGraphFont: true }, SHARED_VIEW), 58, 44],
    // Bold values: the bold digits' wider strip (174 px, 178 px) costs the short feeds an hour,
    // and the full feed an hour without Larger graph fonts.
    [{ largeGraphFont: true, statusBoldAll: true }, 58, 43],
    [{ largeGraphFont: true, statusBoldAll: true, healthMode: 'all' }, 58, 43],
    [{ largeGraphFont: false, statusBoldAll: true }, 59, 44],
    [{ largeGraphFont: true, statusBoldAll: true, forecastAxisNumbers: 'graph' }, 66, 40],
    [{ largeGraphFont: false, statusBoldAll: true, forecastAxisNumbers: 'off' }, 66, 40]
  ];
  layouts.forEach(([layout, full, short]) => {
    FULL.forEach((provider) => {
      const s = Object.assign({ provider: provider }, layout);
      assert.equal(spanHours.longHours(s), full, JSON.stringify(s));
      assert.deepEqual(spanHours.spanOptions(s),
        [['12 h', '12'], ['24 h', '24'], [full + ' h', '48']]);
    });
    ['openweathermap', 'wunderground'].forEach((provider) => {
      const s = Object.assign({ provider: provider }, layout);
      assert.equal(spanHours.longHours(s), short, JSON.stringify(s));
    });
  });
  assert.deepEqual(spanHours.spanOptions({ provider: 'openweathermap', largeGraphFont: true }),
    [['12 h', '12'], ['24 h', '24'], ['44 h', '48']]);
  assert.deepEqual(spanHours.spanOptions({ provider: 'wunderground', largeGraphFont: true }),
    [['12 h', '12'], ['24 h', '24'], ['44 h', '48']]);
});

test('shownHours: the hours each span draws, as the watch fits its grid to the plot', () => {
  const emery = platform.computeEnv({ platform: 'emery' });
  const basalt = platform.computeEnv({ platform: 'basalt' });
  // emery's 24 h grid keeps its 8 px pitch: 22 hours beside the left axis (its 176 px plot),
  // 25 of the 26 sent without one; 12 h fits 12 whole columns; the long span is longHours'.
  const defaults = { largeGraphFont: true, healthMode: 'all' };   // a 176 px plot beside the strip
  assert.equal(spanHours.plotWidth(defaults), 176);
  assert.equal(spanHours.shownHours(defaults, emery), 22);
  assert.equal(spanHours.shownHours({}, emery), 23, 'a 180 px plot: 22.5 hours');
  assert.equal(spanHours.shownHours(Object.assign({ forecastAxisNumbers: 'graph' }, defaults), emery), 25);
  assert.equal(spanHours.shownHours({ forecastAxisNumbers: 'off' }, emery), 25);
  assert.equal(spanHours.shownHours({ forecastHours: '12' }, emery), 12);
  // Bold values: 22 hours in the 178 px plot, as in the 174 px one with Larger graph fonts.
  assert.equal(spanHours.shownHours({ statusBoldAll: true }, emery), 22, '178 px: 22.25 hours');
  assert.equal(spanHours.shownHours(Object.assign({ statusBoldAll: true }, defaults), emery), 22, '174 px');
  assert.equal(spanHours.shownHours({ statusBoldAll: true, forecastAxisNumbers: 'off' }, emery), 25);
  assert.equal(spanHours.shownHours({ forecastHours: '48' }, emery), spanHours.longHours({ forecastHours: '48' }, emery));
  // The 144 px watches: 24 h at 7 px over the plot right of the label strip, whatever is stored.
  assert.equal(spanHours.shownHours({}, basalt), 18);
  assert.equal(spanHours.shownHours({ statusBoldAll: true }, basalt), 18, 'in bold too');
  assert.equal(spanHours.shownHours({ forecastHours: '12' }, basalt), 18);
  // The grids, lockstep with the watch's headers and the hours the phone sends.
  const span = read('src/c/appendix/forecast_span.h');
  assert.equal(1 + 2 * cDefine(span, 'FORECAST_SPAN_DAY_PAD') + cDefine(span, 'FORECAST_SPAN_DAY_BAR_W'), 8);
  assert.equal(cDefine(span, 'FORECAST_SPAN_HALF_SLOTS'), 12);
  assert.equal(cDefine(span, 'FORECAST_SPAN_DAY_SENT'), 26);
  assert.equal(require('../../../src/pkjs/weather/domain/forecast-span.js').DAY_WIDE_HOURS, 26);
  const grid = read('src/c/appendix/forecast_grid.h');
  const small = grid.slice(grid.indexOf('DISPLAY_WIDTH_144'));
  assert.equal(1 + 2 * cDefine(small, 'FORECAST_GRID_PAD') + cDefine(small, 'FORECAST_GRID_BAR_W'), 7);
});

test('feedHours with the reading picks: the shortest feed of the providers each graph reading comes from', () => {
  const picked = (over) => Object.assign({ provider: 'dwd', barSource: 'rain',
    secondaryLine: 'precip_prob', thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', owmApiKey: 'k' }, over);
  assert.equal(spanHours.feedHours(picked({})), 68);
  assert.equal(spanHours.feedHours(picked({ weatherSourceRainAmount: 'openweathermap' })), 48, 'the rain');
  assert.equal(spanHours.feedHours(picked({ weatherSourceRainChance: 'openweathermap', barSource: 'off',
    secondaryLine: 'off' })), 48, 'the rain is sent whether the graph draws it or not');
  assert.equal(spanHours.feedHours(picked({ weatherSourceWind: 'wunderground' })), 49,
    'the wind too, with no wind or gust line');
  assert.equal(spanHours.feedHours(picked({ weatherSourceCloud: 'openweathermap' })), 48,
    'a reading only some screens draw counts as drawn: the page does not know the watch');
  assert.equal(spanHours.feedHours(picked({ weatherSourceTemperature: 'openweathermap', owmApiKey: '' })), 68,
    'a pick without its key follows the Provider');
  assert.equal(spanHours.feedHours({ provider: 'yandex', weatherSourceTemperature: 'openweathermap',
    owmApiKey: 'k' }), 48, 'a picked temperature counts like any other reading');
  assert.equal(spanHours.feedHours({ provider: 'openweathermap', weatherSourceTemperature: 'dwd', owmApiKey: 'k' }), 48,
    'the Provider\'s own readings still count');
});

test('a provider whose feed stops short sends every reading: no reading of it is filled from a fuller feed', () => {
  const providerReadings = require('../../../src/pkjs/weather/domain/provider-readings.js');
  Object.keys(providerReadings.PROVIDERS).filter((id) => providerReadings.hours(id)).forEach((id) => {
    assert.deepEqual(providerReadings.READING_IDS.filter((r) => !providerReadings.serves(id, r)), [], id);
  });
});

test('the graph readings are those with an hourly series the payload sends', () => {
  const model = require('../../../src/pkjs/weather/domain/forecast-model.js');
  const providerReadings = require('../../../src/pkjs/weather/domain/provider-readings.js');
  assert.deepEqual(spanHours.GRAPH_READINGS, providerReadings.READING_IDS.filter((id) =>
    providerReadings.keysOf(id).some((key) => model.GRAPH_SERIES.indexOf(key) !== -1)));
});

// Grid lines (ADR 0013): with Larger graph fonts off, the watch prints the high and low in
// GOTHIC_24 while the graph's grid lines print their values, so On axis the strip is GOTHIC_24's.
test('plotWidth: grid lines with their values size the strip as Larger graph fonts does', () => {
  const axis = { provider: 'dwd', forecastAxisNumbers: 'axis', largeGraphFont: false };
  const grid = (over) => Object.assign({}, axis, over);
  assert.equal(spanHours.plotWidth(axis), 180, 'GOTHIC_18');
  ['auto', 'left', 'right', 'both'].forEach((v) =>
    assert.equal(spanHours.plotWidth(grid({ gridLines: true, gridValues: v })), 176, v + ': GOTHIC_24'));
  assert.equal(spanHours.plotWidth(grid({ gridLines: true, gridValues: 'off' })), 180, 'the lines alone: GOTHIC_18');
  assert.equal(spanHours.plotWidth(grid({ gridLines: false, gridValues: 'both' })), 180, 'no lines');
  assert.equal(spanHours.plotWidth(grid({ gridLines: true, statusBoldAll: true })), 174, 'bold GOTHIC_24');
  assert.equal(spanHours.plotWidth(grid({ gridLines: true, forecastAxisNumbers: 'graph' })), 200, 'no strip On graph');
  // The long label's hours follow.
  assert.notEqual(spanHours.longHours(grid({ gridLines: true })), spanHours.longHours(axis),
    'Grid lines on moves the long span\'s hours');
  assert.equal(spanHours.longHours(grid({ gridLines: true })), spanHours.longHours(grid({ largeGraphFont: true })));
  assert.equal(forecastAxis.numbersLarge(grid({ gridLines: true })), true);
  assert.equal(forecastAxis.numbersLarge(axis), false);
  assert.equal(forecastAxis.numbersLarge({ largeGraphFont: true }), true);
});

test('a days graph on emery: 3 days and 5 days after the hourly lengths, named so; off emery the 24 h default', () => {
  const BASALT = platform.computeEnv({ platform: 'basalt' });
  assert.deepEqual(spanHours.spanOptions({}, EMERY).map((o) => o[0]).slice(3), ['3 days', '5 days']);
  assert.equal(spanHours.spanOptions({}, BASALT).length, 3, 'only emery draws a days graph');
  assert.equal(spanHours.spanOptions({}).length, 3, 'without an env, the hourly lengths alone');
  assert.equal(spanHours.spanLabel({ forecastHours: '72' }, EMERY), '3 days');
  assert.equal(spanHours.spanLabel({ forecastHours: '120' }, EMERY), '5 days');
  assert.equal(spanHours.spanLabel({ forecastHours: '120' }, BASALT), '24 h');
  assert.equal(spanHours.spanLabel({ forecastHours: '12' }, EMERY), '12 h');
});

test('axisDrawn: a days graph has no axis strip, so On axis draws On graph, and Auto draws Both; every other graph '
  + 'as stored', () => {
  const days = { forecastHours: '120', forecastAxisNumbers: 'axis', gridValues: 'auto' };
  const drawn = spanHours.axisDrawn(days, EMERY);
  assert.equal(forecastAxis.numbers(drawn), forecastAxis.GRAPH);
  assert.equal(forecastAxis.gridValues(drawn), 'both', 'Grid line values\' Auto on both sides (the owner, 19 Dec)');
  assert.equal(days.forecastAxisNumbers, 'axis', 'the stored settings untouched');
  assert.equal(days.gridValues, 'auto');
  ['left', 'right', 'off'].forEach((v) => assert.equal(
    forecastAxis.gridValues(spanHours.axisDrawn(Object.assign({}, days, { gridValues: v }), EMERY)), v, 'a side stays'));
  const offAuto = { forecastHours: '72', forecastAxisNumbers: 'off' };
  assert.equal(forecastAxis.gridValues(spanHours.axisDrawn(offAuto, EMERY)), 'both', 'beside High and low Off too');
  assert.equal(offAuto.gridValues, undefined, 'untouched');
  assert.equal(drawn.forecastHours, '120');
  assert.equal(forecastAxis.numbers(spanHours.axisDrawn({ forecastHours: '120' }, EMERY)), forecastAxis.GRAPH,
    'an absent pick reads On axis, so On graph too');
  const off = { forecastHours: '72', forecastAxisNumbers: 'off', gridValues: 'left' };
  assert.equal(spanHours.axisDrawn(off, EMERY), off, 'Off and a side as they are');
  const hourly = { forecastHours: '24', forecastAxisNumbers: 'axis' };
  assert.equal(spanHours.axisDrawn(hourly, EMERY), hourly);
  assert.equal(spanHours.axisDrawn(days, platform.computeEnv({ platform: 'basalt' })), days, 'off emery, an hourly graph');
});

// A round watch (the Pebble Round 2): the circle leaves each screen's graph a width of its own, so
// its counts are asked for with the graph's frame (page/layout/watch-layout.js graphWidth).
const ROUND = platform.computeEnv({ platform: 'gabbro' });
const WL = require('../../../src/pkjs/page/layout/watch-layout.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const presets = require('../../../src/pkjs/page/layout/screen-presets.js');

test('a round watch: ROUND_W is the default screen\'s graph, and the lockstep covers every graph a screen has', () => {
  const DEFAULTS = { layoutPreset: 'compactCal', swapClockStatus: true, healthMode: 'off', radarMode: 'countdown' };
  assert.equal(spanHours.ROUND_W, WL.graphWidth(DEFAULTS, ROUND, 0));
  const widest = cDefine(DUMP, 'W_MAX_ROUND'), seen = {};
  presets.cards(ROUND).forEach(({ kind, cal }) => {
    const S = Object.assign({ layoutPreset: 'custom', viewCount: '1', healthMode: 'all', radarMode: 'graph' },
      M.compileKeys(presets.screenOf(kind, cal, ROUND), 0));
    const w = WL.graphWidth(S, ROUND, 0);
    if (!w) { return; }   // no forecast graph
    seen[w] = true;
    ['axis', 'graph', 'off'].forEach((numbers) => [true, false].forEach((bold) => {
      const plot = spanHours.plotWidth({ forecastAxisNumbers: numbers, largeGraphFont: true, statusBoldAll: bold },
        ROUND, w);
      assert.ok(plot >= W_MIN && plot <= widest, kind.id + ' ' + cal + ': W ' + plot);
    }));
  });
  assert.ok(Object.keys(seen).length > 1, 'the screens\' graphs differ in width: ' + Object.keys(seen));
});

test('a round watch\'s plot is the graph\'s own frame, less the label strip On axis', () => {
  const strip = (over) => 242 - spanHours.plotWidth(Object.assign({ forecastAxisNumbers: 'axis' }, over), ROUND, 242);
  assert.equal(strip({ largeGraphFont: true }), 22);
  assert.equal(strip({ largeGraphFont: false }), 18);
  assert.equal(strip({ largeGraphFont: true, statusBoldAll: true }), 24, 'in bold');
  ['graph', 'off'].forEach((numbers) =>
    assert.equal(spanHours.plotWidth({ forecastAxisNumbers: numbers }, ROUND, 216), 216, numbers));
});

test('a round watch names the hours its wider graphs show, screen by screen', () => {
  const graph = { forecastAxisNumbers: 'graph', largeGraphFont: true }, axis = Object.assign({}, graph, { forecastAxisNumbers: 'axis' });
  const names = (S, w) => spanHours.hourOptions(S, ROUND, w).map((o) => o[0]);
  assert.deepEqual(names(graph), ['12 h', '24 h', '60 h'], 'a full feed at 4 px on the default screen');
  assert.deepEqual(names(axis), ['12 h', '24 h', '55 h']);
  assert.deepEqual(names(graph, 200), ['12 h', '24 h', '66 h'], 'as many as the Pebble Time 2 on as narrow a graph');
  assert.equal(spanHours.spanLabel(Object.assign({ forecastHours: '48' }, graph), ROUND, 216), '54 h');
  // The hours each length draws, 24 h at 10 px and 12 h at 20.
  const shown = (S, hours, w) => spanHours.shownHours(Object.assign({}, S, { forecastHours: hours }), ROUND, w);
  assert.deepEqual(['12', '24', '48'].map((h) => shown(graph, h)), [12, 24, 60]);
  assert.deepEqual(['12', '24', '48'].map((h) => shown(axis, h)), [12, 22, 55]);
  // Its days graphs follow the hourly lengths, as on the Pebble Time 2.
  assert.deepEqual(spanHours.spanOptions(graph, ROUND).map((o) => o[0]).slice(3), ['3 days', '5 days']);
});

test('dayPitch: the 24 h grid\'s 8 px, or the pitch whose last hour reaches a wider plot\'s edge', () => {
  assert.equal(spanHours.dayPitch(26, 200), 8, 'emery');
  assert.equal(spanHours.dayPitch(24, 200), 9, 'emery, two hours short of its plot');
  assert.equal(spanHours.dayPitch(26, 176), 8);
  assert.equal(spanHours.dayPitch(26, 242), 10);
});

test('a graph\'s frame moves nothing on a watch that is not round', () => {
  [undefined, EMERY, platform.computeEnv({ platform: 'basalt' }), platform.computeEnv({ platform: 'aplite' })].forEach((env) => {
    ['12', '24', '48'].forEach((forecastHours) => ['axis', 'graph'].forEach((forecastAxisNumbers) => {
      const S = { forecastHours: forecastHours, forecastAxisNumbers: forecastAxisNumbers, largeGraphFont: true };
      assert.equal(spanHours.plotWidth(S, env, 242), spanHours.plotWidth(S));
      assert.equal(spanHours.shownHours(S, env, 242), spanHours.shownHours(S, env));
      assert.deepEqual(spanHours.spanOptions(S, env, 242), spanHours.spanOptions(S, env));
      assert.equal(spanHours.spanLabel(S, env, 242), spanHours.spanLabel(S, env));
    }));
  });
});
