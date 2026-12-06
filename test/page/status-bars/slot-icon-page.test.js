// test/page/status-bars/slot-icon-page.test.js — the status slots' Icon rows on the settings page
// (schema.js slotIconRow, slot-icon-page.js): which dialogs have one and where it sits, the list
// (Default, None, then the Plugin value's icons with one form, in its groups), the pictures and the
// grid they open in, and the pictures of the bars and of the watch drawing the pick
// (preview-status-bars.js, preview-watch.js), None as no icon.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/lib/color.js');
const showWhen = require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
// The page's outlines, registered in PConf.icons as the page registers them (the engine is loaded).
const outlines = require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
const page = require('../../../src/pkjs/page/status-bars/slot-icon-page.js');
const pluginValuePage = require('../../../src/pkjs/page/status-bars/plugin-value-page.js');
const preview = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
const pixelIcon = require('../../../src/pkjs/page/weather/pixel-icon.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const slotIcons = require('../../../src/pkjs/status-bars/domain/slot-icons.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { inOrder } = require('../../helpers/page-rows.js');

const PConf = global.PConf;
const I = catalog.ICONS;
const BASALT = platform.computeEnv({ platform: 'basalt' });
const EMERY = platform.computeEnv({ platform: 'emery' });
// The Icon rows that are their card's only row, so they show in view: Humidity's, Precipitation
// amount's, the Sun's while a Day length slot opens it and Heart rate's, each its dialog's only row,
// and Pollen's, above its Alert highlighting.
const IN_VIEW = ['humidity', 'rainAmount', 'dayLength', 'hr', 'pollen'];
// The goal kinds' Icon rows: under their Goals' More options while the Goals show (schema-gates.js
// HEALTH_SLOT_WHEN), in view while healthMode hides them, which leaves the Icon row alone.
const GOALS = ['steps', 'sleep', 'distance'];
const GOALS_SHOW = require('../../../src/pkjs/page/settings/schema-gates.js').HEALTH_SLOT_WHEN;

/**
 * @param {string} code A slot item.
 * @returns {?string} The dialog the Edit button of a slot set to it opens on the Pebble Time 2.
 */
function editSheet(code) {
  return PConf.sheetResolvers.get('statusSlotEditSheet')({ statusTopLeft: code }, EMERY,
    { messageKey: 'statusTopLeft' });
}

/**
 * @param {string} key A settings key.
 * @returns {Object[]} Every row of the schema that writes it, with the dialog it is in.
 */
function rowsOf(key) {
  const out = [];
  schema.tabs.forEach((tab) => (tab.sections || []).forEach((sec) => (sec.items || []).forEach((it) => {
    if (it.messageKey === key) { out.push({ row: it, sheet: sec }); }
  })));
  return out;
}

test('each item with one fixed drawing has one Icon row, in its dialog: in view where it is its card\'s only row', () => {
  catalog.slotIconKeys().forEach((key) => {
    const code = key.replace(/SlotIcon$/, '');
    const found = rowsOf(key);
    assert.equal(found.length, 1, key + ': one row');
    const { row, sheet } = found[0];
    assert.deepEqual([row.type, row.label, row.defaultValue, row.sticky, row.pickGrid], ['select', 'Icon', '', false, true],
      key + ': a grid of pictures, Default stored as nothing');
    assert.deepEqual(row.optionsFrom, { resolver: 'slotIcons' });
    assert.deepEqual(row.pictureFrom, { resolver: 'slotIconPicture', glyph: true, args: { code: code } });
    const title = sheet.title.replace(/ slot$/, '');
    // Day length's is in the Sun's dialog, which Sunrise/sunset's slots open too. It fits every
    // choice, None too.
    assert.equal(row.hint, 'Your choice applies to every slot set to ' + (code === 'dayLength' ? 'Day length' : title)
      + '.', key + ': its hint names the item as its dialog does');
    assert.equal(row.hintByValue, undefined, key + ': one hint for every choice');
    if (GOALS.includes(code)) {
      assert.deepEqual(row.more, GOALS_SHOW, key + ': under More options while the Goals show');
    } else {
      assert.equal(row.more, IN_VIEW.includes(code) ? undefined : true,
        key + (IN_VIEW.includes(code) ? ': in view, its card\'s only row' : ': under More options'));
    }
    assert.equal(editSheet(code).split(':')[0], sheet.sheetId, key + ': in the dialog its slot\'s Edit button opens');
  });
  // The dialogs it closes: a goal kind's opens on its Goals, whose More options end with it; an alert
  // kind's closes on its Alert highlighting card, the Icon row ending the slot's own rows above it.
  ['Steps', 'Sleep', 'Distance'].forEach((stem) => {
    const items = rowsOf('thresh' + stem + 'On')[0].sheet.items;
    assert.equal(items[0].text, 'Goals', stem + ': the Goals header opens the dialog');
    assert.equal(items[items.length - 1].messageKey, stem.toLowerCase() + 'SlotIcon', stem + ': the Icon row ends it');
  });
  ['Aqi', 'Pollen', 'Wind', 'Gust', 'Uv'].forEach((stem) => {
    const items = rowsOf(stem.toLowerCase() + 'SlotIcon')[0].sheet.items;
    const hdr = items.findIndex((it) => it.text === 'Alert highlighting');
    assert.equal(items[hdr - 1].messageKey, stem.toLowerCase() + 'SlotIcon', stem + ': above Alert highlighting');
  });
});

test('Pollen\'s dialog opens on its Icon row, not on a More options with nothing above it', () => {
  const S = PConf.engine.hydrate(schema, { statusTopLeft: 'pollen' }, BASALT);
  const html = PConf.engine.renderEditModal(schema, { S: S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: editSheet('pollen'), selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env: BASALT }) });
  inOrder(html, ['data-select="pollenSlotIcon"', '>Alert highlighting<']);
  assert.equal(html.indexOf('<div><button type="button" class="row more-row"'), -1, 'no card opens on its More options');
});

test('the Icon rows show only on a watch that draws a pick, Day length\'s only for a Day length slot', () => {
  const shown = (key, env, S) => showWhen.isVisible(rowsOf(key)[0].row, Object.assign({ env: env }, S || {}));
  ['basalt', 'diorite', 'emery', 'flint'].forEach((p) => {
    assert.equal(shown('tempSlotIcon', platform.computeEnv({ platform: p })), true, p);
  });
  assert.equal(shown('tempSlotIcon', platform.computeEnv({ platform: 'aplite' })), false, 'aplite: none');
  assert.equal(shown('tempSlotIcon', platform.computeEnv(null)), false, 'a watch that didn\'t say: none');
  // The Sun's dialog is each slot's own ('@' is the slot it is open for).
  assert.deepEqual(rowsOf('dayLengthSlotIcon')[0].row.showWhen,
    { all: [{ env: 'slotIcons' }, { key: '@', eq: 'dayLength' }] });
  // Heart rate's: also where the watch reads a heart rate. A pick is no threshold: the health items'
  // rows show wherever a slot can hold the item, Health on a screen or not (healthMode, which follows
  // the screens only from the Save on).
  const hr = (env, S) => shown('hrSlotIcon', env, S);
  assert.equal(hr(EMERY, { healthMode: 'slot' }), true, 'the Pebble Time 2');
  assert.equal(hr(EMERY, { healthMode: 'off' }), true, 'with Health on no screen yet');
  assert.equal(hr(BASALT, { healthMode: 'slot' }), false, 'a watch without a heart rate sensor');
  GOALS.forEach((code) => {
    assert.equal(shown(code + 'SlotIcon', BASALT, { healthMode: 'off' }), true, code + ': with Health on no screen yet');
    assert.equal(shown(code + 'SlotIcon', platform.computeEnv({ platform: 'aplite' }), { healthMode: 'slot' }), false,
      code + ': aplite');
  });
});

test('a goal kind\'s dialog opens on its Icon row while its Goals wait for Health on a screen', () => {
  const dialog = (healthMode) => {
    const S = PConf.engine.hydrate(schema, { statusTopLeft: 'steps', healthMode: healthMode }, BASALT);
    return PConf.engine.renderEditModal(schema, { S: S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
      openEdit: editSheet('steps'), selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env: BASALT }) });
  };
  const waiting = dialog('off');
  assert.ok(waiting.indexOf('data-select="stepsSlotIcon"') !== -1, 'the Icon row, in view');
  assert.equal(waiting.indexOf('>Goals<'), -1, 'no Goals yet');
  assert.equal(waiting.indexOf('more-row'), -1, 'nothing folded');
  const shown = dialog('slot');
  assert.ok(shown.indexOf('>Goals<') !== -1, 'the Goals');
  assert.equal(shown.indexOf('data-select="stepsSlotIcon"'), -1, 'the Icon row under their More options');
});

test('the list: Default, None, then the Plugin value\'s icons with one form in its groups, none that turn', () => {
  const options = page.pickOptions();
  assert.deepEqual(options[0], ['Default', slotIcons.DEFAULT], 'Default first, in no group');
  assert.deepEqual(options[1], ['None', slotIcons.NONE], 'then None, in no group');
  const headers = options.filter((o) => o[2] && o[2].groupHeader).map((o) => o[0]);
  assert.deepEqual(headers, ['Phone and home', 'Countdowns', 'Weather', 'Sun and moon', 'Health'],
    'the Plugin value\'s groups but On or off');
  const icons = options.slice(2).filter((o) => !(o[2] && o[2].groupHeader));
  assert.deepEqual(icons.map((o) => o[1]), slotIcons.names(), 'every icon with one form, once, in its order');
  // Named as the Plugin value's Icon row names them.
  const named = {};
  pluginValuePage.groupedIcons(() => true).forEach((o) => { named[o[1]] = o[0]; });
  icons.forEach((o) => assert.equal(o[0], named[o[1]], o[1]));
  assert.deepEqual(icons.filter((o) => ['rain', 'plug', 'heartRate', 'fullMoon'].includes(o[1])).map((o) => o[0]),
    ['Plug', 'Rain', 'Full moon', 'Heart rate']);
});

test('the pictures: Default the item\'s own glyph (None\'s where it draws none), every other the Plugin value\'s', () => {
  const pic = (code, value) => page.pickPicture({}, BASALT, { code: code, value: value });
  assert.equal(pic('temp', ''), PConf.icons.get('temp'), 'the thermometer');
  assert.equal(pic('dayLength', ''), PConf.icons.get('dayLength'));
  assert.equal(pic('hr', ''), outlines.ICONS.hr);
  // None: the Plugin value's None, a dash, for every item.
  const none = pluginValuePage.iconPicture({}, BASALT, { value: pluginValuePage.NO_ICON });
  assert.equal(none, '—');
  catalog.slotIconKeys().forEach((key) => assert.equal(pic(key.replace(/SlotIcon$/, ''), slotIcons.NONE), none, key));
  assert.equal(pic('pressure', ''), none, 'Air pressure draws no icon of its own');
  assert.equal(pic('highLow', ''), none, 'Today\'s high and low draws none until one is picked');
  assert.equal(pic('highLow', 'temperature'), pluginValuePage.iconPicture({}, BASALT, { value: 'temperature' }),
    'its thermometer, Temperature');
  assert.equal(pic('temp', 'rain'), pluginValuePage.iconPicture({}, BASALT, { value: 'rain' }));
  assert.equal(pic('pressure', 'tide'), outlines.outlineOfIcon(I.PV_TIDE));
  slotIcons.names().forEach((name) => assert.ok(pic('temp', name).indexOf('<svg') === 0, name + ': drawn'));
});

test('the Icon row opens a grid of the pictures, Default first; its button shows the icon picked', () => {
  const S = PConf.engine.hydrate(schema, { statusTopLeft: 'temp', tempSlotIcon: 'rain' }, BASALT);
  const ctx = (over) => Object.assign({ S: S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: 'threshTemp', selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env: BASALT }) }, over);
  const dialog = PConf.engine.renderEditModal(schema, ctx({}));
  assert.ok(dialog.indexOf('<i class="sel-pic" aria-hidden="true">' + outlines.outlineOfIcon(I.COND_RAIN)
    + '</i><span>Rain</span>') !== -1, 'the picture before the name, the fold open as the pick is no Default');
  const html = PConf.engine.renderEditModal(schema, ctx({ openPick: 'tempSlotIcon' }));
  assert.ok(html.indexOf('class="isel-list ssel-gridlist"') !== -1, 'a grid');
  inOrder(html, ['data-select-pick=""', '>Default<', 'data-select-pick="' + slotIcons.NONE + '"', '>None<',
    '<span>Phone and home</span>', '<span>Countdowns</span>',
    '<span>Weather</span>', 'class="ssel-opt ssel-tile on" role="option" aria-selected="true" data-select-pick="rain"',
    '<span>Sun and moon</span>', '<span>Health</span>', '>Heart rate<']);
  assert.equal(html.indexOf('<span>On or off</span>'), -1, 'no icons that turn');
  assert.equal(html.split('class="ssel-opt ssel-tile').length - 1, slotIcons.names().length + 2,
    'a tile for each icon, Default and None');
  // On Default the button shows the item's own glyph.
  const plain = PConf.engine.hydrate(schema, { statusTopLeft: 'temp' }, BASALT);
  const own = PConf.engine.renderEditModal(schema, Object.assign(ctx({ openPick: null }), { S: plain,
    evalCtx: Object.assign({}, plain, { env: BASALT }) }));
  assert.equal(own.indexOf('data-select="tempSlotIcon"'), -1, 'folded under More options while on Default');
});

test('on None the Icon row\'s button shows None, open as for every pick but Default', () => {
  const S = PConf.engine.hydrate(schema, { statusTopLeft: 'temp', tempSlotIcon: slotIcons.NONE }, BASALT);
  const html = PConf.engine.renderEditModal(schema, { S: S, ENV: BASALT, USERDATA: {}, openColor: null,
    openSelect: null, openEdit: 'threshTemp', selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env: BASALT }) });
  assert.ok(html.indexOf('data-select="tempSlotIcon" aria-label="Icon: None"') !== -1, 'the row, in view');
  assert.ok(html.indexOf('<i class="sel-pic" aria-hidden="true">—</i><span>None</span>') !== -1, 'None\'s picture');
});

test('None is one value in both Icon rows: the pick here, the Plugin value\'s Look turned to Text there', () => {
  assert.equal(pluginValuePage.NO_ICON, slotIcons.NONE);
});

test('the pictures of the bars draw no icon for a slot on None, with the text Default shows', () => {
  const NONE = slotIcons.NONE;
  const own = { statusTopLeft: 'temp', statusTopMid: 'pressure', statusTopRight: 'steps' };
  const S = Object.assign({ tempSlotIcon: NONE, pressureSlotIcon: NONE, stepsSlotIcon: NONE }, own);
  const none = preview.barSlots(S, BASALT, 'top');
  const plain = preview.barSlots(own, BASALT, 'top');
  assert.deepEqual(none.map((c) => [c.code, c.icon, c.drawing]), [['temp', null, null], ['pressure', null, null],
    ['steps', null, null]], 'a text slot and a live slot alike');
  assert.deepEqual(none.map((c) => c.text), plain.map((c) => c.text), 'the same text');
  // The Status bars tab's row: Default puts the thermometer and the steps before their texts.
  const icons = (html) => (html.match(/class="sbp-ico/g) || []).length;
  assert.equal(icons(preview.barPicture(own, BASALT, 'top')), 2, 'premise');
  assert.equal(icons(preview.barPicture(S, BASALT, 'top')), 0);
  // Aplite draws no pick: the item's own.
  assert.equal(preview.barSlots(S, platform.computeEnv({ platform: 'aplite' }), 'top')[0].icon, PConf.icons.get('temp'));
});

test('the pictures of the bars draw Today\'s high and low with no icon until one is picked', () => {
  const S = { statusTopLeft: 'highLow', statusTopMid: 'temp' };
  const [plain, temp] = preview.barSlots(S, EMERY, 'top');
  assert.deepEqual([plain.code, plain.icon, plain.drawing], ['highLow', null, null], 'Default: no icon');
  assert.equal(temp.icon, PConf.icons.get('temp'), 'the temperature keeps its own');
  const picked = preview.barSlots(Object.assign({ highLowSlotIcon: 'temperature' }, S), EMERY, 'top')[0];
  assert.deepEqual([picked.icon, picked.drawing], [outlines.outlineOfIcon(I.TEMP), pixelIcon.keyOfIcon(I.TEMP)],
    'Temperature: the thermometer');
  assert.equal(plain.text, picked.text, 'the same text');
});

test('the picture of the watch lays a slot on None out as the watch does: its text where the icon stood', () => {
  const pw = require('../../../src/pkjs/page/layout/preview-watch.js');
  const WT = require('../../../src/pkjs/page/layout/watch-text.js');
  const box = pw._barRowBox('forecast', 0, 0, 0);
  const left = box.x + pw.ROW_MARGIN;
  const cw = box.w - 2 * pw.ROW_MARGIN;
  // The Forecast bar alone holds the humidity, '56%', on a 144 px watch.
  const drawn = (pos, pick) => {
    const S = PConf.engine.hydrate(schema, { layoutPreset: 'compactCal', radarMode: 'off', healthMode: 'off',
      statusForecastLeft: 'empty', statusForecastMid: 'empty', statusForecastRight: 'empty', humiditySlotIcon: pick },
    BASALT);
    S['statusForecast' + pos] = 'humidity';
    const html = pw.watchPreview(S, BASALT, {});
    const text = /<text x="(\d+)" y="\d+" font-size="(\d+)"[^>]*>56%<\/text>/.exec(html);
    assert.ok(text, pos + ': the humidity\'s text');
    const size = [14, 18, 24].filter((s) => WT.font(s, false).height === Number(text[2]))[0];
    return { x: Number(text[1]), w: WT.width(size, false, '56%'),
      drawings: (html.match(/<path transform="translate\(/g) || []).length };
  };
  const at = { Left: () => left, Mid: (w) => left + ((cw - w) >> 1), Right: (w) => left + cw - w };
  Object.keys(at).forEach((pos) => {
    const none = drawn(pos, slotIcons.NONE);
    const own = drawn(pos, slotIcons.DEFAULT);
    assert.equal(none.drawings, own.drawings - 1, pos + ': no drawing');
    assert.equal(none.x, at[pos](none.w), pos + ': no icon, no gap');
    if (pos === 'Left') { assert.ok(own.x > left + 3, 'premise: Default sets the text off by its drawing and the gap'); }
  });
});

test('the pictures of the bars draw the pick where the watch draws it, and the item\'s own elsewhere', () => {
  const S = { statusTopLeft: 'temp', statusTopMid: 'pressure', statusTopRight: 'steps', tempSlotIcon: 'rain',
    pressureSlotIcon: 'tide', stepsSlotIcon: 'heartRate' };
  const [temp, pressure, steps] = preview.barSlots(S, BASALT, 'top');
  assert.deepEqual([temp.icon, temp.drawing], [outlines.outlineOfIcon(I.COND_RAIN), pixelIcon.keyOfIcon(I.COND_RAIN)]);
  assert.deepEqual([pressure.icon, pressure.drawing], [outlines.outlineOfIcon(I.PV_TIDE), pixelIcon.keyOfIcon(I.PV_TIDE)],
    'Air pressure gets an icon');
  assert.deepEqual([steps.icon, steps.drawing], [outlines.outlineOfIcon(I.HR), pixelIcon.keyOfIcon(I.HR)]);
  // Default, and a watch that draws no pick: the items' own.
  const own = preview.barSlots({ statusTopLeft: 'temp', statusTopMid: 'pressure' }, BASALT, 'top');
  assert.deepEqual([own[0].icon, own[0].drawing], [PConf.icons.get('temp'), pixelIcon.keyOfIcon(I.TEMP)]);
  assert.deepEqual([own[1].icon, own[1].drawing], [null, null], 'Air pressure: none');
  const unknown = preview.barSlots(S, platform.computeEnv(null), 'top');
  assert.deepEqual([unknown[0].icon, unknown[1].icon], [PConf.icons.get('temp'), null]);
});
