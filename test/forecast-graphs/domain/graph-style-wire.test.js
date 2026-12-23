'use strict';
// test/forecast-graphs/domain/graph-style-wire.test.js — the graph styles on the wire (src/pkjs/weather/
// graph-style-wire.js): the records the Clay message carries for the shown styles, in
// lockstep with src/c/appendix/graph_style.h, and the settings the weather bake, the fetch
// and the render signature read while several styles are shown. The model is
// test/forecast-graphs/domain/graph-styles.test.js'.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// clay-payload.js and the bake reach modules that read localStorage: install the mock BEFORE
// the watch modules load (AGENTS.md).
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const wire = require('../../../src/pkjs/forecast-graphs/domain/graph-style-wire.js');
const graphWire = require('../../../src/pkjs/forecast-graphs/domain/graph-wire.js');
const forecastAxis = require('../../../src/pkjs/forecast-graphs/domain/forecast-axis.js');
const { buildClayPayload } = require('../../../src/pkjs/settings/domain/clay-payload.js');
const { applyForecastSeries } = require('../../../src/pkjs/weather/domain/forecast-series.js');
const { renderSignature } = require('../../../src/pkjs/settings/domain/render-signature.js');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
const stripeLevels = require('../../../src/pkjs/forecast-graphs/domain/stripe-levels.js');
const lineAlert = require('../../../src/pkjs/alerts/domain/line-alert.js');
// Nothing placed on the bars: the default On demand ticks place the UV alert, which would
// fetch UV whatever the lines draw.
const { NOTHING_PLACED } = require('../../helpers/on-demand.js');

const HEADER = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'c', 'appendix', 'graph_style.h'), 'utf8');
const EMERY = { platform: 'emery' };
const NOW = new Date('2026-06-26T00:00:00Z');

/**
 * A #define of graph_style.h.
 * @param {string} name The macro.
 * @returns {number}
 */
function cDefine(name) {
  const m = HEADER.match(new RegExp('#define\\s+' + name + '\\s+(0x[0-9a-fA-F]+|\\d+)'));
  assert.ok(m, name + ' missing from graph_style.h');
  return Number(m[1]);
}

// The grid byte (ADR 0013) and the palette after it: the phone's layout, which the layout test
// holds equal to graph_style.h's GS_GRID and GS_PALETTE.
const GS = {
  HOURS: cDefine('GS_HOURS'), FLAGS: cDefine('GS_FLAGS'), SCALE: cDefine('GS_SCALE'),
  MAP: cDefine('GS_MAP'), INSETS: cDefine('GS_INSETS'), LINE_STYLE: cDefine('GS_LINE_STYLE'),
  GRID: wire.AT_GRID, PALETTE: wire.AT_PALETTE, SPARE: cDefine('GS_TREND_SPARE'), MAX: 45
};
// The temperature's colours, at every record's end, and the grid byte's bit that says so.
const TEMPS = cDefine('GS_TEMP_COLOR_BYTES'), TEMPS_BIT = cDefine('GS_GRID_TEMP_COLORS');

/**
 * A record's parts after its fixed bytes.
 * @param {number[]} rec A record.
 * @returns {{grid: number, palette: number[], temps: number[]}} The grid byte without the bit every
 *   record sets, the rain bars' palette and the temperature's colours.
 */
function tailOf(rec) {
  assert.equal(rec[GS.GRID] & TEMPS_BIT, TEMPS_BIT, 'the record says that it ends on the colours');
  return { grid: rec[GS.GRID] - TEMPS_BIT, palette: rec.slice(GS.PALETTE, -TEMPS), temps: rec.slice(-TEMPS) };
}

/**
 * Custom-layout settings with one forecast screen per style named, and graph styles 2 and 3.
 * @param {string[]} views Each screen's viewStyle.
 * @param {?Object} two Style 2's values.
 * @param {?Object} [three] Style 3's values.
 * @param {Object} [over] More settings (the first style's flat keys).
 * @returns {Object}
 */
function styled(views, two, three, over) {
  const S = { layoutPreset: 'custom', radarMode: 'graph', healthMode: 'off', viewCount: String(views.length),
    secondaryLine: 'precip_prob', secondaryLineFill: true, thirdLine: 'uv', thirdLineStyle: 'dots',
    fourthLine: 'off', fifthLine: 'off', barSource: 'rain', rainBarColor: 'multicolor', theme: 'dark',
    forecastHours: '24', forecastAxisNumbers: 'axis', dayNightShading: true,
    graphStyles: JSON.stringify({ names: ['', 'Long', 'Short'], styles: [null, two || null, three || null] }) };
  views.forEach((v, i) => {
    S['viewTop' + i] = i === 0 ? 'cal' : 'none';
    S['viewBody' + i] = 'forecast';
    S['viewStyle' + i] = v;
  });
  return Object.assign(S, over || {});
}

const LONG = { forecastHours: '48', forecastAxisNumbers: 'graph', secondaryLine: 'precip_prob',
  thirdLine: 'cloud', thirdLineStyle: 'stripeTop', fourthLine: 'off', fifthLine: 'off',
  barSource: 'off', dayNightShading: false };

test('the record layout is graph_style.h\'s', () => {
  assert.deepEqual([GS.HOURS, GS.FLAGS, GS.SCALE, GS.MAP, GS.INSETS, GS.LINE_STYLE, GS.GRID, GS.PALETTE],
    [0, 1, 2, 3, 7, 12, 26, 27]);
  assert.equal(GS.LINE_STYLE + cDefine('GS_LINE_STYLE_BYTES'), GS.GRID, 'the grid byte after the line styling');
  assert.equal(cDefine('GS_GRID'), GS.GRID);
  assert.equal(cDefine('GS_PALETTE'), GS.PALETTE);
  assert.equal(cDefine('GS_MAP_BYTES'), 4);
  assert.equal(cDefine('GS_LINE_STYLE_BYTES'), graphWire.TEMP_COLORS_AT);
  assert.equal(cDefine('GS_LINE_STYLE_BYTES') + TEMPS, graphWire.buildLineStyleBytes({}, EMERY).length);
  assert.equal(cDefine('GS_INSETS') + graphWire.buildCurveInsetBytes({}).length, GS.LINE_STYLE);
  assert.equal(cDefine('GS_FLAG_NIGHT'), wire.FLAG_NIGHT);
  assert.equal(GS.PALETTE + cDefine('GS_STOP_BYTES') * cDefine('GS_MAX_STOPS') + TEMPS, GS.MAX);
  // Every bit the grid byte itself can have leaves the record's own alone.
  assert.equal((cDefine('GS_GRID_ON') | cDefine('GS_GRID_VALUES_MASK') | cDefine('GS_GRID_METRIC_MASK')
    | cDefine('GS_GRID_RESERVED')) & TEMPS_BIT, 0);
  assert.match(HEADER, /#define\s+GRAPH_STYLE_MIN_BYTES\s+GS_PALETTE\b/, 'a style without rain bars has no palette');
  // The axis bits fit the flags byte above the night bit, as the watch masks them.
  assert.equal(forecastAxis.BIT.NUMS_GRAPH & wire.FLAG_NIGHT, 0);
  assert.equal(forecastAxis.BIT.SCALE & ~cDefine('GS_FLAG_AXIS_MASK'), 0);
});

test('no records off emery; three empty tuples while only the first style shows', () => {
  const S = styled(['1', '2'], LONG);
  [{ platform: 'basalt' }, { platform: 'aplite' }, null].forEach((w) =>
    assert.deepEqual(wire.buildStyleTuples(S, w), {}, JSON.stringify(w)));
  const one = styled(['1', '1'], LONG);
  assert.deepEqual(wire.buildStyleTuples(one, EMERY),
    { CLAY_GRAPH_STYLE_1_UINT8: [], CLAY_GRAPH_STYLE_2_UINT8: [], CLAY_GRAPH_STYLE_3_UINT8: [] });
  assert.deepEqual(wire.buildStyleTuples({}, EMERY),
    { CLAY_GRAPH_STYLE_1_UINT8: [], CLAY_GRAPH_STYLE_2_UINT8: [], CLAY_GRAPH_STYLE_3_UINT8: [] },
    'a fresh install: the first style alone');
});

test('the first style\'s record is the look the flat tuples carry', () => {
  const S = styled(['1', '2'], LONG, null, { forecastAxisNumbers: 'graph' });
  const payload = buildClayPayload(S, EMERY, NOW);
  const rec = payload.CLAY_GRAPH_STYLE_1_UINT8;
  assert.equal(rec[GS.HOURS], 26, '24 h with no left axis: 26 hours');
  assert.equal(rec[GS.FLAGS], (payload.CLAY_DAY_NIGHT_SHADING ? wire.FLAG_NIGHT : 0)
    | (payload.CLAY_LARGE_GRAPH_FONT & 0xFE));
  assert.deepEqual(rec.slice(GS.MAP, GS.INSETS), [1, 2, 0, 0], 'its own rows');
  assert.deepEqual(rec.slice(GS.INSETS, GS.LINE_STYLE), payload.CLAY_CURVE_INSET_UINT8);
  assert.deepEqual(tailOf(rec), { grid: 0, palette: payload.BAR_PALETTE_UINT8,
    temps: payload.CLAY_LINE_STYLE_UINT8.slice(-TEMPS) }, 'no grid lines');
  assert.deepEqual(rec.slice(GS.LINE_STYLE, GS.GRID).concat(rec.slice(-TEMPS)), payload.CLAY_LINE_STYLE_UINT8);
  assert.equal(rec.length, GS.MAX, 'multicolor: five stops');
  assert.deepEqual(payload.CLAY_GRAPH_STYLE_3_UINT8, [], 'no screen shows style 3');
});

test('another style\'s record: its own hours, look and rows, no palette without rain bars', () => {
  const S = styled(['1', '2'], LONG);
  const rec = buildClayPayload(S, EMERY, NOW).CLAY_GRAPH_STYLE_2_UINT8;
  const S2 = Object.assign({}, S, LONG);
  assert.equal(rec[GS.HOURS], 68);
  assert.equal(rec[GS.FLAGS], forecastAxis.BIT.NUMS_GRAPH, 'no shading; the numbers on the graph');
  assert.equal(rec[GS.SCALE], 0);
  assert.deepEqual(rec.slice(GS.MAP, GS.INSETS), [1, 3, 0, 0], 'the rain chance shared, cloud on a free row');
  assert.deepEqual(rec.slice(GS.INSETS, GS.LINE_STYLE), graphWire.buildCurveInsetBytes(S2));
  assert.deepEqual(rec.slice(GS.LINE_STYLE, GS.GRID).concat(rec.slice(-TEMPS)), graphWire.buildLineStyleBytes(S2, EMERY));
  assert.deepEqual(tailOf(rec).palette, [], 'no rain bars: no palette');
});

test('grid lines: a single style with them on sends its record, the grid byte at [26], the bake its own', () => {
  const flat = styled(['1', '1'], LONG);
  const lone = Object.assign({}, flat, { gridLines: true, gridValues: 'auto', forecastAxisNumbers: 'graph' });
  const payload = buildClayPayload(lone, EMERY, NOW);
  const rec = payload.CLAY_GRAPH_STYLE_1_UINT8;
  assert.equal(tailOf(rec).grid, 0x03, 'on, Right (auto with High and low On graph), the temperature');
  assert.deepEqual(rec.slice(GS.MAP, GS.INSETS), [1, 2, 0, 0], 'its own rows, the flat bake\'s');
  assert.deepEqual(rec.slice(GS.LINE_STYLE, GS.GRID), payload.CLAY_LINE_STYLE_UINT8.slice(0, -TEMPS));
  assert.deepEqual(tailOf(rec).palette, payload.BAR_PALETTE_UINT8, 'the palette after the grid byte');
  assert.equal(rec.length, GS.MAX);
  assert.deepEqual([payload.CLAY_GRAPH_STYLE_2_UINT8, payload.CLAY_GRAPH_STYLE_3_UINT8], [[], []]);
  // The bake, the fetch and the signature are the first style's own, as without grid lines.
  assert.equal(wire.weatherSettings(lone, EMERY), lone, 'no union copy');
  assert.equal(renderSignature(lone, EMERY), renderSignature(Object.assign({}, lone, { gridLines: false }), EMERY),
    'grid lines re-fetch nothing');
  // Grid lines off again: no record.
  const off = buildClayPayload(Object.assign({}, lone, { gridLines: false }), EMERY, NOW);
  assert.deepEqual(wire.KEYS.map((k) => off[k]), [[], [], []]);
  // Off emery, nothing.
  [{ platform: 'basalt' }, null].forEach((w) => assert.deepEqual(wire.buildStyleTuples(lone, w), {}));
});

test('grid lines: each style its own grid byte, the values dormant while the lines are off', () => {
  const S = styled(['1', '2'], Object.assign({}, LONG, { gridLines: true, gridValues: 'both' }), null,
    { gridLines: false, gridValues: 'right' });
  const payload = buildClayPayload(S, EMERY, NOW);
  assert.equal(tailOf(payload.CLAY_GRAPH_STYLE_1_UINT8).grid, 0, 'the first style: no grid lines');
  assert.equal(tailOf(payload.CLAY_GRAPH_STYLE_2_UINT8).grid, 0x05, 'style 2: on, Both');
  assert.equal(payload.CLAY_GRAPH_STYLE_2_UINT8.length, GS.PALETTE + TEMPS, 'no rain bars: the colours after the grid byte');
  [['left', 0x01], ['right', 0x03], ['both', 0x05], ['off', 0x07]].forEach(([v, byte]) => {
    const T = styled(['1', '2'], Object.assign({}, LONG, { gridLines: true, gridValues: v }));
    assert.equal(tailOf(wire.buildStyleTuples(T, EMERY).CLAY_GRAPH_STYLE_2_UINT8).grid, byte, v);
  });
});

test('Bold values rides the flat line styling alone: no record carries it, a flip moves none', () => {
  assert.equal(cDefine('GS_LS_FLAGS'), graphWire.FLAGS_AT, 'where the watch reads a record\'s flag byte');
  const off = buildClayPayload(styled(['1', '2', '3'], LONG, { forecastHours: '12' }), EMERY, NOW);
  const on = buildClayPayload(styled(['1', '2', '3'], LONG, { forecastHours: '12' }, { statusBoldAll: true }),
    EMERY, NOW);
  assert.equal(on.CLAY_LINE_STYLE_UINT8[graphWire.FLAGS_AT] & graphWire.FLAG_BOLD_NUMBERS,
    graphWire.FLAG_BOLD_NUMBERS, 'the flat tuple: the high and low in bold, on every screen');
  wire.KEYS.forEach((key) => {
    assert.ok(on[key].length >= GS.PALETTE, key + ': a record');
    assert.equal(on[key][GS.LINE_STYLE + graphWire.FLAGS_AT] & graphWire.FLAG_BOLD_NUMBERS, 0, key);
    assert.deepEqual(on[key], off[key], key + ': as with Bold values off');
  });
});

test('the temperature\'s colours: each record ends on its own graph\'s, the flat tuple on the first graph\'s', () => {
  const BLUE = Object.assign({}, LONG, { gcTempColdDark: '#00AAFF' });
  const ONE = Object.assign({}, LONG, { colorByTemp: false });
  // The built-ins (graph-wire.test.js DARK_TEMPS), another color below freezing, and red throughout.
  const OWN = [0xFF, 0xF0, 0xF2], COLD = [0xCB, 0xF0, 0xF2], RED = [0xF0, 0xF0, 0xF0];
  /**
   * The colours of a message: the flat tuple's, then each graph's record's.
   * @param {?Object} two Graph 2's values.
   * @param {?Object} three Graph 3's.
   * @param {Object} [over] The first graph's flat keys.
   * @returns {Array.<number[]>}
   */
  const temps = (two, three, over) => {
    const payload = buildClayPayload(styled(['1', '2', '3'], two, three, over), EMERY, NOW);
    return [payload.CLAY_LINE_STYLE_UINT8.slice(-TEMPS)].concat(wire.KEYS.map((key) => tailOf(payload[key]).temps));
  };
  assert.deepEqual(temps(LONG, LONG), [OWN, OWN, OWN, OWN], 'nothing picked: the built-ins');
  assert.deepEqual(temps(BLUE, ONE), [OWN, OWN, COLD, RED], 'graphs 2 and 3 their own');
  // A graph without values of its own reads the first graph's (graph-styles.js settingsFor).
  assert.deepEqual(temps(LONG, Object.assign({ colorByTemp: true }, LONG), { colorByTemp: false }), [RED, RED, RED, OWN]);
});

test('the temperature\'s colours: a change sends that graph\'s record anew, or the flat tuple, and fetches nothing', () => {
  const TEMP = { colorByTemp: true, gcTempHotDark: '#FF00AA' };
  const on = styled(['1', '2'], Object.assign({}, LONG, TEMP), null, TEMP);
  const before = buildClayPayload(on, EMERY, NOW);
  /**
   * The tuples a change moves.
   * @param {Object} S The settings after it.
   * @returns {string[]}
   */
  const moved = (S) => {
    const after = buildClayPayload(S, EMERY, NOW);
    assert.deepEqual(Object.keys(after), Object.keys(before), 'no tuple joins or leaves');
    assert.equal(renderSignature(S, EMERY), renderSignature(on, EMERY), 'the bake reads none of it');
    return Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
  };
  [{ colorByTemp: false }, { gcTempHotDark: '#FF5500' }].forEach((pick) => {
    assert.deepEqual(moved(styled(['1', '2'], Object.assign({}, LONG, TEMP, pick), null, TEMP)),
      ['CLAY_GRAPH_STYLE_2_UINT8'], 'graph 2');
    assert.deepEqual(moved(Object.assign({}, on, pick)).sort(),
      ['CLAY_GRAPH_STYLE_1_UINT8', 'CLAY_LINE_STYLE_UINT8'], 'the first graph: its record and the flat tuple');
  });
});

test('graphs 4 to 6: each shown graph\'s record rides in its view words\' slot', () => {
  const S = styled(['1', '5', '6'], null, null, {
    graphStyles: JSON.stringify({ names: ['', '', '', '', '', ''],
      styles: [null, { forecastHours: '12' }, { forecastHours: '12' }, null, LONG, { forecastHours: '12' }] }) });
  const payload = buildClayPayload(S, EMERY, NOW);
  assert.deepEqual([payload.CLAY_VIEW_0, payload.CLAY_VIEW_1, payload.CLAY_VIEW_2]
    .map((w) => (Math.floor(w / 65536) >> 9) & 3), [0, 1, 2], 'graphs 1, 5 and 6 in slots 1 to 3');
  assert.equal(payload.CLAY_GRAPH_STYLE_1_UINT8[GS.HOURS], 24, 'the first graph: 24 h');
  assert.equal(payload.CLAY_GRAPH_STYLE_2_UINT8[GS.HOURS], 68, 'graph 5 (LONG): the long span');
  assert.equal(payload.CLAY_GRAPH_STYLE_3_UINT8[GS.HOURS], 14, 'graph 6: the 12 h option');
  assert.deepEqual(payload.CLAY_GRAPH_STYLE_2_UINT8.slice(GS.MAP, GS.INSETS), [1, 3, 0, 0],
    'graph 5\'s rows: the rain chance shared, cloud on a free row');
  // Graphs 2 and 3 exist but no screen shows them: graph 4 alone beside the first.
  const four = styled(['4', '1'], null, null, {
    graphStyles: JSON.stringify({ names: [], styles: [null, {}, {}, LONG] }) });
  const p4 = buildClayPayload(four, EMERY, NOW);
  assert.equal((Math.floor(p4.CLAY_VIEW_0 / 65536) >> 9) & 3, 1, 'graph 4 in the slot the first graph leaves');
  assert.equal(p4.CLAY_GRAPH_STYLE_2_UINT8[GS.HOURS], 68);
  assert.equal(p4.CLAY_GRAPH_STYLE_1_UINT8[GS.HOURS], 24, 'the first graph in its own');
  assert.deepEqual(p4.CLAY_GRAPH_STYLE_3_UINT8, [], 'a slot no shown graph takes is cleared');
});

test('the scale rows: every feels-like and dew point row, while the scale option is on', () => {
  const two = Object.assign({}, LONG, { fourthLine: 'feels' });
  const on = styled(['1', '2'], two, null, { forecastAxisScale: true, fifthLine: 'dew' });
  const recs = wire.buildStyleTuples(on, EMERY);
  // Rows: precip line 0, uv 1, cloud stripe 2 (style 2's second line, on the first free row),
  // dew 3 (the first style's fifth line), feels 4 (style 2's third line: the spare row).
  const both = (1 << 4) | (1 << 5);
  assert.equal(recs.CLAY_GRAPH_STYLE_1_UINT8[GS.SCALE], both, 'dew on row 3, feels on the spare');
  assert.equal(recs.CLAY_GRAPH_STYLE_2_UINT8[GS.SCALE], both, 'the same byte in every record');
  assert.deepEqual(recs.CLAY_GRAPH_STYLE_2_UINT8.slice(GS.MAP, GS.INSETS), [1, 3, GS.SPARE, 0]);
  const off = styled(['1', '2'], two, null, { fifthLine: 'dew' });
  assert.equal(wire.buildStyleTuples(off, EMERY).CLAY_GRAPH_STYLE_1_UINT8[GS.SCALE], 0);
});

// The watch places a temperature by the bytes TEMP_MIN and TEMP_MAX stand on (the grid lines, the
// rows its line changes colour at, the high and low of its hours): 0 and 250 where the graph's
// record names a row the phone baked the two over, or without a record where High and low names the
// scale; else the air's own lowest and highest byte (forecast_layer.c forecast_scale_baked). Read so,
// every hour must be the hour it was, on every graph the screens show.
test('every graph a screen shows tells the watch which bytes TEMP_MIN and TEMP_MAX stand on', () => {
  const AIR = [26, 30, 37, 44, 35, 29], FEELS = [8, 14, 30, 41, 30, 20];
  const PLACES = ['axis', 'graph', 'off'];
  let graphs = 0, hidden = 0;
  PLACES.forEach((first) => PLACES.forEach((second) => ['feels', 'wind'].forEach((one) =>
    [null, 'feels', 'wind'].forEach((other) => [false, true].forEach((scale) => [false, true].forEach((gridLines) => {
      const S = styled(other ? ['1', '2'] : ['1'], Object.assign({}, LONG, { forecastHours: '24',
        forecastAxisNumbers: second, thirdLine: other || 'off', thirdLineStyle: 'line' }), null,
      { forecastAxisNumbers: first, forecastAxisScale: scale, thirdLine: one, thirdLineStyle: 'line', gridLines });
      const sent = applyForecastSeries(Object.assign(JSON.parse(JSON.stringify(RAW)),
        { TEMP_RAW_TREND: AIR.slice(), FEELS_TREND: FEELS.slice() }), S, EMERY);
      const bytes = sent.TEMP_TREND_UINT8, range = sent.TEMP_MAX - sent.TEMP_MIN;
      const clay = buildClayPayload(S, EMERY, NOW);
      const records = wire.KEYS.map((key) => clay[key]).filter((rec) => rec.length);
      const baked = records.length ? records.map((rec) => rec[GS.SCALE] !== 0)
        : [Boolean(clay.CLAY_LARGE_GRAPH_FONT & forecastAxis.BIT.SCALE)];
      baked.forEach((ends, n) => {
        const lo = ends ? 0 : Math.min(...bytes), hi = ends ? 250 : Math.max(...bytes);
        AIR.forEach((t, i) => {
          const back = sent.TEMP_MIN + (bytes[i] - lo) * range / (hi - lo);
          assert.ok(Math.abs(back - t) < 0.5, [first, second, one, other, scale, gridLines].join(' ') + ', graph ' + n
            + ': ' + t + ' °F reads ' + back);
        });
        graphs += 1;
        if (ends && !(records.length ? records[n][GS.FLAGS] & forecastAxis.BIT.SCALE : true)) { hidden += 1; }
      });
    }))))));
  assert.equal(graphs, 9 * 2 * 4 * (1 + 2 + 2));
  assert.ok(hidden > 50, 'premise: ' + hidden + ' graphs whose own High and low does not name the scale');
});

test('the bake\'s settings: the union\'s rows, the bars while one style draws them, the longest length', () => {
  const S = styled(['1', '2'], LONG);
  assert.equal(wire.weatherSettings(styled(['1', '1'], LONG), EMERY).graphStyleSlots, undefined);
  assert.equal(wire.weatherSettings(S, { platform: 'basalt' }), S, 'basalt: the settings themselves');
  const W = wire.weatherSettings(S, EMERY);
  assert.deepEqual([W.secondaryLine, W.thirdLine, W.fourthLine, W.fifthLine], ['precip_prob', 'uv', 'cloud', 'off']);
  assert.deepEqual([W.secondaryLineStyle, W.thirdLineStyle, W.fourthLineStyle], ['line', 'line', 'stripeTop']);
  assert.deepEqual(W.graphStyleSlots[2], { metric: 'cloud', stripe: true, alert: false });
  assert.equal(W.barSource, 'rain', 'the first style draws them');
  assert.equal(W.forecastHours, '48');
  assert.equal(wire.hoursSent(S, EMERY), 68);
  assert.equal(wire.hoursSent(styled(['1', '2'], Object.assign({}, LONG, { forecastHours: '12' })), EMERY), 24,
    'the first style\'s 24 h is the longest');
  const noBars = wire.weatherSettings(styled(['2'], LONG), EMERY);
  assert.equal(noBars.barSource, 'off', 'style 2 alone: no rain bars');
  assert.equal(S.thirdLine, 'uv', 'the settings are not touched');
});

test('a days graph (ADR 0014): its record names its days, On axis packs as On graph, no hourly length', () => {
  const FIVE = Object.assign({}, LONG, { forecastHours: '120', forecastAxisNumbers: 'axis' });
  const S = styled(['1', '2'], FIVE);
  const payload = buildClayPayload(S, EMERY, NOW);
  const rec = payload.CLAY_GRAPH_STYLE_2_UINT8;
  assert.equal(rec[GS.HOURS], 120);
  assert.equal(rec[GS.FLAGS] & ~wire.FLAG_NIGHT,
    forecastAxis.wireBits(Object.assign({}, S, FIVE, { forecastAxisNumbers: 'graph' }), require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv(EMERY)),
    'On axis packs as On graph');
  assert.equal(buildClayPayload(styled(['1', '2'], Object.assign({}, FIVE, { forecastHours: '72' })), EMERY, NOW)
    .CLAY_GRAPH_STYLE_2_UINT8[GS.HOURS], 72);
  // The hourly series follows the first style's 24 h: the days graph counts as no length.
  assert.equal(wire.hoursSent(S, EMERY), 24);
  assert.equal(wire.weatherSettings(S, EMERY).forecastHours, '24');
  assert.equal(wire.hoursSent(styled(['2'], FIVE), EMERY), 24, 'a days graph alone: today\'s 24 h');
  assert.equal(wire.hoursSent(styled(['1', '2', '3'], FIVE, LONG), EMERY), 68, 'the longest hourly style\'s');
  // A days graph as the first style alone: its record rides, the bake its own.
  const lone = styled(['1'], null, null, { forecastHours: '72' });
  const loneRec = buildClayPayload(lone, EMERY, NOW).CLAY_GRAPH_STYLE_1_UINT8;
  assert.equal(loneRec[GS.HOURS], 72);
  assert.deepEqual(loneRec.slice(GS.MAP, GS.INSETS), [1, 2, 0, 0], 'its own rows');
  assert.equal(wire.hoursSent(lone, EMERY), 24);
});

// ── The screen's Forecast length (docs/adr/0016) ───────────────────────────────────────────────

test('one graph on two screens at two lengths: two records, alike but for their hours, in two slots', () => {
  const S = styled(['2', '2'], LONG, null, { viewLength0: '24', viewLength1: '120' });
  const recs = wire.buildStyleTuples(S, EMERY);
  const first = recs.CLAY_GRAPH_STYLE_2_UINT8, second = recs.CLAY_GRAPH_STYLE_1_UINT8;
  assert.equal(first[GS.HOURS], 26, 'the first length in the style\'s own slot: 24 h with the high and low On graph');
  assert.equal(second[GS.HOURS], 120, 'the other length in the slot no graph needs');
  assert.deepEqual(recs.CLAY_GRAPH_STYLE_3_UINT8, []);
  assert.deepEqual(first.slice(GS.MAP), second.slice(GS.MAP), 'the same lines, look and palette');
  assert.equal(first[GS.FLAGS] & wire.FLAG_NIGHT, second[GS.FLAGS] & wire.FLAG_NIGHT);
  // The view words name each screen's slot.
  const payload = buildClayPayload(S, EMERY, NOW);
  assert.deepEqual([payload.CLAY_VIEW_0, payload.CLAY_VIEW_1].map((w) => (Math.floor(w / 65536) >> 9) & 3), [1, 0]);
  // The hourly series is the longest hourly graph's: 24 hours with the high and low On graph, 26.
  assert.equal(wire.hoursSent(S, EMERY), 26);
});

test('the first style at two lengths rides its records; at its stored length alone nothing changes', () => {
  const two = styled(['1', '1'], null, null, { viewLength0: '12', viewLength1: '48' });
  const recs = wire.buildStyleTuples(two, EMERY);
  assert.deepEqual([recs.CLAY_GRAPH_STYLE_1_UINT8[GS.HOURS], recs.CLAY_GRAPH_STYLE_2_UINT8[GS.HOURS]], [14, 68]);
  assert.deepEqual(recs.CLAY_GRAPH_STYLE_1_UINT8.slice(GS.MAP, GS.INSETS), [1, 2, 0, 0], 'its own rows');
  assert.equal(wire.weatherSettings(two, EMERY).graphStyleSlots, undefined, 'the bake: the first style\'s own lines');
  assert.equal(wire.hoursSent(two, EMERY), 68, 'the longest');
  // One length, the one the style stores: today's tuples and the settings themselves.
  const same = styled(['1', '1'], null, null, { viewLength0: '24', viewLength1: '24' });
  assert.deepEqual(wire.buildStyleTuples(same, EMERY),
    { CLAY_GRAPH_STYLE_1_UINT8: [], CLAY_GRAPH_STYLE_2_UINT8: [], CLAY_GRAPH_STYLE_3_UINT8: [] });
  assert.equal(wire.weatherSettings(same, EMERY), same);
  // One length of the screens' own, hourly: no records, the bake at that length.
  const long = styled(['1', '1'], null, null, { viewLength0: '48', viewLength1: '48' });
  assert.deepEqual(wire.buildStyleTuples(long, EMERY).CLAY_GRAPH_STYLE_1_UINT8, []);
  assert.equal(wire.weatherSettings(long, EMERY).forecastHours, '48');
  assert.equal(wire.hoursSent(long, EMERY), 68);
  assert.notEqual(renderSignature(long, EMERY), renderSignature(same, EMERY), 'a screen\'s length re-fetches');
  // A days length on the one screen: its record rides; the hourly series stays 24 hours.
  const days = styled(['1'], null, null, { viewLength0: '120' });
  assert.equal(wire.buildStyleTuples(days, EMERY).CLAY_GRAPH_STYLE_1_UINT8[GS.HOURS], 120);
  assert.equal(wire.hoursSent(days, EMERY), 24);
  // Off emery the length is 24 hours, whatever a screen stores.
  assert.equal(wire.hoursSent(long, { platform: 'basalt' }), 24);
  assert.equal(wire.weatherSettings(long, { platform: 'basalt' }), long);
});

test('stored before the length was the screen\'s: each style at the length it stores, byte for byte', () => {
  // The same settings with each screen's length written as its style's stored one: the same wire.
  const S = styled(['1', '2', '3'], LONG, Object.assign({}, LONG, { forecastHours: '120' }));
  const pinned = Object.assign({}, S, { viewLength0: '24', viewLength1: '48', viewLength2: '120' });
  assert.deepEqual(buildClayPayload(pinned, EMERY, NOW), buildClayPayload(S, EMERY, NOW));
  const bake = (T) => Object.assign({}, wire.weatherSettings(T, EMERY), { viewLength0: 0, viewLength1: 0, viewLength2: 0 });
  assert.deepEqual(bake(pinned), bake(S));
  assert.equal(renderSignature(pinned, EMERY), renderSignature(S, EMERY));
});

test('a screen\'s graph display (ADR 0017): its record carries it, the other screen its graph\'s', () => {
  // The first style on two screens at one length: the Default with High and low Off, Grid lines on
  // at the right and no shading, Flick 1 with none of its own.
  const S = styled(['1', '1'], null, null, { viewHighLow0: 'off', viewGridLines0: true, viewGridValues0: 'right',
    viewShading0: false });
  const recs = wire.buildStyleTuples(S, EMERY);
  const own = recs.CLAY_GRAPH_STYLE_1_UINT8, other = recs.CLAY_GRAPH_STYLE_2_UINT8;
  assert.equal(own[GS.HOURS], 26, '24 h without the left axis: 26 hours');
  assert.equal(own[GS.FLAGS], forecastAxis.BIT.NUMS_OFF, 'no shading, the high and low off');
  assert.equal(tailOf(own).grid, forecastAxis.GRID.ON | (1 << forecastAxis.GRID.PLACE_SHIFT), 'the grid lines, values at the right');
  assert.equal(other[GS.HOURS], 24, 'its graph\'s High and low: On axis');
  assert.equal(other[GS.FLAGS], wire.FLAG_NIGHT, 'its graph\'s shading');
  assert.equal(tailOf(other).grid, 0);
  assert.deepEqual(own.slice(GS.MAP, GS.GRID), other.slice(GS.MAP, GS.GRID), 'the same lines and look');
  assert.deepEqual(own.slice(GS.PALETTE), other.slice(GS.PALETTE));
  assert.deepEqual(recs.CLAY_GRAPH_STYLE_3_UINT8, []);
  const payload = buildClayPayload(S, EMERY, NOW);
  assert.deepEqual([payload.CLAY_VIEW_0, payload.CLAY_VIEW_1].map((w) => (Math.floor(w / 65536) >> 9) & 3), [0, 1],
    'each screen its own slot');
  // The flat tuples keep the graph's stored values: an unknown watch draws those.
  assert.equal(payload.CLAY_DAY_NIGHT_SHADING, true);
  assert.equal(payload.CLAY_LARGE_GRAPH_FONT & forecastAxis.AXIS_MASK, 0);
  assert.deepEqual(buildClayPayload(S, null, NOW).CLAY_DAY_NIGHT_SHADING, true);
  // The hourly series is the longest graph's: the Default's 26 hours.
  assert.equal(wire.hoursSent(S, EMERY), 26);
  assert.equal(wire.weatherSettings(S, EMERY).forecastAxisNumbers, 'off');
});

test('a screen\'s graph display alike its graph\'s, or none of its own, changes nothing on the wire', () => {
  const S = styled(['1', '2'], LONG);
  const alike = Object.assign({}, S, { viewHighLow0: 'axis', viewShading0: true, viewGridLines1: false,
    viewGridValues1: 'auto', viewShading1: false });
  assert.deepEqual(buildClayPayload(alike, EMERY, NOW), buildClayPayload(S, EMERY, NOW));
  const blank = Object.assign({}, S, { viewHighLow0: '', viewGridLines0: '', viewGridValues0: '', viewShading0: '' });
  assert.deepEqual(buildClayPayload(blank, EMERY, NOW), buildClayPayload(S, EMERY, NOW));
  const one = styled(['1', '1']);
  const oneAlike = Object.assign({}, one, { viewHighLow1: 'axis', viewShading1: true });
  assert.deepEqual(wire.buildStyleTuples(oneAlike, EMERY),
    { CLAY_GRAPH_STYLE_1_UINT8: [], CLAY_GRAPH_STYLE_2_UINT8: [], CLAY_GRAPH_STYLE_3_UINT8: [] });
  assert.equal(wire.weatherSettings(oneAlike, EMERY), oneAlike, 'the bake: the settings themselves');
  // Off emery the flat keys alone, whatever a screen stores.
  const basalt = { platform: 'basalt' };
  const own = Object.assign({}, one, { viewHighLow0: 'off', viewShading0: false });
  assert.deepEqual(buildClayPayload(own, basalt, NOW), buildClayPayload(one, basalt, NOW));
  assert.equal(wire.hoursSent(own, basalt), 24);
});

test('a days graph\'s grid line values on Auto stand on both sides, beside its high and low On graph', () => {
  // A stored On axis draws On graph on a days graph (ADR 0014), and Auto draws Both on every 3- and
  // 5-day graph (the owner, 19 Dec). The same graph at 24 h keeps its axis, and its values stand at
  // the right beside it (forecast-axis.js BESIDE THE AXIS).
  const grid = { gridLines: true, gridValues: 'auto', forecastAxisNumbers: 'axis' };
  const place = (rec) => (rec[GS.GRID] >> forecastAxis.GRID.PLACE_SHIFT) & 3;
  const record = (over) => buildClayPayload(styled(['1', '2'], Object.assign({}, LONG, grid, over)), EMERY, NOW)
    .CLAY_GRAPH_STYLE_2_UINT8;
  const days = record({ forecastHours: '120' });
  assert.equal(days[GS.GRID] & forecastAxis.GRID.ON, forecastAxis.GRID.ON);
  assert.equal(place(days), forecastAxis.GRID_PLACES.indexOf('both'));
  assert.equal(place(record({ forecastHours: '24' })), forecastAxis.GRID_PLACES.indexOf('right'));
  // A side picked stays where it was picked beside the days graph's high and low On graph; at 24 h
  // beside its axis, Left and Both stand at the right.
  ['left', 'both'].forEach((v) => {
    assert.equal(place(record({ forecastHours: '120', gridValues: v })), forecastAxis.GRID_PLACES.indexOf(v), v);
    assert.equal(place(record({ forecastHours: '24', gridValues: v })), forecastAxis.GRID_PLACES.indexOf('right'), v);
  });
});

// The owner, 11 Dec: "so when the high low is shown on the axis, then the gridline values should
// only [offer] none or right, because it would clash with the values on the graph on the left side".
test('a screen with High and low On axis sends its grid line values at the right, whatever it stores', () => {
  const place = (rec) => (rec[GS.GRID] >> forecastAxis.GRID.PLACE_SHIFT) & 3;
  // The first graph on two screens, the Default with grid lines of its own, Flick 1 with none.
  const recordOf = (own) => wire.buildStyleTuples(styled(['1', '1'], null, null, Object.assign({ viewGridLines0: true },
    own)), EMERY).CLAY_GRAPH_STYLE_1_UINT8;
  [['left', 'right'], ['both', 'right'], ['auto', 'right'], ['right', 'right'], ['off', 'off']].forEach(([v, want]) => {
    const rec = recordOf({ viewHighLow0: 'axis', viewGridValues0: v });
    assert.equal(rec[GS.GRID] & forecastAxis.GRID.ON, forecastAxis.GRID.ON, v + ': the grid lines on');
    assert.equal(place(rec), forecastAxis.GRID_PLACES.indexOf(want), v + ' beside On axis');
    assert.equal(rec[GS.HOURS], 24, v + ': the left axis kept');
  });
  // Its graph's Left, under High and low On axis of its own or its graph's: Right.
  assert.equal(place(recordOf({ gridValues: 'left' })), forecastAxis.GRID_PLACES.indexOf('right'), 'the graph\'s On axis');
  assert.equal(place(recordOf({ gridValues: 'left', forecastAxisNumbers: 'graph', viewHighLow0: 'axis' })),
    forecastAxis.GRID_PLACES.indexOf('right'), 'the screen\'s own On axis over the graph\'s On graph');
  // Beside High and low On graph or Off, Left and Both as stored.
  ['graph', 'off'].forEach((numbers) => ['left', 'both'].forEach((v) =>
    assert.equal(place(recordOf({ viewHighLow0: numbers, viewGridValues0: v })), forecastAxis.GRID_PLACES.indexOf(v),
      v + ' beside ' + numbers)));
  // At 5 days the stored On axis draws On graph (ADR 0014): Left stays at the left.
  assert.equal(place(recordOf({ viewHighLow0: 'axis', viewGridValues0: 'left', viewLength0: '120' })),
    forecastAxis.GRID_PLACES.indexOf('left'));
});

test('the bake sends one metric twice when one style draws it as a line and another as a stripe', () => {
  const two = Object.assign({}, LONG, { thirdLine: 'precip_prob', secondaryLine: 'cloud',
    secondaryLineStyle: 'stripeTop', thirdLineStyle: 'stripeTop' });
  const S = styled(['1', '2'], two);
  const precips = [0, 10, 40, 80, 100, 55];
  const payload = applyForecastSeries({
    TEMP_RAW_TREND: [10, 11, 12, 13, 14, 15], TEMP_MIN: 10, TEMP_MAX: 15,
    PRECIP_TREND_UINT8: precips, CLOUD_TREND: [0, 20, 40, 60, 80, 100], RAIN_TREND_UINT8: [0, 0, 1, 2, 3, 0],
    WIND_TREND_UINT8: [], GUST_TREND_UINT8: [], UV_TREND_UINT8: [0, 10, 20, 30, 40, 50]
  }, S, EMERY);
  // Rows: precip line, uv, cloud stripe, precip stripe.
  assert.deepEqual(payload.SECONDARY_LINE_TREND_UINT8, precips.map((p) => Math.round(p * 10 / 4)));
  assert.equal(payload.THIRD_LINE_TREND_UINT8.length, precips.length, 'uv');
  assert.ok(payload.FOURTH_LINE_TREND_UINT8.every((b) => stripeLevels.LEVEL_BYTES.includes(b)), 'cloud: levels');
  assert.ok(payload.FIFTH_LINE_TREND_UINT8.every((b) => stripeLevels.LEVEL_BYTES.includes(b)), 'precip: levels');
  assert.notDeepEqual(payload.FIFTH_LINE_TREND_UINT8, payload.SECONDARY_LINE_TREND_UINT8);
  assert.equal(payload.BAR_TREND_UINT8.length, precips.length);
});

test('the bake sends one metric twice when one style shows all its values and another alerts only', () => {
  // The owner's, 2026-11-10: each graph its own Visible values, and a metric shown both ways
  // counts as another metric. Style 1 draws UV with all its values, style 2 with alerts only.
  const two = Object.assign({}, LONG, { secondaryLine: 'uv', thirdLine: 'off', fourthLine: 'off', uvLineShow: 'alert' });
  const S = styled(['1', '2'], two, null, { uvLineShow: 'all' });
  const W = wire.weatherSettings(S, EMERY);
  assert.deepEqual(W.graphStyleSlots.slice(0, 3).map((r) => r && [r.metric, r.alert]),
    [['precip_prob', false], ['uv', false], ['uv', true]]);
  assert.equal(W.uvLineShow, 'alert', 'the bake\'s settings carry the band of the Alert row');
  assert.deepEqual(wire.buildStyleTuples(S, EMERY).CLAY_GRAPH_STYLE_2_UINT8.slice(GS.MAP, GS.INSETS), [3, 0, 0, 0],
    'style 2 reads the Alert row');
  const payload = bake(S, EMERY);
  const allOnly = bake(styled(['1'], null, null, { uvLineShow: 'all' }), EMERY);
  const alertOnly = bake(styled(['1'], null, null, { uvLineShow: 'alert' }), EMERY);
  assert.deepEqual(payload.THIRD_LINE_TREND_UINT8, allOnly.THIRD_LINE_TREND_UINT8, 'style 1\'s UV: all its values');
  assert.deepEqual(payload.FOURTH_LINE_TREND_UINT8, alertOnly.THIRD_LINE_TREND_UINT8, 'style 2\'s UV: alerts only');
  assert.notDeepEqual(payload.FOURTH_LINE_TREND_UINT8, payload.THIRD_LINE_TREND_UINT8);
  // Both alerts only: one row, as before each graph had its own.
  const both = styled(['1', '2'], two, null, { uvLineShow: 'alert' });
  assert.deepEqual(wire.weatherSettings(both, EMERY).graphStyleSlots.slice(0, 3).map((r) => r && r.metric),
    ['precip_prob', 'uv', null]);
  // Which row draws alerts only signs: flipping both styles trades the rows' bytes.
  const flipped = styled(['1', '2'], Object.assign({}, two, { uvLineShow: 'all' }), null, { uvLineShow: 'alert' });
  assert.notEqual(renderSignature(flipped, EMERY), renderSignature(S, EMERY));
  assert.equal(renderSignature(styled(['1', '2'], LONG), EMERY).split('|').length,
    renderSignature(styled(['1', '1'], LONG), EMERY).split('|').length, 'no Alert row: no extra part');
});

test('the fetch and the render signature read the shown styles\' union', () => {
  const S = styled(['1', '2'], Object.assign({}, LONG, { fourthLine: 'feels' }));
  const opts = fetchOptions.build(S, EMERY);
  assert.equal(opts.forecastHours, 68, 'the longest style');
  assert.equal(opts.fetchFeels, true, 'style 2 draws feels-like');
  assert.equal(fetchOptions.build(S, { platform: 'basalt' }).forecastHours, 24);
  const base = renderSignature(S, EMERY);
  assert.notEqual(base, renderSignature(S), 'the union signs');
  const recolored = styled(['1', '2'], Object.assign({}, LONG, { fourthLine: 'feels', gcCloudLineDark: 0xFF0000 }));
  assert.equal(renderSignature(recolored, EMERY), base, 'a colour rides the Clay message');
  const relined = styled(['1', '2'], Object.assign({}, LONG, { fourthLine: 'dew' }));
  assert.notEqual(renderSignature(relined, EMERY), base, 'another style\'s metric re-bakes');
  const shorter = styled(['1', '2'], Object.assign({}, LONG, { fourthLine: 'feels', forecastHours: '12' }));
  assert.notEqual(renderSignature(shorter, EMERY), base, 'and its length');
  const unshown = styled(['1', '1'], Object.assign({}, LONG, { fourthLine: 'dew' }));
  assert.equal(renderSignature(unshown, EMERY), renderSignature(styled(['1', '1'], LONG), EMERY),
    'a style no screen shows signs nothing');
});

// The spare row (graph-styles.js ROWS): the fifth series of a union, which no line of either
// style is, rides SPARE_LINE_TREND_UINT8 and joins what reads the bake's settings.
const FIFTH = Object.assign({}, LONG, { thirdLine: 'gust', thirdLineStyle: 'line', fourthLine: 'cloud' });
const FOUR_LINES = { fourthLine: 'wind', fifthLine: 'off' };
const RAW = {
  TEMP_RAW_TREND: [10, 11, 12, 13, 14, 15], TEMP_MIN: 10, TEMP_MAX: 15,
  PRECIP_TREND_UINT8: [0, 10, 40, 80, 100, 55], CLOUD_TREND: [0, 20, 40, 60, 80, 100],
  RAIN_TREND_UINT8: [0, 0, 1, 2, 3, 0], WIND_TREND_UINT8: [10, 20, 30, 40, 50, 60],
  GUST_TREND_UINT8: [20, 30, 40, 50, 60, 70], UV_TREND_UINT8: [0, 10, 20, 30, 40, 50]
};

/**
 * The weather payload a fresh copy of RAW bakes to.
 * @param {Object} S Settings.
 * @param {?Object} watchInfo The watch.
 * @returns {Object}
 */
function bake(S, watchInfo) {
  return applyForecastSeries(JSON.parse(JSON.stringify(RAW)), S, watchInfo);
}

test('the spare row: a fifth series bakes into SPARE_LINE_TREND_UINT8, a union of four sends none', () => {
  // The first style's precip, uv and wind take rows 0-2 (wind on its own fourth-line row);
  // style 2's gust finds its own row taken and takes row 3, its cloud the spare.
  const S = styled(['1', '2'], FIFTH, null, { fourthLine: 'wind' });
  const W = wire.weatherSettings(S, EMERY);
  assert.deepEqual(W.graphStyleSlots.map((r) => r && r.metric), ['precip_prob', 'uv', 'wind', 'gust', 'cloud']);
  assert.equal(W.spareLine, 'cloud', 'the bake\'s settings name the spare');
  assert.equal(S.spareLine, undefined, 'the settings themselves never do');
  assert.deepEqual(wire.buildStyleTuples(S, EMERY).CLAY_GRAPH_STYLE_2_UINT8.slice(GS.MAP, GS.INSETS), [1, 4, GS.SPARE, 0]);
  const payload = bake(S, EMERY);
  assert.deepEqual(payload.SPARE_LINE_TREND_UINT8, RAW.CLOUD_TREND.map((c) => Math.round(c * 10 / 4)), 'cloud %');
  assert.equal(payload.FIFTH_LINE_TREND_UINT8.length, RAW.GUST_TREND_UINT8.length, 'gusts on row 3');
  // A stripe on the spare bakes level bytes, as a stripe line does.
  const striped = bake(styled(['1', '2'], Object.assign({}, FIFTH, { fourthLineStyle: 'stripeTop' }), null,
    { fourthLine: 'wind' }), EMERY);
  assert.ok(striped.SPARE_LINE_TREND_UINT8.every((b) => stripeLevels.LEVEL_BYTES.includes(b)), 'levels');
  assert.notDeepEqual(striped.SPARE_LINE_TREND_UINT8, payload.SPARE_LINE_TREND_UINT8);
  // Four series between the styles: no spare, so the key is left out (the watch deletes its
  // spare trend), as it is with one style shown and on every other watch.
  const four = styled(['1', '2'], Object.assign({}, FIFTH, { fourthLine: 'off' }), null, FOUR_LINES);
  assert.equal(wire.weatherSettings(four, EMERY).spareLine, undefined);
  [[four, EMERY], [styled(['1', '1'], FIFTH, null, FOUR_LINES), EMERY], [S, { platform: 'basalt' }], [S, null]]
    .forEach(([settings, watch], i) => assert.equal(
      Object.prototype.hasOwnProperty.call(bake(settings, watch), 'SPARE_LINE_TREND_UINT8'), false, 'case ' + i));
});

test('the spare row joins the fetch, the left axis, the Show: Alert bands and the render signature', () => {
  // UV on the spare alone still fetches UV: the first style draws precip, wind and cloud, style
  // 2's gust takes row 3 and its uv the spare. No slot shows UV and no alert is placed, so
  // the spare is what asks for it.
  const uvSpare = styled(['1', '2'], Object.assign({}, FIFTH, { fourthLine: 'uv' }), null,
    Object.assign({ thirdLine: 'wind', thirdLineStyle: 'line', fourthLine: 'cloud', statusRadarLeft: 'empty' },
      NOTHING_PLACED));
  assert.equal(wire.weatherSettings(uvSpare, EMERY).spareLine, 'uv');
  assert.equal(fetchOptions.build(uvSpare, EMERY).fetchUv, true);
  const noUv = styled(['1', '2'], Object.assign({}, FIFTH, { fourthLine: 'pressure' }), null,
    Object.assign({ thirdLine: 'wind', thirdLineStyle: 'line', fourthLine: 'cloud', statusRadarLeft: 'empty' },
      NOTHING_PLACED));
  assert.equal(fetchOptions.build(noUv, EMERY).fetchUv, false, 'the control: nothing else asks for UV');
  // Feels-like on the spare alone is fetched and, with the left axis naming the scale, widens
  // its ends as a feels-like line does.
  const feelsSpare = styled(['1', '2'], Object.assign({}, FIFTH, { fourthLine: 'feels' }), null,
    { fourthLine: 'wind', forecastAxisScale: true });
  assert.equal(wire.weatherSettings(feelsSpare, EMERY).spareLine, 'feels');
  assert.equal(fetchOptions.build(feelsSpare, EMERY).fetchFeels, true);
  const feels = applyForecastSeries(Object.assign(JSON.parse(JSON.stringify(RAW)),
    { FEELS_TREND: [8, 9, 10, 11, 12, 20] }), feelsSpare, EMERY);
  assert.equal(feels.SPARE_LINE_TREND_UINT8.length, 6);
  assert.deepEqual([feels.TEMP_MIN, feels.TEMP_MAX], [8, 20], 'the scale\'s ends cover the spare\'s feels-like');
  // A gust line on the spare drawn Show: Alert shares the wind line's band, so it bakes the
  // bytes it would on a line of a graph that draws both.
  const alert = {};
  alert[lineAlert.settingKey('wind')] = 'alert';
  alert[lineAlert.settingKey('gust')] = 'alert';
  const lines = { thirdLine: 'uv', thirdLineStyle: 'line', fourthLine: 'wind' };
  const gustSpare = styled(['1', '2'], Object.assign({}, LONG, { thirdLine: 'cloud', thirdLineStyle: 'line',
    fourthLine: 'gust' }), null, Object.assign({}, lines, alert));
  assert.equal(wire.weatherSettings(gustSpare, EMERY).spareLine, 'gust');
  const own = styled(['1'], null, null, Object.assign({}, lines, { fifthLine: 'gust' }, alert));
  assert.deepEqual(bake(gustSpare, EMERY).SPARE_LINE_TREND_UINT8, bake(own, EMERY).FIFTH_LINE_TREND_UINT8);
  assert.ok(bake(gustSpare, EMERY).SPARE_LINE_TREND_UINT8.includes(0), 'gaps below the warn level');
  // The render signature: the spare signs while there is one, its stripe too, and a union of
  // four signs as it did before the spare.
  const sig = renderSignature(uvSpare, EMERY);
  assert.notEqual(renderSignature(noUv, EMERY), sig, 'another metric on the spare re-bakes');
  const cloudLine = styled(['1', '2'], FIFTH, null, { fourthLine: 'wind' });
  const cloudStripe = styled(['1', '2'], Object.assign({}, FIFTH, { fourthLineStyle: 'stripeTop' }), null,
    { fourthLine: 'wind' });
  assert.notEqual(renderSignature(cloudStripe, EMERY), renderSignature(cloudLine, EMERY), 'the spare as a stripe');
  const four = styled(['1', '2'], Object.assign({}, FIFTH, { fourthLine: 'off' }), null, FOUR_LINES);
  assert.equal(renderSignature(four, EMERY).split('|').length,
    renderSignature(styled(['1', '1'], FIFTH, null, FOUR_LINES), EMERY).split('|').length, 'no spare: no extra part');
  assert.equal(sig.split('|').length, renderSignature(four, EMERY).split('|').length + 1, 'the spare: one part');
});
