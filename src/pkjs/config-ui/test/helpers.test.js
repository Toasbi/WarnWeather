const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const color = require('../../lib/color.js');
const platform = require('../../config-ui/lib/platform.js');
const defaults = require('../lib/defaults.js');

const FIXTURE = { tabs: [ { id: 't', label: 'T', sections: [ { title: 'S', items: [
  { type: 'select', messageKey: 'mode', defaultValue: 'a', options: [['A','a'],['B','b']] },
  { type: 'toggle', messageKey: 'flag', defaultValue: false },
  { type: 'color',  messageKey: 'tint', defaultValue: 0xFF0055 },
  { type: 'staticText' }
] } ] } ] };

test('color int<->hex round-trips; no padStart trap at 0', () => {
  [0, 0xFFFFFF, 0x0055AA, 0xFF0055].forEach((n) =>
    assert.equal(color.hexToInt(color.intToHex(n)), n, 'round-trip ' + n));
  assert.equal(color.intToHex(0), '#000000');
  assert.equal(color.intToHex(0x0055AA), '#0055AA');
});

test('isColorPlatform: 1-bit set is b&w, others (and unknown) color', () => {
  ['aplite','diorite','flint'].forEach((p) => assert.equal(platform.isColorPlatform(p), false, p));
  ['basalt','emery','gabbro'].forEach((p) => assert.equal(platform.isColorPlatform(p), true, p));
  assert.equal(platform.isColorPlatform(''), true);
});

test('isHealthPlatform: only aplite lacks health; others (and unknown) have it', () => {
  assert.equal(platform.isHealthPlatform('aplite'), false);
  ['basalt','diorite','emery','flint','gabbro'].forEach((p) => assert.equal(platform.isHealthPlatform(p), true, p));
  assert.equal(platform.isHealthPlatform(''), true);
});

test('isRadarPlatform: only aplite lacks radar; others (and unknown) have it', () => {
  assert.equal(platform.isRadarPlatform('aplite'), false);
  ['basalt','diorite','emery','flint','gabbro'].forEach((p) => assert.equal(platform.isRadarPlatform(p), true, p));
  assert.equal(platform.isRadarPlatform(''), true);
});

test('isThemePolarityPlatform: only aplite lacks the light polarity; others (and unknown) have it', () => {
  assert.equal(platform.isThemePolarityPlatform('aplite'), false);
  ['basalt','diorite','emery','flint','gabbro'].forEach((p) => assert.equal(platform.isThemePolarityPlatform(p), true, p));
  assert.equal(platform.isThemePolarityPlatform(''), true);
});

test('isHrPlatform: emery + diorite only; unknown -> false', () => {
  ['emery', 'diorite'].forEach((p) => assert.equal(platform.isHrPlatform(p), true, p));
  ['basalt', 'aplite', 'flint', 'gabbro', ''].forEach((p) => assert.equal(platform.isHrPlatform(p), false, p));
});

test('isThresholdPlatform: everything but aplite; unknown -> true', () => {
  ['basalt', 'diorite', 'emery', 'flint', 'gabbro', ''].forEach((p) =>
    assert.equal(platform.isThresholdPlatform(p), true, p));
  assert.equal(platform.isThresholdPlatform('aplite'), false, 'aplite compiles the highlight out');
});

test('isColorBacklightPlatform: emery only; colour SCREEN is not a colour backlight', () => {
  assert.equal(platform.isColorBacklightPlatform('emery'), true);
  // The important negative: basalt and gabbro have a colour display but a white-only
  // backlight, so env.color must never be mistaken for this fact.
  ['basalt', 'gabbro'].forEach((p) =>
    assert.equal(platform.isColorBacklightPlatform(p), false, p + ' has a colour screen, white backlight'));
  ['aplite', 'diorite', 'flint'].forEach((p) =>
    assert.equal(platform.isColorBacklightPlatform(p), false, p));
  assert.equal(platform.isColorBacklightPlatform(''), false, 'unknown watch: fail closed, no LED feature');
});

test('computeEnv from watchInfo', () => {
  assert.deepEqual(platform.computeEnv({ platform: 'flint' }), { color: false, platform: 'flint', health: true, radar: true, themePolarity: true, hr: false, thresholds: true, colorBacklight: false, lineStyles: true, roundedCorners: true, onDemand: true, fineBattery: false, forecastSpan: false, graphStyles: false, extraBars: false, countdowns: false, alertFlick: false, highLow: false, slotIcons: true, round: false });
  assert.deepEqual(platform.computeEnv({ platform: 'aplite' }), { color: false, platform: 'aplite', health: false, radar: false, themePolarity: false, hr: false, thresholds: false, colorBacklight: false, lineStyles: false, roundedCorners: false, onDemand: false, fineBattery: false, forecastSpan: false, graphStyles: false, extraBars: false, countdowns: false, alertFlick: false, highLow: false, slotIcons: false, round: false });
  assert.deepEqual(platform.computeEnv({ platform: 'emery' }), { color: true, platform: 'emery', health: true, radar: true, themePolarity: true, hr: true, thresholds: true, colorBacklight: true, lineStyles: true, roundedCorners: true, onDemand: true, fineBattery: true, forecastSpan: true, graphStyles: true, extraBars: true, countdowns: true, alertFlick: true, highLow: true, slotIcons: true, round: false });
  // The Pebble Round 2 is built as an emery, less what its hardware lacks (no heart-rate sensor, a white backlight) and
  // what isn't known of it (the steps its firmware reports the battery in).
  assert.deepEqual(platform.computeEnv({ platform: 'gabbro' }), { color: true, platform: 'gabbro', health: true, radar: true, themePolarity: true, hr: false, thresholds: true, colorBacklight: false, lineStyles: true, roundedCorners: true, onDemand: true, fineBattery: false, forecastSpan: true, graphStyles: true, extraBars: true, countdowns: true, alertFlick: true, highLow: true, slotIcons: true, round: true });
  assert.deepEqual(platform.computeEnv({ platform: 'diorite' }), { color: false, platform: 'diorite', health: true, radar: true, themePolarity: true, hr: true, thresholds: true, colorBacklight: false, lineStyles: true, roundedCorners: true, onDemand: true, fineBattery: false, forecastSpan: false, graphStyles: false, extraBars: false, countdowns: false, alertFlick: false, highLow: false, slotIcons: true, round: false });
  assert.deepEqual(platform.computeEnv(null), { color: true, platform: '', health: true, radar: true, themePolarity: true, hr: false, thresholds: true, colorBacklight: false, lineStyles: true, roundedCorners: true, onDemand: true, fineBattery: false, forecastSpan: false, graphStyles: false, extraBars: false, countdowns: false, alertFlick: false, highLow: false, slotIcons: false, round: false });
});

test('isEmeryClass: the watches wscript builds with PBL_PLATFORM_EMERY defined, and no other', () => {
  const PLATFORMS = require('../../../../package.template.json').pebble.targetPlatforms;
  assert.deepEqual(PLATFORMS.filter(platform.isEmeryClass), ['emery', 'gabbro']);
  ['chalk', '', undefined].forEach((p) => assert.equal(platform.isEmeryClass(p), false, String(p)));
  // The SDK defines the macro for emery itself; wscript adds it for the others (its build()).
  const wscript = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'wscript'), 'utf8');
  const guard = /if platform == '(\w+)':\s*\n(?:\s*#.*\n)*\s*ctx\.env\.DEFINES \+= \['PBL_PLATFORM_EMERY'\]/.exec(wscript);
  assert.ok(guard, 'wscript defines the macro for one more watch');
  assert.equal(guard[1], 'gabbro');
});

test('isRoundPlatform: the Pebble Round 2 only; an unknown watch reads as rectangular', () => {
  assert.equal(platform.isRoundPlatform('gabbro'), true);
  ['aplite', 'basalt', 'diorite', 'emery', 'flint', '', undefined].forEach((p) =>
    assert.equal(platform.isRoundPlatform(p), false, String(p)));
});

test('isSlotIconPlatform: every watch but aplite, fail closed for an unknown watch', () => {
  ['basalt', 'diorite', 'emery', 'flint', 'gabbro'].forEach((p) => assert.equal(platform.isSlotIconPlatform(p), true, p));
  assert.equal(platform.isSlotIconPlatform('aplite'), false, 'its lean status row draws each slot\'s own icon');
  assert.equal(platform.isSlotIconPlatform(''), false, 'unknown watch: sent no Icon pick');
});

test('isHighLowPlatform: the emery class only, fail closed for an unknown watch', () => {
  ['emery', 'gabbro'].forEach((p) => assert.equal(platform.isHighLowPlatform(p), true, p));
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((p) =>
    assert.equal(platform.isHighLowPlatform(p), false, p));
  assert.equal(platform.isHighLowPlatform(''), false, 'unknown watch: no Today\'s high and low');
});

test('isAlertFlickPlatform: the emery class only, fail closed for an unknown watch', () => {
  ['emery', 'gabbro'].forEach((p) => assert.equal(platform.isAlertFlickPlatform(p), true, p));
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((p) =>
    assert.equal(platform.isAlertFlickPlatform(p), false, p));
  assert.equal(platform.isAlertFlickPlatform(''), false, 'unknown watch: no After a flick');
});

test('isCountdownPlatform: the emery class only, fail closed for an unknown watch', () => {
  ['emery', 'gabbro'].forEach((p) => assert.equal(platform.isCountdownPlatform(p), true, p));
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((p) =>
    assert.equal(platform.isCountdownPlatform(p), false, p));
  assert.equal(platform.isCountdownPlatform(''), false, 'unknown watch: sent no countdowns');
});

test('isGraphStylePlatform: the emery class only, fail closed for an unknown watch', () => {
  ['emery', 'gabbro'].forEach((p) => assert.equal(platform.isGraphStylePlatform(p), true, p));
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((p) =>
    assert.equal(platform.isGraphStylePlatform(p), false, p));
  assert.equal(platform.isGraphStylePlatform(''), false, 'unknown watch: one graph style');
});

test('isForecastSpanPlatform: the emery class only, fail closed for an unknown watch', () => {
  ['emery', 'gabbro'].forEach((p) => assert.equal(platform.isForecastSpanPlatform(p), true, p));
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((p) =>
    assert.equal(platform.isForecastSpanPlatform(p), false, p));
  assert.equal(platform.isForecastSpanPlatform(''), false, 'unknown watch: 24 h only');
});

test('deriveDefaults/deriveColorKeys are schema-driven (colors as ints)', () => {
  assert.deepEqual(defaults.deriveDefaults(FIXTURE), { mode: 'a', flag: false, tint: 0xFF0055 });
  assert.deepEqual(defaults.deriveColorKeys(FIXTURE), ['tint']);
});

test('deriveDefaults never seeds a defaultFrom item, even one that also has a defaultValue', () => {
  // The seed backfill would otherwise pin a key the page leaves absent on purpose
  // (sticky: false), freezing one watch's default for every watch.
  const SCH = { tabs: [{ sections: [{ items: [
    { type: 'select', messageKey: 'plain', defaultValue: 'a' },
    { type: 'select', messageKey: 'slot', defaultFrom: { resolver: 'x' } },
    { type: 'segmented', messageKey: 'look', defaultValue: 'fill', defaultFrom: { resolver: 'x' }, sticky: false }
  ] }] }] };
  assert.deepEqual(defaults.deriveDefaults(SCH), { plain: 'a' });
});

test('deriveDefaults never seeds a sticky:false item, which a save never stores either', () => {
  const SCH = { tabs: [{ sections: [{ items: [
    { type: 'select', messageKey: 'plain', defaultValue: 'a' },
    { type: 'select', messageKey: 'icon', defaultValue: 'none', sticky: false }
  ] }] }] };
  assert.deepEqual(defaults.deriveDefaults(SCH), { plain: 'a' });
});

test('andList: names as a sentence lists them, with a comma before the last word from three names on', () => {
  const html = require('../lib/html.js');
  assert.equal(html.andList([]), '');
  assert.equal(html.andList(['Default']), 'Default');
  assert.equal(html.andList(['Default', 'Flick 1']), 'Default and Flick 1');
  assert.equal(html.andList(['Default', 'Flick 1', 'Flick 2']), 'Default, Flick 1, and Flick 2');
  assert.equal(html.andList(['the calendar', 'the clock'], 'or'), 'the calendar or the clock');
  assert.equal(html.andList(['UV', 'gusts', 'pollen'], 'or'), 'UV, gusts, or pollen');
});

test('placeAttrs: a link\'s attribute to one dialog, section or tab, escaped; anything else throws', () => {
  const html = require('../lib/html.js');
  assert.equal(html.placeAttrs({ sheet: 'bar-top' }), 'data-edit-sheet="bar-top"');
  assert.equal(html.placeAttrs({ section: 'presets' }), 'data-goto-section="presets"');
  assert.equal(html.placeAttrs({ tab: 'setup' }), 'data-goto-tab="setup"');
  assert.equal(html.placeAttrs({ section: 'a"><i>' }), 'data-goto-section="a&quot;&gt;&lt;i&gt;"', 'a value, never markup');
  // A link leads to one place the page has: two, none, a pane alone or an empty name is a mistake.
  [null, {}, { tab: 'graphs', section: 'graphStyle' }, { pane: 'forecast' }, { section: '' }, { tab: 3 },
    { constructor: 'x' }].forEach((place) => {
    assert.throws(() => html.placeAttrs(place), /A place is one dialog, section or tab/, JSON.stringify(place));
  });
});
