// test/forecast-graphs/domain/line-style.test.js — the graph colours' and line styles' reading (src/pkjs/
// line-style.js): the built-ins, the picks, the night area, the cascade, the stripe rules
// and the style-byte encoding. The seventeen wire bytes it resolves into are pinned in
// graph-wire.test.js (src/pkjs/forecast-graphs/domain/graph-wire.js packs them).
const test = require('node:test');
const assert = require('node:assert');
const lineStyle = require('../../../src/pkjs/forecast-graphs/domain/line-style.js');
const graphWire = require('../../../src/pkjs/forecast-graphs/domain/graph-wire.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const COLORS = require('../../../src/pkjs/theme/domain/pebble-colors.js');
const { resolveInk } = require('../../../src/pkjs/theme/domain/resolve-ink.js');
const rainTier = require('../../../src/pkjs/forecast-graphs/domain/rain-tier.js');
const { readC, cDefine, cEnum } = require('../../helpers/c-source.js');

const emery = { platform: 'emery' };
// The graph colours one watch resolves to: resolveGraphColors over that watch's
// config-ui env, the call forecast-graphs/domain/graph-wire.js packs the wire from.
const resolve = (settings, watchInfo) => lineStyle.resolveGraphColors(settings, platform.computeEnv(watchInfo));

test('the settings page names the same eight graph metrics the colour keys are scoped by', () => {
  const metrics = require('../../../src/pkjs/page/forecast-graphs/forecast-metrics.js');
  const ids = metrics.METRICS.map((m) => m.id);
  assert.deepEqual(ids.slice().sort(), lineStyle.GRAPH_METRICS.slice().sort());
  ids.forEach((id) => {
    assert.ok(lineStyle.METRIC_SLUG[id], id + ' has a key slug');
    assert.notEqual(metrics.label(id), id, id + ' has a label');
  });
});

test('aplite folds a light theme back to dark polarity (no black-on-black)', () => {
  const light = resolve(
    { secondaryLine: 'wind', thirdLine: 'off', theme: 'light' }, { platform: 'aplite' });
  const dark = resolve(
    { secondaryLine: 'wind', thirdLine: 'off', theme: 'dark' }, { platform: 'aplite' });
  assert.equal(light.secondary, dark.secondary);
});

test('a third colour is always resolved, even when the third line is off', () => {
  const off = resolve(
    { secondaryLine: 'wind', thirdLine: 'off', theme: 'dark' }, emery);
  assert.equal(typeof off.third, 'number');
});

// --- renderContextFor: the one answer to "what is this watch rendering?" ------
//
// The wire packer and the telemetry snapshot each derived this themselves once, and
// diverged: telemetry copied the theme fold but not the colour-platform check, so a
// diorite install reported picks the wire had already resolved away to white. Both now
// open with this call over the watch's computeEnv, so the divergence cannot come back.
const renderContext = (settings, watchInfo) => lineStyle.renderContextFor(settings, platform.computeEnv(watchInfo));

test('renderContextFor folds the theme, tests the display, and names the polarity', () => {
  assert.deepEqual(renderContext({ theme: 'dark' }, { platform: 'basalt' }),
    { theme: 'dark', isColor: true, suffix: 'Dark' });
  assert.deepEqual(renderContext({ theme: 'light' }, { platform: 'basalt' }),
    { theme: 'light', isColor: true, suffix: 'Light' });
  // B&W hardware: colour-capable theme, no colour display.
  assert.deepEqual(renderContext({ theme: 'dark' }, { platform: 'diorite' }),
    { theme: 'dark', isColor: false, suffix: 'Dark' });
  // aplite also has the light polarity compiled out, so a light install folds to dark.
  assert.deepEqual(renderContext({ theme: 'light' }, { platform: 'aplite' }),
    { theme: 'dark', isColor: false, suffix: 'Dark' });
  // A bw theme on colour hardware renders the B&W model.
  assert.deepEqual(renderContext({ theme: 'bw-light' }, { platform: 'basalt' }),
    { theme: 'bw-light', isColor: false, suffix: 'Light' });
  // No watchInfo, no theme: an unknown watch reads colour, on the dark default.
  assert.deepEqual(renderContext({}, null),
    { theme: 'dark', isColor: true, suffix: 'Dark' });
});

test('a B&W display resolves every line pick away, whatever the theme says', () => {
  const settings = { secondaryLine: 'wind', thirdLine: 'off', theme: 'dark',
                     gcWindLineDark: '#FF0000' };
  assert.equal(resolve(settings, { platform: 'basalt' }).secondary, 0xFF0000);
  ['diorite', 'aplite'].forEach((platform) => {
    assert.equal(resolve(settings, { platform }).secondary, COLORS.GColorWhite,
      `${platform} has no colour display, so the pick cannot reach the wire`);
  });
});

// --- The night colours (wire bytes 4..9) -------------------------------------
//
// The watch used to hold these itself, so the built-in has to reproduce
// forecast_layer.c's hand-tuned table byte for byte — otherwise every existing
// install's night shading changes hue on upgrade. Precip's moved since (the owner, 12 Dec:
// Oxford blue at night under a Duke blue fill), with a migration of its own that moves every
// install still on the old pair (ADR-0003 §4).

test('the night-area pairs are the six the watch hand-tuned, precip\'s the owner\'s', () => {
  const expected = {
    precip_prob: { base: 0x000055, hatch: 0x0000AA },  // OxfordBlue/DukeBlue (the owner, 12 Dec)
    wind:        { base: 0x555500, hatch: 0xAAAA00 },  // ArmyGreen/Limerick/Limerick
    uv:          { base: 0x550055, hatch: 0xAA00AA },  // ImperialPurple/Purple/VividViolet
    gust:        { base: 0x555555, hatch: 0xAAAAAA },  // DarkGray/LightGray/LightGray
    pressure:    { base: 0xAA5500, hatch: 0xFF5500 },  // WindsorTan/Orange/Orange
    feels:       { base: 0xAAAAAA, hatch: 0xFFFFFF }   // LightGray/White/White
  };
  Object.keys(expected).forEach((metric) => {
    assert.deepEqual(lineStyle.nightAreaColorsFor(metric, null), expected[metric], metric);
  });
});

test('an unknown metric falls through to the precip pair (the C default arm)', () => {
  assert.deepEqual(lineStyle.nightAreaColorsFor('off', null),
                   lineStyle.nightAreaColorsFor('precip_prob', null));
});

// Guards the comment on nightAreaColorsFor: the derivation is NOT the recipe the pairs
// were built with, so the table can never be "simplified" into a call to it. Run each
// hand-tuned base through the formula by hand and precip, wind, uv and pressure come out
// different. This is also why nightAreaColorsFor short-circuits on a tint EQUAL to the
// base: the stored night tint now DEFAULTS to that base, so re-deriving would hand those
// metrics a new hatch on a blob nobody has touched.
test('the hand-tuned pairs are not formula-derived — four of the six differ', () => {
  const metrics = ['precip_prob', 'wind', 'uv', 'gust', 'pressure', 'feels'];
  const same = metrics.filter((metric) => {
    const hand = lineStyle.nightAreaColorsFor(metric, null);
    return lineStyle.lighten(hand.base) === hand.hatch;
  });
  assert.deepEqual(same, ['gust', 'feels'],
    'only gust and feels happen to sit on the formula; the other four are hand-tuned per hue');
  // …so storing the base must return the hand-tuned pair, not the formula's.
  metrics.forEach((metric) => {
    const hand = lineStyle.nightAreaColorsFor(metric, null);
    assert.deepEqual(lineStyle.nightAreaColorsFor(metric, hand.base), hand, metric);
  });
});

test('lighten steps exactly one Pebble level per channel and clamps at white', () => {
  assert.equal(lineStyle.lighten(0x555500), 0xAAAA55);
  assert.equal(lineStyle.lighten(0xAAAAAA), 0xFFFFFF);
  assert.equal(lineStyle.lighten(0xFFFFFF), 0xFFFFFF);
});

// The snap lives at the parse boundary now, so "a resolved colour is on the Pebble-64
// grid" is an invariant of colorPick's output rather than something six call sites each
// remember to apply. It is invisible on the wire (rgbToGColor8 reduces both forms to the
// same level) — what it buys is exact level arithmetic for lighten().
test('colorPick snaps a pick onto the Pebble-64 grid and leaves palette values alone', () => {
  assert.equal(lineStyle.colorPick('#AA5500'), 0xAA5500);
  assert.equal(lineStyle.colorPick('#123456'), 0x000055);
  assert.equal(lineStyle.colorPick(0x123456), 0x000055, 'ints snap too, not just hex strings');
  [' ', '', null, undefined, 'not a colour', NaN].forEach(
    (v) => assert.equal(lineStyle.colorPick(v), null, `${String(v)} stores no colour`));
});

test('a night-fill tint moved off the built-in derives its hatch one Pebble step up', () => {
  const derived = lineStyle.nightAreaColorsFor('wind', 0x550055);
  assert.equal(derived.base, 0x550055);
  assert.equal(derived.hatch, lineStyle.lighten(0x550055));
});

// --- The fill -> night-tint cascade ------------------------------------------
//
// The night band is painted OPAQUELY (chart.c's contour arm fills the underlay
// from the curve down to the axis), so the night tint REPLACES the day fill inside the
// night hours rather than tinting it. A tint left on the metric's built-in while the fill
// has been moved would therefore paint over a colour the user chose with one they never
// did. So an unclaimed tint CASCADES from the fill — and the cascade is derived HERE, at
// resolve time (graphNightTint), never written into the tint key by the settings page.
//
// That is the whole point. A page-side write makes a claimed tint and a hand-me-down one
// the same bytes, and then nothing downstream can tell them apart: v1.15.0 guessed by
// comparing the two, so a tint deliberately picked EQUAL to its fill read as untouched —
// the light-polarity re-shade was silently skipped and telemetry reported 'default'.

test('graphNightTint answers claimed, then carried, then the built-in', () => {
  const blob = (extra) => Object.assign({ secondaryLine: 'wind' }, extra);
  assert.equal(lineStyle.graphNightTint(blob({ gcWindNightDark: '#550055', gcWindFillDark: '#00AA55' }),
    'wind', 'Dark'), 0x550055, 'claimed: the tint the user picked for itself');
  assert.equal(lineStyle.graphNightTint(blob({ gcWindFillDark: '#00AA55' }), 'wind', 'Dark'),
    0x00AA55, 'carried: no tint of its own, so the fill they did pick');
  assert.equal(lineStyle.graphNightTint(blob({}), 'wind', 'Dark'), null,
    'built-in: null, so nightAreaColorsFor keeps the hand-tuned triple verbatim');
  // A tint STORED on its built-in is the same answer as an absent one — that is what every
  // seeded and every freshly reset install looks like (engine.js seedDefaults writes the
  // concrete built-in into each colour key at page open).
  assert.equal(lineStyle.graphNightTint(
    blob({ gcWindNightDark: lineStyle.graphColorDefault('wind', 'Night', 'Dark', {}),
      gcWindFillDark: '#00AA55' }), 'wind', 'Dark'), 0x00AA55, 'a stored built-in still carries');
  // Symmetrically: a FILL sitting on its own built-in has nothing to carry, so the night
  // band keeps its hand-tuned triple. Picking the built-in colour off the palette is
  // indistinguishable from never having touched the row, by design — that value-comparison
  // model is what makes "did the user choose this?" answerable at all.
  assert.equal(lineStyle.graphNightTint(
    blob({ gcWindFillDark: lineStyle.graphColorDefault('wind', 'Fill', 'Dark', {}) }), 'wind', 'Dark'),
  null, 'a fill on its built-in carries nothing');
});

// resolveInk's exactly-white -> black flip now lives only in the !isColor arm. On a
// colour render there is nothing left for it to do: the light-polarity built-ins are
// concrete per-polarity values (gust and feels are Black there, straight out of
// LINE_COLORS.light), and a colour the user picked for the light polarity is the colour
// they want on the light polarity.
test('the light-polarity built-in is black; on B&W the flip still does that work', () => {
  const light = { secondaryLine: 'gust', thirdLine: 'off', theme: 'light' };
  assert.equal(resolve(light, emery).secondary, COLORS.GColorBlack,
    "gust's light built-in IS black — no flip involved");
  assert.equal(resolve(light, { platform: 'diorite' }).secondary,
    resolveInk(COLORS.GColorWhite, 'light'),
    'B&W resolves white through the flip instead of reading a key');
  const picked = resolve(
    Object.assign({ gcGustLineLight: '#FFFFFF' }, light), emery);
  assert.equal(picked.secondary, COLORS.GColorWhite, 'a deliberate white pick is not flipped');
});

// gust's dark line is the ONE built-in that reads another live setting: it takes the
// achromatic slot, so it has to dodge whichever grey the rain bars use. graphColorDefault
// reaches that through lineColorFor, which owns the rainBarColor rule, and
// graphColorIsDefault accepts EITHER value as untouched.
test("gust's dark line default follows rainBarColor, in both bar modes", () => {
  assert.equal(lineStyle.graphColorDefault('gust', 'Line', 'Dark', { rainBarColor: 'multi' }),
    COLORS.GColorWhite);
  assert.equal(lineStyle.graphColorDefault('gust', 'Line', 'Dark', { rainBarColor: 'white' }),
    COLORS.GColorLightGray);
});

test('gust/Line/Dark counts as untouched on either built-in, so white bars never get a white line', () => {
  ['#FFFFFF', '#AAAAAA'].forEach((seeded) => {
    ['multi', 'white'].forEach((rainBarColor) => {
      const settings = { rainBarColor, gcGustLineDark: seeded };
      assert.equal(lineStyle.graphColorIsDefault(settings, 'gust', 'Line', 'Dark'), true,
        `${seeded} on ${rainBarColor} bars`);
      const bytes = graphWire.buildLineStyleBytes(Object.assign(
        { secondaryLine: 'gust', thirdLine: 'off', theme: 'dark' }, settings), emery);
      assert.equal(bytes[0], rainTier.rgbToGColor8(
        rainBarColor === 'white' ? COLORS.GColorLightGray : COLORS.GColorWhite),
        `${seeded} on ${rainBarColor} bars resolves through rainBarColor`);
    });
  });
  // Every other row honours a pick of exactly those two greys.
  assert.equal(lineStyle.graphColorIsDefault({ gcWindLineDark: '#FFFFFF' }, 'wind', 'Line', 'Dark'),
    false, 'the exemption is gust/Line/Dark alone');
});

test('graphColorKeys lists 50 unique, well-formed keys and covers every role each scope owns', () => {
  const keys = lineStyle.graphColorKeys();
  assert.equal(keys.length, 50);
  assert.equal(new Set(keys).size, 50, 'no duplicates');
  keys.forEach((key) => assert.match(key, /^gc[A-Z][A-Za-z]+(Dark|Light)$/, key));
  // feels never fills, so it has no Fill or night-tint row; the night band has only its
  // own two. Both are the graphColorRoles exception the schema builds its rows from.
  assert.deepEqual(lineStyle.graphColorRoles('feels'), ['Line']);
  assert.deepEqual(lineStyle.graphColorRoles('dew'), ['Line']);
  assert.deepEqual(lineStyle.graphColorRoles('wind'), ['Line', 'Fill', 'Night']);
  assert.deepEqual(lineStyle.graphColorRoles('night'), ['Hatch', 'Boundary']);
  assert.deepEqual(lineStyle.graphColorRoles('temp'), ['Line', 'Cold', 'Hot']);
  assert.equal(keys.indexOf('gcFeelsFillDark'), -1);
  assert.equal(keys.indexOf('gcFeelsNightDark'), -1);
  // The temperature's joined last, so the keys before them keep their order.
  assert.deepEqual(keys.slice(-10),
    ['gcNightHatchDark', 'gcNightHatchLight', 'gcNightBoundaryDark', 'gcNightBoundaryLight', 'gcTempLineDark',
      'gcTempLineLight', 'gcTempColdDark', 'gcTempColdLight', 'gcTempHotDark', 'gcTempHotLight']);
});

// feels gets no Fill/Night KEY but resolveGraphColors still resolves a fill byte and a
// night tint for it, so graphColorDefault has to answer for those roles anyway.
test('graphColorDefault is total over the roles feels has no key for', () => {
  ['Dark', 'Light'].forEach((suffix) => {
    assert.equal(typeof lineStyle.graphColorDefault('feels', 'Fill', suffix, {}), 'number');
    assert.equal(typeof lineStyle.graphColorDefault('feels', 'Night', suffix, {}), 'number');
  });
  // …and for a scope it knows nothing about — thirdLine's 'off' falls through to
  // lineColorFor like any other unknown metric, and GColorBlack being falsy means an
  // `undefined` here would not be caught by a `||`.
  assert.equal(lineStyle.graphColorDefault('off', 'Line', 'Dark', {}), COLORS.GColorWhite);
  assert.equal(lineStyle.graphColorDefault('off', 'Fill', 'Light', {}), COLORS.GColorBlack);
});

// --- The C-header contract for the per-line style bytes ---------------------
// The kind bits and width field of wire bytes [11..13] are decoded on the
// watch by persist.h's line_style_kind / line_style_solid_width against
// chart.h's ChartLineStyle values. Parse both headers (the
// date-format-contract.test.js idiom) and drive the JS packer through the
// SAME arithmetic, so a unilateral renumber or field move on either end fails
// here mechanically instead of leaning on comment-mirrored literals.
const chartHeader = readC('src/c/appendix/chart.h');
const persistHeader = readC('src/c/appendix/persist.h');

test('the style-byte encoding matches the C headers, decoded with their own constants', () => {
  const KIND = {
    solid: cEnum(chartHeader, 'CHART_LINE_SOLID'),
    dots: cEnum(chartHeader, 'CHART_LINE_DOTS'),
    x: cEnum(chartHeader, 'CHART_LINE_X'),
    stripe: cEnum(chartHeader, 'CHART_LINE_STRIPE')
  };
  const KIND_MASK = cDefine(persistHeader, 'LINE_STYLE_KIND_MASK');
  const WIDTH_SHIFT = cDefine(persistHeader, 'LINE_STYLE_WIDTH_SHIFT');
  const WIDTH_MAX = cDefine(persistHeader, 'LINE_STYLE_WIDTH_MAX');
  const STYLE_BYTES = cDefine(persistHeader, 'LINE_STYLE_STYLE_BYTES');
  // persist.h's decode inlines, replicated from the parsed constants.
  const decodeKind = (b) => b & KIND_MASK;
  const decodeStripeTop = (b) => ((b >> WIDTH_SHIFT) & 0x01) !== 0;
  const decodeWidth = (b, fallback) => {
    const w = (b >> WIDTH_SHIFT) & WIDTH_MAX;
    return w > 0 ? w : fallback;
  };
  // Each style value decodes on the C side to the rendering it names.
  const byteFor = (v) => lineStyle.lineStyleByte({ secondaryLine: 'uv', secondaryLineStyle: v }, 'secondaryLineStyle');
  assert.equal(decodeKind(byteFor('line')), KIND.solid);
  assert.equal(decodeWidth(byteFor('line'), 0), 1, "'line' carries a 1 px stroke");
  assert.equal(decodeKind(byteFor('bold')), KIND.solid);
  assert.equal(decodeWidth(byteFor('bold'), 0), 3, "'bold' carries a 3 px stroke");
  assert.equal(decodeKind(byteFor('dots')), KIND.dots);
  assert.equal(decodeKind(byteFor('x')), KIND.x);
  assert.equal(decodeKind(byteFor('stripeTop')), KIND.stripe);
  assert.equal(decodeStripeTop(byteFor('stripeTop')), true, "'stripeTop' sits on the top edge");
  assert.equal(decodeKind(byteFor('stripeBottom')), KIND.stripe);
  assert.equal(decodeStripeTop(byteFor('stripeBottom')), false, "'stripeBottom' on the bottom edge");
  // The literal bytes test/c/line_style_decode_test.c pins on the C side.
  assert.equal(byteFor('stripeBottom'), 0x03);
  assert.equal(byteFor('stripeTop'), 0x07);
  // The wire's style block is exactly the persist blob the watch stores.
  const bytes = graphWire.buildLineStyleBytes({ secondaryLine: 'wind', thirdLine: 'gust', fifthLine: 'cloud', theme: 'dark' }, { platform: 'emery' });
  assert.equal(graphWire.TEMP_COLORS_AT - 9 - 2, STYLE_BYTES, 'bytes [9..11] are LINE_STYLE_STYLE_BYTES');
  assert.deepEqual([graphWire.TEMP_COLORS_AT, bytes.length - graphWire.TEMP_COLORS_AT],
    [cDefine(readC('src/c/appendix/app_message.c'), 'LINE_STYLE_TEMP_OFFSET'), cDefine(persistHeader, 'TEMP_COLOR_BYTES')],
    'bytes [14..16] are the temperature line\'s colours, where the watch reads them');
  // The fourth metric's style byte ([13]) rides its own persist slot, same layout —
  // x marks by default, the kind persist.c's unset-slot default returns too.
  assert.equal(decodeKind(bytes[13]), KIND.x);
  assert.match(readC('src/c/appendix/persist.c'),
    /FIFTH_LINE_STYLE\)\) \{[^}]*return \(uint8_t\) CHART_LINE_X;/,
    "persist.c's unset fourth-line style mirrors LINE_STYLE_DEFAULTS.fifthLineStyle ('x')");
  assert.equal(byteFor('x'), KIND.x, "and 'x' packs to exactly that byte");
});

test('a stripe-styled main line never fills, unless the watch ignores the styles', () => {
  const base = { secondaryLine: 'cloud', secondaryLineFill: true, thirdLine: 'off', theme: 'dark' };
  ['stripeTop', 'stripeBottom'].forEach((st) => {
    const s = Object.assign({ secondaryLineStyle: st }, base);
    assert.equal(resolve(s, { platform: 'basalt' }).fillOn, false, st + ' on basalt');
    assert.equal(graphWire.buildLineStyleBytes(s, { platform: 'basalt' })[3] & 0x01, 0,
      st + ': the wire fill flag is clear');
    // aplite has no selectable styles (WW_LINE_STYLE): a stripe picked on a colour
    // watch paired to the same phone must not switch its fill off.
    assert.equal(resolve(s, { platform: 'aplite' }).fillOn, true, st + ' on aplite');
    assert.equal(lineStyle.resolveGraphColors(s, { color: true, themePolarity: true, lineStyles: false }).fillOn,
      true, st + ' with lineStyles: false');
  });
  // A stripe on another line leaves the main line's fill alone.
  assert.equal(resolve(Object.assign({ thirdLineStyle: 'stripeTop' }, base),
    { platform: 'basalt' }).fillOn, true);
  assert.equal(lineStyle.isStripeStyle({ fourthLine: 'uv', fourthLineStyle: 'stripeBottom' }, 'fourthLineStyle'), true);
  assert.equal(lineStyle.isStripeStyle({}, 'fourthLineStyle'), false, 'the default x is not a stripe');
  // Pressure cannot be a stripe: a stored one draws as a line, which fills.
  const pressure = Object.assign({}, base, { secondaryLine: 'pressure', secondaryLineStyle: 'stripeTop' });
  assert.equal(resolve(pressure, { platform: 'basalt' }).fillOn, true, 'pressure fills');
});

// Stripes read as intensity (how MUCH rain chance, cloud, UV, wind), so only those
// metrics can be one: feels-like and dew point sit on the temperature band (no zero)
// and pressure is band-scaled, its trend the story. ONE rule in line-style.js; the
// settings page's options, the bake, the preview and telemetry all resolve through it.
const STYLE_KEYS = ['secondaryLineStyle', 'thirdLineStyle', 'fourthLineStyle', 'fifthLineStyle'];
test('stripes are for intensity metrics only: precip, cloud, wind, gusts and UV', () => {
  assert.deepEqual(lineStyle.STRIPE_METRIC_IDS, ['precip_prob', 'cloud', 'wind', 'gust', 'uv']);
  lineStyle.GRAPH_METRICS.forEach((m) => {
    assert.equal(lineStyle.metricAllowsStripe(m), ['feels', 'dew', 'pressure'].indexOf(m) === -1, m);
  });
  [undefined, null, 'off', '', 'constructor', 'toString', 42].forEach((m) => {
    assert.equal(lineStyle.metricAllowsStripe(m), false, String(m) + ' is no stripe metric');
  });
  assert.equal(lineStyle.isStripeValue('stripeTop'), true);
  assert.equal(lineStyle.isStripeValue('stripeBottom'), true);
  ['line', 'bold', 'dots', 'x', 'constructor', undefined].forEach((v) => {
    assert.equal(lineStyle.isStripeValue(v), false, String(v));
  });
  assert.equal(lineStyle.isSolidValue('line'), true);
  assert.equal(lineStyle.isSolidValue('bold'), true);
  ['dots', 'x', 'stripeTop', 'stripeBottom', 'constructor', undefined, 0].forEach((v) => {
    assert.equal(lineStyle.isSolidValue(v), false, String(v) + ' is no solid line');
  });
});

test('no built-in line style is a stripe: the fourth metric debuts as x marks', () => {
  assert.deepEqual(lineStyle.LINE_STYLE_DEFAULTS, { secondaryLineStyle: 'line', thirdLineStyle: 'dots',
    fourthLineStyle: 'x', fifthLineStyle: 'x' });
  // So every default suits every metric, and a stripe a metric cannot show falls back
  // to the line's own default.
  STYLE_KEYS.forEach((key) => assert.ok(!lineStyle.isStripeValue(lineStyle.LINE_STYLE_DEFAULTS[key]), key));
  assert.equal(lineStyle.lineStyleValue({ fifthLine: 'feels', fifthLineStyle: 'stripeTop' }, 'fifthLineStyle'), 'x');
  assert.equal(lineStyle.lineStyleValue({ fifthLine: 'cloud' }, 'fifthLineStyle'), 'x', 'unset: x marks');
});

test('a stored stripe on a metric that cannot be one resolves to the line\'s non-stripe style', () => {
  STYLE_KEYS.forEach((key, i) => {
    const lineKey = lineStyle.FORECAST_LINES[i].key;
    assert.equal(lineStyle.FORECAST_LINES[i].styleKey, key, 'FORECAST_LINES names each line\'s style key');
    const d = lineStyle.LINE_STYLE_DEFAULTS[key];
    // The line's built-in when that is no stripe, else a thin line — what the settings
    // page's display-snap shows (item default when still offered, else the first option).
    const fallback = lineStyle.isStripeValue(d) ? 'line' : d;
    ['stripeTop', 'stripeBottom'].forEach((st) => {
      lineStyle.GRAPH_METRICS.forEach((m) => {
        const s = { [lineKey]: m, [key]: st };
        const want = lineStyle.metricAllowsStripe(m) ? st : fallback;
        assert.equal(lineStyle.lineStyleValue(s, key), want, key + ' ' + m + ' ' + st);
        assert.equal(lineStyle.isStripeStyle(s, key), lineStyle.metricAllowsStripe(m), key + ' ' + m + ' ' + st);
        // The wire byte never carries the stripe kind (3) for a disallowed metric.
        assert.equal((lineStyle.lineStyleByte(s, key) & 0x03) === 3, lineStyle.metricAllowsStripe(m),
          key + ' ' + m + ' ' + st + ' byte');
      });
    });
    // Non-stripe styles pass through for every metric.
    ['line', 'bold', 'dots', 'x'].forEach((st) => {
      lineStyle.GRAPH_METRICS.forEach((m) => {
        assert.equal(lineStyle.lineStyleValue({ [lineKey]: m, [key]: st }, key), st, key + ' ' + m + ' ' + st);
      });
    });
  });
  // The packed tuple: feels, dew and pressure stripes on every line reach the watch as
  // no stripe at all, so the watch can never draw one.
  const bytes = graphWire.buildLineStyleBytes({ secondaryLine: 'pressure', thirdLine: 'feels', fourthLine: 'dew',
    fifthLine: 'off', secondaryLineStyle: 'stripeTop', thirdLineStyle: 'stripeBottom',
    fourthLineStyle: 'stripeTop', fifthLineStyle: 'stripeBottom', theme: 'dark' }, emery);
  [9, 10, 11, 13].forEach((i) => assert.notEqual(bytes[i] & 0x03, 3, 'byte ' + i + ' is no stripe'));
  // Drawn as lines then, all three float (bit 6: no zero to stand on, graph-wire.js FLOAT_BIT).
  assert.deepEqual([bytes[9], bytes[10], bytes[11]], [
    lineStyle.lineStyleByte({ secondaryLineStyle: 'line' }, 'secondaryLineStyle') | 0x40,
    lineStyle.lineStyleByte({ thirdLineStyle: 'dots' }, 'thirdLineStyle') | 0x40,
    lineStyle.lineStyleByte({ fourthLineStyle: 'x' }, 'fourthLineStyle') | 0x40
  ], 'each line falls back to its own built-in');
});

test('cloud cover resolves its own line and fill colours, like every graph metric', () => {
  const s = { secondaryLine: 'cloud', thirdLine: 'off', theme: 'dark' };
  const dark = resolve(s, { platform: 'basalt' });
  assert.equal(dark.secondary, COLORS.GColorBabyBlueEyes);
  assert.equal(dark.fill, COLORS.GColorLiberty);
  const light = resolve(Object.assign({}, s, { theme: 'light' }), { platform: 'basalt' });
  assert.equal(light.secondary, COLORS.GColorLiberty);
  assert.deepEqual(lineStyle.nightAreaColorsFor('cloud', null, 'dark'),
    { base: COLORS.GColorOxfordBlue, hatch: COLORS.GColorLiberty });
});

// The owner, 12 Dec: on the dark theme Chance of rain draws a Cyan line over a Duke blue fill,
// Oxford blue at night, so the multicoloured rain bars read over it. The light theme and black
// and white keep theirs. The old colours, stored as seedDefaults wrote them (numbers) or the
// settings page saved them (strings), read as picks and draw what they drew: which is why
// settings/domain/migrations/precip-colors.js moves an install still holding them (ADR-0003 §4).
test('Chance of rain\'s dark built-ins are the owner\'s, and the old ones, stored, read as picks', () => {
  const s = { secondaryLine: 'precip_prob', thirdLine: 'off', secondaryLineFill: true, theme: 'dark' };
  const colours = (c) => [c.secondary, c.fill, c.night.areaBase];
  assert.deepEqual(colours(resolve(s, emery)),
    [COLORS.GColorCyan, COLORS.GColorDukeBlue, COLORS.GColorOxfordBlue], 'a new install');
  assert.deepEqual(colours(resolve(s, { platform: 'basalt' })), colours(resolve(s, emery)), 'on every colour watch');
  assert.deepEqual(colours(resolve(Object.assign({}, s, { theme: 'light' }), emery)),
    [COLORS.GColorDukeBlue, COLORS.GColorElectricBlue, COLORS.GColorCyan], 'the light theme keeps its own');
  const bw = resolve(s, { platform: 'diorite' });
  assert.deepEqual([bw.secondary, bw.fill], [COLORS.GColorWhite, COLORS.GColorLightGray], 'black and white too');
  const before = [COLORS.GColorPictonBlue, COLORS.GColorCobaltBlue, COLORS.GColorDukeBlue];
  [[0x55AAFF, 0x0055AA, 0x0000AA], ['#55AAFF', '#0055AA', '#0000AA']].forEach((stored) => {
    const seeded = Object.assign({ gcPrecipLineDark: stored[0], gcPrecipFillDark: stored[1],
      gcPrecipNightDark: stored[2] }, s);
    assert.deepEqual(colours(resolve(seeded, emery)), before, 'seeded before: ' + typeof stored[0]);
  });
});

test('effectiveLineMetric: every forecast line may carry a temperature-axis metric; off and repeats draw nothing', () => {
  // Each line has its own curve-inset byte, so no line bans feels or dew.
  for (const key of ['secondaryLine', 'thirdLine', 'fourthLine', 'fifthLine']) {
    for (const metric of lineStyle.TEMP_AXIS_METRIC_IDS) {
      const s = { secondaryLine: 'precip_prob', thirdLine: 'off', fourthLine: 'off', fifthLine: 'off' };
      s[key] = metric;
      assert.equal(lineStyle.effectiveLineMetric(s, key), metric, `${metric} on ${key}`);
    }
  }
  const s = { secondaryLine: 'wind', thirdLine: 'feels', fourthLine: 'feels', fifthLine: 'dew' };
  assert.equal(lineStyle.effectiveLineMetric(s, 'fourthLine'), null, 'a repeat of an earlier pick is off');
  assert.equal(lineStyle.effectiveLineMetric(s, 'fifthLine'), 'dew');
  assert.equal(lineStyle.effectiveLineMetric({ fourthLine: 'off' }, 'fourthLine'), null, 'off is off');
  assert.equal(lineStyle.effectiveLineMetric({}, 'fifthLine'), null, 'unset is off');
});

// Color by temperature: on unless it was switched off, so a graph stored before the switch
// existed, and a value no page writes, draw the three colours.
test('colorByTemp: on unless it is stored off', () => {
  assert.equal(lineStyle.COLOR_BY_TEMP_KEY, 'colorByTemp');
  assert.equal(lineStyle.colorByTemp({}), true, 'never stored');
  assert.equal(lineStyle.colorByTemp({ colorByTemp: true }), true);
  assert.equal(lineStyle.colorByTemp({ colorByTemp: false }), false);
  [undefined, null, 0, '', 'false'].forEach((v) =>
    assert.equal(lineStyle.colorByTemp({ colorByTemp: v }), true, JSON.stringify(v)));
});

test('the temperature\'s colours: each theme\'s own, white and black below freezing, one with the switch off', () => {
  const temp = (S, over) => lineStyle.resolveGraphColors(S, Object.assign({ color: true, themePolarity: true }, over)).temp;
  assert.deepEqual(temp({}), { cold: COLORS.GColorWhite, line: COLORS.GColorRed, hot: COLORS.GColorFashionMagenta });
  assert.deepEqual(temp({ theme: 'light' }), { cold: COLORS.GColorBlack, line: COLORS.GColorRed, hot: COLORS.GColorFashionMagenta });
  const picks = { gcTempColdDark: '#00AAFF', gcTempLineDark: '#00FF00', gcTempHotDark: '#FF5500' };
  assert.deepEqual(temp(picks), { cold: 0x00AAFF, line: 0x00FF00, hot: 0xFF5500 });
  assert.deepEqual(temp(Object.assign({ theme: 'light' }, picks)), temp({ theme: 'light' }), 'the dark theme\'s picks');
  assert.deepEqual(temp(Object.assign({ colorByTemp: false }, picks)), { cold: 0x00FF00, line: 0x00FF00, hot: 0x00FF00 });
});

test('the temperature\'s steps: the watch\'s, the same two in both units', () => {
  const header = readC('src/c/appendix/temp_axis_pad.h'), { c, f } = lineStyle.TEMP_STEPS;
  assert.deepEqual(f, { cold: cDefine(header, 'TEMP_AXIS_FREEZING_F'), hot: cDefine(header, 'TEMP_AXIS_HOT_F') });
  ['cold', 'hot'].forEach((at) => assert.equal(c[at] * 9 / 5 + 32, f[at], at));
});

// THE one walk for "which forecast line draws metric X": forecast-axis.js' feels-like /
// dew point gate, forecast-series.js' bake gate and the settings page's hostLine ask it.
test('firstDrawnLine: the first line drawing a metric that passes, lines 3-4 only with allLines', () => {
  const temp = lineStyle.isTempAxisMetric;
  const is = (metric) => (m) => m === metric;
  // [settings, allLines, test, the line it names]
  const cases = [
    [{}, true, () => true, null],
    [{ secondaryLine: 'off', thirdLine: 'off', fourthLine: 'off', fifthLine: 'off' }, true, () => true, null],
    [{ secondaryLine: 'wind', thirdLine: 'feels', fourthLine: 'dew' }, true, temp, 'thirdLine'],
    [{ secondaryLine: 'wind', thirdLine: 'uv', fourthLine: 'dew' }, true, temp, 'fourthLine'],
    [{ secondaryLine: 'wind', thirdLine: 'uv', fourthLine: 'dew' }, false, temp, null],
    [{ secondaryLine: 'dew', thirdLine: 'dew' }, true, is('dew'), 'secondaryLine'],
    [{ secondaryLine: 'off', fourthLine: 'uv', fifthLine: 'uv' }, true, is('uv'), 'fourthLine'],
    [{ secondaryLine: 'off', fifthLine: 'gust' }, true, is('gust'), 'fifthLine'],
    [{ secondaryLine: 'off', fifthLine: 'gust' }, false, is('gust'), null],
    [{ secondaryLine: 'cloud', thirdLine: 'wind' }, true, (m) => ['wind', 'gust'].indexOf(m) >= 0, 'thirdLine']
  ];
  cases.forEach(([s, allLines, t, want]) => {
    assert.equal(lineStyle.firstDrawnLine(s, allLines, t), want, JSON.stringify([s, allLines]));
  });
  lineStyle.FORECAST_LINES.forEach((line, i) => {
    const s = {};
    s[line.key] = 'cloud';
    assert.equal(lineStyle.firstDrawnLine(s, true, is('cloud')), line.key, line.key);
    assert.equal(lineStyle.firstDrawnLine(s, false, is('cloud')), i < 2 ? line.key : null, line.key + ' frozen');
  });
  // The test sees only what a line draws: never off, an unset line or a repeat of an
  // earlier pick, and nothing of lines 3-4 without allLines.
  const seen = (allLines) => {
    const asked = [];
    lineStyle.firstDrawnLine({ secondaryLine: 'off', thirdLine: 'cloud', fourthLine: 'cloud', fifthLine: 'uv' },
      allLines, (m) => { asked.push(m); return false; });
    return asked;
  };
  assert.deepEqual(seen(true), ['cloud', 'uv']);
  assert.deepEqual(seen(false), ['cloud']);
});
