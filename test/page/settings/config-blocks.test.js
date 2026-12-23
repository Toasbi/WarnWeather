// test/page/settings/config-blocks.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
const B = require('../../../src/pkjs/page/settings/blocks.js');
// The block renderers live one file per concern; blocks.js keeps the threshold
// machinery + small resolvers, and requiring it registers every block.
// The watch preview has its own files — test/page/layout/preview-watch.test.js and test/page/layout/watch-preview-cycle.test.js.
const FC = require('../../../src/pkjs/page/forecast-graphs/preview-forecast.js');
const { svgRects } = require('../../helpers/page-rows.js');
const { commands, lineVertices, near: pathNear, pathY } = require('../../helpers/line-path.js');
const RD = require('../../../src/pkjs/page/weather/preview-radar.js');
const DG = require('../../../src/pkjs/page/telemetry/preview-diagnostics.js');
const RAIN = require('../../../src/pkjs/page/forecast-graphs/preview-rain.js');
const SVG = require('../../../src/pkjs/page/settings/preview-svg.js');
// The graph-colour key vocabulary and its built-in table — the preview resolves through
// it, so the graph-colour cases below derive their keys and defaults from it too.
const lineStyle = require('../../../src/pkjs/forecast-graphs/domain/line-style.js');

function budgetState(over) {
  return Object.assign({
    provider: 'tomorrowio', radarProvider: 'tomorrowio', fetchIntervalMin: '5',
    sleepNightEnabled: true, sleepStartHour: '0', sleepEndHour: '7',
    tomorrowioFitBudget: true
  }, over || {});
}

test('forecastPreview returns an SVG with the rain bars rendered', () => {
  const fc = FC.forecastPreview({ dayNightShading: true, barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'precip_prob', secondaryLineFill: true, windScale: 'mid' }, { color: true });
  assert.ok(/^<svg/.test(fc) && fc.indexOf('</svg>') > 0, 'is an SVG document');
  assert.ok(fc.indexOf('fill="#00FF00"') > -1, 'multicolor rain bars actually render (not an empty frame)');
});
test('radarPreview: off message vs SVG', () => {
  assert.ok(RD.radarPreview({ radarMode: 'off', radarColor: 'multicolor' }, { color: true }).indexOf('Radar off') >= 0);
  assert.ok(/^<svg/.test(RD.radarPreview({ radarProvider: 'dwd', radarColor: 'white' }, { color: true })));
});
// A multicolor radar band fill (e.g. #00FF00) appears on a color watch but never on B/W,
// where the bars are always solid white regardless of the (hidden) radarColor setting.
const GREEN_BAND = 'fill="#00FF00"';
test('radarPreview forces white bars on B/W even when setting says multicolor', () => {
  const color = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor' }, { color: true });
  const bw    = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor' }, { color: false });
  assert.ok(color.indexOf(GREEN_BAND) >= 0, 'color watch keeps multicolor bands');
  assert.equal(bw.indexOf(GREEN_BAND), -1, 'B/W watch draws no color bands');
  assert.ok(bw.indexOf('fill="#FFFFFF"') >= 0, 'B/W watch draws white bars');
});
test('forecastPreview forces white rain bars on B/W even when setting says multicolor', () => {
  const state = { dayNightShading: true, barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'off' };
  const color = FC.forecastPreview(state, { color: true });
  const bw    = FC.forecastPreview(state, { color: false });
  assert.ok(color.indexOf(GREEN_BAND) >= 0, 'color watch keeps multicolor rain bands');
  assert.equal(bw.indexOf(GREEN_BAND), -1, 'B/W watch draws no color rain bands');
});
/**
 * The userData.devStats shape index.js injects (dev-stats.js summarize()).
 * @param {Object[]} days Day buckets, oldest first.
 * @param {Object[]} events Newest raw events, oldest first.
 * @param {number} [total] Events in the whole window.
 * @returns {Object} Summary.
 */
function dsSummary(days, events, total) {
  return { days: days, events: events, total: typeof total === 'number' ? total : events.length };
}
/**
 * One summarize() day bucket with no settings sends.
 * @param {string} d 'MM-DD'.
 * @param {Object} weather {ack, nack, skip}.
 * @param {Object} cats Category name -> {sent, cached}.
 * @returns {Object} Day bucket.
 */
function dsDay(d, weather, cats) {
  return { d: d, weather: weather, setting: { ack: 0, nack: 0, skip: 0 }, cats: cats };
}
test('devStats: table only, no clear button; empty when disabled', () => {
  const ev = { t: Date.now(), k: 'weather', ok: 1, c: { forecast: 1 } };
  const summary = dsSummary([dsDay('09-23', { ack: 1, nack: 0, skip: 0 }, { forecast: { sent: 1, cached: 0 } })], [ev]);
  const ds = DG.devStats({ devStatsEnabled: true }, {}, { devStats: summary });
  assert.ok(ds.indexOf('Daily summary') >= 0);
  assert.equal(ds.indexOf('devStatsClearBtn'), -1, 'no live Clear button (now a toggle)');
  assert.equal(DG.devStats({ devStatsEnabled: false }, {}, { devStats: summary }), '');
  assert.equal(DG.devStats({ devStatsEnabled: true }, {}, { devStats: dsSummary([], []) }), '', 'nothing recorded');
  assert.equal(DG.devStats({ devStatsEnabled: true }, {}, {}), '', 'no summary handed over');
});
test('devStats: a notice-only weather send shows in its own column, not as an empty send', () => {
  // NOTICE_TEXT rides alone (an auth-failure overlay, or its dismissal). Without a
  // notice column the row read "delivered, nothing in the payload".
  const ev = { t: Date.now(), k: 'weather', ok: 1, c: { notice: 1 } };
  const summary = dsSummary([dsDay('09-23', { ack: 1, nack: 0, skip: 0 }, { notice: { sent: 1, cached: 0 } })], [ev]);
  const ds = DG.devStats({ devStatsEnabled: true }, {}, { devStats: summary });
  const headers = (ds.match(/<tr><th[\s\S]*?<\/tr>/g) || [])
    .map((row) => (row.match(/<th[^>]*>([^<]*)<\/th>/g) || []).map((th) => th.replace(/<[^>]*>/g, '')));
  assert.equal(headers.length, 2);
  headers.forEach((h) => assert.equal(h[h.length - 2], 'ntc', 'notice column sits before setting'));
  const eventRow = ds.slice(ds.lastIndexOf('<tr>'));
  const cells = (eventRow.match(/<td[^>]*>([^<]*)<\/td>/g) || []).map((td) => td.replace(/<[^>]*>/g, ''));
  assert.equal(cells[cells.length - 2], '●', 'the notice was sent');
  assert.ok(ds.indexOf('1●<br>0–</td><td') >= 0, 'the day row counts it too');
});
test('devStats: the countdown alerts\' message gets a column of its own once the window holds one', () => {
  const headersOf = (ds) => (ds.match(/<tr><th[\s\S]*?<\/tr>/g) || [])
    .map((row) => (row.match(/<th[^>]*>([^<]*)<\/th>/g) || []).map((th) => th.replace(/<[^>]*>/g, '')));
  const plain = DG.devStats({ devStatsEnabled: true }, {}, { devStats: dsSummary(
    [dsDay('09-23', { ack: 1, nack: 0, skip: 0 }, {})], [{ t: Date.now(), k: 'setting', ok: 1, sent: 1 }]) });
  headersOf(plain).forEach((h) => assert.equal(h[h.length - 1], 'setting', 'no countdown column without one'));
  const day = Object.assign(dsDay('09-23', { ack: 0, nack: 0, skip: 0 }, {}), { countdown: { ack: 2, nack: 1, skip: 0 } });
  const ev = { t: Date.now(), k: 'countdown', ok: 0, sent: 1 };
  const ds = DG.devStats({ devStatsEnabled: true }, {}, { devStats: dsSummary([day], [ev]) });
  headersOf(ds).forEach((h) => assert.deepEqual(h.slice(-2), ['setting', 'countdown']));
  assert.ok(ds.indexOf('2✓<br>1✗') >= 0, 'the day row counts the countdown sends');
  const eventRow = ds.slice(ds.lastIndexOf('<tr>'));
  const cells = (eventRow.match(/<td[^>]*>([^<]*)<\/td>/g) || []).map((td) => td.replace(/<[^>]*>/g, ''));
  assert.deepEqual(cells.slice(-2), ['', '●'], 'the event is a countdown send, not a settings one');
  assert.equal(cells[1], '✗');
});
test('devStats: the panel shows every weather category the outbox sends', () => {
  const outbox = require('../../../src/pkjs/wire/adapter/outbox.js');
  assert.deepEqual(DG.CATEGORIES, outbox.WEATHER_CATEGORIES.map((c) => c.name));
});
test('devStats: the daily table shows the phone-side day totals, not a count of the capped raw list', () => {
  // The phone side hands over day totals for the whole window plus only the newest 100
  // events (the raw 7-day log overflowed the page's data: URL). The day row must still
  // say 150 delivered, and the footer must say how many events were left out.
  const events = [];
  for (let i = 0; i < 100; i += 1) { events.push({ t: Date.now() - (100 - i) * 1000, k: 'weather', ok: 1, c: { forecast: 1 } }); }
  const summary = dsSummary([
    dsDay('09-22', { ack: 40, nack: 2, skip: 0 }, { forecast: { sent: 40, cached: 0 } }),
    dsDay('09-23', { ack: 150, nack: 0, skip: 3 }, { forecast: { sent: 120, cached: 33 } })
  ], events, 195);
  const ds = DG.devStats({ devStatsEnabled: true }, {}, { devStats: summary });
  assert.ok(ds.indexOf('150✓<br>3c') >= 0, 'day outcome totals come from the summary');
  assert.ok(ds.indexOf('120●<br>33–') >= 0, 'category totals come from the summary');
  assert.ok(ds.indexOf('09-23') < ds.indexOf('09-22'), 'newest day first');
  assert.ok(ds.indexOf('Showing last 100 of 195 events.') >= 0);
  assert.equal((ds.match(/<tr>/g) || []).length, 2 + 2 + 100, 'two header rows, two days, 100 event rows');
});
test('lastFetch formats success / Never / failed-attempt-with-error', () => {
  const lf = DG.lastFetch({}, {}, { lastFetchSuccess: JSON.stringify({ time: Date.now(), name: 'Berlin' }), lastFetchAttempt: null });
  assert.ok(lf.indexOf('Berlin') >= 0);
  assert.ok(DG.lastFetch({}, {}, {}).indexOf('Never') >= 0);
  // failed attempt newer than last success -> shows the attempt + error stage:code (inject.js:321-332)
  const failed = DG.lastFetch({}, {}, {
    lastFetchSuccess: JSON.stringify({ time: 1000, name: 'Berlin' }),
    lastFetchAttempt: JSON.stringify({ time: Date.now(), name: 'Berlin', error: { stage: 'geocode', code: 401 } })
  });
  assert.ok(failed.indexOf('geocode') >= 0 && failed.indexOf('401') >= 0, 'shows error stage:code');
  const noFix = DG.lastFetch({}, {}, {
    lastFetchAttempt: JSON.stringify({ time: Date.now(), name: 'Met.no',
      error: { stage: 'coordinates', code: 'gps_1', detail: 'Location <not> available' } })
  });
  assert.ok(noFix.indexOf('coordinates: gps_1 (Location &lt;not&gt; available)') >= 0, 'the phone\'s reason, escaped');
});
test('forecastPreview draws the secondary line per metric (solid, per-metric color)', () => {
  const base = { dayNightShading: false, barSource: 'off', windScale: 'mid', thirdLine: 'off' };
  assert.ok(FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'wind' }), { color: true }).indexOf('stroke="#FFFF00"') > -1, 'wind = yellow');
  assert.ok(FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'gust' }), { color: true }).indexOf('stroke="#FFFFFF"') > -1, 'gust = white');
  assert.ok(FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'uv' }), { color: true }).indexOf('stroke="#FF00FF"') > -1, 'uv = magenta');
});

test('forecastPreview draws feels-like grey, and the hi/lo labels stay the ACTUAL temps', () => {
  const base = { dayNightShading: false, barSource: 'off', windScale: 'mid', thirdLine: 'off', secondaryLineFill: false };
  const svg = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'feels' }), { color: true });
  assert.ok(svg.indexOf('stroke="#AAAAAA"') > -1, 'feels = light grey line (dark theme)');
  // The feels sample dips to 13° under the 14° temp min. The SCALE widens to fit it (the
  // watch fits every line to its margins), but the labels name the air temperature — the
  // watch prints TEMP_MIN/TEMP_MAX as text, so a low the air never reached would be a lie.
  assert.ok(svg.indexOf('>14°<') > -1, 'lo label stays the actual temperature low');
  assert.equal(svg.indexOf('>13°<'), -1, 'the feels minimum is never labelled');
  assert.ok(svg.indexOf('>Feels<') > -1, 'legend lists the feels series');
  const plain = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'precip_prob' }), { color: true });
  assert.ok(plain.indexOf('>14°<') > -1, 'and they are the same labels without feels');
  // Light theme darkens the grey (LightGray is illegible on white); B&W goes white.
  const light = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'feels', theme: 'light' }), { color: true });
  assert.ok(light.indexOf('stroke="#000000"') > -1,
    'light theme: black stroke — a grey is invisible at 1px on white, and DarkGray is '
    + 'what the white-bar mode paints its bars in a light theme');
  const bw = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'feels' }), { color: false });
  assert.ok(bw.indexOf('stroke="#FFFFFF"') > -1, 'B&W: white stroke');
});

test('feels-like as the second metric draws grey squares, labels still the actual temps', () => {
  const svg = FC.forecastPreview({ dayNightShading: false, barSource: 'off', windScale: 'mid', secondaryLine: 'precip_prob', thirdLine: 'feels', secondaryLineFill: false }, { color: true });
  assert.ok(svg.indexOf('<rect') > -1 && svg.indexOf('fill="#AAAAAA"') > -1,
    'feels renders as filled grey squares');
  assert.ok(svg.indexOf('>14°<') > -1, 'lo label unchanged by the second line too');
  assert.equal(svg.indexOf('>13°<'), -1, 'the feels minimum is never labelled');
});

test('the preview\'s feels and dew curves share the temperature\'s scale, all three fitted to the margins', () => {
  // Mirrors temp_axis_pad.h THE SCALE (owner, 2026-10-04: "always fit all lines"). The joint
  // range 12..24 fills the margins: the air's high, 24, on 19 (PT 4 + 3 + the 12-unit
  // inset), the dew low, 12, on ybot = 82 (PB 94 - 12), 5.25 units a degree. The air's low,
  // 14, sits two degrees over that floor row (71.5), the feels-like low, 13, one (76.75), and
  // no curve is held at the plot's edge (until then the temperature alone filled the margins,
  // 6.3 units a degree, and the dew low was held one watch row over the zero line, 92.3).
  const svg = FC.forecastPreview({ dayNightShading: false, barSource: 'off', windScale: 'mid',
    secondaryLine: 'feels', thirdLine: 'dew', thirdLineStyle: 'line', secondaryLineFill: false }, { color: true });
  const ysOf = (stroke) => {
    const m = new RegExp('<path d="([^"]+)" fill="none" stroke="' + stroke + '"').exec(svg);
    assert.ok(m, stroke + ' curve path found');
    return lineVertices(m[1]).map((p) => p[1]);
  };
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const temp = ysOf('#FF0000');
  assert.ok(near(Math.min.apply(null, temp), 19), 'the air\'s high, the joint high, on the top margin row');
  assert.ok(near(Math.max.apply(null, temp), 82 - 2 * 5.25), 'the air\'s low two degrees over the floor row');
  assert.ok(near(Math.max.apply(null, ysOf('#AAAAAA')), 82 - 5.25), 'feels: its low a degree over the floor row');
  assert.ok(near(Math.max.apply(null, ysOf('#55AAAA')), 82), 'dew: its low, the joint low, on the floor row');
});

// The temp curve is the only #FF0000 stroke in the color preview; its path starts at
// the first tick (x=20) with temps[0]=24=tmax, i.e. exactly at the temp band's top —
// so this y IS ytop = PT+3 + the scaled curve inset (12/7 preview units per watch px).
function tempCurveTopY(svg) {
  const m = /<path d="M20,([\d.]+)[^"]*" fill="none" stroke="#FF0000"/.exec(svg);
  assert.ok(m, 'temp curve path found');
  return Number(m[1]);
}
const CURVE_BASE = { dayNightShading: false, barSource: 'off', windScale: 'mid', thirdLine: 'off', secondaryLine: 'precip_prob', secondaryLineFill: false };

test('forecastPreview: the temp curve keeps the fixed 7 px margin (12 preview units)', () => {
  const svg = FC.forecastPreview(Object.assign({}, CURVE_BASE), { color: true });
  // The inset is not configurable: temp always draws with the watch's fixed
  // 7 px inset, which the preview scales to 12 units (PT+3+12 = 19).
  assert.equal(tempCurveTopY(svg), 19, 'the fixed 7 px look');
});

test('forecastPreview: the feels curve rides the temp axis (same fixed margin)', () => {
  const svg = FC.forecastPreview(Object.assign({}, CURVE_BASE, { secondaryLine: 'feels' }), { color: true });
  const m = /<path d="([^"]+)" fill="none" stroke="#AAAAAA"/.exec(svg);
  assert.ok(m, 'feels curve path found');
  // Same band and same inset as the temp curve: temp's top stays at the fixed
  // margin with feels selected.
  assert.equal(tempCurveTopY(svg), 19);
});

// Feels-like has no meaningful zero to fill down to (it rides the temp∪feels band),
// so the fill toggle is hidden for it, the 'forecastMetricFill' hook clears the stored
// value, and both the bake (forecast-series) and this preview force it off regardless.
test('forecastPreview: feels-like draws no area fill even with secondaryLineFill true', () => {
  const feels = FC.forecastPreview(
    Object.assign({}, CURVE_BASE, { secondaryLine: 'feels', secondaryLineFill: true }), { color: true });
  assert.ok(/stroke="#AAAAAA"/.test(feels), 'the feels curve itself still renders');
  assert.equal(/<path d="[^"]+" fill="#[0-9A-F]{6}"><\/path>/.test(feels), false, 'no filled area under the feels curve');
  // Control: the same settings with a normal metric DO produce the fill, so the
  // assertion above is about feels and not about the fixture being fill-less.
  const precip = FC.forecastPreview(
    Object.assign({}, CURVE_BASE, { secondaryLine: 'precip_prob', secondaryLineFill: true }), { color: true });
  assert.ok(/<path d="[^"]+" fill="#0000AA"><\/path>/.test(precip), 'precip still fills');
});

test('forecastMetricFill hook clears the stored fill when feels-like is picked', () => {
  const fn = PConf.onChange.get('forecastMetricFill');
  assert.equal(typeof fn, 'function', 'hook registered');
  const S = { secondaryLine: 'feels', secondaryLineFill: true };
  fn(S, 'precip_prob', 'feels', {}, 'secondaryLine');
  assert.equal(S.secondaryLineFill, false, 'picking feels clears the fill');
  // Switching to another metric leaves the toggle where the user left it.
  const T = { secondaryLine: 'wind', secondaryLineFill: true };
  fn(T, 'feels', 'wind', {}, 'secondaryLine');
  assert.equal(T.secondaryLineFill, true, 'other metrics keep the stored preference');
});

test('forecastPreview draws the second metric as bar-aligned squares in its metric color, gated on thirdLine', () => {
  const base = { dayNightShading: false, barSource: 'off', windScale: 'mid', secondaryLine: 'precip_prob' };
  // uv = #FF00FF is unique to the second-metric squares (not used by text/background/bars).
  const withThird = FC.forecastPreview(Object.assign({}, base, { thirdLine: 'uv' }), { color: true });
  const noThird   = FC.forecastPreview(Object.assign({}, base, { thirdLine: 'off' }), { color: true });
  assert.ok(withThird.indexOf('<rect') > -1 && withThird.indexOf('fill="#FF00FF"') > -1,
    'second metric (uv) renders as filled magenta squares');
  assert.equal(withThird.indexOf('stroke-dasharray'), -1, 'no dotted-line styling anymore');
  assert.equal(noThird.indexOf('fill="#FF00FF"'), -1, 'no second-metric squares when it is off');
});

test('forecastPreview gust dots take a color distinct from the rain bars', () => {
  // barSource off isolates the dot color (#AAAAAA is also a multicolor bar band when bars are on).
  const base = { dayNightShading: false, barSource: 'off', windScale: 'mid', secondaryLine: 'precip_prob', thirdLine: 'gust' };
  const whiteBars = FC.forecastPreview(Object.assign({}, base, { rainBarColor: 'white' }), { color: true });
  const multiBars = FC.forecastPreview(Object.assign({}, base, { rainBarColor: 'multicolor' }), { color: true });
  assert.ok(whiteBars.indexOf('fill="#AAAAAA"') > -1, 'white bars → light gray gust dots');
  assert.equal(multiBars.indexOf('fill="#AAAAAA"'), -1, 'multicolor bars → white gust dots (not gray)');
});

test('forecastPreview never draws the second metric as the same metric as the main', () => {
  // duplicate metric → no second-metric squares; wind = #FFFF00 is only a fill for those squares.
  const svg = FC.forecastPreview({ dayNightShading: false, barSource: 'off', windScale: 'mid', secondaryLine: 'wind', thirdLine: 'wind' }, { color: true });
  assert.equal(svg.indexOf('fill="#FFFF00"'), -1, 'duplicate metric → no second-metric squares');
});
test('registers all preview/util blocks into PConf.blocks', () => {
  ['forecastPreview','radarPreview','watchPreview','devStats','lastFetch'].forEach((id) => assert.equal(typeof PConf.blocks.get(id), 'function'));
});

test('registers the statusSlot options resolver into PConf.optionsResolvers', () => {
  assert.equal(typeof PConf.optionsResolvers.get('statusSlot'), 'function');
});

test('dateFullFormatOptions: values are the wire codes, samples follow the country order', () => {
  const resolver = PConf.optionsResolvers.get('dateFullFormatOptions');
  assert.equal(typeof resolver, 'function', 'resolver registered');
  // The value list IS the wire vocabulary — lockstep with date-format.js (and
  // through it the C enum), whatever the country branch.
  const CODES = require('../../../src/pkjs/calendar/domain/date-format.js').FULL_FORMAT_CODES;
  assert.deepEqual(resolver({ holidayCountry: 'DE' }).map((o) => o[1]), CODES);
  assert.deepEqual(resolver({ holidayCountry: 'US' }).map((o) => o[1]), CODES);
  // Sample labels render in the effective day/month order (the wire's Auto rule:
  // configured holiday country, US when the key is absent — clay-payload's
  // effectiveHolidayCountry).
  const label = (S, code) => resolver(S).find((o) => o[1] === code)[0];
  assert.equal(label({ holidayCountry: 'DE' }, 'auto'), '07.09.26');
  assert.equal(label({ holidayCountry: 'US' }, 'auto'), '09.07.26');
  assert.equal(label({ holidayCountry: 'DE' }, 'textyear'), '7. Sep 2026');
  assert.equal(label({ holidayCountry: 'US' }, 'textyear'), 'Sep 7, 2026');
  assert.equal(label({}, 'auto'), '09.07.26', 'absent key = the legacy US fallback');
  // ISO is order-blind — one spelling in both branches.
  assert.equal(label({ holidayCountry: 'DE' }, 'iso'), '2026-09-07');
  assert.equal(label({ holidayCountry: 'US' }, 'iso'), '2026-09-07');
});

test('thresholdPenState badges no B: Bold values, on the Watchface tab, says how a value prints', () => {
  const badge = PConf.badgeResolvers.get('thresholdPenState');
  assert.equal(typeof badge, 'function', 'badge resolver registered');
  const env = { thresholds: true };
  const args = { messageKey: 'statusTopMid' };
  const state = (S) => badge(Object.assign({ statusTopMid: 'date' }, S), env, args);
  [{}, { statusBoldAll: true }, { statusBoldAll: false }].forEach((S) =>
    assert.deepEqual(state(S), { label: 'Edit', ariaNote: '', dots: [] }, JSON.stringify(S)));
  assert.equal(badge({ statusTopMid: 'date' }, { thresholds: false }, args), null,
    'aplite (no thresholds env) badges nothing');
});

test('colorNoteHint adds the note for how the page draws to the row\'s hint', () => {
  const hint = PConf.hintResolvers.get('colorNoteHint');
  const args = { staticHint: 'What it does.', colorNote: 'In color.', bwNote: 'In B&W.' };
  assert.equal(hint({ theme: 'dark' }, { color: true }, args), 'What it does. In color.');
  assert.equal(hint({ theme: 'bw' }, { color: true }, args), 'What it does. In B&W.', 'a B&W theme');
  assert.equal(hint({ theme: 'dark' }, { color: false }, args), 'What it does. In B&W.', 'a B&W watch');
  assert.equal(hint({ theme: 'bw' }, { color: true }, { staticHint: 'What it does.', colorNote: 'In color.' }),
    null, 'no B&W note: the row\'s own hint');
  assert.equal(hint({ theme: 'dark' }, { color: true }, { colorNote: 'In color.' }), null, 'a value with no hint');
});

test('colorNoteHint: on a days graph a row\'s days hint stands in for its own (the Rain bars\' 3-hour sums)', () => {
  const hint = PConf.hintResolvers.get('colorNoteHint');
  const schema = require('../../../src/pkjs/page/settings/schema.js');
  let bars = null;
  require('../../../src/pkjs/config-ui/lib/schema-walk.js');
  JSON.stringify(schema, (k, v) => { if (v && v.messageKey === 'barSource') { bars = v; } return v; });
  const args = Object.assign({ staticHint: bars.hintByValue.rain }, bars.hintFrom.args);
  const emery = require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv({ platform: 'emery' });
  assert.match(hint({ theme: 'dark', forecastHours: '48' }, emery, args), /^Adds bars that show how much rain falls in each hour\. /);
  ['72', '120'].forEach((h) => assert.match(hint({ theme: 'dark', forecastHours: h }, emery, args),
    /^Adds bars that show how much rain falls in each 3-hour period\. /, h));
  // Off emery a stored 120 is no days graph.
  const basalt = require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv({ platform: 'basalt' });
  assert.match(hint({ theme: 'dark', forecastHours: '120' }, basalt, args), /in each hour\. /);
  // Bars off: no hint, days or not.
  assert.equal(hint({ theme: 'dark', forecastHours: '120' }, emery, Object.assign({}, bars.hintFrom.args)), null);
});

test('lineSummary names a line\'s metric by the one metric table, its style by its picker', () => {
  const summary = PConf.hintResolvers.get('lineSummary');
  const metrics = require('../../../src/pkjs/page/forecast-graphs/forecast-metrics.js');
  const styled = { lineStyles: true };
  const main = { lineKey: 'secondaryLine', main: true };
  assert.equal(summary({ secondaryLine: 'precip_prob', secondaryLineStyle: 'line', secondaryLineFill: true }, styled, main),
    'Precipitation % · Thin line, filled');
  assert.equal(summary({ secondaryLine: 'feels', secondaryLineStyle: 'line', secondaryLineFill: true }, styled, main),
    'Feels-like temperature · Thin line', 'feels-like never fills');
  metrics.METRICS.forEach((m) => {
    assert.equal(summary({ thirdLine: m.id, thirdLineStyle: 'dots' }, styled, { lineKey: 'thirdLine' }),
      m.label + ' · Square dots', m.id);
    assert.equal(summary({ thirdLine: m.id }, { lineStyles: false }, { lineKey: 'thirdLine' }), m.label,
      m.id + ': the metric alone where the watch draws no styles');
  });
  assert.equal(summary({ thirdLine: 'off' }, styled, { lineKey: 'thirdLine' }), 'Off');
});

// The Alert settings card's rows read an item's placement (on-demand.js placedAnywhere): a
// partial settings blob reads the default ticks, so an empty right list unplaces UV.
const UNPLACED = { statusTopOnDemandRightItems: '' };

test('alertLevelsHint: "Not in any status bar" while unplaced, else the resolved pair, the unit and where it shows — never the slot highlight', () => {
  const hint = PConf.hintResolvers.get('alertLevelsHint');
  assert.equal(typeof hint, 'function', 'hint resolver registered');
  const env = { thresholds: true };
  const uv = { keyStem: 'Uv' };
  // The default ticks put the metric alerts on the Watch bar's right side, and the
  // Alerts-tab row says so after the levels.
  const WHERE = ' · Watch bar, right';
  assert.equal(hint(UNPLACED, env, uv), 'Not in any status bar');
  assert.equal(hint(Object.assign({ threshUvOn: true }, UNPLACED), env, uv), 'Not in any status bar',
    'whatever the highlight says: the row describes the alert');
  assert.equal(hint({}, env, uv), 'Warn 6 · Danger 8' + WHERE,
    'the default ticks place UV; a blank pair reads as the kind\'s seed');
  assert.equal(hint({ threshUvWarn: '5', threshUvDanger: '9' }, env, uv),
    'Warn 5 · Danger 9' + WHERE, 'a stored pair wins');
  assert.equal(hint({ threshUvOn: true }, env, uv), 'Warn 6 · Danger 8' + WHERE,
    'the slot\'s Highlight switch lives in the slot sheet and is not the alert\'s state');
  assert.equal(hint({ windUnits: 'mph' }, env, { keyStem: 'Wind' }),
    'Warn 25 mph · Danger 40 mph' + WHERE,
    'wind speaks the slider\'s unit, on both numbers');
  // AQI seeds follow the scale: European (Open-Meteo, non-US) 60/80, US 100/150.
  assert.equal(hint({ aqiSource: 'openmeteo', aqiScale: 'european' }, env, { keyStem: 'Aqi' }),
    'Warn 60 · Danger 80' + WHERE, 'the European AQI seed');
  assert.equal(hint({ aqiSource: 'openmeteo', aqiScale: 'us' }, env, { keyStem: 'Aqi' }),
    'Warn 100 · Danger 150' + WHERE, 'the US AQI seed');
  // The Days follows only when it is not the default ("Today + tomorrow"), by the
  // label the sheet offers it under (the schema's list, through args).
  const days = [['Today', 'today'], ['Today + tomorrow', 'tomorrow']];
  const uvDays = { keyStem: 'Uv', days };
  assert.equal(hint({}, env, uvDays), 'Warn 6 · Danger 8' + WHERE, 'the default Days adds nothing');
  assert.equal(hint({ alertUvDays: 'tomorrow' }, env, uvDays), 'Warn 6 · Danger 8' + WHERE,
    'nor does it stored');
  assert.equal(hint({ alertUvDays: 'today' }, env, uvDays), 'Warn 6 · Danger 8 · Today' + WHERE,
    'a non-default Days follows the levels, the placement comes last');
  assert.equal(hint({ alertUvDays: 'bogus' }, env, uvDays), 'Warn 6 · Danger 8' + WHERE,
    'an unknown Days reads as the default the phone bakes with');
  assert.equal(hint({ windUnits: 'mph', alertWindDays: 'today' }, env, { keyStem: 'Wind', days }),
    'Warn 25 mph · Danger 40 mph · Today' + WHERE, 'after the unit');
  assert.equal(hint(Object.assign({ alertUvDays: 'today' }, UNPLACED), env, uvDays), 'Not in any status bar',
    'an unplaced alert reads that only');
  assert.equal(hint({ statusForecastOnDemandLeftItems: 'pollen' }, env,
    { keyStem: 'Pollen' }), 'Warn 2 · Danger 3 · Forecast bar, left', 'placed on another bar counts too');
  assert.equal(hint({ statusForecastOnDemandLeftItems: 'uv' }, env, uv),
    'Warn 6 · Danger 8 · Watch bar, right · Forecast bar, left',
    'every bar edge it sits on, in the page\'s bar order');
  assert.equal(hint({ radarMode: 'graph', healthMode: 'all', statusHealthOnDemandRightItems: 'uv',
    statusRadarOnDemandLeftItems: 'uv' }, env, uv),
    'Warn 6 · Danger 8 · Watch bar, right · Health bar, right · Radar bar, left',
    'Health before Radar: the page\'s order, not the wire\'s');
  // A slot dialog's "Alert levels and colors" row (levelsOnly): the levels alone — no
  // placement, no Days, and no "Not in any status bar" (they drive the slot's highlight).
  const uvLevels = { keyStem: 'Uv', days, levelsOnly: true };
  assert.equal(hint({}, env, uvLevels), 'Warn 6 · Danger 8', 'levelsOnly: no placement');
  assert.equal(hint(Object.assign({ alertUvDays: 'today' }, UNPLACED), env, uvLevels), 'Warn 6 · Danger 8',
    'levelsOnly: the levels even while unplaced, without the Days');
  assert.equal(hint({ windUnits: 'mph' }, env, { keyStem: 'Wind', levelsOnly: true }),
    'Warn 25 mph · Danger 40 mph', 'levelsOnly keeps the unit');
  assert.equal(hint({}, { thresholds: false }, uv), null, 'aplite: no levels to describe');
  assert.equal(hint({}, env, { keyStem: 'Temp' }), null, 'a level-less kind has no hint');
  assert.equal(hint({}, env, { keyStem: 'Steps' }), null, 'a goal kind has no alert');
});

test('rainAlertHint: the radar first, then the placement, else its window, look and where it shows', () => {
  const hint = PConf.hintResolvers.get('rainAlertHint');
  assert.equal(typeof hint, 'function', 'hint resolver registered');
  const args = {
    windows: [['Within 30 min', '30'], ['Within 60 min', '60'], ['Within 2 hours', '120']],
    looks: [['Icon', 'icon'], ['Icon + minutes', 'minutes'], ['Text', 'text']]
  };
  // The default ticks put Rain on the Watch bar's left side.
  const WHERE = ' · Watch bar, left';
  assert.equal(hint({}, {}, args), 'Within 60 min · Text' + WHERE, 'unset: the sheet\'s defaults, placed by default');
  assert.equal(hint({ rainCountdownHorizon: '120', rainAlertDisplay: 'minutes' }, {}, args),
    'Within 2 hours · Icon + minutes' + WHERE);
  assert.equal(hint({ rainCountdownHorizon: 30, rainAlertDisplay: 'icon' }, {}, args), 'Within 30 min · Icon' + WHERE,
    'a numeric window reads like its stored string');
  assert.equal(hint({ statusTopOnDemandLeftItems: 'bt' }, {}, args), 'Not in any status bar');
  assert.equal(hint({ statusTopOnDemandLeftItems: 'bt', statusForecastOnDemandRightItems: 'rain' }, {}, args),
    'Within 60 min · Text · Forecast bar, right', 'placed on another bar: that bar\'s edge');
  assert.equal(hint({ radarEnabled: false }, {}, args), 'Turn on the rain radar (Setup › Data sources)');
  assert.equal(hint({ radarEnabled: false, statusTopOnDemandLeftItems: '' }, {}, args),
    'Turn on the rain radar (Setup › Data sources)', 'the radar comes first: no tick helps while it is off');
  assert.equal(hint({ radarMode: 'off' }, {}, args), 'Within 60 min · Text' + WHERE,
    'radarMode alone says nothing: it follows the screens and the ticks');
  assert.equal(hint({ rainCountdownHorizon: '0', rainAlertDisplay: 'bogus' }, {}, args),
    'Within 60 min · Text' + WHERE, 'a value outside the lists reads as the default');
});

test('alertLevelBadge: the alert\'s colours while it is placed, no bold B', () => {
  const badge = PConf.badgeResolvers.get('alertLevelBadge');
  assert.equal(typeof badge, 'function', 'badge resolver registered');
  const env = { thresholds: true };
  const uv = { keyStem: 'Uv' };
  const off = badge(Object.assign({ threshUvOn: true, threshUvDangerColor: '#FF0000' }, UNPLACED), env, uv);
  assert.equal(off.label, 'Edit');
  assert.deepEqual(off.dots, [], 'unplaced: no dots, whatever the highlight says');
  assert.equal(off.ariaNote, 'not in any status bar');
  // Placed: the warn pip follows the kind's warn look — none: no pip (the watch draws no
  // box at warn), outline: a ring, fill: a filled dot — in the warn colour (an unset
  // one auto: the theme fg), then the danger dot (danger always fills).
  const on = badge({ theme: 'dark', threshUvDangerColor: '#FF0000', threshUvWarnLook: 'none' }, env, uv);
  assert.deepEqual(on.dots, [{ color: '#FF0000' }], 'none: the danger dot alone');
  assert.deepEqual(badge({ theme: 'light', threshUvWarnLook: 'none' }, env, uv).dots,
    [{ color: '#FF0000' }], 'an unset danger colour is red, on the light theme too');
  assert.deepEqual(badge({ theme: 'light', threshUvDangerColor: '#FFFFFF', threshUvWarnLook: 'none' }, env, uv).dots,
    [{ color: '#000000' }], 'a black or white danger pick is the theme text colour');
  assert.deepEqual(badge({ theme: 'bw', threshUvDangerColor: '#FF0000', threshUvWarnLook: 'none' }, env, uv).dots,
    [{ color: '#FFFFFF' }], 'a B&W day theme draws every box in the text colour');
  assert.deepEqual(badge({ theme: 'dark', threshUvWarnLook: 'outline' }, env, uv).dots[0],
    { color: '#FFFFFF', ring: true }, 'outline: a ring, an unset colour in the theme fg');
  assert.deepEqual(badge({ theme: 'light', threshUvWarnLook: 'fill' }, env, uv).dots[0],
    { color: '#000000' }, 'fill: a filled dot');
  // An unset look previews the platform default: fill on a colour watch, outline on B&W.
  assert.deepEqual(badge({ theme: 'dark' }, env, uv).dots,
    [{ color: '#FFFFFF' }, { color: '#FF0000' }],
    'colour watch default: a text-colour fill, then the red danger — two different dots');
  assert.deepEqual(badge({ theme: 'dark' }, { thresholds: true, color: false }, uv).dots,
    [{ color: '#FFFFFF', ring: true }, { color: '#FFFFFF' }],
    'B&W watch default: an outline, then the danger fill, both in the text colour');
  assert.equal(on.ariaNote, '');
  assert.ok(!on.bold, 'no B');
  const picked = badge({ threshUvWarnColor: '#00AAFF' }, env, uv);
  assert.equal(picked.dots[0].color, '#00AAFF', 'a picked warn colour paints the pip');
  const allBold = badge({ statusBoldAll: true }, env, uv);
  assert.ok(!allBold.bold, 'not even under Bold values');
  assert.equal(badge({}, env, { keyStem: 'Nope' }), null, 'unknown stem');
  assert.equal(badge({}, env, { keyStem: 'Temp' }), null, 'bold-only stem');
  assert.equal(badge({}, env, { keyStem: 'Steps' }), null, 'a goal kind has no alert');
  assert.equal(badge({}, env, { keyStem: 'Rain' }), null, 'rain has its own resolver');
  assert.equal(badge({}, { thresholds: false }, uv), null, 'aplite');
});

test('preview-rain barPermille matches rain-tier.rainPermille byte-for-byte', () => {
  const rt = require('../../../src/pkjs/forecast-graphs/domain/rain-tier.js');
  [0, 1, 2, 3, 5, 6, 20, 21, 50, 100, 101, 200, 255, 500, 1000].forEach((t) =>
    assert.equal(RAIN.barPermille(t), rt.rainPermille(t), 'tenths=' + t));
});

test('the second metric (dots) spans the full plot width (no early stop)', () => {
  const svg = FC.forecastPreview(
    { barSource: 'off', secondaryLine: 'precip_prob', thirdLine: 'gust', windScale: 'mid', dayNightShading: false },
    { color: true });
  const xs = (svg.match(/<rect x="([\d.]+)"/g) || []).map((m) => parseFloat(m.replace(/[^\d.]/g, '')));
  assert.ok(Math.max.apply(null, xs) > 180, 'a dot reaches the right edge (>180); got ' + Math.max.apply(null, xs));
});

test('UV line comes down to the zero row next to its zero stretch and skips the rest of it', () => {
  // The demo UV series is [8,6,4,2,1, 0,0,0,0,0, 1,3]: zeros are "no UV", not a
  // reading, so the stretch between the zeros next to a reading draws nothing, but
  // the line comes down to the baseline at slot 5 and rises from it at slot 9 — the
  // watch's JOIN metric lines (chart_runs.h), mirrored here. Hanging (Draw from:
  // Top) the zero row is the plot's top.
  // Previewing Pebble Time, whose lines are straight, the runs' ends sit on the zero row; with
  // the rounded corners (the Pebble 2s, Pebble Time 2) on their corners over it, the last test.
  const tick = (i) => 20 + i * (177 / 11);
  [['bottom', 94], ['top', 4]].forEach(([from, zeroY]) => {
    const svg = FC.forecastPreview(
      { barSource: 'off', secondaryLine: 'uv', windScale: 'mid', dayNightShading: false, uvLineFrom: from },
      { color: true, platform: 'basalt', lineStyles: true, roundedCorners: false });
    const paths = [...svg.matchAll(/d="(M[^"]+)" fill="none" stroke="#FF00FF"/g)].map((m) => lineVertices(m[1]));
    assert.equal(paths.length, 2, from + ': two runs around the zero stretch; got ' + paths.length);
    assert.equal(paths[0].length, 6, from + ': slots 0-5');
    assert.equal(paths[0][0][0], 20, from + ': the first run starts on slot 0');
    assert.ok(pathNear(paths[0][5][0], tick(5)) && paths[0][5][1] === zeroY,
      from + ': it comes down to the zero row on slot 5; got ' + paths[0][5]);
    assert.equal(paths[1].length, 3, from + ': slots 9-11');
    assert.ok(pathNear(paths[1][0][0], tick(9)) && paths[1][0][1] === zeroY,
      from + ': the second run rises from the zero row on slot 9; got ' + paths[1][0]);
    paths.forEach((p) => p.slice(1, -1).forEach((v) => assert.notEqual(v[1], zeroY,
      from + ': only a run\'s ends sit on the zero row here')));
    // With the corners: the same runs, from the same columns, each end on its vertex's corner
    // (the zero rows beside it give it one), which cuts inside the vertex: over the zero row, by
    // less than the corners' 3 px (a unit a px in this preview).
    const curved = FC.forecastPreview(
      { barSource: 'off', secondaryLine: 'uv', windScale: 'mid', dayNightShading: false, uvLineFrom: from },
      { color: true, platform: 'diorite', lineStyles: true, roundedCorners: true });
    const runs = [...curved.matchAll(/d="(M[^"]+)" fill="none" stroke="#FF00FF"/g)].map((m) => lineVertices(m[1]));
    assert.deepEqual(runs.map((p) => p.map((v) => Math.round((v[0] - 20) / (177 / 11)))),
      [[0, 1, 2, 3, 4, 5], [9, 10, 11]], from + ': the corners keep the runs');
    [runs[0][5][1], runs[1][0][1]].forEach((y) => {
      const off = from === 'bottom' ? zeroY - y : y - zeroY;
      assert.ok(off > 0 && off < 3, from + ': an end on its corner, ' + off + ' inside the zero row');
    });
  });
});

test('a metric line\'s corners never swing past the zero row it comes down to', () => {
  // UV drawn Alert at warn 6, its sample redrawn against the levels (alertSamples): slot 2
  // (the sample's middle, at the warn level) sits just off the warn row, slots 0-1 well
  // above it, and the run ends on the warn row on slot 3. Each corner's quadratic lies inside
  // the triangle of its ends and its vertex (chart_corner.h INSIDE THE POINT), so every point
  // of the path, control points included, stays on the plot side of the zero row.
  [['bottom', (y) => y <= 94], ['top', (y) => y >= 4]].forEach(([from, inside]) => {
    const svg = FC.forecastPreview(
      { barSource: 'off', secondaryLine: 'uv', windScale: 'mid', dayNightShading: false, uvLineFrom: from,
        uvLineShow: 'alert', threshUvWarn: '6', threshUvDanger: '8' },
      { color: true, platform: 'diorite', lineStyles: true, roundedCorners: true });
    const d = /d="(M[^"]+)" fill="none" stroke="#FF00FF"/.exec(svg);
    assert.ok(d, from + ': the line draws');
    assert.match(d[1], / Q/, from + ': premise: it turns its corners');
    commands(d[1]).forEach((c) => c.pts.forEach((pt) =>
      assert.ok(inside(pt[1]), from + ': ' + pt + ' stays on the plot side of the zero row')));
  });
});

// The polyline's runs: the watch's kernel (chart_runs.h chart_next_run) and the
// previews' (chart-curve.js lineRuns) are both held to the C test's LINE_RUN_VECTORS, parsed
// here (the CITY_VECTORS pattern), so the two renderers cannot drift.
test('lineRuns matches the watch\'s run kernel, vector for vector', () => {
  const { lineRuns } = require('../../../src/pkjs/forecast-graphs/domain/chart-curve.js');
  const src = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', '..', 'c', 'chart_absent_test.c'), 'utf8');
  const table = /LINE_RUN_VECTORS\[\] = \{([\s\S]*?)\n\};/.exec(src);
  assert.ok(table, 'LINE_RUN_VECTORS found in chart_absent_test.c');
  const rows = table[1].split('\n').filter((line) => /^\s*\{/.test(line)).map((line) => {
    const m = /^\s*\{ "([\d ]*)", (CHART_ZERO_(?:DATA|GAP|JOIN)), "([\d+ ]*)" \},$/.exec(line);
    assert.ok(m, 'one row per line, in the table shape: ' + line);
    return m.slice(1);
  });
  ['CHART_ZERO_DATA', 'CHART_ZERO_GAP', 'CHART_ZERO_JOIN'].forEach((zero) =>
    assert.ok(rows.some((r) => r[1] === zero), 'the table has ' + zero + ' rows'));
  rows.forEach(([vals, zero, runs]) => {
    const absent = vals.split(' ').map((v) => zero !== 'CHART_ZERO_DATA' && Number(v) <= 0);
    const want = runs ? runs.split(' ').map((p) => p.split('+').map(Number)) : [];
    assert.deepEqual(lineRuns(absent, zero === 'CHART_ZERO_JOIN'), want, '"' + vals + '" ' + zero);
  });
  assert.deepEqual(lineRuns([], true), []);
});

test('Visible values: Alert — a stretch over the warn level rises off the warn row and comes back down', () => {
  // A wind line drawn Alert draws nothing below the warn level (wire byte 0). The preview
  // redraws its sample against the user's levels (preview-forecast.js alertSamples): at a
  // warn level of 25 km/h the afternoon (slots 2-4) and the evening (9-11) are readings, so
  // the line rises from the warn row (the plot's baseline) on slot 1, comes back down to it
  // on slot 5 and rises from it again on slot 8 — the watch's JOIN lines (chart_runs.h). A
  // lone hour over the warn level, a peak where it used to be a lone square, no longer
  // occurs in the preview's samples; lineRuns is held to the kernel's "0 5 0" vector for it.
  const svg = FC.forecastPreview(
    { barSource: 'off', secondaryLine: 'wind', windScale: 'mid', windUnits: 'kph', dayNightShading: false,
      windLineShow: 'alert', threshWindWarn: '25', threshWindDanger: '40' },
    { color: true, platform: 'basalt', lineStyles: true, roundedCorners: false });
  const paths = [...svg.matchAll(/d="(M[^"]+)" fill="none" stroke="#FFFF00"/g)].map((m) => lineVertices(m[1]));
  const slots = (p) => p.map((v) => Math.round((v[0] - 20) / (177 / 11)));
  assert.equal(paths.length, 2, 'two runs');
  assert.deepEqual(slots(paths[0]), [1, 2, 3, 4, 5], 'slots 1-5');
  assert.deepEqual(slots(paths[1]), [8, 9, 10, 11], 'slots 8-11');
  assert.equal(paths[0][0][1], 94, 'rises from the warn row');
  assert.equal(paths[0][4][1], 94, 'and comes back down to it');
  assert.equal(paths[1][0][1], 94, 'and rises from it again');
  paths[0].slice(1, 4).concat(paths[1].slice(1)).forEach((v) => assert.ok(v[1] < 94, 'a reading above it'));
});

test('a filled zero-based main metric keeps its fill contour at the baseline over zeros', () => {
  // The stroke skips two zeros in a row, but the area fill still closes to the axis:
  // metricPoints (skipZero false) keeps a baseline vertex per zero, matching
  // chart_render_area's h = 0 mapping — the fill must not inherit the line's gaps.
  const svg = FC.forecastPreview(
    { barSource: 'off', secondaryLine: 'uv', secondaryLineFill: true, windScale: 'mid',
      dayNightShading: false },
    { color: true });
  const area = svg.match(/d="(M[^"]+ Z)" fill="/);
  assert.ok(area, 'area fill path present');
  // The closing 'L…,94 L…,94 Z' contributes exactly two baseline hits; the zero
  // stretch (slots 5-9) must add its own baseline vertices on top of those.
  const baselineHits = (area[1].match(/,94[ CLZ]/g) || []).length;
  assert.ok(baselineHits > 2,
    'fill contour keeps baseline vertices across the zero stretch (' + baselineHits + ' hits)');
});

test('forecastPreview honors rainBarColor=white in color mode (solid white bars, no tier bands)', () => {
  const base = { dayNightShading: false, barSource: 'rain', secondaryLine: 'off', windScale: 'mid' };
  const white = FC.forecastPreview(Object.assign({}, base, { rainBarColor: 'white' }), { color: true });
  const multi = FC.forecastPreview(Object.assign({}, base, { rainBarColor: 'multicolor' }), { color: true });
  // Rain-bar bands are width-9 rects; the legend gradient uses width-2.4, so scope to width="9".
  assert.ok(/width="9"[^>]*fill="#00FF00"/.test(multi), 'multicolor: a green tier band on a bar');
  assert.ok(!/width="9"[^>]*fill="#00FF00"/.test(white), 'white: no green tier band on a bar');
  assert.ok(/width="9"[^>]*fill="#FFFFFF"/.test(white), 'white: a solid white bar');
});

test('forecast grid: temp line spans the first tick to the last tick (edge to edge)', () => {
  const svg = FC.forecastPreview(
    { dayNightShading: false, barSource: 'off', secondaryLine: 'off', windScale: 'mid' },
    { color: true });
  const m = svg.match(/d="(M[^"]+)" fill="none" stroke="#FF0000"/);
  assert.ok(m, 'temp curve present');
  const d = m[1];
  assert.equal(d.indexOf('M20,'), 0, 'temp line starts on the first tick (PX0=20); got ' + d.slice(0, 14));
  const vertices = lineVertices(d);
  const lastX = vertices[vertices.length - 1][0];
  assert.equal(lastX, 197, 'temp line ends on the last tick (PX1=197); got ' + lastX);
  assert.equal(pathY(d, 197), vertices[vertices.length - 1][1], 'its last vertex takes no corner');
});

test('forecastPreview draws the day line on midnight, in its colour, with the shading', () => {
  const state = { barSource: 'off', secondaryLine: 'off', theme: 'dark' };
  const lines = (over) => {
    const svg = FC.forecastPreview(Object.assign({}, state, over), { color: true });
    return svg.match(/<line x1="([\d.]+)" y1="4" x2="\1" y2="\d+"[^>]*><\/line>/g) || [];
  };
  assert.deepEqual(lines({ dayNightShading: false }), [], 'none without the shading');
  const on = lines({ dayNightShading: true });
  assert.equal(on.length, 1, 'the sample ends before midnight: one line stands in its night');
  assert.match(on[0], /stroke="#555555"/);
  assert.match(lines({ dayNightShading: true, gcNightBoundaryDark: '#FF0000' })[0], /stroke="#FF0000"/);
});

// The watch prints each axis digit through config_axis_hour (config.c), which folds the
// hour to 1..12 when CLAY_AXIS_12H is set (clay-payload: axisTimeFormat === '12h').
test('forecast axis hour labels follow the 12h/24h axis setting', () => {
  const axisLabels = (fmt) => {
    const svg = FC.forecastPreview({ barSource: 'off', secondaryLine: 'off', dayNightShading: false, axisTimeFormat: fmt }, { color: true });
    const out = [];
    svg.replace(/<text x="[^"]+" y="105"[^>]*>([^<]*)<\/text>/g, (m, t) => { out.push(t); return m; });
    return out;
  };
  assert.deepEqual(axisLabels('24h'), ['12', '15', '18', '21'], '24h: the noon→23:00 window');
  assert.deepEqual(axisLabels(undefined), ['12', '15', '18', '21'], 'unset stays 24h');
  assert.deepEqual(axisLabels('12h'), ['12', '3', '6', '9'], '12h: folded like config_axis_hour');
});

test('forecast grid: rain bars sit centered in the hour gaps between ticks', () => {
  const svg = FC.forecastPreview(
    { dayNightShading: false, barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'off', windScale: 'mid' },
    { color: true });
  const PX0 = 20, PX1 = 197, N = 12, pitch = (PX1 - PX0) / (N - 1), bw = 9;
  const lefts = (svg.match(/<rect x="[\d.]+" y="[\d.]+" width="9"/g) || [])
    .map((s) => parseFloat(s.match(/x="([\d.]+)"/)[1]));
  const xs = [...new Set(lefts)];
  assert.ok(xs.length >= 3, 'several rain bars present; got ' + xs.length);
  xs.forEach((x) => {
    const k = (x + bw / 2 - PX0) / pitch - 0.5;   // bar centre, expressed as a gap index
    assert.ok(Math.abs(k - Math.round(k)) < 1e-6, 'bar centred in an hour gap (gap index=' + k + ')');
  });
});

test('legend rain glyph follows white bars (white swatch, no tier gradient) when rainBarColor=white', () => {
  const svg = FC.forecastPreview(
    { barSource: 'rain', rainBarColor: 'white', secondaryLine: 'off', windScale: 'mid', dayNightShading: false },
    { color: true });
  assert.ok(svg.indexOf('>Rain<') >= 0, 'Rain legend present');
  assert.equal(svg.indexOf('width="2.4"'), -1, 'no tier-gradient swatches in the legend when bars are white');
  assert.ok(/width="12"[^>]*fill="#FFFFFF"/.test(svg), 'a solid white Rain swatch instead');
});

test('forecastPreview has no status bar (no location, sunset, or current-temp pill)', () => {
  const svg = FC.forecastPreview(
    { dayNightShading: false, barSource: 'off', secondaryLine: 'off', windScale: 'mid' },
    { color: true });
  assert.equal(svg.indexOf('Berlin'), -1, 'no location label');
  assert.equal(svg.indexOf('21:29'), -1, 'no sunset time');
  assert.equal(svg.indexOf('>22°<'), -1, 'no current-temp pill');
});

test('B&W: series are white, temp thick (3) vs main thin (1), no hues', () => {
  const bw = FC.forecastPreview(
    { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'wind', windScale: 'mid', dayNightShading: false },
    { color: false });
  assert.equal(bw.indexOf('fill="#00FF00"'), -1, 'no color rain bands on B&W');
  assert.equal(bw.indexOf('#FFFF00'), -1, 'wind hue not used on B&W (white instead)');
  assert.ok(bw.indexOf('stroke-width="3"') >= 0, 'temp curve thick (3)');
  assert.ok(bw.indexOf('stroke-width="1"') >= 0, 'main line thin (1)');
});

test('legend lists the shown series with palette colors (color watch)', () => {
  const svg = FC.forecastPreview(
    { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'precip_prob', thirdLine: 'wind', windScale: 'mid', dayNightShading: false },
    { color: true });
  assert.ok(svg.indexOf('viewBox="0 0 200 118"') >= 0, 'compact frame (single legend row)');
  assert.ok(svg.indexOf('>Temp<') >= 0, 'Temp entry');
  assert.ok(svg.indexOf('>Precip %<') >= 0, 'main metric entry (Precip %)');
  assert.ok(svg.indexOf('>Wind<') >= 0, 'second metric entry (Wind)');
  assert.ok(svg.indexOf('>Rain<') >= 0, 'Rain entry (bars on)');
});

// The hourly sample is a June day between the two steps, so in an hourly graph's dialog the legend is
// where the pinned preview shows the temperature's colours (GitHub issue #167).
test('Temp\'s glyph is in each of its line\'s colours, the coldest first, and nothing else changes', () => {
  const S = { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'precip_prob', thirdLine: 'wind', windScale: 'mid',
    dayNightShading: true };
  const one = SVG.lineGlyph(20, 32, 112, 2.2, ['#FF0000']);
  [['dark', '#FFFFFF'], ['light', '#000000']].forEach(([theme, cold]) => {
    const T = Object.assign({ theme }, S), off = Object.assign({ colorByTemp: false }, T);
    const colors = [cold, '#FF0000', '#FF00AA'], three = SVG.lineGlyph(20, 32, 112, 2.2, colors);
    const on = FC.forecastPreview(T, { color: true }), plain = FC.forecastPreview(off, { color: true });
    assert.equal(on.split(three).length, 2, theme + ': the glyph in the three colours');
    assert.equal(plain.split(one).length, 2, theme + ': the glyph in red with the switch off');
    assert.equal(on.replace(three, one), plain, theme + ': the same picture otherwise');
    assert.deepEqual(FC.legend(T, { color: true })[0].colors, colors, theme);
    assert.deepEqual(FC.legend(off, { color: true })[0].colors, ['#FF0000'], theme + ', the switch off');
  });
  // A colour picked twice is one part of the glyph.
  assert.deepEqual(FC.legend(Object.assign({ theme: 'dark', gcTempHotDark: '#FF0000' }, S), { color: true })[0].colors,
    ['#FFFFFF', '#FF0000']);
  // The other lines have one colour; and one ink on a Black & White theme or watch, whatever is stored.
  assert.ok(FC.legend(S, { color: true }).slice(1).every((row) => !row.colors), 'the temperature alone');
  [['bw', true], ['bw-light', true], ['dark', false], ['light', false]].forEach(([theme, color]) => {
    const T = Object.assign({ theme }, S);
    assert.equal(FC.legend(T, { color })[0].colors.length, 1, theme + (color ? '' : ', a black-and-white watch'));
    assert.equal(FC.forecastPreview(T, { color }), FC.forecastPreview(Object.assign({ colorByTemp: false }, T), { color }));
  });
});

test('legend wraps onto a second row when three metrics + Rain outgrow the frame', () => {
  // Five entries with the longest labels (Pressure + Precip %) overflow the
  // 200-unit width; the legend must wrap instead of running off the right
  // edge, and the frame must grow by exactly one row.
  const svg = FC.forecastPreview(
    { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'pressure', thirdLine: 'precip_prob',
      fourthLine: 'gust', windScale: 'mid', pressureScale: 'mid', dayNightShading: false },
    { color: true, platform: 'basalt' });
  assert.ok(svg.indexOf('viewBox="0 0 200 128"') >= 0, 'frame grows one legend row (118 + 10)');
  // Row baselines: row one text at y=115, wrapped row at y=125.
  assert.ok(svg.indexOf('y="115"') >= 0, 'first legend row present');
  assert.ok(svg.indexOf('y="125"') >= 0, 'wrapped legend row present');
  // Every legend label stays inside the frame; nothing starts past the right edge.
  const starts = [...svg.matchAll(/<text x="([\d.]+)" y="1[12]5"/g)].map((m) => Number(m[1]));
  assert.ok(starts.length >= 5, 'all five entries render');
  starts.forEach((s) => assert.ok(s < 198, 'legend label starts inside the frame: ' + s));
});

test('legend stays on one row for the default-sized selections', () => {
  const svg = FC.forecastPreview(
    { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'precip_prob', thirdLine: 'uv',
      windScale: 'mid', dayNightShading: false },
    { color: true });
  assert.ok(svg.indexOf('viewBox="0 0 200 118"') >= 0, 'no second row for Temp/Precip %/UV/Rain');
  assert.equal(svg.indexOf('y="125"'), -1, 'no wrapped-row text');
});

// The legend lives in a 200-wide viewBox (the page clips past it). Walk every
// main / second / third / fourth metric / bars / bar colour combination, colour and B&W, and hold
// each label's estimated extent (the layout's own 4.3 units per char at font 7.5) inside
// it. Rows wrap instead of shrinking, so within each row (text baselines 115, 125, …)
// entries must stay ordered and end inside the frame at full label size.
test('legend never runs past the 200-wide frame, for any metric combination', () => {
  const METRICS = ['precip_prob', 'wind', 'gust', 'uv', 'pressure', 'feels'];
  const legendTexts = (svg) => {
    const out = [];
    svg.replace(/<text x="([^"]+)" y="(1[123]5)" font-size="([^"]+)"[^>]*>([^<]*)<\/text>/g, (m, x, y, fs, t) => {
      out.push({ x: Number(x), y: Number(y), fs: Number(fs), t }); return m;
    });
    return out;
  };
  let worst = 0;
  // The third- and fourth-metric lines take feels and dew too (each line has its
  // own curve-inset byte), so both dimensions walk them — plus the long labels
  // (Pressure), since rows wrap in order and the fourth metric's entry comes last.
  METRICS.forEach((main) => {
    ['off'].concat(METRICS).forEach((third) => {
      ['off', 'gust', 'pressure', 'feels', 'dew'].forEach((fourth) => {
        ['off', 'gust', 'pressure', 'feels', 'dew'].forEach((fifth) => {
          ['rain', 'off'].forEach((bars) => {
            ['multicolor', 'white'].forEach((barColor) => {
              [true, false].forEach((color) => {
                const svg = FC.forecastPreview({ secondaryLine: main, thirdLine: third, fourthLine: fourth, fifthLine: fifth, barSource: bars, rainBarColor: barColor, windScale: 'mid', pressureScale: 'mid', dayNightShading: false }, { color });
                const texts = legendTexts(svg);
                assert.ok(texts.length >= 2, 'the legend rendered');
                const tag = main + '/' + third + '/' + fourth + '/' + fifth + '/' + bars + '/' + barColor + '/' + (color ? 'color' : 'bw');
                const rowEnds = {};
                texts.forEach((tx) => {
                  assert.ok(tx.fs === 7.5, tag + ': labels never shrink (font ' + tx.fs + ')');
                  const end = tx.x + tx.t.length * 4.3;
                  const prevEnd = rowEnds[tx.y] === undefined ? -Infinity : rowEnds[tx.y];
                  assert.ok(tx.x > prevEnd, tag + ': "' + tx.t + '" does not overlap the entry before it');
                  assert.ok(end <= 200, tag + ': "' + tx.t + '" ends at ' + end.toFixed(1) + ' (> 200)');
                  rowEnds[tx.y] = end;
                  worst = Math.max(worst, end);
                });
                assert.ok(Object.keys(rowEnds).length <= 2, tag + ': at most two legend rows');
              });
            });
          });
        });
      });
    });
  });
  assert.ok(worst > 180, 'sanity: the long combinations were exercised (worst end ' + worst.toFixed(1) + ')');
  // A row that already fits keeps its long-standing layout: Temp's label at PX0 + 14 + 3.
  const dflt = legendTexts(FC.forecastPreview({ secondaryLine: 'precip_prob', thirdLine: 'uv', barSource: 'rain', rainBarColor: 'multicolor', windScale: 'mid' }, { color: true }));
  assert.deepEqual(dflt.map((t) => t.x.toFixed(1)), ['37.0', '79.2', '138.6', '172.2'], 'the default row is untouched');
});

test('legend omits the second metric when thirdLine is off, and Rain when bars are off', () => {
  const svg = FC.forecastPreview(
    { barSource: 'off', secondaryLine: 'uv', thirdLine: 'off', windScale: 'mid', dayNightShading: false },
    { color: true });
  assert.ok(svg.indexOf('>UV<') >= 0, 'main metric entry (UV)');
  assert.equal(svg.indexOf('>Rain<'), -1, 'no Rain entry when bars are off');
});

test('legend uses white style glyphs on B&W (no hues)', () => {
  const svg = FC.forecastPreview(
    { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'wind', thirdLine: 'off', windScale: 'mid', dayNightShading: false },
    { color: false });
  assert.ok(svg.indexOf('>Temp<') >= 0 && svg.indexOf('>Wind<') >= 0 && svg.indexOf('>Rain<') >= 0);
  assert.equal(svg.indexOf('#FFFF00'), -1, 'no wind hue in the B&W legend');
});

test('legend shows the second metric as white dots on B&W (no hue)', () => {
  const svg = FC.forecastPreview(
    { barSource: 'off', secondaryLine: 'wind', thirdLine: 'gust', windScale: 'mid', dayNightShading: false },
    { color: false });
  assert.ok(svg.indexOf('>Gust<') >= 0, 'second-metric legend entry (Gust) present');
  assert.ok(svg.indexOf('fill="#FFFFFF"') >= 0, 'second metric renders as white squares on B&W');
  assert.equal(svg.indexOf('#AAAAAA'), -1, 'no gust gray hue on B&W (white instead)');
});

test('radarPreview legend distinguishes exact-spot rain from nearby rain', () => {
  const color = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor' }, { color: true });
  const bw = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor' }, { color: false });
  assert.ok(color.indexOf('viewBox="0 0 200 95"') >= 0, 'frame includes the countdown band, which now always accompanies a non-off, non-aplite preview');
  assert.ok(color.indexOf('>Rain at your exact spot<') >= 0, 'exact-spot label present');
  assert.ok(color.indexOf('>Nearby (2 km)<') >= 0, 'nearby label present');
  assert.ok(color.indexOf('fill="#00FF00"') >= 0, 'tier gradient (green) present on color');
  assert.ok(/<rect[^>]*fill="none"[^>]*stroke="#8A8F98"/.test(color), 'hollow grey nearby box present');
  assert.ok(bw.indexOf('>Rain at your exact spot<') >= 0 && bw.indexOf('>Nearby (2 km)<') >= 0, 'both labels on B&W too');
  assert.ok(/<rect[^>]*fill="none"[^>]*stroke="#8A8F98"/.test(bw), 'hollow grey nearby box on B&W too');
});

test('radarPreview shows the countdown band ("Rain in 15\'") when the countdown is on', () => {
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', rainCountdownHorizon: '60' }, { color: true });
  assert.ok(svg.indexOf("Rain in 15'") >= 0, 'countdown text present');
  assert.ok(svg.indexOf('viewBox="0 0 200 95"') >= 0, 'frame grew by the 14px band height');
});

// Rain ticked on neither side of the Watch bar: the strip shows no rain alert, so
// the preview drops the band with it.
test('radarPreview hides the countdown band while the Watch bar shows no rain', () => {
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor',
    statusTopOnDemandLeftItems: 'bt' }, { color: true });
  assert.equal(svg.indexOf("Rain in 15'"), -1, 'no countdown text with Rain unticked');
  assert.ok(svg.indexOf('viewBox="0 0 200 81"') >= 0, 'the frame keeps the no-band height');
  const elsewhere = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor',
    statusTopOnDemandLeftItems: 'bt', statusForecastOnDemandLeftItems: 'rain' }, { color: true });
  assert.equal(elsewhere.indexOf("Rain in 15'"), -1, 'the band mocks the Watch bar only');
  const unset = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor' }, { color: true });
  assert.ok(unset.indexOf("Rain in 15'") >= 0, 'the default ticks show it');
});

test('radarPreview never shows the countdown band on aplite', () => {
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', rainCountdownHorizon: '60' }, { color: false, platform: 'aplite' });
  assert.equal(svg.indexOf("Rain in 15'"), -1, 'no band on aplite even with a horizon set');
  assert.ok(svg.indexOf('viewBox="0 0 200 81"') >= 0, 'aplite frame stays at the no-band height');
});

/**
 * The rain alert's icons in a preview, as the page draws them: the rain cloud (condition-icons.js
 * RAIN) in a group of its own (preview-radar.js rainIcon).
 * @param {string} svg radarPreview markup
 * @returns {Array<{x: number, stroke: string}>} each icon's left edge and colour, in order
 */
function rainIcons(svg) {
  const RAIN = require('../../../src/pkjs/page/weather/condition-icons.js').body('RAIN');
  const out = [];
  const re = /<g data-rain-icon="1" transform="translate\(([-\d.]+),[^"]*\)"[^>]*stroke="([^"]*)"[^>]*>/g;
  let m;
  while ((m = re.exec(svg))) {
    assert.ok(svg.indexOf(RAIN + '</g>', m.index) === m.index + m[0].length, 'the group holds the rain cloud');
    out.push({ x: Number(m[1]), stroke: m[2] });
  }
  return out;
}

test('the countdown band draws its icon and text in white on color and on B&W', () => {
  const color = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', rainCountdownHorizon: '60' }, { color: true });
  const bw = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', rainCountdownHorizon: '60' }, { color: false });
  [['color', color], ['B&W', bw]].forEach(([name, svg]) => {
    assert.deepEqual(rainIcons(svg).map((i) => i.stroke), ['#FFFFFF'], name + ': the rain cloud in white');
    assert.equal(/<path[^>]*fill="#00FF00"/.test(svg), false, name + ': no green drop');
  });
  assert.ok(color.indexOf('fill="#FFFFFF"') >= 0, 'white band text present on color');
});

/**
 * The preview band's icon x (its path's translate) and its text, if any.
 * @param {string} svg radarPreview markup
 * @returns {?{x: number, text: ?string}} null when the band is absent
 */
function rainBand(svg) {
  const icons = rainIcons(svg);
  if (!icons.length) { return null; }
  const after = svg.slice(svg.indexOf('</g>', svg.indexOf('<g data-rain-icon="1"')));
  const t = /<text[^>]*>([^<]*)<\/text>/.exec(after.slice(0, after.indexOf('<line')));
  return { x: icons[0].x, text: t ? t[1] : null };
}

test('radarPreview draws the rain entry in its Look, at the side of the Watch bar that ticks Rain', () => {
  const base = { radarProvider: 'dwd', radarColor: 'multicolor' };
  const at = (S) => rainBand(RD.radarPreview(Object.assign({}, base, S), { color: true }));
  assert.equal(at({}).text, "Rain in 15'", 'the default Look: the countdown text');
  assert.equal(at({ rainAlertDisplay: 'minutes' }).text, "15'", 'Icon + minutes');
  assert.equal(at({ rainAlertDisplay: 'icon' }).text, null, 'Icon: the icon alone');
  const onRight = { statusTopOnDemandLeftItems: 'bt', statusTopOnDemandRightItems: 'battery,rain' };
  const left = at({ rainAlertDisplay: 'icon' }).x;
  const right = at(Object.assign({ rainAlertDisplay: 'icon' }, onRight)).x;
  assert.ok(left < 10, 'the left side (the default) hugs the strip\'s left edge: ' + left);
  assert.ok(right > 180, 'the right side hugs its right edge: ' + right);
  assert.equal(at({ statusTopOnDemandLeftItems: '' }), null, 'Rain unticked: no rain entry, no band');
});

// The watch draws the On demand Rain item's icon in the theme's foreground, like every other
// icon (status_icon_size.h status_rain_glyph): the weather condition slot's rain cloud, never a colour
// from the radar palette, whatever the radar colour is.
test('the rain alert icon is the rain cloud in the theme\'s foreground, whatever the radar colour', () => {
  const userData = { palette: require('../../../src/pkjs/theme/domain/preview-palette.js').buildPreviewPalette() };
  const fg = { dark: '#FFFFFF', light: '#000000' };
  ['dark', 'light'].forEach((theme) => {
    ['white', 'multicolor'].forEach((radarColor) => {
      const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor, radarMode: 'graph', theme },
        { color: true, platform: 'basalt' }, userData);
      assert.deepEqual(rainIcons(svg).map((i) => i.stroke), [fg[theme]],
        theme + ', ' + radarColor + ': one rain cloud in the foreground');
    });
  });
});

test('precip secondary line draws the Duke blue fill on color and a dither on B&W', () => {
  const base = { barSource: 'off', secondaryLine: 'precip_prob', secondaryLineFill: true, windScale: 'mid', dayNightShading: false };
  const color = FC.forecastPreview(base, { color: true });
  assert.ok(/<path d="[^"]+" fill="#0000AA"><\/path>/.test(color),
    'color: the Duke blue precip fill, solid as the watch paints it (no alpha on its display)');
  assert.equal(color.indexOf('fill-opacity'), -1, 'never a translucent stand-in');
  const bw = FC.forecastPreview(base, { color: false });
  assert.ok(bw.indexOf('fill="url(#fillhatch)"') >= 0, 'B&W: precip fill uses the dither stipple pattern');
  assert.equal(bw.indexOf('fill="#0000AA"'), -1, 'B&W: no solid Duke blue fill');
});

test('area fill works for every main metric, in its palette fill color', () => {
  // Fill colors are sourced from forecast-series.FILL_COLORS: wind=ArmyGreen, gust=DarkGray, uv=Purple.
  const base = { barSource: 'off', windScale: 'mid', dayNightShading: false };
  const wind = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'wind', secondaryLineFill: true }), { color: true });
  const gust = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'gust', secondaryLineFill: true }), { color: true });
  const uv = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'uv', secondaryLineFill: true }), { color: true });
  assert.ok(wind.indexOf('fill="#555500"') >= 0, 'wind fill = ArmyGreen');
  assert.ok(gust.indexOf('fill="#555555"') >= 0, 'gust fill = DarkGray');
  assert.ok(uv.indexOf('fill="#AA00AA"') >= 0, 'uv fill = Purple');
  const off = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'wind', secondaryLineFill: false }), { color: true });
  assert.equal(off.indexOf('fill="#555500"'), -1, 'no fill when the toggle is off');
});

test('area fill uses the brighter light-theme variant when theme is light', () => {
  const base = { barSource: 'off', windScale: 'mid', dayNightShading: false, theme: 'light' };
  const wind = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'wind', secondaryLineFill: true }), { color: true });
  const uv = FC.forecastPreview(Object.assign({}, base, { secondaryLine: 'uv', secondaryLineFill: true }), { color: true });
  assert.ok(wind.indexOf('fill="#FFFF00"') >= 0, 'wind light fill = Yellow');
  assert.equal(wind.indexOf('fill="#555500"'), -1, 'not the dark-theme ArmyGreen fill');
  assert.ok(uv.indexOf('fill="#FF55FF"') >= 0, 'uv light fill = ShockingPink');
});

test('precip line + fill take their light-theme variants', () => {
  const base = { barSource: 'off', windScale: 'mid', dayNightShading: false, secondaryLine: 'precip_prob', theme: 'light' };
  const line = FC.forecastPreview(base, { color: true });
  assert.ok(line.indexOf('stroke="#0000AA"') >= 0, 'precip light line = DukeBlue');
  assert.equal(line.indexOf('stroke="#00FFFF"'), -1, 'not the dark-theme Cyan line');
  const filled = FC.forecastPreview(Object.assign({}, base, { secondaryLineFill: true }), { color: true });
  assert.ok(filled.indexOf('fill="#55FFFF"') >= 0, 'precip light fill = ElectricBlue');
  assert.equal(filled.indexOf('fill="#AAFFFF"'), -1, 'not the pre-fix Celeste fill');
});

// --- the Graph-colors rows in the preview -----------------------------------
// Every graph colour is stored CONCRETE, one key per element per theme polarity
// (gc<Metric><Role><Dark|Light>, plus gcNightHatch* / gcNightBoundary*), seeded from
// line-style.js' built-in table. There is no Auto sentinel any more, so these cases
// pin two things: a blob still sitting on its built-ins renders exactly like a blob
// that has no graph keys at all, and a colour the user moved shows up at once.
const GC_KEYS = lineStyle.graphColorKeys();
const gcAll = (value) => GC_KEYS.reduce((acc, k) => { acc[k] = value; return acc; }, {});
// What seedDefaults writes into a fresh install: every key holding its built-in, read
// from the same table the resolver falls back to, so this can never drift from it.
const gcSeededDefaults = (state) => {
  const blob = {};
  lineStyle.GRAPH_METRICS.concat(['night', 'temp']).forEach((scope) => {
    lineStyle.graphColorRoles(scope).forEach((role) => {
      ['Dark', 'Light'].forEach((suffix) => {
        blob[lineStyle.graphColorKey(scope, role, suffix)] = '#'
          + (lineStyle.graphColorDefault(scope, role, suffix, state) & 0xFFFFFF)
            .toString(16).toUpperCase().padStart(6, '0');
      });
    });
  });
  return blob;
};
// Every element is exercised at once: the wind line (Yellow #FFFF00) over its ArmyGreen
// fill (#555500), uv dots (Magenta #FF00FF), the DarkGray night band, and — on dark
// polarity — the ArmyGreen night tint under the filled area.
const GC_BASE = { barSource: 'off', windScale: 'mid', dayNightShading: true,
  secondaryLine: 'wind', thirdLine: 'uv', secondaryLineFill: true };

test('forecastPreview: an untouched blob draws the built-in colours', () => {
  const svg = FC.forecastPreview(GC_BASE, { color: true });
  assert.ok(svg.indexOf('stroke="#FFFF00"') >= 0, 'the wind line is Yellow');
  assert.ok(/fill="#555500"><\/path>/.test(svg), 'the area fill is ArmyGreen');
  assert.ok(svg.indexOf('fill="#FF00FF"') >= 0, 'the uv dots are Magenta');
  assert.ok(/<pattern id="nh"[^>]*>[\s\S]*?stroke="#555555"/.test(svg),
    'the night hatch is DarkGray — the colour the watch paints, not a translucent stand-in');
  assert.ok(/y1="4"[^>]*stroke="#555555" stroke-width="0\.7"/.test(svg), 'and so is the day line');
});

test('forecastPreview: a tuned colour overrides the built-in line, fill and dot colours', () => {
  const tuned = FC.forecastPreview(Object.assign({}, GC_BASE, {
    gcWindLineDark: '#00FFFF', gcWindFillDark: '#AA00AA', gcUvLineDark: '#00FF00'
  }), { color: true });
  assert.ok(tuned.indexOf('stroke="#00FFFF"') >= 0, 'the main line takes its colour');
  assert.equal(tuned.indexOf('stroke="#FFFF00"'), -1, 'and the built-in wind yellow is gone');
  assert.ok(/fill="#AA00AA"><\/path>/.test(tuned), 'the area fill takes its colour');
  assert.equal(tuned.search(/fill="#555500"><\/path>/), -1, 'and the built-in ArmyGreen day fill is gone');
  assert.ok(tuned.indexOf('fill="#00FF00"') >= 0, 'the second-metric dots take theirs');
  assert.equal(tuned.indexOf('fill="#FF00FF"'), -1, 'and the built-in uv magenta is gone');
});

test('forecastPreview: the seeded defaults, absent and unparseable all render identically', () => {
  const untouched = FC.forecastPreview(GC_BASE, { color: true });
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE, gcSeededDefaults(GC_BASE)), { color: true }),
    untouched, 'a blob seeded with every built-in is the fresh-install case');
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE, gcAll('')), { color: true }),
    untouched, 'an empty value falls back to the built-in');
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE, gcAll(null)), { color: true }),
    untouched, 'so does a null');
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE, gcAll('teal')), { color: true }),
    untouched, 'and so does anything unparseable');
});

test('forecastPreview: the colours are per theme polarity', () => {
  const both = { gcWindLineDark: '#00FFFF', gcWindLineLight: '#00FF00' };
  const dark = FC.forecastPreview(Object.assign({}, GC_BASE, both), { color: true });
  assert.ok(dark.indexOf('stroke="#00FFFF"') >= 0, 'the dark theme paints the Dark colour');
  assert.equal(dark.indexOf('stroke="#00FF00"'), -1, 'the Light one is inert there');
  const light = FC.forecastPreview(Object.assign({}, GC_BASE, both, { theme: 'light' }), { color: true });
  assert.ok(light.indexOf('stroke="#00FF00"') >= 0, 'the light theme paints the Light colour');
  assert.equal(light.indexOf('stroke="#00FFFF"'), -1, 'the Dark one is inert there');
});

test('forecastPreview: bw / bw-light and B&W displays ignore every graph colour', () => {
  const tuned = Object.assign({}, GC_BASE, gcAll('#00FF00'));
  ['bw', 'bw-light'].forEach((theme) => {
    assert.equal(FC.forecastPreview(Object.assign({}, tuned, { theme }), { color: true }),
      FC.forecastPreview(Object.assign({}, GC_BASE, { theme }), { color: true }),
      theme + ' renders exactly as it does with none of them set');
  });
  assert.equal(FC.forecastPreview(tuned, { color: false }), FC.forecastPreview(GC_BASE, { color: false }),
    'a B&W display ignores them too');
});

test('forecastPreview: the exactly-white→black flip survives in the B&W arm only', () => {
  // On colour the built-ins are concrete per polarity (gust's Light line IS Black), and a
  // colour the user tuned FOR the light polarity is what they want there — nothing flips.
  // The flip lives on in line-style's B&W arm, whose constant really is white. (The
  // temperature in one colour: its own below freezing is black here too.)
  const base = Object.assign({}, GC_BASE, { theme: 'light', secondaryLine: 'gust',
    thirdLine: 'off', rainBarColor: 'multicolor', colorByTemp: false });
  const builtIn = FC.forecastPreview(base, { color: true });
  assert.ok(builtIn.indexOf('stroke="#000000"') >= 0, 'the built-in gust line is Black on the light theme');
  const white = FC.forecastPreview(Object.assign({}, base, { gcGustLineLight: '#FFFFFF' }), { color: true });
  assert.ok(white.indexOf('stroke="#FFFFFF"') >= 0, 'a tuned white paints as picked');
  assert.equal(white.indexOf('stroke="#000000"'), -1, 'it is not flipped');
  const bw = FC.forecastPreview(Object.assign({}, base, { theme: 'bw-light', gcGustLineLight: '#FFFFFF' }), { color: true });
  assert.equal(bw.indexOf('stroke="#FFFFFF"'), -1, 'but the B&W arm still flips its white on light polarity');
});

test('forecastPreview: the fill colour paints the area only, the second-line colour the dots only', () => {
  const fill = FC.forecastPreview(Object.assign({}, GC_BASE, { gcWindFillDark: '#AA00AA' }), { color: true });
  assert.ok(/fill="#AA00AA"><\/path>/.test(fill), 'the area takes it');
  assert.ok(fill.indexOf('stroke="#FFFF00"') >= 0, 'the wind line keeps its own colour');
  assert.ok(fill.indexOf('fill="#FF00FF"') >= 0, 'and the uv dots keep theirs');
  const dots = FC.forecastPreview(Object.assign({}, GC_BASE, { gcUvLineDark: '#00FF00' }), { color: true });
  assert.ok(dots.indexOf('fill="#00FF00"') >= 0, 'the dots take it');
  assert.ok(/fill="#555500"><\/path>/.test(dots), 'the area fill is untouched');
  assert.ok(dots.indexOf('stroke="#FFFF00"') >= 0, 'and so is the main line');
});

test('forecastPreview: the night hatch and day line colours reach the night shading', () => {
  const svg = FC.forecastPreview(Object.assign({}, GC_BASE, {
    gcNightHatchDark: '#00AAFF', gcNightBoundaryDark: '#FF5500' }), { color: true });
  assert.ok(/<pattern id="nh"[^>]*>[\s\S]*?stroke="#00AAFF"/.test(svg),
    'the one hatch pattern carries the hatch colour');
  assert.equal(svg.indexOf('nhp'), -1, 'there is no second pattern to switch to any more');
  assert.ok(svg.indexOf('fill="url(#nh)"') >= 0, 'the night band paints with it');
  assert.ok(/y1="4"[^>]*stroke="#FF5500"/.test(svg), 'the day line takes its own');
  assert.equal(svg.indexOf('rgba(255,255,255,0.45)'), -1, 'the translucent ink is not used on colour');
  // B&W keeps the translucent ink: the watch discards all five night bytes there and
  // hatches in its own theme foreground, which this stands in for.
  const bw = FC.forecastPreview(Object.assign({}, GC_BASE, { gcNightHatchDark: '#00AAFF' }), { color: false });
  assert.ok(bw.indexOf('rgba(255,255,255,0.30)') >= 0, 'B&W hatches in translucent ink');
  assert.equal(bw.indexOf('#00AAFF'), -1, 'and never in the stored colour');
});

test('forecastPreview: the night tint re-shades the filled area in both polarities', () => {
  // The gate mirrors forecast_layer.c's night_under layer: a night band and a filled area
  // to re-shade, colour only. Light used to be skipped unless the tint was an explicit
  // pick; it now re-shades off NIGHT_AREA_LIGHT_BASE like dark does.
  const dark = FC.forecastPreview(GC_BASE, { color: true });
  assert.ok(dark.indexOf('<clipPath id="nightclip">') >= 0, 'the night band becomes a clip');
  assert.ok(/<path d="[^"]+" fill="#555500" clip-path="url\(#nightclip\)"><\/path>/.test(dark),
    "the area is re-drawn in wind's built-in night base, solid, clipped to the night hours");
  // Wind's dark night base is its fill's own colour, so the area's hatch draws over it (the
  // test below); a base of another colour shows the night alone.
  assert.ok(/fill="#555500"><\/path>/.test(dark), 'the day fill is still there underneath');
  const darkTuned = FC.forecastPreview(Object.assign({}, GC_BASE, { gcWindNightDark: '#0000AA' }), { color: true });
  assert.ok(/fill="#0000AA" clip-path="url\(#nightclip\)"/.test(darkTuned), 'a tuned tint paints verbatim');
  assert.equal(darkTuned.indexOf('url(#nha)'), -1, 'with no hatch over it: its colour shows the night');
  const light = FC.forecastPreview(Object.assign({}, GC_BASE, { theme: 'light' }), { color: true });
  assert.ok(/fill="#FFAA55" clip-path="url\(#nightclip\)"/.test(light),
    "the light theme re-shades in wind's light night base (Rajah), no pick needed");
  const lightTuned = FC.forecastPreview(Object.assign({}, GC_BASE,
    { theme: 'light', gcWindNightLight: '#0000AA' }), { color: true });
  assert.ok(/fill="#0000AA" clip-path="url\(#nightclip\)"/.test(lightTuned), 'and a Light pick still overrides that built-in');
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE,
    { secondaryLineFill: false }), { color: true }).indexOf('nightclip'), -1,
    'nothing to re-shade with the fill off');
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE,
    { dayNightShading: false }), { color: true }).indexOf('nightclip'), -1,
    'and nothing with the night band off');
  assert.equal(FC.forecastPreview(Object.assign({}, GC_BASE,
    { secondaryLine: 'feels' }), { color: true }).indexOf('nightclip'), -1,
    'feels-like never fills, so it never tints');
  assert.equal(FC.forecastPreview(GC_BASE, { color: false }).indexOf('nightclip'), -1,
    'and a B&W preview paints no night bytes at all');
});

test('forecastPreview: a dark wind fill at night shows the hatch inside the fill, and Chance of rain doesn\'t', () => {
  // The area's hatch the resolver decided (line-style.js nightAreaHatch), as forecast_layer.c
  // night_under draws the byte it is sent: over a night base that is the fill's own colour,
  // nothing but a hatch shows the night, so the area's hatch draws over the underlay (the owner,
  // 2026-12-12), on the light theme in the night hatch's colour. A base of another colour shows
  // the night alone.
  /**
   * The night area's hatch a preview draws inside the fill.
   * @param {Object} more Settings over GC_BASE.
   * @param {Object} [env] The watch, a colour one by default.
   * @returns {?string} The hatch's colour, or null when none is drawn.
   */
  const areaHatch = (more, env) => {
    const svg = FC.forecastPreview(Object.assign({}, GC_BASE, more), env || { color: true });
    const pattern = /<pattern id="nha"[^>]*>[\s\S]*?stroke="(#[0-9A-F]{6})"/.exec(svg);
    const drawn = /<path d="[^"]+" fill="url\(#nha\)" clip-path="url\(#nightclip\)"><\/path>/.test(svg);
    assert.equal(Boolean(pattern), drawn, 'the pattern is defined exactly when it is drawn');
    if (drawn) {
      assert.ok(svg.indexOf('fill="url(#nha)"') > svg.indexOf('clip-path="url(#nightclip)"'),
        'over the night base');
    }
    return drawn ? pattern[1] : null;
  };
  assert.equal(areaHatch({}), '#AAAA00', 'wind: Army green over Army green, so the Limerick hatch');
  assert.equal(areaHatch({ secondaryLine: 'gust' }), '#AAAAAA', 'gust: Dark gray over Dark gray, so Light gray');
  assert.equal(areaHatch({ secondaryLine: 'pressure' }), '#FF5500', 'pressure: Windsor tan, so Orange');
  assert.equal(areaHatch({ secondaryLine: 'precip_prob' }), null,
    'Chance of rain: Oxford blue under a Duke blue fill shows the night by its colour alone');
  assert.equal(areaHatch({ gcWindFillDark: '#AA00AA' }), '#FF55FF',
    'a picked fill with its night left to follow it: the hatch a level lighter');
  assert.equal(areaHatch({ gcWindNightDark: '#0000AA' }), null, 'a night picked apart from the fill: none');
  assert.equal(areaHatch({ gcWindFillDark: '#FFFFFF' }), null,
    'a white fill: a level lighter is white again, the base\'s own colour, so none');
  assert.equal(areaHatch({ theme: 'light', secondaryLine: 'cloud' }), '#555555',
    'the light theme\'s cloud: Baby blue eyes over Baby blue eyes, so the night hatch\'s Dark gray');
  assert.equal(areaHatch({ theme: 'light', secondaryLine: 'cloud', gcNightHatchLight: '#FF0000' }), '#FF0000',
    'or the night hatch\'s picked colour');
  assert.equal(areaHatch({ theme: 'light' }), null, 'the light theme\'s wind: Rajah under Yellow, none');
  assert.equal(areaHatch({}, { color: false }), null, 'a black and white watch: none');
});

// The night tint cascades from the fill at RESOLVE time (line-style.js' graphNightTint),
// so nothing is written into the tint key when a fill is picked. Both display surfaces
// therefore have to derive what they paint rather than read the key: the row badge's
// Night dot, and the tint picker's own swatch inside the sheet (through the engine's
// displayFrom hook). Show the stored value and the user sees a stale swatch while the
// graph draws the fill colour.
const gcBuiltIn = (scope, role, suffix) => '#'
  + (lineStyle.graphColorDefault(scope, role, suffix, {}) & 0xFFFFFF).toString(16).toUpperCase().padStart(6, '0');

test('the Night badge dot shows the tint the graph actually paints, not the stored key', () => {
  const badge = PConf.badgeResolvers.get('graphColorSwatch');
  assert.equal(typeof badge, 'function', 'badge resolver registered');
  const nightDot = (S) => {
    const out = badge(S, { color: true }, { scope: 'wind' });
    assert.deepEqual(lineStyle.graphColorRoles('wind'), ['Line', 'Fill', 'Night'],
      'the Night dot is the last of the three');
    return out.dots[2].color;
  };
  const fillKey = lineStyle.graphColorKey('wind', 'Fill', 'Dark');
  const nightKey = lineStyle.graphColorKey('wind', 'Night', 'Dark');

  assert.equal(nightDot({}), gcBuiltIn('wind', 'Night', 'Dark'),
    'an untouched blob shows the hand-tuned built-in');
  assert.equal(nightDot(gcSeededDefaults({})), gcBuiltIn('wind', 'Night', 'Dark'),
    'so does a seeded install holding that built-in concretely');
  assert.equal(nightDot({ [fillKey]: '#AA00AA' }), '#AA00AA',
    'a fill pick cascades into the dot, with the tint key never written');
  assert.equal(nightDot({ [fillKey]: '#AA00AA', [nightKey]: gcBuiltIn('wind', 'Night', 'Dark') }),
    '#AA00AA', 'a tint left on its built-in cascades just the same');
  assert.equal(nightDot({ [fillKey]: '#AA00AA', [nightKey]: '#550055' }), '#550055',
    'a tint picked in its own right wins over the fill');

  // The Line and Fill dots keep reading their own stored key — only the tint cascades.
  const dots = badge({ [fillKey]: '#AA00AA' }, { color: true }, { scope: 'wind' }).dots;
  assert.equal(dots[0].color, gcBuiltIn('wind', 'Line', 'Dark'), 'the line dot is untouched');
  assert.equal(dots[1].color, '#AA00AA', 'the fill dot is the pick itself');
});

test('the Temperature row\'s dots: one per picker in its sheet, the line\'s alone with Color by temperature off', () => {
  const badge = PConf.badgeResolvers.get('graphColorSwatch');
  const dots = (S) => badge(S, { color: true }, { scope: 'temp' }).dots.map((d) => d.color);
  assert.deepEqual(dots({}), ['#FF0000', '#FFFFFF', '#FF00AA'], 'its own, below freezing, hot');
  assert.deepEqual(dots({ theme: 'light' }), ['#FF0000', '#000000', '#FF00AA']);
  const picks = { gcTempLineDark: '#00FF00', gcTempColdDark: '#00AAFF', gcTempHotLight: '#FF5500' };
  assert.deepEqual(dots(picks), ['#00FF00', '#00AAFF', '#FF00AA'], 'the theme\'s own picks');
  assert.deepEqual(dots(Object.assign({ colorByTemp: false }, picks)), ['#00FF00']);
});

test('the sheet swatch derives the same cascaded tint through the display hook', () => {
  const fn = PConf.displayResolvers.get('graphNightTint');
  assert.equal(typeof fn, 'function', 'display resolver registered');
  const fillKey = lineStyle.graphColorKey('uv', 'Fill', 'Light');
  const nightKey = lineStyle.graphColorKey('uv', 'Night', 'Light');
  const args = { scope: 'uv', suffix: 'Light', messageKey: nightKey };

  assert.equal(fn({}, {}, args), gcBuiltIn('uv', 'Night', 'Light'), 'built-in with nothing stored');
  assert.equal(fn({ [fillKey]: '#00FF00' }, {}, args), '#00FF00', 'the fill pick cascades');
  // #0000AA, not uv's own built-in tint: a value equal to the built-in is by definition
  // not a claim (the page seeds every key with its built-in), so it would cascade.
  assert.equal(fn({ [fillKey]: '#00FF00', [nightKey]: '#0000AA' }, {}, args), '#0000AA',
    'a claimed tint paints itself');
  // The row's own polarity is passed in, not the live theme: the Dark and Light rows of
  // a pair are edited independently and only one of them is ever visible.
  assert.equal(fn({ [lineStyle.graphColorKey('uv', 'Fill', 'Dark')]: '#00FF00' }, {}, args),
    gcBuiltIn('uv', 'Night', 'Light'), 'the Dark fill does not reach the Light row');
  // It must hand back a '#RRGGBB' STRING — renderColor compares it against the palette's
  // uppercase hexes to mark the current swatch, so an int would highlight nothing.
  assert.match(fn({ [fillKey]: 0x00FF00 }, {}, args), /^#[0-9A-F]{6}$/,
    'a stored int is normalised to hex');
  assert.equal(fn(null, {}, args), null, 'and no settings blob resolves to nothing to paint');
});

test('radarPreview (rainbow): no nearby outline bars and no "Nearby (2 km)" legend', () => {
  const dwd = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', rainCountdownHorizon: '0' }, { color: true });
  const rainbow = RD.radarPreview({ radarProvider: 'rainbow', radarColor: 'multicolor', rainCountdownHorizon: '0' }, { color: true });
  assert.ok(dwd.indexOf('>Nearby (2 km)<') >= 0, 'dwd keeps the nearby legend');
  assert.equal(rainbow.indexOf('>Nearby (2 km)<'), -1, 'rainbow drops the nearby legend');
  assert.ok(rainbow.indexOf('>Rain at your exact spot<') >= 0, 'exact-spot legend stays');
  assert.ok(dwd.indexOf('fill="none" stroke="rgba(255,255,255,0.30)"') >= 0, 'dwd draws hollow nearby bars');
  assert.equal(rainbow.indexOf('fill="none" stroke="rgba(255,255,255,0.30)"'), -1, 'rainbow draws no hollow nearby bars');
});

test('radarPreview (rainbow) still renders exact bars and the countdown band', () => {
  const svg = RD.radarPreview({ radarProvider: 'rainbow', radarColor: 'multicolor', rainCountdownHorizon: '60' }, { color: true });
  assert.ok(/^<svg/.test(svg), 'renders an SVG, not the off message');
  assert.ok(svg.indexOf("Rain in 15'") >= 0, 'countdown band applies to rainbow too');
});

// Regression pin, not coverage: preview-radar.js branches on radarProvider === 'dwd' alone
// (nearby hatching is DWD-only), so "Rainbow (own key)" ('rainbowkey') previews exactly
// like the shared "Rainbow (limited)" radar.
test('radarPreview (Rainbow on your own key) renders the same preview as shared Rainbow', () => {
  [{ color: true }, { color: false }].forEach((env) => {
    ['0', '60'].forEach((horizon) => {
      const state = { radarColor: 'multicolor', radarMode: 'graph', rainCountdownHorizon: horizon };
      const shared = RD.radarPreview(Object.assign({ radarProvider: 'rainbow' }, state), env);
      const ownKey = RD.radarPreview(Object.assign({ radarProvider: 'rainbowkey' }, state), env);
      assert.equal(ownKey, shared, 'color=' + env.color + ' horizon=' + horizon);
    });
  });
});

test('forecastPreview: light theme flips the canvas background to white', () => {
  const state = { dayNightShading: true, barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'off', theme: 'light' };
  const svg = FC.forecastPreview(state, { color: true });
  assert.ok(svg.indexOf('fill="#FFFFFF"') >= 0, 'canvas background is now white');
});

test('forecastPreview: bw theme on a color env renders the B&W path, not multicolor', () => {
  const state = { dayNightShading: true, barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'off', theme: 'bw' };
  const color = FC.forecastPreview({ ...state, theme: 'dark' }, { color: true });
  const bw = FC.forecastPreview(state, { color: true });
  assert.ok(color.indexOf('fill="#00FF00"') >= 0, 'sanity: dark theme on a color env keeps multicolor bands');
  assert.equal(bw.indexOf('fill="#00FF00"'), -1, 'bw theme drops multicolor rain bands even though env.color is true');
});

test('forecastPreview: bw-light theme on a color env renders the B&W path with a white canvas (light polarity)', () => {
  const state = { dayNightShading: true, barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'off', theme: 'bw-light' };
  const svg = FC.forecastPreview(state, { color: true });
  assert.equal(svg.indexOf('fill="#00FF00"'), -1, 'bw-light theme drops multicolor rain bands even though env.color is true');
  assert.ok(svg.indexOf('fill="#FFFFFF"') >= 0, 'canvas background is white (light polarity)');
});

test('radarPreview: light theme flips the canvas background to white', () => {
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', theme: 'light' }, { color: true });
  assert.ok(svg.indexOf('width="200" height="81" fill="#FFFFFF"') >= 0);
});

// A bar drawn by rainBars() in outline mode is a <path fill="BG" stroke="FG"
// stroke-width="1">; a solid bar is a <rect ... fill="COLOR">. The watch's actual
// bw-theme bar (chart.c's bar outline) is a theme_bg()-filled bar with a theme_fg()
// outline on top, opaque against whatever's behind it (e.g. a dithered area fill) —
// so the preview's outline path is filled with the polarity background (bg), not
// left transparent, matching that opacity; see the block comment above rainBars'
// `outline` param.
const OUTLINE_MARK = 'fill="#FFFFFF" stroke="#000000" stroke-width="1"';

test('radarPreview: bw theme on a color env outlines the exact bars in white, filled opaque black (not a solid white fill, not hollow)', () => {
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', theme: 'bw' }, { color: true });
  assert.equal(svg.indexOf('fill="#00FF00"'), -1, 'no multicolor bands');
  assert.ok(svg.indexOf('fill="#000000" stroke="#FFFFFF" stroke-width="1"') >= 0,
    'exact bars are opaque black-filled with a white outline (mirrors the watch\'s theme_bg()-filled + theme_fg()-outlined bar)');
});

test('radarPreview: bw-light theme on a color env outlines the exact bars in black, filled opaque white (light polarity)', () => {
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', theme: 'bw-light' }, { color: true });
  assert.equal(svg.indexOf('fill="#00FF00"'), -1, 'no multicolor bands');
  assert.ok(svg.indexOf('width="200" height="81" fill="#FFFFFF"') >= 0, 'canvas background is white');
  assert.ok(svg.indexOf(OUTLINE_MARK) >= 0,
    'exact bars are opaque white-filled with a black outline — the polarity mirror of bw, not a hollow box');
});

test('forecastPreview: bw/bw-light rain bars are opaque (filled with the polarity background), not hollow outlines', () => {
  const base = { barSource: 'rain', rainBarColor: 'multicolor', secondaryLine: 'off', windScale: 'mid', dayNightShading: false };
  const bw = FC.forecastPreview(Object.assign({}, base, { theme: 'bw' }), { color: true });
  assert.ok(bw.indexOf('fill="#000000" stroke="#FFFFFF" stroke-width="1"') >= 0,
    'bw rain bars are opaque black-filled with a white outline');
  const bwLight = FC.forecastPreview(Object.assign({}, base, { theme: 'bw-light' }), { color: true });
  assert.ok(bwLight.indexOf(OUTLINE_MARK) >= 0,
    'bw-light rain bars are opaque white-filled with a black outline');
});

test('forecastPreview: bw rain bars draw above (after) the dithered metric-area fill, matching the watch\'s z-order', () => {
  const state = {
    barSource: 'rain', rainBarColor: 'multicolor', windScale: 'mid', dayNightShading: false, theme: 'bw',
    secondaryLine: 'precip_prob', secondaryLineFill: true
  };
  const svg = FC.forecastPreview(state, { color: true });
  const fillIdx = svg.indexOf('fill="url(#fillhatch)"');
  const barIdx = svg.indexOf('fill="#000000" stroke="#FFFFFF" stroke-width="1"');
  assert.ok(fillIdx >= 0, 'the dithered metric-area fill is present');
  assert.ok(barIdx >= 0, 'an outlined rain bar is present');
  assert.ok(fillIdx < barIdx, 'the dithered area fill is drawn before the bars, so bars paint over it (watch z-order: AREA then BARS)');
});

// forecast_layer.c line_behind: the Main metric drawn as a line (Line or Bold) without its area
// fill draws before the rain bars, so the bars read over it (the owner, 2026-12-12: "the
// precipitation metric, if its not the area fill, always behind the rain bars"). Over its fill,
// or drawn as marks (which sit in the bars' own columns), it draws over the bars, and the third
// metric's marks ride over the bars in every case.
test('forecastPreview: the Main metric\'s line without its fill draws behind the rain bars', () => {
  const base = { barSource: 'rain', rainBarColor: 'multicolor', windScale: 'mid', dayNightShading: false,
    secondaryLine: 'wind', thirdLine: 'uv', secondaryLineFill: false, gcWindLineDark: '#5500AA' };
  const order = (over) => {
    const svg = FC.forecastPreview(Object.assign({}, base, over), { color: true });
    const at = (re) => { const m = re.exec(svg); return m ? m.index : -1; };
    const o = {
      bar: at(/<rect [^>]*width="9" height="[^"]*" fill="#AAAAAA">/),
      line: at(/<path d="M[^"]*" fill="none" stroke="#5500AA"/),
      marks: at(/<rect [^>]*width="9" height="4" fill="#5500AA">/),
      third: at(/<rect [^>]*width="9" height="4" fill="#FF00FF">/)
    };
    assert.ok(o.bar >= 0 && o.third >= 0, 'the rain bars and the third metric\'s dots draw');
    return o;
  };
  const line = order({});
  assert.ok(line.line >= 0 && line.line < line.bar, 'a Line draws before the bars');
  assert.ok(line.bar < line.third, 'the third metric\'s dots after them');
  const bold = order({ secondaryLineStyle: 'bold' });
  assert.ok(bold.line >= 0 && bold.line < bold.bar, 'so does a Bold line');
  const filled = order({ secondaryLineFill: true });
  assert.ok(filled.bar < filled.line, 'over its fill, the line draws after the bars');
  const dots = order({ secondaryLineStyle: 'dots' });
  assert.ok(dots.bar < dots.marks, 'drawn as dots, the Main metric draws after the bars');
  assert.ok(dots.marks < dots.third, 'and before the third metric, as a line does');
});

/**
 * The bars a picture draws in a ring: each rect of the dark theme's background (#000000) a bar's
 * width and a watch pixel on each side, with the rects drawn right after it in its bar's columns
 * (the bar's tier bands, or its Solid rect), and their top and foot.
 * @param {Array<{x: number, y: number, w: number, h: number, fill: string}>} rects svgRects' rects.
 * @param {number} barW A bar's width.
 * @param {number} px A watch pixel in the picture's units.
 * @returns {Array<{ring: Object, bands: Object[], top: number, foot: number}>} In drawing order.
 */
function ringedBars(rects, barW, px) {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const out = [];
  rects.forEach((r, i) => {
    if (r.fill !== '#000000' || !near(r.w, barW + 2 * px)) return;
    const bands = [];
    for (let k = i + 1; k < rects.length && near(rects[k].w, barW) && near(rects[k].x, r.x + px); k += 1) {
      bands.push(rects[k]);
    }
    out.push({ ring: r, bands,
      top: Math.min.apply(null, bands.map((b) => b.y)),
      foot: Math.max.apply(null, bands.map((b) => b.y + b.h)) });
  });
  return out;
}

// The owner, 2026-12-12, of the dark colour theme: "The 1 px gap beside the multicoloured rain
// bars, in black (the theme background)", then of a ring on every bar "maybe that's not wrong?".
// There the watch draws every bar in chart.c's halo, its one outline: a pixel of the background on
// each side and a row past its free end, under the bar, over the fill or without it, multicoloured
// or Solid. The light colour theme draws its outline over the bar, black and white its silhouette.
test('forecastPreview: on the dark theme every rain bar stands in a ring of the background a watch pixel wide', () => {
  const base = { barSource: 'rain', rainBarColor: 'multicolor', windScale: 'mid', dayNightShading: true,
    secondaryLine: 'precip_prob', thirdLine: 'off', secondaryLineFill: true };
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  // Here a bar is 9 units wide and a watch pixel 1.
  const bars = (over) => ringedBars(svgRects(FC.forecastPreview(Object.assign({}, base, over), { color: true })), 9, 1);
  // A rect a bar's width and 2 more: the ring, which no other part of the graph draws.
  const RING = /<rect [^>]*width="11" [^>]*><\/rect>/g;
  const standing = (what, over, band) => {
    const drawn = bars(over);
    assert.ok(drawn.length > 3, 'sanity: ' + what + ', the bars draw');
    drawn.forEach((b) => {
      assert.ok(b.bands.length > 0 && b.bands[0].fill === band, what + ': the bar over its ring');
      assert.ok(near(b.ring.y, b.top - 1), what + ': a watch pixel over its top (' + b.ring.y + ' vs ' + b.top + ')');
      assert.ok(b.ring.y + b.ring.h >= b.foot && b.ring.y + b.ring.h <= b.foot + 0.5 + 1e-9, what + ': down to its foot');
    });
    const svg = FC.forecastPreview(Object.assign({}, base, over), { color: true });
    assert.equal(svg.match(RING).length, drawn.length, what + ': one ring a bar');
    return drawn;
  };
  const overFill = standing('over the fill', {}, '#AAAAAA');
  standing('without the fill', { secondaryLineFill: false }, '#AAAAAA');
  standing('Solid', { rainBarColor: 'white' }, '#FFFFFF');
  // Bars from: Top hangs them, so the free end, and the ring past it, is at the bottom.
  const hanging = bars({ rainBarFrom: 'top' });
  assert.equal(hanging.length, overFill.length, 'sanity: the hanging bars draw');
  hanging.forEach((b) => {
    assert.ok(b.ring.y <= b.top && b.ring.y > b.top - 1, 'from the anchored top');
    assert.ok(near(b.ring.y + b.ring.h, b.foot + 1), 'a watch pixel past its free end, at the bottom');
  });
  const noRing = (what, over, env, drawn) => {
    const svg = FC.forecastPreview(Object.assign({}, base, over), env || { color: true });
    assert.ok(drawn.test(svg), 'sanity: ' + what + ', the bars draw');
    assert.equal(svg.match(RING), null, what + ': no ring round the bars');
  };
  const OUTLINED = /<path d="M[^"]+" fill="#[0-9A-F]{6}" stroke="#[0-9A-F]{6}" stroke-width="1"><\/path>/;
  noRing('in the light theme', { theme: 'light' }, null, /width="9" height="[^"]+" fill="#AAAAAA"/);
  noRing('in the black and white theme', { theme: 'bw' }, null, OUTLINED);
  noRing('on a black and white watch', {}, { color: false }, OUTLINED);
});

// The radar's exact bars are chart bars too (rain_radar_layer.c): on the dark theme each stands in
// the same ring, a watch pixel wide on each side and over its top, cut through the nearby rain's
// outline beside it.
test('radarPreview: on the dark theme every exact bar stands in a ring of the background a watch pixel wide', () => {
  const step = (196 - 11) / 24, bw = step - 1.6;   // preview-radar.js: its slots and bars
  const rings = (over, env, px) => svgRects(RD.radarPreview(Object.assign({ radarProvider: 'dwd' }, over), env))
    .filter((r) => Math.abs(r.w - (bw + 2 * px)) < 1e-9);
  [['basalt', 6], ['emery', 8]].forEach(([platform, pitch]) => {
    const px = step / pitch;   // the watch's slots are 6 px, 8 on emery
    const env = { color: true, platform };
    [['multicolor', '#AAAAAA'], ['white', '#FFFFFF']].forEach(([radarColor, band]) => {
      const what = platform + ', ' + radarColor;
      const drawn = ringedBars(svgRects(RD.radarPreview({ radarProvider: 'dwd', radarColor }, env)), bw, px);
      assert.ok(drawn.length > 10, 'sanity: ' + what + ', the bars draw');
      drawn.forEach((b) => {
        assert.ok(b.bands.length > 0 && b.bands[0].fill === band, what + ': the bar over its ring');
        assert.ok(Math.abs(b.ring.y - (b.top - px)) < 1e-9, what + ': a watch pixel over its top');
      });
      assert.equal(rings({ radarColor }, env, px).length, drawn.length, what + ': one ring a bar');
    });
    assert.deepEqual(rings({ radarColor: 'multicolor', theme: 'light' }, env, px), [], platform + ': none in the light theme');
    assert.deepEqual(rings({ radarColor: 'multicolor', theme: 'bw' }, env, px), [],
      platform + ': none in the black and white theme');
  });
  assert.deepEqual(rings({ radarColor: 'multicolor' }, { color: false, platform: 'diorite' }, step / 6), [],
    'none on a black and white watch');
});

test('radarPreview: radarColor=Solid in the light theme uses DarkGray, not black', () => {
  // platform: 'aplite' — the countdown band's own text is theme_fg() (black in light
  // polarity), unrelated to bar/legend fill; excluded here to isolate the bars. aplite is
  // the only remaining band gate now that the horizon has no Off option.
  const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'white', theme: 'light' }, { color: true, platform: 'aplite' });
  assert.ok(svg.indexOf('width="200" height="81" fill="#FFFFFF"') >= 0, 'canvas background is white');
  assert.ok(svg.indexOf('fill="#555555"') >= 0, 'solid bars/legend render DarkGray');
  assert.equal(svg.indexOf('fill="#000000"'), -1, 'never a plain black bar/legend fill in the light theme');
});

test('forecastPreview: rainBarColor=Solid in the light theme uses DarkGray, not black', () => {
  const state = { barSource: 'rain', rainBarColor: 'white', secondaryLine: 'off', windScale: 'mid', dayNightShading: false, theme: 'light' };
  const svg = FC.forecastPreview(state, { color: true });
  assert.ok(/width="9"[^>]*fill="#555555"/.test(svg), 'a DarkGray solid rain bar');
  assert.ok(/width="12"[^>]*fill="#555555"/.test(svg), 'the Rain legend swatch is DarkGray too');
  assert.equal(svg.indexOf('fill="#000000"'), -1, 'never a plain black fill in the light theme');
});

// chart.c draws its bar outline (the forecast rain bars and the radar bars alike) with a
// theme_fg() top+side silhouette in every theme except colour-dark. So the light COLOUR
// theme outlines its bars in black too — over the palette interior, not instead of it.
const EDGE_MARK = /<path d="M[^"]+" fill="none" stroke="#000000" stroke-width="1"><\/path>/g;
function countMatches(svg, re) { return (svg.match(re) || []).length; }
test('light colour theme: rain and radar bars carry the watch\'s black silhouette over their colour', () => {
  const env = { color: true, platform: 'basalt' };
  const fcBase = { barSource: 'rain', secondaryLine: 'off', windScale: 'mid', dayNightShading: false };
  const rdBase = { radarProvider: 'dwd', radarMode: 'graph' };
  // Every drawn bar is outlined: the same bar count bw-light (the B&W silhouette) draws.
  const fcBars = countMatches(FC.forecastPreview(Object.assign({}, fcBase, { rainBarColor: 'multicolor', theme: 'bw-light' }), env), new RegExp(OUTLINE_MARK, 'g'));
  const rdBars = countMatches(RD.radarPreview(Object.assign({}, rdBase, { radarColor: 'multicolor', theme: 'bw-light' }), env), new RegExp(OUTLINE_MARK, 'g'));
  assert.ok(fcBars > 0 && rdBars > 0, 'sanity: both previews draw bars');
  ['multicolor', 'white'].forEach((mode) => {
    const fc = FC.forecastPreview(Object.assign({}, fcBase, { rainBarColor: mode, theme: 'light' }), env);
    const rd = RD.radarPreview(Object.assign({}, rdBase, { radarColor: mode, theme: 'light' }), env);
    assert.equal(countMatches(fc, EDGE_MARK), fcBars, 'forecast ' + mode + ': every rain bar outlined');
    assert.equal(countMatches(rd, EDGE_MARK), rdBars, 'radar ' + mode + ': every exact bar outlined');
    const interior = mode === 'white' ? /width="9"[^>]*fill="#555555"/ : /fill="#00FF00"/;
    assert.ok(interior.test(fc), 'forecast ' + mode + ': the colour interior is kept under the outline');
    // (The radar's countdown band prints its text and outlines its rain cloud in theme-fg black:
    // neither is a filled shape.)
    assert.equal(/<(rect|path)[^>]*fill="#000000"/.test(fc), false, 'forecast ' + mode + ': the outline is a stroke, never a black fill');
    assert.equal(/<(rect|path)[^>]*fill="#000000"/.test(rd), false, 'radar ' + mode + ': the outline is a stroke, never a black fill');
    // Colour-dark opts out of the silhouette on the watch, so it stays unoutlined here.
    const fcDark = FC.forecastPreview(Object.assign({}, fcBase, { rainBarColor: mode, theme: 'dark' }), env);
    const rdDark = RD.radarPreview(Object.assign({}, rdBase, { radarColor: mode, theme: 'dark' }), env);
    const anyEdge = /<path d="M[^"]+" fill="none" stroke="[^"]+" stroke-width="1"><\/path>/g;
    assert.equal(countMatches(fcDark, anyEdge), 0, 'forecast ' + mode + ' dark: no outline');
    assert.equal(countMatches(rdDark, anyEdge), 0, 'radar ' + mode + ' dark: no outline');
  });
});

test('radarPreview (metno): point provider renders like rainbow — no nearby bars or legend', () => {
  const metno = RD.radarPreview({ radarProvider: 'metno', radarColor: 'multicolor', rainCountdownHorizon: '0' }, { color: true });
  const rainbow = RD.radarPreview({ radarProvider: 'rainbow', radarColor: 'multicolor', rainCountdownHorizon: '0' }, { color: true });
  assert.equal(metno, rainbow, 'metno and rainbow share the point-provider preview');
  assert.equal(metno.indexOf('>Nearby (2 km)<'), -1, 'metno drops the nearby legend');
});

test('statusSlotDefault resolver: env-aware slot default sourced from the catalog', () => {
  const fn = global.PConf.defaultsResolvers.get('statusSlotDefault');
  assert.equal(typeof fn, 'function', 'resolver registered');
  assert.equal(fn({ hr: true }, { slotKey: 'statusHealthRight' }), 'hr');
  assert.equal(fn({ hr: false }, { slotKey: 'statusHealthRight' }), 'sleep');
  assert.equal(fn({}, { slotKey: 'statusForecastRight' }), 'sun');
  // The top strip carries the other flavor: three readings on emery, air quality in its
  // corner; on the narrower displays air quality, the date and the battery corner.
  assert.equal(fn({ platform: 'emery' }, { slotKey: 'statusTopLeft' }), 'week');
  assert.equal(fn({ platform: 'emery' }, { slotKey: 'statusTopRight' }), 'aqi');
  assert.equal(fn({ platform: 'basalt' }, { slotKey: 'statusTopLeft' }), 'aqi');
  assert.equal(fn({ platform: 'basalt' }, { slotKey: 'statusTopRight' }), 'battery');
});

test('todayDate default resolver returns today in local YYYY-MM-DD form', () => {
  const fn = global.PConf.defaultsResolvers.get('todayDate');
  assert.equal(typeof fn, 'function');
  assert.match(fn(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(fn(), global.PConf.engine.formatDateValue(new Date()));
});

test('tomorrowioBudget block: empty without a tomorrow.io selection; states limits, usage and verdict', () => {
  const block = global.PConf.blocks.get('tomorrowioBudget');
  assert.equal(block(budgetState({ provider: 'dwd', radarProvider: 'disabled' }), {}), '');

  const ok = block(budgetState(), {});           // 17 active h * 12 * 2 = 408
  assert.match(ok, /500 calls\/day/);
  assert.match(ok, /25\/hour/);
  assert.match(ok, /408/);
  assert.match(ok, /✓/);

  // Fit off: the stored 5 min stands, and the block warns.
  const over = block(budgetState({ sleepNightEnabled: false, tomorrowioFitBudget: false }), {});  // 576
  assert.match(over, /576/);
  assert.match(over, /✗/);
});

test('tomorrowioBudget block reads the interval Save stores: Fit on replaces 5 min with 15', () => {
  const block = global.PConf.blocks.get('tomorrowioBudget');
  // Fit on, no pause: 5 min (576/day) drops out of the list, and Save stores 15.
  const fitted = block(budgetState({ sleepNightEnabled: false }), {});   // 96 * 2 = 192
  assert.ok(fitted.indexOf('every 15 min, no night pause, incl. radar → <b>~192 calls/day ✓</b>') !== -1, fitted);
  assert.doesNotMatch(fitted, /✗ over budget/);
});

test('tomorrowioBudget block never claims radar is off when radar runs on another provider', () => {
  const block = global.PConf.blocks.get('tomorrowioBudget');
  // Weather on tomorrow.io, radar on the default Rainbow provider (radar IS on,
  // just not billed to tomorrow.io): the summary must not say "radar off".
  const weatherOnly = block(budgetState({ radarProvider: 'rainbow' }), {});
  assert.doesNotMatch(weatherOnly, /radar off/i);
  assert.doesNotMatch(weatherOnly, /radar\b.*\bon\b/i, 'no blanket "radar on" claim either');
  // When tomorrow.io radar actually adds calls, say so explicitly.
  const withRadar = block(budgetState({ radarProvider: 'tomorrowio' }), {});
  assert.match(withRadar, /incl\. radar/);
});

test('tomorrowioBudget block does not nest a bordered .static row inside the .blockrow', () => {
  const block = global.PConf.blocks.get('tomorrowioBudget');
  // .static carries its own border-bottom + padding; nesting it inside the
  // engine's .blockrow wrapper paints a stray divider line. The block must
  // return bare content and let .blockrow be the sole container.
  assert.doesNotMatch(block(budgetState(), {}), /class="static"/);
});

test('tomorrowioBudget block derives the unlock rule and the hourly heads-up', () => {
  const block = global.PConf.blocks.get('tomorrowioBudget');
  // 5 min is locked at a 2 h pause -> rule names 5 minutes and >= 4 h
  const html = block(budgetState({ sleepEndHour: '2', fetchIntervalMin: '10' }), {});
  assert.match(html, /5-minute/);
  assert.match(html, /at least 4 h/);
  // at 5 min + radar (24 of 25 calls/hour) the same-hour save note appears
  const busy = block(budgetState(), {});
  assert.match(busy, /can delay one update/);
  // at 10 min (12 calls/hour) the same-hour save note must not appear
  const quiet = block(budgetState({ fetchIntervalMin: '10' }), {});
  assert.doesNotMatch(quiet, /can delay one update/);
});

test('fetchIntervalBudget resolver: filters when guard on, passes through when off or not tomorrow.io', () => {
  const resolver = global.PConf.optionsResolvers.get('fetchIntervalBudget');
  assert.deepEqual(resolver(budgetState({ sleepNightEnabled: false }), {}, {}).map((o) => o[1]),
    ['10', '15', '30', '60']);
  assert.deepEqual(resolver(budgetState({ sleepNightEnabled: false, tomorrowioFitBudget: false }), {}, {}).map((o) => o[1]),
    ['5', '10', '15', '30', '60']);
  assert.deepEqual(resolver(budgetState({ provider: 'dwd', radarProvider: 'disabled', sleepNightEnabled: false }), {}, {}).map((o) => o[1]),
    ['5', '10', '15', '30', '60']);
});

// "Rainbow (own key)" (radarProvider 'rainbowkey'): radar on the user's key, weather
// elsewhere, no night pause.
function rainbowState(over) {
  return Object.assign({
    provider: 'openmeteo', radarProvider: 'rainbowkey', radarMode: 'graph', fetchIntervalMin: '15',
    sleepNightEnabled: false, sleepStartHour: '22', sleepEndHour: '7',
    tomorrowioFitBudget: true, rainbowFitBudget: true
  }, over || {});
}

test('rainbowBudget block: empty unless Rainbow on the user\'s own key drives a running radar', () => {
  const block = global.PConf.blocks.get('rainbowBudget');
  assert.equal(typeof block, 'function', 'the block is registered');
  assert.equal(block(rainbowState({ radarProvider: 'rainbow' }), {}), '', 'shared Rainbow bills nothing to the user');
  assert.equal(block(rainbowState({ radarProvider: 'dwd' }), {}), '', 'another radar source');
  assert.equal(block(rainbowState({ radarEnabled: false }), {}), '', 'radar off: no Rainbow call is made');
  // The read-out counts what Save will store, not a stored mode that lags: the rain alert on
  // the Watch bar (its default tick) fetches the radar, whatever radarMode says until Save.
  assert.notEqual(block(rainbowState({ radarMode: 'off' }), {}), '', 'the rain alert still needs the radar');
  assert.equal(B.rainbowBudgetBlock, block, 'the exported renderer is the registered one');
});

test('rainbowBudget block states the monthly plan, the projected month and the verdict', () => {
  const block = global.PConf.blocks.get('rainbowBudget');
  const ok = block(rainbowState(), {});          // 24 h * 4 * 31 = 2976
  assert.ok(ok.indexOf('Free plan: 10,000 calls/month') !== -1, ok);
  assert.ok(ok.indexOf('~2,976 calls/month ✓') !== -1, ok);
  assert.ok(ok.indexOf('no night pause') !== -1, ok);
  // Every step of the ladder fits the month, so no line asks for a night pause.
  assert.equal(ok,
    '<b>Free plan: 10,000 calls/month.</b> Your settings: every 15 min, no night pause → '
    + '<b>~2,976 calls/month ✓</b>.');
  // The worked copy example: every 15 min with the default 9 h pause.
  const pausedHtml = block(rainbowState({ sleepNightEnabled: true }), {});
  assert.ok(pausedHtml.indexOf('every 15 min, night pause 9 h → <b>~1,860 calls/month ✓</b>.') !== -1, pausedHtml);

  // Fit off: the stored interval stands, and the block warns when the month goes over. No
  // step of the ladder does any more, so an interval off it (4 min) stands in.
  const over = block(rainbowState({ fetchIntervalMin: '4', rainbowFitBudget: false }), {});   // 11160
  assert.ok(over.indexOf('every 4 min, no night pause → '
    + '<b style="color:var(--link)">~11,160 calls/month ✗ over budget</b>') !== -1, over);
});

test('rainbowBudget block writes its numbers with thousands commas, like the hints around it', () => {
  const block = global.PConf.blocks.get('rainbowBudget');
  const hourly = block(rainbowState({ fetchIntervalMin: '60' }), {});   // 24 * 31 = 744
  assert.ok(hourly.indexOf('<b>Free plan: 10,000 calls/month.</b>') !== -1, hourly);
  assert.ok(hourly.indexOf('<b>~744 calls/month ✓</b>') !== -1, 'no comma below a thousand: ' + hourly);
  assert.doesNotMatch(hourly, /10000/);
});

test('rainbowBudget block reads the interval Save stores: with Fit on, 5 min stays and fits', () => {
  const block = global.PConf.blocks.get('rainbowBudget');
  // The stored 5 min fits the month (8928 of 10,000), so Save keeps it and the read-out
  // shows it, with no night pause asked for.
  const five = block(rainbowState({ fetchIntervalMin: '5' }), {});
  assert.ok(five.indexOf('every 5 min, no night pause → <b>~8,928 calls/month ✓</b>') !== -1, five);
  assert.doesNotMatch(five, /✗ over budget/);
  assert.doesNotMatch(five, /need a night pause/);
  // Both guards on (weather on tomorrow.io too): each fits 5 min, so 5 min stays.
  const both = block(rainbowState({ provider: 'tomorrowio', fetchIntervalMin: '5' }), {});
  assert.ok(both.indexOf('every 5 min') !== -1, both);
  // Another fitting stored interval is shown as stored.
  const ten = block(rainbowState({ fetchIntervalMin: '10' }), {});   // 4464
  assert.ok(ten.indexOf('every 10 min, no night pause → <b>~4,464 calls/month ✓</b>') !== -1, ten);
});

test('rainbowBudget block: no unlock line once the pause already unlocks every step', () => {
  const block = global.PConf.blocks.get('rainbowBudget');
  const html = block(rainbowState({ fetchIntervalMin: '5', sleepNightEnabled: true, sleepStartHour: '20' }), {});
  assert.ok(html.indexOf('~4,836 calls/month ✓') !== -1, html);
  assert.doesNotMatch(html, /need a night pause/);
});

test('rainbowBudget block: bare content, no radar qualifier and no hourly heads-up', () => {
  const block = global.PConf.blocks.get('rainbowBudget');
  [rainbowState(), rainbowState({ fetchIntervalMin: '5' })].forEach((s) => {
    const html = block(s, {});
    assert.doesNotMatch(html, /class="static"/, 'no nested .static row inside the .blockrow');
    assert.doesNotMatch(html, /\/hour/, 'Rainbow has no hourly limit');
    assert.doesNotMatch(html, /can delay one update/, 'no same-hour heads-up');
    assert.doesNotMatch(html, /with radar|incl\. radar/, 'every Rainbow call is a radar call');
  });
});

test('fetchIntervalBudget resolver: the intersection of every active guard', () => {
  const resolver = global.PConf.optionsResolvers.get('fetchIntervalBudget');
  const run = (s) => resolver(s, {}, {}).map((o) => o[1]);
  const full = ['5', '10', '15', '30', '60'];
  // Own-key Rainbow guard on: 10,000 calls a month fit every step.
  assert.deepEqual(run(rainbowState()), full);
  // "Rainbow (limited)": the shared radar bills nothing, so the full ladder.
  assert.deepEqual(run(rainbowState({ radarProvider: 'rainbow' })), full);
  // ...off: the full ladder.
  assert.deepEqual(run(rainbowState({ rainbowFitBudget: false })), full);
  // Both guards in play (tomorrow.io weather + Rainbow key radar): each fits every step.
  assert.deepEqual(run(rainbowState({ provider: 'tomorrowio' })), full);
  // Weather and radar on tomorrow.io: its guard drops 5 min.
  assert.deepEqual(run(rainbowState({ provider: 'tomorrowio', radarProvider: 'tomorrowio' })),
    ['10', '15', '30', '60']);
  // No state: the full ladder.
  assert.deepEqual(run(undefined), full);
});

test('recommend resolvers: country-matched weather + radar providers (DE→dwd, Nordics→metno, else→openmeteo/rainbow)', () => {
  const wx = global.PConf.recommendResolvers.get('recommendedWeatherProvider');
  const rad = global.PConf.recommendResolvers.get('recommendedRadarProvider');
  assert.equal(typeof wx, 'function', 'weather recommend resolver registered');
  assert.equal(typeof rad, 'function', 'radar recommend resolver registered');
  assert.equal(wx({ holidayCountry: 'DE' }), 'dwd');
  assert.equal(rad({ holidayCountry: 'DE' }), 'dwd');
  assert.equal(wx({ holidayCountry: 'NO' }), 'metno');
  assert.equal(rad({ holidayCountry: 'SE' }), 'metno');
  assert.equal(wx({ holidayCountry: 'US' }), 'openmeteo');
  assert.equal(rad({ holidayCountry: 'US' }), 'rainbow');
  // Robust to a missing/none country selection (won't throw).
  assert.equal(wx({}), 'openmeteo');
});

test('preview bands match forecast-series (no drift)', () => {
  const { PRESSURE_SCALE_CURVE_HPA } = require('../../../src/pkjs/weather/domain/forecast-series');
  assert.deepEqual(FC.pressureCurves, PRESSURE_SCALE_CURVE_HPA);
});

// The sample scenario's slot 4 is 984 hPa, below the 'low' band's 990 floor (a real
// reading, e.g. a deep low) — every other metric's zero floor means "no data" and is
// rightly skipped as a dot, but pressure's band floor is not a genuine zero, so this
// slot must still draw a dot pinned to the baseline rather than vanishing like a
// missing hour would.
// The floor-clamp-not-skip change above is pressure-only (its METRIC entry is the only
// one with a non-zero `min`): a genuine zero-based metric must still skip its dot at 0,
// same as before. UV's sample scenario has 5 zero hours (indices 5-9 of 0-based slots).
test('non-pressure dots still skip a genuine zero (no floor-clamp regression)', () => {
  const svg = FC.forecastPreview(
    { dayNightShading: false, barSource: 'off', secondaryLine: 'precip_prob',
      secondaryLineFill: false, thirdLine: 'uv' },
    { color: true });
  const dots = (svg.match(/width="9"[^>]*fill="#FF00FF"/g) || []).length;
  assert.equal(dots, 6, '11 hour columns minus 5 genuine-zero hours (indices 5-9)');
});

test('pressure dots: a below-floor reading still draws (real data, not skipped like a zero)', () => {
  const svg = FC.forecastPreview(
    { dayNightShading: false, barSource: 'off', secondaryLine: 'precip_prob',
      secondaryLineFill: false, thirdLine: 'pressure', pressureScale: 'low' },
    { color: true });
  // Scope to width="9" (the dot's bar-aligned width, bw) so the count isn't polluted by
  // the legend's width="3.2" color swatch, which also uses the pressure hue.
  const dots = (svg.match(/width="9"[^>]*fill="#FF5500"/g) || []).length;
  assert.equal(dots, 11, 'all 11 hour-column dots render, including the below-floor one');
});

test('pressure main metric renders a line inside the plot, not pinned to the top', () => {
  const svg = FC.forecastPreview(
    { dayNightShading: false, barSource: 'off', secondaryLine: 'pressure',
      secondaryLineFill: false, thirdLine: 'off', pressureScale: 'mid' },
    { color: true });
  assert.ok(svg.includes('#FF5500'), 'pressure line uses the orange stroke');
  assert.ok(svg.includes('Pressure'), 'legend labels the series');
  // The self-centring 20 hPa mid window (sample centre 1000 -> band 990..1010) clamps
  // the stormy sample's extremes at both edges, but the readings in between must land
  // strictly inside the plot: read EVERY coordinate pair of the pressure path (the old
  // M/L-only extraction saw just the path start, which legitimately clamps now).
  const path = [...svg.matchAll(/<path d="([^"]+)"[^>]*stroke="#FF5500"/g)].map((m) => m[1]).join(' ');
  const ys = [...path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[2]));
  assert.ok(ys.length > 0, 'pressure path has vertices');
  assert.ok(ys.some((y) => y > 10 && y < 99), 'at least one vertex sits inside the plot');
});

test('each pressure curve places the same reading at its own pinned height', () => {
  const yFor = (pressureScale) => {
    const svg = FC.forecastPreview(
      { dayNightShading: false, barSource: 'off', secondaryLine: 'pressure',
        secondaryLineFill: false, thirdLine: 'off', pressureScale },
      { color: true });
    return Number([...svg.matchAll(/M(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/g)][0][2]);
  };
  // Exact y, not just an ordering check, so a wrong formula can't slip through. First
  // sample point is 1016 hPa: inside every curve's span, so nothing clamps — each
  // curve just places it differently. low: past its 1010..1020 core start -> 570pm.
  // mid: 11 hPa into the 1005..1025 core at 35pm/hPa -> 535pm. high: 21 hPa into the
  // 995..1035 core at 17.5pm/hPa -> 567.5 -> 568pm. y = 94 - pm/1000 * 87; PT=4,
  // PB=94. (The narrowest curve reads highest for a core-upper value; the wide
  // curve's y for THIS value happens to land between them — curve geometry, not a bug.)
  // Pinned as the same float expressions the preview computes, so the assert is
  // exact, to the path's hundredth (line-path.js near), without hand-copied rounded literals.
  assert.ok(pathNear(yFor('low'), 94 - (570 / 1000) * 87), 'low: ' + yFor('low'));
  assert.ok(pathNear(yFor('mid'), 94 - (535 / 1000) * 87), 'mid: ' + yFor('mid'));
  assert.ok(pathNear(yFor('high'), 94 - (568 / 1000) * 87), 'high: ' + yFor('high'));
});

// --- the Graph-colors sheet reset (blocks.js resetGraphColors) ---------------
// The key list arrives from the SCHEMA through the button's data-action-arg, so
// blocks.js holds no copy of it and cannot drift; the test hands it the same comma
// list schema.js builds (its order is pinned in test/page/settings/config-schema.test.js).
const GRAPH_COLOR_KEYS = ['graphMainColor', 'graphFillColor', 'graphSecondColor',
  'nightHatchColor', 'nightDayLineColor', 'nightFillColor']
  .reduce((acc, stem) => acc.concat([stem + 'Dark', stem + 'Light']), []);
// The engine's stored-shape resolver: '' is every picker's schema default (Auto).
const graphDefaultOf = (key) => (GRAPH_COLOR_KEYS.indexOf(key) >= 0 ? '' : 'NOT-A-GRAPH-KEY');

test('resetGraphColors returns every listed key to Auto and touches nothing else', () => {
  const S = { secondaryLine: 'wind', colorTime: 0xFFFFFF };
  GRAPH_COLOR_KEYS.forEach((key) => { S[key] = '#FF00FF'; });
  assert.equal(global.PConf.actions.resetGraphColors(GRAPH_COLOR_KEYS.join(','), S, { color: true }, graphDefaultOf),
    true, 'returns true so the engine re-renders the sheet');
  GRAPH_COLOR_KEYS.forEach((key) => assert.equal(S[key], '', key + ' is back on Auto'));
  assert.equal(S.secondaryLine, 'wind', 'a neighbouring setting is untouched');
  assert.equal(S.colorTime, 0xFFFFFF, 'another color picker is untouched');
});

test('resetGraphColors lands each key on its SCHEMA default, never a mirrored literal', () => {
  const S = { graphMainColorDark: '#FF0000' };
  global.PConf.actions.resetGraphColors('graphMainColorDark', S, {}, () => '#123456');
  assert.equal(S.graphMainColorDark, '#123456', 'the value came from the resolver');
});

test('resetGraphColors is a no-op without a key list, a state or a resolver', () => {
  const S = { graphMainColorDark: '#FF0000' };
  assert.equal(global.PConf.actions.resetGraphColors('', S, {}, graphDefaultOf), false, 'no key list');
  assert.equal(global.PConf.actions.resetGraphColors('graphMainColorDark', null, {}, graphDefaultOf), false, 'no state');
  assert.equal(global.PConf.actions.resetGraphColors('graphMainColorDark', S, {}, null), false, 'no resolver');
  assert.equal(S.graphMainColorDark, '#FF0000', 'nothing was written');
});

// The Graph colors dialog's link: every graph colour there is, and the temperature's switch.
test('resetAllGraphColors puts every graph colour and Color by temperature back on its default', () => {
  const S = { secondaryLine: 'wind', colorTime: 0xFFFFFF, colorByTemp: false };
  GC_KEYS.forEach((key) => { S[key] = '#00FF55'; });
  const defaultOf = (key) => (key === 'colorByTemp' ? true : 'default of ' + key);
  assert.equal(global.PConf.actions.resetAllGraphColors('', S, { color: true }, defaultOf), true);
  GC_KEYS.forEach((key) => assert.equal(S[key], 'default of ' + key));
  assert.equal(S.colorByTemp, true, 'the switch goes back on');
  assert.deepEqual([S.secondaryLine, S.colorTime], ['wind', 0xFFFFFF], 'nothing else');
});

// The stripe line style, mirrored against chart.c's chart_render_stripe. The
// tints are the ones test/c/chart_stripe_test.c pins for black -> PictonBlue,
// so the preview and the watch cannot shade a cell differently. A cell is its
// full-pitch tint rect plus 2-unit full-colour line rects (one watch column each).
// Split on width: a tint cell spans the whole pitch (~16 units), a line rect at
// most 2 (a line clipped at the cell's right edge is narrower still).
const stripeRects = (svg) => (svg.match(/<rect [^>]*width="[0-9.]+" height="5" fill="#[0-9A-F]{6}"/g) || []);
const rectWidth = (r) => Number(/width="([0-9.]+)"/.exec(r)[1]);
const stripeCells = (svg) => stripeRects(svg).filter((r) => rectWidth(r) > 3);
const stripeLines = (svg) => stripeRects(svg).filter((r) => rectWidth(r) <= 2);
test('forecastPreview: a stripe draws hourly cells shaded like the watch, and no line or fill', () => {
  const state = { theme: 'dark', dayNightShading: false, barSource: 'off', secondaryLine: 'precip_prob',
    secondaryLineStyle: 'stripeBottom', secondaryLineFill: true, thirdLine: 'off', windScale: 'mid' };
  const svg = FC.forecastPreview(state, { color: true, platform: 'basalt', lineStyles: true });
  const cells = stripeCells(svg);
  assert.ok(cells.length >= 10, 'one cell per hour column');
  // Tints: level 1 -> none (the background), level 2 -> blend 1, level 3 -> blend 2,
  // level 4 -> the solid line colour.
  ['#000000', '#005555', '#00AAAA', '#00FFFF'].forEach((c) => {
    assert.ok(cells.some((r) => r.indexOf(c) >= 0), c + ' (a chart_stripe_blend tint) is used');
  });
  // The full-colour vertical lines over the tints (levels 1-3).
  const lines = stripeLines(svg);
  assert.ok(lines.length > 0 && lines.every((r) => r.indexOf('#00FFFF') >= 0),
    'the pattern lines are drawn in the full line colour');
  // Bottom stripes live BELOW the zero line: the plot's baseline lifts from the
  // axis row (94) by the band (1 stripe: 5 + 1 free row = 6) to 88, and every
  // cell hangs flush under it — nothing in the plot can paint over them.
  cells.forEach((r) => assert.match(r, /y="88.35"/));
  assert.ok(svg.indexOf('y1="88" x2="197" y2="88"') >= 0, 'the zero line moved up to 88');
  assert.ok(/<line x1="20" y1="94" x2="20" y2="98"/.test(svg), 'the hour ticks still hang from 94');
  assert.equal(svg.indexOf('fill-opacity="0.25"'), -1, 'a stripe main line never fills');
  assert.equal(svg.indexOf('stroke="#00FFFF"'), -1, 'and draws no stroke');
});

test('forecastPreview: stripes stack per edge, top and bottom, and B&W dithers them', () => {
  const state = { theme: 'dark', dayNightShading: false, barSource: 'off', secondaryLine: 'precip_prob',
    secondaryLineStyle: 'stripeTop', thirdLine: 'cloud', thirdLineStyle: 'stripeTop', windScale: 'mid' };
  const svg = FC.forecastPreview(state, { color: true, platform: 'basalt', lineStyles: true });
  assert.ok(/<rect [^>]*y="4" [^>]*height="5"/.test(svg), 'first top stripe on the plot top (PT 4)');
  assert.ok(/<rect [^>]*y="10" [^>]*height="5"/.test(svg), 'second top stripe stacked below it');
  const bw = FC.forecastPreview(state, { color: false, platform: 'diorite', lineStyles: true });
  assert.ok(bw.indexOf('fill="url(#sd') >= 0, 'B&W cells use the dither patterns');
  assert.ok(bw.indexOf('<pattern id="sd4"') >= 0, 'the four densities are defined');
  // A watch without WW_LINE_STYLE ignores the style: the frozen look draws, no stripes.
  const frozen = FC.forecastPreview(state, { color: true, platform: 'aplite', lineStyles: false });
  assert.equal(/height="5" fill="#/.test(frozen), false, 'aplite previews no stripes');
});

test('forecastPreview: a 0 % hour leaves its stripe cell transparent', () => {
  // The sample UV series is [8, 6, 4, 2, 1, 0, 0, 0, 0, 0, 1, 3]: of the 11 hour
  // columns, the five UV-0 hours draw nothing (chart_stripe_level(0) == 0 on the
  // watch, pinned by test/c/chart_stripe_test.c), so the background shows through.
  const state = { theme: 'dark', dayNightShading: false, barSource: 'off', secondaryLine: 'uv',
    secondaryLineStyle: 'stripeTop', thirdLine: 'off', windScale: 'mid' };
  const svg = FC.forecastPreview(state, { color: true, platform: 'basalt', lineStyles: true });
  assert.equal(stripeCells(svg).length, 6, 'only the six non-zero hours get a cell');
});

// The night shading runs on up through the top stripe band, as the watch's night hatch
// does (forecast_layer.c's extend_top): the hatch and the day line start at the
// graph top (PT 4), not under the band, and the stripe cells — drawn later and opaque —
// cover it where they draw, so it shows only in the empty hours and the gaps.
const nightRect = (svg) => {
  const m = /<rect x="([0-9.]+)" y="([0-9.]+)" width="([0-9.]+)" height="([0-9.]+)" fill="url\(#nh\)">/.exec(svg);
  return m && { x: +m[1], y: +m[2], w: +m[3], h: +m[4], at: m.index };
};
test('forecastPreview: the night shading runs up through the top stripe band, under its cells', () => {
  // UV [8, 6, 4, 2, 1, 0, 0, 0, 0, 0, 1, 3]: the night band (slot 9 on) holds an empty
  // hour (slot 9, UV 0) and a level-1 hour (slot 10, background plus sparse lines).
  const base = { theme: 'dark', dayNightShading: true, barSource: 'off', secondaryLine: 'uv',
    thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', windScale: 'mid' };
  const env = { color: true, platform: 'basalt', lineStyles: true };
  const striped = FC.forecastPreview(Object.assign({ secondaryLineStyle: 'stripeTop' }, base), env);
  const plain = FC.forecastPreview(Object.assign({ secondaryLineStyle: 'dots' }, base), env);
  const n = nightRect(striped);
  assert.equal(n.y, 4, 'the hatch starts at the graph top, over the band');
  assert.deepEqual(nightRect(plain), Object.assign({}, n, { at: nightRect(plain).at }),
    'the same shading a graph without top stripes draws');
  const dayLines = [...striped.matchAll(/<line x1="([0-9.]+)" y1="([0-9.]+)" x2="\1" y2="([0-9.]+)" stroke="#555555"/g)]
    .filter((b) => +b[1] > n.x && +b[1] < n.x + n.w);   // not the hatch pattern's own stroke
  assert.equal(dayLines.length, 1, 'the day line');
  assert.equal(+dayLines[0][2], 4, 'it reaches the graph top too');
  // Every cell is drawn after the shading and starts with an opaque rect over its whole
  // area; the empty hour inside the night band draws nothing, so the shading shows there.
  const cells = stripeCells(striped);
  assert.equal(cells.length, 6, 'the six non-zero hours');
  cells.forEach((c) => assert.ok(striped.indexOf(c) > n.at, 'a cell covers the shading'));
  const cellXs = cells.map((c) => +/x="([0-9.]+)"/.exec(c)[1]);
  const inNight = cellXs.filter((x) => x >= n.x - 1e-6 && x < n.x + n.w - 1e-6);
  assert.equal(inNight.length, 1, 'of the two night hours only the level-1 one draws a cell');
  assert.ok(cells.some((c) => c.indexOf('fill="#000000"') >= 0), 'a level-1 cell is the opaque background');
  // B&W: the dither's gaps would show the hatch, so each dithered cell sits on the
  // background first, as chart_stripe_fill_cell fills it before dithering.
  const bw = FC.forecastPreview(Object.assign({ secondaryLineStyle: 'stripeTop' }, base),
    { color: false, platform: 'diorite', lineStyles: true });
  const dithers = [...bw.matchAll(/<rect x="([0-9.]+)" y="([0-9.]+)" width="([0-9.]+)" height="(5)" fill="url\(#sd[1-4]\)"><\/rect>/g)];
  assert.equal(dithers.length, 6, 'the six non-zero hours, dithered (the legend ramp is 4 tall)');
  dithers.forEach((d) => {
    const under = '<rect x="' + d[1] + '" y="' + d[2] + '" width="' + d[3] + '" height="' + d[4] + '" fill="#000000"></rect>';
    assert.equal(bw.slice(d.index - under.length, d.index), under, 'the background under a dithered cell');
  });
  assert.ok(nightRect(bw).at < dithers[0].index && nightRect(bw).y === 4, 'B&W shading runs up under the cells too');
});

test('forecastPreview: a stored stripe on feels, dew or pressure previews as the line the watch draws', () => {
  // Stripes are for intensity metrics only (line-style.js metricAllowsStripe): the bake
  // resolves a stored one on these to the line's non-stripe style, and so does the
  // preview — it must never show a stripe the watch will not draw.
  const env = { color: true, platform: 'basalt', lineStyles: true };
  ['feels', 'dew', 'pressure'].forEach((m) => {
    const base = { theme: 'dark', dayNightShading: false, barSource: 'off', secondaryLine: 'precip_prob',
      secondaryLineFill: false, thirdLine: 'off', fourthLine: 'off', fifthLine: m, windScale: 'mid' };
    ['stripeTop', 'stripeBottom'].forEach((st) => {
      const striped = FC.forecastPreview(Object.assign({ fifthLineStyle: st }, base), env);
      assert.equal(stripeCells(striped).length, 0, m + ' ' + st + ': no stripe cells');
      const resolved = lineStyle.lineStyleValue({ fifthLine: m, fifthLineStyle: st }, 'fifthLineStyle');
      assert.ok(!lineStyle.isStripeValue(resolved), 'premise: ' + m + ' resolves to no stripe');
      assert.equal(striped, FC.forecastPreview(Object.assign({ fifthLineStyle: resolved }, base), env),
        m + ' ' + st + ': identical to the style the bake resolves');
    });
  });
});

// The temp curve's path (the only #FF0000 stroke in the colour preview), and the one thin
// LightGray path: the feels-like curve drawn as a line.
const tempCurvePath = (svg) => /<path d="([^"]+)" fill="none" stroke="#FF0000"/.exec(svg)[1];
const feelsCurvePath = (svg) => /<path d="([^"]+)" fill="none" stroke="#AAAAAA" stroke-width="1.6"/.exec(svg)[1];
test('forecastPreview: a feels line on any metric line fits the temperature and itself alike', () => {
  // The watch fits the temperature and every feels-like or dew point line it draws to the
  // margins (temp_axis_pad.h THE SCALE; owner, 2026-10-04: "always fit all lines"), so the
  // sample feels low, a degree under the air's, moves the temperature curve the same way on
  // whichever line draws it, and the feels-like curve is the same on every one.
  const base = { dayNightShading: false, barSource: 'off', windScale: 'mid', secondaryLine: 'precip_prob',
    secondaryLineFill: false, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off' };
  const env = { color: true, platform: 'basalt', lineStyles: true };
  const plain = tempCurvePath(FC.forecastPreview(base, env));
  const onThird = FC.forecastPreview(Object.assign({}, base, { thirdLine: 'feels', thirdLineStyle: 'line' }), env);
  // The curve's vertex rows (line-path.js lineVertices). Alone the air's 14..24 fills the
  // margin rows 19..82; with the feels-like line the joint 13..24 does, so the air's high stays
  // on 19 and its low, 14, sits a degree (63 / 11 units) over the floor row.
  const rowsOf = (path) => lineVertices(path).map((p) => p[1]);
  const plainRows = rowsOf(plain), thirdRows = rowsOf(tempCurvePath(onThird));
  assert.ok(pathNear(Math.min.apply(null, plainRows), 19) && pathNear(Math.max.apply(null, plainRows), 82),
    'premise: alone the air fills the margins');
  assert.ok(pathNear(Math.min.apply(null, thirdRows), 19) && pathNear(Math.max.apply(null, thirdRows), 82 - 63 / 11),
    'the second metric line: the feels low lifts the air\'s off the floor');
  [{ fourthLine: 'feels', fourthLineStyle: 'line' }, { fifthLine: 'feels', fifthLineStyle: 'line' }].forEach((over) => {
    const svg = FC.forecastPreview(Object.assign({}, base, over), env);
    assert.equal(tempCurvePath(svg), tempCurvePath(onThird), JSON.stringify(over));
    assert.equal(feelsCurvePath(svg), feelsCurvePath(onThird), JSON.stringify(over));
  });
  // A watch without WW_LINE_STYLE draws neither of those lines, so neither widens its range:
  // its temperature keeps its own scale.
  const frozenEnv = { color: true, platform: 'aplite', lineStyles: false };
  assert.equal(tempCurvePath(FC.forecastPreview(Object.assign({}, base, { fourthLine: 'feels', fifthLine: 'dew' }), frozenEnv)),
    tempCurvePath(FC.forecastPreview(base, frozenEnv)), 'aplite preview: the temperature\'s own scale');
});

// Top stripes get their own band above the plot (forecast_layer.c's top_band): every
// curve is drawn below it, and the temperature curve keeps its top inset under the band,
// as over the bottom edge (owner, 2026-10-02: "too cramped otherwise").
test('forecastPreview: a top stripe puts the plot below its band, the temperature curve its inset under it', () => {
  const base = { dayNightShading: false, barSource: 'off', windScale: 'mid', secondaryLine: 'precip_prob',
    secondaryLineFill: false, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off' };
  const env = { color: true, platform: 'basalt', lineStyles: true };
  // The curve's vertices (line-path.js lineVertices).
  const topY = (svg) => Math.min.apply(null, lineVertices(tempCurvePath(svg)).map((p) => p[1]));
  const plain = topY(FC.forecastPreview(base, env));
  const striped = topY(FC.forecastPreview(Object.assign({}, base, { fifthLine: 'cloud', fifthLineStyle: 'stripeTop' }), env));
  const bandBottom = 4 + 5 + 2;   // PT + one stripe + the 2-unit gap
  assert.ok(Math.abs(plain - (4 + 3 + 12)) < 1e-9, 'premise: the inset below the plot top without a stripe');
  assert.ok(Math.abs(striped - (bandBottom + 12)) < 1e-9,
    'the temperature curve keeps its 12-unit inset below the stripe band (' + striped + ')');
});

// The radar's sky rows (Graphs › Rain radar -> Clouds, sun & lightning): the preview draws
// rain_radar_layer.c's band — the cloud and sun rows as stripe cells, the bolts
// over them — only when the toggle is on and the radar GRAPH is shown.
test('radarPreview: the sky rows show with the toggle in graph mode, never on aplite', () => {
  const base = { radarProvider: 'dwd', radarColor: 'multicolor', radarMode: 'graph', theme: 'dark' };
  const env = { color: true, platform: 'basalt' };
  const on = RD.radarPreview(Object.assign({ radarSky: true }, base), env);
  const off = RD.radarPreview(Object.assign({ radarSky: false }, base), env);
  // The cloud colour (BabyBlueEyes) and the sun colour (Yellow) as full-level cells.
  assert.ok(on.indexOf('fill="#AAAAFF"') >= 0, 'cloud row');
  assert.ok(on.indexOf('fill="#FFFF00"') >= 0, 'sun row and bolts');
  assert.equal(off.indexOf('fill="#AAAAFF"'), -1, 'no rows with the toggle off');
  assert.equal(RD.radarPreview(Object.assign({ radarSky: true }, base, { radarMode: 'countdown' }), env)
    .indexOf('fill="#AAAAFF"'), -1, 'only the graph draws the rows');
  assert.equal(RD.radarPreview(Object.assign({ radarSky: true }, base), { color: true, platform: 'aplite' })
    .indexOf('fill="#AAAAFF"'), -1, 'aplite has no radar sky');
  // B&W dithers both rows.
  const bw = RD.radarPreview(Object.assign({ radarSky: true }, base), { color: false, platform: 'diorite' });
  assert.ok(bw.indexOf('<pattern id="rsd4"') >= 0 && bw.indexOf('url(#rsd') >= 0);
});

// The stripe lines key off WATCH pixel columns (chart_stripe_line_on), so each
// preview hands preview-stripe.js its own grid: preview units per watch column and
// the preview x of column 0. The radar's 24 slots span x 11..196, one RADAR_DEF
// pitch each (6 px on the 144 px platforms, 8 on emery), column 0 at the plot's left.
const PS = require('../../../src/pkjs/page/forecast-graphs/preview-stripe.js');
const RADAR_PX0 = 11;
const RADAR_STEP = (196 - 11) / 24;
const near = (a, b) => Math.abs(a - b) < 1e-6;

[['basalt', 6], ['emery', 8]].forEach(([platform, pitch]) => {
  test(`radarPreview (${platform}): the sky rows sit on the watch's pixel grid`, () => {
    const u = RADAR_STEP / pitch;
    const svg = RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor', radarMode: 'graph',
      theme: 'dark', radarSky: true }, { color: true, platform });
    const rects = svgRects(svg);
    // (a) A cell spans its quarter hour (three radar slots) and is 4 watch px tall
    // (radar_sky_stripe_h on a roomy plot); the sun row sits 1 px under the cloud row.
    const cells = rects.filter((r) => near(r.w, 3 * RADAR_STEP));
    assert.ok(cells.length >= 10, 'the cloud and sun cells');
    cells.forEach((c) => assert.ok(near(c.h, 4 * u), `cell height ${c.h} is 4 watch px (${4 * u})`));
    const cloudY = Math.min(...cells.map((c) => c.y));
    const sunY = Math.max(...cells.map((c) => c.y));
    assert.ok(near(sunY - cloudY, 5 * u), 'cloud row, 1 px gap, sun row');
    // (b) The lines inside each cell, by level (the tint tells it: level 1 has none,
    // level 2 the first blend step): every 5th watch column at level 1, every 3rd at
    // level 2, counted from watch x 0 — the plot's left edge.
    const rows = [{ y: cloudY, color: '#AAAAFF', tints: { '#000000': 1, '#555555': 2 } },
      { y: sunY, color: '#FFFF00', tints: { '#000000': 1, '#555500': 2 } }];
    const seen = { 1: 0, 2: 0 };
    rows.forEach((row) => {
      cells.filter((c) => near(c.y, row.y) && row.tints[c.fill]).forEach((c) => {
        const level = row.tints[c.fill];
        const every = level === 1 ? 5 : 3;
        const cols = rects.filter((r) => near(r.y, row.y) && r.fill === row.color && r.w <= u + 1e-6
          && r.x >= c.x - 1e-6 && r.x < c.x + c.w - 1e-6).map((r) => (r.x - RADAR_PX0) / u);
        const first = Math.round((c.x - RADAR_PX0) / u);
        const expected = [];
        for (let px = first; px < first + 3 * pitch; px += 1) { if (px % every === 0) { expected.push(px); } }
        assert.equal(cols.length, expected.length, `level ${level}: one line per ${every}th column`);
        cols.forEach((col, i) => assert.ok(near(col, expected[i]), `line at watch column ${expected[i]}`));
        seen[level] += 1;
      });
    });
    assert.ok(seen[1] > 0 && seen[2] > 0, 'the sample has level-1 and level-2 cells');
  });
});

test('radarPreview: the bolts are drawn at watch scale where draw_radar_sky puts them', () => {
  // Light theme: the bolt (Orange) differs from the sun (ChromeYellow) there.
  [['basalt', 6], ['emery', 8]].forEach(([platform, pitch]) => {
    const u = RADAR_STEP / pitch;
    const rects = svgRects(RD.radarPreview({ radarProvider: 'dwd', radarColor: 'multicolor',
      radarMode: 'graph', theme: 'light', radarSky: true }, { color: true, platform }));
    const cloudY = Math.min(...rects.filter((r) => near(r.w, 3 * RADAR_STEP)).map((r) => r.y));
    const ink = rects.filter((r) => r.fill === '#FF5500' && near(r.w, u));
    assert.equal(ink.length, 2 * 17, 'two 17-pixel bolts, one watch px per glyph pixel');
    // The first (quarter hour 3): centred on its slot, (xa + xb) / 2 - 5 / 2 in C.
    const bx = Math.floor((9 * pitch + 12 * pitch) / 2) - 2;
    assert.ok(near(Math.min(...ink.map((r) => r.x)), RADAR_PX0 + bx * u), 'bolt x');
    // Vertically centred on the two 4 px rows: glyph rows 1..7 of the 10-row band.
    assert.ok(near(Math.min(...ink.map((r) => r.y)), cloudY + u), 'bolt top');
    assert.ok(near(Math.max(...ink.map((r) => r.y + r.h)), cloudY + 8 * u), 'bolt bottom');
    // The halo (theme background, 3 x 3 watch px per glyph pixel) stays in the band.
    const halo = rects.filter((r) => r.fill === '#FFFFFF' && r.w <= 3 * u + 1e-6 && r.y < cloudY + 10 * u);
    assert.ok(halo.length > 0, 'the halo is drawn');
    halo.forEach((r) => assert.ok(r.y >= cloudY - 1e-6 && r.y + r.h <= cloudY + 10 * u + 1e-6, 'halo in the band'));
  });
});

test('preview-stripe cell: 2 units per watch column from x 0 draws what the forecast always drew', () => {
  // The pre-grid cell (one watch pixel column = 2 preview units, hard-coded), kept
  // here as the reference: the forecast preview passes unit 2 / origin 0. Its B&W arm
  // has since gained the background under the dither, so a dithered cell covers the
  // night shading that runs up through the top stripe band, as on the watch.
  const legacyCell = (isColor, x, y, w, h, color, level, bgHex, prefix) => {
    if (level <= 0) { return ''; }
    if (!isColor) {
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bgHex}"></rect>`
        + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}${level})"></rect>`;
    }
    let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PS.blend(bgHex, color, [0, 0, 1, 2, 4][level])}"></rect>`;
    if (level >= 4) { return out; }
    for (let px = Math.ceil(x / 2); px * 2 < x + w; px += 1) {
      if (PS.lineOn(level, px)) {
        out += `<rect x="${px * 2}" y="${y}" width="${Math.min(2, x + w - px * 2)}" height="${h}" fill="${color}"></rect>`;
      }
    }
    return out;
  };
  // The forecast's hour cells (x 20 + i * 177 / 11) and its legend ramp (3 units wide).
  const pitch = 177 / 11;
  for (let level = 0; level <= 4; level += 1) {
    for (let i = 0; i < 11; i += 1) {
      [true, false].forEach((isColor) => {
        assert.equal(PS.cell(isColor, 20 + i * pitch, 88.35, pitch, 5, '#55AAFF', level, '#000000', 'sd', 2, 0),
          legacyCell(isColor, 20 + i * pitch, 88.35, pitch, 5, '#55AAFF', level, '#000000', 'sd'));
      });
      assert.equal(PS.cell(true, 40 + i * 3, 50, 3, 4, '#FF0000', level, '#FFFFFF', 'sd', 2, 0),
        legacyCell(true, 40 + i * 3, 50, 3, 4, '#FF0000', level, '#FFFFFF', 'sd'));
    }
  }
  // Spelled out once: a level-2 cell over watch columns 10..18 lines columns 12, 15 and
  // 18, the last clipped at the cell's right edge.
  assert.equal(PS.cell(true, 20, 4, 17, 5, '#55AAFF', 2, '#000000', 'sd', 2, 0),
    '<rect x="20" y="4" width="17" height="5" fill="#005555"></rect>'
    + '<rect x="24" y="4" width="2" height="5" fill="#55AAFF"></rect>'
    + '<rect x="30" y="4" width="2" height="5" fill="#55AAFF"></rect>'
    + '<rect x="36" y="4" width="1" height="5" fill="#55AAFF"></rect>');
});

// A forecast line's swatch: its nav row shows the metric's line colour, and the colours
// row in its dialog — which opens the same sheet as the metric's Graph colors row —
// previews exactly what that row does, one dot per picker.
test('lineSwatch: one dot (the line colour) on the nav row; the Graph colors row\'s whole preview in the dialog', () => {
  const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
  const env = platform.computeEnv({ platform: 'basalt' });
  const S = { secondaryLine: 'precip_prob', theme: 'dark', gcPrecipFillDark: '#00AAFF' };
  const graph = global.PConf.badgeResolvers.get('graphColorSwatch')(S, env, { scope: 'precip_prob' });
  const row = B.lineSwatch(S, env, { lineKey: 'secondaryLine' });
  assert.equal(row.dots.length, 1);
  assert.equal(row.dots[0].color, graph.dots[0].color, 'the nav row\'s dot is the sheet\'s line colour');
  assert.deepEqual(B.lineSwatch(S, env, { lineKey: 'secondaryLine', all: true }), graph,
    'the dialog\'s colours row and the Graph colors row preview one sheet the same way');
  assert.equal(B.lineSwatch(Object.assign({}, S, { theme: 'bw' }), env, { lineKey: 'secondaryLine', all: true }), null);
  assert.equal(B.lineSwatch({ secondaryLine: 'off' }, env, { lineKey: 'secondaryLine' }), null);
});

test('forecastPreview: a Fahrenheit watch reads its noon sample in °F, temperatures and their lines alike', () => {
  // The bug: the Graphs tab's sample printed 24°/14° whatever the unit. The temperature-axis
  // series convert as forecast-sample.js sample() converts the setup's: whole °F.
  const c = FC.forecastPreview({ temperatureUnits: 'c' }, { color: true });
  assert.ok(c.indexOf('>24°<') > -1 && c.indexOf('>14°<') > -1, 'Celsius: 24° and 14°');
  const f = FC.forecastPreview({ temperatureUnits: 'f' }, { color: true });
  assert.ok(f.indexOf('>75°<') > -1, '24 °C reads 75° (75.2)');
  assert.ok(f.indexOf('>57°<') > -1, '14 °C reads 57° (57.2)');
  assert.equal(f.indexOf('>24°<'), -1, 'no Celsius number left');
  // With a dew point line the scale still widens to the converted dew low, unlabelled.
  const dew = FC.forecastPreview({ temperatureUnits: 'f', secondaryLine: 'dew' }, { color: true });
  assert.ok(dew.indexOf('>57°<') > -1 && dew.indexOf('>54°<') === -1, 'the dew low (12 °C, 54°) is not labelled');
});

// The weather condition slot's list of every condition reads weather/condition.js itself, not a
// copy in the schema: a row per condition, the clear sky's night a row of its own.
test('the list of every condition has a row per condition, read from condition.js', () => {
  const C = require('../../../src/pkjs/weather/domain/condition.js');
  const html = PConf.hintResolvers.get('conditionList')({}, {});
  const conditions = Object.values(C.CONDITIONS);
  const nights = conditions.filter((c) => c.night).length;
  assert.equal(html.split('<tr style="border-top').length - 1, conditions.length + nights, 'a row each');
  conditions.forEach((c) => {
    assert.ok(html.includes('>' + c.day[0]), c.day[0] + ': its name');
    assert.ok(html.includes('>' + c.day[1] + '</td>'), c.day[0] + ': its short form');
  });
  assert.ok(html.includes('>Clear <span style="opacity:.7;">(night)</span>'), 'the clear night its own row');
});

// The Moon phase slot's list of every phase reads slot-text.js, the names the bake prints, and
// draws each phase's picture from the new moon on, as the north sees it.
test('the list of every phase has a row per phase, its picture, name and short name', () => {
  const slotText = require('../../../src/pkjs/status-bars/domain/slot-text.js');
  const ICONS = require('../../../src/pkjs/page/status-bars/status-slot-icons.js').ICONS;
  const html = PConf.hintResolvers.get('moonPhaseList')({}, {});
  const rows = html.split('<tr style="border-top').slice(1);
  assert.equal(rows.length, 8, 'a row each');
  assert.deepEqual(rows.map((r) => /<td style="[^"]*">([^<]+)<\/td>/.exec(r)[1]),
    ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter',
      'Waning crescent']);
  rows.forEach((r, phase) => {
    const names = slotText.MOON_PHASES[phase];
    assert.ok(r.includes('>' + names.full + '</td>'), names.full + ': its name');
    assert.ok(r.includes('letter-spacing:.02em;">' + names.short + '</td>'), names.full + ': its short name');
  });
  ['moonNew', 'moonWaxCres', 'moonFirstQtr', 'moonWaxGib', 'moonFull', 'moonWanGib', 'moonLastQtr', 'moonWanCres']
    .forEach((id, phase) => {
      const pictured = ICONS[id].replace('<svg ', '<svg width="24" height="24" aria-hidden="true" ');
      assert.ok(rows[phase].includes(pictured), id + ': the phase\'s picture, at 24 px');
    });
});
