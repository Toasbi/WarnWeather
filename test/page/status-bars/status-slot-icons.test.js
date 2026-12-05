// test/page/status-bars/status-slot-icons.test.js — the settings page's status-slot row glyphs
// (src/pkjs/page/status-bars/status-slot-icons.js): 24×24 fragments in currentColor,
// registered into the config-ui icon registry when the engine is loaded, and the one
// lookup both previews draw them through (preview-status-bars.js slotIcon).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
const E = require('../../../src/pkjs/config-ui/lib/engine.js');
const ICONS = require('../../../src/pkjs/page/status-bars/status-slot-icons.js').ICONS;

// The six weather glyphs, the Alert settings card's four System info glyphs and the Sky
// card's moon (also the Status slots tab's read-only Alerts rows, by on-demand.js ITEMS
// icon), and the rest of the slot items the watch draws a glyph for.
const IDS = ['rain', 'uv', 'wind', 'gust', 'aqi', 'pollen', 'battery', 'bluetooth', 'quiet', 'snooze', 'moon',
  'temp', 'dew', 'countdown', 'phoneBattery', 'distance', 'steps', 'sleep', 'hr', 'sun', 'dusk', 'dayLength'];
// The Moon phase slot's pictures, its eight phases from the new moon (slot-text.js MOON_PHASES'
// order), as the north sees them.
const MOON_PHASES = ['moonNew', 'moonWaxCres', 'moonFirstQtr', 'moonWaxGib', 'moonFull', 'moonWanGib', 'moonLastQtr',
  'moonWanCres'];
// The Plugin value's icons the slots above have none of (plugin-value-page.js OUTLINE_NAMES).
const PLUGIN_VALUE = ['switchOn', 'switchOff', 'wifi', 'wifiOff', 'bluetoothOff', 'plug', 'tide', 'timer', 'timerPaused',
  'pomodoro', 'flag', 'plane', 'train', 'ball', 'parcel'];

// The weather icons are condition-icons.js'; every glyph is a 24x24 outline.
const WEATHER = ['rain', 'condition'];

test('every glyph is a 24x24 svg drawn in currentColor', () => {
  IDS.concat(['condition'], PLUGIN_VALUE, MOON_PHASES).forEach((id) => {
    const svg = ICONS[id];
    assert.equal(typeof svg, 'string', id + ' is exported');
    assert.ok(svg.indexOf('<svg viewBox="0 0 24 24"') === 0, id + ' opens a 24x24 svg');
    assert.ok(/<\/svg>$/.test(svg), id + ' closes it');
    assert.ok(svg.indexOf('currentColor') !== -1, id + ' takes its colour from the row chrome');
    assert.equal(/#[0-9a-fA-F]{3,6}\b/.test(svg), false, id + ' hard-codes no colour');
  });
});

test('the weather icons are the condition slot\'s: the rain alert\'s rain cloud, the condition slot\'s sample', () => {
  // The rain alert draws the weather condition slot's rain cloud on the watch, in the
  // foreground like every other icon (status_icon_size.h status_rain_glyph); the condition slot's
  // sample (and the city's weather icon) is a partly cloudy afternoon. The page draws both as
  // condition-icons.js' outlines (the owner's ask, 2026-11-15), not the watch's pixels.
  const CONDITION = require('../../../src/pkjs/page/weather/condition-icons.js');
  assert.equal(ICONS.rain, CONDITION.svg('RAIN'), 'rain is the rain cloud');
  assert.equal(ICONS.condition, CONDITION.svg('SUN_CLOUD'), 'the condition is partly cloudy');
  WEATHER.forEach((id) => {
    assert.equal(/#[0-9a-fA-F]{3,6}\b/.test(ICONS[id]), false, id + ' hard-codes no colour');
    assert.equal(ICONS[id].indexOf('crispEdges'), -1, id + ' is no pixel drawing');
  });
});

test('every glyph is a Tabler-style outline', () => {
  IDS.concat(['condition'], PLUGIN_VALUE, MOON_PHASES).forEach((id) => {
    assert.ok(ICONS[id].indexOf('fill="none" stroke="currentColor" stroke-width="1.8"') !== -1,
      id + ' is an unfilled 1.8 outline');
    assert.ok(ICONS[id].indexOf('stroke-linecap="round" stroke-linejoin="round"') !== -1,
      id + ' has round caps and joins');
  });
});

test('requiring the module with the engine loaded registers every glyph', () => {
  // The module registered at require time above: engine.js had already attached
  // PConf.icons to the shared global, which is exactly the page's load order.
  IDS.concat(PLUGIN_VALUE, MOON_PHASES).forEach((id) => {
    assert.equal(global.PConf.icons.get(id), ICONS[id], id + ' is in PConf.icons');
  });
  const row = E.renderRow({ type: 'toggle', messageKey: 'alertUv', label: 'UV index', icon: 'uv' },
    { value: false });
  assert.ok(row.indexOf('<div class="lbl"><span class="lbl-ico" aria-hidden="true">' + ICONS.uv) !== -1,
    'a row naming the id prints the glyph before its label');
});

test('every Alerts item names a registered glyph (an unknown id would print nothing, silently)', () => {
  // The read-only Alerts rows draw each placed item by on-demand.js ITEMS icon. bt and qt
  // have no glyph of their own name, so the ids are not the codes.
  const OD = require('../../../src/pkjs/status-bars/domain/on-demand.js');
  OD.ITEMS.forEach((item) => {
    assert.ok(IDS.indexOf(item.icon) !== -1, item.code + ': ' + item.icon + ' is one of the glyphs');
    assert.equal(global.PConf.icons.get(item.icon), ICONS[item.icon], item.code + ': registered');
  });
  assert.deepEqual(OD.ITEMS.map((i) => i.icon), ['battery', 'bluetooth', 'quiet', 'snooze', 'rain', 'gust', 'uv',
    'aqi', 'pollen', 'wind', 'moon']);
});

test('every slot item the watch draws a glyph for has the page copy, and no other item has one', () => {
  // status-line-catalog.js names each item's watch glyph. NONE, PRESSURE and PLUGIN_TEXT
  // are text on the watch; everything else, the drawn sun arrow included, is a picture the
  // previews must show too. The phone battery's Text look (icon 18) is a setting, checked below,
  // and so is the Plugin value's icon (plugin-value-page.test.js): none until one is picked.
  const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
  const { slotIcon } = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const C = catalog.ICONS, basalt = { platform: 'basalt' };
  const TEXT = [C.NONE, C.PRESSURE, C.PLUGIN_TEXT];
  ['empty', 'temp', 'wind', 'gust', 'pressure', 'dew', 'uv', 'aqi', 'pollen', 'sun', 'date', 'week', 'city',
    'countdown', 'steps', 'distance', 'hr', 'sleep', 'phoneBattery', 'pluginValue'].forEach((code) => {
    const item = catalog.byCode(code);
    assert.ok(item, code + ' is a catalog item');
    if (code === 'city') {
      // The city draws the current weather's icon once switched on (citySlotIcon, off by default).
      assert.equal(slotIcon(code, basalt, { citySlotIcon: true }), ICONS.condition, 'city switched on: the weather icon');
      assert.equal(slotIcon(code, basalt), null, 'city by default: text alone, as the watch draws it');
    } else if (TEXT.indexOf(item.icon) === -1) {
      assert.equal(slotIcon(code, basalt), ICONS[code], code + ': the watch draws a glyph, so the preview does');
    } else {
      assert.equal(slotIcon(code, basalt), null, code + ': text on the watch, text in the preview');
    }
  });
  // The phone battery in its Text look is text on the watch, text in the preview.
  // The phone battery's Look is each slot's own (catalog phoneBatteryLookKey).
  assert.equal(slotIcon('phoneBattery', basalt, { statusTopLeftPhoneBatteryLook: 'text' }, 'statusTopLeft'), null,
    'phoneBattery, Text look: no glyph');
  assert.equal(slotIcon('phoneBattery', basalt, { statusTopLeftPhoneBatteryLook: 'both' }, 'statusTopLeft'),
    ICONS.phoneBattery, 'phoneBattery, Icon + text look: the glyph');
  assert.equal(slotIcon('phoneBattery', basalt, { statusTopLeftPhoneBatteryLook: 'text' }, 'statusTopMid'),
    ICONS.phoneBattery, 'another slot keeps its own look');
  // The watch battery is its own drawn glyph on the bars (preview-watch.js batteryGlyph);
  // its registered outline is the Alerts rows' and the Status bars tab's.
  assert.equal(slotIcon('battery', basalt), ICONS.battery);
  // The sun and moon slots: Sunrise/sunset by its Shows, the sun's arrow or the sample's dusk, the
  // Clear sun, and the sample's waning gibbous moon by its Look (slot-text.js moonIcon): the full
  // moon beside the next full moon's day, none in the Text look.
  assert.equal(slotIcon('sun', basalt, {}, 'statusTopLeft'), ICONS.sun);
  assert.equal(slotIcon('sun', basalt, { statusTopLeftSunShows: 'both' }, 'statusTopLeft'), ICONS.sun,
    'Both: the sample\'s sunset');
  assert.equal(slotIcon('sun', basalt, { statusTopLeftSunShows: 'twilight' }, 'statusTopLeft'), ICONS.dusk);
  assert.equal(slotIcon('sun', { platform: 'aplite' }, { statusTopLeftSunShows: 'twilight' }, 'statusTopLeft'),
    ICONS.sun, 'aplite has no Shows');
  assert.equal(slotIcon('dayLength', basalt), ICONS.dayLength);
  assert.equal(ICONS.dayLength, require('../../../src/pkjs/page/weather/condition-icons.js').svg('SUN'),
    'Day length draws the Clear sun, as the watch does');
  assert.equal(slotIcon('moon', basalt), ICONS.moonWanGib, 'Icon + text, the default: tonight\'s moon');
  assert.equal(slotIcon('moon', basalt, { moonSlotLook: 'icon', moonSlotShows: 'full' }), ICONS.moonWanGib,
    'the Icon look: tonight\'s moon, whatever Shows says');
  assert.equal(slotIcon('moon', basalt, { moonSlotShows: 'full' }), ICONS.moonFull, 'beside the next full moon\'s day');
  assert.equal(slotIcon('moon', basalt, { moonSlotLook: 'text' }), null, 'the Text look: none');
});

test('the Moon phase\'s pictures are the phases in slot-text.js MOON_PHASES\' order, the lit part filled', () => {
  const slotText = require('../../../src/pkjs/status-bars/domain/slot-text.js');
  const { outlineOfIcon } = require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
  assert.deepEqual(slotText.MOON_PHASES.map((p) => outlineOfIcon(p.icon)), MOON_PHASES.map((id) => ICONS[id]));
  assert.equal(outlineOfIcon(require('../../../src/pkjs/status-bars/domain/status-line-catalog.js').ICONS.MOON_TEXT),
    null, 'the Text look\'s id has no picture');
  // As the watch draws them: the new moon a dotted ring, the full moon filled, the others the
  // outline with the lit part filled.
  assert.ok(/stroke-dasharray/.test(ICONS.moonNew) && !/fill="currentColor"/.test(ICONS.moonNew), 'new: a dotted ring');
  assert.ok(/<circle[^>]*fill="currentColor"/.test(ICONS.moonFull), 'full: filled');
  MOON_PHASES.filter((id) => id !== 'moonNew' && id !== 'moonFull').forEach((id) => {
    assert.ok(/<circle cx="12" cy="12" r="8.5"\/><path d="[^"]+" fill="currentColor" stroke="none"\/>/.test(ICONS[id]),
      id + ': the outline, the lit part filled');
  });
  // Waxing and waning are mirror images: the waxing moon lit on the right, the waning on the left.
  [['moonWaxCres', 'moonWanCres'], ['moonFirstQtr', 'moonLastQtr'], ['moonWaxGib', 'moonWanGib']].forEach(([wax, wan]) => {
    assert.ok(/A8\.5 8\.5 0 0 1 12 20\.5/.test(ICONS[wax]), wax + ': the right half\'s rim');
    assert.ok(/A8\.5 8\.5 0 0 0 12 20\.5/.test(ICONS[wan]), wan + ': the left half\'s rim');
  });
});

test('aplite draws only the glyphs of its lean row: the bitmap masks and the sun arrow', () => {
  const { slotIcon } = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const aplite = { platform: 'aplite' };
  ['temp', 'wind', 'gust', 'uv', 'aqi', 'pollen', 'countdown', 'sun'].forEach((code) => {
    assert.equal(slotIcon(code, aplite), ICONS[code], code + ' has a mask on aplite');
  });
  // No dew drops, the battery prints its charge, and health and the phone's battery are not there.
  ['dew', 'battery', 'steps', 'distance', 'sleep', 'hr', 'phoneBattery'].forEach((code) => {
    assert.equal(slotIcon(code, aplite), null, code + ' draws no glyph on aplite');
  });
});

test('each slot item names the drawing the watch pictures draw at a bar\'s box, none for a glyph drawn in code', () => {
  // The watch pictures (preview-watch.js) take the slot's drawing from barSlots and draw it at
  // the bar's box and seat; the rows above draw its outline (ICONS).
  const preview = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const basalt = { platform: 'basalt' }, aplite = { platform: 'aplite' };
  const S = { statusForecastLeft: 'uv', statusForecastMid: 'empty', statusForecastRight: 'city', citySlotIcon: true };
  assert.deepEqual(preview.barSlots(S, basalt, 'forecast').map((c) => c.drawing), ['UV', null, 'SUN_CLOUD'],
    'the city draws the weather\'s icon');
  assert.equal(preview.barSlots(Object.assign({}, S, { citySlotIcon: false }), basalt, 'forecast')[2].drawing, null,
    'the city without its icon: none');
  assert.equal(preview.barSlots(S, aplite, 'forecast')[2].drawing, null, 'no weather icon on the Classic');
  assert.equal(preview.barSlots(Object.assign({}, S, { statusForecastLeft: 'sun' }), basalt, 'forecast')[0].drawing, null,
    'the sun arrow is drawn in code');
  const battery = preview.barSlots({ statusTopRight: 'battery' }, basalt, 'top')[2];
  assert.deepEqual([battery.code, battery.drawing], ['battery', null], 'and the battery');
  // Every slot item with a glyph names a drawing the page has (its catalog icon's, pixel-icon.js
  // keyOfIcon), but the battery and the sun arrow, drawn in code.
  const STATUS = require('../../../src/pkjs/settings/status-pixels.generated.js');
  const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
  // Every slot there is: the Pebble Time 2, with a Pebble app that reads the phone's battery.
  const emery = Object.assign(require('../../../src/pkjs/config-ui/lib/platform.js').computeEnv({ platform: 'emery' }),
    { phoneBattery: true });
  const drawn = IDS.filter((code) => catalog.byCode(code)).map((code) => {
    const slot = preview.barSlots({ statusTopMid: code }, emery, 'top')[1];
    assert.equal(slot.code, code, code + ': the watch offers it');
    assert.ok(slot.drawing === null || STATUS.icons[slot.drawing], code + ': ' + slot.drawing + ' is a drawing');
    return slot.drawing ? code : null;
  }).filter(Boolean);
  assert.deepEqual(drawn, IDS.filter((code) => catalog.byCode(code) && ['battery', 'sun'].indexOf(code) === -1),
    'every slot glyph but the two drawn in code');
  const sky = (extra) => preview.barSlots(Object.assign({ statusTopLeft: 'sun', statusTopLeftSunShows: 'twilight',
    statusTopMid: 'moon', statusTopRight: 'dayLength' }, extra), basalt, 'top').map((c) => c.drawing);
  assert.deepEqual(sky({}), ['DUSK', 'MOON_WAN_GIB', 'SUN'], 'the dusk, tonight\'s moon and the Clear sun');
  assert.deepEqual(sky({ moonSlotShows: 'full' }), ['DUSK', 'MOON_FULL', 'SUN'], 'the full moon beside its day');
  assert.deepEqual(sky({ moonSlotLook: 'text' }), ['DUSK', null, 'SUN'], 'the Text look draws none');
  assert.deepEqual(sky({ statusTopLeftSunShows: 'both' }), [null, 'MOON_WAN_GIB', 'SUN'], 'the sun\'s arrow, in code');
});

// The five weather slots from the Provider's other readings draw the glyph of the item whose Bold
// they take (status-line-catalog.js boldKind), on the watch and on the page alike: Today's high and
// low the thermometer, Humidity the droplets, the precipitation's chance and amount the rain alert's
// rain cloud, and the Cloud cover the condition slot's cloud.
test('the five weather slots draw the thermometer, the droplets, the rain cloud and the cloud', () => {
  const { slotIcon, barSlots } = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const CONDITION = require('../../../src/pkjs/page/weather/condition-icons.js');
  const basalt = { platform: 'basalt' };
  const GLYPHS = { highLow: [ICONS.temp, 'TEMP'], humidity: [ICONS.dew, 'DEW'], rainChance: [ICONS.rain, 'RAIN'],
    rainAmount: [ICONS.rain, 'RAIN'], cloud: [CONDITION.svg('CLOUD'), 'CLOUD'] };
  Object.keys(GLYPHS).forEach((code) => {
    const [svg, drawing] = GLYPHS[code];
    assert.equal(global.PConf.icons.get(code), svg, code + ' is in PConf.icons');
    assert.equal(slotIcon(code, basalt), svg, code + ': the glyph of the item whose Bold it takes');
    // On the Pebble Time 2, which has every one of them (Today's high and low only there).
    assert.equal(barSlots({ statusTopMid: code }, { platform: 'emery', highLow: true }, 'top')[1].drawing, drawing,
      code + ': the watch\'s drawing of it');
    assert.equal(slotIcon(code, { platform: 'aplite' }), null, code + ': none on aplite, which has no such slot');
  });
});

test('the rain cloud and the cloud the five weather slots draw are a size up in the bars, as the condition\'s are', () => {
  // The weather condition's glyphs are detailed, so the bars draw them a size up (sbp-wx); the
  // precipitation's chance and amount and the Cloud cover draw two of them.
  const preview = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
  const basalt = { platform: 'basalt' };
  const icons = (S) => preview.barPicture(S, basalt, 'forecast').match(/class="sbp-ico[^"]*"/g);
  assert.deepEqual(icons({ statusForecastLeft: 'rainChance', statusForecastMid: 'cloud', statusForecastRight: 'rainAmount' }),
    ['class="sbp-ico sbp-wx"', 'class="sbp-ico sbp-wx"', 'class="sbp-ico sbp-wx"']);
  // Today's high and low on the Pebble Time 2, the one watch that has it.
  assert.deepEqual(preview.barPicture({ statusForecastLeft: 'highLow', statusForecastMid: 'humidity',
    statusForecastRight: 'condition' }, { platform: 'emery', highLow: true }, 'forecast').match(/class="sbp-ico[^"]*"/g),
    ['class="sbp-ico"', 'class="sbp-ico"', 'class="sbp-ico sbp-wx"'], 'the thermometer and the droplets as the others');
});
