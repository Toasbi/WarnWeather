// test/weather/domain/forecast-span.test.js
// The forecast graph's time span (src/pkjs/weather/domain/forecast-span.js): the stored 12/24/48 ('48' is the
// long span's token, labelled by the whole hours it shows: forecast-span-hours.js), the hours
// the phone sends a watch (14 / 24 / 68 on emery
// only, 26 for 24 h with no left axis, 24 everywhere else and on an unknown watch), the option
// telemetry reports, the inbox budget's span, the render signature's part, and the lockstep
// pins: the C buffers and class bounds (src/c/appendix/forecast_span.h FORECAST_MAX_ENTRIES,
// FORECAST_SPAN_HALF_SENT, FORECAST_SPAN_DAY_SENT) and the lengths a screen takes (docs/adr/0016).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const forecastSpan = require('../../../src/pkjs/weather/domain/forecast-span.js');
const hourlyWindow = require('../../../src/pkjs/weather/domain/hourly-window.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const forecastSpanHours = require('../../../src/pkjs/weather/domain/forecast-span-hours.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');

const env = (p) => platform.computeEnv(p ? { platform: p } : null);
const OTHERS = ['basalt', 'diorite', 'flint', 'aplite'];

test('storedHours: 12, 24 or 48 as stored; 24 for absent or junk', () => {
  assert.equal(forecastSpan.storedHours({ forecastHours: '12' }), 12);
  assert.equal(forecastSpan.storedHours({ forecastHours: '24' }), 24);
  assert.equal(forecastSpan.storedHours({ forecastHours: '48' }), 48);
  assert.equal(forecastSpan.storedHours({ forecastHours: 48 }), 48, 'a number reads the same');
  assert.equal(forecastSpan.storedHours({ forecastHours: 12 }), 12);
  assert.equal(forecastSpan.storedHours({}), 24);
  assert.equal(forecastSpan.storedHours({ forecastHours: '36' }), 24);
  assert.equal(forecastSpan.storedHours({ forecastHours: 'junk' }), 24);
  assert.equal(forecastSpan.storedHours({ forecastHours: null }), 24);
  assert.equal(forecastSpan.storedHours(null), 24);
  assert.equal(forecastSpan.storedHours(undefined), 24);
});

test('hours: the hours sent for the stored span on emery (14 / 24 / 68), 24 on every other watch and an unknown one', () => {
  assert.deepEqual(['12', '24', '48', '36', undefined].map((v) =>
    forecastSpan.hours({ forecastHours: v }, env('emery'))), [14, 24, 68, 24, 24]);
  assert.equal(forecastSpan.hours({ forecastHours: '12' }, env('emery')), forecastSpan.HALF_SENT_HOURS);
  assert.equal(forecastSpan.hours({ forecastHours: '48' }, env('emery')), hourlyWindow.MAX_FORECAST_HOURS);
  OTHERS.concat([null]).forEach((p) => {
    ['12', '24', '48'].forEach((v) => {
      assert.equal(forecastSpan.hours({ forecastHours: v }, env(p)), 24, p + ' ' + v);
    });
  });
  assert.equal(forecastSpan.hours({ forecastHours: '48' }, null), 24, 'no env at all');
  assert.equal(forecastSpan.hours(null, env('emery')), 24, 'no settings');
});

test('hours: 24 h sends 26 on a known emery with no left axis (the numbers On graph or Off)', () => {
  const NO_AXIS = [{ forecastAxisNumbers: 'graph' }, { forecastAxisNumbers: 'off' }];
  const AXIS = [{}, { forecastAxisNumbers: 'axis' }, { forecastAxisNumbers: 'beside' },
    { forecastAxisNumbers: 'junk' }];
  [undefined, '24', 'junk'].forEach((v) => {
    NO_AXIS.forEach((a) => {
      const s = Object.assign({ forecastHours: v }, a);
      assert.equal(forecastSpan.hours(s, env('emery')), forecastSpan.DAY_WIDE_HOURS, JSON.stringify(s));
      // Every other watch and an unknown one: 24, whatever is stored.
      OTHERS.concat([null]).forEach((p) => assert.equal(forecastSpan.hours(s, env(p)), 24, String(p)));
    });
    AXIS.forEach((a) => {
      const s = Object.assign({ forecastHours: v }, a);
      assert.equal(forecastSpan.hours(s, env('emery')), 24, 'On axis keeps today\'s 24: ' + JSON.stringify(s));
    });
  });
  // 12 h and the long span send the same hours wherever the numbers go.
  NO_AXIS.concat(AXIS).forEach((a) => {
    assert.equal(forecastSpan.hours(Object.assign({ forecastHours: '12' }, a), env('emery')), 14);
    assert.equal(forecastSpan.hours(Object.assign({ forecastHours: '48' }, a), env('emery')), 68);
  });
  assert.equal(forecastSpan.DAY_WIDE_HOURS, 26);
  // ceil(200 / 8) + 1: the screen-wide plot at the 24 h grid's 8 px pitch, plus the hour whose
  // vertex lies at or past the right edge.
  assert.equal(forecastSpan.DAY_WIDE_HOURS, Math.ceil(200 / 8) + 1);
});

test('option: the stored option on emery (12 / 24 / 48, categorical), 24 on every other watch and an unknown one', () => {
  assert.deepEqual(['12', '24', '48', '36', undefined].map((v) =>
    forecastSpan.option({ forecastHours: v }, env('emery'))), [12, 24, 48, 24, 24]);
  OTHERS.concat([null]).forEach((p) => {
    ['12', '24', '48'].forEach((v) => {
      assert.equal(forecastSpan.option({ forecastHours: v }, env(p)), 24, p + ' ' + v);
    });
  });
  assert.equal(forecastSpan.option({ forecastHours: '48' }, null), 24, 'no env at all');
});

test('maxHours: 68 on emery, 24 elsewhere', () => {
  assert.equal(forecastSpan.maxHours(env('emery')), 68);
  OTHERS.concat([null]).forEach((p) => assert.equal(forecastSpan.maxHours(env(p)), 24, String(p)));
  assert.equal(forecastSpan.maxHours(null), 24);
});

test('signature: empty for the default and an absent key, the stored option otherwise (\'48\', not 68)', () => {
  assert.equal(forecastSpan.signature({}), '');
  assert.equal(forecastSpan.signature(null), '');
  assert.equal(forecastSpan.signature({ forecastHours: '24' }), '');
  assert.equal(forecastSpan.signature({ forecastHours: 'junk' }), '');
  assert.equal(forecastSpan.signature({ forecastHours: '12' }), '12');
  assert.equal(forecastSpan.signature({ forecastHours: '48' }), '48');
  // 24 h with no left axis sends 26: the numbers' place re-signs there, and only there.
  assert.equal(forecastSpan.signature({ forecastAxisNumbers: 'graph' }), '26');
  assert.equal(forecastSpan.signature({ forecastHours: '24', forecastAxisNumbers: 'off' }), '26');
  assert.equal(forecastSpan.signature({ forecastAxisNumbers: 'axis' }), '');
  assert.equal(forecastSpan.signature({ forecastAxisNumbers: 'beside' }), '');
  ['graph', 'off', 'axis'].forEach((nums) => {
    assert.equal(forecastSpan.signature({ forecastHours: '12', forecastAxisNumbers: nums }), '12');
    assert.equal(forecastSpan.signature({ forecastHours: '48', forecastAxisNumbers: nums }), '48');
  });
});

test('lockstep: FORECAST_MAX_ENTRIES in forecast_span.h is MAX_FORECAST_HOURS on emery, 24 elsewhere', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', '../src/c/appendix/forecast_span.h'), 'utf8');
  const m = src.match(/#if defined\(PBL_PLATFORM_EMERY\)[\s\S]*?#define FORECAST_MAX_ENTRIES (\d+)[\s\S]*?#else\s*#define FORECAST_MAX_ENTRIES (\d+)/);
  assert.ok(m, 'forecast_span.h keeps its emery / else FORECAST_MAX_ENTRIES arms');
  assert.equal(Number(m[1]), hourlyWindow.MAX_FORECAST_HOURS);
  assert.equal(Number(m[2]), hourlyWindow.FORECAST_HOURS);
  assert.equal(forecastSpan.DAY_HOURS, hourlyWindow.FORECAST_HOURS);
  // forecast-span-hours.js' 24 h span (the webview loads it, and it cannot read
  // hourly-window.js) is the same 24.
  assert.equal(forecastSpanHours.DAY_HOURS, hourlyWindow.FORECAST_HOURS);
  // 68 = ceil(200 / 3) + 1: the widest plot (the whole 200 px screen: the numbers On graph or
  // Off draw no left axis) at the 3 px pitch floor, plus the hour whose vertex lies past the
  // right edge.
  assert.equal(hourlyWindow.MAX_FORECAST_HOURS, 68);
  assert.equal(hourlyWindow.MAX_FORECAST_HOURS, Math.ceil(200 / 3) + 1);
  // The 12 h class's bound is the hours the 12 h option sends; the 24 h class's, the hours
  // 24 h sends with no left axis.
  const half = src.match(/#define FORECAST_SPAN_HALF_SENT\s+(\d+)/);
  assert.ok(half, 'forecast_span.h defines FORECAST_SPAN_HALF_SENT');
  assert.equal(Number(half[1]), forecastSpan.HALF_SENT_HOURS);
  const day = src.match(/#define FORECAST_SPAN_DAY_SENT\s+(\d+)/);
  assert.ok(day, 'forecast_span.h defines FORECAST_SPAN_DAY_SENT');
  assert.equal(Number(day[1]), forecastSpan.DAY_WIDE_HOURS);
  // The platform fact and the C arm name the same watches: those built as emery.
  const fact = fs.readFileSync(path.join(__dirname, '..', '..', '../src/pkjs/config-ui/lib/platform.js'), 'utf8');
  assert.match(fact, /var FORECAST_SPAN_PLATFORMS = EMERY_CLASS;/);
});

test('lockstep: the screen editor\'s Forecast lengths are CHOICES and DAYS_CHOICES, the stored one hidden at the long span', () => {
  let item = null;
  schema.tabs.forEach((t) => t.sections.forEach((s) => s.items.forEach((it) => {
    if (it.messageKey === 'forecastHours') { item = it; }
  })));
  // The length is each screen's (docs/adr/0016): no row shows the stored one, which stays, hidden,
  // as what a screen without a length of its own draws. A new install's is the long span (a
  // preset's screens draw it); DAY_HOURS is what an absent value reads, the span an install from
  // before the key keeps.
  assert.ok(item, 'the schema keeps forecastHours');
  assert.equal(item.type, 'hidden');
  assert.equal(item.defaultValue, forecastSpan.CHOICES[2]);
  assert.equal(forecastSpan.storedHours({}), forecastSpan.DAY_HOURS);
  // The lengths a screen takes (view-cycle.js GRAPH_LENGTHS, the screen editor's picker) are the
  // stored values: CHOICES, then on emery a days graph's 3 days and 5 days (DAYS_CHOICES, ADR 0014).
  assert.deepEqual(VC.GRAPH_LENGTHS, forecastSpan.CHOICES.concat(forecastSpanHours.DAYS_CHOICES));
  // Their labels are forecast-span-hours.js spanOptions: whatever the provider and layout, the
  // values are CHOICES; only the long span's label moves.
  const EMERY = { forecastSpan: true };
  [{}, { provider: 'openweathermap' }, { provider: 'wunderground', forecastAxisNumbers: 'off' },
    { provider: 'metno', largeGraphFont: true }].forEach((s) => {
    assert.deepEqual(forecastSpanHours.spanOptions(s).map((o) => o[1]), forecastSpan.CHOICES,
      JSON.stringify(s));
    assert.deepEqual(forecastSpanHours.spanOptions(s, EMERY).map((o) => o[1]), VC.GRAPH_LENGTHS,
      'emery ' + JSON.stringify(s));
  });
  assert.deepEqual(forecastSpanHours.spanOptions({}, EMERY).slice(3), [['3 days', '72'], ['5 days', '120']]);
});

test('a full feed at the default emery layout is labelled 58 h, its whole hours at the 3 px pitch', () => {
  // The page's plot (forecast-span-hours.js plotWidth) is the watch's: the two-digit hi/lo
  // labels' 20 px strip in GOTHIC_24, graph_left 22, 198 - 22 = 176 px, the default Health
  // (Status + Graph) on or off (each graph has its own strip). 58, a full feed held at the 3 px
  // floor and running past the edge.
  const PITCH = 3;
  const page = forecastSpanHours.plotWidth({ largeGraphFont: true, healthMode: 'all' });
  assert.equal(page, 176);
  assert.equal(forecastSpanHours.plotWidth({ largeGraphFont: true, healthMode: 'off' }), 176);
  assert.equal(Math.floor(page / PITCH), 58, 'whole hours');
  assert.equal(forecastSpanHours.wholeHours(hourlyWindow.MAX_FORECAST_HOURS, page), 58);
  assert.ok(hourlyWindow.MAX_FORECAST_HOURS * PITCH >= page, 'a full feed reaches the edge');
  assert.equal(forecastSpanHours.longHours({ provider: 'openmeteo', largeGraphFont: true,
    healthMode: 'all' }), 58);
});
